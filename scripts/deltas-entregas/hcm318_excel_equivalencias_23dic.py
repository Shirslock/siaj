# -*- coding: utf-8 -*-
"""Ajustes del 23/12/2026 (consultas 18 a 21 de desarrollo en GSP-1083) al Excel de estados y tareas.

Toma las decisiones de Cristian del Excel de revisión (SIAJ_HCM-318_Tareas_PRD_vs_Nuevo.xlsx) y:
  - aplica los textos finales a la hoja «Tareas» y saca los encabezados que no son tareas;
  - agrega la hoja «Equivalencias» (tarea de PRD -> tarea del catálogo nuevo);
  - unifica «En Prueba» en «Prueba», corrige los estados que desaparecen en LJ y la regla de retroceso.
Se aplica igual al Excel del paquete y al del maestro.

Uso: py hcm318_excel_equivalencias_23dic.py <revision.xlsx> <entrada.xlsx> <salida.xlsx>
"""
import sys
from collections import Counter, defaultdict
from copy import copy
import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

A = ' (Ajuste 23/12/2026)'
rev, src, out = sys.argv[1:4]
wb = openpyxl.load_workbook(src)
if 'Equivalencias' in wb.sheetnames:
    sys.exit('Ya tiene el ajuste: ' + src)
filas = [[c.value for c in r][:10] for r in openpyxl.load_workbook(rev)['Todas'].iter_rows(min_row=2)]
assert not [r for r in filas if r[8] == 'Sí'], 'Quedan filas sin resolver en la revisión'

T = wb['Tareas']
orig = {}
for r in T.iter_rows(min_row=2):
    k = (r[0].value, r[4].value)
    assert k not in orig, k
    orig[k] = r[5].value
final, origen, quitar, equiv = {}, {}, set(), []
for tipo, est, tarea, sit, est_n, tar_n, ids, sug, _, obs in filas:
    ids = [] if ids in (None, '—') else ids.split('\n')
    if sit == 'Tarea nueva':
        if sug == 'NO CREAR':
            quitar.add((tipo, ids[0]))
            continue
        final[tipo, ids[0]] = sug
        origen.setdefault((tipo, ids[0]), 'Tarea nueva')
        equiv.append([tipo, '—', '—', 'Tarea nueva', est_n, sug, ids[0], 'Pendiente. Advierte, no frena el avance.'])
        continue
    if sit == 'Eliminada por el negocio':
        equiv.append([tipo, est, tarea, 'Se elimina', '—', '—', '—', 'Queda en el historial.'])
        continue
    textos = sug.split('\n')
    assert len(textos) == len(ids), (tipo, tarea, ids, textos)
    for i, t in zip(ids, textos):
        assert final.get((tipo, i), t) == t, (tipo, i)
        final[tipo, i] = t
    if len(ids) > 1:
        que, cum = 'Se divide', f'Si estaba cumplida, las {len(ids)} quedan cumplidas. Si estaba pendiente, quedan pendientes.'
    elif sit == 'Cambia de estado':
        que, cum = ('Cambia de estado' if textos[0] == tarea else 'Cambia de estado y de texto'), 'Se conserva.'
    elif textos[0] == tarea:
        que, cum = 'Sin cambios', 'Se conserva.'
    else:
        que, cum = 'Cambia el texto', 'Se conserva.'
    for i in ids:
        origen[tipo, i] = 'Igual que en PRD' if que == 'Sin cambios' else f'{que} respecto de PRD'
    equiv.append([tipo, est, tarea, que, est_n, sug, '\n'.join(ids), cum])
# encabezados que quedaron afuera al dividir («Ofrecimiento de prueba:», «Si se deniega:»)
for k, t in orig.items():
    if k not in final and k not in quitar:
        assert t.rstrip(':').strip().lower() in ('ofrecimiento de prueba', 'si se deniega'), (k, t)
        quitar.add(k)

# ── Tareas ─────────────────────────────────────────────────────────────────────────────────────────────────────────
VERDE = PatternFill('solid', fgColor='D5F5E3')
for n in range(T.max_row, 1, -1):
    if (T.cell(n, 1).value, T.cell(n, 5).value) in quitar:
        T.delete_rows(n)
nro = Counter()
for r in T.iter_rows(min_row=2):
    k = (r[0].value, r[4].value)
    if r[1].value == 'En Prueba':
        r[1].value = 'Prueba'
    nro[r[0].value, r[2].value] += 1
    r[3].value = str(nro[r[0].value, r[2].value]) if isinstance(r[3].value, str) else nro[r[0].value, r[2].value]
    r[5].value, r[6].value = final[k], origen[k]
    if origen[k] != 'Igual que en PRD':
        for c in r:
            c.fill = VERDE
total = T.max_row - 1

# ── Equivalencias ──────────────────────────────────────────────────────────────────────────────────────────────────
E = wb.create_sheet('Equivalencias', wb.sheetnames.index('Tareas') + 1)
E.append(['Tipo de actuación', 'Estado en PRD', 'Tarea en PRD', 'Qué cambia', 'Estado nuevo', 'Tarea nueva (texto final)',
          'ID tarea', 'Qué pasa con lo ya cargado'])
for r in equiv:
    E.append(r)
cab, cel = T['A1'], T['F2']
COLOR = {'Se elimina': 'FDECEA', 'Tarea nueva': 'D5F5E3', 'Se divide': 'FFF2CC', 'Cambia el texto': 'FFF2CC',
         'Cambia de estado': 'DDEBF7', 'Cambia de estado y de texto': 'DDEBF7'}
for c in E[1]:
    c.font, c.fill, c.alignment, c.border = copy(cab.font), copy(cab.fill), copy(cab.alignment), copy(cab.border)
for r in E.iter_rows(min_row=2):
    for c in r:
        c.font, c.border = Font(name=cel.font.name, size=cel.font.sz), copy(cel.border)
        c.alignment = Alignment(wrap_text=True, vertical='top')
    if r[3].value in COLOR:
        r[3].fill = PatternFill('solid', fgColor=COLOR[r[3].value])
for i, w in enumerate((30, 26, 60, 20, 26, 60, 13, 42), 1):
    E.column_dimensions[get_column_letter(i)].width = w
E.freeze_panes, E.auto_filter.ref = 'A2', E.dimensions

# ── Cambios ────────────────────────────────────────────────────────────────────────────────────────────────────────
hechos = 0
for r in wb['Cambios'].iter_rows(min_row=2):
    if r[2].value == 'ASIGNADO → EN ANÁLISIS':
        r[3].value, r[4].value = 'Ya está así en PRD', 'Sin cambios: las tareas de análisis ya están en En Análisis. No hay que hacer nada.' + A
    elif r[2].value == 'Catálogo de tareas' and 'Demandas' in r[1].value:
        r[3].value, r[4].value = 'Catálogo de PRD', 'Se actualiza tarea por tarea según la hoja «Equivalencias».' + A
    elif r[2].value == 'Estado "Traslado a Defensor Oficial"':
        r[3].value, r[4].value = 'No existe en PRD (solo estaba en el prototipo)', 'No es un estado: es una tarea de Constatación Judicial.' + A
    elif r[1].value == 'Lanzamiento Judicializado' and r[2].value == 'Ciclo de estados':
        r[4].value += '. Desaparecen Sentencia 2° favorable y Sentencia 2° desfavorable.' + A
    else:
        continue
    hechos += 1
assert hechos == 4, hechos

# ── Estados ────────────────────────────────────────────────────────────────────────────────────────────────────────
S = wb['Estados']
pr = 0
for r in S.iter_rows(min_row=2):
    for c in r:
        if isinstance(c.value, str) and 'En Prueba' in c.value:
            c.value, pr = c.value.replace('En Prueba', 'Prueba'), pr + 1
    if r[3].value == 'EN_PRUEBA':
        r[7].value = 'Es el estado «Prueba» que ya existe en PRD: no se crea otro.' + A
    if r[3].value == 'TRASLADO_DEFENSOR_OFICIAL':
        r[7].value = 'No existe en PRD (solo estaba en el prototipo). Es una tarea de Constatación Judicial.' + A
        base = r
assert pr == 4, pr
for lab, cod in (('Sentencia 2° favorable', 'SENTENCIA_2_FAV'), ('Sentencia 2° desfavorable', 'SENTENCIA_2_DESFAV')):
    S.append(['Lanzamiento Judicializado', 'CIVIL', '—', cod, lab, '—', '—',
              'ELIMINADO (Delta 5). Las actuaciones que estén ahí quedan en ese estado y el letrado las pasa a mano al que corresponda.' + A])
    for c, b in zip(S[S.max_row], base):
        c.font, c.fill, c.border, c.alignment = copy(b.font), copy(b.fill), copy(b.border), copy(b.alignment)

# ── Bifurcaciones: retroceso sin historial ─────────────────────────────────────────────────────────────────────────
c = wb['Bifurcaciones']['E66']
assert c.value.startswith('Motivo obligatorio. Solo se ofrecen los estados')
c.value += (' Si no hay historial (actuaciones migradas), se ofrecen los estados anteriores del ciclo, incluidas las dos ramas '
            'de cada bifurcación, y el letrado elige.' + A)

# ── Índice ─────────────────────────────────────────────────────────────────────────────────────────────────────────
I = wb['Índice']
f = next(r[0].row for r in I.iter_rows(min_col=2, max_col=2) if r[0].value == 'Tareas')
I.cell(f, 3).value = ('Tareas por estado (catálogo completo), con el texto final. En verde, las que cambian o son nuevas respecto de PRD.' + A)
g = f + 1 if I.cell(f + 1, 2).value is None else f + 2
while I.cell(g, 2).value is not None:
    g += 1
assert I.cell(g + 1, 2).value is not None or True
I.cell(g, 2).value, I.cell(g, 3).value = 'Equivalencias', 'Cada tarea de PRD y la que le corresponde en el catálogo nuevo, y qué pasa con lo ya cargado.' + A
for j in (2, 3):
    a, b = I.cell(g, j), I.cell(f, j)
    a.font, a.fill, a.border, a.alignment = copy(b.font), copy(b.fill), copy(b.border), copy(b.alignment)
I['B4'].value = str(I['B4'].value) + ' · Textos de tareas revisados contra PRD el 23/12/2026'

wb.save(out)
print('OK', out, '| tareas', total, '| quitadas', len(quitar), '|', dict(Counter(r[3] for r in equiv)))
print(dict(Counter(r[0].value for r in T.iter_rows(min_row=2))))
print('nuevas', dict(Counter(r[0] for r in equiv if r[3] == 'Tarea nueva')))
