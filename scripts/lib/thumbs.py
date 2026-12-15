"""Resize game thumbnails for scripts/gen-thumbs.js. Local tool, never part of the site.

Reads a JSON list of jobs on stdin: [{"src": path, "dst": path}], writes each as WebP with the
SHORT side scaled down to SHORT px (never up, so 200px sources stay 200px), and prints a JSON list
of results: [{"dst", "w", "h", "bytes"}] or [{"dst", "error"}].

Short side rather than long side because every place a thumbnail is shown crops it to a square or
4:3 box (object-fit: cover): fitting the long side would leave a wide picture too small to fill
the box. Needs Pillow with WebP support (pip install pillow).
"""
import json
import os
import sys

from PIL import Image, ImageOps

SHORT = 256       # tiles are ~110-200 CSS px, so this covers 1.3-2x screens
MAX_LONG = 512    # a very wide picture keeps no more than this
QUALITY = 80


def resize(src, dst):
    im = Image.open(src)
    im = ImageOps.exif_transpose(im)              # phone photos carry their rotation in EXIF
    has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
    im = im.convert("RGBA" if has_alpha else "RGB")
    w, h = im.size
    scale = min(1.0, SHORT / min(w, h), MAX_LONG / max(w, h))
    if scale < 1.0:
        im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    tmp = dst + ".tmp"
    im.save(tmp, "WEBP", quality=QUALITY, method=6)
    os.replace(tmp, dst)                          # never leave a half-written thumbnail behind
    return {"dst": dst, "w": im.size[0], "h": im.size[1], "bytes": os.path.getsize(dst)}


def main():
    jobs = json.load(sys.stdin)
    out = []
    for j in jobs:
        try:
            out.append(resize(j["src"], j["dst"]))
        except Exception as e:                    # one bad image must not stop the other 700
            out.append({"dst": j["dst"], "error": f"{type(e).__name__}: {e}"})
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
