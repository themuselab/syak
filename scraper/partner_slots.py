"""Independent booking-only partner collector. Never fetch Place pages."""
import os
import time
from datetime import datetime, timedelta
from urllib.error import HTTPError
from collection_report import report_run
from general_source_budget import SourceBudget, SourcePaused
from partner_refresh import pages, slots_for, apply, stamp, KST
from slot_ingest import HourlyScheduleUnavailable, ScheduleAccessRestricted


def main():
    deadline = time.monotonic() + int(os.environ.get("PARTNER_BUDGET_SEC", "180"))
    limit = max(1, min(50, int(os.environ.get("PARTNER_LIMIT", "3"))))
    budget = SourceBudget(deadline, source="booking", partner_slots=True)
    counts = dict(targets=0, attempted=0, updated=0, unavailable=0, failed=0, deferred=0, last_success=None, reason=None)
    today = datetime.now(KST).date()
    targets = [shop for batch in pages("slots") for shop in batch if shop.get("due") and shop.get("biz_id") and (shop.get("item_ids") or shop.get("item_id"))]
    counts["targets"] = len(targets)
    # Rotate bounded batches so unavailable calendars cannot starve later shops.
    offset = (int(time.time() // 600) * limit) % max(1, len(targets))
    targets = (targets[offset:] + targets[:offset])[:limit]
    try:
        budget.check()
        for shop in targets:
            budget.check()
            counts["attempted"] += 1
            observed = stamp()
            try:
                data = slots_for(shop, today.isoformat(), (today + timedelta(days=2)).isoformat(), deadline,
                                 before_request=lambda: budget.before("booking"))
                if data is None:
                    counts["unavailable"] += 1
                    continue
                result = apply(shop, "slots", observed, data)
                if result.get("applied"):
                    counts["updated"] += 1
                    counts["last_success"] = observed
                    print(f"저장 완료 shop={shop['id']} slots={len(data['slots'])}", flush=True)
            except HourlyScheduleUnavailable as exc:
                counts["unavailable"] += 1
                print(f"확인 불가 shop={shop['id']}: {exc}", flush=True)
            except (HTTPError, ScheduleAccessRestricted) as exc:
                if isinstance(exc, ScheduleAccessRestricted) or exc.code in (401,403,429,503):
                    budget.blocked(exc)
                    raise SourcePaused("Booking source restricted") from None
                counts["failed"] += 1
                print(f"조회 실패 shop={shop['id']}: HTTP {exc.code}", flush=True)
            except SourcePaused:
                raise
            except Exception as exc:
                counts["failed"] += 1
                print(f"저장 보류 shop={shop['id']}: {type(exc).__name__}", flush=True)
    except SourcePaused as exc:
        counts["reason"] = str(exc)
    counts["deferred"] = counts["targets"] - counts["attempted"]
    report_run("파트너 예약 슬롯", **counts)
    return 1 if counts["failed"] or budget.restriction_status else 0


if __name__ == "__main__":
    raise SystemExit(main())
