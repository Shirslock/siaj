import type { Actividad, EstadoProcesal } from '../types'

const MOVIMIENTO_ESTADO = /^(?:Cambio|Retroceso) de estado: (.+?) → (.+?)(?: — Causal: .*)?$/

/**
 * Estados por los que pasó la actuación antes del actual, en orden. Son los únicos
 * a los que se puede retroceder: nunca a la rama que no se eligió.
 *
 * Se reconstruye recorriendo los movimientos de cambio de estado: avanzar suma el
 * destino y volver a un estado ya recorrido descarta lo posterior.
 *
 * `ramas` son los estados que se eligen en una bifurcación. Solo se usa para
 * completar lo anterior al primer movimiento registrado (actuaciones de ejemplo sin
 * historial): ahí se toman los estados previos que no dependen de una elección.
 */
export function getEstadosRecorridos(
  estados: EstadoProcesal[],
  timeline: Actividad[],
  estadoActual: string,
  ramas: Set<string>,
): string[] {
  const porLabel = (label: string) => estados.find(e => e.label === label)?.codigo
  const previos = (codigo: string) =>
    estados
      .slice(0, Math.max(estados.findIndex(e => e.codigo === codigo), 0))
      .filter(e => !ramas.has(e.codigo))
      .map(e => e.codigo)

  let camino: string[] = []
  for (const act of timeline) {
    const match = act.tipo === 'MOVIMIENTO' ? act.titulo.match(MOVIMIENTO_ESTADO) : null
    if (!match) continue
    const desde = porLabel(match[1])
    if (camino.length === 0 && desde) camino = [...previos(desde), desde]
    const hacia = estados.find(e => e.codigo === act.estadoExpediente)?.codigo ?? porLabel(match[2])
    if (!hacia) continue
    const i = camino.indexOf(hacia)
    camino = i >= 0 ? camino.slice(0, i + 1) : [...camino, hacia]
  }

  const idx = camino.indexOf(estadoActual)
  return idx >= 0 ? camino.slice(0, idx) : previos(estadoActual)
}
