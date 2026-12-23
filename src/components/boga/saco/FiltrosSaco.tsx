import {
  DEFINICION_FILTROS, FILTROS_VACIOS, filtrosActivos,
  type FiltrosSaco,
} from '../../../utils/corpusSaco'

interface Props {
  filtros: FiltrosSaco
  opciones: Partial<Record<keyof FiltrosSaco, string[]>>
  onChange: (f: FiltrosSaco) => void
}

const CAMPO = 'w-full rounded-lg border border-[#d9e3e8] bg-white px-3 py-2 text-[13px] text-[#101828] placeholder:text-gray-400 focus:outline-none focus:border-[#159DC5] focus:ring-1 focus:ring-[#159DC5]'

// Panel de Filtros del chat (réplica del chat de Taligent): los 11 campos acotan siempre
// la búsqueda. Los desplegables ofrecen los valores que existen en las causas en alcance.
export function FiltrosSacoPanel({ filtros, opciones, onChange }: Props) {
  const activos = filtrosActivos(filtros)
  const set = (key: keyof FiltrosSaco, value: string) => onChange({ ...filtros, [key]: value })

  return (
    <div className="px-4 pb-3 border-b border-[#e4edf1] bg-[#F8FBFC]">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2.5">
        {DEFINICION_FILTROS.map(({ key, label, tipo }) => (
          <label key={key} className="block">
            <span className="block text-[12px] text-gray-500 mb-1">{label}</span>
            {tipo === 'texto' ? (
              <input
                type="text"
                value={filtros[key]}
                placeholder="Todos"
                onChange={e => set(key, e.target.value)}
                className={CAMPO}
              />
            ) : (
              <select value={filtros[key]} onChange={e => set(key, e.target.value)} className={CAMPO}>
                <option value="">Todos</option>
                {(opciones[key] ?? []).map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            )}
          </label>
        ))}
      </div>
      {activos > 0 && (
        <button
          type="button"
          onClick={() => onChange(FILTROS_VACIOS)}
          className="mt-3 text-[12px] text-[#159DC5] hover:underline"
        >
          Limpiar filtros ({activos})
        </button>
      )}
    </div>
  )
}
