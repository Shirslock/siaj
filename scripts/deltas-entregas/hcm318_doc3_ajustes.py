# -*- coding: utf-8 -*-
"""Ajustes al doc 3 del paquete HCM-318 (Bandejas) acordados al cargar las HU en Jira (21/12/2026).

Se aplican sobre el docx ya generado, sin pasar por el maestro (el maestro se actualiza al final del paquete).
Si se regenera el doc 3 desde el maestro antes de eso, hay que volver a correr este script.

Uso: py -I hcm318_doc3_ajustes.py <docx entrada> <docx salida>
"""
import os, sys, zipfile

src, out = sys.argv[1:3]
z = zipfile.ZipFile(src)
files = {n: z.read(n) for n in z.namelist()}
z.close()
x = files['word/document.xml'].decode('utf-8')

if 'Ajuste 21/12/2026' in x:
    sys.exit('El documento ya tiene los ajustes: ' + src)

CAMBIOS = [
    # 1.1 Exportar a Excel: se usa el formato de exportación que ya tiene el sistema
    ('• Formato objetivo del archivo (encabezado con logos, las dos hojas y la especificación de columnas): Excel '
     'modelo SIAJ_Modelo_Excel_Bandejas.xlsx, en la misma carpeta que este documento.',
     '• Formato del archivo: el mismo de la exportación a Excel que ya tiene el sistema hoy. Las columnas son las '
     'indicadas en las tablas de esta sección. (Ajuste 21/12/2026)'),
    # 1.3 Remitente: el Delta 28 no está en este paquete
    ('El campo Remitente admite más de un valor (Delta 28): basta con que coincida uno.',
     'Si el campo Remitente tiene más de un valor (cuando se implemente el Delta 28, fuera de este paquete), basta '
     'con que coincida uno. (Ajuste 21/12/2026)'),
    # 1.5 Mis actuaciones: opción B, el botón no amplía la visibilidad
    ('Si apaga el botón, ve las actuaciones de los demás letrados de su área, con la columna y el filtro «Letrado» '
     'disponibles (como el Coordinador).',
     'Si apaga el botón, ve lo mismo que su rol ya le permite ver hoy: el botón es solo un filtro y no amplía la '
     'visibilidad de ningún rol. (Ajuste 21/12/2026)'),
    ('Apagar el botón y comprobar que aparecen las de los demás letrados de su área;',
     'Apagar el botón y comprobar que ve lo mismo que veía antes de este cambio, sin actuaciones nuevas de otros '
     'letrados;'),
]
for viejo, nuevo in CAMBIOS:
    assert x.count(viejo) == 1, viejo
    x = x.replace(viejo, nuevo)

files['word/document.xml'] = x.encode('utf-8')
tmp = out + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zo:
    for n in ['[Content_Types].xml'] + [n for n in files if n != '[Content_Types].xml']:
        zo.writestr(n, files[n])
os.replace(tmp, out)
print('ok', out)
