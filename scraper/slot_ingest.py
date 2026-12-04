"""샥 슬롯 수집 (GitHub Actions용, 자급자족).

- 대상은 Supabase shops 테이블에서 읽음 (biz_id 있는 가게 = 네이버 온라인 예약)
- 네이버 hourlySchedule API로 향후 7일 빈자리 조회 (브라우저 X, stdlib만)
- Supabase slots 테이블에 갱신 (해당 날짜창 비우고 INSERT)

env: SUPABASE_URL, SUPABASE_SECRET_KEY  (GitHub Actions Secrets에서 주입)
     API_BASE_URL, INTERNAL_API_KEY     (빈자리 알림 dispatch용 — 없으면 알림만 skip)
로컬 실행 시엔 같은 폴더의 .env 도 읽음.
"""
import json, random, os, re, sys, time, urllib.request, urllib.error, zlib
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DAYS = 3  # 오늘부터 3일치 (앱은 주로 '내일'만 봄 → 7일은 과함, DB 절약)

# env (Actions의 os.environ 우선, 없으면 로컬 .env)
ENV = dict(os.environ)
_local = Path(__file__).parent / ".env"
if _local.exists():
    for line in _local.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            ENV.setdefault(k.strip(), v.strip())
# 요청 예산을 공유하며 논리 샤드를 차례로 확인한다.
SHARD = int(ENV.get("SHARD", "0"))
NUM_SHARDS = int(ENV.get("NUM_SHARDS", "1"))
# 시간 예산(초) — 이만큼 지나면 수집 멈추고 받은 것만 저장 → 타임아웃으로 죽지 않음
BUDGET_SEC = int(ENV.get("BUDGET_SEC", "780"))  # 13분 스크랩 후 저장 (job timeout 24분, 네이버 노출은 13분)

GQL = "https://m.booking.naver.com/graphql?opName=hourlySchedule"
QUERY = ("query hourlySchedule($scheduleParams: ScheduleParams){schedule(input:$scheduleParams)"
         "{bizItemSchedule{hourly{unitStartTime bookingCount occupiedBookingCount stock "
         "unitStock unitBookingCount minBookingCount maxBookingCount "
         "isBusinessDay isSaleDay isHoliday isUnitBusinessDay isUnitSaleDay}}}}")


def _api_base_key():
    base = (ENV.get("API_BASE_URL") or "").rstrip("/")
    key = ENV.get("INTERNAL_API_KEY") or ""
    if not base or not key:
        raise RuntimeError("API_BASE_URL/INTERNAL_API_KEY 미설정")
    return base, key


def api_get(path, tries=4):
    base, key = _api_base_key()
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(f"{base}{path}", method="GET", headers={"X-Internal-Key": key})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code < 500:
                raise
            last = e
        except Exception as e:
            last = e
        time.sleep(2 * (attempt + 1))
    raise last


def api_post(path, payload, tries=4):
    base, key = _api_base_key()
    data = json.dumps(payload).encode()
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(f"{base}{path}", data=data, method="POST",
                headers={"Content-Type": "application/json", "X-Internal-Key": key})
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code < 500:
                raise
            last = e
        except Exception as e:
            last = e
        time.sleep(2 * (attempt + 1))
    raise last


def slot_sync(payload):
    """슬롯을 백엔드 internal API(POST /internal/slots/sync)로 RDS에 동기화.
    백엔드가 날짜창 교체 + 오늘 신규 슬롯 판정까지 처리. 반환 {inserted, newCount, newSlots}."""
    base = (ENV.get("API_BASE_URL") or "").rstrip("/")
    key = ENV.get("INTERNAL_API_KEY") or ""
    if not base or not key:
        raise RuntimeError("API_BASE_URL/INTERNAL_API_KEY 미설정 — 슬롯 동기화 불가")
    url = f"{base}/internal/slots/sync"
    data = json.dumps(payload).encode()
    last = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, data=data, method="POST",
                headers={"Content-Type": "application/json", "X-Internal-Key": key})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code < 500:
                raise
            last = e
        except Exception as e:
            last = e
        time.sleep(2 * (attempt + 1))
    raise last


def notify_new_slots(new_by_shop):
    """새로 생긴 빈자리(오늘~모레)를 백엔드 알림 엔드포인트로 밀어준다.
    new_by_shop = {shopId: [(날짜, "HH:MM"), ...]}. 백엔드가 즐겨찾기·주변은 오늘만,
    '빈자리 알림 신청'(slot_alerts)은 신청한 날짜·시간과 맞는 것만 골라 보낸다.

    백엔드(syak_BE)의 POST /notifications/internal/dispatch 가
    즐겨찾기·주변 대상을 찾아 FCM 푸시 + 알림 저장을 한다.
    - 실패해도 슬롯 수집엔 영향 없게 best-effort.
    - API_BASE_URL / INTERNAL_API_KEY 없으면 조용히 skip (로컬 실행 등).
    """
    base = (ENV.get("API_BASE_URL") or "").rstrip("/")
    key = ENV.get("INTERNAL_API_KEY") or ""
    if not base or not key:
        print("   ℹ️ 알림 skip (API_BASE_URL/INTERNAL_API_KEY 미설정)")
        return
    if not new_by_shop:
        return

    # 알림엔 shopName/lat/lng 가 필요 → 대상 샵 메타 조회
    sids = list(new_by_shop.keys())
    meta = {}
    for i in range(0, len(sids), 200):
        chunk = ",".join(str(x) for x in sids[i:i+200])
        try:
            for r in api_get(f"/internal/shops/meta?ids={chunk}").get("shops", []):
                meta[r["id"]] = r
        except Exception:
            pass

    events = []
    for sid, times in new_by_shop.items():
        m = meta.get(sid)
        if not m:
            continue
        for d, tm in times:
            events.append({"shopId": str(sid), "shopName": m.get("name") or "샵",
                           "shopLat": m.get("lat"), "shopLng": m.get("lng"),
                           "slotDate": d, "slotTime": tm})
    if not events:
        return

    url = f"{base}/notifications/internal/dispatch"
    # 백엔드가 한 요청 안의 같은 샵 빈자리를 알림 1개로 묶는다 → 한 샵의 시간들이 두 요청으로
    # 쪼개지지 않게 샵 단위로 끊어 보낸다(200건 근처에서 샵 경계로 자름).
    batches, cur = [], []
    for ev in events:
        if len(cur) >= 200 and cur[-1]["shopId"] != ev["shopId"]:
            batches.append(cur)
            cur = []
        cur.append(ev)
    if cur:
        batches.append(cur)
    sent = 0
    for batch in batches:
        body = json.dumps({"events": batch}).encode()
        try:
            req = urllib.request.Request(url, data=body, method="POST",
                headers={"Content-Type": "application/json", "X-Internal-Key": key})
            with urllib.request.urlopen(req, timeout=30) as r:
                r.read()
            sent += len(batch)
        except Exception as e:
            print(f"   ⚠️ 알림 dispatch 실패: {e}")
    print(f"🔔 새 빈자리 알림: {len(new_by_shop)}곳 / {sent}건 dispatch")


def load_targets(legacy=False):
    """biz_id 있는 가게 = 온라인 예약 가능. 백엔드 internal API(RDS)에서 타깃 로드.
    item_ids(전 디자이너/서비스) × biz_type 포함."""
    out = api_get("/internal/shops/targets" + ("?legacy=1" if legacy else "")).get("targets", [])
    if NUM_SHARDS > 1:  # 이 러너 담당 샤드만 (안정적 해시 분할)
        out = [r for r in out if zlib.crc32(str(r["id"]).encode()) % NUM_SHARDS == SHARD]
    return out


def expand_tasks(targets):
    """샵 → (shop_id, biz_type, biz_id, item_id) 작업으로 펼침.
    item_ids(전 디자이너) 있으면 전부, 없으면 단일 item_id 폴백."""
    tasks = []
    for t in targets:
        bt = t.get("biz_type") or 13
        items = t.get("item_ids") or ([t["item_id"]] if t.get("item_id") else [])
        for it in items:
            if it:
                tasks.append({"id": t["id"], "biz_type": bt, "biz_id": t["biz_id"], "item_id": str(it)})
    return tasks


class HourlyScheduleUnavailable(ValueError):
    """The item exists, but does not publish an hourly calendar."""


class ScheduleAccessRestricted(ValueError):
    """The source asks the collector to stop requesting schedules."""


def decode_slots(raw, start=None, end=None):
    if not isinstance(raw, dict):
        raise ValueError("Invalid schedule envelope")
    if raw.get("errors"):
        if re.search(r"rate.limit|too many requests|forbidden|요청.{0,12}(제한|초과)|접근.{0,8}제한",
                     json.dumps(raw["errors"], ensure_ascii=False), re.I):
            raise ScheduleAccessRestricted("Schedule access restricted")
        raise ValueError("Schedule returned errors")
    item_schedule = raw
    for field in ("data", "schedule", "bizItemSchedule"):
        item_schedule = item_schedule.get(field) if isinstance(item_schedule, dict) else None
    if not isinstance(item_schedule, dict):
        raise ValueError("Incomplete schedule")
    if isinstance(item_schedule, dict) and "hourly" in item_schedule and item_schedule["hourly"] is None:
        raise HourlyScheduleUnavailable("Hourly calendar not provided; previous slots preserved")
    hourly = item_schedule.get("hourly")
    if not isinstance(hourly, list):
        raise ValueError("Schedule missing; preserving previous slots")
    result = []
    for row in hourly:
        if not isinstance(row, dict) or not isinstance(row.get("isUnitBusinessDay"), bool) or not isinstance(row.get("isUnitSaleDay"), bool):
            raise ValueError("Invalid schedule row")
        value = row.get("unitStartTime", "")
        if not isinstance(value, str) or not re.match(r"^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}", value):
            raise ValueError("Invalid schedule time")
        datetime.fromisoformat(value)
        if start and end and not start <= value[:10] <= end:
            raise ValueError("Calendar outside requested date window")
        if not row["isUnitBusinessDay"] or not row["isUnitSaleDay"]:
            continue
        if row.get("isBusinessDay") is False or row.get("isSaleDay") is False or row.get("isHoliday") is True:
            continue
        if "stock" not in row or "bookingCount" not in row:
            raise ValueError("Missing schedule capacity")
        stock, booked = row["stock"], row["bookingCount"]
        if booked is None and start is not None:
            raise ValueError("Unknown booking count")
        if any(v is not None and (type(v) is not int or v < 0) for v in (stock, booked)):
            raise ValueError("Invalid schedule capacity")
        # Naver's public booking UI uses unit capacity when daily stock is null,
        # then takes the minimum of daily and unit remaining capacity.
        unit, unit_booked = row.get("unitStock"), row.get("unitBookingCount")
        occupied = row.get("occupiedBookingCount") or 0
        if "unitStock" in row:
            if type(unit) is not int or type(unit_booked) is not int or unit < 0 or unit_booked < 0:
                raise HourlyScheduleUnavailable("Unknown unit capacity; previous snapshot preserved")
            if type(occupied) is not int or occupied < 0:
                raise ValueError("Invalid occupied capacity")
            daily_left = unit if stock is None else stock - (booked or 0) - occupied
            remaining = min(daily_left, unit - unit_booked)
        elif stock is None:
            raise HourlyScheduleUnavailable("Unknown capacity; previous snapshot preserved")
        else:
            remaining = stock - (booked or 0) - occupied
        minimum = row.get("minBookingCount") or 1
        maximum = row.get("maxBookingCount")
        if type(minimum) is not int or minimum < 0 or (maximum is not None and (type(maximum) is not int or maximum < 0)):
            raise ValueError("Invalid booking limits")
        if remaining < max(1, minimum) or (maximum and maximum < minimum):
            continue
        result.append((value[:10], value[11:16]))
    return result


def fetch_slots(biz_type, biz_id, item_id, start_ymd, end_ymd, tries=3, budget=None):
    pl = {"operationName": "hourlySchedule", "variables": {"scheduleParams": {
        "businessTypeId": int(biz_type), "businessId": biz_id, "bizItemId": item_id,
        "startDateTime": f"{start_ymd}T00:00:00", "endDateTime": f"{end_ymd}T23:59:59",
        "fixedTime": True, "includesHolidaySchedules": True}}, "query": QUERY}
    raw = None
    for attempt in range(tries):
        if budget:
            budget.before("booking")
        try:
            req = urllib.request.Request(GQL, data=json.dumps(pl).encode(), method="POST",
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=20) as r:
                if r.headers.get_content_type() == "text/html":
                    raise ScheduleAccessRestricted("Unexpected booking access page")
                raw = json.loads(r.read())
            break
        except urllib.error.HTTPError as exc:
            if exc.code in (401,403,429,503) or attempt == tries - 1:
                raise
            time.sleep(0.5 * (attempt + 1))
        except ScheduleAccessRestricted:
            raise
        except Exception:
            if attempt == tries - 1:
                raise
            time.sleep(0.5 * (attempt + 1))
    return [(day, tm + ":00") for day, tm in decode_slots(raw, start_ymd, end_ymd)]


def clean_item_name(name):
    """item 이름 정리 — '[지점]' 류 접두 제거 + 길이 컷."""
    n = (name or "").strip()
    n = re.sub(r"^\[[^\]]*\]\s*", "", n)        # 앞 [..] 제거
    n = re.sub(r"\s*-\s*.*?(원|이벤트).*$", "", n)  # ' - 29,000원' 류 꼬리 제거
    n = n.strip(" ·-")
    return (n[:14] or "예약")


def resume_legacy_targets(targets, cursor):
    if cursor is None:
        random.shuffle(targets)
        return targets, 0
    targets = sorted(targets, key=lambda item: str(item["id"]))
    position = json.loads(cursor.read_text())["nextPosition"] if cursor.is_file() else 0
    if type(position) is not int or position < 0:
        raise ValueError("Invalid legacy progress position")
    position %= max(1, len(targets))
    return targets[position:] + targets[:position], position


def checkpoint_legacy(cursor, position, targets, completed, total):
    if cursor is None:
        return
    # Incomplete shops remain first on the next run. A fully inspected unavailable
    # shop advances the cursor without replacing its last confirmed calendar.
    advanced = 0
    for shop in targets:
        if completed[shop["id"]] != total[shop["id"]]:
            break
        advanced += 1
    if not advanced:
        return
    pending = cursor.with_suffix(".tmp")
    pending.write_text(json.dumps({"nextPosition": (position + advanced) % len(targets)}))
    pending.replace(cursor)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as output:
            output.write("progress=true\n")


def main():
    # KST 기준 오늘 (Actions는 UTC라 +9)
    kst = timezone(timedelta(hours=9))
    today = datetime.now(kst).date()
    start_ymd = today.strftime("%Y-%m-%d")
    tomorrow_ymd = (today + timedelta(days=1)).strftime("%Y-%m-%d")
    end_ymd = (today + timedelta(days=DAYS - 1)).strftime("%Y-%m-%d")

    from general_source_budget import SourceBudget, SourcePaused
    budget = SourceBudget(time.monotonic() + BUDGET_SEC, source="booking")
    try:
        budget.check()
    except SourcePaused:
        print("Shared source cooldown; no legacy slot observations or writes")
        return
    cursor = Path(ENV["LEGACY_SLOT_CURSOR"]) if ENV.get("LEGACY_SLOT_CURSOR") else None
    targets, position = resume_legacy_targets(load_targets(legacy=True), cursor)
    # Keep all service items for a shop together; only complete shops are saved.
    tasks = expand_tasks(targets)
    # shop_id → {item_id: 이름} (상세 표시용)
    name_map = {t["id"]: {str(it.get("id")): it.get("name") for it in (t.get("items") or [])} for t in targets}
    print(f"📡 슬롯 수집: {len(targets)}곳 / item(디자이너·서비스) {len(tasks)}건, {start_ymd} ~ {end_ymd}")

    # (shop_id, date, time) 기준 합집합 — 한 디자이너라도 비면 그 시간 예약가능
    seen = {}
    item_tmrw = {}  # (shop_id, item_id) → 내일 빈 시간 set {"14:00", ...}
    ok = err = 0
    err_shops = set()  # 한 item이라도 실패한 샵 → 슬롯 손대지 않음(옛 데이터 보존)
    shop_total = Counter(t["id"] for t in tasks)  # 샵별 총 item 작업 수
    shop_done = Counter()                          # 샵별 성공한 작업 수
    t0 = time.time()
    deadline = t0 + BUDGET_SEC                      # 예산 초과 시 멈추고 받은 것만 저장
    timed_out = False
    restricted = False
    completed = Counter()
    for t in tasks:
        if time.time() > deadline:
            timed_out = True
            break
        try:
            for d, tm in fetch_slots(t["biz_type"],t["biz_id"],t["item_id"],start_ymd,end_ymd,budget=budget):
                key = (t["id"], d, tm)
                if key not in seen:  # 합집합 dedupe
                    seen[key] = {"shop_id": t["id"], "biz_id": t["biz_id"], "item_id": t["item_id"],
                                 "slot_date": d, "start_time": tm}
                if d == tomorrow_ymd:
                    ik = (t["id"], t["item_id"])
                    item_tmrw.setdefault(ik, set()).add(tm[:5])  # "14:00:00" → "14:00"
            ok += 1
            shop_done[t["id"]] += 1
        except SourcePaused:
            timed_out = True
            break
        except (ScheduleAccessRestricted,urllib.error.HTTPError) as exc:
            if isinstance(exc,ScheduleAccessRestricted) or exc.code in (401,403,429,503):
                budget.blocked(exc)
                restricted = True
                break
            err += 1
            err_shops.add(t["id"])
        except (ValueError,urllib.error.URLError,TimeoutError):
            err += 1
            err_shops.add(t["id"])
        completed[t["id"]] += 1
    # 모든 item이 성공한 샵만 갱신. 미완(예산초과)·실패 샵은 옛 슬롯 보존 → 빈자리 증발 방지.
    safe_ids = [sid for sid in shop_total if shop_done[sid] == shop_total[sid] and sid not in err_shops]
    safe_set = set(safe_ids)
    if not safe_ids:
        print(f"No complete shop observations to commit: tasks={len(tasks)} successful_items={ok} failed_items={err} "
              f"budget_or_pause={timed_out} source_restricted={restricted}")
        checkpoint_legacy(cursor, position, targets, completed, shop_total)
        if err and not ok and not (timed_out or restricted):
            raise RuntimeError("All attempted legacy slot observations failed")
        return
    rows = [v for v in seen.values() if v["shop_id"] in safe_set]
    print(f"   조회: 성공 {ok} 실패 {err}{' ⏱️예산초과(부분저장)' if timed_out else ''} | 갱신 {len(safe_ids)}곳 | 빈슬롯 {len(rows)}행 | {time.time()-t0:.0f}초")

    # ── 슬롯을 백엔드 internal API로 RDS에 동기화 (Supabase egress 회피) ──
    # 백엔드가 날짜창 교체 + 신규 슬롯 판정(오늘~모레, 그 날짜에 기존 슬롯 있던 샵만 — 초기적재 제외)까지 처리한다.
    # 한 샵이 한 번에 아주 많이 늘면 취소가 아니라 재적재로 보고 알림 생략(도배 방지).
    MAX_NEW_PER_SHOP = 8
    sync_slots = [{"shopId": str(v["shop_id"]), "date": v["slot_date"], "startTime": v["start_time"][:5]} for v in rows]
    payload = {"startDate": start_ymd, "endDate": end_ymd,
               "shopIds": [str(s) for s in safe_ids], "slots": sync_slots}
    new_by_shop = {}
    try:
        resp = slot_sync(payload)
        if type(resp.get('inserted')) is not int or type(resp.get('newCount')) is not int or not isinstance(resp.get('newSlots'), list):
            raise ValueError('Invalid slot write acknowledgement')
        print(f"✅ RDS 동기화: {resp.get('inserted', 0)}행 ({start_ymd}~{end_ymd}) · 신규 {resp.get('newCount', 0)}")
        per_day = {}  # (샵, 날짜) → 시간들. 도배 방지 상한은 샵·날짜 단위
        for ns in resp.get("newSlots", []):
            per_day.setdefault((str(ns["shopId"]), str(ns["date"])[:10]), []).append(str(ns["startTime"])[:5])
        for (sid, d), ts in per_day.items():
            if len(ts) <= MAX_NEW_PER_SHOP:
                new_by_shop.setdefault(sid, []).extend((d, t) for t in ts)
    except Exception:
        raise RuntimeError("Slot snapshot write failed; summaries and notifications were not applied") from None
    try:
        notify_new_slots(new_by_shop)
    except Exception as e:
        print(f"   ⚠️ 알림 단계 예외(무시): {e}")

    # 상세용 item별 "내일" 빈 시간 요약 → shops.slot_summary 벌크 업서트
    # 같은 이름(디자이너/메뉴)끼리 시간 합치고, 자리 많은 순 top6 · item당 시간 top12
    summary = {}  # shop_id → {name: set(times)}
    for (sid, iid), times in item_tmrw.items():
        nm = clean_item_name(name_map.get(sid, {}).get(iid) or "예약")
        summary.setdefault(sid, {}).setdefault(nm, set()).update(times)
    sum_rows = []
    for tg in targets:  # 성공 샵만 갱신(자리 없으면 [] 초기화). 실패 샵은 요약도 보존.
        sid = tg["id"]
        if sid not in safe_set:
            continue
        by_name = summary.get(sid, {})
        items = sorted(({"name": n, "times": sorted(ts)[:12]} for n, ts in by_name.items()),
                       key=lambda x: -len(x["times"]))[:6]
        sum_rows.append({"id": sid, "slot_summary": items})
    up = 0
    for i in range(0, len(sum_rows), 500):
        try:
            r = api_post("/internal/shops/summary", {"rows": sum_rows[i:i+500]})
            if type(r.get("updated")) is not int:
                raise ValueError("Invalid summary acknowledgement")
            up += r["updated"]
        except Exception:
            raise RuntimeError("Slot summary write failed") from None
    print(f"✅ slot_summary 갱신(RDS): {up}곳")
    checkpoint_legacy(cursor, position, targets, completed, shop_total)
    # 초록핀(today_open)은 별도 가벼운 잡(today-open.yml)이 재계산 — 무거운 수집과 분리(타임아웃 방지)


def reconcile_today_open(start_ymd, now_hms):
    """초록핀(today_open) 재계산을 백엔드(RDS)에 위임 — 슬롯/샵 모두 RDS에서 처리."""
    r = api_post("/internal/shops/reconcile-today-open", {"date": start_ymd, "after": now_hms})
    print(f"🟢 today_open 재계산(RDS): 열림 {r.get('open', 0)}곳 (변경 {r.get('changed', 0)})")


def reconcile_main():
    """초록핀만 재계산하는 경량 진입점(today-open.yml용). 네이버 호출 없음 — RDS만."""
    kst = timezone(timedelta(hours=9))
    now = datetime.now(kst)
    reconcile_today_open(now.strftime("%Y-%m-%d"), now.strftime("%H:%M:%S"))


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "reconcile":
        reconcile_main()
    else:
        main()
