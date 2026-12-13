"""Aggregate-only operational snapshot, no shop or account identifiers."""
import json
import os
from datetime import datetime, timezone
from urllib.request import Request, urlopen

from slot_ingest import api_get


def summary(groups, gates, now):
    lines = ["**샥 예약 데이터 점검**"]
    alerts = []
    for partner in (True, False):
        title = "파트너샵" if partner else "일반샵"
        row = next((g for g in groups if g["partner"] == partner), None)
        if not row or not row["targets"]:
            alerts.append(title+" 대상 없음")
            continue
        total = row["targets"]
        window = "30분" if partner else "26시간"
        lines.append(f"{title} · 예약 연결 {total:,}곳 · {window} 내 갱신 {row['fresh']:,}곳 "
                     f"({row['fresh']/total:.1%}) · 현재 빈자리 있는 샵 {row['open_shops']:,}곳")
        attempts = "" if partner else f"시도 {row['attempts_day']:,}곳 · "
        lines.append(f"24시간 {attempts}갱신 {row['updated_day']:,}곳")
        last = row.get("last_success")
        age = (now-datetime.fromisoformat(last.replace("Z","+00:00"))).total_seconds() if last else None
        if age is None or age > (1800 if partner else 7200):
            alerts.append(title+" 최근 갱신 지연")
        if age is not None:
            lines.append(f"마지막 성공 {max(0,int(age//60))}분 전")
    for source, state in gates.items():
        end = state.get("untilAt")
        if state["manualHold"] or (end and datetime.fromisoformat(end.replace("Z","+00:00")) > now):
            alerts.append(source+" 수집 대기")
    lines.extend("⚠ "+msg for msg in alerts)
    return "\n".join(lines), alerts


if __name__ == "__main__":
    if os.getenv("WEEKLY_AUDIT") == "true":
        a = api_get("/internal/shops/crawl-health?audit=1")["audit"]
        report = (
            f"### 주간 매장 점검 · {a['shops']:,}곳\n\n"
            f"- 가격 {a['priced']:,}곳 · 인스타그램 {a['instagram']:,}곳 · 포트폴리오 보관 {a['archived']:,}곳\n"
            f"- 플레이스 사진 검수용 보관 {a['place_archived']:,}장\n"
            f"- 업종 검토 {a['category_review']:,}곳 · 최근 정보 조회 불가 {a['unavailable']:,}곳\n"
            f"- 예약 상품 누락 {a['missing_item']:,}곳 · 여러 샵에서 사용하는 예약 사업자 ID {a['shared_ids']:,}개\n"
            "조회 불가는 폐업 확정이 아니며 자동 삭제하지 않습니다."
        )
        print(report)
        if os.getenv("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf8") as out:
                out.write(report+"\n")
        raise SystemExit(0)
    groups = api_get("/internal/shops/crawl-health")["groups"]
    gates = {s: api_get("/internal/shops/source-backoff?source="+s) for s in ("booking","place")}
    text, alerts = summary(groups,gates,datetime.now(timezone.utc))
    print(text)
    for msg in alerts:
        print("::warning::"+msg)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf8") as out:
            out.write(text.replace("\n","  \n")+"\n")
    if os.getenv("SEND_REPORT") == "true":
        payload=json.dumps({"content":text,"allowed_mentions":{"parse":[]}}).encode()
        try:
            with urlopen(Request(os.environ["DISCORD_WEBHOOK"],data=payload,
                                 headers={"Content-Type":"application/json","User-Agent":"SYAK Health/1.0"}),timeout=15):
                pass
        except Exception:
            raise SystemExit("Discord delivery failed") from None
