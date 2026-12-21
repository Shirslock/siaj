# -*- coding: utf-8 -*-
"""Ajustes al doc 2 del paquete HCM-318 (Estados y bifurcaciones) acordados al cargar las HU en Jira (21/12/2026).

Se aplican sobre el docx ya generado (con el Excel incrustado), sin pasar por el maestro: el maestro de Deltas se
actualiza al final del paquete. Si se regenera el doc 2 desde el maestro antes de eso, hay que volver a correr este
script (después de embed_xlsx.py).

Uso: py -I hcm318_doc2_ajustes.py <docx entrada> <docx salida>
"""
import os, sys, zipfile
from xml.sax.saxutils import escape

src, out = sys.argv[1:3]
z = zipfile.ZipFile(src)
files = {n: z.read(n) for n in z.namelist()}
z.close()
x = files['word/document.xml'].decode('utf-8')

if 'Ajuste 21/12/2026' in x:
    sys.exit('El documento ya tiene los ajustes: ' + src)


def bullet(texto):
    return ('<w:p><w:pPr><w:spacing w:before="36" w:after="36"/><w:ind w:left="320"/></w:pPr><w:r><w:rPr>'
            '<w:color w:val="222222"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>'
            f'<w:t xml:space="preserve">{escape(texto)}</w:t></w:r></w:p>')


def despues_del_parrafo(ancla, nuevo):
    global x
    assert x.count(ancla) == 1, ancla
    e = x.find('</w:p>', x.find(ancla)) + len('</w:p>')
    x = x[:e] + nuevo + x[e:]


def reemplazar(viejo, nuevo):
    global x
    assert x.count(viejo) == 1, viejo
    x = x.replace(viejo, nuevo)


VIEJOS = ('• Actuaciones existentes (Ajuste 21/12/2026): no se migran. Quedan en su estado actual y el letrado las pasa '
          'al estado del ciclo nuevo que corresponda. Por eso, desde un estado de la lista anterior, Cambiar estado '
          'ofrece los estados del ciclo nuevo.')

# 1.1 Demandas: Recurso de Queja
despues_del_parrafo('sin bifurcación.</w:t>', bullet(
    '• Actuaciones existentes (Ajuste 21/12/2026): no se migran. Las que estén en RECURSO DE QUEJA quedan en ese '
    'estado y el letrado las avanza a EJECUCIÓN DE SENTENCIA.'))
# 1.3 Mediaciones / SECLO y 1.4 Defensa Civil
despues_del_parrafo('• Sin tareas por estado: el Excel de tareas no las define para estos tipos.</w:t>', bullet(VIEJOS))
despues_del_parrafo('• Sin tareas por estado.</w:t>', bullet(VIEJOS))

# 2.1 Causal: suma el Lanzamiento Judicializado
reemplazar('Al finalizar una actuación de Demanda Civil o Laboral, el sistema exige',
           'Al finalizar una actuación de Demanda Civil o Laboral, o un Lanzamiento Judicializado, el sistema exige')
reemplazar('Los 4 grupos causales', 'Los grupos causales')
reemplazar('Para los 4 ciclos de Demanda (Civil, Laboral, Civil Actora, Laboral Actora), la opción',
           'Para los 4 ciclos de Demanda (Civil, Laboral, Civil Actora, Laboral Actora) y para el Lanzamiento '
           'Judicializado, la opción')
reemplazar('• Al confirmar, la actuación pasa a estado FINALIZADO y',
           '• Al confirmar, la actuación pasa a estado FINALIZADO (en Lanzamiento Judicializado, TERMINADO, que se '
           'muestra como «Finalizado») y')
# fila nueva de la tabla de grupos: copia de la fila EJECUCION_SENTENCIA
i = x.find('<w:t>EJECUCION_SENTENCIA</w:t>')
s, e = x.rfind('<w:tr', 0, i), x.find('</w:tr>', i) + len('</w:tr>')
fila = x[s:e]
for viejo, nuevo in (('<w:t>EJECUCION_SENTENCIA</w:t>', '<w:t>LANZAMIENTO</w:t>'),
                     ('<w:t>Ejecución de sentencia</w:t>', '<w:t>Todos los estados del Lanzamiento Judicializado</w:t>'),
                     ('<w:t>Cumplimiento total, Incobrabilidad, Otra</w:t>',
                      '<w:t>Desistimiento, Acuerdo de entrega, Otro</w:t>')):
    assert fila.count(viejo) == 1, viejo
    fila = fila.replace(viejo, nuevo)
x = x[:e] + fila + x[e:]

# 2.2 Desarchivado: cuenta como activa
despues_del_parrafo('• Solo se puede desarchivar una actuación que esté en un estado terminal', bullet(
    '• Mientras está en DESARCHIVADO, la actuación cuenta como ACTIVA: aparece en la bandeja de activas del letrado '
    'y en Principal. Al volver a archivo, vuelve a contar como archivada. (Ajuste 21/12/2026)'))

# 3 Catálogo: nombre vigente del Excel
reemplazar('SIAJ_ESTADOS_TAREASV2.XLSX', 'SIAJ_HCM-318_Estados_y_Tareas.xlsx (Anexo A)')
reemplazar('a partir de SIAJ_Estados_Tareas_v2.xlsx', 'a partir de SIAJ_HCM-318_Estados_y_Tareas.xlsx')

files['word/document.xml'] = x.encode('utf-8')
tmp = out + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zo:
    for n in ['[Content_Types].xml'] + [n for n in files if n != '[Content_Types].xml']:
        zo.writestr(n, files[n])
os.replace(tmp, out)
print('ok', out)
