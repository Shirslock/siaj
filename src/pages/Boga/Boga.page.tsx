import { useMemo, useState } from 'react'
import type { UIMessage } from 'ai'
import { FunnelIcon, PlusIcon, QuestionMarkCircleIcon, TrashIcon } from '@heroicons/react/24/outline'
import { useExpedientesStore } from '../../store/expedientes.store'
import { useBogaHistorialStore, aMensajesGuardados, aUIMessages } from '../../store/bogaHistorial.store'
import { useUIStore } from '../../store/ui.store'
import { ChatSaco } from '../../components/boga/saco/ChatSaco'
import { FiltrosSacoPanel } from '../../components/boga/saco/FiltrosSaco'
import { AyudaSaco } from '../../components/boga/saco/AyudaSaco'
import {
  FILTROS_VACIOS, aplicarFiltros, causasSaco, construirContextoSaco, filtrosActivos, opcionesFiltros,
  type FiltrosSaco,
} from '../../utils/corpusSaco'
import bogaAvatar from '../../assets/boga-avatar.jpg'

// Módulo "Chat con Boga" — réplica del chat del Asistente SACO de Taligent (Asistente IA, SPEC-IA):
// historial a la izquierda, panel de Filtros (11 campos), chat con feedback y ayuda.
// Las respuestas salen de /api/chat en modo "saco", con un corpus simulado armado desde las
// actuaciones del prototipo en alcance (ver utils/corpusSaco.ts). No hay RAG real.
const SCOPE = 'global'

function formatFechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export default function BogaPage() {
  const expedientes = useExpedientesStore(s => s.expedientes)
  const usuarioActivo = useUIStore(s => s.usuarioActivo)
  const conversacionesGuardadas = useBogaHistorialStore(s => s.conversaciones)
  const crearConversacion = useBogaHistorialStore(s => s.crearConversacion)
  const actualizarMensajes = useBogaHistorialStore(s => s.actualizarMensajes)
  const eliminarConversacion = useBogaHistorialStore(s => s.eliminarConversacion)

  const [conversacionActivaId, setConversacionActivaId] = useState<string | null>(null)
  const [filtros, setFiltros] = useState<FiltrosSaco>(FILTROS_VACIOS)
  const [mostrarFiltros, setMostrarFiltros] = useState(false)
  const [ayudaAbierta, setAyudaAbierta] = useState(false)

  const conversaciones = useMemo(
    () => conversacionesGuardadas
      .filter(c => c.scope === SCOPE)
      .sort((a, b) => b.fechaActualizacion.localeCompare(a.fechaActualizacion)),
    [conversacionesGuardadas],
  )
  const conversacionActiva = conversaciones.find(c => c.id === conversacionActivaId) ?? null

  const causas = useMemo(() => causasSaco(expedientes), [expedientes])
  const opciones = useMemo(() => opcionesFiltros(causas), [causas])
  const contexto = useMemo(() => construirContextoSaco(causas, filtros), [causas, filtros])
  const cantFiltradas = useMemo(() => aplicarFiltros(causas, filtros).length, [causas, filtros])
  const nFiltros = filtrosActivos(filtros)

  function handleMensajesChange(mensajes: UIMessage[]) {
    let id = conversacionActivaId
    if (!id) {
      id = crearConversacion(SCOPE).id
      setConversacionActivaId(id)
    }
    actualizarMensajes(id, aMensajesGuardados(mensajes))
  }

  function handleEliminar(id: string) {
    eliminarConversacion(id)
    if (conversacionActivaId === id) setConversacionActivaId(null)
  }

  return (
    <div className="p-6 h-[calc(100vh-80px)]">
      <div className="h-full flex rounded-lg border border-[#e4edf1] overflow-hidden bg-[#F8FBFC] shadow-card">
        <aside className="w-72 flex-shrink-0 bg-white border-r border-[#e4edf1] flex flex-col">
          <div className="p-4 flex items-center gap-3">
            <img src={bogaAvatar} alt="Boga" className="w-10 h-10 rounded-xl object-cover" />
            <div>
              <p className="text-[15px] font-semibold text-[#101828] leading-tight">Boga</p>
              <p className="text-[12px] text-gray-500">Asistente jurídico</p>
            </div>
          </div>

          <div className="px-4 pb-3">
            <button
              type="button"
              onClick={() => setConversacionActivaId(null)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#159DC5] text-[#159DC5] text-[14px] font-medium hover:bg-[#e3f3f8] transition-colors"
            >
              <PlusIcon className="w-4 h-4" />
              Nueva conversación
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-3">
            {conversaciones.length === 0 ? (
              <p className="text-xs text-gray-400 text-center px-3 py-6">Todavía no tenés conversaciones guardadas.</p>
            ) : (
              <>
                <p className="px-2 pt-2 pb-1 text-[12px] font-semibold text-gray-500">Antes</p>
                {conversaciones.map(c => (
                  <div
                    key={c.id}
                    onClick={() => setConversacionActivaId(c.id)}
                    className={`group flex items-center gap-1 rounded-lg px-2 py-2 cursor-pointer transition-colors border-l-2 ${
                      c.id === conversacionActivaId ? 'bg-[#e3f3f8] border-[#159DC5]' : 'border-transparent hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-[13.5px] text-[#101828] truncate">{c.titulo}</p>
                      <p className="text-[10px] text-gray-400">{formatFechaHora(c.fechaActualizacion)}</p>
                    </div>
                    <button
                      type="button"
                      title="Borrar conversación"
                      onClick={e => { e.stopPropagation(); handleEliminar(c.id) }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-white transition-opacity"
                    >
                      <TrashIcon className="w-3.5 h-3.5 text-red-700" />
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        </aside>

        <section className="flex-1 min-w-0 flex flex-col">
          <header className="flex items-center justify-between px-4 py-2.5 border-b border-[#e4edf1] flex-shrink-0">
            <button
              type="button"
              onClick={() => setMostrarFiltros(v => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] transition-colors ${
                mostrarFiltros || nFiltros > 0
                  ? 'bg-[#e3f3f8] border-[#159DC5]/30 text-[#159DC5]'
                  : 'border-[#d9e3e8] text-gray-600 hover:bg-gray-50'
              }`}
            >
              <FunnelIcon className="w-4 h-4" />
              Filtros{nFiltros > 0 ? ` (${nFiltros})` : ''}
            </button>
            <div className="flex items-center gap-3 text-[12px] text-gray-500">
              {nFiltros > 0 && <span>{cantFiltradas} {cantFiltradas === 1 ? 'causa cumple' : 'causas cumplen'} los filtros</span>}
              <button
                type="button"
                onClick={() => setAyudaAbierta(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#159DC5]/40 text-[#159DC5] px-3 py-1 hover:bg-[#e3f3f8] transition-colors"
              >
                <QuestionMarkCircleIcon className="w-4 h-4" />
                ¿Cómo usar el asistente?
              </button>
            </div>
          </header>

          {mostrarFiltros && <div className="pt-3 flex-shrink-0"><FiltrosSacoPanel filtros={filtros} opciones={opciones} onChange={setFiltros} /></div>}

          <ChatSaco
            key={conversacionActivaId ?? 'nueva'}
            nombreUsuario={usuarioActivo?.nombre ?? 'Usuario'}
            contexto={contexto}
            mensajesIniciales={conversacionActiva ? aUIMessages(conversacionActiva.mensajes) : undefined}
            onMensajesChange={handleMensajesChange}
            onAbrirAyuda={() => setAyudaAbierta(true)}
          />
        </section>
      </div>

      <AyudaSaco open={ayudaAbierta} onClose={() => setAyudaAbierta(false)} />
    </div>
  )
}
