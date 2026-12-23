// Asistente IA SACO — catálogo de clases de documento y reglas de precarga.
// Fuente: docs/agente-ia/SPEC-IA-02_catalogo_documentos.md y SPEC-IA-03 §3.2.
// Todo es propuesta pendiente de validación por negocio (clases, ingesta por defecto,
// "Aplica en", máximos de página y mapeo de sugerencias).

import type { Area, ClaseDocumento, GrupoIA, IngestaIA, OrigenDocumento, TipoActividad, TipoGestion } from '../types'

const MAX_PRUEBA = 300 // valor de prueba (SPEC-IA-03 §3.3); el real lo define negocio

// Lanzamiento Judicializado comparte todas las clases de Civil y Laboral (decisión 2026-12-01).
const CIVIL_LABORAL: GrupoIA[] = ['DEMANDA_CIVIL', 'DEMANDA_LABORAL', 'LANZAMIENTO_JUDICIALIZADO']
const PENAL_SAE: GrupoIA[] = ['OFICIO_PENAL', 'CARTA_SAE']
const TODOS: GrupoIA[] = [] // vacío = aplica en todos

function c(id: string, label: string, ingesta: IngestaIA | null, aplica: GrupoIA[]): ClaseDocumento {
  return {
    id, label, ingesta_default: ingesta, aplica_en: aplica,
    max_paginas: ingesta === 'NO_ENVIAR' ? null : MAX_PRUEBA,
    activo: true,
  }
}

export const CLASES_DOCUMENTO_INICIAL: ClaseDocumento[] = [
  c('DEMANDA',              'Demanda',                    'INDEXAR',     CIVIL_LABORAL),
  c('CONTESTACION_DEMANDA', 'Contestación de demanda',    'INDEXAR',     CIVIL_LABORAL),
  c('ESCRITO',              'Escrito',                    'INDEXAR',     TODOS),
  c('ESCRITO_CONTRARIA',    'Escrito de la contraria',    'INDEXAR',     CIVIL_LABORAL),
  c('RECURSO',              'Recurso',                    'INDEXAR',     TODOS),
  c('ALEGATO',              'Alegato',                    'INDEXAR',     CIVIL_LABORAL),
  c('PERICIA',              'Pericia',                    'INDEXAR',     TODOS),
  c('SENTENCIA_1',          'Sentencia 1° instancia',     'INDEXAR',     CIVIL_LABORAL),
  c('SENTENCIA_2',          'Sentencia 2° instancia',     'INDEXAR',     CIVIL_LABORAL),
  c('RESOLUCION',           'Resolución / Providencia',   'INDEXAR',     TODOS),
  c('ACTA_AUDIENCIA',       'Acta de audiencia',          'INDEXAR',     TODOS),
  c('LIQUIDACION',          'Liquidación',                'INDEXAR',     CIVIL_LABORAL),
  c('OFICIO_NOTA_ENVIADA',  'Oficio / Nota enviada',      'SOLO_LISTAR', TODOS),
  c('RESPUESTA_OFICIO',     'Respuesta a oficio / nota',  'INDEXAR',     TODOS),
  c('CARTA_SAE',            'Carta SAE',                  'INDEXAR',     PENAL_SAE),
  c('DENUNCIA',             'Denuncia',                   'INDEXAR',     PENAL_SAE),
  c('PRUEBA_DOCUMENTAL',    'Prueba documental',          'SOLO_LISTAR', TODOS),
  c('CEDULA_NOTIFICACION',  'Cédula / Notificación',      'NO_ENVIAR',   TODOS),
  c('COMPROBANTE_PAGO',     'Comprobante de pago',        'NO_ENVIAR',   TODOS),
  c('CORREO_ELECTRONICO',   'Correo electrónico',         'NO_ENVIAR',   TODOS),
  c('OTRO',                 'Otro',                       null,          TODOS),
]

// ── Alcance (D1) ─────────────────────────────────────────────────────────────

export const GRUPOS_IA: { id: GrupoIA; label: string }[] = [
  { id: 'DEMANDA_CIVIL',   label: 'Demanda Civil' },
  { id: 'DEMANDA_LABORAL', label: 'Demanda Laboral' },
  { id: 'LANZAMIENTO_JUDICIALIZADO', label: 'Lanzamiento Judicializado' },
  { id: 'OFICIO_PENAL',    label: 'Oficio Penal' },
  { id: 'CARTA_SAE',       label: 'Carta SAE' },
]

/** Grupo IA de una actuación, o null si está fuera de alcance. */
export function grupoIA(tipo: TipoGestion | string, area: Area | string): GrupoIA | null {
  if (tipo === 'DEMANDA_CIVIL' || tipo === 'DEMANDA_CIVIL_ACTORA') return 'DEMANDA_CIVIL'
  if (tipo === 'DEMANDA_LABORAL' || tipo === 'DEMANDA_LABORAL_ACTORA') return 'DEMANDA_LABORAL'
  if (tipo === 'LANZAMIENTO_JUDICIALIZADO') return 'LANZAMIENTO_JUDICIALIZADO'
  if (tipo === 'OFICIO' && area === 'PENAL') return 'OFICIO_PENAL'
  if (tipo === 'CARTA_SUCESO') return 'CARTA_SAE'
  return null
}

/** Clases activas que se ofrecen en el selector para esa actuación. */
export function clasesParaActuacion(clases: ClaseDocumento[], grupo: GrupoIA | null): ClaseDocumento[] {
  return clases.filter(cl =>
    cl.activo !== false &&
    (grupo === null || cl.aplica_en.length === 0 || cl.aplica_en.includes(grupo)),
  )
}

// ── Textos de la opción de IA (SPEC-IA-03 §3.2) ──────────────────────────────

export const OPCIONES_INGESTA: { value: IngestaIA; label: string; ayuda: string; corto: string }[] = [
  { value: 'INDEXAR',     label: 'Que la IA lo lea',            corto: 'Lo lee la IA',  ayuda: 'La IA va a poder leer este documento y citarlo en sus respuestas.' },
  { value: 'SOLO_LISTAR', label: 'Solo listarlo en la causa',   corto: 'Solo listado',  ayuda: 'El asistente lo va a mostrar en el listado de documentos de la causa, pero no lo lee.' },
  { value: 'NO_ENVIAR',   label: 'No enviar al asistente',      corto: 'No se envía',   ayuda: 'El documento queda solo en SIAJ.' },
]

/** Texto del destino que fija la clase (la ingesta es automática). */
export const DESTINO_TEXTO: Record<IngestaIA, { titulo: string; ayuda: string }> = {
  INDEXAR:     { titulo: 'Se ingesta automáticamente', ayuda: 'La IA va a poder leer este documento y citarlo en sus respuestas.' },
  SOLO_LISTAR: { titulo: 'Se envía como documental',   ayuda: 'Aparece en el listado de documentos de la causa, pero la IA no lo lee.' },
  NO_ENVIAR:   { titulo: 'No se envía al asistente',   ayuda: 'El documento queda solo en SIAJ.' },
}

/** Color del texto según el destino: verde = se ingesta, azul = documental, gris = no se envía. */
export const DESTINO_COLOR: Record<IngestaIA, string> = {
  INDEXAR:     'text-green-700',
  SOLO_LISTAR: 'text-blue-700',
  NO_ENVIAR:   'text-gray-500',
}

export function colorDestino(v: IngestaIA | null | undefined): string {
  return v ? DESTINO_COLOR[v] : 'text-gray-500'
}

export const ORIGEN_LABEL: Record<OrigenDocumento, string> = {
  ALTA: 'Alta',
  DOCUMENTOS: 'Documentos',
  ACTIVIDAD: 'Actividad',
  TAREA: 'Tarea',
  HITO_PENAL: 'Hito',
  RESPUESTA_SOLICITUD: 'Respuesta a solicitud',
}

// ── Precarga de la clase según el origen (SPEC-IA-03 §3.2) ───────────────────

/** Alta: propuesta a validar con negocio. */
export function claseSugeridaAlta(tipo: TipoGestion | string, area: Area | string): string | null {
  const g = grupoIA(tipo, area)
  if (g === 'DEMANDA_CIVIL' || g === 'DEMANDA_LABORAL' || g === 'LANZAMIENTO_JUDICIALIZADO') return 'DEMANDA'
  if (g === 'CARTA_SAE') return 'CARTA_SAE'
  return null
}

/** Mapeo de ejemplo para la demo: tipo de actividad genérica → clase. */
export const CLASE_POR_TIPO_ACTIVIDAD: Partial<Record<TipoActividad, string>> = {
  PERICIA: 'PERICIA',
  NOTIFICACION: 'CEDULA_NOTIFICACION',
}

/** Mapeo de ejemplo para la demo: tarea → clase. El resto queda sin mapeo
 *  hasta que negocio valide la planilla SIAJ_Validacion_Ingesta_IA.xlsx. */
export function claseSugeridaTarea(tareaId: string, tareaNombre: string, estadoCodigo: string): string | null {
  const n = tareaNombre.toLowerCase()
  if (/^D[CL]A?_INI_01$/.test(tareaId)) return 'DEMANDA'
  if (estadoCodigo.startsWith('SENTENCIA_1')) return 'SENTENCIA_1'
  if (estadoCodigo.startsWith('SENTENCIA_2')) return 'SENTENCIA_2'
  if (n.includes('alegato')) return 'ALEGATO'
  if ((estadoCodigo === 'INICIO' || estadoCodigo === 'TRABA_LITIS') && n.includes('contestación de demanda')) {
    return 'CONTESTACION_DEMANDA'
  }
  return null
}

/** Hitos penales: precarga por la etiqueta del campo. Gana la primera regla que coincide. */
const REGLAS_HITO: [RegExp, string][] = [
  [/resoluci[oó]n/i,                                  'RESOLUCION'],
  [/apelaci[oó]n|adhesi[oó]n|recurso|queja|casaci[oó]n/i, 'RECURSO'],
  [/escrito|memorial/i,                               'ESCRITO'],
  [/documental|documentaci[oó]n/i,                    'PRUEBA_DOCUMENTAL'],
  [/notificaci[oó]n|citaciones/i,                     'CEDULA_NOTIFICACION'],
]

export function claseSugeridaHito(etiqueta: string): string | null {
  return REGLAS_HITO.find(([re]) => re.test(etiqueta))?.[1] ?? null
}

export const CLASE_RESPUESTA_SOLICITUD = 'RESPUESTA_OFICIO'
