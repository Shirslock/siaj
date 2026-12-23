import type { Expediente, Documento, EstadoIngesta, IngestaIA } from '../../../types'
import { formatFecha } from '../../../utils/format'
import Icon from '../../../components/ui/Icon'
import { useExpedientesStore } from '../../../store/expedientes.store'
import { useUIStore } from '../../../store/ui.store'
import { Modal } from '../../../components/ui/Modal'
import { useMemo, useState } from 'react'
import { toast } from 'react-toastify'
import { adjuntosDeActividad } from '../../../utils/validarAdjuntos'
import {
  AdjuntosCatalogados, BloqueCatalogacion, detalleArchivo, useClasesDocumento,
} from '../../../components/ui/CatalogarDocumento'
import {
  conClase, destinoDeClase, destinoEfectivo, erroresDe, esPdf, validarCatalogacion, vaALaIA,
  type ArchivoCatalogado, type ContextoCatalogacion,
} from '../../../utils/catalogacion'
import {
  aplicarCatalogacion, contextoCatalogacion, registrarAdjuntos, reintentarIngesta,
} from '../../../utils/ingestaIA'
import { colorDestino, ORIGEN_LABEL, OPCIONES_INGESTA } from '../../../data/clasesDocumento'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

interface Props { exp: Expediente }

// ── Estado de ingesta (SPEC-IA-03 §5) ────────────────────────────────────────

const ESTADO_CHIP: Record<EstadoIngesta, { label: string; cls: string }> = {
  EN_ESPERA_CAUSA: { label: 'En espera de causa', cls: 'bg-amber-100 text-amber-800' },
  PENDIENTE:  { label: 'Pendiente',  cls: 'bg-gray-200 text-gray-700' },
  PROCESANDO: { label: 'Procesando', cls: 'bg-blue-100 text-blue-700' },
  DISPONIBLE: { label: 'Disponible', cls: 'bg-green-100 text-green-700' },
  ERROR:      { label: 'Error',      cls: 'bg-red-100 text-red-700' },
  NO_APLICA:  { label: 'No aplica',  cls: 'bg-gray-100 text-gray-400' },
}

/** Fila de la tabla: un Documento real o un adjunto legado de una actividad (sin catalogar). */
interface Fila {
  doc: Documento
  legado?: { actividadId?: string; actividadIdx: number }
}

function SortableDocRow({
  fila, conIA, claseLabel, puedeEditar, onEliminar, onEditar, onReintentar,
}: {
  fila: Fila
  conIA: boolean
  claseLabel: string | null
  puedeEditar: boolean
  onEliminar: () => void
  onEditar: () => void
  onReintentar: () => void
}) {
  const { doc } = fila
  const sortable = useSortable({ id: doc.id, disabled: !!fila.legado })
  const style = {
    transform: CSS.Transform.toString(sortable.transform),
    transition: sortable.transition,
    opacity: sortable.isDragging ? 0.5 : 1,
    zIndex: sortable.isDragging ? 999 : 'auto' as const,
  }
  const estado = doc.estado_ingesta ?? 'NO_APLICA'
  const chip = ESTADO_CHIP[estado]
  const eliminado = !!doc.eliminado

  return (
    <tr
      ref={sortable.setNodeRef}
      style={style}
      className={`border-b border-gray-100 last:border-0 bg-white${sortable.isDragging ? ' shadow-lg' : ''}${eliminado ? ' opacity-60' : ''}`}
    >
      <td className="w-8 py-2.5 pr-2 select-none">
        {!fila.legado && (
          <button
            {...sortable.attributes}
            {...sortable.listeners}
            className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 transition-colors touch-none flex items-center justify-center"
            aria-label="Reordenar"
          >
            <Icon name="drag_indicator" size={16} />
          </button>
        )}
      </td>
      <td className="py-2.5 pr-3">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name={doc.icon} size={20} className={doc.tipo === 'PDF' ? 'text-red-500' : doc.color} />
          <div className="min-w-0">
            <span className={`text-sm text-gray-800 block truncate max-w-[260px] ${eliminado ? 'line-through' : ''}`} title={doc.nombre}>
              {doc.nombre}
            </span>
            <span className="text-[10px] text-gray-400">
              {[doc.tipo, doc.paginas != null ? `${doc.paginas} págs` : null, doc.size, formatFecha(doc.fecha)].filter(Boolean).join(' · ')}
            </span>
          </div>
        </div>
      </td>
      <td className="py-2.5 pr-3 text-sm text-gray-700">
        {claseLabel ?? (
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 whitespace-nowrap">
            Sin catalogar
          </span>
        )}
      </td>
      <td className="py-2.5 pr-3 text-xs text-gray-600">
        {doc.origen_label ?? (doc.origen ? ORIGEN_LABEL[doc.origen] : '—')}
      </td>
      {conIA && (
        <td className={`py-2.5 pr-3 text-xs font-semibold whitespace-nowrap ${colorDestino(doc.ingesta_ia)}`}>
          {OPCIONES_INGESTA.find(o => o.value === doc.ingesta_ia)?.corto ?? '—'}
        </td>
      )}
      {conIA && (
        <td className="py-2.5 pr-3 whitespace-nowrap">
          {eliminado ? (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-200 text-gray-600">Eliminado</span>
          ) : (
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${chip.cls}`}
              title={estado === 'ERROR' ? doc.ingesta_error ?? undefined : undefined}
            >
              {chip.label}
            </span>
          )}
        </td>
      )}
      <td className="py-2.5">
        <div className="flex items-center gap-2 justify-end">
          {puedeEditar && !eliminado && estado === 'ERROR' && (
            <button onClick={onReintentar} title="Reintentar" className="text-gray-500 hover:text-blue-700 transition-colors">
              <Icon name="refresh" size={16} />
            </button>
          )}
          {puedeEditar && !eliminado && (
            <button onClick={onEditar} title="Editar catalogación" className="text-gray-500 hover:text-blue-700 transition-colors">
              <Icon name="edit" size={16} />
            </button>
          )}
          <button
            disabled
            title="Descarga no disponible en esta versión"
            className="text-gray-400 cursor-not-allowed opacity-60"
          >
            <Icon name="download" size={16} />
          </button>
          {!fila.legado && !eliminado && (
            <button onClick={onEliminar} title="Eliminar" className="text-gray-400 hover:text-red-600 transition-colors">
              <Icon name="delete" size={16} />
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}

// ── Modal "Editar catalogación" ──────────────────────────────────────────────

function pseudoArchivo(doc: Documento, clase: string | null, ingesta: IngestaIA | null): ArchivoCatalogado {
  const file = { name: doc.nombre.includes('.') ? doc.nombre : `${doc.nombre}.${doc.tipo.toLowerCase()}`, size: 0, type: '' } as File
  return {
    key: doc.id, file, clase, ingesta,
    paginas: doc.paginas ?? null,
    paginasEstado: doc.paginas != null ? 'ok' : esPdf(file) ? 'no_verificable' : 'no_pdf',
  }
}

// ── Solapa ───────────────────────────────────────────────────────────────────

export function DocumentosTab({ exp }: Props) {
  const { eliminarDocumento, reordenarDocumentos, registrarDocumentos } = useExpedientesStore()
  const { usuarioActivo } = useUIStore()
  const clases = useClasesDocumento()
  const ctxBase: ContextoCatalogacion = contextoCatalogacion(exp, 'DOCUMENTOS', null)
  const conIA = !!(ctxBase.grupo || ctxBase.antecedente)
  // D2 / §5: Mesa SACO solo ve. El resto de los roles que editan la actuación, sí.
  const puedeEditar = !usuarioActivo?.roles?.includes('adm_mesa') && usuarioActivo?.rolBD !== 'adm_mesa'

  const [confirmarEliminar, setConfirmarEliminar] = useState<string | null>(null)
  const [modalSubir, setModalSubir] = useState(false)
  const [subiendo, setSubiendo] = useState<ArchivoCatalogado[]>([])
  const [errSubir, setErrSubir] = useState(false)
  const [editando, setEditando] = useState<Fila | null>(null)
  const [formEdit, setFormEdit] = useState<{ clase: string | null; ingesta: IngestaIA | null; manual: boolean }>({ clase: null, ingesta: null, manual: false })
  const [errEdit, setErrEdit] = useState(false)
  const [confirmarBaja, setConfirmarBaja] = useState(false)
  const [filtroClase, setFiltroClase] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('')
  const [soloSinCatalogar, setSoloSinCatalogar] = useState(false)

  // Documentos reales + adjuntos legados de actividades que nunca crearon Documento.
  const filas: Fila[] = useMemo(() => {
    const reales: Fila[] = exp.documentos.map(doc => ({ doc }))
    const legados: Fila[] = []
    exp.timeline.forEach((act, idx) => {
      if (act.eliminado) return
      adjuntosDeActividad(act).filter(a => !a.documento_id).forEach((a, j) => {
        const ext = (a.nombre.split('.').pop() ?? 'FILE').toUpperCase()
        legados.push({
          legado: { actividadId: act.id, actividadIdx: idx },
          doc: {
            id: `LEG_${act.id ?? idx}_${j}`,
            nombre: a.nombre, tipo: ext, fecha: act.fecha, size: a.size,
            icon: ext === 'PDF' ? 'picture_as_pdf' : 'attach_file', color: 'text-gray-500',
            clase_documento: null, ingesta_ia: null, estado_ingesta: 'NO_APLICA',
            origen: 'ACTIVIDAD', origen_id: act.id ?? null, origen_label: `Actividad: ${act.titulo}`,
          },
        })
      })
    })
    return [...reales, ...legados]
  }, [exp.documentos, exp.timeline])

  const claseLabel = (id: string | null | undefined) => (id ? clases.find(c => c.id === id)?.label ?? id : null)

  const visibles = filas.filter(({ doc }) => {
    if (soloSinCatalogar && doc.clase_documento) return false
    if (filtroClase && doc.clase_documento !== filtroClase) return false
    if (filtroEstado) {
      const est = doc.eliminado ? 'ELIMINADO' : doc.estado_ingesta ?? 'NO_APLICA'
      if (est !== filtroEstado) return false
    }
    return true
  })

  const activos = filas.filter(f => !f.doc.eliminado)
  const resumen = {
    total: activos.length,
    lee: activos.filter(f => f.doc.ingesta_ia === 'INDEXAR').length,
    listados: activos.filter(f => f.doc.ingesta_ia === 'SOLO_LISTAR').length,
    error: activos.filter(f => f.doc.estado_ingesta === 'ERROR').length,
    sinCatalogar: activos.filter(f => !f.doc.clase_documento).length,
  }

  const docAEliminar = exp.documentos.find(d => d.id === confirmarEliminar)

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const docs = exp.documentos
    const oldIdx = docs.findIndex(d => d.id === active.id)
    const newIdx = docs.findIndex(d => d.id === over.id)
    if (oldIdx === -1 || newIdx === -1) return
    reordenarDocumentos(exp.id, arrayMove(docs, oldIdx, newIdx).map(d => d.id))
  }

  // ── Subir ──
  function confirmarSubida() {
    if (subiendo.length === 0) return
    const err = validarCatalogacion(subiendo, ctxBase, clases)
    if (err) { setErrSubir(true); toast.error(err, { autoClose: 6000 }); return }
    registrarAdjuntos(exp.id, subiendo, ctxBase, null, 'Documentos')
    toast.success(subiendo.length === 1 ? 'Documento subido.' : `${subiendo.length} documentos subidos.`)
    cerrarSubida()
  }
  function cerrarSubida() { setModalSubir(false); setSubiendo([]); setErrSubir(false) }

  // ── Editar catalogación ──
  function abrirEdicion(f: Fila) {
    setEditando(f)
    const clase = f.doc.clase_documento ?? null
    setFormEdit({ clase, ingesta: destinoDeClase(clases, clase, ctxBase), manual: false })
    setErrEdit(false)
  }
  const itemEdit = editando ? pseudoArchivo(editando.doc, formEdit.clase, formEdit.ingesta) : null

  function guardarEdicion(confirmado = false) {
    if (!editando || !itemEdit) return
    const err = validarCatalogacion([itemEdit], ctxBase, clases)
    if (err) { setErrEdit(true); toast.error(err, { autoClose: 6000 }); return }
    const { doc } = editando
    const destino = destinoEfectivo(itemEdit, ctxBase, clases)
    const dejaDeEnviar = conIA && vaALaIA(doc.ingesta_ia) && doc.estado_ingesta !== 'NO_APLICA' && !vaALaIA(destino)
    if (dejaDeEnviar && !confirmado) { setConfirmarBaja(true); return }

    if (editando.legado) {
      // El adjunto legado pasa a ser un Documento catalogado.
      const nuevo: Documento = {
        ...doc, id: `DOC_${Date.now()}`, estado_ingesta: 'NO_APLICA', ingesta_ia: null,
        clase_documento: formEdit.clase, paginas: doc.paginas ?? null, saco_document_id: null,
      }
      registrarDocumentos(exp.id, [nuevo])
      aplicarCatalogacion(exp.id, nuevo, formEdit.clase, destino, conIA, !!ctxBase.esperaCausa)
      // La actividad queda apuntando al Documento creado.
      const store = useExpedientesStore.getState()
      const act = store.expedientes.find(e => e.id === exp.id)?.timeline[editando.legado.actividadIdx]
      if (act) {
        const adjuntos = adjuntosDeActividad(act).map(a =>
          a.nombre === doc.nombre && !a.documento_id ? { ...a, documento_id: nuevo.id } : a)
        useExpedientesStore.setState(s => ({
          expedientes: s.expedientes.map(e => e.id !== exp.id ? e : {
            ...e, timeline: e.timeline.map((x, i) => i === editando.legado!.actividadIdx ? { ...x, adjuntos } : x),
          }),
          expedienteActivo: s.expedienteActivo?.id === exp.id ? {
            ...s.expedienteActivo, timeline: s.expedienteActivo.timeline.map((x, i) => i === editando.legado!.actividadIdx ? { ...x, adjuntos } : x),
          } : s.expedienteActivo,
        }))
      }
    } else {
      aplicarCatalogacion(exp.id, doc, formEdit.clase, destino, conIA, !!ctxBase.esperaCausa)
    }
    toast.success('Catalogación actualizada.')
    setConfirmarBaja(false)
    setEditando(null)
  }

  const hayFiltros = !!(filtroClase || filtroEstado || soloSinCatalogar)

  return (
    <section className="bg-white border border-gray-200 rounded-lg p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-700">
          Documentos <span className="ml-1 text-sm font-normal text-gray-400">({filas.length})</span>
        </h2>
        {puedeEditar && (
          <button
            className="flex items-center gap-1 text-xs bg-blue-700 text-white rounded-md px-2.5 py-1.5 hover:bg-blue-800 transition-colors"
            onClick={() => setModalSubir(true)}
          >
            <Icon name="upload_file" size={14} />
            Subir documento
          </button>
        )}
      </div>

      {conIA && filas.length > 0 && (
        <div className="mb-3 px-3 py-2 rounded-md bg-blue-50 border border-blue-100 text-xs text-blue-900 flex items-center gap-2 flex-wrap">
          <Icon name="smart_toy" size={14} />
          <span>
            {resumen.total} documento{resumen.total === 1 ? '' : 's'} · {resumen.lee} los lee la IA · {resumen.listados} solo listado{resumen.listados === 1 ? '' : 's'}
            {resumen.error > 0 && <> · <span className="text-red-700 font-semibold">{resumen.error} con error</span></>}
            {resumen.sinCatalogar > 0 && <> · {resumen.sinCatalogar} sin catalogar</>}
          </span>
        </div>
      )}

      {filas.length > 0 && (
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <select className="field-input text-xs py-1 w-56" value={filtroClase} onChange={e => setFiltroClase(e.target.value)}>
            <option value="">Todas las clases</option>
            {clases.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          {conIA && (
            <select className="field-input text-xs py-1 w-40" value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}>
              <option value="">Todos los estados</option>
              {(Object.keys(ESTADO_CHIP) as EstadoIngesta[]).map(k => <option key={k} value={k}>{ESTADO_CHIP[k].label}</option>)}
              <option value="ELIMINADO">Eliminado</option>
            </select>
          )}
          <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
            <input type="checkbox" checked={soloSinCatalogar} onChange={e => setSoloSinCatalogar(e.target.checked)} />
            Sin catalogar
          </label>
          {hayFiltros && (
            <button className="text-xs text-gray-500 hover:text-gray-800 ml-1" onClick={() => { setFiltroClase(''); setFiltroEstado(''); setSoloSinCatalogar(false) }}>
              Limpiar filtros
            </button>
          )}
        </div>
      )}

      {filas.length === 0 ? (
        <div className="text-center text-sm text-gray-400 py-8">No hay documentos adjuntos.</div>
      ) : visibles.length === 0 ? (
        <div className="text-center text-sm text-gray-400 py-8">No hay documentos que coincidan con los filtros.</div>
      ) : (
        <div className="overflow-x-auto">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="w-8" />
                  {['Archivo', 'Clase', 'Origen', ...(conIA ? ['Asistente IA', 'Estado'] : []), ''].map(col => (
                    <th key={col} className="text-left pb-2 pr-3 text-xs font-semibold uppercase text-gray-500 whitespace-nowrap">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <SortableContext items={visibles.map(f => f.doc.id)} strategy={verticalListSortingStrategy}>
                  {visibles.map(f => (
                    <SortableDocRow
                      key={f.doc.id}
                      fila={f}
                      conIA={conIA}
                      claseLabel={claseLabel(f.doc.clase_documento)}
                      puedeEditar={puedeEditar}
                      onEliminar={() => setConfirmarEliminar(f.doc.id)}
                      onEditar={() => abrirEdicion(f)}
                      onReintentar={() => { reintentarIngesta(exp.id, f.doc); toast.info('Se reintenta el envío al Asistente IA.') }}
                    />
                  ))}
                </SortableContext>
              </tbody>
            </table>
          </DndContext>
        </div>
      )}

      {/* ── Modal: subir documentos ── */}
      <Modal
        open={modalSubir}
        onClose={cerrarSubida}
        titulo="Subir documentos"
        size="md"
        footer={
          <>
            <button onClick={cerrarSubida} className="px-4 py-2 text-sm rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50">Cancelar</button>
            <button
              onClick={confirmarSubida}
              disabled={subiendo.length === 0}
              className="px-4 py-2 text-sm rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
            >
              Subir
            </button>
          </>
        }
      >
        <AdjuntosCatalogados items={subiendo} onChange={setSubiendo} ctx={ctxBase} mostrarErrores={errSubir} etiqueta="Elegir archivos" />
      </Modal>

      {/* ── Modal: editar catalogación ── */}
      <Modal
        open={!!editando}
        onClose={() => { setEditando(null); setConfirmarBaja(false) }}
        titulo={confirmarBaja ? 'Dejar de enviar al Asistente IA' : 'Editar catalogación'}
        size="md"
        footer={confirmarBaja ? (
          <>
            <button onClick={() => setConfirmarBaja(false)} className="px-4 py-2 text-sm rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50">Volver</button>
            <button onClick={() => guardarEdicion(true)} className="px-4 py-2 text-sm rounded-md bg-red-600 text-white hover:bg-red-700">Confirmar</button>
          </>
        ) : (
          <>
            <button onClick={() => setEditando(null)} className="px-4 py-2 text-sm rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50">Cancelar</button>
            <button onClick={() => guardarEdicion()} className="px-4 py-2 text-sm rounded-md bg-blue-700 text-white hover:bg-blue-800">Guardar</button>
          </>
        )}
      >
        {editando && itemEdit && (confirmarBaja ? (
          <p className="text-sm text-gray-800">El asistente va a dejar de usar este documento. ¿Confirmás?</p>
        ) : (
          <BloqueCatalogacion
            nombre={editando.doc.nombre}
            detalle={detalleArchivo(editando.doc.paginas, editando.doc.size)}
            clase={formEdit.clase}
            ingesta={formEdit.ingesta}
            ctx={ctxBase}
            clases={clases}
            errores={erroresDe(itemEdit, ctxBase, clases)}
            mostrarErrores={errEdit}
            onClase={clase => {
              const sig = conClase(itemEdit, clase, ctxBase, clases)
              setFormEdit(p => ({ ...p, clase, ingesta: sig.ingesta }))
            }}
          />
        ))}
      </Modal>

      {/* ── Modal: eliminar ── */}
      <Modal
        open={!!confirmarEliminar}
        onClose={() => setConfirmarEliminar(null)}
        titulo="Eliminar documento"
        size="sm"
        footer={
          <>
            <button onClick={() => setConfirmarEliminar(null)} className="px-4 py-2 text-sm rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50">Cancelar</button>
            <button
              onClick={() => {
                if (!confirmarEliminar) return
                eliminarDocumento(exp.id, confirmarEliminar)
                setConfirmarEliminar(null)
              }}
              className="px-4 py-2 text-sm rounded-md bg-red-600 text-white hover:bg-red-700"
            >
              Eliminar
            </button>
          </>
        }
      >
        {docAEliminar && (
          <div className="space-y-2">
            <p className="text-sm text-gray-800">¿Confirmás que querés eliminar este documento?</p>
            <div className="bg-gray-100 rounded-lg px-4 py-3 flex items-center gap-3">
              <Icon name={docAEliminar.icon} size={20} className={docAEliminar.color} />
              <div>
                <p className="text-sm font-medium text-gray-800">{docAEliminar.nombre}</p>
                <p className="text-[10px] text-gray-500">{docAEliminar.tipo} · {docAEliminar.size}</p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </section>
  )
}
