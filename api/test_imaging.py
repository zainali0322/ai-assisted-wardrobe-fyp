# Offline tests for photo cleanup and garment crop (no keys needed): python test_imaging.py
import io
from PIL import Image
import imaging


def jpeg(w, h, color=(200, 30, 30), exif_orientation=None):
    im = Image.new("RGB", (w, h), color)
    out = io.BytesIO()
    if exif_orientation:
        exif = Image.Exif()
        exif[0x0112] = exif_orientation
        im.save(out, "JPEG", exif=exif)
    else:
        im.save(out, "JPEG")
    return out.getvalue()


def size(data):
    return Image.open(io.BytesIO(data)).size


# --- normalize ---
assert imaging.normalize(b"not an image") is None
assert imaging.normalize(b"") is None
big = imaging.normalize(jpeg(4000, 3000))
assert max(size(big)) == imaging.MAX_SIDE                                   # chhoti ho gayi
assert size(imaging.normalize(jpeg(300, 200, exif_orientation=6))) == (200, 300)   # phone ki ghoomi hui photo seedhi
png = io.BytesIO(); Image.new("RGBA", (50, 50), (0, 0, 0, 0)).save(png, "PNG")
flat = Image.open(io.BytesIO(imaging.normalize(png.getvalue())))
assert flat.mode == "RGB" and flat.getpixel((10, 10)) == (255, 255, 255)    # transparent hissa safed

# --- valid_box ---
assert imaging.valid_box([100, 200, 800, 700])
assert not imaging.valid_box(None) and not imaging.valid_box([1, 2, 3])
assert not imaging.valid_box([0, 0, 1000, 1000])                            # poori photo: crop ka fayda nahi
assert not imaging.valid_box([100, 100, 150, 150])                          # bohot chhota
assert not imaging.valid_box([800, 200, 100, 700])                          # ulta
assert not imaging.valid_box(["a", "b", "c", "d"]) and not imaging.valid_box([-5, 0, 500, 500])

# --- crop ---
photo = imaging.normalize(jpeg(1000, 1000))
cropped = imaging.crop_to_box(photo, [250, 250, 750, 750])                  # beech ka aadha hissa + 6% jagah
w, h = size(cropped)
assert 560 <= w <= 580 and 560 <= h <= 580, (w, h)                          # ~500 + 2*30
assert imaging.crop_to_box(photo, [0, 0, 1000, 1000]) == photo              # galat box: photo jaisi hai waisi
assert imaging.crop_to_box(photo, None) == photo
edge = size(imaging.crop_to_box(photo, [0, 0, 600, 600]))                   # kinare par box photo se bahar nahi jata
assert edge[0] <= 1000 and edge[1] <= 1000
tall = imaging.normalize(jpeg(3000, 3000))
assert max(size(imaging.crop_to_box(tall, [100, 100, 900, 900]))) <= imaging.OUT_SIDE
# --- shrink_for_vision ---
bigphoto = imaging.normalize(jpeg(4000, 3000))
small = imaging.shrink_for_vision(bigphoto)
assert max(size(small)) == 768 and len(small) < len(bigphoto) / 2          # chhoti aur halki
assert size(small)[0] / size(small)[1] > 1.3                               # aspect ratio wahi (4:3)
assert size(imaging.shrink_for_vision(jpeg(300, 200))) == (300, 200)       # pehle se chhoti: size nahi badhta
print("IMAGING OK")
