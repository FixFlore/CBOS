# Questionnaire PDF generator

Regenerates the fillable questionnaire PDFs in `docs/interview/` (full + per department, SQ and EN)
after editing the texts in `build.py`. Requires Python with `pymupdf`, and the project's
Playwright Chromium (`npx playwright install chromium`).

```bash
cd docs/interview/source
python build.py                                        # writes *.html here
node print-all.cjs ../../.. raw                         # prints raw PDFs into ./raw
python fill.py raw ..                                   # adds form fields, writes final PDFs
```

Input areas are recognised by their marker tints in `build.py` (CSS): answer boxes, lines, empty
table cells, checkboxes. Keep those colours unique when changing the design.
