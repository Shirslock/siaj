# -*- coding: utf-8 -*-
"""Ajuste al doc 4 del paquete HCM-318 (Penal Respondido) acordado al cargar las HU en Jira (21/12/2026):
la mención a los contadores de Principal Penal (Delta 35) queda condicionada, porque el Delta 35 no está en el paquete.

Se aplica sobre el docx ya generado, sin pasar por el maestro (el maestro se actualiza al final del paquete).
Uso: py -I hcm318_doc4_ajustes.py <docx entrada> <docx salida>
"""
import os, sys, zipfile

src, out = sys.argv[1:3]
z = zipfile.ZipFile(src)
files = {n: z.read(n) for n in z.namelist()}
z.close()
x = files['word/document.xml'].decode('utf-8')

if 'Ajuste 21/12/2026' in x:
    sys.exit('El documento ya tiene los ajustes: ' + src)

viejo = ('• Principal del área Penal (Delta 35): «Oficios en trámite» incluye los que están en Respondido y «Oficios '
         'cumplidos» cuenta los Finalizados.')
nuevo = ('• Cuando se implemente el Delta 35 (Principal del área Penal, fuera de este paquete), «Oficios en trámite» va '
         'a incluir los que están en Respondido y «Oficios cumplidos» va a contar los Finalizados. (Ajuste 21/12/2026)')
assert x.count(viejo) == 1, viejo
x = x.replace(viejo, nuevo)

files['word/document.xml'] = x.encode('utf-8')
tmp = out + '.tmp'
with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zo:
    for n in ['[Content_Types].xml'] + [n for n in files if n != '[Content_Types].xml']:
        zo.writestr(n, files[n])
os.replace(tmp, out)
print('ok', out)
