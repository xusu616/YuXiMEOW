"""Publish only explicitly reviewed posts and the media they reference."""
import hashlib
import json
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / ".local"
SITE = ROOT / "site"


def main():
    source = json.loads((LOCAL / "capture/collected.json").read_text(encoding="utf-8"))
    selection = json.loads((LOCAL / "review.json").read_text(encoding="utf-8"))
    mapping = json.loads((LOCAL / "media-map.json").read_text(encoding="utf-8"))
    approved = set(selection["approvedPostIds"])
    media_files = {}
    manifest_path = SITE / "data/media-manifest.json"
    previous_manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    (SITE / "media").mkdir(parents=True, exist_ok=True)
    (SITE / "data").mkdir(parents=True, exist_ok=True)

    def asset(url):
        item = mapping[url]
        relative = "media/" + item["file"]
        destination = SITE / relative
        shutil.copyfile(LOCAL / "media" / item["file"], destination)
        media_files[relative] = {
            "bytes": destination.stat().st_size,
            "sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
        }
        return relative

    raw_profile = source["profile"]
    handle = raw_profile["screen_name"]
    profile = {
        "id": raw_profile["id"], "handle": handle, "name": raw_profile["name"],
        "description": raw_profile["description"], "location": raw_profile["location"],
        "url": raw_profile["url"], "joined": raw_profile["joined"],
        "following": raw_profile["following"], "followers": raw_profile["followers"],
        "sourcePostCount": raw_profile["statuses"],
        "avatar": asset(raw_profile["avatar_url"].replace("_normal", "_400x400")),
        "banner": asset(raw_profile["banner_url"]),
    }
    posts = []
    fetched_timeline = []
    for raw in source["posts"]:
        own = raw["author"]["screen_name"] == handle
        repost = (raw.get("reposted_by") or {}).get("screen_name") == handle
        if not (own or repost):
            continue
        fetched_timeline.append(raw)
        if raw["id"] not in approved:
            continue
        media = []
        for item in (raw.get("media") or {}).get("all", []):
            media.append({
                "type": item["type"], "src": asset(item["url"]),
                "width": item["width"], "height": item["height"],
                "poster": asset(item["thumbnail_url"]) if item.get("thumbnail_url") else None,
                "alt": f"动态配图（{len(media) + 1}）" if item["type"] == "photo" else "动态视频",
            })
        author = raw["author"]
        posts.append({
            "id": raw["id"], "text": raw["text"], "url": raw["url"],
            "timestamp": raw["created_timestamp"], "createdAt": raw["created_at"],
            "author": {"name": author["name"], "handle": author["screen_name"],
                       "avatar": profile["avatar"] if own else asset(author["avatar_url"])},
            "isRepost": repost, "replyTo": raw.get("replying_to"),
            "media": media,
            "counts": {"replies": raw["replies"], "reposts": raw["reposts"],
                       "likes": raw["likes"], "views": raw.get("views"), "bookmarks": raw.get("bookmarks")},
            "facets": (raw.get("raw_text") or {}).get("facets", []),
        })
    if {post["id"] for post in posts} != approved:
        raise ValueError("Review contains IDs outside the captured timeline")
    posts.sort(key=lambda post: post["timestamp"], reverse=True)
    archive = {
        "schemaVersion": 1, "profile": profile, "posts": posts,
        "archive": {
            "capturedAt": source["capturedAt"],
            "source": "https://api.fxtwitter.com/2/profile/" + handle,
            "sourcePostCount": profile["sourcePostCount"], "fetchedPostCount": len(fetched_timeline),
            "publishedPostCount": len(posts), "omittedPostCount": len(fetched_timeline) - len(posts),
            "sourceCountDifference": profile["sourcePostCount"] - len(fetched_timeline),
            "ownPostCount": sum(not post["isRepost"] for post in posts),
            "repostCount": sum(post["isRepost"] for post in posts),
            "mediaPostCount": sum(bool(post["media"]) for post in posts),
            "mediaBytes": sum(item["bytes"] for item in media_files.values()),
            "complete": False,
            "note": f"主页显示 {profile['sourcePostCount']} 条；公开接口合并取得 {len(fetched_timeline)} 条，部分内容未收录。已删除或无法读取的动态不在本存档中。",
            "feeds": source["reports"],
        },
    }
    # Remove only files previously managed by this publisher. Rejected or removed
    # posts must not leave unreferenced media in the next deployment.
    for relative in set(previous_manifest) - set(media_files):
        stale = (SITE / relative).resolve()
        if not stale.is_relative_to((SITE / "media").resolve()):
            raise ValueError("Invalid path in previous media manifest")
        stale.unlink(missing_ok=True)
    (SITE / "data/archive.json").write_text(json.dumps(archive, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    (SITE / "data/media-manifest.json").write_text(json.dumps(media_files, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(archive["archive"], ensure_ascii=True))


if __name__ == "__main__":
    main()
