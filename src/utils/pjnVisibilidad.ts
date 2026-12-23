import type { ActuacionPjnSinCargar, NovedadPJN, Expediente, Usuario } from '../types'

// Novedades del módulo global (EF PJN, sección 3.3): solo las de causas asignadas
// al usuario activo, sea cual sea su rol. ADMINISTRATIVO no gestiona novedades.
// La regla puede volver a cambiar: tocar solo esta función (la usan la bandeja,
// el contador del menú, la campana y el badge de la bandeja de actuaciones).
export function filtrarNovedadesPorRol(
  novedades: NovedadPJN[],
  expedientes: Expediente[],
  usuario: Usuario | null | undefined
): NovedadPJN[] {
  if (!usuario || usuario.rolSistema === 'ADMINISTRATIVO') return []

  const asignadas = new Set(expedientes.filter(e => e.abogado_id === usuario.id).map(e => e.id))
  return novedades.filter(n => asignadas.has(n.expediente_id))
}

// Filtra las alertas de "actuación en PJN sin cargar en SIAJ" visibles para el
// usuario activo.
//
// TODO: confirmar regla de visibilidad — pendiente definición de negocio (reunión
// 2026-09-01). No hay expediente en SIAJ del cual inferir área/letrado dueño, así
// que por ahora la regla es conservadora: REFERENTE y COORDINADOR ven todas (son
// quienes podrían decidir si corresponde dar de alta el expediente), ABOGADO no ve
// nada todavía. Cuando se defina la regla real, tocar solo esta función.
export function filtrarAlertasActuacionesPorRol(
  alertas: ActuacionPjnSinCargar[],
  usuario: Usuario | null | undefined
): ActuacionPjnSinCargar[] {
  if (!usuario) return []

  switch (usuario.rolSistema) {
    case 'REFERENTE':
    case 'COORDINADOR':
      return alertas
    case 'ABOGADO':
    default:
      return []
  }
}
