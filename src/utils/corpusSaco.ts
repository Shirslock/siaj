// Asistente IA SACO (prototipo) — corpus simulado y filtros del chat.
// No hay RAG real: las causas y los "documentos" salen de las actuaciones del prototipo
// que están en alcance (SPEC-IA-03 D1) y de su línea de tiempo. Los filtros replican los
// del chat de Taligent (11 campos); la metadata sigue el contrato de SPEC-IA-01.

import type { Expediente, GrupoIA } from '../types'
import { grupoIA } from '../data/clasesDocumento'
import { JUZGADOS, LINEAS_FERROVIARIAS, TIPOS_GESTION } from '../data/catalogos'
import { getNombreCompleto, getUsuarioById } from '../data/usuarios'

export type DocumentTypeSaco = 'demanda_civil' | 'demanda_laboral' | 'lanzamiento_judicializado' | 'oficio_penal' | 'carta_sae'

export interface FiltrosSaco {
  causa: string
  tipo_gestion: string
  tipo_documento: string
  juzgado: string
  tipo_juicio: string
  tipo_hecho: string
  linea: string
  parte_actora: string
  parte_demandada: string
  abogado: string
  tipo_intervencion: string
}

export const FILTROS_VACIOS: FiltrosSaco = {
  causa: '', tipo_gestion: '', tipo_documento: '', juzgado: '', tipo_juicio: '', tipo_hecho: '',
  linea: '', parte_actora: '', parte_demandada: '', abogado: '', tipo_intervencion: '',
}

/** Definición de los 11 filtros, en el orden en que los muestra el chat de Taligent. */
export const DEFINICION_FILTROS: { key: keyof FiltrosSaco; label: string; tipo: 'texto' | 'select' }[] = [
  { key: 'causa',             label: 'Causa',                 tipo: 'texto' },
  { key: 'tipo_gestion',      label: 'Tipo de gestión',       tipo: 'select' },
  { key: 'tipo_documento',    label: 'Tipo de documento',     tipo: 'select' },
  { key: 'juzgado',           label: 'Juzgado',               tipo: 'select' },
  { key: 'tipo_juicio',       label: 'Tipo de juicio',        tipo: 'select' },
  { key: 'tipo_hecho',        label: 'Tipo de hecho',         tipo: 'select' },
  { key: 'linea',             label: 'Línea ferroviaria',     tipo: 'select' },
  { key: 'parte_actora',      label: 'Parte actora',          tipo: 'texto' },
  { key: 'parte_demandada',   label: 'Parte demandada',       tipo: 'texto' },
  { key: 'abogado',           label: 'Abogado designado',     tipo: 'select' },
  { key: 'tipo_intervencion', label: 'Tipo de intervención',  tipo: 'select' },
]

const DOCUMENT_TYPE: Record<GrupoIA, DocumentTypeSaco> = {
  DEMANDA_CIVIL: 'demanda_civil',
  DEMANDA_LABORAL: 'demanda_laboral',
  LANZAMIENTO_JUDICIALIZADO: 'lanzamiento_judicializado',
  OFICIO_PENAL: 'oficio_penal',
  CARTA_SAE: 'carta_sae',
}

export interface MetadataSaco {
  actuacion_id: string
  numero_causa: string
  caratula: string
  tipo_gestion: string
  tipo_documento: DocumentTypeSaco
  juzgado: string
  tipo_juicio: string
  tipo_hecho: string
  linea: string
  parte_actora: string
  parte_demandada: string
  abogado: string
  tipo_intervencion: string
  estado: string
}

export interface DocumentoSaco {
  nombre: string
  clase: string
  modo: 'INDEXAR' | 'SOLO_LISTAR'
  fecha: string
  resumen: string
}

export interface CausaSaco {
  meta: MetadataSaco
  documentos: DocumentoSaco[]
}

const s = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

function resolverLinea(v: string): string {
  return LINEAS_FERROVIARIAS.find(l => l.id === v)?.label ?? v
}
function resolverJuzgado(v: string): string {
  return JUZGADOS.find(j => j.id === v)?.label ?? v
}

/** Metadata de una actuación según el contrato de SPEC-IA-01 (solo lo que el chat filtra y cita). */
export function metadataSaco(exp: Expediente): MetadataSaco | null {
  const grupo = grupoIA(exp.tipo, exp.area)
  if (!grupo) return null
  const m = exp.campos_mesa, a = exp.campos_abogado
  const abogado = exp.abogado_id ? getUsuarioById(exp.abogado_id) : undefined
  return {
    actuacion_id: exp.id,
    numero_causa: exp.numero_causa || s(m.mesa_num_causa) || exp.id,
    caratula: exp.caratula || s(m.mesa_caratula),
    tipo_gestion: TIPOS_GESTION.find(t => t.code === exp.tipo)?.label ?? exp.tipo,
    tipo_documento: DOCUMENT_TYPE[grupo],
    juzgado: resolverJuzgado(s(m.mesa_juzgado) || s(a.abg_juzgado) || exp.juzgado || ''),
    tipo_juicio: s(m.mesa_juicio),
    tipo_hecho: s(a.abg_tipo_hecho),
    linea: resolverLinea(s(m.mesa_linea) || s(a.abg_linea) || exp.linea || ''),
    parte_actora: s(m.mesa_parte_actora),
    parte_demandada: s(m.mesa_parte_dem),
    abogado: abogado ? getNombreCompleto(abogado).toUpperCase() : '',
    tipo_intervencion: s(m.mesa_tipo_intervencion),
    estado: exp.estadoProcesal ?? exp.estado,
  }
}

const ACTIVIDADES_DE_SISTEMA = new Set(['RECEPCION', 'MOVIMIENTO'])

/** Documentos de la causa que el asistente "conoce": los catalogados y las piezas de la línea de tiempo. */
function documentosDeCausa(exp: Expediente): DocumentoSaco[] {
  const docs: DocumentoSaco[] = []
  for (const d of exp.documentos) {
    if (d.eliminado || d.ingesta_ia === 'NO_ENVIAR' || d.ingesta_ia === null) continue
    if (d.estado_ingesta && d.estado_ingesta !== 'DISPONIBLE') continue
    docs.push({
      nombre: d.nombre,
      clase: d.clase_documento ?? 'OTRO',
      modo: d.ingesta_ia === 'SOLO_LISTAR' ? 'SOLO_LISTAR' : 'INDEXAR',
      fecha: '',
      resumen: '',
    })
  }
  for (const act of exp.timeline) {
    if (act.eliminado || ACTIVIDADES_DE_SISTEMA.has(act.tipo) || !act.titulo) continue
    docs.push({
      nombre: `${act.titulo}.pdf`,
      clase: act.tipo,
      modo: 'INDEXAR',
      fecha: act.fecha,
      resumen: act.descripcion ?? '',
    })
  }
  return docs
}

export function causasSaco(expedientes: Expediente[]): CausaSaco[] {
  const out: CausaSaco[] = []
  for (const exp of expedientes) {
    const meta = metadataSaco(exp)
    if (meta) out.push({ meta, documentos: documentosDeCausa(exp) })
  }
  return out
}

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Los filtros se aplican siempre sobre la búsqueda (el filtro por causa nunca se relaja). */
export function aplicarFiltros(causas: CausaSaco[], f: FiltrosSaco): CausaSaco[] {
  return causas.filter(({ meta }) =>
    (!f.causa || norm(meta.numero_causa).includes(norm(f.causa)) || norm(meta.caratula).includes(norm(f.causa))) &&
    (!f.tipo_gestion || meta.tipo_gestion === f.tipo_gestion) &&
    (!f.tipo_documento || meta.tipo_documento === f.tipo_documento) &&
    (!f.juzgado || meta.juzgado === f.juzgado) &&
    (!f.tipo_juicio || meta.tipo_juicio === f.tipo_juicio) &&
    (!f.tipo_hecho || meta.tipo_hecho === f.tipo_hecho) &&
    (!f.linea || meta.linea === f.linea) &&
    (!f.parte_actora || norm(meta.parte_actora).includes(norm(f.parte_actora))) &&
    (!f.parte_demandada || norm(meta.parte_demandada).includes(norm(f.parte_demandada))) &&
    (!f.abogado || meta.abogado === f.abogado) &&
    (!f.tipo_intervencion || meta.tipo_intervencion === f.tipo_intervencion),
  )
}

const CAMPO_DE_FILTRO: Partial<Record<keyof FiltrosSaco, keyof MetadataSaco>> = {
  tipo_gestion: 'tipo_gestion', tipo_documento: 'tipo_documento', juzgado: 'juzgado',
  tipo_juicio: 'tipo_juicio', tipo_hecho: 'tipo_hecho', linea: 'linea', abogado: 'abogado',
  tipo_intervencion: 'tipo_intervencion',
}

/** Valores disponibles de cada desplegable (facetas), sacados de las causas en alcance. */
export function opcionesFiltros(causas: CausaSaco[]): Partial<Record<keyof FiltrosSaco, string[]>> {
  const res: Partial<Record<keyof FiltrosSaco, string[]>> = {}
  for (const [filtro, campo] of Object.entries(CAMPO_DE_FILTRO) as [keyof FiltrosSaco, keyof MetadataSaco][]) {
    res[filtro] = [...new Set(causas.map(c => c.meta[campo]).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'es'))
  }
  return res
}

export function filtrosActivos(f: FiltrosSaco): number {
  return Object.values(f).filter(Boolean).length
}

const MAX_CAUSAS_CONTEXTO = 25
const MAX_RESUMEN = 280

/** Contexto que recibe el modelo: solo las causas que pasan los filtros, con sus documentos. */
export function construirContextoSaco(causas: CausaSaco[], f: FiltrosSaco): string {
  const filtradas = aplicarFiltros(causas, f)
  return JSON.stringify({
    filtros_activos: Object.fromEntries(Object.entries(f).filter(([, v]) => v)),
    total_causas_que_cumplen: filtradas.length,
    causas: filtradas.slice(0, MAX_CAUSAS_CONTEXTO).map(c => ({
      ...c.meta,
      documentos: c.documentos.map(d => ({
        nombre: d.nombre,
        clase: d.clase,
        modo: d.modo === 'SOLO_LISTAR' ? 'documental (solo se lista, no se lee)' : 'indexado',
        fecha: d.fecha || undefined,
        fragmento: d.modo === 'INDEXAR' ? d.resumen.slice(0, MAX_RESUMEN) || undefined : undefined,
      })),
    })),
  })
}
