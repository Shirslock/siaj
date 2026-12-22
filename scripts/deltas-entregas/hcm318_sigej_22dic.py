# -*- coding: utf-8 -*-
"""Punto 13 de las consultas de desarrollo (GSP-1083, 22/12/2026): marca «Cargada en SIGEJ» en las actuaciones que ya
existen al momento del pase. Negocio confirmó que solo las migradas quedan «Cargada»; las dadas de alta en PRD
quedan «Pendiente», porque nada asegura que se hayan cargado en SIGEJ.

Se aplica igual al doc 3 del paquete HCM-318 y al maestro de Deltas: inserta un párrafo después de la viñeta de Penal
del Delta 27 (agregada el 22/12). Sale si el documento ya tiene el párrafo.

Uso: py -I hcm318_sigej_22dic.py <docx entrada> <docx salida>
"""
import os, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hcm318_ajustes_22dic import nuevo_parrafo, parrafo_con

ANCLA = 'Mesa SACO no abre actuaciones de Penal'
TEXTO = ('• Actuaciones existentes: al hacer el pase, solo las actuaciones migradas quedan marcadas como «Cargada». '
         'Las dadas de alta en el sistema desde la puesta en producción quedan «Pendiente», igual que las nuevas, '
         'porque no hay constancia de que se hayan cargado en SIGEJ. (Ajuste 22/12/2026)')


def main():
    src, out = sys.argv[1:3]
    z = zipfile.ZipFile(src)
    files = {n: z.read(n) for n in z.namelist()}
    infos = {i.filename: i for i in z.infolist()}
    z.close()
    x = files['word/document.xml'].decode('utf-8')
    if 'Actuaciones existentes: al hacer el pase' in x:
        sys.exit('El documento ya tiene el ajuste: ' + src)
    m = parrafo_con(x, ANCLA)
    x = x[:m.end()] + nuevo_parrafo(m.group(0), TEXTO) + x[m.end():]
    files['word/document.xml'] = x.encode('utf-8')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zo:
        for n, data in files.items():
            zo.writestr(infos[n], data)
    print('OK:', out)


if __name__ == '__main__':
    main()
