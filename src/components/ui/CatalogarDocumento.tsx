// Asistente IA SACO — bloque único "Catalogar documento" (SPEC-IA-03 §3).
// Se usa igual en el alta, Documentos, actividades, tareas, hitos penales y respuestas a solicitudes.

import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import Icon from './Icon'
import type { ClaseDocumento, IngestaIA } from '../../types'
import { useConfiguracionStore } from '../../store/configuracion.store'
import { clasesParaActuacion, colorDestino, DESTINO_TEXTO } from '../../data/clasesDocumento'
import { validarAdjuntos, formatearTamano } from '../../utils/validarAdjuntos'
import {
  conClase, contarPaginas, erroresDe, nuevoArchivoCatalogado,
  type ArchivoCatalogado, type ContextoCatalogacion, type ErroresArchivo,
} from '../../utils/catalogacion'

export function useClasesDocumento(): ClaseDocumento[] {
  return useConfiguracionStore(s => s.clasesDocumento)
}

// ── Bloque presentacional (también lo usa el modal "Editar catalogación") ────

interface BloqueProps {
  nombre: string
  detalle: string                  // "12 págs · 1,2 MB"
  clase: string | null
  ingesta: IngestaIA | null
  ctx: ContextoCatalogacion
  clases: ClaseDocumento[]
  errores: ErroresArchivo
  mostrarErrores: boolean          // la clase es obligatoria: se muestra al intentar confirmar
  onClase: (clase: string | null) => void
  onQuitar?: () => void
}

export function BloqueCatalogacion({
  nombre, detalle, clase, ingesta, ctx, clases, errores, mostrarErrores, onClase, onQuitar,
}: BloqueProps) {
  const opciones = clasesParaActuacion(clases, ctx.grupo)
  // Si la clase elegida se desactivó, se sigue mostrando para no perder el valor.
  const claseActual = clases.find(c => c.id === clase)
  const lista = claseActual && !opciones.includes(claseActual) ? [claseActual, ...opciones] : opciones
  const destino = ingesta ? DESTINO_TEXTO[ingesta] : null
  const errorClase = mostrarErrores ? errores.clase : undefined

  return (
    <div className={`rounded-lg border bg-white ${errorClase ? 'border-red-300' : 'border-gray-200'}`}>
      <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-100 bg-gray-50 rounded-t-lg">
        <Icon name="attach_file" size={15} className="text-gray-700 flex-shrink-0" />
        <span className="text-xs font-medium text-gray-800 flex-1 truncate" title={nombre}>{nombre}</span>
        <span className="text-[10px] text-gray-500 whitespace-nowrap">{detalle}</span>
        {onQuitar && (
          <button type="button" onClick={onQuitar} className="text-[11px] text-gray-500 hover:text-red-600 ml-1">
            Quitar
          </button>
        )}
      </div>

      <div className="px-3 py-2.5 space-y-2.5">
        <div>
          <label className="text-[11px] font-semibold text-gray-600 block mb-1">
            Clase de documento <span className="text-red-600">*</span>
          </label>
          <select
            className={`field-input w-full text-sm ${errorClase ? 'border-red-300' : ''}`}
            value={clase ?? ''}
            onChange={e => onClase(e.target.value || null)}
          >
            <option value="">Seleccioná la clase…</option>
            {lista.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          {errorClase && <p className="text-[11px] text-red-600 mt-1">{errorClase}</p>}
        </div>

        {(ctx.grupo || ctx.antecedente) && (
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Asistente IA</label>
            {destino ? (
              <div className="text-sm">
                <span className={`font-semibold ${colorDestino(ingesta)}`}>{destino.titulo}</span>
                <p className="text-[11px] text-gray-500 mt-0.5 flex items-start gap-1">
                  <Icon name="info" size={12} className="mt-0.5 flex-shrink-0" />
                  {destino.ayuda} Se define según la clase; no hace falta elegirlo.
                </p>
                {ctx.esperaCausa && ingesta !== 'NO_ENVIAR' && (
                  <p className="text-[11px] text-amber-700 mt-1 flex items-start gap-1">
                    <Icon name="schedule" size={12} className="mt-0.5 flex-shrink-0" />
                    Queda en espera de causa: se envía cuando la causa tenga número (Iniciar Juicio o «Editar causa»).
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-gray-500">Se define según la clase de documento.</p>
            )}
          </div>
        )}

        {errores.aviso && (
          <p className="text-[11px] text-amber-700 flex items-start gap-1">
            <Icon name="warning" size={12} className="mt-0.5 flex-shrink-0" />{errores.aviso}
          </p>
        )}
      </div>
    </div>
  )
}

export function detalleArchivo(paginas: number | null | undefined, size: string, contando = false): string {
  const pags = contando ? 'contando págs…' : paginas != null ? `${paginas} pág${paginas === 1 ? '' : 's'}` : null
  return [pags, size].filter(Boolean).join(' · ')
}

// ── Selector de archivos + un bloque por archivo ─────────────────────────────

interface AdjuntosCatalogadosProps {
  items: ArchivoCatalogado[]
  onChange: (items: ArchivoCatalogado[]) => void
  ctx: ContextoCatalogacion
  mostrarErrores: boolean
  etiqueta?: string
  compacto?: boolean
  multiple?: boolean
  accept?: string
  ayudaPie?: string
}

export function AdjuntosCatalogados({
  items, onChange, ctx, mostrarErrores, etiqueta = 'Adjuntar archivos', compacto = false,
  multiple = true, accept, ayudaPie,
}: AdjuntosCatalogadosProps) {
  const clases = useClasesDocumento()
  const inputRef = useRef<HTMLInputElement>(null)
  const [validando, setValidando] = useState(false)
  // Última lista conocida: el conteo de páginas es asíncrono.
  const itemsRef = useRef(items)
  useEffect(() => { itemsRef.current = items }, [items])

  function emitir(nuevos: ArchivoCatalogado[]) {
    itemsRef.current = nuevos
    onChange(nuevos)
  }

  async function agregar(lista: FileList | null) {
    if (!lista || lista.length === 0) return
    setValidando(true)
    try {
      const { aceptados, rechazados } = await validarAdjuntos(Array.from(lista))
      rechazados.forEach(r => toast.error(`"${r.nombre}" no se adjuntó: ${r.motivo}.`, { autoClose: 7000 }))
      const claves = new Set(itemsRef.current.map(a => `${a.file.name}|${a.file.size}|${a.file.lastModified}`))
      const nuevos = aceptados
        .filter(a => !claves.has(`${a.name}|${a.size}|${a.lastModified}`))
        .map(f => nuevoArchivoCatalogado(f, ctx, clases))
      if (nuevos.length === 0) return
      emitir(multiple ? [...itemsRef.current, ...nuevos] : nuevos.slice(0, 1))
      setValidando(false)
      for (const n of nuevos) {
        if (n.paginasEstado !== 'contando') continue
        const paginas = await contarPaginas(n.file)
        emitir(itemsRef.current.map(it => it.key !== n.key ? it : {
          ...it, paginas, paginasEstado: paginas == null ? 'no_verificable' : 'ok',
        }))
      }
    } finally {
      setValidando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function actualizar(key: string, fn: (it: ArchivoCatalogado) => ArchivoCatalogado) {
    emitir(itemsRef.current.map(it => it.key === key ? fn(it) : it))
  }

  const mostrarPicker = multiple || items.length === 0

  return (
    <div className="space-y-2">
      {items.map(it => (
        <BloqueCatalogacion
          key={it.key}
          nombre={it.file.name}
          detalle={detalleArchivo(it.paginas, formatearTamano(it.file.size), it.paginasEstado === 'contando')}
          clase={it.clase}
          ingesta={it.ingesta}
          ctx={ctx}
          clases={clases}
          errores={erroresDe(it, ctx, clases)}
          mostrarErrores={mostrarErrores}
          onClase={clase => actualizar(it.key, x => conClase(x, clase, ctx, clases))}
          onQuitar={() => emitir(itemsRef.current.filter(x => x.key !== it.key))}
        />
      ))}
      {mostrarPicker && (
        <label
          className={`flex items-center gap-2 ${compacto ? 'px-2 py-1.5' : 'px-3 py-2.5'} rounded-lg border-2 border-dashed border-gray-200 cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-all group ${validando ? 'opacity-60 pointer-events-none' : ''}`}
        >
          <Icon name="attach_file" size={18} className="text-gray-500 group-hover:text-gray-800" />
          <span className="text-xs text-gray-500 group-hover:text-gray-800">
            {validando ? 'Verificando archivos…' : items.length > 0 ? 'Agregar más archivos' : etiqueta}
          </span>
          <input
            ref={inputRef}
            type="file"
            multiple={multiple}
            accept={accept}
            className="hidden"
            onChange={e => { void agregar(e.target.files) }}
          />
        </label>
      )}
      <p className="text-[10px] text-gray-400">
        {ayudaPie ?? 'Cada archivo se cataloga y queda en la solapa Documentos. No se admiten videos (tampoco dentro de un .zip).'}
      </p>
    </div>
  )
}
