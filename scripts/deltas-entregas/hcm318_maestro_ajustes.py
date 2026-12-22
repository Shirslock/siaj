# -*- coding: utf-8 -*-
"""Lleva al maestro de Deltas 3 (SIAJ_Deltas3_Etapa2.docx) los ajustes del paquete HCM-318 que se hicieron sobre los
docs separados:
  - 21/12/2026, al cargar las HU en Jira (hcm318_doc2/3/4_ajustes.py) y la regla Comercial del migrador;
  - 22/12/2026, respuestas a las consultas de desarrollo en GSP-1083 (hcm318_ajustes_22dic.py).

Cada cambio queda marcado con «(Ajuste 21/12/2026)» o «(Ajuste 22/12/2026)». Reutiliza las funciones de
hcm318_ajustes_22dic.py (búsqueda por texto de párrafo).

Uso: py -I hcm318_maestro_ajustes.py <docx entrada> <docx salida>
"""
import os, re, sys, zipfile
from xml.sax.saxutils import escape

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hcm318_ajustes_22dic import RE_T, nuevo_parrafo, parrafo_con, texto  # noqa: E402

A21 = ' (Ajuste 21/12/2026)'
A22 = ' (Ajuste 22/12/2026)'
FUERA = 'que no está en el paquete HCM-318'

OPS = [
    # ── Delta 13 · Iniciar Juicio ───────────────────────────────────────────────────────────────────────────────────
    ('reemplazar', 'la derivada pasa a ser la principal de la causa',
     'El antecedente queda con es_juicio_iniciado, la causa común y es_principal: false — la derivada pasa a ser la '
     'principal de la causa. El N° de causa sigue siendo obligatorio en el modal «Iniciar Juicio», como hoy en PRD.'
     + A22),
    ('reemplazar', 'se agregan al catálogo de tipos',
     'En PRD no se crean tipos nuevos: «Parte Actora» es la Demanda (Civil o Laboral) con Tipo de Intervención '
     '«Actora», y toma el catálogo de tareas de Parte Actora. Iniciar Juicio crea una Demanda Actora, y Mesa SACO '
     'puede seguir dando de alta demandas como actora. Las demandas actoras existentes pasan al catálogo nuevo con la '
     'regla de tareas del Delta 8.' + A22),
    ('despues', 'Misma advertencia blanda al llevar el antecedente a un estado archivado',
     '• Antecedentes existentes: los que hoy están en «Juicio iniciado» con el juicio ya terminado no se cierran en '
     'forma automática. El letrado los pasa a mano a un estado archivado desde Cambiar estado.' + A22),
    # ── Delta 2B / 5 · Tipo de lanzamiento ─────────────────────────────────────────────────────────────────────────
    ('despues', 'Completa únicamente al ejecutar Iniciar Juicio',
     '• Lanzamientos Judicializados existentes: no tienen tipo y se toman como Operativo (ciclo completo). Los que '
     'estén en un estado que desaparece (por ejemplo, Traslado a Defensor Oficial) quedan en ese estado y el letrado '
     'los pasa a mano al que corresponda. No requiere ningún proceso sobre la base de datos.' + A22),
    # ── Delta 8 · Demandas: Recurso de Queja (21/12) + retroceso (22/12) ───────────────────────────────────────────
    ('despues', 'el avance al siguiente estado (APELACIÓN o REF) es secuencial',
     '• Actuaciones existentes: no se migran. Las que estén en RECURSO DE QUEJA quedan en ese estado y el letrado las '
     'avanza a EJECUCIÓN DE SENTENCIA.' + A21),
    ('despues', 'el avance al siguiente estado (APELACIÓN o REF) es secuencial',
     '• Retroceder: en todos los ciclos con bifurcación, «Retroceder» ofrece solo los estados por los que pasó la '
     'actuación. No se puede volver a la rama que no se eligió.' + A22),
    # ── Deltas 16 y 17 · Mediaciones / SECLO y Defensa Civil (21/12) ───────────────────────────────────────────────
    ('despues', 'Sin tareas por estado: el Excel de tareas no las define para estos tipos.',
     '• Actuaciones existentes: no se migran. Quedan en su estado actual y el letrado las pasa al estado del ciclo '
     'nuevo que corresponda. Por eso, desde un estado de la lista anterior, Cambiar estado ofrece los estados del '
     'ciclo nuevo.' + A21),
    ('despues', 'Sin tareas por estado.',
     '• Actuaciones existentes: no se migran. Quedan en su estado actual y el letrado las pasa al estado del ciclo '
     'nuevo que corresponda. Por eso, desde un estado de la lista anterior, Cambiar estado ofrece los estados del '
     'ciclo nuevo.' + A21),
    # ── Delta 3B · Causal (21/12: suma Lanzamiento Judicializado; 22/12: aviso y texto en Otra/Otro) ───────────────
    ('sub', 'Al finalizar una actuación de Demanda Civil o Laboral, el sistema exige',
     'Al finalizar una actuación de Demanda Civil o Laboral, o un Lanzamiento Judicializado, el sistema exige'),
    ('sub', 'Los 4 grupos causales', 'Los grupos causales'),
    ('sub', 'Para los 4 ciclos de Demanda (Civil, Laboral, Civil Actora, Laboral Actora), la opción',
     'Para los 4 ciclos de Demanda (Civil, Laboral, Civil Actora, Laboral Actora) y para el Lanzamiento '
     'Judicializado, la opción'),
    ('sub', 'Al confirmar, la actuación pasa a estado FINALIZADO y',
     'Al confirmar, la actuación pasa a estado FINALIZADO (en Lanzamiento Judicializado, TERMINADO, que se muestra '
     'como «Finalizado») y'),
    ('fila_lanzamiento', None, None),
    ('despues', 'El botón Confirmar del modal secundario queda bloqueado',
     '• Si la actuación tiene tareas pendientes en su estado actual, al elegir «Finalizado» aparece la advertencia '
     '«Tareas pendientes» (Volver / Continuar igual), como en los Deltas 13 y 15. No bloquea.' + A22),
    ('despues', 'El botón Confirmar del modal secundario queda bloqueado',
     '• En las causales «Otra» y «Otro» se pide además un texto aclaratorio obligatorio. Se guarda junto con la causal '
     'y se muestra en la línea de tiempo.' + A22),
    # ── Deltas 3A / 4B · Desarchivado ──────────────────────────────────────────────────────────────────────────────
    ('despues', 'Aplica a las tres áreas: Civil, Laboral y Penal.',
     '• En PRD el desarchivado de Penal no existe (estaba solo en el prototipo): se construye junto con el de Civil / '
     'Laboral, con las mismas reglas.' + A22),
    ('despues', 'Solo se puede desarchivar una actuación que esté en un estado terminal',
     '• Mientras está en DESARCHIVADO, la actuación cuenta como ACTIVA: aparece en la bandeja de activas del letrado y '
     'en Principal. Al volver a archivo, vuelve a contar como archivada.' + A21),
    ('despues', 'El desarchivado queda registrado en la línea de tiempo como movimiento de sistema.',
     '• Pueden desarchivar los mismos roles que hoy pueden cambiar el estado de la actuación. Cada desarchivado admite '
     'una sola actividad genérica. Se puede volver a archivo sin cargarla (por ejemplo, si se desarchivó por error).'
     + A22),
    ('reemplazar', 'Penal — implementado previamente', 'Penal — se construye con las mismas reglas' + A22),
    # ── Delta 8 · Catálogo de tareas ───────────────────────────────────────────────────────────────────────────────
    ('sub', 'SIAJ_ESTADOS_TAREASV2.XLSX', 'SIAJ_Deltas3_Estados_y_Tareas.xlsx'),
    ('sub', 'a partir de SIAJ_Estados_Tareas_v2.xlsx', 'a partir de SIAJ_Deltas3_Estados_y_Tareas.xlsx'),
    ('sub', 'Reemplazadas por SIAJ_Estados_Tareas_v2.xlsx', 'Reemplazadas por SIAJ_Deltas3_Estados_y_Tareas.xlsx'),
    ('despues', 'Si tiene la tarea en un estado activo y el cambio le pega a ese estado',
     '• Actuaciones que al momento del pase están en un estado activo: las tareas que coinciden con el catálogo nuevo '
     'se conservan como cumplidas y las nuevas quedan pendientes. Esas tareas nuevas muestran la advertencia «Tareas '
     'pendientes», pero no frenan el avance.' + A22),
    ('despues', 'Si tiene la tarea en un estado activo y el cambio le pega a ese estado',
     '• Demandas Parte Actora: en PRD no se crean tipos nuevos. La Demanda con Tipo de Intervención «Actora» toma el '
     'catálogo de Parte Actora, incluidas las existentes (con la regla anterior).' + A22),
    # ── Delta 18 · Excel de bandejas ───────────────────────────────────────────────────────────────────────────────
    ('reemplazar', 'SIAJ_Modelo_Excel_Bandejas.xlsx',
     '• Formato del archivo: el mismo de la exportación a Excel que ya tiene el sistema hoy. Las columnas son las '
     'indicadas en las tablas de esta sección.' + A21),
    ('despues', 'Letrado: sus actuaciones. Coordinador: las de sus áreas. Referente: todas.',
     'Asistente Jurídico y Visualizador también exportan, cada uno con lo que ve en su bandeja.' + A22),
    # ── Delta 27 · SIGEJ ───────────────────────────────────────────────────────────────────────────────────────────
    ('despues', 'El resto de los roles (letrado, asistente, coordinador y gerente) solo ve la marca',
     '• Penal: Mesa SACO no abre actuaciones de Penal. Las marca como cargadas en SIGEJ desde su bandeja, con un clic '
     'en la fila.' + A22),
    # ── Delta 29 · Remitente ───────────────────────────────────────────────────────────────────────────────────────
    ('sub', 'El campo Remitente admite más de un valor (Delta 28): basta con que coincida uno.',
     f'Si el campo Remitente tiene más de un valor (cuando se implemente el Delta 28, {FUERA}), basta con que '
     'coincida uno.' + A21),
    # ── Delta 33 · Mis actuaciones ─────────────────────────────────────────────────────────────────────────────────
    ('sub', 'Si apaga el botón, ve las actuaciones de los demás letrados de su área, con la columna y el filtro '
            '«Letrado» disponibles (como el Coordinador).',
     'Si apaga el botón, ve lo mismo que su rol ya le permite ver hoy: el botón es solo un filtro y no amplía la '
     'visibilidad de ningún rol.' + A21),
    ('sub', 'Apagar el botón y comprobar que aparecen las de los demás letrados de su área;',
     'Apagar el botón y comprobar que ve lo mismo que veía antes de este cambio, sin actuaciones nuevas de otros '
     'letrados;'),
    ('despues', 'Coordinador y Referente abren sin el botón activo.',
     '• Asistente Jurídico: tiene los mismos permisos que el Letrado y se le asignan actuaciones, así que el botón '
     'funciona igual: la bandeja abre con «Mis actuaciones» activo y muestra las que tiene asignadas. Los usuarios que '
     'no pueden tener actuaciones asignadas no ven el botón.' + A22),
    # ── Delta 38 · Respondido ──────────────────────────────────────────────────────────────────────────────────────
    ('reemplazar', 'Principal del área Penal (Delta 35)',
     f'• Cuando se implemente el Delta 35 (Principal del área Penal, {FUERA}), «Oficios en trámite» va a incluir los '
     'que están en Respondido y «Oficios cumplidos» va a contar los Finalizados.' + A21),
    ('despues', 'Actuaciones que hoy están en Respondido (decisión de negocio',
     '• Vencimientos: al volver a activas, los vencimientos pendientes de esas actuaciones pueden aparecer como '
     'vencidos en Principal. Es lo esperado: son pendientes reales que el letrado tiene que cerrar. Se avisa al área '
     'Penal antes del pase.' + A22),
    # ── Anexo C · Migrador de Lanzamiento Judicializado ────────────────────────────────────────────────────────────
    ('despues', 'Si la columna llega vacía, la actuación se migra en estado Asignado.',
     '• Filas en Finalizado: se migran con causal «Otro» y texto aclaratorio «Migración».' + A22),
    ('despues', 'Si la columna llega vacía, la actuación se migra en estado Asignado.',
     '• Tipo Comercial: el estado tiene que ser de su circuito (Asignado, Inicio, Sentencia de Lanzamiento, '
     'Mandamiento Librado, Lanzamiento Efectivizado o Finalizado). Si no lo es, la fila no se migra y se informa como '
     'error.' + A21),
    ('despues', 'Cantidad de adjuntos subidos por actuación.',
     '• Prueba y corrida: el migrador va en el paquete HCM-318 (GSP-1109). Se construye y se prueba en QAS con una '
     'planilla de muestra (datos de prueba, mismo formato que la definitiva) que entrega SIAJ. La corrida en PRD se '
     'hace con la planilla definitiva, en la ventana del pase y después de las HU de tipo y ciclo. Si la planilla '
     'definitiva no llega a tiempo, el migrador se separa del paquete y se corre después.' + A22),
]


def reescribir(p, t):
    runs = list(RE_T.finditer(p))
    out = p[:runs[0].start()] + f'<w:t xml:space="preserve">{escape(t)}</w:t>'
    last = runs[0].end()
    for r in runs[1:]:
        out += p[last:r.start()] + '<w:t></w:t>'
        last = r.end()
    return out + p[last:]


def main():
    src, out = sys.argv[1:3]
    z = zipfile.ZipFile(src)
    files = {n: z.read(n) for n in z.namelist()}
    infos = {i.filename: i for i in z.infolist()}
    z.close()
    x = files['word/document.xml'].decode('utf-8')
    if 'Ajuste 22/12/2026' in x or 'Ajuste 21/12/2026' in x:
        sys.exit('El maestro ya tiene ajustes: ' + src)

    insertados = {}
    for op, ancla, t in OPS:
        if op == 'fila_lanzamiento':
            i = x.find('>EJECUCION_SENTENCIA</w:t>')
            assert i > 0 and x.count('>EJECUCION_SENTENCIA</w:t>') == 1
            s, e = x.rfind('<w:tr', 0, i), x.find('</w:tr>', i) + len('</w:tr>')
            fila = x[s:e]
            for viejo, nuevo in (('EJECUCION_SENTENCIA', 'LANZAMIENTO'),
                                 ('Ejecución de sentencia', 'Todos los estados del Lanzamiento Judicializado'),
                                 ('Cumplimiento total, Incobrabilidad, Otra', 'Desistimiento, Acuerdo de entrega, Otro')):
                assert fila.count('>' + viejo + '<') == 1, viejo
                fila = fila.replace('>' + viejo + '<', '>' + nuevo + '<')
            x = x[:e] + fila + x[e:]
            continue
        m = parrafo_con(x, ancla)
        if op == 'despues':
            pos = insertados.get(ancla, m.end())
            nuevo = nuevo_parrafo(m.group(0), t)
            x = x[:pos] + nuevo + x[pos:]
            insertados[ancla] = pos + len(nuevo)
        elif op == 'reemplazar':
            x = x[:m.start()] + reescribir(m.group(0), t) + x[m.end():]
        else:  # sub
            p = m.group(0)
            x = x[:m.start()] + reescribir(p, texto(p).replace(ancla, t)) + x[m.end():]

    files['word/document.xml'] = x.encode('utf-8')
    tmp = out + '.tmp'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zo:
        for n in ['[Content_Types].xml'] + [n for n in files if n != '[Content_Types].xml']:
            zo.writestr(infos[n], files[n], compress_type=zipfile.ZIP_DEFLATED)
    os.replace(tmp, out)
    print('ok', out, len(OPS), 'cambios')


if __name__ == '__main__':
    main()
