"""Machine-readable result plus a human-readable GitHub summary."""
import json
import os
from datetime import datetime, timezone


def report_run(name, **counts):
    result = {"collector": name, "finished_at": datetime.now(timezone.utc).isoformat(), **counts}
    print(json.dumps(result, ensure_ascii=False), flush=True)
    text = f"### {name} 수집 결과\n\n" + "\n".join(f"- {key}: {value}" for key, value in counts.items()) + "\n"
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
            out.write(text)
    if not counts.get("updated"):
        print("::warning::실제 갱신 0건 — 작업 종료 상태와 데이터 갱신 여부를 구분하세요.", flush=True)
    return result
