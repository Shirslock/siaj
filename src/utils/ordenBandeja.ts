import type { Expediente } from '../types'

// Delta 37 — la Bandeja se ordena por orden de llegada: causas y actuaciones sin causa van en una
// sola lista, de la fecha de recepción más nueva a la más vieja; empate → N° interno descendente.

export type ItemBandeja =
  | { kind: 'causa'; numeroCausa: string; expedientes: Expediente[] }
  | { kind: 'suelto'; exp: Expediente }

const porLlegada = (a: Expediente, b: Expediente) =>
  b.fecha_recepcion.localeCompare(a.fecha_recepcion) || b.id.localeCompare(a.id, undefined, { numeric: true })

/** Actuación más recientemente recibida: su fecha es la fecha de recepción de la causa. */
export const ultimaRecibida = (exps: Expediente[]): Expediente => [...exps].sort(porLlegada)[0]

const referencia = (item: ItemBandeja) => (item.kind === 'suelto' ? item.exp : ultimaRecibida(item.expedientes))

export function construirItems(exps: Expediente[]): ItemBandeja[] {
  const causaMap: Record<string, Expediente[]> = {}
  const items: ItemBandeja[] = []
  exps.forEach(e => {
    const nc = (e.numero_causa ?? '').trim()
    if (nc && nc.toUpperCase() !== 'SS') {
      if (!causaMap[nc]) causaMap[nc] = []
      causaMap[nc].push(e)
    } else {
      items.push({ kind: 'suelto', exp: e })
    }
  })
  Object.entries(causaMap).forEach(([nc, es]) => {
    // Dentro de la causa el principal va primero; el resto conserva su orden (sort estable).
    const expedientes = [...es].sort((a, b) => Number(!!b.es_principal) - Number(!!a.es_principal))
    items.push({ kind: 'causa', numeroCausa: nc, expedientes })
  })
  return items.sort((a, b) => porLlegada(referencia(a), referencia(b)))
}
