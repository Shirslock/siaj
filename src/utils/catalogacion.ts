// Asistente IA SACO — catalogación de archivos al adjuntar (SPEC-IA-03 §3 y §4).
// Lógica pura: estado de cada archivo, validaciones y armado del Documento.

import * as pdfjsLib from 'pdfjs-dist'
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { ClaseDocumento, Documento, GrupoIA, IngestaIA, OrigenDocumento } from '../types'
import { formatearTamano } from './validarAdjuntos'
import { useConfiguracionStore } from '../store/configuracion.store'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl

export const MAX_BYTES_IA = 50 * 1024 * 1024

/** Contexto del punto de carga: define qué se muestra y qué se precarga. */
export interface ContextoCatalogacion {
  grupo: GrupoIA | null            // null = actuación fuera de alcance: no hay opción de IA
  origen: OrigenDocumento
  clasePrecargada: string | null
  /** Tipo que puede quedar como antecedente: sus documentos esperan a que se genere el agrupador causa. */
  antecedente?: boolean
  /** Antecedente cuya derivada todavía no tiene número de causa real: los documentos quedan «En espera de causa». */
  esperaCausa?: boolean
}

export interface ArchivoCatalogado {
  key: string
  file: File
  clase: string | null
  ingesta: IngestaIA | null        // destino que fija la clase (no se elige a mano)
  paginas: number | null
  paginasEstado: 'contando' | 'ok' | 'no_verificable' | 'no_pdf'
}

export function esPdf(f: { name: string; type?: string }): boolean {
  return f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
}

export function vaALaIA(ingesta: IngestaIA | null | undefined): boolean {
  return ingesta === 'INDEXAR' || ingesta === 'SOLO_LISTAR'
}

export function claseDe(clases: ClaseDocumento[], id: string | null | undefined): ClaseDocumento | undefined {
  return id ? clases.find(c => c.id === id) : undefined
}

/** Destino que fija la clase: la ingesta es automática, nadie la elige a mano. Clase sin destino = no se envía. */
export function destinoDeClase(clases: ClaseDocumento[], clase: string | null, ctx: ContextoCatalogacion): IngestaIA | null {
  if ((!ctx.grupo && !ctx.antecedente) || !clase) return null
  return claseDe(clases, clase)?.ingesta_default ?? 'NO_ENVIAR'
}

/** Motivo por el que un archivo no puede viajar al asistente (queda guardado en SIAJ), o null si puede. */
export function motivoNoEnvio(item: ArchivoCatalogado, clases: ClaseDocumento[]): string | null {
  if (!esPdf(item.file)) return 'el asistente solo acepta PDF'
  if (item.file.size > MAX_BYTES_IA) return 'el asistente acepta archivos de hasta 50 MB'
  const clase = claseDe(clases, item.clase)
  if (item.paginasEstado === 'ok' && item.paginas != null && clase?.max_paginas != null && item.paginas > clase.max_paginas) {
    return `tiene ${item.paginas} páginas y el máximo para «${clase.label}» es ${clase.max_paginas}`
  }
  return null
}

/** Destino real: el de la clase, salvo que el archivo no sea apto para el asistente. */
export function destinoEfectivo(item: ArchivoCatalogado, ctx: ContextoCatalogacion, clases: ClaseDocumento[]): IngestaIA | null {
  const base = destinoDeClase(clases, item.clase, ctx)
  return vaALaIA(base) && motivoNoEnvio(item, clases) ? 'NO_ENVIAR' : base
}

export function nuevoArchivoCatalogado(file: File, ctx: ContextoCatalogacion, clases: ClaseDocumento[]): ArchivoCatalogado {
  const clase = ctx.clasePrecargada && claseDe(clases, ctx.clasePrecargada)?.activo !== false ? ctx.clasePrecargada : null
  return {
    key: `${file.name}|${file.size}|${file.lastModified}|${Math.random().toString(36).slice(2, 7)}`,
    file,
    clase,
    ingesta: destinoDeClase(clases, clase, ctx),
    paginas: null,
    paginasEstado: esPdf(file) ? 'contando' : 'no_pdf',
  }
}

/** Cambio de clase: el destino se actualiza solo. */
export function conClase(item: ArchivoCatalogado, clase: string | null, ctx: ContextoCatalogacion, clases: ClaseDocumento[]): ArchivoCatalogado {
  return { ...item, clase, ingesta: destinoDeClase(clases, clase, ctx) }
}

export async function contarPaginas(file: File): Promise<number | null> {
  try {
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
    const n = pdf.numPages
    void pdf.cleanup()
    return n
  } catch {
    return null
  }
}

export interface ErroresArchivo {
  clase?: string
  aviso?: string                   // no bloquea: el archivo queda en SIAJ pero no viaja al asistente
}

/** Validaciones de un archivo. Solo la clase es obligatoria; lo demás avisa y no bloquea. */
export function erroresDe(item: ArchivoCatalogado, ctx: ContextoCatalogacion, clases: ClaseDocumento[]): ErroresArchivo {
  const e: ErroresArchivo = {}
  if (!item.clase) e.clase = 'Elegí la clase de documento.'
  if (!ctx.grupo && !ctx.antecedente) return e
  if (vaALaIA(destinoDeClase(clases, item.clase, ctx))) {
    const motivo = motivoNoEnvio(item, clases)
    if (motivo) e.aviso = `No se envía al asistente: ${motivo}. Queda guardado en SIAJ.`
    else if (item.paginasEstado === 'no_verificable') e.aviso = 'No se pudo verificar la cantidad de páginas.'
  }
  return e
}

/** Primer mensaje que impide confirmar la carga, o null si está todo bien. */
export function validarCatalogacion(items: ArchivoCatalogado[], ctx: ContextoCatalogacion, clases: ClaseDocumento[]): string | null {
  for (const it of items) {
    const msg = erroresDe(it, ctx, clases).clase
    if (msg) return `«${it.file.name}»: ${msg}`
    if (it.paginasEstado === 'contando' && vaALaIA(destinoDeClase(clases, it.clase, ctx))) {
      return `«${it.file.name}»: todavía se están contando las páginas.`
    }
  }
  return null
}

function iconoExt(ext: string): { icon: string; color: string } {
  if (ext === 'PDF') return { icon: 'picture_as_pdf', color: 'text-red-500' }
  if (ext === 'DOCX' || ext === 'DOC') return { icon: 'description', color: 'text-blue-500' }
  if (ext === 'XLSX' || ext === 'XLS') return { icon: 'table_chart', color: 'text-green-600' }
  return { icon: 'attach_file', color: 'text-gray-500' }
}

let secuencia = 0

/** Arma el Documento de la actuación para un archivo catalogado. */
export function crearDocumento(
  item: ArchivoCatalogado,
  ctx: ContextoCatalogacion,
  origenId: string | null,
  origenLabel: string,
): Documento {
  const ext = (item.file.name.split('.').pop() ?? 'FILE').toUpperCase()
  const ingesta = ctx.grupo || ctx.antecedente
    ? destinoEfectivo(item, ctx, useConfiguracionStore.getState().clasesDocumento)
    : null
  return {
    id: `DOC_${Date.now()}_${++secuencia}`,
    nombre: item.file.name,
    tipo: ext,
    fecha: new Date().toISOString().split('T')[0],
    size: formatearTamano(item.file.size),
    ...iconoExt(ext),
    clase_documento: item.clase,
    ingesta_ia: ingesta,
    estado_ingesta: !vaALaIA(ingesta) ? 'NO_APLICA' : ctx.esperaCausa ? 'EN_ESPERA_CAUSA' : 'PENDIENTE',
    ingesta_error: null,
    origen: ctx.origen,
    origen_id: origenId,
    origen_label: origenLabel,
    paginas: item.paginas,
    saco_document_id: null,
  }
}
