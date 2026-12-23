import { useState } from 'react'
import {
  CheckCircleIcon, ChevronDownIcon, ChevronRightIcon, ChevronLeftIcon,
  DocumentTextIcon, ExclamationTriangleIcon, InformationCircleIcon,
} from '@heroicons/react/24/outline'
import type { Expediente } from '../../../types'
import {
  EXPEDIENTE_DIGITAL_EJEMPLO, type EntradaIndice, type ExpedienteDigital, type RefPagina,
} from '../../../data/expedienteDigital'

interface Props { exp: Expediente }

type Vista = 'indice' | 'actuaciones' | 'resumenes' | 'victimas' | 'vehiculos' | 'lugar'

const VISTAS: { key: Vista; label: string }[] = [
  { key: 'indice',      label: 'Índice temático' },
  { key: 'actuaciones', label: 'Actuaciones' },
  { key: 'resumenes',   label: 'Resúmenes' },
  { key: 'victimas',    label: 'Víctimas' },
  { key: 'vehiculos',   label: 'Vehículos y daños' },
  { key: 'lugar',       label: 'Lugar' },
]

const fmtNum = (n: number) => n.toLocaleString('es-AR')
const fmtFecha = (iso: string) => iso.split('-').reverse().join('/')

// Solapa "Expediente digital" (solo Penal). Simula el resultado del Pipeline Penales de
// Taligent: expediente escaneado de cientos de páginas → OCR → índice temático y extracción
// estructurada, con referencias a cuerpo y página. Datos de ejemplo; sin integración real.
export function ExpedienteDigitalTab({ exp }: Props) {
  // Sin número de causa no hay expediente judicial que escanear: se muestra el estado vacío.
  if (!exp.numero_causa) return <EstadoVacio />
  return <Procesado datos={EXPEDIENTE_DIGITAL_EJEMPLO} />
}

function EstadoVacio() {
  return (
    <div className="bg-white rounded-lg shadow-card p-10 text-center">
      <DocumentTextIcon className="w-10 h-10 text-gray-300 mx-auto mb-3" />
      <p className="text-sm font-medium text-gray-800">Todavía no hay un expediente digital para esta actuación</p>
      <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
        El expediente judicial escaneado (uno o varios cuerpos) se carga y procesa aparte. Cuando esté listo,
        acá vas a ver el índice temático y los datos extraídos, con enlace a la página citada.
      </p>
    </div>
  )
}

function Procesado({ datos }: { datos: ExpedienteDigital }) {
  const [vista, setVista] = useState<Vista>('indice')
  const [ref, setRef] = useState<RefPagina>({ cuerpo: 1, pagina: 1 })
  const totalPaginas = datos.cuerpos.reduce((s, c) => s + c.paginas, 0)

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg shadow-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-800">Expediente digital</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {datos.cuerpos.length} cuerpos · {fmtNum(totalPaginas)} páginas · origen: {datos.origen} · OCR {datos.motorOcr}
            </p>
          </div>
          <ol className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-gray-700">
            {['Carga', 'OCR', 'Índice temático', 'Extracción'].map(e => (
              <li key={e} className="inline-flex items-center gap-1">
                <CheckCircleIcon className="w-4 h-4 text-green-600" />{e}
              </li>
            ))}
          </ol>
        </div>
        <p className="text-[11px] text-gray-400 mt-2">
          Procesado el {fmtFecha(datos.procesadoEn)} en {datos.duracionMin} min · costo de referencia US$ {datos.costoUsd.toFixed(2)}.
          Datos de ejemplo: el procesamiento real lo hace el Pipeline Penales de Taligent.
        </p>
        {datos.advertencias.map(a => (
          <p key={a} className="mt-2 flex items-start gap-1.5 text-[12px] text-amber-700">
            <ExclamationTriangleIcon className="w-4 h-4 flex-shrink-0 mt-px" />{a}
          </p>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <div className="bg-white rounded-lg shadow-card overflow-hidden">
          <div className="flex flex-wrap border-b border-gray-200 px-2">
            {VISTAS.map(v => (
              <button
                key={v.key} type="button" onClick={() => setVista(v.key)}
                className={`px-3 py-2.5 text-[12.5px] font-medium border-b-2 -mb-px transition-colors ${
                  vista === v.key ? 'border-blue-700 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="p-4 max-h-[560px] overflow-y-auto">
            {vista === 'indice'      && <Indice entradas={datos.indice} onIr={setRef} activa={ref} />}
            {vista === 'actuaciones' && <TablaActuaciones datos={datos} onIr={setRef} />}
            {vista === 'resumenes'   && <Resumenes datos={datos} onIr={setRef} />}
            {vista === 'victimas'    && <Victimas datos={datos} onIr={setRef} />}
            {vista === 'vehiculos'   && <Vehiculos datos={datos} onIr={setRef} />}
            {vista === 'lugar'       && <Lugar datos={datos} onIr={setRef} />}
          </div>
        </div>

        <Visor datos={datos} ref_={ref} onChange={setRef} />
      </div>
    </div>
  )
}

function RefLink({ r, onIr }: { r: RefPagina; onIr: (r: RefPagina) => void }) {
  return (
    <button
      type="button" onClick={() => onIr(r)}
      className="text-[11px] text-blue-700 hover:underline whitespace-nowrap"
      title="Abrir esta página en el visor"
    >
      C{r.cuerpo} · p. {r.pagina}
    </button>
  )
}

function Indice({ entradas, onIr, activa }: { entradas: EntradaIndice[]; onIr: (r: RefPagina) => void; activa: RefPagina }) {
  return <ul className="space-y-0.5">{entradas.map(e => <Nodo key={e.id} e={e} nivel={0} onIr={onIr} activa={activa} />)}</ul>
}

function Nodo({ e, nivel, onIr, activa }: { e: EntradaIndice; nivel: number; onIr: (r: RefPagina) => void; activa: RefPagina }) {
  const [abierto, setAbierto] = useState(nivel === 0)
  const tieneHijos = !!e.hijos?.length
  const esActiva = activa.cuerpo === e.ref.cuerpo && activa.pagina === e.ref.pagina
  return (
    <li>
      <div
        className={`flex items-start gap-1 rounded px-1.5 py-1 cursor-pointer ${esActiva ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
        style={{ paddingLeft: 6 + nivel * 16 }}
        onClick={() => onIr(e.ref)}
      >
        {tieneHijos ? (
          <button
            type="button" className="mt-0.5 text-gray-400"
            onClick={ev => { ev.stopPropagation(); setAbierto(a => !a) }}
          >
            {abierto ? <ChevronDownIcon className="w-3.5 h-3.5" /> : <ChevronRightIcon className="w-3.5 h-3.5" />}
          </button>
        ) : <span className="w-3.5" />}
        <div className="flex-1 min-w-0">
          <p className={`text-[13px] ${nivel === 0 ? 'font-semibold text-gray-800' : 'text-gray-700'}`}>{e.titulo}</p>
          {e.descripcion && <p className="text-[11px] text-gray-500">{e.descripcion}</p>}
        </div>
        <span className="text-[11px] text-gray-400 whitespace-nowrap mt-0.5">C{e.ref.cuerpo} · p. {e.ref.pagina}</span>
      </div>
      {tieneHijos && abierto && (
        <ul>{e.hijos!.map(h => <Nodo key={h.id} e={h} nivel={nivel + 1} onIr={onIr} activa={activa} />)}</ul>
      )}
    </li>
  )
}

function Tabla({ cols, children }: { cols: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12.5px] border-collapse">
        <thead>
          <tr>{cols.map(c => <th key={c} className="text-left text-[11px] uppercase tracking-wide text-gray-500 font-semibold border-b border-gray-200 px-2 py-1.5">{c}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
const TD = 'px-2 py-1.5 border-b border-gray-100 text-gray-800 align-top'

function TablaActuaciones({ datos, onIr }: { datos: ExpedienteDigital; onIr: (r: RefPagina) => void }) {
  return (
    <Tabla cols={['Fecha', 'Tipo', 'Persona', 'Página']}>
      {datos.actuaciones.map((a, i) => (
        <tr key={i}>
          <td className={TD}>{fmtFecha(a.fecha)}</td>
          <td className={TD}>{a.tipo}</td>
          <td className={TD}>{a.persona}</td>
          <td className={TD}><RefLink r={a.ref} onIr={onIr} /></td>
        </tr>
      ))}
    </Tabla>
  )
}

function Resumenes({ datos, onIr }: { datos: ExpedienteDigital; onIr: (r: RefPagina) => void }) {
  return (
    <div className="space-y-3">
      {datos.resumenes.map(r => (
        <div key={r.titulo} className="rounded-lg border border-gray-200 p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[13px] font-semibold text-gray-800">{r.titulo}</p>
            <RefLink r={r.ref} onIr={onIr} />
          </div>
          <p className="text-[12.5px] text-gray-700 mt-1">{r.texto}</p>
        </div>
      ))}
    </div>
  )
}

function Victimas({ datos, onIr }: { datos: ExpedienteDigital; onIr: (r: RefPagina) => void }) {
  return (
    <>
      <p className="text-[12.5px] text-gray-700 mb-2"><span className="font-semibold">{datos.victimas.length}</span> víctimas registradas en el expediente.</p>
      <Tabla cols={['Víctima', 'Condición', 'Detalle', 'Página']}>
        {datos.victimas.map(v => (
          <tr key={v.nombre}>
            <td className={TD}>{v.nombre}</td>
            <td className={TD}>{v.condicion}</td>
            <td className={TD}>{v.detalle}</td>
            <td className={TD}><RefLink r={v.ref} onIr={onIr} /></td>
          </tr>
        ))}
      </Tabla>
    </>
  )
}

function Vehiculos({ datos, onIr }: { datos: ExpedienteDigital; onIr: (r: RefPagina) => void }) {
  return (
    <Tabla cols={['Vehículo', 'Dominio / interno', 'Seguro', 'Daños', 'Página']}>
      {datos.vehiculos.map(v => (
        <tr key={v.vehiculo}>
          <td className={TD}>{v.vehiculo}</td>
          <td className={TD}>{v.dominio}</td>
          <td className={TD}>{v.seguro}</td>
          <td className={TD}>{v.daños}</td>
          <td className={TD}><RefLink r={v.ref} onIr={onIr} /></td>
        </tr>
      ))}
    </Tabla>
  )
}

function Lugar({ datos, onIr }: { datos: ExpedienteDigital; onIr: (r: RefPagina) => void }) {
  return (
    <Tabla cols={['Dato', 'Valor', 'Página']}>
      {datos.lugar.map(l => (
        <tr key={l.campo}>
          <td className={`${TD} font-medium`}>{l.campo}</td>
          <td className={TD}>{l.valor}</td>
          <td className={TD}><RefLink r={l.ref} onIr={onIr} /></td>
        </tr>
      ))}
    </Tabla>
  )
}

function Visor({ datos, ref_, onChange }: { datos: ExpedienteDigital; ref_: RefPagina; onChange: (r: RefPagina) => void }) {
  const cuerpo = datos.cuerpos.find(c => c.numero === ref_.cuerpo) ?? datos.cuerpos[0]
  const ir = (pagina: number) => onChange({ cuerpo: cuerpo.numero, pagina: Math.min(Math.max(1, pagina), cuerpo.paginas) })
  return (
    <div className="bg-white rounded-lg shadow-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-gray-200 bg-gray-50">
        <select
          value={cuerpo.numero}
          onChange={e => onChange({ cuerpo: Number(e.target.value), pagina: 1 })}
          className="field-input text-[12px] py-1"
        >
          {datos.cuerpos.map(c => <option key={c.numero} value={c.numero}>Cuerpo {c.numero} ({fmtNum(c.paginas)} págs.)</option>)}
        </select>
        <div className="flex items-center gap-1 ml-auto text-[12px] text-gray-700">
          <button type="button" onClick={() => ir(ref_.pagina - 1)} className="p-1 rounded hover:bg-gray-200"><ChevronLeftIcon className="w-4 h-4" /></button>
          <input
            type="number" min={1} max={cuerpo.paginas} value={ref_.pagina}
            onChange={e => ir(Number(e.target.value) || 1)}
            className="field-input w-16 text-center text-[12px] py-1"
          />
          <span>de {fmtNum(cuerpo.paginas)}</span>
          <button type="button" onClick={() => ir(ref_.pagina + 1)} className="p-1 rounded hover:bg-gray-200"><ChevronRightIcon className="w-4 h-4" /></button>
        </div>
      </div>

      <div className="bg-gray-200 p-4 flex justify-center">
        <div className="w-full max-w-[360px] aspect-[1/1.35] bg-white shadow border border-gray-300 p-6 flex flex-col gap-2">
          <p className="text-[10px] text-gray-400 text-right">{cuerpo.archivo} — Fs. {ref_.pagina}</p>
          {[88, 100, 94, 100, 72, 0, 100, 96, 100, 84, 0, 100, 90, 100, 60].map((w, i) => (
            w === 0
              ? <div key={i} className="h-2" />
              : <div key={i} className="h-1.5 rounded-sm bg-gray-300" style={{ width: `${w}%` }} />
          ))}
        </div>
      </div>
      <p className="px-3 py-2 text-[11px] text-gray-500 flex items-start gap-1.5 border-t border-gray-200">
        <InformationCircleIcon className="w-4 h-4 flex-shrink-0" />
        Vista simulada: en el sistema real acá se abre el PDF escaneado del cuerpo, en la página citada.
      </p>
    </div>
  )
}
