import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom'
import { useExpedientesStore } from '../../store/expedientes.store'
import { useConfiguracionStore } from '../../store/configuracion.store'
import { usePjnStore } from '../../store/pjn.store'
import { useNotificacionesStore } from '../../store/notificaciones.store'
import { ConsultarNovedadPjnModal } from '../../components/pjn/ConsultarNovedadPjnModal'
import type { Expediente, Tarea } from '../../types'
import { useUIStore } from '../../store/ui.store'
import { Modal } from '../../components/ui/Modal'
import { TIPOS_GESTION, JUZGADOS, TRIBUNALES, FISCALIAS, UFIS, COMISARIAS } from '../../data/catalogos'
import { USUARIOS, getNombreCompleto, puedeReasignar } from '../../data/usuarios'
import { ESTADOS_POR_TIPO } from '../../data/expedientes.mock'
import { getEstadoProcesal, getEstadosProcesales, esEstadoArchivado, TIPOS_ANTECEDENTE, TIPOS_CICLO_ACUERDO, TIPOS_CON_RESPUESTA } from '../../data/estadosProcesales'
import { getCausalesPorEstado } from '../../data/causalesFinalizacion'
import { getEstadosRecorridos } from '../../utils/recorridoEstados'
import { MAPA_INICIAR_JUICIO } from '../../utils/iniciarJuicio'
import { liberarAntecedente, liberarPorCausa, tieneCausaReal } from '../../utils/ingestaIA'
import { FUEROS_PENAL, getJuzgadosPorFuero } from '../../data/juzgadosPJN'
import { getEtapasPenales } from '../../data/etapasPenales'
import { DatosTab }          from './tabs/DatosTab'
import { VinculosTab }       from './tabs/VinculosTab'
import { IntervinientesTab } from './tabs/IntervinientesTab'
import { TimelineTab }       from './tabs/TimelineTab'
import { DocumentosTab }     from './tabs/DocumentosTab'
import { ExpedienteDigitalTab } from './tabs/ExpedienteDigitalTab'
import { PrevisionTab }      from './tabs/PrevisionTab'
import { AsistenteTab }      from './tabs/AsistenteTab'
import Icon from '../../components/ui/Icon'
import bogaAvatar from '../../assets/boga-avatar.jpg'
import { toast } from 'react-toastify'
import { puedeMarcarSigej, alternarCargadaSigej } from '../../utils/cargadaSigej'
import { formatFecha, opcionesMonedaDisponibles, proximaMonedaLibre, type Moneda, type ParMoneda } from '../../utils/format'
import { formatNumeroCausaPjn } from '../../utils/numeroCausa'
import { getAlertaExpediente, getAlertaTimer } from '../../utils/alertas'
import { RUTAS } from '../../utils/routing'
import { labelEstado } from '../../utils/estadoLabel'
import { NovedadesPjnTab }  from './tabs/NovedadesPjnTab'

type Tab = 'datos' | 'vinculos' | 'intervinientes' | 'timeline' | 'docs' | 'expediente_digital' | 'prevision' | 'asistente' | 'novedades_pjn'
type AccionMenu = 'estado' | 'causa' | 'desagrupar' | 'reasignar' | 'iniciar_juicio' | 'nueva_querella' | 'consultar_pjn'

const ALL_JUZGADOS = [...JUZGADOS, ...TRIBUNALES, ...FISCALIAS, ...UFIS, ...COMISARIAS]
const HOY = new Date().toISOString().split('T')[0]
const TIPOS_CON_JUICIO = new Set([
  'COBRO_CANON', 'RECLAMO_CONTRAT', 'RECUPERO', 'EJECUCION_GAR',
  'LANZAMIENTO', 'CONSIGNACION', 'DESAFUERO',
])
// Tipos con flujo MATRIZ SACO — "Finalizado" siempre disponible en el select
const TIPOS_FINALIZACION_LIBRE = new Set([
  'DEMANDA_CIVIL', 'DEMANDA_LABORAL', 'DEMANDA_CIVIL_ACTORA', 'DEMANDA_LABORAL_ACTORA',
  'LANZAMIENTO_JUDICIALIZADO',
])

// Código del estado terminal por tipo — la mayoría usa 'FINALIZADO', pero
// LANZAMIENTO_JUDICIALIZADO usa 'TERMINADO' (label igual: "Finalizado").
const CODIGO_FINALIZADO_POR_TIPO: Record<string, string> = {
  DEMANDA_CIVIL: 'FINALIZADO',
  DEMANDA_LABORAL: 'FINALIZADO',
  DEMANDA_CIVIL_ACTORA: 'FINALIZADO',
  DEMANDA_LABORAL_ACTORA: 'FINALIZADO',
  LANZAMIENTO_JUDICIALIZADO: 'TERMINADO',
}
function getCodigoFinalizado(tipo: string): string {
  return CODIGO_FINALIZADO_POR_TIPO[tipo] ?? 'FINALIZADO'
}

// Ramificaciones genéricas por CÓDIGO de estado — válidas para cualquier tipo
// de expediente que llegue a ese código (p.ej. ALEGATO/APELACION son iguales
// en los 4 ciclos de Demanda Civil/Laboral). EN_ANALISIS es la excepción:
// su ramificación depende del tipo ("ciclo A" vs "ciclo B"), se resuelve
// en getRamificaciones() antes de caer acá.
const RAMIFICACIONES_POR_CODIGO: Record<string, string[]> = {
  ALEGATO:    ['SENTENCIA_1_FAV', 'SENTENCIA_1_DESFAV'],
  APELACION:  ['SENTENCIA_2_FAV', 'SENTENCIA_2_DESFAV'],
  // Delta 5C — bifurcación por vulnerabilidad (Lanzamiento Judicializado)
  CONSTATACION_JUDICIAL: ['SENTENCIA_LANZAMIENTO', 'TRABA_LITIS'],
}

// Texto de la opción en el select "Avanzar" cuando la rama necesita explicarse
// (el label del estado solo no dice por qué se elige ese camino).
const LABEL_RAMA: Record<string, Record<string, string>> = {
  CONSTATACION_JUDICIAL: {
    SENTENCIA_LANZAMIENTO: 'Sin personas vulnerables → Sentencia de Lanzamiento',
    TRABA_LITIS:           'Con personas vulnerables → Traba de Litis',
  },
}

// Estados terminales de los tipos sin ciclo propio (fallback ESTADOS_POR_TIPO)
// desde los que se puede desarchivar (Delta 3).
const ESTADOS_TERMINALES_GENERICOS = new Set(['ARCHIVADO', 'ARCHIVADA', 'CERRADO', 'CUMPLIDO', 'COMPLETADA', 'FINALIZADO'])

/** Causales que exigen un texto aclaratorio. */
const CAUSALES_CON_ACLARACION = new Set(['Otra', 'Otro'])

/** Tareas no resueltas (ni cumplidas ni "no procedente") de un estado. */
function tareasSinResolver(tareas: Tarea[]): Tarea[] {
  return tareas.filter(t => t.estado !== 'cumplido' && t.estado !== 'no_procedente')
}

// Split Operativo/Comercial de LANZAMIENTO_JUDICIALIZADO — el circuito
// Comercial salta directo entre estos 4 nodos, ignorando la bifurcación de
// CONSTATACION_JUDICIAL y las instancias recursivas intermedias.
const SALTOS_LANZAMIENTO_COMERCIAL: Record<string, string> = {
  INICIO: 'SENTENCIA_LANZAMIENTO',
  SENTENCIA_LANZAMIENTO: 'MANDAMIENTO_LIBRADO',
  MANDAMIENTO_LIBRADO: 'LANZAMIENTO_EFECTIVIZADO',
  LANZAMIENTO_EFECTIVIZADO: 'TERMINADO',
}
/** Próximo código del circuito Comercial de Lanzamiento, o null si no aplica
 * (tipo distinto de Comercial, o el estado actual no tiene salto definido —
 * en ese caso el modal cae al flujo normal/ramificado). */
function getSiguienteLanzamiento(codigoActual: string, tipoLanzamiento: string): string | null {
  if (tipoLanzamiento !== 'Comercial') return null
  return SALTOS_LANZAMIENTO_COMERCIAL[codigoActual] ?? null
}

const TIPOS_EN_ANALISIS_CICLO_A = new Set([
  'COBRO_CANON', 'RECLAMO_CONTRAT', 'RECUPERO', 'EJECUCION_GAR', 'LANZAMIENTO',
])
const TIPOS_EN_ANALISIS_CICLO_B = new Set(['CONSIGNACION', 'DESAFUERO'])

/** Códigos de estado destino disponibles como ramificación desde `codigoEstado`,
 * dado el `tipoExpediente` (solo relevante para EN_ANALISIS). Vacío si el
 * estado no ramifica (es una transición lineal vía `siguiente`). */
function getRamificaciones(codigoEstado: string, tipoExpediente: string): string[] {
  // Mediaciones / SECLO — el letrado elige el resultado: Cumplido (acuerdo) o
  // Cumplido (no acuerdo). Desde En Análisis también puede pedir información.
  if (TIPOS_CICLO_ACUERDO.has(tipoExpediente)) {
    if (codigoEstado === 'EN_ANALISIS') return ['SOLICITUD_INFORMACION', 'CUMPLIDO_ACUERDO', 'CUMPLIDO_SIN_ACUERDO']
    if (codigoEstado === 'SOLICITUD_INFORMACION') return ['CUMPLIDO_ACUERDO', 'CUMPLIDO_SIN_ACUERDO']
    return []
  }
  // Defensa Civil — asume o no asume la representación.
  if (tipoExpediente === 'DEFENSA_CIVIL') {
    return codigoEstado === 'EN_ANALISIS' ? ['ASUME_REPRESENTACION', 'NO_ASUME_REPRESENTACION'] : []
  }
  if (codigoEstado === 'EN_ANALISIS') {
    if (TIPOS_EN_ANALISIS_CICLO_B.has(tipoExpediente)) {
      return ['JUICIO_INICIADO', 'DEVUELTO_SECTOR_REQUIRENTE']
    }
    if (TIPOS_EN_ANALISIS_CICLO_A.has(tipoExpediente)) {
      return ['ACUERDO_EXTRAJUDICIAL', 'JUICIO_INICIADO', 'DEVUELTO_SECTOR_REQUIRENTE']
    }
    return []
  }
  // Delta 13 — desde JUICIO_INICIADO el antecedente se puede archivar a mano
  // (Devuelto al sector requirente). Su FINALIZADO llega solo en cascada.
  if (codigoEstado === 'JUICIO_INICIADO' && TIPOS_ANTECEDENTE.has(tipoExpediente)) {
    return ['DEVUELTO_SECTOR_REQUIRENTE']
  }
  return RAMIFICACIONES_POR_CODIGO[codigoEstado] ?? []
}

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'datos',          label: 'Datos',           icon: 'info' },
  { key: 'timeline',       label: 'Línea de tiempo', icon: 'timeline' },
  { key: 'intervinientes', label: 'Intervinientes',  icon: 'people' },
  { key: 'docs',           label: 'Documentos',      icon: 'folder' },
  { key: 'expediente_digital', label: 'Expediente digital', icon: 'description' }, // solo Penal
  { key: 'prevision',      label: 'Previsión',       icon: 'trending_up' },
  { key: 'vinculos',       label: 'Vinculados',      icon: 'account_tree' },
  { key: 'novedades_pjn',  label: 'Novedades judiciales',   icon: 'pjn' },
  { key: 'asistente',      label: 'Boga',            icon: 'smart_toy' },
]

export default function DetalleExpedientePage() {
  const navigate = useNavigate()
  const params = useParams()
  const expId = params['*'] ?? ''

  const { expedienteActivo: exp, expedientes, setExpedienteActivo, actualizarEstado, asignarAbogado, actualizarExpediente, agregarActividad, agregarExpediente, vincularExpediente, tareasMap, inicializarTareas } = useExpedientesStore()
  const { monedas } = useConfiguracionStore()
  const { usuarioActivo } = useUIStore()
  const [searchParams] = useSearchParams()
  const { novedades: novedadesPjn } = usePjnStore()

    const tabValida = (v: string | null): v is Tab =>
    v === 'datos' || v === 'vinculos' || v === 'intervinientes' ||
    v === 'timeline' || v === 'docs' || v === 'expediente_digital' || v === 'prevision' ||
    v === 'asistente' || v === 'novedades_pjn'
  const tabInicial: Tab = tabValida(searchParams.get('tab'))
    ? searchParams.get('tab') as Tab
    : 'datos'

  const [tab, setTab] = useState<Tab>(tabInicial)
  const [menuOpen, setMenuOpen] = useState(false)
  const [accion, setAccion] = useState<AccionMenu | null>(null)
  const [nuevoEstado, setNuevoEstado] = useState('')
  const [nuevaCausa, setNuevaCausa] = useState('')
  const [nuevoAbogado, setNuevoAbogado] = useState('')
  const [motivoEstado, setMotivoEstado] = useState('')
  const [modalCausal, setModalCausal] = useState(false)
  const [causalSeleccionada, setCausalSeleccionada] = useState('')
  const [causalLibre, setCausalLibre] = useState('')
  // Delta 13 — advertencia blanda de tareas pendientes (no bloquea).
  //  · 'finalizar_propia': al finalizar, tareas sin resolver de la propia actuación.
  //  · 'finalizar_derivada': al finalizar la derivada, tareas sin resolver del ANTECEDENTE.
  //  · 'archivar_antecedente': al llevar el antecedente a un estado archivado.
  const [pendientes, setPendientes] = useState<{
    contexto: 'finalizar_propia' | 'finalizar_derivada' | 'archivar_antecedente'
    expId: string
    estadoLabel: string
    tareas: Tarea[]
  } | null>(null)
  const [formJuicio, setFormJuicio] = useState({
    oficio_judicial: '',
    tipo_intervencion: 'Actora',
    secretaria: '',
    numero_causa: '',
    juzgado: '',
    caratula: '',
    abogado_contraria: '',
    parte_actora: '',
    parte_demandada: 'SOFSE',
    coactores: '',
    codemandados: '',
    fecha_inicio: HOY,
    tipo_juicio: '',
    montos: [{ moneda: proximaMonedaLibre([], monedas) as Moneda, monto: '' }],
    ubicacion: '',
    linea: '',
    tipo_lanzamiento: '',
  })

  const BLANK_QUERELLA = {
    numero_causa:  '',
    juzgado_fuero: '',
    juzgado:       '',
    fiscalia:      '',
    caratula:      '',
    abogado_id:    exp?.abogado_id ?? '',
    observaciones: '',
  }
  const [formQuerella, setFormQuerella] = useState(BLANK_QUERELLA)

  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (expId) setExpedienteActivo(expId)
  }, [expId, setExpedienteActivo])

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  if (!exp) {
    return (
      <div className="p-6">
        <div className="bg-white rounded-lg shadow-card p-12 text-center">
          <Icon name="search_off" size={48} />
          <p className="mt-4 text-gray-800 font-medium">Actuación no encontrada</p>
          <p className="text-sm text-gray-500 mt-1 font-mono">{expId}</p>
          <Link to="/bandeja/abogado" className="inline-block mt-4 text-sm text-gray-800 hover:underline">
            Volver a la bandeja
          </Link>
        </div>
      </div>
    )
  }

  const novedadesDeEstaActuacion = novedadesPjn.filter(n => n.expediente_id === exp.id && n.estado === 'pendiente')

  const tipoLabel    = TIPOS_GESTION.find(t => t.code === exp.tipo)?.label ?? exp.tipo
  const juzgadoLabel = exp.juzgado ? (ALL_JUZGADOS.find(j => j.id === exp.juzgado)?.label ?? exp.juzgado) : null
  const estadosPosibles = ESTADOS_POR_TIPO[exp.tipo] ?? []
  const abogadosArea = USUARIOS.filter(u => u.areas.includes(exp.area) && u.rolSistema !== 'ADMINISTRATIVO')

  const estadoProcesalActual = getEstadoProcesal(exp.tipo, exp.estadoProcesal ?? exp.estado)
  const siguienteEstadoProcesal = estadoProcesalActual?.siguiente
    ? getEstadoProcesal(exp.tipo, estadoProcesalActual.siguiente)
    : undefined
  const esFlujoProcesal = !!siguienteEstadoProcesal || getRamificaciones(exp.estadoProcesal ?? exp.estado, exp.tipo).length > 0

  // Delta 3 — DESARCHIVADO en Civil/Laboral (Penal tiene su propio manejo).
  const estadoCodActual = exp.estadoProcesal ?? exp.estado
  // Delta 38 — Oficios, Carta Documento y Otras usan su propio ciclo también en Penal.
  const usaEtapasPenales = exp.area === 'PENAL' && !TIPOS_CON_RESPUESTA.has(exp.tipo)
  const enDesarchivadoCL = !usaEtapasPenales && estadoCodActual === 'DESARCHIVADO'
  const esTerminalCL = !usaEtapasPenales && !enDesarchivadoCL && (
    esEstadoArchivado(exp.tipo, estadoCodActual) ||
    (!exp.estadoProcesal && ESTADOS_TERMINALES_GENERICOS.has(exp.estado))
  )
  /** Label legible de un código de estado C/L (con fallback al código crudo). */
  const labelEstadoCL = (codigo: string) => getEstadoProcesal(exp.tipo, codigo)?.label ?? codigo

  // Retroceso: solo a estados por los que pasó la actuación.
  const estadosDelTipo = getEstadosProcesales(exp.tipo)
  const anteriores = getEstadosRecorridos(
    estadosDelTipo,
    exp.timeline,
    estadoCodActual,
  )
    .map(codigo => estadosDelTipo.find(e => e.codigo === codigo)!)
    .filter(e => !e.esArchivado)
  const esDestinoAnterior = (codigo: string) => anteriores.some(e => e.codigo === codigo)

  // Delta 13 — actuaciones relacionadas por "Iniciar Juicio".
  const antecedente = exp.antecedente_id ? expedientes.find(e => e.id === exp.antecedente_id) : undefined
  /** Advertencia blanda al archivar un antecedente (no bloquea por tareas). */
  const esArchivoBlando = (codigoDestino: string) =>
    TIPOS_ANTECEDENTE.has(exp.tipo) && esEstadoArchivado(exp.tipo, codigoDestino)

  // Delta 7 — no se puede iniciar querella sin intervención definida.
  const tipoIntervencion = String(exp.campos_mesa?.['mesa_tipo_intervencion'] ?? '')
  const querellaBloqueada = !tipoIntervencion || tipoIntervencion === 'Sin Intervención'

  function openAccion(a: AccionMenu) {
    setMenuOpen(false)
    if (a === 'estado') {
      if (usaEtapasPenales) {
        setNuevoEstado('')
      } else if (enDesarchivadoCL) {
        setNuevoEstado(exp!.estado_previo_desarchivo ?? '')
      } else if (esTerminalCL) {
        setNuevoEstado('DESARCHIVADO')
      } else if (esFlujoProcesal) {
        const todosEstados = getEstadosProcesales(exp!.tipo)
        const estadoCod = exp!.estadoProcesal ?? exp!.estado
        const tipoLanz = String(exp!.campos_mesa?.['mesa_tipo_lanzamiento'] ?? '')
        const saltoComercial = exp!.tipo === 'LANZAMIENTO_JUDICIALIZADO' && tipoLanz === 'Comercial'
          ? getSiguienteLanzamiento(estadoCod, tipoLanz)
          : null
        const ramificados = saltoComercial ? [] : getRamificaciones(estadoCod, exp!.tipo)
        if (saltoComercial) {
          setNuevoEstado(saltoComercial)
        } else if (ramificados.length > 0) {
          setNuevoEstado(ramificados[0])
        } else {
          // Usar el campo explícito .siguiente, no el vecino posicional en el
          // array: códigos que son destino de una bifurcación previa (p.ej.
          // SENTENCIA_1_FAV/SENTENCIA_2_FAV) tienen como vecino físico a su
          // hermano DESFAV, no a su verdadero siguiente estado.
          const estadoActualObj = todosEstados.find(e => e.codigo === estadoCod)
          setNuevoEstado(estadoActualObj?.siguiente ?? '')
        }
      } else {
        setNuevoEstado(exp!.estado)
      }
      setMotivoEstado('')
    }
    if (a === 'causa')  setNuevaCausa(tieneCausaReal(exp!) ? exp!.numero_causa ?? '' : '')
    if (a === 'reasignar') setNuevoAbogado(exp!.abogado_id ?? '')
    if (a === 'iniciar_juicio') {
      setFormJuicio(p => ({ ...p, caratula: exp!.caratula, numero_causa: exp!.numero_causa ?? '' }))
    }
    if (a === 'nueva_querella') {
      setFormQuerella({
        ...BLANK_QUERELLA,
        caratula:     exp!.caratula,
        numero_causa: exp!.numero_causa ?? '',
        abogado_id:   exp!.abogado_id ?? '',
      })
    }
    setAccion(a)
  }

  /** Registra un movimiento de sistema de cambio de estado C/L con el formato
   * que el feed de TimelineTab reconoce ("Cambio de estado: A → B"). */
  function registrarCambioEstadoCL(expId: string, desde: string, hacia: string, descripcion: string, extra: Partial<Expediente> = {}) {
    agregarActividad(expId, {
      id: `ACT_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      expediente_id: expId,
      tipo: 'MOVIMIENTO',
      titulo: `Cambio de estado: ${desde} → ${hacia}`,
      descripcion,
      fecha: HOY,
      activo: true,
      subitems: [],
      estadoExpediente: extra.estadoProcesal ?? extra.estado ?? hacia,
      doc_gde: null,
      creado_por: usuarioActivo?.id,
    })
  }

  // Delta 27 — marca "Cargada en SIGEJ". La tilda/destilda Mesa SACO (el resto de los roles solo la ve) y
  // cada cambio queda como movimiento de sistema en la línea de tiempo.
  const puedeSigej = puedeMarcarSigej(usuarioActivo)

  function alternarSigej() {
    if (!exp) return
    alternarCargadaSigej(exp, usuarioActivo, { actualizarExpediente, agregarActividad })
  }

  function confirmarEstado(omitirAvisoPendientes = false) {
    // ── Delta 3 — Desarchivar / Volver a archivo (Civil/Laboral) ──
    if (enDesarchivadoCL || (esTerminalCL && nuevoEstado === 'DESARCHIVADO')) {
      const nombre = usuarioActivo ? getNombreCompleto(usuarioActivo) : 'Usuario'
      const conCiclo = !!exp!.estadoProcesal
      if (enDesarchivadoCL) {
        const destino = exp!.estado_previo_desarchivo
        if (!destino) { setAccion(null); return }
        registrarCambioEstadoCL(exp!.id, 'Desarchivado', labelEstadoCL(destino),
          motivoEstado.trim() || `Actuación devuelta a archivo por ${nombre}.`, { estado: destino })
        actualizarEstado(exp!.id, destino)
        actualizarExpediente(exp!.id, {
          estadoProcesal: conCiclo ? destino : undefined,
          estado_previo_desarchivo: undefined,
        })
        toast.success(`Actuación devuelta a ${labelEstadoCL(destino)}.`)
      } else {
        registrarCambioEstadoCL(exp!.id, labelEstadoCL(estadoCodActual), 'Desarchivado',
          motivoEstado.trim() || `Actuación desarchivada por ${nombre}.`, { estado: 'DESARCHIVADO' })
        actualizarEstado(exp!.id, 'DESARCHIVADO')
        actualizarExpediente(exp!.id, {
          estadoProcesal: conCiclo ? 'DESARCHIVADO' : undefined,
          estado_previo_desarchivo: estadoCodActual,
        })
        toast.info('Actuación desarchivada. Cargá la actividad y luego volvé a archivo desde Cambiar estado.', { autoClose: 6000 })
      }
      setMotivoEstado('')
      setAccion(null)
      return
    }
    if (usaEtapasPenales) {
      if (!nuevoEstado || nuevoEstado === exp!.estadoProcesal) { setAccion(null); return }
      const etapas = getEtapasPenales(exp!.tipo)
      const etapaActual = etapas.find(e => e.codigo === (exp!.estadoProcesal ?? exp!.estado))
      const etapaDestino = etapas.find(e => e.codigo === nuevoEstado)
      const nombre = usuarioActivo ? getNombreCompleto(usuarioActivo) : 'Usuario'
      agregarActividad(exp!.id, {
        id: `ACT_${Date.now()}`,
        expediente_id: exp!.id,
        tipo: 'MOVIMIENTO',
        titulo: `Cambio de estado: ${etapaActual?.label ?? exp!.estadoProcesal} → ${etapaDestino?.label ?? nuevoEstado}`,
        descripcion: motivoEstado.trim() || `Estado avanzado por ${nombre}.`,
        fecha: HOY,
        activo: true,
        subitems: [],
        estadoExpediente: nuevoEstado,
        doc_gde: null,
        creado_por: usuarioActivo?.id,
      })
      actualizarEstado(exp!.id, nuevoEstado)
      actualizarExpediente(exp!.id, { estadoProcesal: nuevoEstado })
      toast.success(`Estado actualizado a ${etapaDestino?.label ?? nuevoEstado}`)
      setMotivoEstado('')
      setAccion(null)
      return
    }
    if (esFlujoProcesal) {
      if (!nuevoEstado) { setAccion(null); return }
      if (TIPOS_FINALIZACION_LIBRE.has(exp!.tipo) && nuevoEstado === getCodigoFinalizado(exp!.tipo)) {
        setAccion(null)
        setModalCausal(true)
        return
      }
      // Delta 13 (5.3) — archivar un antecedente con tareas sin resolver:
      // advertencia blanda (Volver / Continuar igual), nunca bloqueo.
      if (!omitirAvisoPendientes && esArchivoBlando(nuevoEstado)) {
        const sinResolver = tareasSinResolver(
          tareasMap[`${exp!.id}__${estadoCodActual}`] ?? estadoProcesalActual?.tareas ?? []
        )
        if (sinResolver.length > 0) {
          setAccion(null)
          setPendientes({
            contexto: 'archivar_antecedente',
            expId: exp!.id,
            estadoLabel: estadoProcesalActual?.label ?? estadoCodActual,
            tareas: sinResolver,
          })
          return
        }
      }
      const todosEstados = getEstadosProcesales(exp!.tipo)
      const destCodigo = nuevoEstado
      const destEstado = todosEstados.find(e => e.codigo === destCodigo) ?? siguienteEstadoProcesal!
      const esRetroceso = esDestinoAnterior(destCodigo)
      const nombre = usuarioActivo ? getNombreCompleto(usuarioActivo) : 'Usuario'
      const tareas = tareasMap[`${exp!.id}__${exp!.estadoProcesal ?? exp!.estado}`] ?? estadoProcesalActual?.tareas ?? []
      agregarActividad(exp!.id, {
        id: `ACT_${Date.now()}`,
        expediente_id: exp!.id,
        tipo: 'MOVIMIENTO',
        titulo: `${esRetroceso ? 'Retroceso' : 'Cambio'} de estado: ${estadoProcesalActual!.label} → ${destEstado.label}`,
        descripcion: motivoEstado.trim() || `Estado ${esRetroceso ? 'retrocedido' : 'avanzado'} por ${nombre}.`,
        fecha: HOY,
        activo: true,
        subitems: [],
        estadoExpediente: destCodigo,
        tareasSnapshot: tareas,
        doc_gde: null,
        creado_por: usuarioActivo?.id,
      })
      // Inicializar tareas del destino si no existen aún
      const keyDest = `${exp!.id}__${destCodigo}`
      if (!tareasMap[keyDest] && destEstado.tareas?.length) {
        inicializarTareas(exp!.id, destCodigo, destEstado.tareas)
      }
      actualizarEstado(exp!.id, destCodigo)
      actualizarExpediente(exp!.id, { estadoProcesal: destCodigo })
      toast.success(`Estado actualizado a ${destEstado.label}`)
      if (destCodigo === 'JUICIO_INICIADO' && MAPA_INICIAR_JUICIO[exp!.tipo]) {
        toast.info(
          "La actuación pasó a Juicio iniciado. Podés ejecutar 'Iniciar Juicio' desde el botón + del encabezado.",
          { autoClose: 6000 }
        )
      }
      setNuevoEstado('')
      setMotivoEstado('')
      setAccion(null)
      setPendientes(null)
      return
    }
    if (!nuevoEstado || nuevoEstado === exp!.estado) { setAccion(null); return }
    actualizarEstado(exp!.id, nuevoEstado)
    toast.success(`Estado actualizado a "${nuevoEstado}".`)
    setAccion(null)
  }

  /** Causal a guardar, o '' si falta elegirla o aclararla. */
  function getCausalFinal(): string {
    // Sin saltos de línea ni "→": la causal va en el título del movimiento.
    const texto = causalLibre.trim().replace(/\s+/g, ' ').replace(/→/g, '->')
    if (!causalSeleccionada) return texto
    if (!CAUSALES_CON_ACLARACION.has(causalSeleccionada)) return causalSeleccionada
    return texto ? `${causalSeleccionada} (${texto})` : ''
  }

  function cerrarModalCausal() {
    setModalCausal(false)
    setCausalSeleccionada('')
    setCausalLibre('')
  }

  function confirmarCausal(omitir: { propias?: boolean; antecedente?: boolean } = {}) {
    const causal = getCausalFinal()
    if (!causal) return

    // Tareas sin resolver de la propia actuación: se avisa (sin bloquear).
    if (!omitir.propias) {
      const sinResolver = tareasSinResolver(
        tareasMap[`${exp!.id}__${estadoCodActual}`] ?? estadoProcesalActual?.tareas ?? []
      )
      if (sinResolver.length > 0) {
        setModalCausal(false)
        setPendientes({
          contexto: 'finalizar_propia',
          expId: exp!.id,
          estadoLabel: estadoProcesalActual?.label ?? estadoCodActual,
          tareas: sinResolver,
        })
        return
      }
    }

    // Delta 13 (5.2) — si la actuación deriva de un antecedente que todavía tiene
    // tareas sin resolver en su estado actual, se avisa (sin bloquear).
    if (!omitir.antecedente && antecedente && !esEstadoArchivado(antecedente.tipo, antecedente.estadoProcesal ?? antecedente.estado)) {
      const codAnt = antecedente.estadoProcesal ?? antecedente.estado
      const defAnt = getEstadoProcesal(antecedente.tipo, codAnt)
      const sinResolver = tareasSinResolver(tareasMap[`${antecedente.id}__${codAnt}`] ?? defAnt?.tareas ?? [])
      if (sinResolver.length > 0) {
        setModalCausal(false)
        setPendientes({
          contexto: 'finalizar_derivada',
          expId: antecedente.id,
          estadoLabel: defAnt?.label ?? codAnt,
          tareas: sinResolver,
        })
        return
      }
    }

    const estadoCodigo = exp!.estadoProcesal ?? exp!.estado
    const estadoActual = getEstadoProcesal(exp!.tipo, estadoCodigo)
    const nombre = usuarioActivo ? getNombreCompleto(usuarioActivo) : 'Usuario'
    const tareas = tareasMap[`${exp!.id}__${estadoCodigo}`] ?? estadoActual?.tareas ?? []
    const codigoFinalizado = getCodigoFinalizado(exp!.tipo)
    agregarActividad(exp!.id, {
      id: `ACT_${Date.now()}`,
      expediente_id: exp!.id,
      tipo: 'MOVIMIENTO',
      titulo: `Cambio de estado: ${estadoActual?.label ?? estadoCodigo} → Finalizado — Causal: ${causal}`,
      descripcion: `Actuación finalizada por ${nombre}. Causal: ${causal}`,
      fecha: HOY,
      activo: true,
      subitems: [],
      estadoExpediente: codigoFinalizado,
      tareasSnapshot: tareas,
      doc_gde: null,
      creado_por: usuarioActivo?.id,
    })
    actualizarEstado(exp!.id, codigoFinalizado)
    actualizarExpediente(exp!.id, { estadoProcesal: codigoFinalizado, causal_finalizacion: causal })

    // Delta 13 — cascada: el antecedente pasa a FINALIZADO (archivado), salvo que
    // ya estuviera archivado (Devuelto al sector / Finalizado): no se lo pisa.
    if (antecedente) {
      const codAnt = antecedente.estadoProcesal ?? antecedente.estado
      if (!esEstadoArchivado(antecedente.tipo, codAnt)) {
        const defAnt = getEstadoProcesal(antecedente.tipo, codAnt)
        agregarActividad(antecedente.id, {
          id: `ACT_${Date.now()}_CASC`,
          expediente_id: antecedente.id,
          tipo: 'MOVIMIENTO',
          titulo: `Cambio de estado: ${defAnt?.label ?? codAnt} → Finalizado — Causal: ${causal}`,
          descripcion: `Finalizado en cascada al finalizar la actuación derivada ${exp!.id}. Causal: ${causal}`,
          fecha: HOY,
          activo: true,
          subitems: [],
          estadoExpediente: 'FINALIZADO',
          tareasSnapshot: tareasMap[`${antecedente.id}__${codAnt}`] ?? defAnt?.tareas ?? [],
          doc_gde: null,
          creado_por: usuarioActivo?.id,
        })
        actualizarEstado(antecedente.id, 'FINALIZADO')
        actualizarExpediente(antecedente.id, { estadoProcesal: 'FINALIZADO', causal_finalizacion: causal })
        toast.info(`El antecedente ${antecedente.id} pasó a Finalizado.`, { autoClose: 6000 })
      }
    }

    toast.success('Actuación finalizada.')
    setPendientes(null)
    cerrarModalCausal()
    setNuevoEstado('')
    setMotivoEstado('')
  }

  function confirmarCausa() {
    const provisoria = exp!.numero_causa && !tieneCausaReal(exp!) ? exp!.numero_causa : null
    if (provisoria && nuevaCausa.trim()) {
      // Derivada de «Iniciar Juicio» sin número: la causa provisoria (id del antecedente) se reemplaza
      // por el número real en todas las actuaciones agrupadas (antecedente + derivada).
      useExpedientesStore.getState().renombrarAgrupador(provisoria, nuevaCausa.trim())
      actualizarExpediente(exp!.id, {
        es_principal: true,
        campos_mesa: { ...exp!.campos_mesa, mesa_num_causa: nuevaCausa.trim() },
      })
    } else {
      actualizarExpediente(exp!.id, { numero_causa: nuevaCausa.trim() || null })
    }
    // Una derivada que recibe su número de causa real genera el agrupador: se liberan sus documentos
    // en espera y los del antecedente (regla «una actuación sin causa no envía documentos»).
    liberarPorCausa(exp!.id)
    toast.success('N° Causa actualizado.')
    setAccion(null)
  }

  function confirmarDesagrupar() {
    actualizarExpediente(exp!.id, { numero_causa: null })
    toast.success('Actuación desagrupada de la causa.')
    setAccion(null)
  }

  function confirmarReasignar() {
    if (!nuevoAbogado) { setAccion(null); return }
    asignarAbogado(exp!.id, nuevoAbogado)
    toast.success('Actuación reasignada.')
    setAccion(null)
  }

  // Delta 13 — "Iniciar Juicio" SIEMPRE crea una actuación nueva (derivada), para
  // los 7 tipos de MAPA_INICIAR_JUICIO. El antecedente queda como actuación
  // separada, vinculada por causa común y por antecedente_id / id_juicio_derivado.
  function confirmarIniciarJuicio() {
    const tipoDestino = MAPA_INICIAR_JUICIO[exp!.tipo]
    if (!tipoDestino) { setAccion(null); return }
    const esLanzamiento = tipoDestino === 'LANZAMIENTO_JUDICIALIZADO'
    const labelDestino = TIPOS_GESTION.find(t => t.code === tipoDestino)?.label ?? tipoDestino

    const idNuevo = `${exp!.area === 'LABORAL' ? 'L' : 'C'}-${esLanzamiento ? 'LJ' : 'DA'}${Date.now().toString().slice(-6)}`
    // "Principal · PJN" solo si hay número de causa REAL — el id del
    // expediente origen es un sentinela de agrupación, no una causa.
    const tieneCausaReal = !!(formJuicio.numero_causa.trim() || exp!.numero_causa)
    const causaComun = formJuicio.numero_causa.trim() || exp!.numero_causa || exp!.id

    // Set completo de campos_mesa del formulario (las filas de monto vacías se descartan).
    const camposMesaNuevos: Record<string, unknown> = {
      mesa_num_causa:     formJuicio.numero_causa,
      mesa_juzgado:       formJuicio.juzgado,
      mesa_secretaria:    formJuicio.secretaria,
      mesa_caratula:      formJuicio.caratula,
      mesa_abogado_contr: formJuicio.abogado_contraria,
      mesa_parte_actora:  formJuicio.parte_actora,
      mesa_parte_dem:     formJuicio.parte_demandada,
      mesa_codemandados:  formJuicio.codemandados,
      mesa_fecha_inicio:  formJuicio.fecha_inicio,
      mesa_juicio:        formJuicio.tipo_juicio,
      mesa_ubicacion:     formJuicio.ubicacion,
      mesa_linea:         formJuicio.linea,
      ...(esLanzamiento
        ? { mesa_tipo_lanzamiento: formJuicio.tipo_lanzamiento }
        : {
            mesa_coactores:         formJuicio.coactores,
            mesa_oficio_judicial:   formJuicio.oficio_judicial,
            mesa_tipo_intervencion: formJuicio.tipo_intervencion,
            mesa_monto: formJuicio.montos
              .filter(m => m.monto.trim() !== '')
              .map((m): ParMoneda => ({ moneda: m.moneda, monto: Number(m.monto) || 0 })),
          }),
    }

    const nuevaActuacion: Expediente = {
      id:              idNuevo,
      area:            exp!.area,
      tipo:            tipoDestino as Expediente['tipo'],
      estado:          'ASIGNADO',
      estadoProcesal:  'ASIGNADO',
      caratula:        formJuicio.caratula || exp!.caratula,
      numero_ee_gde:   exp!.numero_ee_gde,
      abogado_id:      exp!.abogado_id,
      fecha_recepcion: HOY,
      numero_causa:    causaComun,
      es_principal:    tieneCausaReal,
      es_urgente:      exp!.es_urgente,
      antecedente_id:  exp!.id,
      // Timer de impulsorio: arranca el día en que se inicia el juicio.
      es_juicio_iniciado:  true,
      fecha_inicio_juicio: HOY,
      campos_mesa:     camposMesaNuevos,
      campos_abogado:  {},
      timeline: [
        {
          id:               `${idNuevo}_REC_01`,
          expediente_id:    idNuevo,
          tipo:             'RECEPCION',
          titulo:           `${labelDestino} iniciada desde antecedente`,
          descripcion:      `Iniciada con "Iniciar Juicio" desde ${exp!.id} (${tipoLabel}).${esLanzamiento ? ` Tipo de lanzamiento: ${formJuicio.tipo_lanzamiento}.` : ''}`,
          fecha:            HOY,
          activo:           true,
          subitems:         [],
          estadoExpediente: 'ASIGNADO',
          creado_por:       usuarioActivo?.id,
        },
      ],
      intervinientes: [],
      documentos:     [],
      vinculos: [{
        id:            exp!.id,
        area:          exp!.area,
        tipo:          exp!.tipo,
        caratula:      exp!.caratula,
        estado:        exp!.estado,
        estadoLabel:   estadoProcesalActual?.label ?? exp!.estado,
        tipo_relacion: 'ANTECEDENTE',
        numero_causa:  causaComun,
        abogado_id:    exp!.abogado_id,
      }],
    }

    agregarExpediente(nuevaActuacion)

    actualizarExpediente(exp!.id, {
      es_juicio_iniciado:  true,
      fecha_inicio_juicio: HOY,
      numero_causa:        causaComun,
      es_principal:        false,
      id_juicio_derivado:  idNuevo,
    })
    vincularExpediente(exp!.id, {
      id:            idNuevo,
      area:          exp!.area,
      tipo:          nuevaActuacion.tipo,
      caratula:      nuevaActuacion.caratula,
      estado:        'ASIGNADO',
      estadoLabel:   'Asignado',
      tipo_relacion: 'JUDICIALIZADO',
      numero_causa:  causaComun,
      abogado_id:    exp!.abogado_id,
    })

    agregarActividad(exp!.id, {
      id:               `${exp!.id}_JUI_${Date.now()}`,
      expediente_id:    exp!.id,
      tipo:             'MOVIMIENTO',
      titulo:           `Juicio iniciado — ${labelDestino}`,
      descripcion:      `Se creó la actuación ${idNuevo} (${labelDestino}${esLanzamiento ? ` · ${formJuicio.tipo_lanzamiento}` : ''}). Este antecedente pasa a Finalizado cuando se finalice la actuación derivada.`,
      fecha:            HOY,
      activo:           true,
      subitems:         [],
      estadoExpediente: exp!.estado,
      creado_por:       usuarioActivo?.id,
    })

    // Notificación por campana a Mesa SACO (todos los usuarios con rol adm_mesa).
    const quien = usuarioActivo ? getNombreCompleto(usuarioActivo) : 'Un letrado'
    USUARIOS.filter(u => u.rolBD === 'adm_mesa').forEach(u => {
      useNotificacionesStore.getState().agregarNotificacion({
        tipo:           'INICIO_JUICIO',
        titulo:         `Juicio iniciado — ${labelDestino}`,
        descripcion:    `${quien} inició juicio desde ${exp!.id}. Se creó la actuación ${idNuevo} (${labelDestino}).`,
        expedienteId:   idNuevo,
        tipoGestion:    labelDestino,
        caratula:       nuevaActuacion.caratula,
        numeroCausa:    tieneCausaReal ? causaComun : null,
        leida:          false,
        fecha:          new Date().toISOString(),
        destinatarioId: u.id,
      })
    })

    // Se generó el agrupador causa: los documentos del antecedente que esperaban salen al asistente.
    if (tieneCausaReal) liberarAntecedente(exp!.id)

    toast.success(`Actuación ${idNuevo} creada (${labelDestino}).`, { autoClose: 6000 })
    setAccion(null)
    setTimeout(() => navigate(RUTAS.EXPEDIENTE(idNuevo)), 800)
  }

  function confirmarNuevaQuerella() {
    if (querellaBloqueada) {
      toast.error('No se puede iniciar una querella sin Tipo de Intervención definido.')
      return
    }
    if (!formQuerella.caratula.trim()) {
      toast.error('La carátula es obligatoria.')
      return
    }

    const idQuerella = `P-Q${Date.now().toString().slice(-6)}`

    // Causa común para agrupar ambas actuaciones.
    // Prioridad: lo que ingresó el letrado en el modal → número de
    // causa del expediente origen → id del expediente origen como
    // último recurso.
    const causaComun = (
      formQuerella.numero_causa.trim() ||
      exp!.numero_causa?.trim() ||
      exp!.id
    )
    // "Principal · PJN" solo si hay número de causa REAL — el id del
    // expediente origen es un sentinela de agrupación, no una causa.
    const tieneCausaReal = !!(formQuerella.numero_causa.trim() || exp!.numero_causa?.trim())

    const nuevaQuerella: Expediente = {
      id:              idQuerella,
      area:            'PENAL',
      tipo:            'QUERELLA',
      estado:          'INSTRUCCION',
      estadoProcesal:  'INSTRUCCION',
      caratula:        formQuerella.caratula.trim(),
      numero_ee_gde:   exp!.numero_ee_gde,
      numero_causa:    causaComun,
      es_principal:    tieneCausaReal,
      abogado_id:      formQuerella.abogado_id || exp!.abogado_id || undefined,
      fecha_recepcion: HOY,
      es_urgente:      exp!.es_urgente,
      campos_mesa: {
        area_requirente: exp!.campos_mesa?.area_requirente ?? '',
        linea:           exp!.linea ?? exp!.campos_mesa?.linea ?? '',
        numero_causa:    causaComun,
        juzgado_fuero:   formQuerella.juzgado_fuero,
        juzgado:         formQuerella.juzgado,
        fiscalia:        formQuerella.fiscalia,
      },
      campos_abogado: {
        abg_caratula:    formQuerella.caratula.trim(),
        abg_tipo_hecho:  exp!.campos_abogado?.abg_tipo_hecho ?? '',
        abg_fecha_hecho: exp!.campos_abogado?.abg_fecha_hecho ?? '',
        abg_lugar_hecho: exp!.campos_abogado?.abg_lugar_hecho ?? '',
        observaciones:   formQuerella.observaciones,
      },
      timeline: [
        {
          id:               `${idQuerella}_REC_01`,
          expediente_id:    idQuerella,
          tipo:             'RECEPCION',
          titulo:           'Querella iniciada desde Carta SAE',
          descripcion:      `Querella derivada de la Carta SAE ${exp!.id}.${formQuerella.observaciones ? ' ' + formQuerella.observaciones : ''}`,
          fecha:            HOY,
          activo:           true,
          subitems:         [],
          estadoExpediente: 'INSTRUCCION',
          creado_por:       usuarioActivo?.id,
        },
      ],
      vinculos: [],
      intervinientes: [],
      documentos:     [],
    }

    agregarExpediente(nuevaQuerella)

    actualizarExpediente(exp!.id, {
      es_querella_iniciada: true,
      id_querella_derivada: idQuerella,
      numero_causa:         causaComun,
      es_principal:         false,
    })

    agregarActividad(exp!.id, {
      id:               `${exp!.id}_QRL_${Date.now()}`,
      expediente_id:    exp!.id,
      tipo:             'MOVIMIENTO',
      titulo:           'Querella iniciada',
      descripcion:      `Se inició la Querella ${idQuerella} — ${formQuerella.caratula.trim()}. La causa penal pasa a tramitarse como Querella.`,
      fecha:            HOY,
      activo:           true,
      subitems:         [],
      estadoExpediente: exp!.estado,
      es_movimiento_impulsorio: true,
      creado_por:       usuarioActivo?.id,
    })

    toast.success(`Querella ${idQuerella} creada correctamente.`, { autoClose: 6000 })
    setAccion(null)
    setFormQuerella(BLANK_QUERELLA)
    setTimeout(() => navigate(RUTAS.EXPEDIENTE(idQuerella)), 800)
  }

  const alerta      = getAlertaExpediente(exp.id, tareasMap, exp.timeline)
  const alertaTimer = getAlertaTimer(exp)

  const tareasEstadoActual = tareasMap[`${exp.id}__${exp.estadoProcesal ?? exp.estado}`] ?? []
  const tieneTareasPendientes = tareasEstadoActual.length > 0 && tareasEstadoActual.some(t => t.estado === 'en_curso')

  const tabCounters: Partial<Record<Tab, number>> = {
    vinculos:       exp.vinculos.length,
    intervinientes: exp.intervinientes.length,
    timeline:       exp.timeline.length,
    docs:           exp.documentos.length,
    novedades_pjn: novedadesDeEstaActuacion.length,
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-5">

      {/* Header sticky (PRD §8.1) */}
      <div className="sticky top-0 z-10 bg-gray-50/95 backdrop-blur -mx-6 px-6 pt-2 pb-3 border-b border-gray-200">
        <nav className="flex items-center gap-1 text-xs text-gray-500 mb-2">
          <Link to="/actuaciones" className="hover:text-gray-700">Actuaciones</Link>
          <Icon name="chevron_right" size={12} />
          <span className="text-gray-700 font-medium">Actuación</span>
        </nav>

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-semibold text-gray-800">{exp.id}</h1>
              <span
                className="px-2.5 py-0.5 rounded text-xs font-medium text-white"
                style={{ backgroundColor: `var(--color-area-${exp.area.toLowerCase()})` }}
              >
                {exp.area}
              </span>
              <span className="px-2.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">{labelEstado(exp)}</span>
              {exp.numero_causa && (
                <span className="px-2.5 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                  Causa {formatNumeroCausaPjn(exp)}
                </span>
              )}
              {exp.es_urgente && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-700">
                  <Icon name="fire" size={12} />
                  Urgente
                </span>
              )}
              {exp.cargada_sigej && (
                <span
                  title={`Cargada en SIGEJ${exp.cargada_sigej_por ? ` por ${(() => { const u = USUARIOS.find(x => x.id === exp.cargada_sigej_por); return u ? getNombreCompleto(u) : exp.cargada_sigej_por })()}` : ''}${exp.cargada_sigej_fecha ? ` el ${formatFecha(exp.cargada_sigej_fecha)}` : ''}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-green-100 text-green-700"
                >
                  <Icon name="check_circle" size={12} />
                  SIGEJ
                </span>
              )}
              {(alerta.activa || alertaTimer.activa) && (() => {
                const timerVencido = alertaTimer.activa && alertaTimer.diasRestantes !== undefined && alertaTimer.diasRestantes <= 0
                const esVencido = alerta.estado === 'vencido' || timerVencido
                if (esVencido) {
                  return (
                    <span
                      title={alerta.nombreElemento ? `Vencido: ${alerta.nombreElemento}` : 'Plazo vencido'}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-700"
                    >
                      <Icon name="warning" size={12} />
                      Vencido
                    </span>
                  )
                }
                return (
                  <span
                    title={alerta.nombreElemento ? `Por vencer: ${alerta.nombreElemento}${alerta.fechaVencimiento ? ` — vence ${formatFecha(alerta.fechaVencimiento)}` : ''}` : 'Tarea por vencer'}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-700"
                  >
                    <Icon name="schedule" size={12} />
                    Por vencer
                  </span>
                )
              })()}
              {exp.es_querella_iniciada && exp.id_querella_derivada && (
                <button
                  onClick={() => navigate(RUTAS.EXPEDIENTE(exp.id_querella_derivada!))}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-medium bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 transition-colors"
                >
                  <Icon name="gavel" size={12} />
                  Ver Querella →
                </button>
              )}
              {exp.id_juicio_derivado && (
                <button
                  onClick={() => navigate(RUTAS.EXPEDIENTE(exp.id_juicio_derivado!))}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-medium bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 transition-colors"
                >
                  <Icon name="gavel" size={12} />
                  Ver juicio {exp.id_juicio_derivado} →
                </button>
              )}
              {exp.antecedente_id && (
                <button
                  onClick={() => navigate(RUTAS.EXPEDIENTE(exp.antecedente_id!))}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200 transition-colors"
                >
                  <Icon name="account_tree" size={12} />
                  Antecedente {exp.antecedente_id} →
                </button>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {exp.caratula ? `${exp.caratula} · ` : ''}{tipoLabel}{juzgadoLabel ? ` · ${juzgadoLabel}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {puedeSigej && (
              <button
                onClick={alternarSigej}
                aria-pressed={!!exp.cargada_sigej}
                title={exp.cargada_sigej ? 'Quitar la marca de cargada en SIGEJ' : 'Marcar como cargada en SIGEJ'}
                className={`px-3 py-1.5 text-sm rounded-md border inline-flex items-center gap-1 transition-colors ${
                  exp.cargada_sigej
                    ? 'border-green-600 bg-green-50 text-green-700 hover:bg-green-100'
                    : 'border-gray-300 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Icon name="check_circle" size={14} />
                Cargada en SIGEJ
              </button>
            )}
            <button
              onClick={() => actualizarExpediente(exp.id, { es_urgente: !exp.es_urgente })}
              title={exp.es_urgente ? 'Quitar la marca de urgente' : 'Marcar como urgente'}
              className="px-3 py-1.5 text-sm rounded-md border inline-flex items-center gap-1 border-gray-300 text-gray-600 hover:bg-gray-50"
            >
              <Icon name="fire" size={14} />
              {exp.es_urgente ? 'Quitar urgente' : 'Marcar urgente'}
            </button>

            {/* Menú de acciones (+) */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen(o => !o)}
                className="w-8 h-8 rounded-full bg-blue-700 text-white flex items-center justify-center hover:bg-blue-800"
                aria-label="Acciones"
              >
                <Icon name="add" size={18} />
              </button>
              {menuOpen && (
                <div className="absolute right-0 z-40 mt-1 w-52 bg-white border border-gray-200 rounded-md shadow-lg py-1">
                  {[
                    { key: 'estado' as AccionMenu,    icon: 'swap_horiz',    label: 'Cambiar estado',  show: true },
                    { key: 'causa' as AccionMenu,     icon: 'link',          label: exp.numero_causa ? 'Cargar N° de causa' : 'Agrupar a causa', show: !exp.numero_causa || (!!exp.antecedente_id && !tieneCausaReal(exp)) },
                    { key: 'desagrupar' as AccionMenu,icon: 'link_off',      label: 'Desagrupar',      show: !!exp.numero_causa },
                    { key: 'reasignar' as AccionMenu, icon: 'person_search', label: 'Reasignar',       show: puedeReasignar(usuarioActivo) },
                    { key: 'iniciar_juicio' as AccionMenu, icon: 'gavel', label: 'Iniciar Juicio', show: TIPOS_CON_JUICIO.has(exp.tipo) && (exp.estadoProcesal ?? exp.estado) === 'JUICIO_INICIADO' && !exp.id_juicio_derivado },
                    { key: 'nueva_querella' as AccionMenu, icon: 'gavel', label: 'Iniciar Querella', show: exp.tipo === 'CARTA_SUCESO' && !exp.es_querella_iniciada,
                      disabled: querellaBloqueada,
                      hint: 'Definí el Tipo de Intervención (Datos) para poder iniciar la querella.' },
                    { key: 'consultar_pjn' as AccionMenu, icon: 'search', label: 'Consultar Novedad PJN', show: !!exp.numero_causa },
                  ]
                  .filter(item => item.show)
                  .map((item: { key: AccionMenu; icon: string; label: string; disabled?: boolean; hint?: string }) => (
                    <button
                      key={item.key}
                      onClick={() => { if (!item.disabled) openAccion(item.key) }}
                      disabled={item.disabled}
                      title={item.disabled ? item.hint : undefined}
                      className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                    >
                      <Icon name={item.icon} size={16} className="flex-shrink-0" />
                      <span>
                        {item.label}
                        {item.disabled && item.hint && (
                          <span className="block text-[10px] text-gray-500 leading-snug mt-0.5">{item.hint}</span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tabs (PRD §8.2) */}
        <div className="flex gap-1 mt-3 -mb-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TABS.filter(t => t.key !== 'expediente_digital' || exp.area === 'PENAL').map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === t.key
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.key === 'asistente' && (
                <img src={bogaAvatar} alt="Boga" className="w-5 h-5 rounded-full object-cover flex-shrink-0" />
              )}
              {t.label}
              {tabCounters[t.key] !== undefined && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                  tab === t.key ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
                }`}>
                  {tabCounters[t.key]}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Banner: novedades judiciales pendientes — solo aviso, contenido en pestaña.
          El organismo de cada una se distingue con su chip (ver NovedadPjnCard). */}
      {novedadesDeEstaActuacion.length > 0 && tab !== 'novedades_pjn' && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="pjn" size={16} className="text-blue-700" />
            <span className="text-[13px] text-blue-700 font-medium">
              {novedadesDeEstaActuacion.length}
              {novedadesDeEstaActuacion.length === 1 ? ' novedad judicial detectada' : ' novedades judiciales detectadas'}
            </span>
          </div>
          <button
            onClick={() => setTab('novedades_pjn')}
            className="text-[13px] font-semibold text-blue-700 hover:underline flex items-center gap-1"
          >
            Revisar
            <Icon name="arrow_forward" size={14} />
          </button>
        </div>
      )}

      {/* Tab content */}
      {tab === 'datos'          && <DatosTab          exp={exp} />}
      {tab === 'vinculos'       && <VinculosTab        exp={exp} />}
      {tab === 'intervinientes' && <IntervinientesTab  exp={exp} />}
      {tab === 'timeline'       && <TimelineTab        exp={exp} />}
      {tab === 'docs'           && <DocumentosTab      exp={exp} />}
      {tab === 'expediente_digital' && exp.area === 'PENAL' && <ExpedienteDigitalTab exp={exp} />}
      {tab === 'prevision'      && <PrevisionTab       exp={exp} />}
      {tab === 'novedades_pjn'  && <NovedadesPjnTab exp={exp} />}
      {tab === 'asistente'      && <AsistenteTab       exp={exp} />}

      {/* Modal: Consultar Novedad PJN (manual) */}
      <ConsultarNovedadPjnModal
        expediente={exp}
        open={accion === 'consultar_pjn'}
        onClose={() => setAccion(null)}
      />

      {/* Modal: Cambiar estado */}
      <Modal
        open={accion === 'estado'}
        onClose={() => setAccion(null)}
        titulo="Cambiar estado"
        subtitulo={<>Actuación: <span className="font-semibold text-gray-600">{exp.id}</span><span className="block text-xs mt-1">Estado actual: <span className="font-semibold text-gray-600">{labelEstado(exp)}</span></span></>}
        size="sm"
        footer={
          <>
            <button onClick={() => setAccion(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors">
              Cancelar
            </button>
            <button
              onClick={() => confirmarEstado()}
              disabled={(() => {
                if (usaEtapasPenales) return !nuevoEstado
                if (enDesarchivadoCL || esTerminalCL) return !nuevoEstado
                if (!esFlujoProcesal) return !nuevoEstado
                const estadoCodigo = exp.estadoProcesal ?? exp.estado
                if (estadoCodigo === 'ASIGNADO') return false
                if (!nuevoEstado) return true
                if (TIPOS_FINALIZACION_LIBRE.has(exp.tipo) && nuevoEstado === getCodigoFinalizado(exp.tipo)) return false
                const esRetroceso = esDestinoAnterior(nuevoEstado)
                if (esRetroceso) return !motivoEstado.trim()
                if (esArchivoBlando(nuevoEstado)) return false
                return tieneTareasPendientes
              })()}
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 text-white hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              Confirmar
            </button>
          </>
        }
      >
        {usaEtapasPenales ? (
          <div className="space-y-4">
            <div>
              <label className="field-label">Nuevo estado procesal</label>
              <select className="field-input w-full" value={nuevoEstado} onChange={e => setNuevoEstado(e.target.value)}>
                <option value="">Seleccionar…</option>
                {(() => {
                  const estadoCodPenal = exp.estadoProcesal ?? exp.estado
                  // DESARCHIVADO es un sub-estado transitorio: desde ahí la única salida es volver a Archivo.
                  if (estadoCodPenal === 'DESARCHIVADO') {
                    return <option value="ARCHIVO">Volver a Archivo</option>
                  }
                  const opciones = getEtapasPenales(exp.tipo)
                    .filter(e => e.codigo !== 'ASIGNADO' && e.codigo !== estadoCodPenal && e.codigo !== 'DESARCHIVADO')
                    .sort((a, b) => {
                      if (a.codigo === 'RECHAZADO') return 1
                      if (b.codigo === 'RECHAZADO') return -1
                      return a.numero - b.numero
                    })
                  return (
                    <>
                      {opciones.map(e => <option key={e.codigo} value={e.codigo}>{e.label}</option>)}
                      {/* Solo desde Archivo se puede desarchivar la actuación */}
                      {estadoCodPenal === 'ARCHIVO' && (
                        <option value="DESARCHIVADO">Desarchivar actuación</option>
                      )}
                    </>
                  )
                })()}
              </select>
            </div>
            <div>
              <label className="field-label">Motivo (opcional)</label>
              <textarea
                className="field-input resize-none h-20 w-full"
                placeholder="Anotá el motivo del cambio..."
                value={motivoEstado}
                onChange={e => setMotivoEstado(e.target.value)}
              />
            </div>
            <p className="text-xs text-gray-500 italic text-center">
              Esta acción quedará registrada en el timeline.
            </p>
          </div>
        ) : (enDesarchivadoCL || esTerminalCL) ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 px-4 py-3 bg-amber-100 border border-amber-200 rounded-lg">
              <Icon name="info" size={14} className="text-amber-700 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-800">
                {enDesarchivadoCL
                  ? 'La actuación está desarchivada. Una vez cargada la actividad, volvé a archivarla.'
                  : 'La actuación está en un estado terminal. Desarchivala para cargar una actividad genérica; después vas a tener que volver a archivarla.'}
              </p>
            </div>
            <div>
              <label className="field-label">Nuevo estado</label>
              <select className="field-input w-full" value={nuevoEstado} onChange={e => setNuevoEstado(e.target.value)}>
                {enDesarchivadoCL ? (
                  <option value={exp.estado_previo_desarchivo ?? ''}>
                    Volver a archivo ({labelEstadoCL(exp.estado_previo_desarchivo ?? '')})
                  </option>
                ) : (
                  <>
                    <option value="DESARCHIVADO">Desarchivar actuación</option>
                    {/* Tipos sin ciclo propio conservan su lista de estados */}
                    {!exp.estadoProcesal && estadosPosibles
                      .filter(s => s !== exp.estado)
                      .map(s => <option key={s} value={s}>{s}</option>)}
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="field-label">Motivo (opcional)</label>
              <textarea
                className="field-input resize-none h-20 w-full"
                placeholder="Anotá el motivo del cambio..."
                value={motivoEstado}
                onChange={e => setMotivoEstado(e.target.value)}
              />
            </div>
            <p className="text-xs text-gray-500 italic text-center">
              Esta acción quedará registrada en el timeline.
            </p>
          </div>
        ) : esFlujoProcesal ? (
          (() => {
            const estadoCodigo = exp.estadoProcesal ?? exp.estado
            const esAsignado = estadoCodigo === 'ASIGNADO'
            const todos = getEstadosProcesales(exp.tipo)
            const codigoFinalizado = getCodigoFinalizado(exp.tipo)
            const tipoLanzamiento = String(exp.campos_mesa?.['mesa_tipo_lanzamiento'] ?? '')
            const siguienteComercial = exp.tipo === 'LANZAMIENTO_JUDICIALIZADO' && tipoLanzamiento === 'Comercial'
              ? getSiguienteLanzamiento(estadoCodigo, tipoLanzamiento)
              : null
            const codigosRamificados = siguienteComercial ? [] : getRamificaciones(estadoCodigo, exp.tipo)
            const siguientes = siguienteComercial
              ? [todos.find(e => e.codigo === siguienteComercial)].filter(Boolean) as typeof todos
              : codigosRamificados.length > 0
                ? codigosRamificados.map(cod => todos.find(e => e.codigo === cod)).filter(Boolean) as typeof todos
                : (siguienteEstadoProcesal ? [siguienteEstadoProcesal] : [])
            const esRetroceso = !esAsignado && esDestinoAnterior(nuevoEstado)
            const esTipoConFinalizacionLibre = TIPOS_FINALIZACION_LIBRE.has(exp.tipo)
            const mostrarFinalizarSiempre = esTipoConFinalizacionLibre && estadoCodigo !== codigoFinalizado &&
              !siguientes.some(e => e.codigo === codigoFinalizado)
            return (
              <div className="space-y-3">
                {!esAsignado && !esRetroceso && nuevoEstado !== codigoFinalizado && tieneTareasPendientes && !esArchivoBlando(nuevoEstado) && (
                  <div className="flex items-start gap-2 px-4 py-3 bg-red-100 border border-red-300 rounded-lg">
                    <Icon name="warning" size={14} className="text-red-700 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-red-700">
                      No podés avanzar al siguiente estado mientras haya tareas en curso.
                      Completá o marcá como "No procedente" todas las tareas del estado actual.
                    </p>
                  </div>
                )}
                {esRetroceso && (
                  <div className="flex items-start gap-2 px-4 py-3 bg-amber-100 border border-amber-200 rounded-lg">
                    <Icon name="warning" size={14} className="text-amber-700 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-700">
                      Este es un retroceso de estado. Es una operación excepcional — el motivo es
                      obligatorio y quedará registrado en el historial de la actuación.
                    </p>
                  </div>
                )}
                <div>
                  <label className="field-label">Estado destino</label>
                  {esAsignado ? (
                    <div className="bg-gray-100 rounded-lg px-4 py-3">
                      <p className="text-xs text-gray-500 mb-1">Próximo estado</p>
                      <p className="text-sm font-semibold text-gray-800">{siguienteEstadoProcesal?.label}</p>
                    </div>
                  ) : (
                    <select
                      className="field-input w-full"
                      value={nuevoEstado}
                      onChange={e => setNuevoEstado(e.target.value)}
                    >
                      {(siguientes.length > 0 || mostrarFinalizarSiempre) && (
                        <optgroup label="Avanzar">
                          {siguientes.map(e => {
                            // Finalizar con causal nunca se bloquea: avisa al confirmar.
                            const finalizaConCausal = esTipoConFinalizacionLibre && e.codigo === codigoFinalizado
                            const bloqueada = tieneTareasPendientes && !finalizaConCausal && !esArchivoBlando(e.codigo)
                            return (
                              <option key={e.codigo} value={e.codigo} disabled={bloqueada}>
                                {LABEL_RAMA[estadoCodigo]?.[e.codigo] ?? e.label}{bloqueada ? ' (tareas pendientes)' : ''}
                              </option>
                            )
                          })}
                          {mostrarFinalizarSiempre && (
                            <option value={codigoFinalizado}>Finalizado</option>
                          )}
                        </optgroup>
                      )}
                      {anteriores.length > 0 && (
                        <optgroup label="Retroceder">
                          {[...anteriores].reverse().map(e => (
                            <option key={e.codigo} value={e.codigo}>{e.label}</option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  )}
                </div>
                <div>
                  <label className="field-label">
                    Motivo {esRetroceso && <span className="text-red-700">*</span>}
                    {!esRetroceso && ' (opcional)'}
                  </label>
                  <textarea
                    className="field-input resize-none h-20 w-full"
                    placeholder={esRetroceso ? 'Obligatorio: indicá el motivo del retroceso...' : 'Anotá el motivo del cambio...'}
                    value={motivoEstado}
                    onChange={e => setMotivoEstado(e.target.value)}
                  />
                </div>
                <p className="text-xs text-gray-500 italic text-center">
                  Esta acción quedará registrada en el timeline.
                </p>
              </div>
            )
          })()
        ) : (
          <div>
            <label className="field-label">Nuevo estado</label>
            <select className="field-input w-full" value={nuevoEstado} onChange={e => setNuevoEstado(e.target.value)}>
              <option value="">Seleccionar…</option>
              {estadosPosibles.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        )}
      </Modal>

      {/* Modal: Finalizar actuación — causal de finalización */}
      <Modal
        open={modalCausal}
        onClose={cerrarModalCausal}
        titulo="Finalizar actuación"
        size="sm"
        footer={
          <>
            <button
              onClick={cerrarModalCausal}
              className="px-4 py-2 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={() => confirmarCausal()}
              disabled={!getCausalFinal()}
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 text-white hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              Confirmar
            </button>
          </>
        }
      >
        {(() => {
          const grupoCausalActual = getEstadoProcesal(exp.tipo, exp.estadoProcesal ?? exp.estado)?.grupoCausal
          const opcionesCausal = getCausalesPorEstado(grupoCausalActual)
          return (
            <div className="space-y-3">
              <p className="text-xs text-gray-500">
                Vas a finalizar la actuación <span className="font-mono font-semibold">{exp.id}</span>. Indicá la causal de finalización.
              </p>
              {antecedente && !esEstadoArchivado(antecedente.tipo, antecedente.estadoProcesal ?? antecedente.estado) && (
                <p className="text-xs text-gray-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                  El antecedente <span className="font-mono font-semibold">{antecedente.id}</span> también pasará a
                  Finalizado, con la misma causal registrada en su línea de tiempo.
                </p>
              )}
              {opcionesCausal.length > 0 ? (
                <div>
                  <label className="field-label">Causal de finalización</label>
                  <select
                    className="field-input w-full"
                    value={causalSeleccionada}
                    onChange={e => { setCausalSeleccionada(e.target.value); setCausalLibre('') }}
                  >
                    <option value="">Seleccionar causal...</option>
                    {opcionesCausal.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  {CAUSALES_CON_ACLARACION.has(causalSeleccionada) && (
                    <div className="mt-3">
                      <label className="field-label">Aclaración <span className="text-red-700">*</span></label>
                      <textarea
                        className="field-input resize-none h-20 w-full"
                        placeholder="Obligatorio: indicá cuál es la causal..."
                        value={causalLibre}
                        onChange={e => setCausalLibre(e.target.value)}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="field-label">Comentario</label>
                  <textarea
                    className="field-input resize-none h-20 w-full"
                    placeholder="Comentario sobre el motivo de finalización..."
                    value={causalLibre}
                    onChange={e => setCausalLibre(e.target.value)}
                  />
                </div>
              )}
            </div>
          )
        })()}
      </Modal>

      {/* Modal: Tareas pendientes — advertencia blanda (Delta 13), no bloquea */}
      <Modal
        open={!!pendientes}
        onClose={() => setPendientes(null)}
        titulo="Tareas pendientes"
        size="sm"
        footer={
          <>
            <button
              onClick={() => {
                const ctx = pendientes?.contexto
                setPendientes(null)
                if (ctx === 'archivar_antecedente') setAccion('estado')
                else setModalCausal(true)
              }}
              className="px-4 py-2 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors"
            >
              Volver
            </button>
            <button
              onClick={() => {
                if (pendientes?.contexto === 'finalizar_propia') confirmarCausal({ propias: true })
                else if (pendientes?.contexto === 'finalizar_derivada') confirmarCausal({ propias: true, antecedente: true })
                else confirmarEstado(true)
              }}
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 text-white hover:opacity-90 transition-opacity"
            >
              Continuar igual
            </button>
          </>
        }
      >
        {pendientes && (
          <div className="space-y-3">
            <div className="flex items-start gap-2 px-4 py-3 bg-amber-100 border border-amber-200 rounded-lg">
              <Icon name="warning" size={14} className="text-amber-700 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-800">
                {pendientes.contexto === 'finalizar_derivada'
                  ? <>El antecedente <span className="font-mono font-semibold">{pendientes.expId}</span> tiene tareas sin resolver en <b>{pendientes.estadoLabel}</b>. Si continuás, se archiva igual con estas tareas pendientes.</>
                  : <>Esta actuación tiene tareas sin resolver en <b>{pendientes.estadoLabel}</b>. Si continuás, se {pendientes.contexto === 'finalizar_propia' ? 'finaliza' : 'archiva'} igual con estas tareas pendientes.</>}
              </p>
            </div>
            <ul className="max-h-56 overflow-y-auto space-y-1">
              {pendientes.tareas.map(t => (
                <li key={t.id} className="flex items-start gap-2 text-xs text-gray-800">
                  <Icon name="schedule" size={12} className="text-gray-500 mt-0.5 flex-shrink-0" />
                  {t.nombre}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Modal>

      {/* Modal: Agrupar a causa */}
      <Modal
        open={accion === 'causa'}
        onClose={() => setAccion(null)}
        titulo="Agrupar a causa"
        subtitulo={<>Actuación: <span className="font-semibold text-gray-600">{exp.id}</span></>}
        size="sm"
        footer={
          <>
            <button onClick={() => setAccion(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors">
              Cancelar
            </button>
            <button
              onClick={confirmarCausa}
              disabled={!nuevaCausa.trim()}
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 text-white hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              Agrupar
            </button>
          </>
        }
      >
        <div>
          <label className="field-label">N° Causa</label>
          <input
            type="text"
            className="field-input w-full font-mono"
            placeholder="Ej: 12345/2026"
            value={nuevaCausa}
            onChange={e => setNuevaCausa(e.target.value)}
            autoFocus
          />
          <p className="field-hint">Ingresá el número de causa a la que se agrupará este expediente.</p>
        </div>
      </Modal>

      {/* Modal: Desagrupar */}
      <Modal
        open={accion === 'desagrupar'}
        onClose={() => setAccion(null)}
        titulo="Desagrupar actuación"
        size="sm"
        footer={
          <>
            <button onClick={() => setAccion(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors">
              Cancelar
            </button>
            <button
              onClick={confirmarDesagrupar}
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-red-600 text-white hover:opacity-90 transition-opacity"
            >
              Desagrupar
            </button>
          </>
        }
      >
        <p className="text-sm text-gray-800">
          Se desvinculará la actuación <span className="font-mono font-semibold">{exp.id}</span> de la causa{' '}
          <span className="font-mono font-semibold">{formatNumeroCausaPjn(exp)}</span>.
        </p>
        <p className="text-xs text-gray-500 mt-2">Esta acción no elimina los datos de la actuación.</p>
      </Modal>

      {/* Modal: Reasignar */}
      <Modal
        open={accion === 'reasignar'}
        onClose={() => setAccion(null)}
        titulo="Reasignar actuación"
        size="sm"
        footer={
          <>
            <button onClick={() => setAccion(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors">
              Cancelar
            </button>
            <button
              onClick={confirmarReasignar}
              disabled={!nuevoAbogado}
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 text-white hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              Reasignar
            </button>
          </>
        }
      >
        <div>
          <label className="field-label">Letrado/a</label>
          <select className="field-input w-full" value={nuevoAbogado} onChange={e => setNuevoAbogado(e.target.value)}>
            <option value="">Sin asignar</option>
            {abogadosArea.map(u => (
              <option key={u.id} value={u.id}>{getNombreCompleto(u)}</option>
            ))}
          </select>
        </div>
      </Modal>

      {/* Modal: Iniciar Juicio */}
      <Modal
        open={accion === 'iniciar_juicio'}
        onClose={() => setAccion(null)}
        titulo="Iniciar Juicio"
        size="lg"
        footer={
          <>
            <button onClick={() => setAccion(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors">
              Cancelar
            </button>
            <button
              onClick={confirmarIniciarJuicio}
              disabled={MAPA_INICIAR_JUICIO[exp.tipo] === 'LANZAMIENTO_JUDICIALIZADO' && !formJuicio.tipo_lanzamiento}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 text-white hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              <Icon name="gavel" size={16} />
              Confirmar Inicio
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Aviso */}
          <div className="flex items-start gap-3 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200">
            <Icon name="warning" size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-amber-800">Confirmar inicio de acción judicial</p>
              <p className="text-[11px] text-amber-700 mt-0.5">
                Se creará una actuación nueva de tipo{' '}
                <b>{TIPOS_GESTION.find(t => t.code === MAPA_INICIAR_JUICIO[exp.tipo])?.label ?? MAPA_INICIAR_JUICIO[exp.tipo]}</b>{' '}
                con estos datos. <span className="font-mono font-semibold">{exp.id}</span> queda como antecedente y pasa a
                Finalizado cuando se finalice la nueva actuación.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* N° de Causa — siempre */}
            <div>
              <label className="field-label">N° de Causa <span className="text-red-700">*</span></label>
              <input type="text" className="field-input w-full font-mono" placeholder="FSM-XXXXX/2026"
                value={formJuicio.numero_causa}
                onChange={e => setFormJuicio(p => ({ ...p, numero_causa: e.target.value }))} />
            </div>

            {/* Secretaría — siempre */}
            <div>
              <label className="field-label">Secretaría</label>
              <input type="text" className="field-input w-full" placeholder="Ej: Secretaría N°3"
                value={formJuicio.secretaria}
                onChange={e => setFormJuicio(p => ({ ...p, secretaria: e.target.value }))} />
            </div>

            {/* Juzgado — siempre, col-span-2 */}
            <div className="col-span-2">
              <label className="field-label">Juzgado</label>
              <select className="field-input w-full"
                value={formJuicio.juzgado}
                onChange={e => setFormJuicio(p => ({ ...p, juzgado: e.target.value }))}>
                <option value="">— Seleccioná juzgado —</option>
                {ALL_JUZGADOS.map(j => <option key={j.id} value={j.id}>{j.label}</option>)}
              </select>
            </div>

            {/* Carátula — siempre, col-span-2 */}
            <div className="col-span-2">
              <label className="field-label">Carátula</label>
              <input type="text" className="field-input w-full"
                value={formJuicio.caratula}
                onChange={e => setFormJuicio(p => ({ ...p, caratula: e.target.value }))} />
            </div>

            {/* Abogado de la contraria — siempre */}
            <div>
              <label className="field-label">Abogado de la Contraria <span className="text-red-700">*</span></label>
              <input type="text" className="field-input w-full" placeholder="Dr. Apellido, Nombre"
                value={formJuicio.abogado_contraria}
                onChange={e => setFormJuicio(p => ({ ...p, abogado_contraria: e.target.value }))} />
            </div>

            {/* Parte Actora — siempre */}
            <div>
              <label className="field-label">Parte Actora <span className="text-red-700">*</span></label>
              <input type="text" className="field-input w-full" placeholder="Nombre del actor"
                value={formJuicio.parte_actora}
                onChange={e => setFormJuicio(p => ({ ...p, parte_actora: e.target.value }))} />
            </div>

            {/* Parte Demandada — siempre */}
            <div>
              <label className="field-label">Parte Demandada <span className="text-red-700">*</span></label>
              <input type="text" className="field-input w-full"
                value={formJuicio.parte_demandada}
                onChange={e => setFormJuicio(p => ({ ...p, parte_demandada: e.target.value }))} />
            </div>

            {/* Codemandados — siempre */}
            <div>
              <label className="field-label">Codemandado</label>
              <input type="text" className="field-input w-full" placeholder="Si corresponde"
                value={formJuicio.codemandados}
                onChange={e => setFormJuicio(p => ({ ...p, codemandados: e.target.value }))} />
            </div>

            {/* Fecha de Inicio — siempre */}
            <div>
              <label className="field-label">Fecha de Inicio <span className="text-red-700">*</span></label>
              <input type="date" className="field-input w-full"
                value={formJuicio.fecha_inicio}
                onChange={e => setFormJuicio(p => ({ ...p, fecha_inicio: e.target.value }))} />
            </div>

            {/* Tipo de Juicio — siempre pero opciones según tipo */}
            <div>
              <label className="field-label">Tipo de Juicio <span className="text-red-700">*</span></label>
              <select className="field-input w-full"
                value={formJuicio.tipo_juicio}
                onChange={e => setFormJuicio(p => ({ ...p, tipo_juicio: e.target.value }))}>
                <option value="">— Seleccioná —</option>
                {(exp.tipo === 'LANZAMIENTO'
                  ? ['LANZAMIENTO', 'DESALOJO', 'RECUPERACIÓN DE INMUEBLE', 'OTROS']
                  : ['DAÑOS Y PERJUICIOS', 'COBRO DE SUMAS DE DINERO', 'EJECUTIVO O PREPARACIÓN VÍA EJECUTIVA',
                     'ACCIDENTE - ACCIÓN CIVIL', 'AMPARO', 'BENEFICIO DE LSG', 'CONSIGNACIÓN', 'OTROS']
                ).map(o => <option key={o}>{o}</option>)}
              </select>
            </div>

            {/* Ubicación — solo LANZAMIENTO, col-span-2 */}
            {exp.tipo === 'LANZAMIENTO' && (
              <div className="col-span-2">
                <label className="field-label">Ubicación del inmueble</label>
                <input type="text" className="field-input w-full" placeholder="Ej: Km 12 — Línea Roca — Lomas de Zamora"
                  value={formJuicio.ubicacion}
                  onChange={e => setFormJuicio(p => ({ ...p, ubicacion: e.target.value }))} />
              </div>
            )}

            {/* Línea Ferroviaria — solo LANZAMIENTO */}
            {exp.tipo === 'LANZAMIENTO' && (
              <div>
                <label className="field-label">Línea Ferroviaria</label>
                <select className="field-input w-full"
                  value={formJuicio.linea}
                  onChange={e => setFormJuicio(p => ({ ...p, linea: e.target.value }))}>
                  <option value="">— Seleccioná —</option>
                  {['ROCA','SAN MARTÍN','SARMIENTO','MITRE','BELGRANO SUR','REGIONALES','LARGA DISTANCIA','CENTRAL','TREN DE LA COSTA']
                    .map(l => <option key={l}>{l}</option>)}
                </select>
              </div>
            )}

            {/* Tipo de lanzamiento — solo si el documento nuevo es LANZAMIENTO_JUDICIALIZADO. Determina el circuito Operativo/Comercial (ver Sección 13). Se completa una única vez, después queda bloqueado en Datos Maestros. */}
            {MAPA_INICIAR_JUICIO[exp.tipo] === 'LANZAMIENTO_JUDICIALIZADO' && (
              <div className="col-span-2">
                <label className="field-label">Tipo de lanzamiento <span className="text-red-700">*</span></label>
                <select className="field-input w-full"
                  value={formJuicio.tipo_lanzamiento}
                  onChange={e => setFormJuicio(p => ({ ...p, tipo_lanzamiento: e.target.value }))}>
                  <option value="">Seleccionar...</option>
                  <option value="Operativo">Operativo</option>
                  <option value="Comercial">Comercial</option>
                </select>
                <p className="text-[10px] text-gray-400 mt-1">
                  Determina el circuito de estados a seguir. Una vez guardado, este campo queda bloqueado.
                </p>
              </div>
            )}

            {/* OJ y Monto — solo si NO es LANZAMIENTO */}
            {exp.tipo !== 'LANZAMIENTO' && (
              <div>
                <label className="field-label">Oficio Judicial (OJ)</label>
                <input type="text" className="field-input w-full" placeholder="OJ-2026-XXXX"
                  value={formJuicio.oficio_judicial}
                  onChange={e => setFormJuicio(p => ({ ...p, oficio_judicial: e.target.value }))} />
              </div>
            )}
            {exp.tipo !== 'LANZAMIENTO' && (
              <div className="col-span-2">
                <label className="field-label">Monto de la Demanda <span className="text-red-700">*</span></label>
                <div className="space-y-2">
                  {formJuicio.montos.map((par, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <select
                        className="field-input w-40 flex-shrink-0"
                        value={par.moneda}
                        onChange={e => setFormJuicio(p => ({
                          ...p,
                          montos: p.montos.map((m, idx) => idx === i ? { ...m, moneda: e.target.value as Moneda } : m),
                        }))}
                      >
                        {opcionesMonedaDisponibles(formJuicio.montos, i, monedas).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <input
                        type="number"
                        className="field-input flex-1"
                        placeholder="$ 0"
                        value={par.monto}
                        onChange={e => setFormJuicio(p => ({
                          ...p,
                          montos: p.montos.map((m, idx) => idx === i ? { ...m, monto: e.target.value } : m),
                        }))}
                      />
                      {formJuicio.montos.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setFormJuicio(p => ({ ...p, montos: p.montos.filter((_, idx) => idx !== i) }))}
                          className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-500 hover:bg-red-100 hover:text-red-700 transition-colors flex-shrink-0"
                        >
                          <Icon name="close" size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                  {proximaMonedaLibre(formJuicio.montos, monedas) && (
                    <button
                      type="button"
                      onClick={() => setFormJuicio(p => ({
                        ...p,
                        montos: [...p.montos, { moneda: proximaMonedaLibre(p.montos, monedas) as Moneda, monto: '' }],
                      }))}
                      className="flex items-center gap-1.5 text-xs font-semibold text-gray-800 hover:text-blue-800 transition-colors"
                    >
                      <Icon name="add" size={14} />
                      Agregar monto
                    </button>
                  )}
                </div>
              </div>
            )}
            {exp.tipo !== 'LANZAMIENTO' && (
              <div>
                <label className="field-label">Coactores</label>
                <input type="text" className="field-input w-full" placeholder="Si corresponde"
                  value={formJuicio.coactores}
                  onChange={e => setFormJuicio(p => ({ ...p, coactores: e.target.value }))} />
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Modal: Iniciar Querella */}
      <Modal
        open={accion === 'nueva_querella'}
        onClose={() => { setAccion(null); setFormQuerella(BLANK_QUERELLA) }}
        titulo="Iniciar Querella"
        size="md"
        footer={
          <>
            <button onClick={() => { setAccion(null); setFormQuerella(BLANK_QUERELLA) }} className="px-4 py-2 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-100 transition-colors">
              Cancelar
            </button>
            <button
              onClick={confirmarNuevaQuerella}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 text-white hover:opacity-90 transition-opacity"
            >
              <Icon name="gavel" size={16} />
              Iniciar Querella
            </button>
          </>
        }
      >
        <div className="space-y-3 py-1">

          {/* Info del origen */}
          <div className="flex items-start gap-2 p-3 rounded-lg bg-blue-50 border border-blue-200">
            <Icon name="info" size={14} className="text-teal-700 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-[12px] font-semibold text-gray-800 mb-0.5">
                Se creará una nueva actuación de tipo Querella
              </p>
              <p className="text-[11px] text-gray-500">
                La Querella quedará vinculada a esta Carta SAE y pasará a ser la actuación principal dentro de la causa.
              </p>
            </div>
          </div>

          {/* Carátula */}
          <div>
            <label className="field-label">Carátula <span className="text-red-700">*</span></label>
            <input type="text" className="field-input w-full" placeholder="SOFSE S.A. C/ NN S/ QUERELLA"
              value={formQuerella.caratula}
              onChange={e => setFormQuerella(p => ({ ...p, caratula: e.target.value }))} />
          </div>

          {/* Fuero + Juzgado en cascada */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="field-label">Fuero</label>
              <select className="field-input w-full"
                value={formQuerella.juzgado_fuero}
                onChange={e => setFormQuerella(p => ({ ...p, juzgado_fuero: e.target.value, juzgado: '' }))}>
                <option value="">Seleccionar...</option>
                {FUEROS_PENAL.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">Juzgado / Tribunal</label>
              <select className="field-input w-full"
                value={formQuerella.juzgado}
                disabled={!formQuerella.juzgado_fuero}
                onChange={e => setFormQuerella(p => ({ ...p, juzgado: e.target.value }))}>
                <option value="">
                  {formQuerella.juzgado_fuero ? 'Seleccionar...' : 'Primero elegí un fuero'}
                </option>
                {getJuzgadosPorFuero(formQuerella.juzgado_fuero).map(j => (
                  <option key={j.nombre} value={j.nombre}>{j.nombre}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Fiscalía */}
          <div>
            <label className="field-label">Fiscalía</label>
            <input type="text" className="field-input w-full" placeholder="Fiscalía interviniente"
              value={formQuerella.fiscalia}
              onChange={e => setFormQuerella(p => ({ ...p, fiscalia: e.target.value }))} />
          </div>

          {/* N° de Causa */}
          <div>
            <label className="field-label">N° de Causa / IPP</label>
            <input type="text" className="field-input w-full font-mono" placeholder="Ej: 88.441/2024"
              value={formQuerella.numero_causa}
              onChange={e => setFormQuerella(p => ({ ...p, numero_causa: e.target.value }))} />
          </div>

          {/* Letrado asignado */}
          <div>
            <label className="field-label">Letrado asignado</label>
            <select className="field-input w-full"
              value={formQuerella.abogado_id}
              onChange={e => setFormQuerella(p => ({ ...p, abogado_id: e.target.value }))}>
              <option value="">Sin asignar</option>
              {USUARIOS.filter(u => u.rolSistema === 'ABOGADO' || u.rolSistema === 'COORDINADOR').map(u => (
                <option key={u.id} value={u.id}>{u.apellido}, {u.nombre}</option>
              ))}
            </select>
          </div>

          {/* Observaciones */}
          <div>
            <label className="field-label">Observaciones</label>
            <textarea className="field-input w-full resize-none" style={{ minHeight: 64 }}
              placeholder="Motivo de la querella..."
              value={formQuerella.observaciones}
              onChange={e => setFormQuerella(p => ({ ...p, observaciones: e.target.value }))} />
          </div>
        </div>
      </Modal>
    </div>
  )
}
