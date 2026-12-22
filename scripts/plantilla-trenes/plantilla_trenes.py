# -*- coding: utf-8 -*-
"""Plantilla Word SIAJ con identidad de Trenes Argentinos Operaciones.

Uso:
    from plantilla_trenes import Doc
    d = Doc("Título del documento", "Subtítulo opcional")
    d.ficha([("Fecha", "27/11/2026"), ...])
    d.h1("1. Sección"); d.p("Texto"); d.bullets([...])
    d.tabla(["#", "Prueba", "Estado"], filas, anchos_cm=[1, 10, 3], col_estado=2)
    Doc(..., apaisado=True) arma A4 horizontal (ancho útil 25,7 cm en vez de 17).
    d.guardar("salida.docx")

Ejecutado directo (py plantilla_trenes.py salida.docx) genera la plantilla vacía de ejemplo.
"""
import os, sys
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

AQUI = os.path.dirname(os.path.abspath(__file__))
LOGO = os.path.join(AQUI, "logo_trenes.png")

# Paleta Trenes Argentinos (logo + header de SIAJ)
AZUL = "242C4F"        # azul del logo
AZUL_OSC = "0B2545"    # header de la app
AZUL_CLARO = "E9EBF2"  # filas alternas / fichas
GRIS = "6B7280"
ESTADOS = {"OK": "C6EFCE", "Falla": "FFC7CE", "Observación": "FFEB9C", "Bloqueado": "FFEB9C",
           "Pendiente": "E5E7EB", "N/A": "E5E7EB"}
FUENTE = "Arial"


def _rgb(h):
    return RGBColor.from_string(h)


def _shade(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement("w:shd"); sh.set(qn("w:val"), "clear"); sh.set(qn("w:color"), "auto"); sh.set(qn("w:fill"), fill)
    tcPr.append(sh)


def _borde_inferior(par, color=AZUL, size=12):
    pPr = par._p.get_or_add_pPr(); b = OxmlElement("w:pBdr"); bt = OxmlElement("w:bottom")
    for k, v in (("val", "single"), ("sz", str(size)), ("space", "4"), ("color", color)):
        bt.set(qn("w:" + k), v)
    b.append(bt); pPr.append(b)


def _borde_superior(par, color=AZUL, size=6):
    pPr = par._p.get_or_add_pPr(); b = OxmlElement("w:pBdr"); bt = OxmlElement("w:top")
    for k, v in (("val", "single"), ("sz", str(size)), ("space", "4"), ("color", color)):
        bt.set(qn("w:" + k), v)
    b.append(bt); pPr.append(b)


def _campo(run, instr):
    for t, extra in (("begin", None), (None, instr), ("end", None)):
        if t:
            e = OxmlElement("w:fldChar"); e.set(qn("w:fldCharType"), t); run._r.append(e)
        else:
            e = OxmlElement("w:instrText"); e.set(qn("xml:space"), "preserve"); e.text = extra; run._r.append(e)


def _bordes_tabla(t, color="C9CEDC"):
    tblPr = t._tbl.tblPr; b = OxmlElement("w:tblBorders")
    for lado in ("top", "left", "bottom", "right", "insideH", "insideV"):
        e = OxmlElement("w:" + lado); e.set(qn("w:val"), "single"); e.set(qn("w:sz"), "4"); e.set(qn("w:color"), color)
        b.append(e)
    tblPr.append(b)


class Doc:
    def __init__(self, titulo, subtitulo=None, pie="SIAJ · Sistema Inteligente de Asuntos Jurídicos · Uso interno",
                 apaisado=False):
        self.d = d = Document()
        s = d.sections[0]
        if apaisado:
            from docx.enum.section import WD_ORIENT
            s.orientation = WD_ORIENT.LANDSCAPE
            s.page_height, s.page_width = Cm(21.0), Cm(29.7)
        else:
            s.page_height, s.page_width = Cm(29.7), Cm(21.0)
        self.ancho = A = 25.7 if apaisado else 17.0  # ancho útil en cm
        s.left_margin = s.right_margin = Cm(2); s.top_margin = Cm(2.6); s.bottom_margin = Cm(2)
        s.header_distance = Cm(1); s.footer_distance = Cm(0.9)

        st = d.styles["Normal"]; st.font.name = FUENTE; st.font.size = Pt(10)
        st.element.rPr.rFonts.set(qn("w:eastAsia"), FUENTE)
        st.paragraph_format.space_after = Pt(4)
        for nombre, tam in (("Heading 1", 13), ("Heading 2", 11)):
            h = d.styles[nombre]; h.font.name = FUENTE; h.font.size = Pt(tam); h.font.bold = True
            h.font.color.rgb = _rgb(AZUL)
            rf = h.element.rPr.rFonts  # quitar fuentes de tema para que tome Arial
            for a in ("w:asciiTheme", "w:hAnsiTheme", "w:eastAsiaTheme", "w:cstheme"):
                if rf.get(qn(a)) is not None: del rf.attrib[qn(a)]
            h.paragraph_format.space_before = Pt(14); h.paragraph_format.space_after = Pt(6)
        d.styles["List Bullet"].font.name = FUENTE

        # Encabezado: logo a la izquierda, sistema a la derecha, línea azul
        hdr = s.header
        ht = hdr.add_table(rows=1, cols=2, width=Cm(A))
        izq, der = ht.rows[0].cells; izq.width = Cm(A - 6); der.width = Cm(6)
        izq.paragraphs[0].add_run().add_picture(LOGO, height=Cm(0.9))
        dp = der.paragraphs[0]; dp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        r = dp.add_run("SIAJ"); r.bold = True; r.font.size = Pt(11); r.font.color.rgb = _rgb(AZUL)
        dp2 = der.add_paragraph(); dp2.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        r = dp2.add_run("Sistema Inteligente de Asuntos Jurídicos"); r.font.size = Pt(7.5); r.font.color.rgb = _rgb(GRIS)
        from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT as VA
        izq.vertical_alignment = der.vertical_alignment = VA.BOTTOM
        hp = hdr.paragraphs[0]; hp.paragraph_format.space_after = Pt(0)
        hdr._element.remove(hp._p); hdr._element.append(hp._p)  # párrafo con la línea, debajo de la tabla
        _borde_inferior(hp, AZUL, 12)
        hp.paragraph_format.line_spacing = Pt(2)

        # Pie: texto + página N de M
        ft = s.footer.add_table(rows=1, cols=2, width=Cm(A))
        fi, fd = ft.rows[0].cells; fi.width = Cm(A - 4); fd.width = Cm(4)
        top = s.footer.paragraphs[0]; _borde_inferior(top, AZUL, 6); top.paragraph_format.line_spacing = Pt(2)
        s.footer._element.remove(top._p); s.footer._element.insert(0, top._p)
        r = fi.paragraphs[0].add_run(pie); r.font.size = Pt(8); r.font.color.rgb = _rgb(GRIS)
        fp = fd.paragraphs[0]; fp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        r = fp.add_run("Página "); r.font.size = Pt(8); r.font.color.rgb = _rgb(GRIS)
        r = fp.add_run(); r.font.size = Pt(8); r.font.color.rgb = _rgb(GRIS); _campo(r, "PAGE")
        r = fp.add_run(" de "); r.font.size = Pt(8); r.font.color.rgb = _rgb(GRIS)
        r = fp.add_run(); r.font.size = Pt(8); r.font.color.rgb = _rgb(GRIS); _campo(r, "NUMPAGES")

        # Banda de título
        t = d.add_table(rows=1, cols=1); t.alignment = WD_TABLE_ALIGNMENT.CENTER
        c = t.rows[0].cells[0]; _shade(c, AZUL); c.width = Cm(A)
        p = c.paragraphs[0]; p.paragraph_format.space_before = Pt(8); p.paragraph_format.space_after = Pt(2 if subtitulo else 8)
        r = p.add_run(titulo); r.bold = True; r.font.size = Pt(16); r.font.color.rgb = _rgb("FFFFFF")
        if subtitulo:
            p2 = c.add_paragraph(); p2.paragraph_format.space_after = Pt(8)
            r = p2.add_run(subtitulo); r.font.size = Pt(10.5); r.font.color.rgb = _rgb("D6DAE6")
        d.add_paragraph()

    # --- contenido ---
    def h1(self, t): return self.d.add_heading(t, level=1)
    def h2(self, t): return self.d.add_heading(t, level=2)

    def p(self, t, negrita=False, gris=False):
        par = self.d.add_paragraph(); r = par.add_run(t); r.bold = negrita
        if gris: r.font.color.rgb = _rgb(GRIS)
        return par

    def bullets(self, items):
        for t in items: self.d.add_paragraph(t, style="List Bullet")

    def nota(self, t):
        """Recuadro destacado (fondo azul claro, barra azul)."""
        tb = self.d.add_table(rows=1, cols=1); c = tb.rows[0].cells[0]; _shade(c, AZUL_CLARO); c.width = Cm(self.ancho)
        tcPr = c._tc.get_or_add_tcPr(); b = OxmlElement("w:tcBorders"); l = OxmlElement("w:left")
        for k, v in (("val", "single"), ("sz", "24"), ("color", AZUL)): l.set(qn("w:" + k), v)
        b.append(l); tcPr.append(b)
        par = c.paragraphs[0]; par.paragraph_format.space_before = Pt(4); par.paragraph_format.space_after = Pt(4)
        par.add_run(t).font.size = Pt(9.5)
        self.d.add_paragraph()

    def ficha(self, pares, anchos_cm=(4, 13)):
        t = self.d.add_table(rows=0, cols=2); _bordes_tabla(t)
        for k, v in pares:
            cells = t.add_row().cells
            _shade(cells[0], AZUL_CLARO)
            r = cells[0].paragraphs[0].add_run(k); r.bold = True; r.font.size = Pt(9); r.font.color.rgb = _rgb(AZUL)
            cells[1].paragraphs[0].add_run(v).font.size = Pt(9)
            for i, w in enumerate(anchos_cm): cells[i].width = Cm(w)
        self.d.add_paragraph()

    def tabla(self, headers, filas, anchos_cm, col_estado=None):
        t = self.d.add_table(rows=1, cols=len(headers)); _bordes_tabla(t)
        for i, h in enumerate(headers):
            c = t.rows[0].cells[i]; _shade(c, AZUL)
            r = c.paragraphs[0].add_run(h); r.bold = True; r.font.size = Pt(9); r.font.color.rgb = _rgb("FFFFFF")
        # repetir encabezado en cada página
        trPr = t.rows[0]._tr.get_or_add_trPr(); e = OxmlElement("w:tblHeader"); e.set(qn("w:val"), "true"); trPr.append(e)
        for n, fila in enumerate(filas):
            cells = t.add_row().cells
            for i, v in enumerate(fila):
                r = cells[i].paragraphs[0].add_run(str(v)); r.font.size = Pt(9)
                if col_estado is not None and i == col_estado:
                    r.bold = True; _shade(cells[i], ESTADOS.get(v, "FFFFFF"))
                    cells[i].paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
                elif n % 2 == 1:
                    _shade(cells[i], "F6F7FA")
        for row in t.rows:
            for i, w in enumerate(anchos_cm): row.cells[i].width = Cm(w)
        self.d.add_paragraph()

    def guardar(self, ruta):
        self.d.save(ruta)


if __name__ == "__main__":
    salida = sys.argv[1] if len(sys.argv) > 1 else "Plantilla_SIAJ_Trenes.docx"
    d = Doc("Título del documento", "Subtítulo o descripción breve")
    d.ficha([("Fecha", "dd/mm/aaaa"), ("Ambiente", "QAS / PRD"), ("Autor", "Nombre y rol"), ("Alcance", "Qué cubre el documento")])
    d.h1("1. Sección principal")
    d.p("Texto del documento. Reemplazar este párrafo.")
    d.nota("Recuadro destacado para avisos o conclusiones importantes.")
    d.h2("1.1 Subsección")
    d.bullets(["Punto uno", "Punto dos"])
    d.h1("2. Tabla de ejemplo")
    d.tabla(["#", "Descripción", "Resultado", "Estado"],
            [("1", "Caso de ejemplo", "Resultado obtenido", "OK"),
             ("2", "Otro caso", "Detalle", "Observación"),
             ("3", "Caso con falla", "Detalle", "Falla")],
            [1, 6, 7.5, 2.5], col_estado=3)
    d.guardar(salida)
    print("ok", salida)
