// Expediente digital (Penal) — datos de EJEMPLO para el prototipo.
// Simula el resultado del "Pipeline Penales" de Taligent (OCR + índice temático + extracción
// estructurada de expedientes escaneados de cientos de páginas). Todo es ficticio: no hay
// integración real ni se usan datos de causas verdaderas.

export interface RefPagina { cuerpo: number; pagina: number }

export interface EntradaIndice {
  id: string
  titulo: string
  descripcion?: string
  ref: RefPagina
  hijos?: EntradaIndice[]
}

export interface ActuacionExtraida {
  ref: RefPagina
  archivo: string
  persona: string
  fecha: string
  tipo: string
}

export interface ResumenExtraido {
  titulo: string
  texto: string
  ref: RefPagina
}

export interface PersonaExtraida {
  nombre: string
  condicion: string
  detalle: string
  ref: RefPagina
}

export interface VehiculoExtraido {
  vehiculo: string
  dominio: string
  seguro: string
  daños: string
  ref: RefPagina
}

export interface LugarExtraido {
  campo: string
  valor: string
  ref: RefPagina
}

export interface Cuerpo { numero: number; paginas: number; archivo: string }

export interface ExpedienteDigital {
  origen: 'Escaneada' | 'PJN' | 'SIMP' | 'COIRÓN'
  motorOcr: string
  cuerpos: Cuerpo[]
  procesadoEn: string          // YYYY-MM-DD
  duracionMin: number
  costoUsd: number
  indice: EntradaIndice[]
  actuaciones: ActuacionExtraida[]
  resumenes: ResumenExtraido[]
  victimas: PersonaExtraida[]
  vehiculos: VehiculoExtraido[]
  lugar: LugarExtraido[]
  advertencias: string[]
}

export const EXPEDIENTE_DIGITAL_EJEMPLO: ExpedienteDigital = {
  origen: 'Escaneada',
  motorOcr: 'Tesseract 5',
  cuerpos: [
    { numero: 1, paginas: 820, archivo: 'Cuerpo_1.pdf' },
    { numero: 2, paginas: 640, archivo: 'Cuerpo_2.pdf' },
  ],
  procesadoEn: '2026-11-12',
  duracionMin: 24,
  costoUsd: 0.41,
  indice: [
    {
      id: 'i1', titulo: 'Inicio de la causa', ref: { cuerpo: 1, pagina: 1 },
      descripcion: 'Denuncia, acta de inicio y primeras medidas.',
      hijos: [
        { id: 'i1a', titulo: 'Denuncia', ref: { cuerpo: 1, pagina: 3 } },
        { id: 'i1b', titulo: 'Acta de inicio y preservación del lugar', ref: { cuerpo: 1, pagina: 11 } },
        { id: 'i1c', titulo: 'Primeros oficios', ref: { cuerpo: 1, pagina: 27 } },
      ],
    },
    {
      id: 'i2', titulo: 'Instrucción', ref: { cuerpo: 1, pagina: 64 },
      descripcion: 'Prueba reunida por la fiscalía.',
      hijos: [
        {
          id: 'i2a', titulo: 'Declaraciones testimoniales', ref: { cuerpo: 1, pagina: 64 },
          hijos: [
            { id: 'i2a1', titulo: 'Testimonial del conductor', ref: { cuerpo: 1, pagina: 66 } },
            { id: 'i2a2', titulo: 'Testimonial de un pasajero', ref: { cuerpo: 1, pagina: 102 } },
          ],
        },
        { id: 'i2b', titulo: 'Filmaciones y registros del lugar', ref: { cuerpo: 1, pagina: 318 } },
        { id: 'i2c', titulo: 'Pericia de ingeniería ferroviaria', ref: { cuerpo: 1, pagina: 604 } },
        { id: 'i2d', titulo: 'Indagatoria', ref: { cuerpo: 1, pagina: 733 } },
      ],
    },
    {
      id: 'i3', titulo: 'Resolución de la situación procesal', ref: { cuerpo: 2, pagina: 9 },
      hijos: [
        { id: 'i3a', titulo: 'Procesamiento', ref: { cuerpo: 2, pagina: 9 } },
        { id: 'i3b', titulo: 'Apelación de la defensa', ref: { cuerpo: 2, pagina: 58 } },
        { id: 'i3c', titulo: 'Resolución de la Cámara', ref: { cuerpo: 2, pagina: 141 } },
      ],
    },
    {
      id: 'i4', titulo: 'Etapa intermedia y elevación', ref: { cuerpo: 2, pagina: 366 },
      hijos: [
        { id: 'i4a', titulo: 'Requerimiento de elevación a juicio', ref: { cuerpo: 2, pagina: 366 } },
        { id: 'i4b', titulo: 'Oposiciones y excepciones', ref: { cuerpo: 2, pagina: 418 } },
      ],
    },
    { id: 'i5', titulo: 'Querella y reparación', ref: { cuerpo: 2, pagina: 520 },
      hijos: [
        { id: 'i5a', titulo: 'Constitución de querellante', ref: { cuerpo: 2, pagina: 520 } },
        { id: 'i5b', titulo: 'Propuesta de reparación integral', ref: { cuerpo: 2, pagina: 587 } },
      ],
    },
  ],
  actuaciones: [
    { ref: { cuerpo: 1, pagina: 1 },   archivo: 'Cuerpo_1.pdf', persona: 'Fiscalía interviniente',     fecha: '2026-03-02', tipo: 'Acta de inicio' },
    { ref: { cuerpo: 1, pagina: 27 },  archivo: 'Cuerpo_1.pdf', persona: 'Fiscalía interviniente',     fecha: '2026-03-04', tipo: 'Oficio' },
    { ref: { cuerpo: 1, pagina: 66 },  archivo: 'Cuerpo_1.pdf', persona: 'Conductor del servicio',     fecha: '2026-03-18', tipo: 'Testimonial' },
    { ref: { cuerpo: 1, pagina: 102 }, archivo: 'Cuerpo_1.pdf', persona: 'Pasajero (testigo)',         fecha: '2026-03-21', tipo: 'Testimonial' },
    { ref: { cuerpo: 1, pagina: 604 }, archivo: 'Cuerpo_1.pdf', persona: 'Perito ingeniero',           fecha: '2026-05-06', tipo: 'Pericia' },
    { ref: { cuerpo: 1, pagina: 733 }, archivo: 'Cuerpo_1.pdf', persona: 'Imputado',                   fecha: '2026-06-10', tipo: 'Indagatoria' },
    { ref: { cuerpo: 2, pagina: 9 },   archivo: 'Cuerpo_2.pdf', persona: 'Juzgado interviniente',      fecha: '2026-07-03', tipo: 'Procesamiento' },
    { ref: { cuerpo: 2, pagina: 58 },  archivo: 'Cuerpo_2.pdf', persona: 'Defensa del imputado',       fecha: '2026-07-15', tipo: 'Apelación' },
    { ref: { cuerpo: 2, pagina: 366 }, archivo: 'Cuerpo_2.pdf', persona: 'Fiscalía interviniente',     fecha: '2026-09-02', tipo: 'Elevación a juicio' },
    { ref: { cuerpo: 2, pagina: 587 }, archivo: 'Cuerpo_2.pdf', persona: 'Querella',                   fecha: '2026-10-08', tipo: 'Reparación integral' },
  ],
  resumenes: [
    {
      titulo: 'Fundamentos del procesamiento',
      texto: 'El juzgado tiene por acreditada la colisión de la formación con un vehículo en el paso a nivel y atribuye al imputado una conducta imprudente por no respetar la señalización. Valora las testimoniales, las filmaciones y la pericia de ingeniería.',
      ref: { cuerpo: 2, pagina: 12 },
    },
    {
      titulo: 'Declaración del conductor del servicio',
      texto: 'Relata que la barrera estaba baja y las luces de advertencia en funcionamiento. Afirma que accionó el freno de emergencia al ver el vehículo sobre las vías.',
      ref: { cuerpo: 1, pagina: 66 },
    },
    {
      titulo: 'Declaración de un pasajero',
      texto: 'Describe el impacto y la detención de la formación. No presenció el cruce del vehículo antes de la colisión.',
      ref: { cuerpo: 1, pagina: 102 },
    },
    {
      titulo: 'Conclusiones de la pericia',
      texto: 'La pericia concluye que el sistema de barreras funcionaba al momento del hecho y que la distancia de frenado de la formación era insuficiente para evitar el impacto.',
      ref: { cuerpo: 1, pagina: 640 },
    },
  ],
  victimas: [
    { nombre: 'Víctima 1 (ejemplo)', condicion: 'Lesionada', detalle: 'Ocupante del vehículo. Lesiones de gravedad media.', ref: { cuerpo: 1, pagina: 19 } },
    { nombre: 'Víctima 2 (ejemplo)', condicion: 'Lesionado', detalle: 'Pasajero de la formación. Lesiones leves.', ref: { cuerpo: 1, pagina: 21 } },
  ],
  vehiculos: [
    { vehiculo: 'Automóvil sedán', dominio: 'AB 123 CD', seguro: 'Cobertura de responsabilidad civil vigente', daños: 'Destrucción total del frente y del lateral derecho.', ref: { cuerpo: 1, pagina: 14 } },
    { vehiculo: 'Formación ferroviaria', dominio: 'Coche motor Nº 3012', seguro: 'Póliza de la operadora', daños: 'Daños en el carenado frontal y en el sistema de enganche.', ref: { cuerpo: 1, pagina: 16 } },
  ],
  lugar: [
    { campo: 'Ubicación',            valor: 'Paso a nivel con barrera, calle y progresiva a confirmar', ref: { cuerpo: 1, pagina: 11 } },
    { campo: 'Estado del lugar',     valor: 'Barrera baja, luces y campana en funcionamiento al momento del hecho', ref: { cuerpo: 1, pagina: 12 } },
    { campo: 'Condiciones',          valor: 'Visibilidad buena, calzada seca', ref: { cuerpo: 1, pagina: 13 } },
  ],
  advertencias: [
    'Las páginas 411 y 412 del cuerpo 1 tienen contenido visual (planos) que el OCR no pudo transcribir.',
  ],
}

export const TIPOS_ACTUACION_EXTRAIDA = [
  'Acta de inicio', 'Oficio', 'Testimonial', 'Pericia', 'Indagatoria', 'Procesamiento',
  'Sobreseimiento', 'Elevación a juicio', 'Apelación', 'Probation',
]
