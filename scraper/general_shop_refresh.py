"""Bounded ordinary-shop metadata and near-term availability with serial source access."""
import os
import argparse
from collection_report import report_run
import json
import re
import time
from collections import Counter, deque
from datetime import datetime,timedelta
from urllib.error import HTTPError,URLError

from catalog_audit import LIMIT_MSG, Pause, VisibleText, parse_place, request_html
from catalog_place_observations import observations
from daily_slots import notify
from build_verified_catalog import VERIFIED_CATEGORIES
from general_source_budget import SourceBudget, SourcePaused
from partner_refresh import KST, slots_for, stamp, ScheduleAccessRestricted, HourlyScheduleUnavailable
from slot_ingest import api_get, api_post
from photo_policy import allows_photos


def explicit_reviews(html, sid):
    dom=VisibleText()
    dom.feed(html)
    if any(msg in ' '.join(dom.parts) for msg in LIMIT_MSG):
        raise Pause('Place access notice',0)
    marker=re.search(r'window\.__APOLLO_STATE__\s*=\s*',html)
    if not marker:
        return {}
    state,_=json.JSONDecoder().raw_decode(html,marker.end())
    return observations(state,{}, {},sid) if isinstance(state,dict) else {}


def fill_reviews(sid, data, budget):
    if not data.get('reviews'):
        try:
            budget.before('place')
            review_data=explicit_reviews(request_html(sid,'review/visitor'),sid)
            if review_data.get('reviews'):
                data['reviews']=review_data['reviews']
        except HTTPError as exc:
            if exc.code in (401,403,429,503):
                budget.blocked(exc)
        except Pause as exc:
            budget.blocked(exc)
        except (SourcePaused,ValueError,URLError,TimeoutError):
            pass


def metadata(shop,budget):
    if not allows_photos(shop):
        return 'category-review',{}
    sid=str(shop['id'])
    budget.before('place')
    rec,notice,_=parse_place(request_html(sid),sid)
    category=VERIFIED_CATEGORIES.get(rec['category_detail'])
    listed = {shop.get('category'), *(shop.get('categories') or [])}
    if category not in {'네일','헤어'} or category not in listed:
        return 'category-review',{}
    data={'placeId':sid,'sourceCategory':rec['category_detail'],'availabilityNotice':bool(notice),
          'photos':rec['images']['gallery'],'contacts':rec.get('contacts',[]),**rec['_observations']}
    for field in ('phone','virtualPhone'):
        if rec.get(field):
            data[field]=rec[field]
    fill_reviews(sid,data,budget)
    return 'observed',data


class NoticeDeferred(Exception):
    """Place verification could not run; retain the previous snapshot."""


def fast_slots(shop,budget,place_budget=None):
    sid=str(shop['id'])
    notice=shop.get('notice_status')=='notice_present' or shop.get('availability_notice') is True
    if notice:
        place = place_budget or budget
        try:
            place.before('place')
            _,notice_now,_=parse_place(request_html(sid),sid)
        except SourcePaused as exc:
            raise NoticeDeferred() from exc
        except (HTTPError, Pause) as exc:
            if isinstance(exc, HTTPError) and exc.code not in (401,403,429,503):
                raise
            place.blocked(exc)
            raise NoticeDeferred() from None
    else:
        notice_now=False
    start=datetime.now(KST).date()
    try:
        data=slots_for(shop,start.isoformat(),(start+timedelta(days=2)).isoformat(),deadline=budget.deadline,
                       before_request=lambda:budget.before('booking'),after_request=lambda:None)
    except HourlyScheduleUnavailable:
        return 'no-calendar',{}
    if data is None: return 'no-booking-item',{}
    if notice_now and not data['slots']: return 'notice-empty',{}
    data['noticeChecked']=notice
    data['noticeStatus']=('notice_present' if notice_now else 'notice_not_seen') if notice else None
    data['summary']=[s for s in data['summary'] if s['times']]
    try:
        result=api_post('/internal/shops/daily-slots',{'id':sid,'observedAt':shop['_at'],'data':data})
    except Exception:
        raise RuntimeError('Internal daily-slot write failed') from None
    if result['applied'] and not notice:
        notify(sid,result['newSlots'])
    return ('updated' if result['applied'] else 'not-eligible'),{}


def due_targets(kind, limit=64, nationwide=False):
    # Scheduling delays can repeatedly land on the same wall-clock partition.
    # The private queries retrieve only due shops. Each source request remains serial.
    lanes = [[], []]
    for part in ([8] if nationwide else range(8)):
        page = api_get(f'/internal/shops/public-metadata?kind={kind}&part={part}&limit={limit}')
        if not page['ready']:
            return None
        for row in page['targets']:
            lanes[int(row['lane'])].append(row)
    def age(row):
        return row['attempted'] or '', str(row['id'])
    # The national API already interleaves photo and non-photo shops.
    preferred, fair = [deque(rows if nationwide and kind=='slots' else sorted(rows, key=age)) for rows in lanes]
    if preferred and fair and age(fair[0]) < age(preferred[0]):
        preferred, fair = fair, preferred
    ordered = []
    while (preferred or fair) and len(ordered) < limit:
        for lane in (preferred, fair):
            if lane and len(ordered) < limit:
                ordered.append(lane.popleft())
    return ordered


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('kind',choices=['slots','metadata'])
    args=parser.parse_args()
    kind=args.kind
    limit=max(1,min(480,int(os.getenv("BATCH_LIMIT") or (400 if kind=="slots" else 70))))
    budget=SourceBudget(time.monotonic()+max(30,min(510,int(os.getenv("RUN_SECONDS") or 510))), source='booking' if kind=='slots' else 'place')
    place_budget=SourceBudget(budget.deadline,source="place")
    counts=Counter()
    targets=[]
    reason=None
    priority=0
    try:
        budget.check()
        targets=due_targets(kind, limit, nationwide=True)
        if targets is None:
            raise RuntimeError('Refresh queue unavailable')
        for shop in targets:
            budget.check()
            priority+=int(shop['lane']==0)
            observed=stamp()
            shop['_at']=observed
            try:
                if kind=='metadata':
                    outcome,data=metadata(shop,budget)
                else:
                    try:
                        outcome,data=fast_slots(shop,budget,place_budget)
                    except NoticeDeferred:
                        reason='Notice checks deferred'
                        continue
            except (Pause,ScheduleAccessRestricted) as exc:
                budget.blocked(exc)
                raise SourcePaused('Source restriction persisted') from None
            except HTTPError as exc:
                if exc.code in (401,403,429,503):
                    budget.blocked(exc)
                    raise SourcePaused('Source restriction persisted') from None
                if exc.code not in (404,410):
                    raise RuntimeError('Shop source or internal API error') from None
                outcome,data='unavailable',{}
            except (ValueError,URLError,TimeoutError) as exc:
                if time.monotonic()>=budget.deadline:
                    break
                outcome,data='unavailable',{}
            result=api_post('/internal/shops/public-metadata',
                     {'id':str(shop['id']),'kind':kind,'observedAt':observed,'outcome':outcome,'data':data})
            if type(result.get('applied')) is not bool:
                raise RuntimeError('Invalid internal refresh acknowledgement')
            counts[outcome if result['applied'] else 'skipped_changed'] += 1
    except SourcePaused as pause:
        reason=str(pause)
    completed=sum(counts.values())
    report_run('전국 예약 슬롯' if kind=='slots' else '일반샵 정보', targets=len(targets),
               priority=priority, completed=completed, deferred=len(targets)-completed,
               updated=counts['updated' if kind=='slots' else 'observed'],
               outcomes=dict(counts), reason=reason, source_status=budget.restriction_status)
    if budget.restriction_status:
        raise SystemExit(1)


if __name__=='__main__':
    main()
