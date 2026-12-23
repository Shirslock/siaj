import type { ActuacionPjnSinCargar, Expediente, NovedadPJN } from '../types'

// Fechas relativas a "hoy" para que el mock no envejezca: la demo siempre debe
// mostrar novedades mayormente vigentes/próximas, con a lo sumo 1-2 vencidas
// (ver `esNovedadVencida` en utils/pjnVencimiento.ts — vence a los 7 días de detectada).
function hace(dias: number): string {
  const d = new Date()
  d.setDate(d.getDate() - dias)
  return d.toISOString().split('T')[0]
}

// Fecha y hora con el formato que traen los textos del PJN (dd/mm/aaaa hh:mm).
function momento(dias: number, hora: string): string {
  const [a, m, d] = hace(dias).split('-')
  return `${d}/${m}/${a} ${hora}`
}

const documento = (n: number, tipoDoc: 'escrito' | 'cedula' | 'despacho') => ({
  tiene_documento: true,
  documento_url: `/scw/viewer.seam?id=EJEMPLO${String(n).padStart(4, '0')}&tipoDoc=${tipoDoc}`,
})

// Movimientos de ejemplo (Nivel 1: crudos, sin clasificar, agrupados por corrida). Todos
// los nombres, números y enlaces son ficticios. Una sola queda vencida (PJN_001).
//
// `origen_organismo` se completa abajo con un `.map()`; `origen_deteccion` es 'Favoritos'
// salvo en el BLG, que el PJN solo expone como vinculado de la demanda.
type NovedadCruda = Omit<NovedadPJN, 'origen_organismo' | 'origen_deteccion' | 'estado'>
  & Partial<Pick<NovedadPJN, 'origen_deteccion' | 'estado'>>

function corrida(
  expediente_id: string,
  corrida_id: string,
  deteccion: number,
  movs: Array<Omit<NovedadCruda, 'expediente_id' | 'corrida_id' | 'fecha_deteccion' | 'fecha_movimiento' | 'row_index'> & { dias: number }>
): NovedadCruda[] {
  return movs.map(({ dias, ...mov }, i) => ({
    ...mov,
    expediente_id,
    corrida_id,
    fecha_deteccion: hace(deteccion),
    fecha_movimiento: hace(dias),
    row_index: i + 1,
  }))
}

const PJN_NOVEDADES_RAW: NovedadCruda[] = [
  // ── Casano (UR_004) — demanda civil C-0100/2026 ──
  // Vencida: detectada hace 9 días y sin resolver.
  ...corrida('C-0100/2026', 'RUN_C0100_A', 9, [
    { id: 'PJN_001', dias: 10, oficina: 'ISJ', tipo: 'CEDULA ELECTRONICA PARTE',
      detalle: `CEDULA N° 99000000000101 - NOTIFICADO EL ${momento(10, '09:58')}`, ...documento(1, 'cedula'),
      // Rol y documento que coinciden con los catálogos: el alta preselecciona ambos.
      intervinientes_pjn: [
        { nombre: 'RODRIGUEZ MARIO OSCAR', rol: 'ACTOR', tipo_documento: 'DNI',
          numero_documento: '11.111.111', domicilio: 'Calle de Ejemplo 100, CABA' },
      ] },
  ]),
  ...corrida('C-0100/2026', 'RUN_C0100_B', 2, [
    { id: 'PJN_002', dias: 3, oficina: 'ISJ', tipo: 'FIRMA DESPACHO', detalle: 'APERTURA A PRUEBA - SE FORMAN CUADERNOS', foja: '214/214', ...documento(2, 'despacho') },
    { id: 'PJN_003', dias: 3, oficina: 'ISJ', tipo: 'ESCRITO AGREGADO', detalle: `OFRECE PRUEBA [Presentado ${momento(4, '12:01')}]`, foja: '210/213', ...documento(3, 'escrito') },
    { id: 'PJN_004', dias: 3, oficina: 'ISJ', tipo: 'MOVIMIENTO', detalle: 'EN DESPACHO' },
    { id: 'PJN_005', dias: 3, oficina: 'ISJ', tipo: 'MOVIMIENTO', detalle: 'EN LETRA' },
    { id: 'PJN_006', dias: 3, oficina: 'ISJ', tipo: 'EVENTO', detalle: 'AGREGAR ETIQUETAS AL EXPEDIENTE' },
    { id: 'PJN_007', dias: 3, oficina: 'ISJ', tipo: 'CAMBIO DE ESTADO DE EXPEDIENTE', detalle: 'PASA DE TRABA DE LITIS A PRUEBA' },
    { id: 'PJN_008', dias: 3, oficina: 'ISJ', tipo: 'DEO', detalle: 'ENVIO DEO A ENTIDAD EXTERNA: 90000001 - OFICIO COMUNICACIÓN - ENTIDAD BANCARIA DE EJEMPLO' },
    { id: 'PJN_009', dias: 3, oficina: 'ISJ', tipo: 'MOVIMIENTO', detalle: 'EN LETRA', estado: 'descartada', aplicada_por: 'UR_004', fecha_aplicacion: hace(1) },
  ]),

  // ── Casano — BLG de la demanda anterior (actuación propia) ──
  ...corrida('C-0601/2026', 'RUN_C0601_A', 2, [
    { id: 'PJN_010', dias: 3, oficina: 'ISJ', tipo: 'FIRMA DESPACHO', detalle: 'PROVEYENDO EL ESCRITO QUE ANTECEDE: CÍTESE A LOS TESTIGOS PROPUESTOS', foja: '31/31', ...documento(4, 'despacho'), origen_deteccion: 'Vinculados (BLG)' },
    { id: 'PJN_011', dias: 4, oficina: 'ISJ', tipo: 'ESCRITO AGREGADO', detalle: `ACOMPAÑA DECLARACIONES TESTIMONIALES [Presentado ${momento(4, '10:20')}]`, foja: '28/30', ...documento(5, 'escrito'), origen_deteccion: 'Vinculados (BLG)' },
    { id: 'PJN_012', dias: 4, oficina: 'ISJ', tipo: 'MOVIMIENTO', detalle: 'EN LETRA', origen_deteccion: 'Vinculados (BLG)' },
  ]),

  // ── Casano — otras dos causas civiles ──
  ...corrida('C-0505/2026', 'RUN_C0505_A', 1, [
    { id: 'PJN_013', dias: 1, oficina: 'JCC', tipo: 'CEDULA ELECTRONICA TRIBUNAL', detalle: `CEDULA N° 99000000000102 - NOTIFICADO EL DIA: ${momento(1, '09:57')}`, ...documento(6, 'cedula'),
      // Rol que no coincide con ningún catálogo: el alta cae al valor por defecto.
      intervinientes_pjn: [
        { nombre: 'PERITO DE EJEMPLO, ANA', rol: 'PERITO CONTADOR', tipo_documento: 'CUIT', numero_documento: '27-00000000-0' },
      ] },
    { id: 'PJN_014', dias: 2, oficina: 'JCC', tipo: 'PASE', detalle: 'PASE A MESA DE ENTRADAS' },
    { id: 'PJN_015', dias: 1, oficina: 'JCC', tipo: 'RECEPCION PASE', detalle: 'MESA DE ENTRADAS' },
    { id: 'PJN_016', dias: 1, oficina: 'JCC', tipo: 'MOVIMIENTO', detalle: 'EN LETRA' },
  ]),
  ...corrida('C-0507/2026', 'RUN_C0507_A', 0, [
    { id: 'PJN_017', dias: 0, oficina: 'ISJ', tipo: 'FIRMA DESPACHO', detalle: 'DEL INFORME PERICIAL, TRASLADO A LAS PARTES POR CINCO DÍAS', foja: '302/302' },
    { id: 'PJN_018', dias: 0, oficina: 'ISJ', tipo: 'ESCRITO INCORPORADO', detalle: `CEDULA DIRIGIDA AL PERITO DIGITALIZADA [Presentado ${momento(1, '11:45')}]`, ...documento(7, 'escrito') },
    { id: 'PJN_019', dias: 0, oficina: 'ISJ', tipo: 'EVENTO', detalle: 'NOTIFICACION' },
  ]),

  // ── Pires (UR_012) — dos causas laborales ──
  ...corrida('L-0100/2026', 'RUN_L0100_A', 1, [
    { id: 'PJN_020', dias: 2, oficina: 'SEC30', tipo: 'FIRMA DESPACHO', detalle: 'SE TIENE POR CONTESTADA LA DEMANDA. TRASLADO DE LA PRUEBA OFRECIDA POR 10 DÍAS', foja: '88/88', ...documento(8, 'despacho') },
    { id: 'PJN_021', dias: 2, oficina: 'SEC30', tipo: 'CEDULA ELECTRONICA PARTE', detalle: `CEDULA N° 99000000000103 - NOTIFICADO EL ${momento(2, '10:15')}`, ...documento(9, 'cedula'),
      intervinientes_pjn: [
        { nombre: 'GOMEZ PABLO ALEJANDRO', rol: 'ACTOR', tipo_documento: 'DNI',
          numero_documento: '22.222.222', domicilio: 'Calle de Ejemplo 200, Morón' },
      ] },
    { id: 'PJN_022', dias: 2, oficina: 'SEC30', tipo: 'MOVIMIENTO', detalle: 'EN DESPACHO' },
    { id: 'PJN_023', dias: 2, oficina: 'SEC30', tipo: 'MOVIMIENTO', detalle: 'EN LETRA', estado: 'aplicada', aplicada_por: 'UR_012', fecha_aplicacion: hace(1) },
  ]),
  ...corrida('L-0601/2026', 'RUN_L0601_A', 3, [
    { id: 'PJN_024', dias: 4, oficina: 'SEC12', tipo: 'ESCRITO AGREGADO', detalle: `PERITO MÉDICO ACEPTA EL CARGO [Presentado ${momento(5, '08:30')}]`, ...documento(10, 'escrito') },
    { id: 'PJN_025', dias: 4, oficina: 'SEC12', tipo: 'EVENTO', detalle: 'AGREGAR ETIQUETAS AL EXPEDIENTE' },
    { id: 'PJN_026', dias: 4, oficina: 'SEC12', tipo: 'MOVIMIENTO', detalle: 'EN DESPACHO' },
    { id: 'PJN_027', dias: 4, oficina: 'SEC12', tipo: 'CAMBIO DE ESTADO DE EXPEDIENTE', detalle: 'PASA A PRUEBA' },
  ]),
]

export const PJN_NOVEDADES_MOCK: NovedadPJN[] = PJN_NOVEDADES_RAW.map(n => ({
  ...n,
  estado: n.estado ?? 'pendiente',
  origen_organismo: 'PJN',
  origen_deteccion: n.origen_deteccion ?? 'Favoritos',
}))

// Respuestas posibles de la consulta manual, con el mismo estilo de textos.
const MOVS_MANUAL_MOCK: Array<Pick<NovedadPJN, 'tipo' | 'detalle' | 'oficina' | 'foja'>> = [
  { tipo: 'ESCRITO AGREGADO', detalle: 'SE PRESENTA Y CONTESTA EL TRASLADO CONFERIDO', oficina: 'ISJ', foja: '312/314' },
  { tipo: 'FIRMA DESPACHO', detalle: 'COMO SE PIDE. NOTIFÍQUESE.', oficina: 'ISJ', foja: '315/315' },
  { tipo: 'CEDULA ELECTRONICA PARTE', detalle: `CEDULA N° 99000000000201 - NOTIFICADO EL ${momento(0, '08:40')}`, oficina: 'ISJ' },
  { tipo: 'MOVIMIENTO', detalle: 'EN LETRA', oficina: 'ISJ' },
]

// Mock de causas que el PJN expone (ej. como favoritas de un letrado) pero que no
// tienen ninguna actuación cargada en SIAJ todavía — "causas fantasma". No matchean
// ningún expediente, por eso son una entidad aparte de NovedadPJN.
export const ACTUACIONES_PJN_SIN_CARGAR_MOCK: ActuacionPjnSinCargar[] = [
  {
    id: 'PJN_SC_001',
    numero_causa: 'CIV 88.317/2026',
    caratula_pjn: 'PEREZ LUCIANA C/ SOFSA SA S/ DAÑOS Y PERJUICIOS',
    fuero: 'CIV',
    juzgado: 'JUZGADO CIVIL 42',
    fecha_deteccion: hace(5),
    favorito_de: 'UR_004',
    estado: 'pendiente',
  },
  {
    id: 'PJN_SC_002',
    numero_causa: 'CNT 15.902/2026',
    caratula_pjn: 'GOMEZ WALTER C/ SOFSE S/ DESPIDO',
    fuero: 'CNT',
    juzgado: 'JUZGADO DEL TRABAJO 9',
    fecha_deteccion: hace(3),
    favorito_de: 'UR_006',
    estado: 'pendiente',
  },
  {
    id: 'PJN_SC_003',
    numero_causa: 'CCC 4.410/2026',
    caratula_pjn: 'N.N. S/ DAÑOS EN VÍA FÉRREA',
    fuero: 'CCC',
    juzgado: 'JUZGADO NAC. CRIM. Y CORR. 18',
    fecha_deteccion: hace(6),
    estado: 'pendiente',
  },
  {
    id: 'PJN_SC_004',
    numero_causa: 'CIV 70.011/2026/1',
    caratula_pjn: 'PEREYRA, LUCAS C/ SOFSA S.A. S/ BENEFICIO DE LITIGAR SIN GASTOS',
    fuero: 'CIV',
    juzgado: 'JUZGADO CIVIL 42',
    fecha_deteccion: hace(2),
    estado: 'pendiente',
    origen_deteccion: 'Vinculados (BLG)',
  },
]

// Simula la consulta on-demand del Portal PJN para una causa puntual, ingresando
// usuario/contraseña propios del letrado. 100% mock en frontend — no hay llamada real
// a ningún servicio externo.
export function simularConsultaManualPjn(
  expediente: Expediente,
  credenciales: { usuario: string; contrasena: string }
): Promise<{ corridaId: string; novedades: NovedadPJN[] }> {
  const corridaId = `RUN_MANUAL_${expediente.id}_${Date.now()}`

  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (credenciales.contrasena.trim().toLowerCase() === 'error') {
        reject(new Error('Credenciales inválidas o error de conexión con el Portal PJN.'))
        return
      }

      // Mayoría de las veces devuelve novedades, para que la demo luzca bien.
      const hayNovedades = Math.random() < 0.8
      if (!hayNovedades) {
        resolve({ corridaId, novedades: [] })
        return
      }

      const cantidad = 1 + Math.floor(Math.random() * 3) // 1-3
      const HOY = new Date().toISOString().split('T')[0]
      const elegidos = [...MOVS_MANUAL_MOCK].sort(() => Math.random() - 0.5).slice(0, cantidad)

      const novedades: NovedadPJN[] = elegidos.map((mov, idx) => ({
        id: `PJN_MANUAL_${expediente.id}_${Date.now()}_${idx}`,
        expediente_id: expediente.id,
        corrida_id: corridaId,
        fecha_deteccion: HOY,
        fecha_movimiento: HOY,
        row_index: idx + 1,
        oficina: mov.oficina,
        tipo: mov.tipo,
        detalle: mov.detalle,
        foja: mov.foja,
        estado: 'pendiente',
        origen: 'manual',
        origen_organismo: 'PJN',
        origen_deteccion: expediente.tipo === 'BENEFICIO_LITIGAR' ? 'Vinculados (BLG)' : 'Favoritos',
      }))

      resolve({ corridaId, novedades })
    }, 1200)
  })
}
