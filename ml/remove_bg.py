"""Offline background removal for your clothes photos. Runs on YOUR laptop, not on the free server
(the AI model needs ~540 MB of RAM, more than the free 512 MB server has).

Install once (64-bit Python needed):   pip install "rembg[cpu]" pillow
Run:                                   python ml/remove_bg.py photos_in photos_out

Every photo in photos_in becomes a cut-out PNG in photos_out (garment only, cropped tight).
Then add those PNGs through the app (Add > Gallery). The server puts them on a white background.
"""
import sys
from pathlib import Path

from PIL import Image, ImageOps
from rembg import new_session, remove

EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MODEL = "silueta"   # small (43 MB). "u2netp" is smaller (4.6 MB) but rougher. Try both on your photos.


def main(src_dir: str, out_dir: str) -> None:
    src, out = Path(src_dir), Path(out_dir)
    if not src.is_dir():
        sys.exit(f"Folder not found: {src}")
    out.mkdir(parents=True, exist_ok=True)
    session = new_session(MODEL)
    done = 0
    for path in sorted(src.iterdir()):
        if path.suffix.lower() not in EXTENSIONS:
            continue
        image = ImageOps.exif_transpose(Image.open(path)).convert("RGB")   # phone rotation fix
        image.thumbnail((1600, 1600))
        cutout = remove(image, session=session)
        box = cutout.getbbox()                  # tight crop around the garment
        if box:
            cutout = cutout.crop(box)
        cutout.save(out / (path.stem + ".png"))
        done += 1
        print("done:", path.name)
    print(f"{done} photo(s) saved in {out}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python ml/remove_bg.py <photos_in> <photos_out>")
    main(sys.argv[1], sys.argv[2])
