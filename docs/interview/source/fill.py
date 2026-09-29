# Turns the printed questionnaires into fillable PDFs: every marker-tinted area becomes a form field.
# Usage: python fill.py <raw-dir> <project-docs-interview-dir>
import os, sys
import pymupdf

RAW, OUT = sys.argv[1], sys.argv[2]

# marker fill (RGB 0-255) -> field kind; see CSS in build.py
KINDS = {(253, 251, 247): "area", (252, 249, 243): "line", (251, 247, 240): "cell", (246, 240, 230): "check"}

NAMES = {
    "products": ("Produktet", "Products"), "kitchens": ("Kuzhinat", "Kitchens"),
    "pricing": ("Cmimet-Shitja", "Pricing-Sales"), "export": ("Eksporti", "Export"),
    "stock": ("Magazina", "Warehouse"),
}

def target(raw_name):
    base = raw_name.replace(".raw.pdf", "")
    lang = base.rsplit("-", 1)[1]
    if base.startswith("questionnaire-"):
        return ("CiaoBerto-Pyetesori-SQ.pdf" if lang == "sq" else "CiaoBerto-Questionnaire-EN.pdf")
    key = base.split("-")[1]
    sq, en = NAMES[key]
    return os.path.join("departments", lang,
                        f"CiaoBerto-Pyetesori-{sq}-SQ.pdf" if lang == "sq" else f"CiaoBerto-Questionnaire-{en}-EN.pdf")

def make(src, dst):
    doc = pymupdf.open(src)
    n = 0
    for pno, page in enumerate(doc):
        seen = []
        for g in page.get_drawings():
            f = g.get("fill")
            if not f:
                continue
            kind = KINDS.get(tuple(round(x * 255) for x in f))
            r = g["rect"]
            if not kind or r.width < 5 or any(abs(r.x0 - s.x0) < 1 and abs(r.y0 - s.y0) < 1 for s in seen):
                continue
            seen.append(r)
            n += 1
            w = pymupdf.Widget()
            w.field_name = f"p{pno + 1}_{n}"
            w.rect = r
            if kind == "check":
                w.field_type = pymupdf.PDF_WIDGET_TYPE_CHECKBOX
            else:
                w.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT
                w.text_font = "Helv"
                w.text_fontsize = 9
                if kind in ("area", "cell"):
                    w.field_flags = pymupdf.PDF_TX_FIELD_IS_MULTILINE
            page.add_widget(w)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    doc.save(dst, garbage=3, deflate=True)
    return len(doc), n

for name in sorted(os.listdir(RAW)):
    if name.endswith(".raw.pdf"):
        dst = os.path.join(OUT, target(name))
        pages, fields = make(os.path.join(RAW, name), dst)
        print(f"{os.path.relpath(dst, OUT)}: {pages} pages, {fields} fields")
