# -*- coding: utf-8 -*-
"""Hoja «Bifurcaciones» del Excel de estados y tareas: ajustes del 22/12/2026 por las consultas de desarrollo (GSP-1083).

Aplica igual al Excel del paquete (SIAJ_HCM-318_Estados_y_Tareas.xlsx) y al del maestro (SIAJ_Deltas3_Estados_y_Tareas.xlsx):
las dos hojas son idénticas. Celdas con texto en línea (inlineStr). Sale si ya tiene el ajuste.

Uso: py -I hcm318_excel_bifurcaciones_22dic.py <xlsx entrada> <xlsx salida>
"""
import html, re, sys, zipfile
from xml.sax.saxutils import escape

A = ' (Ajuste 22/12/2026)'
CAMBIOS = {  # celda: (texto actual, texto nuevo)
    'E62': ('Abre el modal de causal obligatoria según el grupo del estado de origen (Delta 3B).',
            'Abre el modal de causal obligatoria según el grupo del estado de origen (Delta 3B). Si la actuación tiene '
            'tareas pendientes en su estado actual, aviso «Tareas pendientes» (Volver / Continuar igual), sin bloquear. '
            'En las causales «Otra» / «Otro» se pide un texto aclaratorio obligatorio.' + A),
    'A63': ('Todos los tipos C/L con ciclo', 'Todos los tipos con ciclo (Civil, Laboral y Penal)'),
    'E63': ('Delta 3. Desde Desarchivado la única salida es "Volver a archivo".',
            'Delta 3. Desde Desarchivado la única salida es "Volver a archivo". Pueden desarchivar los mismos roles que '
            'cambian el estado. Una sola actividad genérica por desarchivado; se puede volver a archivo sin cargarla. '
            'Penal se construye en este paquete.' + A),
    'E66': ('Motivo obligatorio. No se puede retroceder a estados archivados.',
            'Motivo obligatorio. Solo se ofrecen los estados por los que pasó la actuación (no se puede volver a la '
            'rama que no se eligió). No se puede retroceder a estados archivados.' + A),
}

src, out = sys.argv[1:3]
z = zipfile.ZipFile(src)
files = {n: z.read(n) for n in z.namelist()}
infos = {i.filename: i for i in z.infolist()}
z.close()
n = 'xl/worksheets/sheet4.xml'
x = files[n].decode('utf-8')
if 'Ajuste 22/12/2026' in x:
    sys.exit('Ya tiene el ajuste: ' + src)
for celda, (viejo, nuevo) in CAMBIOS.items():
    pat = re.compile(r'(<c r="%s"[^>]*><is><t[^>]*>)([^<]*)(</t>)' % celda)
    m = pat.search(x)
    assert m and html.unescape(m.group(2)) == viejo, (celda, m and m.group(2))
    x = x[:m.start(2)] + escape(nuevo) + x[m.end(2):]
files[n] = x.encode('utf-8')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zo:
    for k, d in files.items():
        zo.writestr(infos[k], d)
print('OK:', out)
