"""Paquete Delta 1 (ticket HCM-318): un docx por cada punto del ticket, generado desde el maestro de Deltas 3.

Uso: py -I hcm318_paquete.py <docx maestro> <carpeta salida> <nombre xlsx del paquete>
Mismo enfoque que entrega1.py: los bloques se ubican por anclas de texto del maestro.
Solicitudes penales (2A, 6B, 6C) no va en este paquete.
"""
import re, sys, zipfile, os
from xml.sax.saxutils import escape
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from docx_body import split_body, text, load

MASTER, OUTDIR, XLSX_NAME = sys.argv[1], sys.argv[2], sys.argv[3]
MASTER_XLSX = 'SIAJ_Deltas3_Estados_y_Tareas.xlsx'

x = load(MASTER)
pre, it, post = split_body(x)
T = [text(e) for e in it]

def find(pred, lo=0):
    for i in range(lo, len(it)):
        if pred(T[i]):
            return i
    raise KeyError(lo)
def at(prefix, lo=0): return find(lambda t: t.startswith(prefix), lo)
def delta(n): return at(f'DELTA {n} —')
def blk(a, b): return it[a:b]

EMPTY = '<w:p/>'
PAGE = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'

# ------------------------------------------------------------------ plantillas
tpl_parte = it[at('PARTE A')]
tpl_delta = it[delta(2)]
tpl_intro = it[at('Orden en que')]
prio_tbl = it[find(lambda t: 'Prioridad 1' in t and 'Qué incluye' in t)]
prio_rows = re.findall(r'<w:tr[ >].*?</w:tr>', prio_tbl, re.S)
tbl_open = prio_tbl[:prio_tbl.find('<w:tr')]

def retitle(tbl, new):
    ts = list(re.finditer(r'<w:t(?: [^>]*)?>[^<]*</w:t>', tbl))
    out, last = [], 0
    for k, m in enumerate(ts):
        out.append(tbl[last:m.start()])
        out.append(f'<w:t xml:space="preserve">{escape(new) if k == 0 else ""}</w:t>')
        last = m.end()
    out.append(tbl[last:])
    return ''.join(out)

def para(t, bold=None, italic=False):
    rpr = re.search(r'<w:r>(<w:rPr>.*?</w:rPr>)<w:t>', tpl_intro).group(1)
    if italic:
        rpr = rpr.replace('<w:rPr>', '<w:rPr><w:i/><w:iCs/>').replace('w:val="222222"', 'w:val="555555"')
    rpr_b = rpr.replace('<w:rPr>', '<w:rPr><w:b/><w:bCs/>')
    ppr = re.search(r'<w:pPr>.*?</w:pPr>', tpl_intro).group(0)
    runs = f'<w:r>{rpr_b}<w:t xml:space="preserve">{escape(bold)} </w:t></w:r>' if bold else ''
    runs += f'<w:r>{rpr}<w:t xml:space="preserve">{escape(t)}</w:t></w:r>'
    return f'<w:p>{ppr}{runs}</w:p>'

def row(vals, fill=None, tpl=None):
    tpl = tpl or prio_rows[1]
    r = re.sub(r'w:fill="[0-9A-F]{6}"', f'w:fill="{fill}"', tpl) if fill else tpl
    for old, new in zip(re.findall(r'<w:t>(.*?)</w:t>', tpl), vals):
        r = r.replace(f'<w:t>{old}</w:t>', f'<w:t>{escape(new)}</w:t>', 1)
    return r

def tema(titulo, intro, origen, salto=True):
    return ([PAGE] if salto else []) + [retitle(tpl_parte, titulo), EMPTY, para(intro),
                                        para(origen, 'Origen:', italic=True), EMPTY]
def subtema(titulo): return [retitle(tpl_delta, titulo), EMPTY]

# ------------------------------------------------------------------ anclas
d2, d3, d4, d5, d6, d8 = delta(2), delta(3), delta(4), delta(5), delta(6), delta(8)
d13, d15, d16, d17, d18, d19 = delta(13), delta(15), delta(16), delta(17), delta(18), delta(19)
d27, d29, d30, d33, d37, d38 = delta(27), delta(29), delta(30), delta(33), delta(37), delta(38)
nxt = {d2: delta(10), d13: d15, d15: d16, d16: d17, d17: delta(19), d18: delta(22),
       d19: delta(31), d27: delta(28), d29: d30, d30: d33, d33: delta(35),
       d37: at('PARTE B —'), d38: at('PARTE C —')}
def cuerpo(d): return blk(d + 2, nxt[d])

s2b = at('2B —', d2)
s3a, s3b = at('3A —', d3), at('3B —', d3)
s5a, s5b = at('5A —', d5), at('5B —', d5)
s8_flujo = at('El flujo de estados de las Demandas', d8)
s8a, s8c, s8d = at('8A —', d8), at('8C —', d8), at('8D —', d8)
s8_reemplazo = at('Las tareas por estado detalladas', s8c)
s8_img = at('Demanda en Alegato', s8d)
s4b = at('4B —', d4)

# ------------------------------------------------------------------ anexos
i_anexos, i_anexoA, i_anexoB, i_anexoC = at('ANEXOS'), at('Anexo A —'), at('Anexo B —'), at('Anexo C —')
anexoA_txt = it[i_anexoA + 2].replace(
    'reemplaza a las tablas sueltas de versiones anteriores. Se generó desde el prototipo y contiene:',
    'es el Excel de estados y tareas del paquete HCM-318, con la hoja «Cambios» limitada a los Deltas del paquete. '
    'Contiene:')
assert 'limitada' in anexoA_txt
anexoA_tbl = it[i_anexoA + 4]
anexoA_tbl = anexoA_tbl.replace([r for r in re.findall(r'<w:tr[ >].*?</w:tr>', anexoA_tbl, re.S)
                                 if '<w:t>Catálogos</w:t>' in r][0], '')
ANEXO_EXCEL = [anexoA_txt, it[i_anexoA + 3], anexoA_tbl] + blk(i_anexoA + 5, i_anexoB)
ANEXO_MIGRADOR = blk(i_anexoC + 1, len(it) - 1)   # Anexo C completo (hasta el sectPr), sin su título

def anexos(lista):
    """lista de (titulo, bloques). Devuelve el bloque ANEXOS con títulos renumerados A, B…"""
    if not lista:
        return []
    out = blk(i_anexos, i_anexoA)
    for k, (titulo, bloques) in enumerate(lista):
        out += [retitle(it[i_anexoA], f'Anexo {"AB"[k]} — {titulo}')] + bloques
    return out

# ------------------------------------------------------------------ carátula y armado
PUNTOS = [
    ('1', 'Lanzamientos judicializados'),
    ('2', 'Estados y bifurcaciones flexibles'),
    ('3', 'Bandeja de actuaciones'),
    ('4', 'Penal: el estado «Respondido» queda activo'),
]
FILL = 'FFF9E0'
NOMBRE = {'1': 'SIAJ_HCM-318_1_Lanzamientos_Judicializados.docx', '2': 'SIAJ_HCM-318_2_Estados_y_Bifurcaciones.docx',
          '3': 'SIAJ_HCM-318_3_Bandejas.docx', '4': 'SIAJ_HCM-318_4_Penal_Respondido.docx'}
cover_base = it[at('Documento de Deltas 3')]
i_cover = at('Documento de Deltas 3')

def caratula(n, contenido, notas):
    titulo = dict(PUNTOS)[n]
    tbl_cont = (tbl_open + row(['Sección', 'Tema', 'Deltas', 'Qué incluye'], tpl=prio_rows[0])
                + ''.join(row(list(c), FILL) for c in contenido) + '</w:tbl>')
    tbl_paq = (tbl_open + row(['Punto', 'Tema', 'Documento', ''], tpl=prio_rows[0])
               + ''.join(row([p, t, NOMBRE[p], 'Este documento' if p == n else ''],
                             'E2EFDA' if p == n else None) for p, t in PUNTOS) + '</w:tbl>')
    out = [retitle(tpl_parte, f'HCM-318 · Punto {n} — {titulo}'), EMPTY,
           para('El ticket HCM-318 «SIAJ: Paquete Delta 1» pide cuatro mejoras. Cada una se entrega en un documento '
                'aparte, armado desde el Documento de Deltas 3. Cada título indica de qué Delta sale, para poder '
                'ubicarlo en el documento completo.'), EMPTY,
           tbl_cont, EMPTY]
    out += [para(t, b) for b, t in notas] + [EMPTY]
    out += [retitle(tpl_delta, 'Los cuatro documentos del paquete'), EMPTY, tbl_paq, EMPTY]
    return out

def armar(n, nombre, contenido, notas, secciones, lista_anexos):
    cover = cover_base.replace('<w:t>Documento de Deltas 3</w:t>',
                               f'<w:t>Documento de Deltas 3 — HCM-318 · Punto {n}</w:t>', 1)
    cover = cover.replace('<w:t>Cambios a las Historias de Usuario y Tareas Procesales</w:t>',
                          f'<w:t>{escape(dict(PUNTOS)[n])}</w:t>', 1)
    assert 'HCM-318' in cover
    body = (it[:i_cover] + [cover] + it[i_cover + 1:at('Índice de Cambios')]
            + caratula(n, contenido, notas) + secciones + anexos(lista_anexos) + [it[-1]])
    assert it[-1].startswith('<w:sectPr')
    doc = (pre + ''.join(body) + post).replace(MASTER_XLSX, XLSX_NAME)
    out = os.path.join(OUTDIR, nombre)
    zin = zipfile.ZipFile(MASTER)
    rels = zin.read('word/_rels/document.xml.rels').decode('utf-8')
    used = set(re.findall(r'r:(?:id|embed|link)="(rId\d+)"', doc))
    drop = set()
    def keep_rel(m):
        rid = re.search(r'Id="(rId\d+)"', m.group(0)).group(1)
        tgt = re.search(r'Target="([^"]+)"', m.group(0)).group(1)
        if rid not in used and tgt.startswith(('media/', 'embeddings/')):
            drop.add('word/' + tgt); return ''
        return m.group(0)
    rels2 = re.sub(r'<Relationship [^>]*/>', keep_rel, rels)
    ct = zin.read('[Content_Types].xml').decode('utf-8')
    for t in drop:
        ct = re.sub(r'<Override PartName="/' + re.escape(t) + r'"[^>]*/>', '', ct)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zout:
        for info in zin.infolist():
            if info.filename in drop:
                continue
            data = {'word/document.xml': doc.encode('utf-8'),
                    'word/_rels/document.xml.rels': rels2.encode('utf-8'),
                    '[Content_Types].xml': ct.encode('utf-8')}.get(info.filename) or zin.read(info.filename)
            zout.writestr(info, data)
    print('ok', nombre, '· elementos:', len(body), '· archivos quitados:', len(drop))

# ------------------------------------------------------------------ Punto 1: Lanzamientos judicializados
S = tema('Sección 1 — Iniciar Juicio y Lanzamiento Judicializado',
         'Todo lo que pasa cuando un letrado inicia juicio desde una actuación antecedente: se crea la actuación '
         'derivada, se avisa a Mesa SACO y, si el antecedente es un Lanzamiento, el Lanzamiento Judicializado nace '
         'con su tipo (Operativo / Comercial) y su nuevo ciclo de 11 estados. La causal con la que se finaliza el '
         'antecedente en cascada está en el documento del punto 2 (Finalización).',
         'Deltas 13, 19, 5, 2B y 8C · HU-15 (Iniciar Juicio) y HU-08 (Edición de Datos).')
S += subtema('1.1 Iniciar Juicio: actuación derivada y cierre del antecedente · Delta 13') + cuerpo(d13)
S += subtema('1.2 Aviso a Mesa SACO al iniciar un juicio · Delta 19') + cuerpo(d19)
S += subtema('1.3 Tipo de lanzamiento Operativo / Comercial · Deltas 5A y 2B') + blk(s5a, s5b) + blk(s2b, nxt[d2])
S += subtema('1.4 Ciclo de estados del Lanzamiento Judicializado · Deltas 5B, 5C, 5D y 8C')
S += blk(s5b, d8) + blk(s8c, s8_reemplazo) + [
    para('Las tareas de cada estado y el reemplazo del catálogo están en el documento del punto 2 y en el Excel '
         f'{XLSX_NAME} (Anexo A).'), EMPTY]
armar('1', 'SIAJ_HCM-318_1_Lanzamientos_Judicializados.docx',
      [('1', 'Iniciar Juicio y Lanzamiento Judicializado', '13, 19, 5, 2B, 8C',
        'Actuación derivada y cierre del antecedente en cascada, aviso a Mesa SACO, tipo de lanzamiento y ciclo de '
        '11 estados.')],
      [('Deltas que llegan en parte:', 'del Delta 2 va solo el 2B (el 2A, Solicitudes penales, queda para un paquete '
        'posterior); del Delta 8 va el 8C (el resto está en el punto 2).'),
       ('Anexos:', f'{XLSX_NAME} (estados y tareas) y migrador de Lanzamiento Judicializado.')],
      S, [('Excel de estados y tareas para desarrollo', ANEXO_EXCEL),
          ('Migrador: Lanzamiento Judicializado', ANEXO_MIGRADOR)])

# ------------------------------------------------------------------ Punto 2: Estados y bifurcaciones
S = tema('Sección 1 — Ciclos de estados con bifurcación',
         'Tipos de actuación cuyo ciclo deja de ser lineal: el letrado elige la rama al cambiar de estado.',
         'Deltas 8, 15, 16 y 17 · HU-11 (Cambiar Estado).')
S += subtema('1.1 Demandas Civil / Laboral: Favorable / Desfavorable · Delta 8')
S += [it[d8 + 2], EMPTY] + blk(s8_flujo, s8a) + blk(s8_img - 2, s8_img + 1) + [EMPTY]
S += subtema('1.2 Ciclo A: Acuerdo Extrajudicial pasa a Finalizado · Delta 15') + cuerpo(d15)
S += subtema('1.3 Mediaciones y SECLO · Delta 16') + cuerpo(d16)
S += subtema('1.4 Defensa Civil · Delta 17') + cuerpo(d17)
S += tema('Sección 2 — Finalización y desarchivado',
          'Cómo se cierra una actuación (causal obligatoria) y cómo se reabre para cargar una actividad (Desarchivado).',
          'Deltas 3 y 4B · HU-11 (Cambiar Estado) y HU-14 (Línea de Tiempo C/L).')
S += subtema('2.1 Causal de finalización obligatoria · Delta 3B')
S += blk(s3b, find(lambda t: t.startswith('DELTA '), s3b + 1))
S += subtema('2.2 Desarchivado · Deltas 3A y 4B') + blk(s3a, s3b) + blk(s4b, d6)
S += tema('Sección 3 — Catálogo de tareas por estado',
          'Las tareas de las Demandas, del Lanzamiento Judicializado y de los tipos con ciclo A/B se reemplazan por '
          'el catálogo nuevo. El detalle está en el Excel del paquete (Anexo A).',
          'Delta 8 (8A, 8B, 8C y 8D).')
S += subtema('3.1 Reemplazo total del catálogo · Delta 8') + blk(s8_reemplazo, s8d)
S += subtema('3.2 Tareas nuevas y modificadas · Deltas 8A y 8B') + blk(s8a, s8c) + blk(s8d, s8_img - 2)
armar('2', 'SIAJ_HCM-318_2_Estados_y_Bifurcaciones.docx',
      [('1', 'Ciclos de estados con bifurcación', '8, 15, 16, 17',
        'Demandas Favorable / Desfavorable, Acuerdo Extrajudicial a Finalizado, Mediaciones / SECLO y Defensa Civil.'),
       ('2', 'Finalización y desarchivado', '3, 4B', 'Causal de finalización obligatoria y sub-estado Desarchivado.'),
       ('3', 'Catálogo de tareas por estado', '8 (8A–8D)',
        'Reemplazo total del catálogo de tareas; detalle en el Excel del paquete.')],
      [('Deltas que llegan en parte:', 'del Delta 4 va solo el 4B (Desarchivado); el 4A (Reply / Editar / Eliminar) '
        'queda para un paquete posterior. El ciclo del Lanzamiento Judicializado (8C) está en el punto 1.'),
       ('Anexos:', f'{XLSX_NAME} (estados, bifurcaciones y tareas).')],
      S, [('Excel de estados y tareas para desarrollo', ANEXO_EXCEL)])

# ------------------------------------------------------------------ Punto 3: Bandejas
S = tema('Sección 1 — Bandeja de actuaciones',
         'Cambios en las bandejas de Mesa SACO y del Letrado: exportar a Excel, marcar, filtrar, acceso rápido y '
         'orden por fecha de recepción.',
         'Deltas 18, 27, 29, 30, 33 y 37 · HU-01 (Bandejas).')
S += subtema('1.1 Exportar a Excel (Mesa SACO y Letrado) · Delta 18') + cuerpo(d18)
S += subtema('1.2 Marca «Cargada en SIGEJ» · Delta 27') + cuerpo(d27)
S += subtema('1.3 El filtro de Carátula también busca por Remitente · Delta 29') + cuerpo(d29)
S += subtema('1.4 Columnas y filtros «Tipo de Juicio» y «Tipo de Hecho» · Delta 30') + cuerpo(d30)
S += subtema('1.5 Botón «Mis actuaciones» · Delta 33') + cuerpo(d33)
S += subtema('1.6 Orden por llegada: causas y actuaciones sin causa en una sola lista · Delta 37') + cuerpo(d37)
armar('3', 'SIAJ_HCM-318_3_Bandejas.docx',
      [('1', 'Bandeja de actuaciones', '18, 27, 29, 30, 33, 37',
        'Exportar a Excel, «Cargada en SIGEJ», filtro por Remitente, Tipo de Juicio / Hecho, «Mis actuaciones» y '
        'orden por fecha de recepción.')],
      [('Anexos:', 'no tiene.')], S, [])

# ------------------------------------------------------------------ Punto 4: Penal, Respondido activo
S = tema('Sección 1 — El estado «Respondido» queda activo',
         'Hoy, al pasar a Respondido la actuación se cierra sola. Pasa a ser un estado activo: la actuación sigue a la '
         'vista del letrado hasta que la pasa a Finalizado. Lo pidió el área Penal y se aplica también a Oficio, '
         'Carta Documento y Otras presentaciones / gestiones, que tienen el mismo estado.',
         'Delta 38 · HU-11 (Cambiar Estado).')
S += subtema('1.1 «Respondido» deja de archivar la actuación · Delta 38') + cuerpo(d38)
armar('4', 'SIAJ_HCM-318_4_Penal_Respondido.docx',
      [('1', 'El estado «Respondido» queda activo', '38',
        'Oficio Penal, Oficio, Carta Documento y Otras: la actuación se cierra recién al pasar a Finalizado.')],
      [('Anexos:', 'no tiene.')], S, [])
