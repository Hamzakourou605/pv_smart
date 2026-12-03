"""Rendu Word fidèle au modèle institutionnel (logo conservé depuis base.docx)."""
import io
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

BASE = Path(__file__).resolve().parents[2] / "templates" / "word" / "base.docx"
C, J, R, L = (WD_ALIGN_PARAGRAPH.CENTER, WD_ALIGN_PARAGRAPH.JUSTIFY,
              WD_ALIGN_PARAGRAPH.RIGHT, WD_ALIGN_PARAGRAPH.LEFT)


def _run(p, text, size, bold=False):
    r = p.add_run(text)
    r.font.size, r.bold = Pt(size), bold
    rPr = r._r.get_or_add_rPr()
    f = OxmlElement("w:rFonts")
    for a in ("asciiTheme", "hAnsiTheme", "cstheme"):
        f.set(qn(f"w:{a}"), "majorBidi")
    rPr.insert(0, f)
    lang = OxmlElement("w:lang")
    lang.set(qn("w:val"), "fr-FR")
    rPr.append(lang)


def _par(doc, text="", size=14, bold=False, align=None, after=6, line=1.0):
    p = doc.add_paragraph()
    p.paragraph_format.space_after, p.paragraph_format.space_before = Pt(after), Pt(0)
    p.paragraph_format.line_spacing = line
    if align is not None:
        p.alignment = align
    if text:
        _run(p, text, size, bold)
    return p


def render_docx(contenu: dict) -> bytes:
    doc = Document(str(BASE))
    body, first = doc.element.body, True
    for child in list(body):  # on garde seulement le 1er paragraphe (logo)
        if child.tag == qn("w:sectPr"):
            continue
        if first and child.tag == qn("w:p"):
            first = False
            continue
        body.remove(child)
    _par(doc, size=22)
    _par(doc, size=22)
    _par(doc, contenu["titre"], 16, True, C)
    for h in contenu["entete"]:
        _par(doc, h, 16, True, C)
    _par(doc)
    long = sum(len(x) for x in contenu["corps"]) > 900
    for para in contenu["corps"]:
        _par(doc, para, 14, False, J, after=12, line=1.5 if long else 2.0)
    _par(doc)
    _par(doc, contenu["ligne_date"], 14, False, R, after=12, line=1.5)
    sig = contenu["signataires"]
    tbl = doc.add_table(rows=2, cols=len(sig))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    for ci, s in enumerate(sig):
        for ri, txt in enumerate((s["nom"], s["fonction"])):
            cell = tbl.cell(ri, ci)
            cell.width = Cm(8)
            p = cell.paragraphs[0]
            p.alignment = L if ci == 0 else R
            p.paragraph_format.keep_with_next = ri == 0
            _run(p, txt, 14)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def docx_text(data: bytes) -> list:
    """Relit un .docx généré (pour les tests et la vérification d'intégrité)."""
    d = Document(io.BytesIO(data))
    out = [p.text for p in d.paragraphs if p.text.strip()]
    for t in d.tables:
        out += [c.text for row in t.rows for c in row.cells]
    return out
