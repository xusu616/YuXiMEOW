"""Read public FxEmbed timelines into ignored local staging files for review."""
import concurrent.futures
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HANDLE = "Yuxi520Lingyue"
ROOT = Path(__file__).resolve().parents[1]
STAGING = ROOT / ".local" / "capture"
USER_AGENT = "YuXiMEOW-Archive/1.0 (+https://github.com/xusu616/YuXiMEOW)"


def fetch(path):
    request = urllib.request.Request(
        "https://api.fxtwitter.com" + path,
        headers={"User-Agent": USER_AGENT},
    )
    with urllib.request.urlopen(request, timeout=35) as response:
        payload = json.load(response)
    if payload.get("code") != 200:
        raise ValueError(f"Upstream response: {payload.get('code')}")
    return payload


def collect_feed(feed, parameters):
    cursor = None
    seen_cursors = set()
    collected = {}
    report = {"feed": feed, "pages": [], "exhausted": False}
    for page in range(1, 31):
        query = {"count": 100, **parameters}
        if cursor:
            query["cursor"] = cursor
        endpoint = f"/2/profile/{HANDLE}/{feed}?{urllib.parse.urlencode(query)}"
        try:
            payload = fetch(endpoint)
        except (urllib.error.URLError, ValueError, TimeoutError) as error:
            report["error"] = str(error)
            break
        suffix = "replies" if parameters else feed
        (STAGING / f"{suffix}-{page:02}.json").write_text(
            json.dumps(payload, ensure_ascii=False), encoding="utf-8"
        )
        entries = payload["results"]
        for entry in entries:
            if entry.get("type") == "status" and entry.get("id"):
                collected[entry["id"]] = entry
        report["pages"].append({"number": page, "returned": len(entries)})
        print(f"{suffix}: page {page}, {len(entries)} entries", flush=True)
        next_cursor = (payload.get("cursor") or {}).get("bottom")
        if not entries or not next_cursor:
            report["exhausted"] = True
            break
        if next_cursor in seen_cursors:
            report["error"] = "Upstream repeated a pagination cursor"
            break
        seen_cursors.add(next_cursor)
        cursor = next_cursor
        time.sleep(0.6)
    else:
        report["error"] = "Reached 30-page collection limit"
    return list(collected.values()), report


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    STAGING.mkdir(parents=True, exist_ok=True)
    profile = fetch(f"/2/profile/{HANDLE}")["user"]
    jobs = [("statuses", {}), ("statuses", {"with_replies": "1"}), ("media", {})]
    entries = {}
    reports = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
        futures = [executor.submit(collect_feed, *job) for job in jobs]
        for future in futures:
            posts, report = future.result()
            reports.append(report)
            entries.update({post["id"]: post for post in posts})
    result = {"profile": profile, "posts": list(entries.values()), "reports": reports,
              "capturedAt": datetime.now(timezone.utc).isoformat()}
    (STAGING / "collected.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    own = [p for p in entries.values() if p["author"]["screen_name"].lower() == HANDLE.lower()]
    print(json.dumps({"own": len(own), "all_with_context": len(entries), "profile_total": profile["statuses"], "reports": reports}, ensure_ascii=False))


if __name__ == "__main__":
    main()
