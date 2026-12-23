# Novedades judiciales (PJN / MEV) — sincronización con organismos judiciales

> Rama: `feat/asistente-ia-chat` (desde `develop`). Rediseño a **Nivel 1** aplicado en
> `feat/novedades-pjn-nivel1`.
>
> **Rename + solapas PJN/MEV en `feat/novedades-judiciales-mev`** (prototipo para validar con
> negocio, sin doc de Delta formal todavía): la bandeja pasó de llamarse "Novedades PJN" a
> "Novedades judiciales" (ruta `/novedades-judiciales`, con redirect desde la vieja
> `/novedades-pjn`), y ganó un campo `origen_organismo: 'PJN' | 'MEV'` en `NovedadPJN` — ver
> "Solapas PJN / MEV" más abajo. El nombre del tipo (`NovedadPJN`), del store (`pjn.store.ts`) y
> de los archivos/carpeta (`NovedadesPJN.page.tsx`, `NovedadesPjnTab.tsx`) se dejaron sin tocar
> a propósito (renombrarlos era mucho más invasivo que el pedido) — donde importa es el texto
> visible al usuario y el modelo de datos, no los nombres internos.

## Qué es

Módulo que revisa los movimientos que detectaría la sincronización con el Portal PJN sobre
las actuaciones que tienen `numero_causa` real cargado. **Nivel 1** (diseño actual): SIAJ
**no clasifica ni interpreta** ningún movimiento — lo muestra tal cual viene del PJN (fecha,
oficina, tipo crudo, detalle, foja, link a documento), agrupado por **corrida de detección**
(`corrida_id`). El letrado revisa cada movimiento **individualmente** y decide **Aplicar**
(crea una actividad en el timeline de la actuación, reutilizando `agregarActividad` del store
existente) o **Descartar** (queda registrado como descartado, sin tocar el expediente). El
agrupamiento por corrida es solo visual — no cambia el flujo de aplicar/descartar, que sigue
siendo por movimiento.

Dos vías para generar novedades, que comparten el mismo modelo de datos y store:
- **Automática** (`origen: 'automatica'` / sin campo, default): corridas del scraper por
  favoritos del usuario — ver el resto de esta sección.
- **Manual / on-demand** (`origen: 'manual'`): el letrado dispara una consulta puntual para
  una actuación puntual desde el botón "Consultar Novedad PJN" — ver "Consulta manual"
  más abajo.

En el mock actual esto es **100% simulado** — no hay scraper ni integración real con PJN,
solo datos hardcodeados en `pjnNovedades.mock.ts` para poder construir y probar el flujo.
Los datos de la primera corrida de C-0100/2026 (`RUN_C0100_20250619`) están tomados casi
literal de un historial real de expediente (pedido de alegatos → autos para alegar → dos
cédulas notificadas el mismo día).

**Nota histórica:** hasta antes de este rediseño, el mock preclasificaba cada movimiento en
4 categorías (`TipoCambioPJN`: `nuevo_movimiento`/`cambio_estado`/`nueva_resolucion`/
`cedula_notificada`) — eso quedó descartado por ser más "Nivel 2" de lo que definió negocio
para esta etapa. `TipoCambioPJN` ya no existe en el código.

## Arquitectura

```
src/types/index.ts          NovedadPJN (incl. origen?, origen_organismo, intervinientes_pjn?), EstadoNovedadPJN,
                             OrganismoJudicial ('PJN'|'MEV'), Actividad.origen_pjn
                             ActuacionPjnSinCargar, EstadoAlertaActuacionPjn — ver "Causa en PJN sin cargar" abajo
                             IntervinientePjnCrudo — ver "Intervinientes desde una novedad" abajo
src/data/pjnNovedades.mock.ts   mock de 25 movimientos + simularConsultaManualPjn (consulta on-demand)
                                 + ACTUACIONES_PJN_SIN_CARGAR_MOCK (3 alertas de causa fantasma)
src/store/pjn.store.ts          usePjnStore — aplicarNovedad / descartarNovedad / consultarNovedadIndividual
                                 + actuacionesSinCargar / descartarAlerta / resolverAlerta
                                 + aplicarNovedades / descartarNovedades (batch) — ver "Selección masiva" abajo
                                 + consultasManualesPorUsuario / consultasRestantesHoy / MAX_CONSULTAS_DIARIAS — ver "Límite de consultas manuales" abajo
src/utils/pjnVisibilidad.ts     filtrarNovedadesPorRol — visibilidad por rol, compartida
                                 filtrarAlertasActuacionesPorRol — visibilidad de alertas, ver abajo (regla provisoria)
src/utils/pjnVencimiento.ts     esNovedadVencida / diasDesdeDeteccion — flag de vencimiento derivado, ver abajo
src/components/pjn/NovedadPjnCard.tsx   card reutilizable (bandeja central + banner + modal manual)
src/components/pjn/ConsultarNovedadPjnModal.tsx   modal de consulta manual (ver "Consulta manual" abajo)
src/components/expedientes/AgregarIntervinienteModal.tsx   modal de alta de interviniente, extraído de
                                 IntervinientesTab.tsx para reusarlo desde una novedad — ver abajo
src/pages/NovedadesPJN/NovedadesPJN.page.tsx   bandeja central (/novedades-judiciales, redirect desde /novedades-pjn)
                                 — solapas PJN/MEV + novedades + alertas
```

Puntos de acceso a las novedades:
- **Bandeja central** (`/novedades-judiciales`) — todas las novedades visibles para el usuario,
  agrupadas por `expediente_id + corrida_id` (varias actuaciones conviven ahí), con filtro
  Pendientes/Vencidas/Todas (ver "Vencimiento" abajo). Cada grupo muestra un header "N
  movimientos detectados el {fecha_deteccion}" antes de sus cards, ordenado por `row_index`
  ascendente; los grupos se ordenan por `fecha_deteccion` descendente. Arriba de los grupos,
  un bloque aparte lista las alertas de "causa en PJN sin cargar" (ver esa sección abajo, solo
  visible en la solapa PJN). Toggle "Modo selección" para aplicar/descartar en masa — ver
  "Selección masiva" abajo. Solapas PJN/MEV arriba de todo — ver "Solapas PJN / MEV" abajo.
- **Banner en `DetalleExpediente.page.tsx`** — si la actuación abierta tiene novedades
  pendientes, aparece arriba del contenido (visible en cualquier tab) con un toggle
  "Revisar/Ocultar" que despliega las cards inline (`mostrarActuacion={false}`), agrupadas
  por `corrida_id` (una sola actuación, no hace falta `expediente_id` en la key). Sigue
  contando pendientes vencidas igual que las no vencidas — para el letrado sigue siendo una
  acción pendiente.
- **Badge "PJN" en `BandejaAbogado.page.tsx`** — junto a los badges de Urgente/Por vencer, si
  la fila tiene novedades pendientes (vencidas incluidas).
- **Sidebar** — entrada "Novedades judiciales" (`key: 'novedades_judiciales'`, antes
  `novedades_pjn` — se renombró junto con el label porque es una key de nav interna,
  independiente de la key `novedades_pjn` de la pestaña del detalle de expediente, que no se
  tocó) con badge de contador (número junto al label expandido, burbuja sobre el ícono cuando
  el sidebar está colapsado). El contador suma novedades pendientes de **ambos organismos**
  (no filtra por `origen_organismo` — las solapas PJN/MEV son solo presentación dentro de la
  bandeja) **más** alertas de "causa sin cargar" pendientes, todas filtradas por rol.
- **Campana del Topbar** — ver "Integración con notificaciones" abajo.

## `aplicarNovedad` — una sola rama, sin clasificación

`usePjnStore.aplicarNovedad(id, usuarioId, textoFinal?)` no crea un tipo de actividad
especial ni bifurca por tipo (no hay `switch`, `TipoCambioPJN` ya no existe): siempre crea
una actividad `tipo: 'MOVIMIENTO'` con `origen_pjn: true` para trazabilidad, reutilizando
`useExpedientesStore().agregarActividad`:

- `titulo` = `novedad.tipo` — el texto crudo del PJN tal cual (ej. "ESCRITO AGREGADO",
  "FIRMA DESPACHO"), sin traducir ni mapear.
- `descripcion` = el texto editado por el letrado (`textoFinal`, o `novedad.detalle` como
  fallback) + una línea de metadata cruda al pie (`Oficina: X · Fs. Y · PJN`, omitiendo las
  partes ausentes) + si `tiene_documento && documento_url`, una línea adicional
  `Documento (PJN): https://scw.pjn.gov.ar<documento_url>` — el link queda preservado en el
  historial de la actuación aunque el letrado cierre la novedad.
- **No** llama a `agregarDocumento` ni crea nada en la tab Documentos — `documento_url` es
  un link externo al Portal PJN, no un archivo alojado en SIAJ; crear un registro en
  Documentos sería un documento fantasma sin contenido real. Si más adelante se quiere
  "traer el archivo real a Documentos", eso requiere que alguien lo baje del PJN y lo suba
  manualmente, o una integración de backend que no existe todavía — fuera de alcance del
  mock actual.

`textoFinal` permite que el letrado edite el texto sugerido (seedeado con `novedad.detalle`)
en el `<textarea>` de `NovedadPjnCard` antes de confirmar.

`PJN_BASE_URL = 'https://scw.pjn.gov.ar'` es una constante placeholder (mismo valor en
`pjn.store.ts` y `NovedadPjnCard.tsx`) — reemplazar por el dominio real del PJN cuando se
defina. `documento_url` en el mock ya viene con el patrón real del scraper
(`/scw/viewer.seam?id=...&tipoDoc=...`).

**Badge "PJN" en el timeline**: la actividad creada por `aplicarNovedad` se distingue
visualmente en el historial de la actuación — `act.origen_pjn === true` renderiza un badge
`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#e6f1fb]
text-[#185fa5]` con ícono `refresh` (mismo celeste que usa `NovedadPjnCard.tsx` para el
ícono de la novedad, y mismo ícono que el Sidebar/header de la bandeja/spinner del modal
manual — asociación visual consistente en todo el módulo; **no** reutiliza el celeste de
"Sistema", `bg-[#C4DFE8] text-[#1b3a57]`, son conceptos distintos). Mismo patrón que los
badges "SOLICITUD"/"RESPUESTA" ya existentes, junto al título de la actividad:
- **Civil/Laboral**: `TimelineTab.tsx`, junto a los badges de solicitud/respuesta.
- **Penal**: `TimelinePenal.tsx`, dentro de `kind === 'generica'` (las actividades PJN,
  `tipo: 'MOVIMIENTO'` con título crudo del PJN, no matchean `kind === 'sistema'` porque esa
  rama exige título que empiece con "Cambio de estado"/"Retroceso de estado").

No se tocó el ícono circular (el dot a la izquierda de cada actividad) — con el badge de
texto alcanza, para no over-diseñar.

## Visibilidad en el módulo global (`filtrarNovedadesPorRol`)

EF PJN, sección 3.3: **solo las novedades de causas asignadas al usuario activo, sea cual sea su
rol**. Coordinador y Referente ya no ven las de su área ni todas. ADMINISTRATIVO no accede.
La usan la bandeja, el contador del menú, la campana y el badge de la bandeja de actuaciones.
La pestaña dentro de una actuación muestra sus movimientos a quien puede abrirla.
**La regla puede volver a cambiar** (Cristian la va a hablar): tocar solo esa función.
La visibilidad de las alertas de causas sin cargar no cambió.

## Causa en PJN sin cargar en SIAJ (`ActuacionPjnSinCargar`)

Caso que `NovedadPJN` no puede representar: `NovedadPJN.expediente_id` es obligatorio y
`filtrarNovedadesPorRol` descarta silenciosamente cualquier novedad cuyo `expediente_id` no
matchee un expediente existente (`pjnVisibilidad.ts`) — no hay forma de decir "el PJN tiene
una causa que en SIAJ todavía no existe" con ese modelo. Por eso `ActuacionPjnSinCargar`
(`src/types/index.ts`) es una **entidad separada**, no una variante de `NovedadPJN`:

```ts
export type EstadoAlertaActuacionPjn = 'pendiente' | 'descartada' | 'resuelta'

export interface ActuacionPjnSinCargar {
  id: string
  numero_causa: string       // tal cual lo expone PJN, con sigla de fuero si se puede resolver
  caratula_pjn?: string
  fuero?: string
  juzgado?: string
  fecha_deteccion: string
  favorito_de?: string       // id de usuario dueño del favorito en PJN, si se conoce
  estado: EstadoAlertaActuacionPjn
  descartada_por?: string
  fecha_resolucion?: string
  expediente_vinculado_id?: string  // declarado sin usar, ver nota abajo
}
```

**Decisión de negocio: cargar la actuación que generó la alerta es 100% desacoplado del
flujo normal de Alta de Expediente.** No hay auto-consulta al PJN, no hay linking a un
expediente, no hay botón "Dar de alta" precargado — Mesa carga el expediente por el flujo
de siempre, sin relación con la alerta. Esto es intencional, **no** un pendiente de
conectar. La alerta se cierra a mano con una de dos acciones simétricas:
- **Descartar** (`descartarAlerta`) — no correspondía / falso positivo.
- **Marcar como resuelta** (`resolverAlerta`) — confirma que alguien ya vio la alerta y
  cargó la actuación en algún lado, sin vincular ningún expediente puntual. Misma firma que
  `descartarAlerta` (`id`, `usuarioId`); no pide ni guarda ningún `expediente_id`.

`expediente_vinculado_id` queda declarado en el tipo sin usar — nada lo popula hoy — por si
algún día se decide conectar un flujo real de linking; no es código muerto por descuido, es
a propósito.

- **Store**: `usePjnStore().actuacionesSinCargar` (mock: `ACTUACIONES_PJN_SIN_CARGAR_MOCK`,
  4 causas fantasma en `pjnNovedades.mock.ts`, una de ellas un BLG). Acciones `descartarAlerta(id, usuarioId)` y
  `resolverAlerta(id, usuarioId)`.
- **UI**: bloque "Actuaciones en PJN sin cargar en SIAJ (N)" en
  `NovedadesPJN.page.tsx`, separado de los grupos de novedades normales — una card simple por
  alerta (número de causa, carátula si hay, juzgado/fuero, fecha de detección) con dos
  acciones, Descartar y Marcar como resuelta. El conteo se suma al badge del Sidebar junto a
  las novedades pendientes (solo cuenta `estado === 'pendiente'`, así que tanto descartar
  como resolver la sacan del contador).
- **Visibilidad — `filtrarAlertasActuacionesPorRol(alertas, usuario)`**
  (`src/utils/pjnVisibilidad.ts`): **regla provisoria**, con un `// TODO: confirmar regla de
  visibilidad` bien visible en el código. No se puede inferir área/letrado dueño de una causa
  que no está en SIAJ, así que hoy es conservadora: REFERENTE y COORDINADOR ven todas,
  ABOGADO no ve ninguna. **Pendiente de definición de negocio** (reunión 2026-09-01) —
  cuando salga la regla real, tocar solo el body de esa función. Ver también Sección 15 de
  `CLAUDE_root.md`.

## Vencimiento de novedades pendientes (7 días)

Definición de negocio: las novedades **nunca se borran**. Pasados 7 días sin que el letrado
las aplique o descarte, se consideran "vencidas" — salen de la vista Pendientes por defecto
de la bandeja central, pero siguen 100% disponibles y accionables (Aplicar/Descartar siguen
funcionando igual).

Implementado como **flag derivado**, no como un cuarto valor de `EstadoNovedadPJN` — a
propósito, para no tener que tocar cada `estado === 'pendiente'` existente ni arriesgar el
flujo de aplicar/descartar:

```ts
// src/utils/pjnVencimiento.ts
const DIAS_VENCIMIENTO_NOVEDAD_PJN = 7
export function esNovedadVencida(novedad: NovedadPJN, hoy = new Date()): boolean
export function diasDesdeDeteccion(novedad: NovedadPJN, hoy = new Date()): number
```

`esNovedadVencida` solo puede dar `true` si `estado === 'pendiente'` (una novedad ya
aplicada o descartada nunca "vence"); compara `fecha_deteccion` contra `hoy` truncando a
medianoche local, sin depender de ninguna lib de fechas (el repo no tiene `date-fns` ni
similar instalada).

- **`NovedadesPJN.page.tsx`**: el filtro pasó de Pendientes/Todas a **tres** tabs —
  Pendientes (`pendiente && !vencida`), Vencidas (`pendiente && vencida`, nuevo), Todas (sin
  filtrar, sin cambios). `NovedadPjnCard` muestra un badge "Vencida hace N días" cuando
  corresponde.
- Banner de `DetalleExpediente.page.tsx` y badge "PJN" de `BandejaAbogado.page.tsx`: **no se
  tocaron** — ya filtran por `estado === 'pendiente'`, que sigue incluyendo las vencidas (el
  único cambio de comportamiento es el filtro por defecto de la bandeja central).

## Filtros de la bandeja

Además de Pendientes/Vencidas/Todas, combinables y con «Limpiar filtros»: texto libre (detalle,
tipo, oficina, carátula, N° de causa, id e intervinientes; ignora acentos), «Ocultar movimientos
internos», causa, rango de fecha **del movimiento** y «Con documento». No afectan al bloque de
causas sin cargar.

«Ocultar movimientos internos» arranca sin marcar. Oculta solo MOVIMIENTO, EVENTO, PASE y
RECEPCION PASE (lista única en `src/utils/pjnMovimientosInternos.ts`); todo lo demás se ve siempre,
incluidos CAMBIO DE ESTADO DE EXPEDIENTE y los tipos desconocidos. Marcada, indica cuántos oculta
dentro de la vista actual y los demás filtros. Reemplazó a los tres grupos de movimientos.

Disposición: encabezado (título, contadores y PJN/MEV); debajo Pendientes/Vencidas/Todas y «Modo
selección»; caja de filtros en dos renglones (campos con etiqueta en grilla de 4, 2 o 1 columnas;
casillas y «Limpiar filtros», siempre visible y deshabilitado sin filtros). En modo selección, una
sola barra fija al desplazarse, con «Seleccionar todas», cantidad marcada y las acciones.

## Selección masiva — aplicar/descartar en lote

- En modo selección las tarjetas pendientes no muestran el texto editable ni «Descartar» / «Aplicar»,
  y los intervinientes van sin «Agregar a Intervinientes»: en lote se aplica el texto original. Lo
  editado sin aplicar se conserva al salir del modo.
- En modo selección, «Seleccionar todas (N)» marca las pendientes visibles con los filtros puestos;
  cada grupo causa/corrida tiene su casilla. Ambas muestran estado parcial: desde parcial marcan
  todas; con todas marcadas, desmarcan.
- Cambiar un filtro, la solapa PJN/MEV, Pendientes/Vencidas/Todas o el usuario limpia la selección:
  nunca queda marcado algo que no se ve.
- El modal de aplicar muestra total, actuaciones impactadas y cantidad por tipo de movimiento. No
  hay edición individual: se aplica `novedad.detalle`.
- Store: `aplicarNovedades` / `descartarNovedades` (solo ids que sigan `pendiente`). El id de la
  actividad creada deriva del de la novedad (`PJN_ACT_<id>`), así no se repite al aplicar en lote.

## BLG (Beneficio de Litigar sin Gastos)

- Es una causa independiente: actuación propia (`BENEFICIO_LITIGAR`) con N° con sufijo y sus propias
  novedades. No se anida ni se vincula sola: el letrado la vincula a mano en Vinculados.
- `origen_deteccion: 'Favoritos' | 'Vinculados (BLG)'` en `NovedadPJN` (opcional en las alertas de
  causa sin cargar). Las del BLG muestran la etiqueta «BLG» y «Demanda N°» (el número sin sufijo).
- `src/utils/numeroCausa.ts`: `parseNumeroCausa`, `mismaCausa`, `numeroDemandaDeBlg`. Ignoran ceros
  a la izquierda y puntos de miles, `/` y `-` valen lo mismo, el sufijo es un componente propio y la
  sigla de fuero solo se compara si la traen los dos. `mismaCausa` todavía no la usa ninguna pantalla
  (no hay matching contra el PJN en el prototipo).
- Otros vinculados (cuadernos de prueba) y recursos no se muestran.

## Límite de consultas manuales diarias

EF PJN, sección 3.2: **3 consultas manuales exitosas por día, por usuario y por actuación**
(`MAX_CONSULTAS_DIARIAS`, `pjn.store.ts`). Un error de credenciales no consume cupo. Contador
`consultasManuales` con clave `usuario|actuación`; `consultasRestantesHoy(usuarioId, expedienteId)`.
El modal avisa cuántas quedan para esa actuación y bloquea el formulario sin cupo.

## Intervinientes desde una novedad (`IntervinientePjnCrudo`)

El JSON real del PJN también trae datos de intervinientes (partes notificadas, etc.) en
las novedades que las involucran — ej. una `CEDULA ELECTRONICA PARTE`. Mismo criterio que
ya usa `documento_url` (no crea un documento fantasma en la tab Documentos): el PJN
**sugiere** datos, **no auto-carga** — el letrado los revisa/completa contra los catálogos
de SIAJ y confirma con el botón "Agregar" del modal de siempre antes de que se guarde como
`Interviniente` real.

```ts
// src/types/index.ts — campo opcional de NovedadPJN
intervinientes_pjn?: IntervinientePjnCrudo[]

export interface IntervinientePjnCrudo {
  nombre: string
  rol?: string              // texto crudo del PJN (ej. "DEMANDADO") — NO es id de catálogo
  tipo_documento?: string   // texto crudo (ej. "DNI") — NO es id de catálogo
  numero_documento?: string
  domicilio?: string
  representado_por?: string
}
```

- **`AgregarIntervinienteModal.tsx`** (`src/components/expedientes/`): el modal de alta de
  interviniente, extraído de `IntervinientesTab.tsx` para poder abrirse también desde una
  card de novedad en la bandeja central (`/novedades-judiciales`), fuera del contexto de esa tab.
  Props `expedienteId`, `open`, `onClose`, y `valoresIniciales?:
  Partial<Omit<Interviniente, 'id'>>` para pre-cargar — reusa
  `useExpedientesStore().agregarInterviniente` tal cual. La edición sigue viviendo inline en
  `IntervinientesTab.tsx` (no se extrajo, solo el alta).
- **Matching de catálogo**: `NovedadPjnCard.tsx` tiene un helper local (`matchCatalogId`)
  que compara `rol`/`tipo_documento` crudos (case-insensitive) contra el `label` de
  `ROLES_INTERVINIENTE`/`TIPOS_DOC_INTERVINIENTE` (`src/data/catalogos.ts`) para
  preseleccionar el catálogo correcto en los `<select>` del modal. Si no hay match, el
  campo queda afuera de `valoresIniciales` y el modal cae al default de siempre (primera
  opción de cada catálogo) — el letrado lo corrige a mano. `nombre`, `numero_documento`,
  `domicilio`→`contacto_domicilio` y `representado_por` se pre-cargan tal cual, sin
  matching (son texto libre).
- **`NovedadPjnCard.tsx`**: cuando `novedad.intervinientes_pjn?.length`, muestra una
  sub-lista compacta (nombre + rol/documento crudo tal cual vino del PJN) con un botón
  "Agregar a Intervinientes" por persona que abre `AgregarIntervinienteModal` con
  `expedienteId={novedad.expediente_id}` y los valores de esa persona pre-cargados.
- **Mock**: 3 ejemplos en `intervinientes_pjn`, en `CEDULA ELECTRONICA PARTE` (el tipo de
  novedad que notifica a una parte puntual) — `PJN_001` y `PJN_019` con `rol`/
  `tipo_documento` que matchean 1 a 1 contra los catálogos (demuestra la pre-selección
  automática), `PJN_002` con `rol: 'LETRADO APODERADO'` que **no** matchea ningún label de
  `ROLES_INTERVINIENTE` (demuestra el fallback a default cuando el PJN no usa los mismos
  términos que el catálogo SIAJ).
- **Fuera de alcance de esta iteración**: no toca `aplicarNovedad` ni el store de
  `pjn.store.ts` (100% aditivo a nivel UI, no cambia el flujo de aplicar/descartar), y no
  aplica a `ActuacionPjnSinCargar` (la alerta de causa sin cargar) — ahí no hay expediente
  real todavía al que agregarle intervinientes.

## Integración con notificaciones (Topbar)

El panel de la campana (`Topbar.tsx`) **ya tenía datos reales** antes de este módulo
(`notificaciones.store.ts`, con tipos `ASIGNACION`/`REASIGNACION`/`ALERTA_VENCIMIENTO`) — no
estaba decorativo. Las novedades PJN pendientes se suman como entradas **virtuales**,
calculadas en cada render con `filtrarNovedadesPorRol` y mapeadas a la forma de
`Notificacion` (tipo `NOVEDAD_PJN`, id `PJN_NTF_<novedad.id>`), sin escribirse en
`notificaciones.store`. Por eso:
- Su botón "descartar" en el panel llama a `usePjnStore().descartarNovedad(...)`, no a
  `notificaciones.store.descartar(...)`.
- Clickear una notificación PJN navega a la actuación pero no llama a `marcarLeida` (no
  aplica — no vive en ese store); se considera "resuelta" cuando se aplica o descarta desde
  el módulo, momento en el que deja de listarse por no estar `pendiente`.

## Solapas PJN / MEV (`feat/novedades-judiciales-mev`)

Prototipo para validar con negocio — no tiene doc de Delta formal todavía. Pedido: que la
bandeja distinga el organismo de origen de cada novedad, dejando el modelo preparado para una
futura feature de "estado de sincronización por expediente/organismo" (detectar la inversa: una
actuación en SIAJ que no está o no se actualiza en el organismo) — **esa segunda feature no está
implementada**, esto solo deja el campo `origen_organismo` listo para reusarse ahí.

- **Campo nuevo**: `NovedadPJN.origen_organismo: OrganismoJudicial` (`'PJN' | 'MEV'`, no
  opcional). **No confundir con `NovedadPJN.origen`** (`'automatica' | 'manual'`, distingue
  cómo se detectó la novedad, no de qué organismo viene) — son dos campos independientes.
  `OrganismoJudicial` vive en `types/index.ts` con un comentario explícito marcándolo como
  reusable para la futura feature de sincronización.
- **Mock**: los 25 movimientos de `PJN_NOVEDADES_MOCK` y los que genera
  `simularConsultaManualPjn` quedan todos `origen_organismo: 'PJN'` (los primeros vía un
  `.map()` sobre el array crudo `PJN_NOVEDADES_RAW`, para no repetir el campo en los 25
  literales). No hay datos mock de MEV — la solapa MEV es un estado vacío real, sin
  inventar novedades.
- **Solapas, no un store nuevo**: `NovedadesPJN.page.tsx` agrega un estado `tabOrganismo:
  'PJN' | 'MEV'` (pill switcher, mismo patrón visual que el filtro Pendientes/Vencidas/Todas
  que ya tenía la página) que filtra `visibles` (la lista ya filtrada por rol) en un paso
  adicional (`visiblesOrigen`) **antes** de que corra el resto de la lógica existente
  (pendientes/vencidas/agrupamiento/selección masiva) — nada de eso se duplicó ni se tocó a
  nivel de store o de `pjn.store.ts`.
- **Solapa MEV**: estado vacío fijo ("Próximamente: novedades de la Mesa de Entradas Virtual
  (MEV)"), sin contadores, sin "Modo selección" ni el filtro Pendientes/Vencidas/Todas
  (no tiene sentido con la bandeja vacía) y sin el bloque de "Actuaciones en PJN sin cargar"
  (es específico de PJN por diseño — depende del Portal PJN, no existe su equivalente MEV).
- **Chip de organismo por novedad**: `NovedadPjnCard.tsx` (compartida por la bandeja central,
  el banner/pestaña del detalle de expediente y el modal de consulta manual) muestra un chip
  junto al tipo de movimiento — mismo patrón visual que el badge "PJN" del timeline / los
  badges "SOLICITUD"/"RESPUESTA" (`inline-flex ... rounded text-[9px] font-bold` + ícono):
  celeste `bg-[#e6f1fb] text-[#185fa5]` + ícono `refresh` para PJN, ámbar
  `bg-[#fdf3e3] text-[#b26a00]` + ícono `inbox` para MEV.
- **Contadores**: el badge de pendientes del Sidebar y la campana del Topbar
  (`notifsPjn` en `Topbar.tsx`) **no filtran por organismo** — cuentan pendientes de ambos
  (hoy solo hay PJN, así que no hay diferencia visible todavía). Es deliberado: las solapas son
  para navegar la bandeja, no para decidir qué notifica. El único contador por-notificación que
  sigue diciendo literalmente "Novedad PJN" es el chip del panel de la campana (`Topbar.tsx`,
  variable `esPjn`) — no se generalizó a "Novedad {organismo}" en esta iteración porque hoy
  todo lo que llega ahí es PJN; si se carga mock de MEV, hay que revisar ese chip.

## Pestaña "Novedades judiciales" en Detalle de Expediente (`NovedadesPjnTab.tsx`)

Agregado en `feat/integracion` (mergeada a `develop` el 2026-09-11, fuera del flujo Dev habitual
de esta sesión). Antes, `DetalleExpediente.page.tsx` mostraba las novedades pendientes de la
actuación inline, debajo de un banner colapsable (`mostrarPanelPjn`). Ahora es una pestaña más
(key `novedades_pjn` — sin renombrar, ver nota al pie de esta sección —, ícono `pjn`, ubicada
entre "Vinculados" y "Boga"), con label **"Novedades judiciales"** desde
`feat/novedades-judiciales-mev`:

- El banner de aviso arriba del contenido se mantiene (mismo conteo
  `novedadesDeEstaActuacion.length`), pero ahora solo se muestra cuando la pestaña activa **no**
  es la de novedades, y su botón "Revisar" navega a la pestaña (`setTab('novedades_pjn')`) en
  vez de expandir contenido inline. El texto del banner pasó de "N novedades detectadas por
  PJN" a "N novedades judiciales detectadas" (sin nombrar el organismo) porque ahora agrega
  ambos orígenes — el chip de `NovedadPjnCard` distingue cuál es cuál.
- **Sin solapas PJN/MEV acá adentro**: a diferencia de la bandeja central, esta pestaña es por
  expediente — un expediente tramita en un solo organismo, así que una solapa quedaría siempre
  vacía. En su lugar, cada card lleva el chip de organismo (ver sección de arriba). Nombrar la
  pestaña según el organismo de la causa quedó descartado: depende de saber por qué organismo
  tramita cada expediente, dato que todavía no existe en SIAJ (llegaría con la futura feature
  de "estado de sincronización").
- `NovedadesPjnTab.tsx` reproduce la misma lógica de agrupamiento por `corrida_id` que tenía el
  banner expandido (grupos ordenados por `fecha_deteccion` desc, items internos por
  `row_index`), renderizando `NovedadPjnCard` con `mostrarActuacion={false}` — mismo componente
  que usa la bandeja central y el modal de consulta manual.
- El badge numérico de la pestaña usa el mismo `novedadesDeEstaActuacion.length`.

**Nota sobre la key `novedades_pjn` sin renombrar:** es la key del `Tab` (union type),
del `tabCounters`, de los `if`/`onClick` que la referencian y del `?tab=` de deep-link — 
renombrarla era mucho más invasivo que cambiar un label, y no tiene ningún efecto visible para
el usuario (solo el label importa). Si en algún momento se justifica el renombre completo,
tocar `DetalleExpediente.page.tsx` líneas del `type Tab`, el array `TABS`, `tabCounters` y los
tres usos de `setTab`/`tab ===`.

## Panel de credenciales PJN / MEV (Configuración → Integración)

También agregado en `feat/integracion`: `src/pages/Configuracion/IntegracionPanel.tsx`, con un
grupo nuevo "Integración" en `tablas.config.ts` (tipo de tabla `integracion`, fuera del patrón
genérico `CatalogoPanel` — ver `CLAUDE_root.md` sección 17).

- Gestiona 2 credenciales mock (usuario automático PJN y usuario automático MEV) con política de
  vencimiento fija por sistema (PJN 200 días, MEV 90 días desde `fecha_actualizacion`), barra de
  progreso y alerta cuando quedan ≤15 días o ya venció.
- "Actualizar credencial" abre un modal para cambiar usuario/contraseña/descripción; al guardar
  reinicia el contador de vencimiento a la política del sistema.
- **100% mock**: estado en `useState` local del componente (no en un store), sin persistencia
  entre recargas y **sin conexión real** con el Portal PJN/MEV ni con el mecanismo de scraping
  automático que describe el resto de este documento — ni siquiera está cableado al mock de
  `pjn.store.ts`. Es un panel de administración visual, nada más.

## Datos del mock

27 movimientos **ficticios** con el estilo de la salida del script (los JSON reales tienen datos
personales y no se copian al repo). Fechas relativas a hoy; una sola vencida (PJN_001).

| Letrado | Actuación | Nota |
|---|---|---|
| Casano (UR_004) | C-0100/2026 | demanda con BLG; una corrida vencida y una reciente con bastante «Información» |
| Casano | C-0601/2026 | BLG `61.204/2026/1` de la anterior (actuación nueva) |
| Casano | C-0505/2026, C-0507/2026 | otras civiles |
| Pires (UR_012) | L-0100/2026, L-0601/2026 | laborales (L-0601 es nueva) |

Causas sin cargar: las 3 anteriores más un BLG (`CIV 70.011/2026/1`). No hay movimientos Penales,
así que Desideri no tiene novedades. Coordinador y Referente no tienen causas asignadas: ven la
bandeja sin movimientos (sí las alertas).

## Consulta manual on-demand (`origen: 'manual'`)

Problema de negocio que resuelve: el flujo automático depende de que la actuación esté en
los favoritos del usuario scraper del PJN. La consulta manual le permite al letrado, desde
una actuación puntual, pedir "consultá el PJN ahora" ingresando su propio usuario/contraseña
del Portal PJN (que en el diseño real se le pasaría a "la empresa del script" junto con el
número de causa; en este prototipo es **100% simulado en frontend**, no hay llamada real a
nada externo).

- **Puntos de entrada**: menú "+" de `DetalleExpediente.page.tsx` y menú "⋮" de una fila en
  `BandejaAbogado.page.tsx`, ambos con `show: !!exp.numero_causa` (sin causa cargada, no
  aparece el ítem). Los dos abren `ConsultarNovedadPjnModal`.
- **`simularConsultaManualPjn(expediente, credenciales)`** (`pjnNovedades.mock.ts`): simula
  ~1.2s de latencia y devuelve `{ corridaId, novedades }`. Tres desenlaces:
  - Éxito con 1-3 novedades nuevas (`corrida_id: RUN_MANUAL_<expediente.id>_<timestamp>`,
    `origen: 'manual'`, `estado: 'pendiente'`) — ocurre la mayoría de las veces para que la
    demo luzca bien.
  - Éxito vacío (`novedades: []`).
  - Error (`Promise` rechazada) si `credenciales.contrasena` (trim + lowercase) es `'error'`
    — sentinel para poder mostrar el caso de falla en demo a pedido.
- **`usePjnStore.consultarNovedadIndividual(expediente, credenciales, usuarioId)`**: primero
  chequea el cupo diario (ver "Límite de consultas manuales diarias" abajo), luego llama al
  mock, agrega las novedades resultantes a `novedades` en el state (mismo array que alimenta
  la bandeja central, el banner y los badges — por eso una consulta manual exitosa se refleja
  ahí también sin lógica extra) y devuelve el `corridaId`. Los errores (sin cupo o
  credenciales inválidas) no se capturan acá — se propagan para que el modal los maneje.
- **`ConsultarNovedadPjnModal.tsx`**: 4 estados internos (`form` → `cargando` → `resultados`
  | `error`). En `resultados` filtra `usePjnStore().novedades` por el `corridaId` devuelto y
  renderiza una `NovedadPjnCard` por cada una (mismo componente, `mostrarActuacion={false}`,
  sin selección — ver "Selección masiva" arriba) — Aplicar/Descartar funciona igual que en el
  resto del módulo. Usuario y contraseña viven solo en `useState` local del modal y se
  descartan al cerrar o reintentar; nunca se persisten (ni state global ni localStorage).
- **Fuera de alcance** (igual que el resto del módulo): integración real con el Portal PJN,
  persistencia de novedades o credenciales, clasificación automática (Nivel 2).

## Pendiente / próximas etapas

- **Estado de sincronización por expediente/organismo** (próxima feature, todavía no
  implementada): detectar la inversa de lo que ya hace este módulo — una actuación cargada en
  SIAJ que no está o no se actualiza en el organismo (PJN o MEV) que le corresponde. El campo
  `origen_organismo`/`OrganismoJudicial` de "Solapas PJN / MEV" (arriba) se dejó pensado para
  reusarse ahí, pero el diseño real de esa feature no está hecho.
- Sin integración real con el Portal PJN — todo el flujo de detección es mock (novedades y
  alertas de "causa sin cargar" por igual).
- **Credenciales PJN/MEV** (Configuración → Integración, `IntegracionPanel.tsx`): panel 100%
  mock, sin backend ni conexión real con el Portal PJN/MEV — ver sección arriba.
- Sin persistencia — las novedades, las alertas, sus estados (aplicada/descartada/resuelta)
  y el contador de consultas manuales diarias viven solo en memoria del store
  (`usePjnStore`), se pierden al recargar (el cupo diario "se resetea gratis" al recargar,
  en el mock — no es un problema real hasta que haya backend).
- **Visibilidad de la alerta "causa en PJN sin cargar"** (`filtrarAlertasActuacionesPorRol`):
  pendiente de definición de negocio (reunión 2026-09-01) sobre a quién le llega — ver
  detalle en la sección de arriba.
- **NO** hay flujo de alta de expediente conectado a la alerta, y no es un pendiente:
  decisión de negocio explícita (ver "Causa en PJN sin cargar en SIAJ" arriba). Mesa carga
  el expediente por el Alta de Expediente normal, sin relación con la alerta.
- **Nivel 2** (fuera de alcance de esta etapa, decisión de negocio pendiente): clasificar
  automáticamente los movimientos crudos (equivalente al viejo `TipoCambioPJN`), priorizar
  los sustantivos sobre el ruido de estado interno (`EN DESPACHO`/`EN LETRA`/`EVENTO`/`PASE`),
  y eventualmente sugerir acciones por tipo (como hacía `aplicarNovedad` antes del rediseño).
  El caso `RUN_C0100_20260718` del mock quedó armado a propósito para argumentar esto en demo.
