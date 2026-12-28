# -*- coding: utf-8 -*-
"""Ajustes del 28/12/2026 por las consultas 23 y 24 de desarrollo (GSP-1083).

  23: quita de «Equivalencias» la fila «Tarea nueva» de LJ_SC_03 (es una tarea existente que se conserva).
  24: «Registrar causal de finalización» se tilda sola al guardar la causal (Excel, docs 1 y 2, maestro).
En los docs 1 y 2 reemplaza además el Excel incrustado.

Uso: py hcm318_ajustes_28dic.py excel <entrada.xlsx> <salida.xlsx>
     py hcm318_ajustes_28dic.py <1|2|maestro> <entrada.docx> <salida.docx> [excel a incrustar]
"""
import os, sys, zipfile
from xml.sax.saxutils import escape
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

M = 'Ajuste 28/12/2026'
A = f' ({M})'
CAUSAL = 'Registrar causal de finalización'
doc, src, out = sys.argv[1:4]

if doc == 'excel':
    import openpyxl
    wb = openpyxl.load_workbook(src)
    E = wb['Equivalencias']
    sobra = [r[0].row for r in E.iter_rows(min_row=2) if r[6].value == 'LJ_SC_03' and r[3].value == 'Tarea nueva']
    assert len(sobra) == 1, sobra
    E.delete_rows(sobra[0])
    E.auto_filter.ref = E.dimensions
    n = 0
    for r in E.iter_rows(min_row=2):
        if r[5].value == CAUSAL:
            assert r[3].value == 'Tarea nueva'
            r[7].value = 'Se tilda sola al guardar la causal. Mientras no haya causal, queda pendiente.' + A
            n += 1
    assert n == 5, n
    wb.save(out)
    sys.exit(print('OK:', out, '| fila quitada', sobra[0], '| causal', n))

from hcm318_ajustes_22dic import RE_T, nuevo_parrafo, parrafo_con  # noqa: E402

MIGRADOR = ('reemplazar', 'Filas en Finalizado: se migran con causal',
            '• Filas en Finalizado: se migran con causal «Otro» y texto aclaratorio «Migración», y con la tarea '
            f'«{CAUSAL}» ya tildada.' + A)
TILDE = ('despues', 'Al confirmar, la actuación pasa a estado FINALIZADO',
         f'• Al guardar la causal, la tarea «{CAUSAL}» del estado Finalizado se tilda sola. El letrado no tiene que '
         'marcarla a mano.' + A)
OPS = {'1': [MIGRADOR], '2': [TILDE], 'maestro': [TILDE, MIGRADOR]}[doc]

with zipfile.ZipFile(src) as z:
    infos = z.infolist()
    files = {i.filename: z.read(i) for i in infos}
x = files['word/document.xml'].decode('utf-8')
if M in x:
    sys.exit('Ya tiene el ajuste: ' + src)


def con_texto(p, t):
    """Pone t en el primer <w:t> del párrafo y vacía los demás (conserva el formato)."""
    for i, m in reversed(list(enumerate(RE_T.finditer(p)))):
        p = p[:m.start()] + ('<w:t xml:space="preserve">%s</w:t>' % escape(t) if i == 0 else '<w:t></w:t>') + p[m.end():]
    return p


for op, ancla, t in OPS:
    m = parrafo_con(x, ancla)
    nuevo = con_texto(m.group(0), t) if op == 'reemplazar' else m.group(0) + nuevo_parrafo(m.group(0), t)
    x = x[:m.start()] + nuevo + x[m.end():]
files['word/document.xml'] = x.encode('utf-8')

if len(sys.argv) > 4:
    emb = [n for n in files if n.startswith('word/embeddings/')]
    assert len(emb) == 1, emb
    files[emb[0]] = open(sys.argv[4], 'rb').read()
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zo:
    for i in infos:
        zo.writestr(i, files[i.filename])
print('OK:', out)
