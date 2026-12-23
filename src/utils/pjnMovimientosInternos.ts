// Movimientos de trámite interno del juzgado, que la bandeja permite ocultar. Es solo un
// filtro: no cambia el texto crudo ni clasifica la novedad. Lo que no figura acá
// (incluidos los tipos desconocidos) se ve siempre, para no esconder algo importante.
const TIPOS_INTERNOS = new Set(['MOVIMIENTO', 'EVENTO', 'PASE', 'RECEPCION PASE'])

export function esMovimientoInterno(tipo: string): boolean {
  return TIPOS_INTERNOS.has(tipo.trim().toUpperCase())
}
