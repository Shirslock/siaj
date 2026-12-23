import type { Expediente } from '../types'

// Siglas PJN válidas de 3 letras (subconjunto de src/data/juzgadosPJN.ts que
// realmente son siglas de fuero, no labels descriptivos como 'CIVIL'/'FEDERAL').
const SIGLAS_PJN_VALIDAS = new Set(['CAF', 'CCF', 'CCC', 'CFP', 'FCO', 'FLP', 'FRO', 'FSM'])

// Nombres de campo donde puede venir el fuero explícito cargado, según el
// formulario de gestión (mesa, juzgado, abogado). Se prueban en orden.
const CAMPOS_FUERO = ['mesa_juzgado_fuero', 'juzgado_fuero', 'abg_juzgado_fuero']

const SENTINELAS_SIN_CAUSA = new Set(['SS', 'SS SOFSE'])

// ── Delta 10 — Agrupador de causa del Oficio Penal ──────────────────────
// El Oficio Penal tiene 3 campos independientes (N° de Causa, N° de IPP,
// N° de Sumario). El agrupador (`numero_causa`, con el que se agrupa en la
// Bandeja) sale por prioridad: N° de Causa > N° de IPP > N° de Sumario.
// IPP y Sumario son mutuamente excluyentes, así que nunca compiten entre sí.

/** true si el tipo/área usa la regla de agrupador del Oficio Penal. */
export function usaAgrupadorOficioPenal(exp: Pick<Expediente, 'tipo' | 'area'>): boolean {
  return exp.tipo === 'OFICIO' && exp.area === 'PENAL'
}

export const CAMPOS_AGRUPADOR_OFICIO_PENAL = ['mesa_num_causa', 'mesa_num_ipp', 'mesa_num_sumario'] as const

/** Valor del agrupador según la regla de prioridad, o null si los 3 están vacíos. */
export function calcularAgrupadorOficioPenal(campos: Record<string, unknown>): string | null {
  const v = (k: string) => String(campos[k] ?? '').trim()
  return v('mesa_num_causa') || v('mesa_num_ipp') || v('mesa_num_sumario') || null
}

function siglaFueroExplicito(exp: Expediente): string | null {
  const registros = [exp.campos_mesa, exp.campos_abogado]
  for (const registro of registros) {
    if (!registro) continue
    for (const campo of CAMPOS_FUERO) {
      const valor = registro[campo]
      if (typeof valor === 'string' && SIGLAS_PJN_VALIDAS.has(valor.toUpperCase())) {
        return valor.toUpperCase()
      }
    }
  }
  return null
}

/**
 * Formatea el número de causa para mostrar con la sigla de fuero PJN
 * delante (ej. "CIV 61.204/2026"). No modifica el valor crudo almacenado
 * en `numero_causa`: solo para display.
 */
export function formatNumeroCausaPjn(exp: Expediente): string {
  const numeroCausa = exp.numero_causa
  if (!numeroCausa) return ''

  const numeroUpper = numeroCausa.toUpperCase()
  if (SENTINELAS_SIN_CAUSA.has(numeroUpper)) return numeroCausa

  // Números de Instrucción Penal Preparatoria (IPP), no son causas PJN.
  if (numeroUpper.startsWith('IPP-')) return numeroCausa

  const siglaExplicita = siglaFueroExplicito(exp)
  if (siglaExplicita) return `${siglaExplicita} ${numeroCausa}`

  if (exp.area === 'CIVIL') return `CIV ${numeroCausa}`
  if (exp.area === 'LABORAL') return `CNT ${numeroCausa}`

  // PENAL no mapea 1 a 1 a una sola sigla (CCC/CFP/CPE según juzgado real).
  // Sin fuero explícito cargado, mejor no mostrar sigla que mostrar una incorrecta.
  return numeroCausa
}

// ── Comparación normalizada de N° de causa (EF PJN, secciones 5.5 y 5.7) ──────
// Número / año / sufijo, cada uno como componente propio: se ignoran los ceros a
// la izquierda y los puntos de miles, y "/" y "-" valen lo mismo. El sufijo marca
// un incidente (BLG), así que "1234/2020/1" nunca es la misma causa que "1234/2020".

export interface NumeroCausaPartes {
  fuero: string | null
  numero: number
  anio: number
  sufijo: number | null
}

/** null si el texto no tiene forma de causa judicial (IPP, "SS", vacío). */
export function parseNumeroCausa(valor: string | null | undefined): NumeroCausaPartes | null {
  const m = /^\s*(?:([A-Za-z]{3})\s+)?(\d[\d.]*)\s*[/-]\s*(\d{4})(?:\s*[/-]\s*(\d+))?\s*$/.exec(valor ?? '')
  if (!m) return null
  return {
    fuero: m[1]?.toUpperCase() ?? null,
    numero: Number(m[2].replace(/\./g, '')),
    anio: Number(m[3]),
    sufijo: m[4] ? Number(m[4]) : null,
  }
}

/** La sigla de fuero solo se compara si la traen los dos. */
export function mismaCausa(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = parseNumeroCausa(a)
  const y = parseNumeroCausa(b)
  if (!x || !y) return false
  if (x.fuero && y.fuero && x.fuero !== y.fuero) return false
  return x.numero === y.numero && x.anio === y.anio && x.sufijo === y.sufijo
}

/** N° de la demanda de un BLG: el mismo número sin el sufijo. null si no tiene sufijo. */
export function numeroDemandaDeBlg(valor: string | null | undefined): string | null {
  if (parseNumeroCausa(valor)?.sufijo == null) return null
  return valor!.trim().replace(/\s*[/-]\s*\d+$/, '')
}
