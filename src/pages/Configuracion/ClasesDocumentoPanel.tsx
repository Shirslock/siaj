// Asistente IA SACO — tabla "Clases de documento" (SPEC-IA-03 §6, datos de SPEC-IA-02).

import { useState } from 'react'
import { toast } from 'react-toastify'
import { useConfiguracionStore } from '../../store/configuracion.store'
import { Modal } from '../../components/ui/Modal'
import Icon from '../../components/ui/Icon'
import type { CatalogoItem, ClaseDocumento, GrupoIA, IngestaIA } from '../../types'
import { colorDestino, GRUPOS_IA, OPCIONES_INGESTA } from '../../data/clasesDocumento'

const VACIO: ClaseDocumento = { id: '', label: '', ingesta_default: null, aplica_en: [], max_paginas: 300, activo: true }

export function ClasesDocumentoPanel() {
  const { clasesDocumento, agregarItem, editarItem, desactivarItem } = useConfiguracionStore()
  const [form, setForm] = useState<ClaseDocumento | null>(null)
  const [esNueva, setEsNueva] = useState(false)
  const [busqueda, setBusqueda] = useState('')

  const lista = clasesDocumento.filter(c =>
    !busqueda || `${c.id} ${c.label}`.toLowerCase().includes(busqueda.toLowerCase()))

  function abrir(c: ClaseDocumento | null) {
    setEsNueva(!c)
    setForm(c ? { ...c } : { ...VACIO })
  }

  function guardar() {
    if (!form) return
    const id = form.id.trim().toUpperCase().replace(/\s+/g, '_')
    if (!id || !form.label.trim()) { toast.error('Completá el código y la clase.'); return }
    if (esNueva && clasesDocumento.some(c => c.id === id)) { toast.error('Ya existe una clase con ese código.'); return }
    const item = { ...form, id, label: form.label.trim() }
    if (esNueva) agregarItem('clasesDocumento', item as unknown as CatalogoItem)
    else editarItem('clasesDocumento', id, item as unknown as Record<string, unknown>)
    toast.success(esNueva ? 'Clase creada.' : 'Clase actualizada.')
    setForm(null)
  }

  function toggleGrupo(g: GrupoIA) {
    setForm(f => f && ({ ...f, aplica_en: f.aplica_en.includes(g) ? f.aplica_en.filter(x => x !== g) : [...f.aplica_en, g] }))
  }

  const ingestaLabel = (v: IngestaIA | null) => OPCIONES_INGESTA.find(o => o.value === v)?.corto ?? 'No se envía'

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h2 className="text-lg font-semibold text-gray-800">Clases de documento</h2>
        <button
          onClick={() => abrir(null)}
          className="flex items-center gap-1 text-xs bg-blue-700 text-white rounded-md px-3 py-1.5 hover:bg-blue-800"
        >
          <Icon name="add" size={14} /> Nueva clase
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-4">
        Catálogo para el Asistente IA. El destino de cada clase decide qué pasa con el documento: se ingesta solo, se envía como documental o no se envía. El usuario solo elige la clase.
        Valores iniciales pendientes de validación por negocio.
      </p>

      <input
        className="field-input w-72 mb-3 text-sm"
        placeholder="Buscar por código o clase…"
        value={busqueda}
        onChange={e => setBusqueda(e.target.value)}
      />

      <div className="bg-white rounded-lg shadow-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              {['Código', 'Clase', 'Destino en el asistente', 'Aplica en', 'Máx. páginas', 'Estado', ''].map(c => (
                <th key={c} className="text-left py-2.5 px-4 text-[10px] font-semibold uppercase tracking-wide text-gray-500 whitespace-nowrap">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {lista.map(c => (
              <tr key={c.id} className={`hover:bg-gray-50 ${c.activo === false ? 'opacity-60' : ''}`}>
                <td className="py-2.5 px-4 font-mono text-xs text-gray-500">{c.id}</td>
                <td className="py-2.5 px-4 text-gray-800 font-medium">{c.label}</td>
                <td className={`py-2.5 px-4 font-semibold whitespace-nowrap ${colorDestino(c.ingesta_default)}`}>{ingestaLabel(c.ingesta_default)}</td>
                <td className="py-2.5 px-4 text-xs text-gray-600">
                  {c.aplica_en.length === 0 ? 'Todos' : c.aplica_en.map(g => GRUPOS_IA.find(x => x.id === g)?.label).join(', ')}
                </td>
                <td className="py-2.5 px-4 text-gray-700">{c.max_paginas ?? '—'}</td>
                <td className="py-2.5 px-4">
                  <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${c.activo === false ? 'bg-gray-100 text-gray-400' : 'bg-green-100 text-green-700'}`}>
                    {c.activo === false ? 'Inactivo' : 'Activo'}
                  </span>
                </td>
                <td className="py-2.5 px-4">
                  <div className="flex items-center gap-2 justify-end">
                    <button onClick={() => abrir(c)} title="Editar" className="text-gray-500 hover:text-blue-700"><Icon name="edit" size={16} /></button>
                    {c.activo === false ? (
                      <button onClick={() => editarItem('clasesDocumento', c.id, { activo: true })} title="Activar" className="text-gray-500 hover:text-green-700">
                        <Icon name="check_circle" size={16} />
                      </button>
                    ) : (
                      <button onClick={() => desactivarItem('clasesDocumento', c.id)} title="Desactivar" className="text-gray-500 hover:text-red-600">
                        <Icon name="block" size={16} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        titulo={esNueva ? 'Nueva clase de documento' : 'Editar clase de documento'}
        size="md"
        footer={
          <>
            <button onClick={() => setForm(null)} className="px-4 py-2 text-sm rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50">Cancelar</button>
            <button onClick={guardar} className="px-4 py-2 text-sm rounded-md bg-blue-700 text-white hover:bg-blue-800">Guardar</button>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            <div>
              <label className="field-label">Código *</label>
              <input
                className="field-input w-full font-mono"
                value={form.id}
                disabled={!esNueva}
                placeholder="EJ: INFORME_TECNICO"
                onChange={e => setForm({ ...form, id: e.target.value })}
              />
              {!esNueva && <p className="text-[11px] text-gray-400 mt-1">El código no se puede cambiar después de crear la clase.</p>}
            </div>
            <div>
              <label className="field-label">Clase *</label>
              <input className="field-input w-full" value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} />
            </div>
            <div>
              <label className="field-label">Destino en el asistente</label>
              <select
                className="field-input w-full"
                value={form.ingesta_default ?? ''}
                onChange={e => setForm({ ...form, ingesta_default: (e.target.value || null) as IngestaIA | null })}
              >
                <option value="">Sin destino (no se envía)</option>
                {OPCIONES_INGESTA.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">Aplica en</label>
              <div className="flex flex-wrap gap-3">
                {GRUPOS_IA.map(g => (
                  <label key={g.id} className="flex items-center gap-1.5 text-sm text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={form.aplica_en.includes(g.id)} onChange={() => toggleGrupo(g.id)} />
                    {g.label}
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Sin marcar = aplica en todos los tipos.</p>
            </div>
            <div>
              <label className="field-label">Máximo de páginas</label>
              <input
                type="number"
                min={1}
                className="field-input w-40"
                value={form.max_paginas ?? ''}
                onChange={e => setForm({ ...form, max_paginas: e.target.value ? Number(e.target.value) : null })}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
