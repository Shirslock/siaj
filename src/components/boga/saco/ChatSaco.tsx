import { useEffect, useMemo, useRef, useState } from 'react'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, type UIMessage } from 'ai'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  PaperAirplaneIcon, ClipboardDocumentIcon, ArrowPathIcon, HandThumbUpIcon, HandThumbDownIcon,
  QuestionMarkCircleIcon, CheckIcon, ArrowDownIcon,
} from '@heroicons/react/24/outline'
import { HandThumbUpIcon as HandThumbUpSolid, HandThumbDownIcon as HandThumbDownSolid } from '@heroicons/react/24/solid'
import bogaAvatar from '../../../assets/boga-avatar.jpg'

interface Props {
  nombreUsuario: string
  /** Contexto ya filtrado por los Filtros; se envía con cada consulta. */
  contexto: string
  mensajesIniciales?: UIMessage[]
  onMensajesChange?: (mensajes: UIMessage[]) => void
  onAbrirAyuda: () => void
}

type Valoracion = { voto: 'util' | 'no_util'; comentario: string }

const MARKDOWN: Components = {
  p:          ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
  h1:         ({ children }) => <h1 className="text-[16px] font-semibold text-[#101828] mt-3 mb-1.5">{children}</h1>,
  h2:         ({ children }) => <h2 className="text-[15px] font-semibold text-[#101828] mt-3 mb-1.5">{children}</h2>,
  h3:         ({ children }) => <h3 className="text-[14px] font-semibold text-[#101828] mt-3 mb-1.5">{children}</h3>,
  strong:     ({ children }) => <strong className="font-semibold text-[#101828]">{children}</strong>,
  ul:         ({ children }) => <ul className="list-disc pl-5 mb-3 space-y-1">{children}</ul>,
  ol:         ({ children }) => <ol className="list-decimal pl-5 mb-3 space-y-1">{children}</ol>,
  li:         ({ children }) => <li>{children}</li>,
  a:          ({ children, href }) => <a href={href} target="_blank" rel="noreferrer" className="text-[#159DC5] underline font-medium">{children}</a>,
  code:       ({ children }) => <code className="bg-gray-100 rounded px-1 py-0.5 text-[12px] font-mono">{children}</code>,
  blockquote: ({ children }) => <blockquote className="border-l-2 border-[#159DC5]/40 pl-3 text-gray-500">{children}</blockquote>,
  table:      ({ children }) => <div className="overflow-x-auto mb-3"><table className="text-[12.5px] border-collapse">{children}</table></div>,
  th:         ({ children }) => <th className="bg-[#eef6f9] border border-[#d9e3e8] px-2 py-1 text-left font-semibold">{children}</th>,
  td:         ({ children }) => <td className="border border-[#d9e3e8] px-2 py-1">{children}</td>,
}

function textoDe(m: UIMessage): string {
  return m.parts.filter(p => p.type === 'text').map(p => p.text).join('')
}

export function ChatSaco({ nombreUsuario, contexto, mensajesIniciales, onMensajesChange, onAbrirAyuda }: Props) {
  const [input, setInput] = useState('')
  const [copiado, setCopiado] = useState<string | null>(null)
  const [valoraciones, setValoraciones] = useState<Record<string, Valoracion>>({})
  const [comentando, setComentando] = useState<{ id: string; voto: Valoracion['voto']; texto: string } | null>(null)
  const [mostrarIrAlFinal, setMostrarIrAlFinal] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const { messages, sendMessage, regenerate, status, error } = useChat({
    transport: new DefaultChatTransport({ api: '/api/chat' }),
    messages: mensajesIniciales && mensajesIniciales.length > 0 ? mensajesIniciales : [],
  })

  const cargando = status === 'submitted' || status === 'streaming'
  const sinMensajes = messages.length === 0
  const body = useMemo(() => ({ expedienteContext: contexto, modo: 'saco' as const }), [contexto])
  const agenteApagado = error?.message?.includes('agent_disabled') ?? false

  // Persistencia del historial (el padre no memoiza el callback: va por ref para evitar loops).
  const onChangeRef = useRef(onMensajesChange)
  onChangeRef.current = onMensajesChange
  useEffect(() => {
    if (messages.length > 0) onChangeRef.current?.(messages)
  }, [messages])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, status])

  function enviar(texto: string) {
    const t = texto.trim()
    if (!t || cargando) return
    setInput('')
    sendMessage({ text: t }, { body })
  }

  async function copiar(m: UIMessage) {
    try {
      await navigator.clipboard.writeText(textoDe(m))
      setCopiado(m.id)
      setTimeout(() => setCopiado(null), 1500)
    } catch { /* portapapeles no disponible */ }
  }

  function votar(id: string, voto: Valoracion['voto']) {
    setComentando({ id, voto, texto: valoraciones[id]?.comentario ?? '' })
  }

  function guardarValoracion() {
    if (!comentando) return
    setValoraciones(v => ({ ...v, [comentando.id]: { voto: comentando.voto, comentario: comentando.texto.trim() } }))
    setComentando(null)
  }

  const composer = (
    <form
      onSubmit={e => { e.preventDefault(); enviar(input) }}
      className="relative w-full max-w-[850px] mx-auto rounded-2xl border border-[#d9e3e8] bg-white shadow-sm"
    >
      <textarea
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(input) } }}
        placeholder="Escribe tu consulta..."
        rows={2}
        disabled={cargando}
        className="w-full resize-none bg-transparent px-4 pt-3 pb-9 text-[15px] text-[#101828] placeholder:text-gray-400 focus:outline-none rounded-2xl"
      />
      <button
        type="submit"
        disabled={cargando || !input.trim()}
        title="Enviar mensaje"
        className="absolute right-3 bottom-3 w-8 h-8 rounded-full bg-[#159DC5] text-white flex items-center justify-center disabled:opacity-40 hover:bg-[#1288ad] transition-colors"
      >
        <PaperAirplaneIcon className="w-4 h-4" />
      </button>
    </form>
  )

  if (agenteApagado) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-gray-500">
        El asistente IA está desactivado temporalmente.
      </div>
    )
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col relative">
      {sinMensajes ? (
        <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6">
          <div className="text-center">
            <h2 className="text-[26px] font-semibold text-[#159DC5]">¡Hola, {nombreUsuario}!</h2>
            <p className="text-[24px] font-semibold text-[#101828]">¿En qué puedo ayudarte hoy?</p>
            <button
              type="button"
              onClick={onAbrirAyuda}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#159DC5]/40 text-[#159DC5] px-3 py-1.5 text-[13px] hover:bg-[#e3f3f8] transition-colors"
            >
              <QuestionMarkCircleIcon className="w-4 h-4" />
              ¿Cómo usar el asistente?
            </button>
          </div>
          {composer}
        </div>
      ) : (
        <>
          <div
            ref={scrollRef}
            onScroll={e => {
              const el = e.currentTarget
              setMostrarIrAlFinal(el.scrollHeight - el.scrollTop - el.clientHeight > 120)
            }}
            className="flex-1 min-h-0 overflow-y-auto px-6 py-4"
          >
            <div className="max-w-[850px] mx-auto space-y-5">
              {messages.map(m => {
                const val = valoraciones[m.id]
                if (m.role === 'user') {
                  return (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[80%] rounded-2xl bg-[#159DC5] text-white px-4 py-2.5 text-[15px] whitespace-pre-wrap">
                        {textoDe(m)}
                      </div>
                    </div>
                  )
                }
                return (
                  <div key={m.id} className="flex gap-3">
                    <img src={bogaAvatar} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <div className="rounded-2xl border border-[#e4edf1] bg-white px-5 py-4 text-[15px] leading-relaxed text-[#101828]">
                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN}>{textoDe(m)}</ReactMarkdown>
                      </div>
                      <div className="flex items-center gap-1 mt-1.5 text-gray-400">
                        <button type="button" title="Copiar" onClick={() => copiar(m)} className="p-1.5 rounded hover:bg-gray-100 hover:text-gray-600">
                          {copiado === m.id ? <CheckIcon className="w-4 h-4 text-green-600" /> : <ClipboardDocumentIcon className="w-4 h-4" />}
                        </button>
                        <button
                          type="button" title="Regenerar" disabled={cargando}
                          onClick={() => regenerate({ messageId: m.id, body })}
                          className="p-1.5 rounded hover:bg-gray-100 hover:text-gray-600 disabled:opacity-40"
                        >
                          <ArrowPathIcon className="w-4 h-4" />
                        </button>
                        <button type="button" title="Respuesta útil" onClick={() => votar(m.id, 'util')} className="p-1.5 rounded hover:bg-gray-100 hover:text-gray-600">
                          {val?.voto === 'util' ? <HandThumbUpSolid className="w-4 h-4 text-[#159DC5]" /> : <HandThumbUpIcon className="w-4 h-4" />}
                        </button>
                        <button type="button" title="Respuesta no útil" onClick={() => votar(m.id, 'no_util')} className="p-1.5 rounded hover:bg-gray-100 hover:text-gray-600">
                          {val?.voto === 'no_util' ? <HandThumbDownSolid className="w-4 h-4 text-red-600" /> : <HandThumbDownIcon className="w-4 h-4" />}
                        </button>
                      </div>

                      {comentando?.id === m.id && (
                        <div className="mt-2 rounded-xl border border-[#d9e3e8] bg-white p-3 max-w-md">
                          <p className="text-[13px] font-medium text-gray-800 mb-1.5">
                            {comentando.voto === 'util' ? '¿Qué estuvo bien?' : '¿Qué estuvo mal?'}
                            <span className="font-normal text-gray-400"> (opcional)</span>
                          </p>
                          <textarea
                            value={comentando.texto}
                            onChange={e => setComentando({ ...comentando, texto: e.target.value })}
                            rows={3}
                            placeholder={comentando.voto === 'util'
                              ? 'Contanos qué te sirvió.'
                              : 'Contanos qué falló y, si lo sabés, cuál era la respuesta correcta o dónde estaba.'}
                            className="w-full rounded-lg border border-[#d9e3e8] px-2.5 py-1.5 text-[13px] focus:outline-none focus:border-[#159DC5]"
                          />
                          <div className="flex justify-end gap-2 mt-2">
                            <button type="button" onClick={() => setComentando(null)} className="px-3 py-1 text-[12px] text-gray-500 hover:bg-gray-100 rounded-lg">Cancelar</button>
                            <button type="button" onClick={guardarValoracion} className="px-3 py-1 text-[12px] bg-[#159DC5] text-white rounded-lg hover:bg-[#1288ad]">Enviar feedback</button>
                          </div>
                        </div>
                      )}
                      {val && comentando?.id !== m.id && (
                        <p className="text-[11px] text-gray-400 mt-1">Gracias por tu feedback.</p>
                      )}
                    </div>
                  </div>
                )
              })}

              {status === 'submitted' && (
                <div className="flex gap-3">
                  <img src={bogaAvatar} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                  <div className="rounded-2xl border border-[#e4edf1] bg-white px-4 py-3 text-[14px] text-gray-400">Buscando en los documentos…</div>
                </div>
              )}
              {error && (
                <p className="text-center text-xs text-red-700">Ocurrió un error al consultar al asistente. Probá de nuevo.</p>
              )}
            </div>
          </div>

          {mostrarIrAlFinal && (
            <button
              type="button" title="Ir al final"
              onClick={() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })}
              className="absolute left-1/2 -translate-x-1/2 bottom-[118px] w-8 h-8 rounded-full bg-white border border-[#d9e3e8] shadow flex items-center justify-center text-gray-600 hover:bg-gray-50"
            >
              <ArrowDownIcon className="w-4 h-4" />
            </button>
          )}

          <div className="px-6 pb-4 pt-2 flex-shrink-0">{composer}</div>
        </>
      )}
    </div>
  )
}
