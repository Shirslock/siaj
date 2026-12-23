# -*- coding: utf-8 -*-
"""Ajustes del 23/12/2026 a los docs 1, 2 y 3 del paquete HCM-318 y al maestro de Deltas, por las consultas 18 a 22 de
desarrollo (GSP-1083). En los docs 1 y 2 reemplaza además el Excel incrustado.

Uso: py -I hcm318_ajustes_23dic.py <1|2|3|maestro> <docx entrada> <docx salida> [excel a incrustar]
"""
import os, re, sys, zipfile
from xml.sax.saxutils import escape
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hcm318_ajustes_22dic import RE_T, nuevo_parrafo, parrafo_con, texto  # noqa: E402

M = 'Ajuste 23/12/2026'
A = f' ({M})'
doc, src, out = sys.argv[1:4]
XLS = 'SIAJ_Deltas3_Estados_y_Tareas.xlsx' if doc == 'maestro' else 'SIAJ_HCM-318_Estados_y_Tareas.xlsx'
ANEXO = '' if doc == 'maestro' else ' (Anexo A)'

# ('reemplazar' | 'despues', texto que contiene el párrafo, texto nuevo)
LJ = [
    ('reemplazar', 'Lanzamientos Judicializados existentes: no tienen tipo',
     '• Lanzamientos Judicializados existentes: no tienen tipo y se toman como Operativo (ciclo completo). Los estados '
     'que desaparecen son Sentencia 2° favorable y Sentencia 2° desfavorable: las actuaciones que estén ahí quedan en ese '
     'estado y el letrado las pasa a mano al que corresponda. No requiere ningún proceso sobre la base de datos.' + A),
    ('reemplazar', 'Estado intermedio entre Constatación Judicial y Traba de Litis',
     'Estado intermedio entre Constatación Judicial y Traba de Litis, solo en el prototipo. En PRD no existe.' + A),
    ('reemplazar', 'xlsx (46 tareas) — ver Delta 8', f'Según {XLS} (46 tareas) — ver Delta 8.' + A),
]
RETRO = [
    ('despues', '«Retroceder» ofrece solo los estados por los que pasó la actuación',
     '• Retroceder sin historial (actuaciones migradas): se ofrecen los estados anteriores del ciclo, incluidas las dos '
     'ramas cuando hay una bifurcación, y el letrado elige la que corresponde. Si la actuación migrada ya tuvo cambios de '
     'estado en el sistema, para esos se usa el historial, y para lo anterior al primer cambio, esta misma regla.' + A),
]
TAREAS = [
    ('reemplazar', 'deben reemplazarse en su totalidad por las tareas del documento',
     f'El catálogo final de tareas por estado es el del Excel {XLS}{ANEXO}, hoja «Tareas».' + A),
    ('reemplazar', 'No corresponde intentar aplicar los cambios de forma incremental',
     'Los cambios se aplican tarea por tarea según la hoja «Equivalencias», que indica para cada tarea de PRD si queda '
     'igual, cambia de texto, cambia de estado, se divide o se elimina, y cuáles son nuevas. Se sugiere actualizar la '
     'plantilla existente en lugar de crear una nueva, así se conserva lo ya cargado.' + A),
    ('reemplazar', 'Esto evita inconsistencias entre lo que quedó documentado',
     'Cuando la tarea es la misma y solo cambiaba la redacción, queda el texto actual de PRD.' + A),
    ('reemplazar', 'suman entre 18 y 21 tareas nuevas cada una',
     '• En las 4 Demandas (Civil/Laboral, Actora/Demandada) se agrega «Registrar causal de finalización» y «Ofrecimiento de '
     'prueba» se divide en una tarea por tipo de prueba. Civil Demandada divide además la tarea de competencia, y Civil '
     'Actora suma «Carga en sistema interno de contestación de demanda».' + A),
    ('reemplazar', 'El catálogo de tareas por estado se cargó desde cero a partir de',
     f'Cantidad de tareas por ciclo en {XLS}:' + A),
    ('reemplazar', 'Se descartaron los títulos de sección numerados',
     '• Se descartaron los títulos de sección, que no son tareas (p. ej. "4. ETAPA PROBATORIA", «Prueba informativa», '
     '«Prueba pericial», «Prueba testimonial» y «Otra prueba»).' + A),
    ('reemplazar', 'las tareas de análisis que colgaban de Asignado pasan a En Análisis',
     '• En los 7 tipos con ciclo A/B, las tareas de análisis están en En Análisis y Asignado no tiene tareas. Ya está así en '
     'PRD: no hay que hacer nada.' + A),
    ('reemplazar', 'las tareas que coinciden con el catálogo nuevo se conservan como cumplidas',
     '• Actuaciones que al momento del pase están en un estado activo: las tareas con equivalente en la hoja «Equivalencias» '
     'conservan lo cumplido, aunque cambien de texto o de estado. Si una tarea cumplida se divide en varias, todas quedan '
     'cumplidas. Las eliminadas quedan en el historial. Las nuevas quedan pendientes: muestran la advertencia «Tareas '
     'pendientes», pero no frenan el avance.' + A),
]
MIS = [
    ('reemplazar', 'Lo tienen todos los roles',
     'Sumar en la barra de botones de la bandeja un botón «Mis actuaciones» que filtre por el usuario conectado, como acceso '
     'rápido al filtro Letrado. Lo ve todo usuario que tenga un letrado asociado, sin importar el rol. Para el Letrado y el '
     'Asistente Jurídico, la bandeja abre con el botón ya seleccionado.' + A),
    ('reemplazar', 'Los usuarios que no pueden tener actuaciones asignadas no ven el botón',
     '• Asistente Jurídico: tiene los mismos permisos que el Letrado y se le asignan actuaciones, así que el botón funciona '
     'igual: la bandeja abre con «Mis actuaciones» activo y muestra las que tiene asignadas. (Ajuste 22/12/2026)'),
    ('despues', '• Asistente Jurídico: tiene los mismos permisos',
     '• Coordinador y Referente: ven el botón si tienen un letrado asociado. Quien no lo tiene (por ejemplo Mesa SACO, '
     'Visualizador o Adm. Catálogos) no lo ve.' + A),
    ('reemplazar', 'y que «Limpiar filtros» desactiva el botón',
     '• Verificar que el desplegable «Letrado» muestra «★ Mis actuaciones» y que «Limpiar filtros» vuelve al estado inicial '
     'del rol: activo para Letrado y Asistente, sin activar para Coordinador y Referente.' + A),
]
OPS = {'1': LJ, '2': RETRO + TAREAS, '3': MIS, 'maestro': LJ + RETRO + TAREAS + MIS}[doc]

z = zipfile.ZipFile(src)
files = {n: z.read(n) for n in z.namelist()}
infos = {i.filename: i for i in z.infolist()}
z.close()
x = files['word/document.xml'].decode('utf-8')
if M in x:
    sys.exit('Ya tiene el ajuste: ' + src)


def con_texto(p, t):
    """Pone t en el primer <w:t> del párrafo y vacía los demás (conserva el formato)."""
    ms = list(RE_T.finditer(p))
    for i, m in reversed(list(enumerate(ms))):
        p = p[:m.start()] + ('<w:t xml:space="preserve">%s</w:t>' % escape(t) if i == 0 else '<w:t></w:t>') + p[m.end():]
    return p


for op, ancla, t in OPS:
    m = parrafo_con(x, ancla)
    nuevo = con_texto(m.group(0), t) if op == 'reemplazar' else m.group(0) + nuevo_parrafo(m.group(0), t)
    x = x[:m.start()] + nuevo + x[m.end():]

if doc in ('2', 'maestro'):
    for viejo, nuevo in (('Reemplazo total del catálogo', 'Actualización del catálogo'),
                         ('se reemplazan por el catálogo nuevo', 'se actualizan según el catálogo nuevo'),
                         ('Hoja del Excel', 'Hoja en el Excel de negocio'),
                         ('"Bifurcaciones" y "Tareas")', '"Bifurcaciones", "Tareas" y "Equivalencias")')):
        k = x.count(escape(viejo)) or x.count(escape(viejo, {'"': '&quot;'}))
        print(f'  {viejo}: {k}')
        for e in (escape(viejo), escape(viejo, {'"': '&quot;'})):
            x = x.replace(e, escape(nuevo))

if doc in ('2', 'maestro'):  # tabla de cantidades por ciclo
    for hoja, viejo, n in (('Demanda Civil Parte Demandad', '101', '95'), ('Demanda Civil Parte Actora', '136', '130'),
                           ('Demanda Laboral Parte Demand', '99', '96'), ('Demanda Laboral Parte Actora', '131', '125')):
        fs = [f for f in re.finditer(r'<w:tr[ >](?:(?!<w:tr[ >]).)*?</w:tr>', x, re.S)
              if [texto(p) for p in re.findall(r'<w:p[ >].*?</w:p>', f.group(0), re.S)][-2:] == [hoja, viejo]]
        assert len(fs) == 1, (hoja, len(fs))
        f = fs[0]
        ps = list(re.finditer(r'<w:p[ >].*?</w:p>', f.group(0), re.S))
        fila = f.group(0)[:ps[-1].start()] + con_texto(ps[-1].group(0), n) + f.group(0)[ps[-1].end():]
        x = x[:f.start()] + fila + x[f.end():]

if doc != '3':  # Anexo A: cantidad total y fila «Equivalencias»
    m = parrafo_con(x, '(668 tareas)')
    x = x[:m.start()] + con_texto(m.group(0), 'Catálogo completo de tareas por estado (647 tareas), con su ID y su origen.' + A) + x[m.end():]
    a = parrafo_con(x, '(647 tareas)').start()
    ini = max(x.rfind('<w:tr ', 0, a), x.rfind('<w:tr>', 0, a))
    fin = x.index('</w:tr>', a) + 7
    fila = x[ini:fin]
    ps = list(re.finditer(r'<w:p[ >].*?</w:p>', fila, re.S))
    assert len(ps) == 2 and texto(ps[0].group(0)) == 'Tareas', [texto(p.group(0)) for p in ps]
    nueva = (fila[:ps[0].start()] + con_texto(ps[0].group(0), 'Equivalencias') + fila[ps[0].end():ps[1].start()]
             + con_texto(ps[1].group(0), 'Cada tarea de PRD y la que le corresponde en el catálogo nuevo, y qué pasa con lo '
                         'ya cargado.' + A) + fila[ps[1].end():])
    nueva = re.sub(r' w14:(?:paraId|textId)="[^"]*"', '', nueva)
    x = x[:fin] + nueva + x[fin:]
files['word/document.xml'] = x.encode('utf-8')

if len(sys.argv) > 4:
    emb = [n for n in files if n.startswith('word/embeddings/')]
    assert len(emb) == 1, emb
    files[emb[0]] = open(sys.argv[4], 'rb').read()
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zo:
    for n, d in files.items():
        zo.writestr(infos[n], d)
print('OK:', out)
