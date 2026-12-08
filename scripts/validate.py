"""Verify archive integrity, media references and the publication size budget."""
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
LIMIT = 100_000_000


def validate():
    archive = json.loads((SITE / "data/archive.json").read_text(encoding="utf-8"))
    manifest = json.loads((SITE / "data/media-manifest.json").read_text(encoding="utf-8"))
    posts = archive["posts"]
    info = archive["archive"]
    ids = [post["id"] for post in posts]
    assert len(ids) == len(set(ids)), "Duplicate post IDs"
    assert len(posts) == info["publishedPostCount"]
    assert info["ownPostCount"] + info["repostCount"] == len(posts)
    assert info["fetchedPostCount"] - info["omittedPostCount"] == len(posts)
    assert sum(bool(post["media"]) for post in posts) == info["mediaPostCount"]
    assert info["complete"] is False, "Do not claim complete coverage without verification"
    assert all(re.fullmatch(r"\d+", post["id"]) for post in posts)
    assert [post["timestamp"] for post in posts] == sorted((post["timestamp"] for post in posts), reverse=True)
    references = {archive["profile"]["avatar"], archive["profile"]["banner"]}
    for post in posts:
        assert isinstance(post["text"], str)
        assert post["url"].startswith("https://x.com/")
        references.add(post["author"]["avatar"])
        for media in post["media"]:
            references.add(media["src"])
            if media["poster"]:
                references.add(media["poster"])
            assert media["type"] in ("photo", "video", "gif")
            assert media["width"] > 0 and media["height"] > 0
    assert references == set(manifest), "Manifest and referenced assets differ"
    for relative, metadata in manifest.items():
        path = (SITE / relative).resolve()
        assert path.is_relative_to((SITE / "media").resolve()), "Invalid media path"
        assert path.is_file(), f"Missing media: {relative}"
        assert path.stat().st_size == metadata["bytes"], f"File size mismatch: {relative}"
        assert hashlib.sha256(path.read_bytes()).hexdigest() == metadata["sha256"], f"Checksum mismatch: {relative}"
    actual_media = {path.relative_to(SITE).as_posix() for path in (SITE / "media").iterdir() if path.is_file()}
    assert actual_media == references, "Unreferenced media must not be published"
    assert sum(item["bytes"] for item in manifest.values()) == info["mediaBytes"]
    size = sum(path.stat().st_size for path in SITE.rglob("*") if path.is_file())
    assert size < LIMIT, f"Site exceeds 100 MB: {size}"
    index = (SITE / "index.html").read_text(encoding="utf-8")
    for relative in re.findall(r'(?:src|href)="([^"#]+)"', index):
        if not relative.startswith("https:"):
            assert (SITE / relative.split("?", 1)[0]).is_file(), f"Missing page asset: {relative}"
    print(f"PASS: {len(posts)} posts, {len(manifest)} local media files, {size / 1_000_000:.2f} MB; all references and SHA-256 checksums valid.")


if __name__ == "__main__":
    validate()
