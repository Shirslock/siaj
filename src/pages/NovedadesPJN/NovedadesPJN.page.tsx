import { useEffect, useMemo, useState } from 'react'
import { usePjnStore } from '../../store/pjn.store'
import { useExpedientesStore } from '../../store/expedientes.store'
import { useUIStore } from '../../store/ui.store'
import { filtrarNovedadesPorRol, filtrarAlertasActuacionesPorRol } from '../../utils/pjnVisibilidad'
import { esNovedadVencida } from '../../utils/pjnVencimiento'
import { esMovimientoInterno } from '../../utils/pjnMovimientosInternos'
import { formatNumeroCausaPjn, numeroDemandaDeBlg } from '../../utils/numeroCausa'
import { NovedadPjnCard } from '../../components/pjn/NovedadPjnCard'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import Icon from '../../components/ui/Icon'
import { formatFecha } from '../../utils/format'
import { toast } from 'react-toastify'
import type { Expediente, NovedadPJN } from '../../types'

type Filtro = 'pendientes' | 'vencidas' | 'todas'
type TabOrganismo = 'PJN' | 'MEV'

interface Filtros {
  ocultarInternos: boolean
  causa: string        // expediente_id
  desde: string        // fecha del movimiento
  hasta: string
  conDocumento: boolean
  texto: string
}

const SIN_FILTROS: Filtros = { ocultarInternos: false, causa: '', desde: '', hasta: '', conDocumento: false, texto: '' }

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function coincide(n: NovedadPJN, f: Filtros, exp: Expediente | undefined): boolean {
  if (f.causa && n.expediente_id !== f.causa) return false
  if (f.desde && n.fecha_movimiento < f.desde) return false
  if (f.hasta && n.fecha_movimiento > f.hasta) return false
  if (f.conDocumento && !(n.tiene_documento && n.documento_url)) return false
  const texto = normalizar(f.texto.trim())
  if (!texto) return true
  return normalizar([
    n.detalle, n.tipo, n.oficina, exp?.id, exp?.caratula, exp?.numero_causa,
    ...(n.intervinientes_pjn ?? []).map(i => i.nombre),
  ].filter(Boolean).join(' ')).includes(texto)
}

function CasillaSeleccion({ marcadas, total, onChange, children }: {
  marcadas: number
  total: number
  onChange: () => void
  children: React.ReactNode
}) {
  return (
    <label className="inline-flex items-center gap-2 cursor-pointer">
      <input
        type="checkbox"
        ref={el => { if (el) el.indeterminate = marcadas > 0 && marcadas < total }}
        checked={total > 0 && marcadas === total}
        disabled={total === 0}
        onChange={onChange}
        className="w-4 h-4 accent-blue-700"
      />
      {children}
    </label>
  )
}

const VISTAS: { code: Filtro; label: string }[] = [
  { code: 'pendientes', label: 'Pendientes' },
  { code: 'vencidas',   label: 'Vencidas' },
  { code: 'todas',      label: 'Todas' },
]

interface GrupoCorrida {
  key: string
  expediente_id: string
  corrida_id: string
  fecha_deteccion: string
  items: NovedadPJN[]
}

function agruparPorCorrida(lista: NovedadPJN[]): GrupoCorrida[] {
  const grupos: Record<string, GrupoCorrida> = {}
  lista.forEach(n => {
    const key = `${n.expediente_id}_${n.corrida_id}`
    if (!grupos[key]) {
      grupos[key] = { key, expediente_id: n.expediente_id, corrida_id: n.corrida_id, fecha_deteccion: n.fecha_deteccion, items: [] }
    }
    grupos[key].items.push(n)
  })
  return Object.values(grupos)
    .map(g => ({ ...g, items: g.items.slice().sort((a, b) => a.row_index - b.row_index) }))
    .sort((a, b) => new Date(b.fecha_deteccion).getTime() - new Date(a.fecha_deteccion).getTime())
}

export default function NovedadesPJNPage() {
  const { novedades, actuacionesSinCargar, descartarAlerta, resolverAlerta, aplicarNovedades, descartarNovedades } = usePjnStore()
  const { expedientes } = useExpedientesStore()
  const { usuarioActivo } = useUIStore()
  const [filtro, setFiltroEstado] = useState<Filtro>('pendientes')
  const [tabOrganismo, setTab] = useState<TabOrganismo>('PJN')
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS)
  const [selMode, setSelMode] = useState(false)
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set())
  const [modalConfirmar, setModalConfirmar] = useState<'aplicar' | 'descartar' | null>(null)

  const visibles = useMemo(
    () => filtrarNovedadesPorRol(novedades, expedientes, usuarioActivo),
    [novedades, expedientes, usuarioActivo]
  )

  // Las solapas PJN/MEV son presentación pura sobre la misma bandeja: mismo store, mismo
  // flujo de aplicar/descartar, misma selección masiva y mismo vencimiento a 7 días — acá
  // solo se recorta la lista por origen antes de que corra el resto de la lógica de abajo.
  const visiblesOrigen = useMemo(
    () => visibles.filter(n => n.origen_organismo === tabOrganismo),
    [visibles, tabOrganismo]
  )

  const alertasVisibles = useMemo(
    () => filtrarAlertasActuacionesPorRol(actuacionesSinCargar, usuarioActivo)
      .filter(a => a.estado === 'pendiente'),
    [actuacionesSinCargar, usuarioActivo]
  )

  // Cualquier cambio de filtro, solapa o vista limpia la selección: nunca puede
  // quedar marcado algo que no se ve.
  function limpiarSeleccion() {
    setSeleccionados(new Set())
  }
  function setFiltro(f: Filtro) {
    setFiltroEstado(f)
    limpiarSeleccion()
  }
  function setTabOrganismo(t: TabOrganismo) {
    setTab(t)
    limpiarSeleccion()
  }
  function cambiarFiltros(cambio: Partial<Filtros>) {
    setFiltros(prev => ({ ...prev, ...cambio }))
    limpiarSeleccion()
  }

  // Otro usuario ve otras causas: no se arrastran sus filtros ni su selección.
  useEffect(() => {
    setFiltros(SIN_FILTROS)
    setSeleccionados(new Set())
  }, [usuarioActivo?.id])

  const expedienteById = useMemo(() => new Map(expedientes.map(e => [e.id, e])), [expedientes])
  const causas = useMemo(
    () => [...new Set(visiblesOrigen.map(n => n.expediente_id))]
      .map(id => expedienteById.get(id)!)
      .sort((a, b) => a.id.localeCompare(b.id)),
    [visiblesOrigen, expedienteById]
  )
  const hayFiltros = JSON.stringify(filtros) !== JSON.stringify(SIN_FILTROS)

  const pendientesTodas = visiblesOrigen.filter(n => n.estado === 'pendiente')
  const pendientes = pendientesTodas.filter(n => !esNovedadVencida(n))
  const vencidas = pendientesTodas.filter(n => esNovedadVencida(n))

  const base = filtro === 'pendientes' ? pendientes : filtro === 'vencidas' ? vencidas : visiblesOrigen
  const coincidentes = base.filter(n => coincide(n, filtros, expedienteById.get(n.expediente_id)))
  const lista = filtros.ocultarInternos
    ? coincidentes.filter(n => !esMovimientoInterno(n.tipo))
    : coincidentes
  const ocultos = coincidentes.length - lista.length
  const grupos = agruparPorCorrida(lista)

  // La selección cruza expedientes y corridas, pero solo dentro de lo que se ve.
  const seleccionables = lista.filter(n => n.estado === 'pendiente')
  const novedadesSeleccionadas = seleccionables.filter(n => seleccionados.has(n.id))
  const expedientesImpactados = new Set(novedadesSeleccionadas.map(n => n.expediente_id)).size
  const porTipo = novedadesSeleccionadas.reduce<Record<string, number>>(
    (acc, n) => ({ ...acc, [n.tipo]: (acc[n.tipo] ?? 0) + 1 }), {}
  )

  function handleDescartarAlerta(id: string) {
    if (!usuarioActivo) return
    descartarAlerta(id, usuarioActivo.id)
    toast.info('Alerta descartada.')
  }

  function handleResolverAlerta(id: string) {
    if (!usuarioActivo) return
    resolverAlerta(id, usuarioActivo.id)
    toast.success('Alerta marcada como resuelta.')
  }

  function toggleSelMode() {
    setSelMode(v => !v)
    setSeleccionados(new Set())
  }

  function toggleSelect(id: string) {
    setSeleccionados(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  // Si ya están todas marcadas las desmarca; si no, marca todas.
  function toggleVarias(items: NovedadPJN[]) {
    setSeleccionados(prev => {
      const next = new Set(prev)
      const todas = items.every(n => next.has(n.id))
      items.forEach(n => (todas ? next.delete(n.id) : next.add(n.id)))
      return next
    })
  }

  function handleConfirmarAplicarSeleccionadas() {
    if (!usuarioActivo) return
    const ids = novedadesSeleccionadas.map(n => n.id)
    aplicarNovedades(ids, usuarioActivo.id)
    toast.success(`Se aplicaron ${ids.length} novedades a ${expedientesImpactados} expedientes.`)
    setSeleccionados(new Set())
    setModalConfirmar(null)
  }

  function handleConfirmarDescartarSeleccionadas() {
    if (!usuarioActivo) return
    const ids = novedadesSeleccionadas.map(n => n.id)
    descartarNovedades(ids, usuarioActivo.id)
    toast.info(`Se descartaron ${ids.length} novedades de ${expedientesImpactados} expedientes.`)
    setSeleccionados(new Set())
    setModalConfirmar(null)
  }

  return (
    <div className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Icon name="refresh" size={18} className="text-gray-800" />
          <h1 className="text-2xl font-semibold text-gray-800">Novedades judiciales</h1>
          {pendientes.length > 0 && (
            <span className="whitespace-nowrap text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-700 text-white">
              {pendientes.length} pendientes
            </span>
          )}
          {vencidas.length > 0 && (
            <span className="whitespace-nowrap text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-700 text-white">
              {vencidas.length} vencidas
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-gray-200 rounded-lg p-1">
            <button
              onClick={() => setTabOrganismo('PJN')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tabOrganismo === 'PJN' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500'
              }`}
            >
              PJN
            </button>
            <button
              onClick={() => setTabOrganismo('MEV')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tabOrganismo === 'MEV' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500'
              }`}
            >
              MEV
            </button>
          </div>

        </div>
      </div>

      {tabOrganismo === 'MEV' ? (
        <div className="rounded-lg border border-gray-200 bg-white py-16 text-center">
          <Icon name="inbox" size={28} className="text-gray-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-gray-800">Próximamente</p>
          <p className="text-sm text-gray-500 mt-1">
            Novedades de la Mesa de Entradas Virtual (MEV).
          </p>
        </div>
      ) : (
      <>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1 bg-gray-200 rounded-lg p-1">
          {VISTAS.map(v => (
            <button
              key={v.code}
              onClick={() => setFiltro(v.code)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                filtro === v.code ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <Button variant={selMode ? 'primary' : 'secondary'} size="sm" onClick={toggleSelMode}>
          <span className="flex items-center gap-1.5">
            <Icon name="checklist" size={15} />
            Modo selección
          </span>
        </Button>
      </div>

      <div className="mb-4 rounded-lg border border-gray-200 bg-white px-4 py-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[2fr_2fr_1fr_1fr] gap-3">
          <label className="block min-w-0">
            <span className="field-label">Buscar</span>
            <input type="search" placeholder="Texto, carátula o N° de causa" className="field-input h-9 text-sm"
              value={filtros.texto} onChange={e => cambiarFiltros({ texto: e.target.value })} />
          </label>
          <label className="block min-w-0">
            <span className="field-label">Causa</span>
            <select className="field-input h-9 text-sm"
              value={filtros.causa} onChange={e => cambiarFiltros({ causa: e.target.value })}>
              <option value="">Todas las causas</option>
              {causas.map(e => <option key={e.id} value={e.id}>{formatNumeroCausaPjn(e)} — {e.caratula}</option>)}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="field-label">Movimiento desde</span>
            <input type="date" className="field-input h-9 text-sm"
              value={filtros.desde} onChange={e => cambiarFiltros({ desde: e.target.value })} />
          </label>
          <label className="block min-w-0">
            <span className="field-label">Movimiento hasta</span>
            <input type="date" className="field-input h-9 text-sm"
              value={filtros.hasta} onChange={e => cambiarFiltros({ hasta: e.target.value })} />
          </label>
        </div>
        <div className="mt-3 pt-3 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-gray-600">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-blue-700"
                checked={filtros.ocultarInternos} onChange={e => cambiarFiltros({ ocultarInternos: e.target.checked })} />
              Ocultar movimientos internos{filtros.ocultarInternos && ` (${ocultos} oculto${ocultos !== 1 ? 's' : ''})`}
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-blue-700"
                checked={filtros.conDocumento} onChange={e => cambiarFiltros({ conDocumento: e.target.checked })} />
              Con documento
            </label>
          </div>
          <button
            type="button"
            disabled={!hayFiltros}
            onClick={() => cambiarFiltros(SIN_FILTROS)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-md border transition-colors border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            <Icon name="close" size={14} />
            Limpiar filtros
          </button>
        </div>
      </div>

      {selMode && (
        <div className="mb-4 rounded-lg border border-blue-700 bg-blue-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-800">
            <CasillaSeleccion
              marcadas={novedadesSeleccionadas.length}
              total={seleccionables.length}
              onChange={() => toggleVarias(seleccionables)}
            >
              <span className="font-semibold">Seleccionar todas ({seleccionables.length})</span>
            </CasillaSeleccion>
            <span className="text-gray-500">
              {novedadesSeleccionadas.length} seleccionada{novedadesSeleccionadas.length !== 1 ? 's' : ''}
            </span>
            {novedadesSeleccionadas.length > 0 && (
              <button type="button" onClick={limpiarSeleccion} className="text-blue-700 hover:underline">
                Cancelar selección
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={novedadesSeleccionadas.length === 0}
              onClick={() => setModalConfirmar('descartar')}>
              Descartar seleccionadas
            </Button>
            <Button variant="primary" size="sm" disabled={novedadesSeleccionadas.length === 0}
              onClick={() => setModalConfirmar('aplicar')}>
              Aplicar seleccionadas
            </Button>
          </div>
        </div>
      )}

      {alertasVisibles.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">
            Actuaciones en PJN sin cargar en SIAJ ({alertasVisibles.length})
          </p>
          <div className="space-y-3">
            {alertasVisibles.map(a => (
              <div key={a.id} className="rounded-lg border border-red-200 bg-red-50 p-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center flex-shrink-0">
                    <Icon name="warning" size={16} className="text-red-700" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-800 font-mono">
                      {a.numero_causa}
                      {a.origen_deteccion === 'Vinculados (BLG)' && (
                        <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-700">BLG</span>
                      )}
                    </p>
                    {a.origen_deteccion === 'Vinculados (BLG)' && numeroDemandaDeBlg(a.numero_causa) && (
                      <p className="text-xs text-gray-500">Demanda N° {numeroDemandaDeBlg(a.numero_causa)}</p>
                    )}
                    {a.caratula_pjn && <p className="text-sm text-gray-800">{a.caratula_pjn}</p>}
                    <p className="text-xs text-gray-400 mt-0.5">
                      {[a.juzgado, a.fuero].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Detectada el {formatFecha(a.fecha_deteccion)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-shrink-0 items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => handleDescartarAlerta(a.id)}>
                    Descartar
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => handleResolverAlerta(a.id)}>
                    Marcar como resuelta
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {lista.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white py-16 text-center">
          <Icon name="refresh" size={28} className="text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-500">
            {hayFiltros ? 'Ninguna novedad coincide con los filtros.' : 'Sin novedades pendientes de PJN.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {grupos.map(g => (
            <div key={g.key}>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                {selMode && g.items.some(n => n.estado === 'pendiente') ? (
                  <CasillaSeleccion
                    marcadas={g.items.filter(n => n.estado === 'pendiente').filter(n => seleccionados.has(n.id)).length}
                    total={g.items.filter(n => n.estado === 'pendiente').length}
                    onChange={() => toggleVarias(g.items.filter(n => n.estado === 'pendiente'))}
                  >
                    {g.items.length} {g.items.length === 1 ? 'movimiento detectado' : 'movimientos detectados'} el {formatFecha(g.fecha_deteccion)}
                  </CasillaSeleccion>
                ) : (
                  <p>{g.items.length} {g.items.length === 1 ? 'movimiento detectado' : 'movimientos detectados'} el {formatFecha(g.fecha_deteccion)}</p>
                )}
              </div>
              <div className="space-y-3">
                {g.items.map(n => (
                  <NovedadPjnCard
                    key={n.id}
                    novedad={n}
                    mostrarActuacion
                    selMode={selMode}
                    selected={seleccionados.has(n.id)}
                    onToggleSelect={toggleSelect}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      </>
      )}

      <Modal
        open={modalConfirmar === 'aplicar'}
        onClose={() => setModalConfirmar(null)}
        titulo="Aplicar novedades seleccionadas"
        size="sm"
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-800">
            Vas a aplicar <strong>{novedadesSeleccionadas.length}</strong> novedad{novedadesSeleccionadas.length !== 1 ? 'es' : ''} a{' '}
            <strong>{expedientesImpactados}</strong> expediente{expedientesImpactados !== 1 ? 's' : ''} distinto{expedientesImpactados !== 1 ? 's' : ''}.
          </p>
          <ul className="rounded-lg bg-gray-100 px-3 py-2 text-xs text-gray-600">
            {Object.entries(porTipo).sort((a, b) => b[1] - a[1]).map(([tipo, cantidad]) => (
              <li key={tipo} className="flex justify-between gap-3">
                <span>{tipo}</span><strong>{cantidad}</strong>
              </li>
            ))}
          </ul>
          <p className="text-xs text-gray-400">
            En modo selección no hay edición individual — cada novedad se aplica con su texto tal cual lo expone el PJN.
          </p>
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="secondary" size="sm" onClick={() => setModalConfirmar(null)}>Cancelar</Button>
            <Button variant="primary" size="sm" onClick={handleConfirmarAplicarSeleccionadas}>Aplicar</Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={modalConfirmar === 'descartar'}
        onClose={() => setModalConfirmar(null)}
        titulo="Descartar novedades seleccionadas"
        size="sm"
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-800">
            Vas a descartar <strong>{novedadesSeleccionadas.length}</strong> novedad{novedadesSeleccionadas.length !== 1 ? 'es' : ''} de{' '}
            <strong>{expedientesImpactados}</strong> expediente{expedientesImpactados !== 1 ? 's' : ''} distinto{expedientesImpactados !== 1 ? 's' : ''}.
          </p>
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="secondary" size="sm" onClick={() => setModalConfirmar(null)}>Cancelar</Button>
            <Button variant="primary" size="sm" onClick={handleConfirmarDescartarSeleccionadas}>Descartar</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
