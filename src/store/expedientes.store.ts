import { create } from 'zustand'
import type { Actividad, ChecklistItem, Documento, Expediente, ItemQueue, FiltrosExpediente, Tarea, VinculoExpediente, Interviniente, SubActividad, RegistroActividadPenal, Reply, LogAuditoria } from '../types'
import { QUEUE_MESA, EXPEDIENTES_MOCK, TAREAS_MAP_INICIAL } from '../data/expedientes.mock'

interface ExpedientesState {
  queue: ItemQueue[]
  expedientes: Expediente[]
  expedienteActivo: Expediente | null
  filtros: FiltrosExpediente
  tareasMap: Record<string, Tarea[]>
  registrosPenales: Record<string, RegistroActividadPenal[]>
  setExpedienteActivo: (id: string) => void
  agregarExpediente: (exp: Expediente) => void
  actualizarExpediente: (id: string, patch: Partial<Expediente>) => void
  /** Delta 10 — renombra un agrupador de causa: todas las actuaciones con
   * numero_causa === anterior pasan a `nuevo` (null = quedan sin agrupar). */
  renombrarAgrupador: (anterior: string, nuevo: string | null) => void
  actualizarCampoMesa: (id: string, campo: string, valor: unknown) => void
  actualizarCampoAbogado: (id: string, campo: string, valor: unknown) => void
  actualizarEstado: (id: string, estado: string) => void
  asignarAbogado: (expedienteId: string, abogadoId: string) => void
  agregarActividad: (expedienteId: string, actividad: Actividad) => void
  agregarSubitem: (expedienteId: string, actividadId: string, subitem: SubActividad) => void
  vincularExpediente: (expedienteId: string, vinculo: VinculoExpediente) => void
  desvincularExpediente: (expedienteId: string, vinculoId: string) => void
  agregarInterviniente: (expedienteId: string, interviniente: Interviniente) => void
  eliminarInterviniente: (expedienteId: string, intervinienteId: string) => void
  editarInterviniente: (expId: string, intId: string, cambios: Partial<Interviniente>) => void
  setFiltros: (filtros: FiltrosExpediente) => void
  inicializarTareas: (expId: string, estadoCodigo: string, tareas: Tarea[]) => void
  actualizarTarea: (expId: string, estadoCodigo: string, tareaId: string, cambios: Partial<Tarea>) => void
  actualizarChecklist: (expId: string, actividadIndex: number, checklist: ChecklistItem[]) => void
  agregarDocumento: (expId: string, doc: Documento) => void
  eliminarDocumento: (expedienteId: string, docId: string) => void
  reordenarDocumentos: (expId: string, ordenNuevo: string[]) => void
  agregarReply: (expId: string, actividadIdx: number, reply: Omit<Reply, 'id' | 'created_at'>) => void
  editarActividad: (
    expId: string,
    actividadIdx: number,
    cambios: Partial<Pick<Actividad, 'titulo' | 'descripcion' | 'fecha' | 'doc_gde' | 'fecha_vencimiento' | 'fecha_aviso' | 'estado' | 'solicitud_penal_campos' | 'solicitud_penal_archivos'>>,
    usuarioId: string
  ) => void
  eliminarActividad: (expId: string, actividadIdx: number, usuarioId: string) => void
  agregarRegistroPenal: (expId: string, registro: RegistroActividadPenal) => void
  actualizarRegistroPenal: (expId: string, registroId: string, cambios: Partial<RegistroActividadPenal>) => void
  eliminarRegistroPenal: (expId: string, registroId: string) => void
  // Asistente IA (SPEC-IA-03): documentos catalogados y estado de ingesta
  registrarDocumentos: (expId: string, docs: Documento[]) => void
  actualizarDocumento: (expId: string, docId: string, patch: Partial<Documento>) => void
  /** Baja lógica de los documentos de una actividad/tarea/hito eliminado (+ baja simulada en Taligent). */
  marcarDocumentosEliminados: (expId: string, origenId: string) => void
}

/** Documentos cuyo origen se eliminó: quedan "Eliminado" y sin ID de SACO (baja simulada). */
function bajaDocs(e: Expediente, origenId: string | undefined): Expediente {
  if (!origenId || !e.documentos.some(d => d.origen_id === origenId)) return e
  return {
    ...e,
    documentos: e.documentos.map(d => d.origen_id !== origenId ? d : {
      ...d, eliminado: true, saco_document_id: null,
      estado_ingesta: d.estado_ingesta && d.estado_ingesta !== 'NO_APLICA' ? 'NO_APLICA' : d.estado_ingesta,
    }),
  }
}

function applyToArr(exps: Expediente[], id: string, fn: (e: Expediente) => Expediente): Expediente[] {
  return exps.map(e => e.id === id ? fn(e) : e)
}

function applyToActivo(activo: Expediente | null, id: string, fn: (e: Expediente) => Expediente): Expediente | null {
  return activo?.id === id ? fn(activo) : activo
}

export const useExpedientesStore = create<ExpedientesState>((set, get) => ({
  queue: QUEUE_MESA,
  expedientes: EXPEDIENTES_MOCK,
  expedienteActivo: null,
  filtros: {},
  tareasMap: TAREAS_MAP_INICIAL,
  registrosPenales: {},

  setExpedienteActivo: (id) => {
    const exp = get().expedientes.find(e => e.id === id) ?? null
    set({ expedienteActivo: exp })
  },

  agregarExpediente: (exp) => set(s => ({
    expedientes: [...s.expedientes, exp],
  })),

  actualizarExpediente: (id, patch) => set(s => {
    const fn = (e: Expediente) => ({ ...e, ...patch })
    return {
      expedientes: applyToArr(s.expedientes, id, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, id, fn),
    }
  }),

  renombrarAgrupador: (anterior, nuevo) => set(s => {
    const fn = (e: Expediente) => e.numero_causa === anterior ? { ...e, numero_causa: nuevo } : e
    return {
      expedientes: s.expedientes.map(fn),
      expedienteActivo: s.expedienteActivo ? fn(s.expedienteActivo) : null,
    }
  }),

  actualizarCampoMesa: (id, campo, valor) => set(s => {
    const fn = (e: Expediente) => ({ ...e, campos_mesa: { ...e.campos_mesa, [campo]: valor } })
    return {
      expedientes: applyToArr(s.expedientes, id, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, id, fn),
    }
  }),

  actualizarCampoAbogado: (id, campo, valor) => set(s => {
    const fn = (e: Expediente) => ({ ...e, campos_abogado: { ...e.campos_abogado, [campo]: valor } })
    return {
      expedientes: applyToArr(s.expedientes, id, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, id, fn),
    }
  }),

  actualizarEstado: (id, estado) => set(s => {
    const fn = (e: Expediente) => ({ ...e, estado })
    return {
      expedientes: applyToArr(s.expedientes, id, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, id, fn),
    }
  }),

  asignarAbogado: (expedienteId, abogadoId) => set(s => {
    const fn = (e: Expediente) => ({ ...e, abogado_id: abogadoId })
    return {
      expedientes: applyToArr(s.expedientes, expedienteId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expedienteId, fn),
    }
  }),

  agregarActividad: (expedienteId, actividad) => set(s => {
    const fn = (e: Expediente) => ({ ...e, timeline: [...e.timeline, actividad] })
    return {
      expedientes: applyToArr(s.expedientes, expedienteId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expedienteId, fn),
    }
  }),

  agregarSubitem: (expedienteId, actividadId, subitem) => set(s => {
    const fn = (e: Expediente) => ({
      ...e,
      timeline: e.timeline.map(act =>
        act.id === actividadId
          ? { ...act, subitems: [...(act.subitems ?? []), subitem] }
          : act
      ),
    })
    return {
      expedientes: applyToArr(s.expedientes, expedienteId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expedienteId, fn),
    }
  }),

  vincularExpediente: (expedienteId, vinculo) => set(s => {
    const fn = (e: Expediente) => ({ ...e, vinculos: [...e.vinculos, vinculo] })
    return {
      expedientes: applyToArr(s.expedientes, expedienteId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expedienteId, fn),
    }
  }),

  desvincularExpediente: (expedienteId, vinculoId) => set(s => {
    const fn = (e: Expediente) => ({ ...e, vinculos: e.vinculos.filter(v => v.id !== vinculoId) })
    return {
      expedientes: applyToArr(s.expedientes, expedienteId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expedienteId, fn),
    }
  }),

  agregarInterviniente: (expedienteId, interviniente) => set(s => {
    const fn = (e: Expediente) => ({ ...e, intervinientes: [...e.intervinientes, interviniente] })
    return {
      expedientes: applyToArr(s.expedientes, expedienteId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expedienteId, fn),
    }
  }),

  eliminarInterviniente: (expedienteId, intervinienteId) => set(s => {
    const fn = (e: Expediente) => ({ ...e, intervinientes: e.intervinientes.filter(i => i.id !== intervinienteId) })
    return {
      expedientes: applyToArr(s.expedientes, expedienteId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expedienteId, fn),
    }
  }),

  editarInterviniente: (expId, intId, cambios) => set(s => {
    const fn = (e: Expediente) => ({
      ...e,
      intervinientes: e.intervinientes.map(i => i.id !== intId ? i : { ...i, ...cambios }),
    })
    return {
      expedientes: applyToArr(s.expedientes, expId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expId, fn),
    }
  }),

  agregarDocumento: (expId, doc) => set(s => {
    const fn = (e: Expediente) => ({ ...e, documentos: [...e.documentos, doc] })
    return {
      expedientes: applyToArr(s.expedientes, expId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expId, fn),
    }
  }),

  eliminarDocumento: (expedienteId, docId) => set(s => {
    const fn = (e: Expediente) => ({ ...e, documentos: e.documentos.filter(d => d.id !== docId) })
    return {
      expedientes: applyToArr(s.expedientes, expedienteId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expedienteId, fn),
    }
  }),

  reordenarDocumentos: (expId, ordenNuevo) => set(s => {
    const fn = (e: Expediente) => {
      const ordenados = ordenNuevo
        .map(id => e.documentos.find(d => d.id === id))
        .filter(Boolean) as Documento[]
      return { ...e, documentos: ordenados }
    }
    return {
      expedientes: applyToArr(s.expedientes, expId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expId, fn),
    }
  }),

  setFiltros: (filtros) => set({ filtros }),

  inicializarTareas: (expId, estadoCodigo, tareas) => set(s => ({
    tareasMap: { ...s.tareasMap, [`${expId}__${estadoCodigo}`]: tareas },
  })),

  actualizarTarea: (expId, estadoCodigo, tareaId, cambios) => set(s => {
    const key = `${expId}__${estadoCodigo}`
    const tareas = s.tareasMap[key] ?? []
    return {
      tareasMap: {
        ...s.tareasMap,
        [key]: tareas.map(t => t.id === tareaId ? { ...t, ...cambios } : t),
      },
    }
  }),

  actualizarChecklist: (expId, actividadIndex, checklist) => set(s => {
    const fn = (e: Expediente) => ({
      ...e,
      timeline: e.timeline.map((t, i) => i === actividadIndex ? { ...t, checklist } : t),
    })
    return {
      expedientes: applyToArr(s.expedientes, expId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expId, fn),
    }
  }),

  agregarReply: (expId, actividadIdx, replyData) => set(s => {
    const fn = (e: Expediente) => ({
      ...e,
      timeline: e.timeline.map((act, idx) => {
        if (idx !== actividadIdx) return act
        const nuevoReply: Reply = {
          ...replyData,
          id: `reply_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          created_at: new Date().toISOString(),
        }
        const aprobado = act.escrito_estado === 'GENERADO' && !!replyData.doc_gde?.trim()
        return {
          ...act,
          replies: [...(act.replies ?? []), nuevoReply],
          ...(aprobado ? { escrito_estado: 'APROBADO_CARGADO' as const } : {}),
        }
      }),
    })
    return {
      expedientes: applyToArr(s.expedientes, expId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expId, fn),
    }
  }),

  editarActividad: (expId, idx, cambios, uid) => set(s => {
    const fn = (e: Expediente) => {
      const antes = e.timeline[idx]
      if (!antes) return e
      const entradaLog: LogAuditoria = {
        id:          `log_${Date.now()}`,
        tipo:        'EDICION',
        usuario_id:  uid,
        timestamp:   new Date().toISOString(),
        descripcion: 'Actividad editada',
        campo_antes: JSON.stringify({
          titulo:             antes.titulo,
          descripcion:        antes.descripcion,
          fecha:              antes.fecha,
          doc_gde:            antes.doc_gde,
          fecha_vencimiento:  antes.fecha_vencimiento,
          fecha_aviso:        antes.fecha_aviso,
        }),
        // undefined → null para que quede registrado en la auditoría un campo que se quitó (p. ej. el vencimiento).
        campo_despues: JSON.stringify(cambios, (_k, v) => v === undefined ? null : v),
      }
      return {
        ...e,
        timeline: e.timeline.map((act, i) => i !== idx ? act : {
          ...act,
          ...cambios,
          log: [...(act.log ?? []), entradaLog],
        }),
      }
    }
    return {
      expedientes: applyToArr(s.expedientes, expId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expId, fn),
    }
  }),

  eliminarActividad: (expId, idx, uid) => set(s => {
    const fn = (e: Expediente) => {
      const antes = e.timeline[idx]
      if (!antes || antes.tipo === 'RECEPCION') return e
      const entradaLog: LogAuditoria = {
        id:          `log_${Date.now()}`,
        tipo:        'ELIMINACION',
        usuario_id:  uid,
        timestamp:   new Date().toISOString(),
        descripcion: `Actividad eliminada: ${antes.titulo}`,
        campo_antes: JSON.stringify({
          titulo:      antes.titulo,
          descripcion: antes.descripcion,
          fecha:       antes.fecha,
        }),
      }
      return bajaDocs({
        ...e,
        timeline: e.timeline.map((act, i) => i !== idx ? act : {
          ...act,
          eliminado: true,
          log: [...(act.log ?? []), entradaLog],
        }),
      }, antes.id)
    }
    return {
      expedientes: applyToArr(s.expedientes, expId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expId, fn),
    }
  }),

  agregarRegistroPenal: (expId, registro) => set(s => ({
    registrosPenales: {
      ...s.registrosPenales,
      [expId]: [...(s.registrosPenales[expId] ?? []), registro],
    },
  })),

  actualizarRegistroPenal: (expId, registroId, cambios) => set(s => ({
    registrosPenales: {
      ...s.registrosPenales,
      [expId]: (s.registrosPenales[expId] ?? []).map(r =>
        r.id === registroId ? { ...r, ...cambios } : r
      ),
    },
  })),

  eliminarRegistroPenal: (expId, registroId) => set(s => ({
    registrosPenales: {
      ...s.registrosPenales,
      [expId]: (s.registrosPenales[expId] ?? []).filter(r => r.id !== registroId),
    },
    expedientes: applyToArr(s.expedientes, expId, e => bajaDocs(e, registroId)),
    expedienteActivo: applyToActivo(s.expedienteActivo, expId, e => bajaDocs(e, registroId)),
  })),

  registrarDocumentos: (expId, docs) => set(s => {
    if (docs.length === 0) return {}
    const fn = (e: Expediente) => ({ ...e, documentos: [...e.documentos, ...docs] })
    return {
      expedientes: applyToArr(s.expedientes, expId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expId, fn),
    }
  }),

  actualizarDocumento: (expId, docId, patch) => set(s => {
    const fn = (e: Expediente) => ({
      ...e,
      documentos: e.documentos.map(d => d.id === docId ? { ...d, ...patch } : d),
    })
    return {
      expedientes: applyToArr(s.expedientes, expId, fn),
      expedienteActivo: applyToActivo(s.expedienteActivo, expId, fn),
    }
  }),

  marcarDocumentosEliminados: (expId, origenId) => set(s => ({
    expedientes: applyToArr(s.expedientes, expId, e => bajaDocs(e, origenId)),
    expedienteActivo: applyToActivo(s.expedienteActivo, expId, e => bajaDocs(e, origenId)),
  })),

}))
