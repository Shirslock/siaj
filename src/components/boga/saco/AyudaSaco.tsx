import {
  MagnifyingGlassIcon, DocumentTextIcon, ScaleIcon, FolderOpenIcon,
} from '@heroicons/react/24/outline'
import { Modal } from '../../ui/Modal'

interface Props {
  open: boolean
  onClose: () => void
}

const QUE_PODES_CONSULTAR = [
  {
    icon: MagnifyingGlassIcon,
    titulo: 'Búsqueda de causas y antecedentes',
    texto: 'Podés encontrar causas por tema, tipo de juicio, parte, juzgado o línea ferroviaria, y buscar antecedentes parecidos a un caso.',
  },
  {
    icon: DocumentTextIcon,
    titulo: 'Resúmenes y datos puntuales',
    texto: 'Podés pedir el resumen de un documento o de una causa completa, o un dato concreto: monto reclamado, juzgado que interviene, partes o perito.',
  },
  {
    icon: ScaleIcon,
    titulo: 'Argumentos, sentencias y comparaciones',
    texto: 'Podés consultar qué argumentos y defensas se usaron, qué resolvieron las sentencias o comparar los reclamos de distintas causas.',
  },
  {
    icon: FolderOpenIcon,
    titulo: 'Documental de una causa',
    texto: 'Podés pedir la lista de la documental cargada de una causa, con el enlace a cada archivo. Su contenido se guarda solo para consulta y no se analiza.',
  },
]

export const EJEMPLOS_PREGUNTAS = [
  '¿Qué causas laborales hay contra SOFSA por diferencias salariales?',
  'Resumí la contestación de demanda de una causa',
  '¿Qué monto se reclama en la demanda de la causa elegida?',
  'Armá una tabla con las actuaciones de la causa: fecha, tipo y resultado',
]

export function AyudaSaco({ open, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} titulo="Ayuda de Boga" size="lg">
      <div className="space-y-5 text-[13px] text-gray-600 max-h-[70vh] overflow-y-auto pr-1">
        <p>
          Boga te ayuda a buscar y analizar información de las causas y documentos judiciales cargados en el
          sistema: demandas, contestaciones, oficios, pericias, sentencias y demás piezas de cada causa.
        </p>

        <section>
          <h3 className="text-[14px] font-semibold text-gray-800 mb-2">¿Qué podés consultar?</h3>
          <ul className="space-y-3">
            {QUE_PODES_CONSULTAR.map(({ icon: Ico, titulo, texto }) => (
              <li key={titulo} className="flex gap-3">
                <span className="w-8 h-8 rounded-full bg-[#e3f3f8] text-[#159DC5] flex items-center justify-center flex-shrink-0">
                  <Ico className="w-4 h-4" />
                </span>
                <div>
                  <p className="font-semibold text-gray-800">{titulo}</p>
                  <p>{texto}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3">
            Cada respuesta indica de qué documento y de qué causa sale cada dato, con un enlace que abre el original
            en la página citada. El asistente solo conoce los documentos cargados en el sistema: no consulta internet,
            sistemas externos ni normativa que no esté en esos documentos. Si no encuentra información suficiente, te lo dice.
          </p>
        </section>

        <section>
          <h3 className="text-[14px] font-semibold text-gray-800 mb-2">¿Cómo preguntarle?</h3>
          <p className="mb-2">
            Podés preguntarle en lenguaje natural, como se lo preguntarías a un colega. Cuanto más concreta sea la
            pregunta, mejor: indicá el número de causa si es sobre una causa puntual, el dato que buscás y el formato que necesitás.
          </p>
          <ul className="space-y-1.5">
            {EJEMPLOS_PREGUNTAS.map(e => (
              <li key={e} className="rounded-lg bg-[#F8FBFC] border border-[#e4edf1] px-3 py-1.5 text-gray-700">{e}</li>
            ))}
          </ul>
          <p className="mt-3">
            Dentro de una conversación podés seguir preguntando sin repetir el contexto, por ejemplo: «¿y qué documental
            tiene cargada?» o «¿quién fue el perito?». Si cambiás de causa o de tema, conviene empezar una Nueva
            conversación. También podés acotar la búsqueda con Filtros.
          </p>
        </section>

        <section>
          <h3 className="text-[14px] font-semibold text-gray-800 mb-2">Ayudanos con tu feedback</h3>
          <p>
            Tu feedback nos ayuda a mejorar el asistente. En cada respuesta podés usar si te resultó útil, o si encontraste
            un problema. En cualquiera de los dos casos podés agregar un comentario opcional: lo más útil es contar qué
            estuvo bien o mal y, si lo sabés, cuál era la respuesta correcta o dónde estaba.
          </p>
        </section>
      </div>
    </Modal>
  )
}
