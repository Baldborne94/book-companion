"""Local rendering for explicit Opus requests. No network, filenames or EXIF in output."""
import base64
import io
import re
import zipfile


class AmbiguousPages(ValueError):
    pass


def pages(total, before, limit):
    if before is not None and (type(before) is not int or not 1 < before <= total):
        raise AmbiguousPages()
    n = before - 1 if before is not None else total
    if n <= limit:
        return list(range(n))
    # Adjacent pairs preserve reactions. Read the end in sequence.
    tail = min(8, limit // 2)
    pairs = (limit - tail) // 2
    return [i * (n - tail) // pairs + j for i in range(pairs) for j in (0, 1)] + list(range(n-tail, n))


def ordered(archive):
    files = [f for f in archive.infolist() if not f.is_dir() and
             not f.filename.lower().endswith((".xml", ".txt", ".nfo", ".json"))]
    if not files or any(not re.search(r"\.(jpe?g|png|webp)$", f.filename, re.I)
                        or any(s.startswith((".", "__")) for s in f.filename.split("/")) for f in files):
        raise AmbiguousPages()
    # Avoid a discrepancy with KOReader on archives with mixed sort conventions.
    keys = [f.filename.casefold() for f in files]
    natural = lambda s: [int(x) if x.isdigit() else x for x in re.split(r"([0-9]+)", s)]
    if len(set(keys)) != len(keys) or sorted(keys) != sorted(keys, key=natural):
        raise AmbiguousPages()
    return sorted(files, key=lambda x: x.filename.casefold())


def jpeg(image):
    from PIL import Image, ImageOps
    if image.width * image.height > 32_000_000 or getattr(image, "n_frames", 1) != 1:
        raise AmbiguousPages()
    image.thumbnail((1250, 1500))
    flat = ImageOps.exif_transpose(image).convert("RGBA")
    page = Image.new("RGB", flat.size, "white")
    page.paste(flat, mask=flat.getchannel("A"))
    for quality in (82, 65, 50):
        stream = io.BytesIO()
        page.save(stream, format="JPEG", quality=quality)
        if stream.tell() < 340000:
            return base64.b64encode(stream.getvalue()).decode("ascii")
        page.thumbnail((850, 1050))
    raise AmbiguousPages()


def sample(path, before, label, limit=36):
    from PIL import Image
    result = []
    if path.suffix.lower() == ".cbz":
        with zipfile.ZipFile(path) as archive:
            files = ordered(archive)
            for i in pages(len(files), before, limit):
                if files[i].file_size > 32_000_000:
                    raise AmbiguousPages()
                with Image.open(io.BytesIO(archive.read(files[i]))) as image:
                    result.append((f"{label} page {i+1}", jpeg(image)))
    else:
        import pymupdf
        with pymupdf.open(path) as doc:
            if not doc.is_pdf or doc.needs_pass:
                raise AmbiguousPages()
            for i in pages(len(doc), before, limit):
                page = doc[i]
                scale = 1500 / max(page.rect.width, page.rect.height)
                pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False, annots=False)
                result.append((f"{label} page {i+1}", jpeg(Image.frombytes("RGB", (pix.width, pix.height), pix.samples))))
    return result
