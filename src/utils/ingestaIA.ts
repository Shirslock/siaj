// Asistente IA SACO — simulación de la sincronización con Taligent (SPEC-IA-03 §7).
// No hay integración real: Pendiente → (2 s) Procesando → (4 s) Disponible.
// Si el nombre del archivo contiene "error", termina en Error (Reintentar lo lleva a Disponible).

import type { AdjuntoRef, Documento, Expediente, IngestaIA, OrigenDocumento } from '../types'
import { MAPA_INICIAR_JUICIO } from './iniciarJuicio'
import { grupoIA } from '../data/clasesDocumento'
import { useExpedientesStore } from '../store/expedientes.store'
import { crearDocumento, vaALaIA, type ArchivoCatalogado, type ContextoCatalogacion } from './catalogacion'

const ERROR_SIMULADO = 'El documento no se pudo procesar (simulado).'

// Token por documento: un cambio posterior invalida los timers anteriores.
const corridas = new Map<string, number>()

function patch(expId: string, docId: string, p: Partial<Documento>) {
  useExpedientesStore.getState().actualizarDocumento(expId, docId, p)
}

/** Alta simulada (POST /documents). */
export function simularAlta(expId: string, doc: Pick<Documento, 'id' | 'nombre'>, permitirError = true) {
  const token = (corridas.get(doc.id) ?? 0) + 1
  corridas.set(doc.id, token)
  const vigente = () => corridas.get(doc.id) === token
  patch(expId, doc.id, { estado_ingesta: 'PENDIENTE', ingesta_error: null, saco_document_id: null })
  setTimeout(() => { if (vigente()) patch(expId, doc.id, { estado_ingesta: 'PROCESANDO' }) }, 2000)
  setTimeout(() => {
    if (!vigente()) return
    if (permitirError && doc.nombre.toLowerCase().includes('error')) {
      patch(expId, doc.id, { estado_ingesta: 'ERROR', ingesta_error: ERROR_SIMULADO })
    } else {
      patch(expId, doc.id, {
        estado_ingesta: 'DISPONIBLE',
        saco_document_id: `saco_${Math.random().toString(36).slice(2, 10)}`,
      })
    }
  }, 4000)
}

/** Baja simulada (DELETE /documents/{id}). */
export function simularBaja(expId: string, docId: string) {
  corridas.set(docId, (corridas.get(docId) ?? 0) + 1)
  patch(expId, docId, { estado_ingesta: 'NO_APLICA', saco_document_id: null, ingesta_error: null })
}

/** Arranca la ingesta de documentos recién registrados. */
export function iniciarIngesta(expId: string, docs: Documento[]) {
  docs
    .filter(d => vaALaIA(d.ingesta_ia) && d.estado_ingesta !== 'EN_ESPERA_CAUSA')
    .forEach(d => simularAlta(expId, d))
}

/** Reintentar: solo desde Error. Vuelve a Pendiente y termina en Disponible. */
export function reintentarIngesta(expId: string, doc: Documento) {
  simularAlta(expId, doc, false)
}

/**
 * Editar catalogación (SPEC-IA-03 §5): aplica la nueva clase/opción y simula
 * el alta, la baja o la baja + alta en Taligent según corresponda.
 */
export function aplicarCatalogacion(
  expId: string,
  doc: Documento,
  clase: string | null,
  ingesta: IngestaIA | null,
  enAlcance: boolean,
  enEspera = false,
) {
  const antes = doc.ingesta_ia ?? null
  patch(expId, doc.id, { clase_documento: clase, ingesta_ia: enAlcance ? ingesta : null })
  if (!enAlcance) return
  const enviabaAntes = vaALaIA(antes) && doc.estado_ingesta !== 'NO_APLICA'
  const enviaAhora = vaALaIA(ingesta)
  const enviar = () => enEspera ? patch(expId, doc.id, { estado_ingesta: 'EN_ESPERA_CAUSA' }) : simularAlta(expId, doc)
  if (enviabaAntes && !enviaAhora) simularBaja(expId, doc.id)
  else if (!enviabaAntes && enviaAhora) enviar()
  else if (enviabaAntes && enviaAhora && antes !== ingesta) {
    simularBaja(expId, doc.id) // INDEXAR ↔ SOLO_LISTAR: baja + nueva alta
    enviar()
  }
}

// ── Registro de adjuntos catalogados (todo adjunto crea un Documento, SPEC-IA-03 §4) ──


/** Contexto de catalogación para una actuación y un punto de carga. */
export function contextoCatalogacion(
  exp: Pick<Expediente, 'tipo' | 'area'> &
    Partial<Pick<Expediente, 'id' | 'numero_causa' | 'antecedente_id' | 'id_juicio_derivado'>>,
  origen: OrigenDocumento,
  clasePrecargada: string | null,
): ContextoCatalogacion {
  const grupo = grupoIA(exp.tipo, exp.area)
  // Regla: una actuación sin causa no envía documentos. Sus documentos se catalogan pero quedan
  // «En espera de causa» hasta que la causa tenga número real.
  // · Antecedente (Lanzamiento, Cobro de canon…): espera a que su derivada tenga número de causa.
  // · Derivada de «Iniciar Juicio» (Lanzamiento Judicializado, Demanda Civil / Laboral parte actora):
  //   espera a tener ella misma número de causa (se carga desde «Editar causa»).
  const antecedente = !grupo && exp.tipo in MAPA_INICIAR_JUICIO
  const derivadaSinCausa = !!grupo && esDerivada(exp) && !tieneCausaReal({
    id: exp.id ?? '', numero_causa: exp.numero_causa ?? null, antecedente_id: exp.antecedente_id,
  })
  const esperaCausa = (antecedente && !derivadaConCausa(exp.id_juicio_derivado)) || derivadaSinCausa
  return { grupo, origen, clasePrecargada, antecedente, esperaCausa }
}

const TIPOS_DERIVADOS = new Set(Object.values(MAPA_INICIAR_JUICIO))

/** Actuación creada con «Iniciar Juicio» (tiene antecedente y su tipo es destino del mapa). */
function esDerivada(e: Pick<Expediente, 'tipo'> & Partial<Pick<Expediente, 'antecedente_id'>>): boolean {
  return !!e.antecedente_id && TIPOS_DERIVADOS.has(e.tipo)
}

/** Causa real: el prototipo usa el id del antecedente como causa provisoria cuando no se cargó número. */
export function tieneCausaReal(e: Pick<Expediente, 'id' | 'numero_causa' | 'antecedente_id'>): boolean {
  const n = e.numero_causa?.trim()
  return !!n && n !== e.id && n !== e.antecedente_id
}

function derivadaConCausa(idDerivada?: string): boolean {
  if (!idDerivada) return false
  const d = useExpedientesStore.getState().expedientes.find(e => e.id === idDerivada)
  return !!d && tieneCausaReal(d)
}

/**
 * Se generó el agrupador causa (la derivada quedó con número de causa real): los documentos
 * del antecedente que esperaban salen hacia el asistente.
 */
export function liberarAntecedente(antecedenteId: string) {
  liberarEnEspera(antecedenteId)
}

/** Envía al asistente los documentos de una actuación que estaban «En espera de causa». */
export function liberarEnEspera(expId: string) {
  const exp = useExpedientesStore.getState().expedientes.find(e => e.id === expId)
  if (!exp) return
  exp.documentos
    .filter(d => d.estado_ingesta === 'EN_ESPERA_CAUSA')
    .forEach(d => simularAlta(expId, d))
}

/**
 * «Editar causa» en una derivada: si quedó con número de causa real se genera el agrupador.
 * Salen sus propios documentos en espera y los del antecedente.
 */
export function liberarPorCausa(expId: string) {
  const exp = useExpedientesStore.getState().expedientes.find(e => e.id === expId)
  if (!exp || !tieneCausaReal(exp)) return
  liberarEnEspera(exp.id)
  if (exp.antecedente_id) liberarEnEspera(exp.antecedente_id)
}

/**
 * Crea un Documento por archivo en `exp.documentos`, arranca la ingesta simulada y
 * devuelve las referencias para guardar en la actividad / tarea / respuesta.
 */
export function registrarAdjuntos(
  expId: string,
  items: ArchivoCatalogado[],
  ctx: ContextoCatalogacion,
  origenId: string | null,
  origenLabel: string,
): AdjuntoRef[] {
  const docs = items.map(it => crearDocumento(it, ctx, origenId, origenLabel))
  useExpedientesStore.getState().registrarDocumentos(expId, docs)
  iniciarIngesta(expId, docs)
  return docs.map(d => ({ nombre: d.nombre, size: d.size, documento_id: d.id }))
}
