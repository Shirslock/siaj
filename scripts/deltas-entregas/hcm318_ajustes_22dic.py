# -*- coding: utf-8 -*-
"""Ajustes a los docs del paquete HCM-318 por las respuestas a las consultas de desarrollo (Miguel Durna) en la
épica GSP-1083 (22/12/2026).

Se aplican sobre los docx vigentes (los que Cristian volvió a guardar en Word), sin pasar por el maestro: el maestro
de Deltas se actualiza al final del paquete. Busca por texto de párrafo (Word parte el texto en varios runs), clona el
formato del párrafo de referencia y marca cada cambio con «(Ajuste 22/12/2026)».

Uso: py -I hcm318_ajustes_22dic.py <1|2|3|4> <docx entrada> <docx salida>
"""
import html, os, re, sys, zipfile
from xml.sax.saxutils import escape

MARCA = 'Ajuste 22/12/2026'
A = f' ({MARCA})'

# ── Cambios por documento ────────────────────────────────────────────────────────────────────────────────────────
# ('despues', texto que contiene el párrafo de referencia, texto del párrafo nuevo)
# ('reemplazar', texto que contiene el párrafo, texto completo nuevo del párrafo)
CAMBIOS = {
    '1': [
        # 1.1 Iniciar Juicio — punto 7: N° de causa
        ('reemplazar', 'la derivada pasa a ser la principal de la causa',
         'El antecedente queda con es_juicio_iniciado, la causa común y es_principal: false — la derivada pasa a ser '
         'la principal de la causa. El N° de causa sigue siendo obligatorio en el modal «Iniciar Juicio», como hoy '
         'en PRD.' + A),
        # 1.1 — punto 8: sin tipos nuevos en PRD
        ('reemplazar', 'se agregan al catálogo de tipos',
         'En PRD no se crean tipos nuevos: «Parte Actora» es la Demanda (Civil o Laboral) con Tipo de Intervención '
         '«Actora», y toma el catálogo de tareas de Parte Actora. Iniciar Juicio crea una Demanda Actora, y Mesa SACO '
         'puede seguir dando de alta demandas como actora. Las demandas actoras existentes pasan al catálogo nuevo con '
         'la regla de tareas del punto 2.' + A),
        # 1.1 — punto 10: antecedentes existentes
        ('despues', 'Misma advertencia blanda al llevar el antecedente a un estado archivado',
         '• Antecedentes existentes: los que hoy están en «Juicio iniciado» con el juicio ya terminado no se cierran '
         'en forma automática. El letrado los pasa a mano a un estado archivado desde Cambiar estado.' + A),
        # 1.3 Tipo de lanzamiento — punto 9: LJ existentes
        ('despues', 'Completa únicamente al ejecutar Iniciar Juicio',
         '• Lanzamientos Judicializados existentes: no tienen tipo y se toman como Operativo (ciclo completo). Los '
         'que estén en un estado que desaparece (por ejemplo, Traslado a Defensor Oficial) quedan en ese estado y el '
         'letrado los pasa a mano al que corresponda. No requiere ningún proceso sobre la base de datos.' + A),
        # Anexo B migrador — punto 11
        ('despues', 'Si la columna llega vacía, la actuación se migra en estado Asignado.',
         '• Filas en Finalizado: se migran con causal «Otro» y texto aclaratorio «Migración».' + A),
        ('despues', 'Si la columna llega vacía, la actuación se migra en estado Asignado.',
         '• Tipo Comercial: el estado tiene que ser de su circuito (Asignado, Inicio, Sentencia de Lanzamiento, '
         'Mandamiento Librado, Lanzamiento Efectivizado o Finalizado). Si no lo es, la fila no se migra y se informa '
         'como error.' + A),
        # Anexo B — punto 12: prueba en QAS
        ('despues', 'Cantidad de adjuntos subidos por actuación.',
         '• Prueba y corrida: el migrador se construye y se prueba en QAS con una planilla de muestra (datos de '
         'prueba, mismo formato que la definitiva) que entrega SIAJ. La corrida en PRD se hace con la planilla '
         'definitiva, en la ventana del pase y después de las HU de tipo y ciclo. Si la planilla definitiva no llega '
         'a tiempo, el migrador se separa del paquete y se corre después.' + A),
    ],
    '2': [
        # 1.1 — punto 2: retroceso con bifurcaciones
        ('despues', 'el avance al siguiente estado (APELACIÓN o REF) es secuencial',
         '• Retroceder: en todos los ciclos con bifurcación, «Retroceder» ofrece solo los estados por los que pasó la '
         'actuación. No se puede volver a la rama que no se eligió.' + A),
        # 2.1 Causal — punto 1: advertencia de tareas pendientes
        ('despues', 'El botón Confirmar del modal secundario queda bloqueado',
         '• Si la actuación tiene tareas pendientes en su estado actual, al elegir «Finalizado» aparece la '
         'advertencia «Tareas pendientes» (Volver / Continuar igual), como en los Deltas 13 y 15. No bloquea.' + A),
        # 2.1 — punto 6: texto en Otra / Otro
        ('despues', 'El botón Confirmar del modal secundario queda bloqueado',
         '• En las causales «Otra» y «Otro» se pide además un texto aclaratorio obligatorio. Se guarda junto con la '
         'causal y se muestra en la línea de tiempo.' + A),
        # 2.2 Desarchivado — punto 4: Penal se construye
        ('reemplazar', 'Penal — implementado previamente',
         'Penal — se construye en este paquete, con las mismas reglas' + A),
        ('despues', 'Aplica a las tres áreas: Civil, Laboral y Penal.',
         '• En PRD el desarchivado de Penal no existe (estaba solo en el prototipo): se construye en este paquete, '
         'con las mismas reglas que Civil / Laboral.' + A),
        # 2.2 — punto 5: quién, una actividad, volver sin cargar
        ('despues', 'El desarchivado queda registrado en la línea de tiempo como movimiento de sistema.',
         '• Pueden desarchivar los mismos roles que hoy pueden cambiar el estado de la actuación. Cada desarchivado '
         'admite una sola actividad genérica. Se puede volver a archivo sin cargarla (por ejemplo, si se desarchivó '
         'por error).' + A),
        # 3 Catálogo — punto 3: tareas en actuaciones existentes
        ('despues', 'Si tiene la tarea en un estado activo y el cambio le pega a ese estado',
         '• Actuaciones que al momento del pase están en un estado activo: las tareas que coinciden con el catálogo '
         'nuevo se conservan como cumplidas y las nuevas quedan pendientes. Esas tareas nuevas muestran la '
         'advertencia «Tareas pendientes», pero no frenan el avance.' + A),
        # 3 — punto 8: Parte Actora
        ('despues', 'Si tiene la tarea en un estado activo y el cambio le pega a ese estado',
         '• Demandas Parte Actora: en PRD no se crean tipos nuevos. La Demanda con Tipo de Intervención «Actora» toma '
         'el catálogo de Parte Actora, incluidas las existentes (con la regla anterior).' + A),
    ],
    '3': [
        # 1.1 Excel — punto 16
        ('despues', 'Letrado: sus actuaciones. Coordinador: las de sus áreas. Referente: todas.',
         'Asistente Jurídico y Visualizador también exportan, cada uno con lo que ve en su bandeja.' + A),
        # 1.2 SIGEJ — punto 14
        ('despues', 'El resto de los roles (letrado, asistente, coordinador y gerente) solo ve la marca',
         '• Penal: Mesa SACO no abre actuaciones de Penal. Las marca como cargadas en SIGEJ desde su bandeja, con un '
         'clic en la fila.' + A),
        # 1.5 Mis actuaciones — punto 15
        ('despues', 'Coordinador y Referente abren sin el botón activo.',
         '• Asistente Jurídico: tiene los mismos permisos que el Letrado y se le asignan actuaciones, así que el botón '
         'funciona igual: la bandeja abre con «Mis actuaciones» activo y muestra las que tiene asignadas. Los usuarios '
         'que no pueden tener actuaciones asignadas no ven el botón.' + A),
    ],
    '4': [
        # Punto 17
        ('despues', 'Actuaciones que hoy están en Respondido (decisión de negocio',
         '• Vencimientos: al volver a activas, los vencimientos pendientes de esas actuaciones pueden aparecer como '
         'vencidos en Principal. Es lo esperado: son pendientes reales que el letrado tiene que cerrar. Se avisa al '
         'área Penal antes del pase.' + A),
    ],
}

RE_P = re.compile(r'<w:p(?:\s[^>]*)?>.*?</w:p>', re.S)
RE_T = re.compile(r'<w:t(?:\s[^>]*)?>([^<]*)</w:t>')


def texto(p):
    return html.unescape(''.join(RE_T.findall(p)))


def parrafo_con(x, ancla):
    hits = [m for m in RE_P.finditer(x) if ancla in texto(m.group(0))]
    assert len(hits) == 1, f'{len(hits)} párrafos con: {ancla}'
    return hits[0]


def nuevo_parrafo(p_ref, t):
    ppr = re.search(r'<w:pPr>.*?</w:pPr>', p_ref, re.S)
    rpr = re.search(r'<w:r(?:\s[^>]*)?>\s*(<w:rPr>.*?</w:rPr>)', p_ref, re.S)
    ppr = ppr.group(0) if ppr else ''
    ppr = re.sub(r'<w:rPr>.*?</w:rPr>', '', ppr, flags=re.S)  # sin marca de párrafo heredada
    rpr = rpr.group(1) if rpr else ''
    rpr = re.sub(r'<w:b/>|<w:bCs/>', '', rpr)
    return f'<w:p>{ppr}<w:r>{rpr}<w:t xml:space="preserve">{escape(t)}</w:t></w:r></w:p>'


def main():
    doc, src, out = sys.argv[1:4]
    z = zipfile.ZipFile(src)
    files = {n: z.read(n) for n in z.namelist()}
    infos = {i.filename: i for i in z.infolist()}
    z.close()
    x = files['word/document.xml'].decode('utf-8')
    if MARCA in x:
        sys.exit('El documento ya tiene los ajustes: ' + src)

    insertados = {}  # ancla -> posición final del último párrafo insertado tras ella (mantiene el orden)
    for op, ancla, t in CAMBIOS[doc]:
        m = parrafo_con(x, ancla)
        if op == 'despues':
            pos = insertados.get(ancla, m.end())
            nuevo = nuevo_parrafo(m.group(0), t)
            x = x[:pos] + nuevo + x[pos:]
            insertados[ancla] = pos + len(nuevo)
        else:
            p = m.group(0)
            runs = list(RE_T.finditer(p))
            p2 = p[:runs[0].start()] + f'<w:t xml:space="preserve">{escape(t)}</w:t>'
            last = runs[0].end()
            for r in runs[1:]:
                p2 += p[last:r.start()] + '<w:t></w:t>'
                last = r.end()
            p2 += p[last:]
            x = x[:m.start()] + p2 + x[m.end():]

    files['word/document.xml'] = x.encode('utf-8')
    tmp = out + '.tmp'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zo:
        for n in ['[Content_Types].xml'] + [n for n in files if n != '[Content_Types].xml']:
            zo.writestr(infos[n], files[n], compress_type=zipfile.ZIP_DEFLATED)
    os.replace(tmp, out)
    print('ok', out, len(CAMBIOS[doc]), 'cambios')


if __name__ == '__main__':
    main()
