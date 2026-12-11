# -*- coding: utf-8 -*-
"""Documento para el área de negocio: todos los cambios documentados, para que prioricen la primera entrega.
Usa la plantilla de Trenes (scripts/plantilla-trenes). Reemplaza a negocio_cambios.cjs.
Uso: py -I negocio_cambios.py <salida.docx>
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "plantilla-trenes"))
from plantilla_trenes import Doc, AZUL, GRIS, _shade, _bordes_tabla, _rgb
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

GRUPOS = [
    ("Alta y datos de la actuación", [
        ("Montos en varias monedas", "Cada campo de monto admite varios importes, uno por moneda (por ejemplo, un rubro en pesos y otro en dólares). Los totales se muestran por moneda, sin convertir. Las monedas se administran desde Configuración.", "Mesa SACO, letrados, Gerencia (indicador de monto expuesto)", "12"),
        ("Más de un remitente", "El campo Remitente de Carta Documento y Otras admite varios remitentes (hasta 10).", "Mesa SACO, letrados", "28"),
        ("Agrupador de causa automático en Oficio Penal", "Con N° de Causa, N° de IPP y N° de Sumario, el sistema elige solo con cuál agrupar (primero Causa, después IPP, después Sumario) y se renombra si se completa uno de mayor prioridad.", "Mesa SACO, letrados de Penal", "10"),
        ("Baja de «Pedido de Causa Penal»", "Deja de ofrecerse como tipo de gestión en el alta. Queda inactivo, sin borrarse el histórico.", "Mesa SACO", "14"),
    ]),
    ("Bandejas", [
        ("Exportar las bandejas a Excel", "Botón para descargar en Excel las filas que se ven en pantalla con los filtros aplicados, en la bandeja de Mesa SACO y en la del letrado.", "Mesa SACO, letrados, coordinadores", "18"),
        ("Marca «Cargada en SIGEJ»", "Mesa SACO marca la actuación cuando ya la cargó en SIGEJ y puede filtrar su bandeja por esa marca.", "Mesa SACO", "27"),
        ("El filtro de Carátula también busca por Remitente", "Al escribir en el filtro de Carátula también aparecen las actuaciones cuyo remitente coincide.", "Mesa SACO, letrados", "29"),
        ("Tipo de Juicio y Tipo de Hecho en la bandeja del letrado", "Columnas y filtros nuevos para ubicar actuaciones por tipo de juicio o de hecho.", "Letrados, coordinadores", "30"),
        ("Botón «Mis actuaciones»", "Acceso rápido para ver solo las actuaciones propias. Para el letrado viene activado al entrar.", "Letrados, coordinadores, referentes", "33"),
    ]),
    ("Pantalla principal y menú", [
        ("Filtro «Por letrado» en la pantalla principal", "Además de Mías / Mi área / Todo, el coordinador y el gerente pueden ver los indicadores de un letrado puntual.", "Coordinadores, Gerencia", "22"),
        ("Tarjetas de indicadores más compactas", "Las 5 tarjetas de la pantalla principal ocupan menos alto, para que se vea más información sin bajar.", "Todos los usuarios", "24"),
        ("Tarjetas propias del área Penal", "Indicadores específicos de Penal: Oficios en trámite y cumplidos, Querellas, Defensas penales y Carta SAE. Quien tiene áreas mezcladas elige Civil/Laboral o Penal.", "Área Penal, Gerencia", "35"),
        ("Rediseño visual del menú lateral", "Menú con fondo oscuro, logo en blanco y la opción activa resaltada. Es un cambio estético.", "Todos los usuarios", "23"),
    ]),
    ("Estados, ciclos y tareas (Civil / Laboral)", [
        ("Lanzamiento Judicializado: tipo y nuevo ciclo", "Al judicializar un Lanzamiento se elige si es Operativo o Comercial. El ciclo pasa de 6 a 11 estados y en Constatación Judicial se elige el camino según haya o no personas vulnerables.", "Letrados de Civil", "5, 2B, 8C"),
        ("Iniciar Juicio: actuación nueva y cierre del antecedente", "Iniciar Juicio siempre crea una actuación nueva para el juicio. Cuando el juicio se finaliza, la actuación de origen se finaliza sola, y el sistema avisa si quedaron tareas pendientes.", "Letrados de Civil y Laboral", "13"),
        ("Aviso a Mesa SACO al iniciar un juicio", "Cuando un letrado inicia un juicio, Mesa SACO recibe un aviso en la campana de notificaciones.", "Mesa SACO", "19"),
        ("Demandas: sentencia favorable o desfavorable", "En Alegato y en Apelación el letrado indica si la sentencia fue favorable o desfavorable. Se elimina el estado Recurso de Queja.", "Letrados de Civil y Laboral", "8"),
        ("Catálogo de tareas nuevo", "Las tareas por estado de las Demandas, del Lanzamiento Judicializado y de los tipos con ciclo A/B se reemplazan por las de la planilla de negocio (v2). Las tareas de análisis pasan de Asignado a En Análisis, y Devuelto al Sector Requirente pasa a tener 4 tareas.", "Letrados de Civil y Laboral", "8"),
        ("Causal de finalización obligatoria", "Al finalizar una Demanda hay que elegir la causal, según la etapa en que esté (por ejemplo: desistimiento, allanamiento, sentencia firme favorable o desfavorable, cumplimiento total). Se puede finalizar desde cualquier estado.", "Letrados de Civil y Laboral", "3B"),
        ("Desarchivar una actuación", "Una actuación finalizada o archivada se puede desarchivar para cargar una actividad y después volver a archivarla. Queda registrado en la línea de tiempo.", "Letrados de todas las áreas", "3A, 4B"),
        ("Acuerdo Extrajudicial pasa a Finalizado", "En los tipos con ciclo A (Cobro de Cánones, Reclamo a Contratistas, etc.), desde Acuerdo Extrajudicial se puede avanzar a Finalizado. Antes no tenía salida.", "Letrados de Civil y Laboral", "15"),
        ("Mediaciones y SECLO con ciclo de estados", "Pasan de una lista libre de estados a un ciclo ordenado que termina en Cumplido con acuerdo o Cumplido sin acuerdo.", "Letrados de Civil y Laboral", "16"),
        ("Defensa Civil con ciclo de estados", "Pasa de una lista libre a un ciclo ordenado en el que el letrado indica si asume o no la representación.", "Letrados de Civil", "17"),
    ]),
    ("Línea de tiempo y actividades", [
        ("Responder, editar y eliminar actividades", "En la línea de tiempo (Civil/Laboral y Penal) se puede responder una actividad, editarla o eliminarla. Los movimientos del sistema no se pueden modificar.", "Letrados de todas las áreas", "4A, 6A"),
        ("Adjuntar varios archivos a la vez", "En toda carga (salvo el alta) se pueden adjuntar varios archivos juntos. No se admiten videos, tampoco dentro de un .zip.", "Letrados, Mesa SACO", "20"),
        ("Vencimientos: marcar cumplido o quitar", "El vencimiento de una actividad se puede marcar como cumplido o quitar, y se ve como etiqueta en la tarjeta de la actividad.", "Letrados de Civil y Laboral", "21"),
    ]),
    ("Penal", [
        ("Solicitudes penales como actividades", "Las 10 solicitudes penales (Información, Filmaciones, Citaciones, etc.) se cargan como actividades en la línea de tiempo, cada una con su formulario. Se marcan «Sin completar» mientras falten datos. Se quita el campo Tipo de Solicitud de la solapa Datos.", "Letrados de Penal", "2A, 6B, 6C"),
        ("Iniciar Querella desde Carta SAE", "Desde una Carta SAE Suceso / Denuncia se puede iniciar la Querella. No se habilita si la actuación no tiene tipo de intervención o es «Sin intervención».", "Letrados de Penal", "7"),
        ("Nuevo nombre del estado «Elevación a Juicio»", "En Querella y Defensa Penal pasa a llamarse «Requerimiento de Elevación a Juicio (Etapa Intermedia)».", "Letrados de Penal", "31"),
        ("Excepciones, Planteo de Nulidad y actividades de la etapa Intermedia", "Se agregan los hitos «Excepciones» y «Planteo de Nulidad» y las actividades de la etapa Intermedia, según el cuadro de SIAJ.", "Letrados de Penal", "32"),
        ("Nueva etapa «Recurso Extraordinario Federal»", "En Querella y Defensa Penal se agrega la etapa REF entre Juicio y Ejecución Penal, igual que en Civil.", "Letrados de Penal", "34"),
        ("Actuaciones confidenciales", "Una actuación de Penal se puede marcar como confidencial. La marcan y desmarcan el letrado asignado, el coordinador y los gerentes. Marcada, solo la ven ellos: Mesa SACO ve la fila en la bandeja pero no entra al detalle. Sin marca, la ve todo el área Penal. Al reasignarla, el letrado anterior deja de verla. Hoy rige el cambio de emergencia ya aplicado en producción.", "Área Penal, Gerencia, Mesa SACO", "36"),
    ]),
    ("Configuración", [
        ("Matrículas de abogados y reactivar valores de catálogos", "Cada abogado se carga con sus matrículas (CABA, Provincia, Federal), cada una con tomo y folio. En todos los catálogos, un valor dado de baja se puede volver a activar desde Editar, sin tener que cargarlo de nuevo.", "Administradores de catálogos", "11"),
        ("Filtros en Organismos Judiciales", "Búsqueda por texto, provincia y estado en las tablas de juzgados, tribunales, fiscalías, UFI y comisarías.", "Administradores del sistema", "25"),
    ]),
]

# numeración correlativa para las referencias cruzadas
NUM = {}
n = 0
for _, items in GRUPOS:
    for it in items:
        n += 1
        NUM[it[0]] = n
N = NUM.__getitem__

JUNTOS = [
    f"{N('Lanzamiento Judicializado: tipo y nuevo ciclo')}, {N('Iniciar Juicio: actuación nueva y cierre del antecedente')} y {N('Aviso a Mesa SACO al iniciar un juicio')}: los tres cambian la misma pantalla (Iniciar Juicio). Conviene que tengan la misma prioridad.",
    f"{N('Iniciar Juicio: actuación nueva y cierre del antecedente')} necesita el {N('Causal de finalización obligatoria')}: la actuación de origen se cierra con la misma causal que el juicio.",
    f"{N('Demandas: sentencia favorable o desfavorable')} y {N('Catálogo de tareas nuevo')}: las tareas nuevas de las Demandas están armadas sobre el ciclo nuevo. Si uno va en la primera entrega, conviene que el otro también.",
    f"{N('Catálogo de tareas nuevo')} incluye las tareas del Lanzamiento Judicializado. Si se prioriza el {N('Lanzamiento Judicializado: tipo y nuevo ciclo')}, esas tareas van con él aunque el resto del catálogo espere.",
]

ANCHOS = [1.1, 11.1, 4.3, 2.0, 2.7, 4.5]  # = 25,7 cm (A4 apaisado)
AMARILLO = "FFF9E0"


def _no_partir(row):
    trPr = row._tr.get_or_add_trPr(); e = OxmlElement("w:cantSplit"); e.set(qn("w:val"), "true"); trPr.append(e)


def tabla(doc, items):
    t = doc.d.add_table(rows=1, cols=6); _bordes_tabla(t)
    for i, h in enumerate(["N°", "Cambio", "Quién lo usa", "Ref.", "Prioridad (1/2/3)", "Comentarios"]):
        c = t.rows[0].cells[i]; _shade(c, AZUL)
        par = c.paragraphs[0]
        if i == 0 or i >= 3: par.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = par.add_run(h); r.bold = True; r.font.size = Pt(9); r.font.color.rgb = _rgb("FFFFFF")
    trPr = t.rows[0]._tr.get_or_add_trPr(); e = OxmlElement("w:tblHeader"); e.set(qn("w:val"), "true"); trPr.append(e)
    _no_partir(t.rows[0])
    for c in t.rows[0].cells:  # el encabezado no queda solo al pie de página
        c.paragraphs[0].paragraph_format.keep_with_next = True
    for titulo, desc, quien, ref in items:
        row = t.add_row(); _no_partir(row); c = row.cells
        p = c[0].paragraphs[0]; p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(str(NUM[titulo])); r.bold = True; r.font.size = Pt(9.5); r.font.color.rgb = _rgb(AZUL)
        p = c[1].paragraphs[0]; p.paragraph_format.space_after = Pt(2)
        r = p.add_run(titulo); r.bold = True; r.font.size = Pt(9.5)
        r = c[1].add_paragraph().add_run(desc); r.font.size = Pt(9)
        c[2].paragraphs[0].add_run(quien).font.size = Pt(9)
        p = c[3].paragraphs[0]; p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(ref); r.font.size = Pt(8.5); r.font.color.rgb = _rgb(GRIS)
        _shade(c[4], AMARILLO); _shade(c[5], AMARILLO)
    for row in t.rows:
        for i, w in enumerate(ANCHOS): row.cells[i].width = Cm(w)


def bullet(doc, partes):
    par = doc.d.add_paragraph(style="List Bullet")
    for txt, neg in partes:
        r = par.add_run(txt); r.bold = neg
    return par


d = Doc("SIAJ — Cambios documentados para priorizar", "Documento para el área de negocio · Noviembre 2026",
        pie="SIAJ · Cambios para priorizar · Uso interno", apaisado=True)

d.h1("Para qué es este documento")
d.p("Estos son todos los cambios al sistema que ya están documentados y listos para pasar a desarrollo. Desarrollo los va a recibir "
    "por partes, así que necesitamos que nos indiquen cuáles son los más importantes para la primera entrega.")
d.p("Cada cambio está explicado en pocas líneas. La columna «Ref.» es la referencia al documento técnico; no hace falta tenerla en cuenta para priorizar.")

d.h1("Cómo completarlo")
for k, t in (("1", "lo necesitamos en la primera entrega."), ("2", "puede ir en la segunda entrega."), ("3", "puede esperar.")):
    bullet(d, [(f"Prioridad {k}: ", True), (t, False)])
d.nota("En la columna «Comentarios» pueden agregar lo que consideren: si un cambio ya no hace falta, si hay que ajustarlo o si depende "
       "de otra cosa. Las celdas para completar están en amarillo.")

d.h1("Cambios que conviene priorizar juntos")
d.p("Algunos cambios dependen de otros. Si les dan prioridades distintas, lo conversamos:")
for t in JUNTOS:
    bullet(d, [(t, False)])

for i, (titulo, items) in enumerate(GRUPOS):
    h = d.h1(titulo)
    if i == 0: h.paragraph_format.page_break_before = True
    h.paragraph_format.keep_with_next = True
    tabla(d, items)

# Word exige un párrafo después de la última tabla: que no ocupe una página en blanco
fin = d.d.add_paragraph()
fin.paragraph_format.space_before = fin.paragraph_format.space_after = Pt(0)
fin.paragraph_format.line_spacing = Pt(1)
fin.add_run().font.size = Pt(1)
d.guardar(sys.argv[1])
print("ok", n, "cambios")
