"""Turns full-size photos into web images and lists them in works.js.

  1. Put the photos in  originals/   (JPG, PNG, TIFF or WebP). A .zip straight from Google Drive is fine too.
     Names are read like this:   Fairy tale 70-100cm.JPG      title and size
                                 Fresco 40-50cm.oil.jpg       ... and "oil" or "huile" for oil on canvas
                                 A touch,60-80cm,oil,2005.jpg  ... and a year
  2. pip install pillow
  3. python tools/prepare.py

All photos have to be in originals/ each time: a painting whose photo is gone is taken off the list.
Text you edited in works.js is kept.
"""
import colorsys
import hashlib
import io
import json
import re
import unicodedata
import zipfile
from pathlib import Path

from PIL import Image, ImageCms, ImageOps

# ---- settings ----

# The walk at the start of the gallery, in this order (titles as they appear on the site)
FEATURED = ["Enchanted forest", "Canoes at the edge of the sea", "Two sunflowers", "Underwater bioformes", "Fairy tale"]

# Spelling in the file names -> on the site
TITLES = {
    "A tree with gosts": "A tree with ghosts",
    "BLUE GLOVE": "Blue glove",
    "Childrens train": "Children's train",
    "Construction with yellow mens": "Construction with yellow men",
    "Forresrt in fire": "Forest on fire",
    "Frangmented landscape": "Fragmented landscape",
    "Golgen cutouts": "Golden cutouts",
    "Guitares": "Guitars",
    "Hous of rectangles": "House of rectangles",
    "Mens affairs": "Men's affairs",
    "Owi": "Owl",
    "Totems sous- marine": "Totems sous-marins",
}

# Thin strips of wall or frame at the edges of the photos are cut off.
# In percent: left, top, right, bottom. TRIM_ALL is for every photo, TRIM for single ones.
TRIM_ALL = (0.5, 0.5, 0.5, 0.5)
TRIM = {
    "Canoes at the edge of the sea": (0.5, 1.1, 1.7, 1),
    "Two sunflowers": (1.2, 0.7, 0.5, 0.6),
    "Fairy tale": (0.5, 0.8, 0.9, 0.5),
    "Pear tree": (0.5, 0.8, 1.1, 0.8),
    "Garden and flowers": (0.5, 0.7, 0.6, 1),
    "Old guitar": (0.6, 0.6, 1, 0.8),
}

# Longest side of each copy, in pixels
FULL = 2000  # the walk and the full view
SMALL = 900  # the columns
TINY = 160  # the thumbnails beside the walk
POOR = 1000  # photos smaller than this are reported

# ---- places ----

ROOT = Path(__file__).resolve().parent.parent
ORIGINALS = ROOT / "originals"
IMAGES = ROOT / "images"
LIST = ROOT / "works.js"
LIST_START = (
    '/* The paintings. Edit titles, years, sizes and wall colours here. "featured": 1, 2, 3 ... puts one in the walk. */\n'
    "export const works = "
)
PHOTO_TYPES = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"}
CYRILLIC = dict(
    zip("абвгдежзийклмнопрстуфхцчшщъьюя", "a b v g d e zh z i y k l m n o p r s t u f h ts ch sh sht a y yu ya".split())
)
Image.MAX_IMAGE_PIXELS = 400_000_000


# ---- reading the photos ----


def is_photo(name):
    return Path(name).suffix.lower() in PHOTO_TYPES and not Path(name).name.startswith("._")


def find_photos():
    """Every photo in originals/, in folders and zip files as well: pairs of its name and a way to read it."""
    found = {}
    for path in sorted(ORIGINALS.rglob("*")):
        if is_photo(path.name):
            found[path.name] = path.read_bytes
        elif path.suffix.lower() == ".zip":
            archive = zipfile.ZipFile(path)
            for entry in archive.infolist():
                if is_photo(entry.filename):
                    found[Path(entry.filename).name] = lambda archive=archive, entry=entry: archive.read(entry)
    # a fixed shuffle, so that neighbours in the alphabet do not hang side by side
    return sorted(found.items(), key=lambda photo: hashlib.md5(photo[0].encode()).hexdigest())


def load(data):
    """The photo the right way up, in the colours that browsers use."""
    image = Image.open(io.BytesIO(data))
    profile = image.info.get("icc_profile")
    image = ImageOps.exif_transpose(image)
    if profile:
        try:
            source = ImageCms.ImageCmsProfile(io.BytesIO(profile))
            image = ImageCms.profileToProfile(image, source, ImageCms.createProfile("sRGB"), outputMode="RGB")
        except (ImageCms.PyCMSError, OSError):
            pass  # a broken colour profile: use the colours as they are
    return image.convert("RGB")


def trim(image, title):
    left, top, right, bottom = TRIM.get(title, TRIM_ALL)
    width, height = image.size
    return image.crop((
        round(width * left / 100),
        round(height * top / 100),
        round(width * (1 - right / 100)),
        round(height * (1 - bottom / 100)),
    ))


def read_name(name):
    """Title, year, medium and size, as far as the file name tells."""
    size = re.search(r"(\d{2,3})\s*[-xх×]\s*(\d{2,3})", name)
    title = name[: size.start()] if size else name.split(",")[0]
    title = re.sub(r"\s+", " ", title).strip(" ,.-_")
    title = re.sub(r"^\d+[\s._-]+", "", title)
    rest = (name[size.end():] if size else name).lower()
    year = re.search(r"(?:19|20)\d\d", rest)
    is_oil = re.search(r"\b(oil|huile)\b|масло", rest)
    return {
        "title": TITLES.get(title, title),
        "year": year[0] if year else "",
        "medium": "oil on canvas" if is_oil else "",
        "size": f"{size[1]} × {size[2]} cm" if size else "",
    }


# ---- making the web images ----


def file_name(title, taken):
    """The title in plain letters, for use in a web address. Never one that is taken."""
    latin = "".join(CYRILLIC.get(letter, letter) for letter in title.lower())
    latin = unicodedata.normalize("NFKD", latin).encode("ascii", "ignore").decode()
    name = re.sub(r"[^a-z0-9]+", "-", latin).strip("-") or "painting"
    while name in taken:
        name += "-b"
    return name


def save_copy(image, name, longest_side, quality=84):
    copy = image.copy()
    copy.thumbnail((longest_side, longest_side), Image.LANCZOS)
    copy.save(IMAGES / name, quality=quality, progressive=True, optimize=True)
    return copy.size


def wall_colour(image):
    """The painting's leading colour, softened enough to hang it on and read text over."""
    reduced = image.resize((120, 120)).quantize(8)
    palette = reduced.getpalette()
    best_score, best_hue, best_saturation = -1, 0, 0
    for count, index in reduced.getcolors():
        red, green, blue = (value / 255 for value in palette[index * 3 : index * 3 + 3])
        hue, lightness, saturation = colorsys.rgb_to_hls(red, green, blue)
        score = count * (0.15 + saturation * (1 - abs(2 * lightness - 1)))  # common and vivid
        if score > best_score:
            best_score, best_hue, best_saturation = score, hue, saturation
    soft = colorsys.hls_to_rgb(best_hue, 0.80, min(best_saturation, 0.5))
    return "#" + "".join(f"{round(value * 255):02x}" for value in soft)


# ---- the list ----


def read_list():
    """What works.js says now, by the name of the photo."""
    if not LIST.exists():
        return {}
    listed = re.search(r"works\s*=\s*(\[.*\])", LIST.read_text("utf-8"), re.S | re.I)
    return {work["source"]: work for work in json.loads(listed[1])} if listed else {}


def write_list(works):
    LIST.write_text(LIST_START + json.dumps(works, ensure_ascii=False, indent=1) + ";\n", "utf-8")


def prepare(source, image, before, taken):
    """Makes the copies of one painting. Gives its entry for the list; whatever was edited there before wins."""
    details = read_name(Path(source).stem)
    image = trim(image, details["title"])
    name = file_name(details["title"], taken)
    taken.add(name)

    work = {"source": source, **details, "wall": wall_colour(image)}
    if details["title"] in FEATURED:
        work["featured"] = FEATURED.index(details["title"]) + 1
    work.update(before)
    work["image"], work["small"] = f"images/{name}.jpg", f"images/{name}-small.jpg"
    work["w"], work["h"] = save_copy(image, f"{name}.jpg", FULL)
    save_copy(image, f"{name}-small.jpg", SMALL)
    work.pop("tiny", None)
    if work.get("featured"):
        work["tiny"] = f"images/{name}-tiny.jpg"
        save_copy(image, f"{name}-tiny.jpg", TINY, quality=80)
    return work


def main():
    photos = find_photos()
    if not photos:
        raise SystemExit("No photos found in originals/")
    IMAGES.mkdir(exist_ok=True)
    before, works, taken, poor = read_list(), [], set(), []
    for source, read in photos:
        try:
            image = load(read())
        except Exception as problem:  # one bad file should not stop the others
            print("SKIPPED", source, "-", problem)
            continue
        work = prepare(source, image, before.get(source, {}), taken)
        works.append(work)
        if max(image.size) < POOR:
            poor.append(f"{work['title']} ({image.width} x {image.height})")
    write_list(works)

    print(f"{len(works)} paintings listed in works.js")
    if poor:
        print("Small photos, better ones would help:", "; ".join(poor))
    missing = [title for title in FEATURED if title not in {work["title"] for work in works}]
    if missing:
        print("Not found for the walk:", ", ".join(missing))


if __name__ == "__main__":
    main()
