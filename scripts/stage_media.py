"""Download archival media into ignored staging; publish only after review."""
import concurrent.futures
import hashlib
from io import BytesIO
import json
from pathlib import Path
import sys
import urllib.request

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / ".local"
MEDIA = LOCAL / "media"
MAX_BYTES = 100_000_000


def download(item):
    url, kind = item
    digest = hashlib.sha256(url.encode()).hexdigest()[:20]
    destination = MEDIA / (digest + (".mp4" if kind == "video" else ".webp"))
    if destination.exists():
        return url, {"file": destination.name, "bytes": destination.stat().st_size, "kind": kind}
    request = urllib.request.Request(url, headers={"User-Agent": "YuXiMEOW-Archive/1.0"})
    with urllib.request.urlopen(request, timeout=40) as response:
        content = response.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise ValueError("Media file exceeds the entire 100 MB budget")
    metadata = {"file": destination.name, "kind": kind, "sourceBytes": len(content)}
    if kind == "video":
        destination.write_bytes(content)
    else:
        with Image.open(BytesIO(content)) as original:
            image = ImageOps.exif_transpose(original).convert("RGB")
            image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            image.save(destination, "WEBP", quality=84, method=6)
            metadata.update({"width": image.width, "height": image.height})
    metadata["bytes"] = destination.stat().st_size
    return url, metadata


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    MEDIA.mkdir(parents=True, exist_ok=True)
    data = json.loads((LOCAL / "capture/collected.json").read_text(encoding="utf-8"))
    urls = {}
    profile = data["profile"]
    urls[profile["avatar_url"].replace("_normal", "_400x400")] = "image"
    urls[profile["banner_url"]] = "image"
    review_images = [("avatar", next(iter(urls))), ("banner", profile["banner_url"])]
    for post in data["posts"]:
        own = post["author"]["screen_name"] == profile["screen_name"]
        repost = (post.get("reposted_by") or {}).get("screen_name") == profile["screen_name"]
        if not (own or repost):
            continue
        if repost:
            urls[post["author"]["avatar_url"]] = "image"
        for media in (post.get("media") or {}).get("all", []):
            kind = "video" if media["type"] in ("video", "gif") else "image"
            urls[media["url"]] = kind
            if kind == "image":
                review_images.append((post["id"], media["url"]))
            if media.get("thumbnail_url"):
                urls[media["thumbnail_url"]] = "image"
                review_images.append((post["id"] + " video", media["thumbnail_url"]))
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        mapping = dict(executor.map(download, urls.items()))
    total = sum(item["bytes"] for item in mapping.values())
    if total > MAX_BYTES:
        raise ValueError(f"Media exceeds 100 MB: {total}")
    (LOCAL / "media-map.json").write_text(json.dumps(mapping, indent=2), encoding="utf-8")
    columns, width, height = 4, 280, 300
    sheet = Image.new("RGB", (columns * width, ((len(review_images) + columns - 1) // columns) * height), "#e6e6e6")
    draw = ImageDraw.Draw(sheet)
    for index, (label, url) in enumerate(review_images):
        image = Image.open(MEDIA / mapping[url]["file"])
        image.thumbnail((width - 12, height - 34))
        x, y = (index % columns) * width, (index // columns) * height
        sheet.paste(image, (x + (width - image.width) // 2, y + 25))
        draw.text((x + 8, y + 6), label, fill="black")
    sheet.save(LOCAL / "review.jpg", quality=88)
    print(json.dumps({"files": len(mapping), "mediaBytes": total, "reviewImages": len(review_images)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
