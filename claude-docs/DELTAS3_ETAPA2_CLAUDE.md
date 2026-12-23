# Deltas 3 — Etapa 2 · Estado de implementación en el prototipo

> Contexto para próximas sesiones. Fuente: `docs/SIAJ_Deltas _Mejoras_Etapa2 (1).docx`
> (documento "Deltas 3", 14 deltas) + `docs/SIAJ_Estados_Tareas_v2.xlsx` (catálogo de tareas).
> Rama: `feat/deltas3-etapa2-pendientes` (desde `develop`, 2026-11-03).
> Pendiente: reeditar el .docx para que quede más prolijo; después se suman mejoras nuevas.

## Resumen

Al 2026-11-03 los 14 deltas del documento están implementados en el prototipo.
Antes de esta rama ya estaban completos 6, 11 y 12, y parcialmente 2B y 4A/4C. El resto se
implementó en esta rama.

| # | Delta | Estado | Dónde |
|---|---|---|---|
| 1 | Tipo de Intervención obligatorio + "Actuación de Oficio" (Penal) | ✅ esta rama | `catalogos.ts` (`TIPOS_INTERVENCION_PENAL`, TI_005), `tablas.config.ts`, `formularios.ts` (`required`), `useAltaForm.ts` (validate), `AltaExpediente.page.tsx` |
| 2 | Edición de Datos: intervención obligatoria / sin "Tipo de Solicitud" / Tipo de lanzamiento bloqueado | ✅ | `DatosTab.tsx` (`save()` bloquea sin intervención). 2B y 2C ya estaban; se limpió el mock P-0100 que seguía con `abg_tipo_solicitud` |
| 3 | DESARCHIVADO en C/L y Penal + causal obligatoria | ✅ esta rama (C/L) | Penal ya existía. C/L: `estadosProcesales.ts` (`ESTADO_DESARCHIVADO`), `DetalleExpediente.page.tsx`, `TimelineTab.tsx` |
| 4 | Timeline C/L: editar/eliminar, desarchivado, 2 actividades, sin Queja | ✅ | Desarchivado C/L en esta rama; el resto ya estaba |
| 5 | Lanzamiento Judicializado: 11 estados + bifurcación por vulnerabilidad | ✅ esta rama | Se eliminó `TRASLADO_DEFENSOR_OFICIAL` |
| 6 | Timeline Penal: reply/editar/eliminar, 10 solicitudes, badge | ✅ | Faltaba 6B: Diligenciamiento e Interposición de Recurso en `TimelinePenal.tsx` (agregado en esta rama) |
| 7 | Iniciar Querella bloqueado sin intervención | ✅ esta rama | `DetalleExpediente.page.tsx` (`querellaBloqueada`) |
| 8 | Tareas y estados C/L | ✅ esta rama | `estadosProcesales.ts`, generado desde el Excel |
| 9 | Catálogos nuevos (tipo de juicio / tipo de hecho) | ✅ esta rama | `catalogos.ts`, `configuracion.store.ts`, `formularios.ts` (`catalogo`) |
| 10 | Agrupador de causa del Oficio Penal | ✅ esta rama | `utils/numeroCausa.ts`, `expedientes.store.ts` (`renombrarAgrupador`), `DatosTab.tsx` |
| 11 | Configuración: matrículas Tomo/Folio + switch activo | ✅ (previo) | commit `ebe0648` |
| 12 | Montos múltiples | ✅ (previo) | `feat/montos-multiples` — ver `docs/DELTA_Montos_Multiples.md` |
| 13 | Finalización del antecedente en "Iniciar Juicio" | ✅ esta rama | `DetalleExpediente.page.tsx`, `estadosProcesales.ts`, `alertas.ts`, `homeShared.tsx`, `BandejaAbogado.page.tsx` |
| 14 | Eliminar "Pedido de Causa Penal" | ✅ esta rama | `catalogos.ts` (`activo: false`), `useAltaForm.ts`, mock C-0524 eliminado |

---

## Detalle por delta (lo que hay que saber para tocarlo de nuevo)

### Delta 1 / 2A — Tipo de Intervención
- **Cambia la regla de negocio** "único campo obligatorio al alta = N° EE/Memo GDE". Ahora son
  dos: **N° EE/Memo GDE + Tipo de Intervención**.
- En el Alta, `validate()` agrega el error `mesa_tipo_intervencion`, muestra un toast y un texto
  rojo bajo "Datos de Recepción".
- En la edición de Datos, `save()` no guarda si el campo está vacío (toast) y el label muestra `*`.
- Penal: Denunciante · **Actuación de Oficio** · Sin Intervención (`TI_005`). Civil/Laboral no cambia.
- No se tocó Principal → "Por rol": "Actuación de Oficio" no tiene barra propia.

### Delta 3 / 4B — DESARCHIVADO en Civil/Laboral
- **Sub-estado transitorio común**, fuera de los ciclos: `ESTADO_DESARCHIVADO` en
  `estadosProcesales.ts`. `getEstadoProcesal(tipo, 'DESARCHIVADO')` lo devuelve para cualquier tipo.
- Se entra desde cualquier estado terminal: `esArchivado` del ciclo (FINALIZADO, TERMINADO,
  DEVUELTO_SECTOR_REQUIRENTE) o, en tipos sin ciclo, `ARCHIVADO/ARCHIVADA/CERRADO/CUMPLIDO/COMPLETADA/FINALIZADO`.
- El modal Cambiar estado tiene una rama propia (`esTerminalCL` / `enDesarchivadoCL`):
  - En un terminal, la opción es "Desarchivar actuación". Los tipos sin ciclo conservan además su lista de estados.
  - En DESARCHIVADO, la única opción es "Volver a archivo (<estado previo>)".
- El estado terminal se guarda en `Expediente.estado_previo_desarchivo` y se limpia al volver.
- Se admite **una** actividad genérica: el botón "Nueva Actividad" se deshabilita cuando ya hay
  actividades en el período actual del feed. Mismo criterio que Penal.
- Hay un banner ámbar en el timeline. El stepper sigue marcando el estado terminal previo.
- Los dos movimientos quedan como movimiento de sistema: "Cambio de estado: X → Desarchivado" y
  "Cambio de estado: Desarchivado → X".

### Delta 5 — Lanzamiento Judicializado (11 estados)
- INICIO → CONSTATACIÓN JUDICIAL → [TRABA DE LITIS] → SENTENCIA DE LANZAMIENTO → APELACIÓN →
  SENTENCIA DE CÁMARA → REF → SENTENCIA FIRME → MANDAMIENTO LIBRADO → LANZAMIENTO EFECTIVIZADO → TERMINADO.
- **Se eliminó `TRASLADO_DEFENSOR_OFICIAL`**, el estado extra que no estaba en el documento. El
  traslado a Defensor Oficial pasó a ser una **tarea** de Constatación Judicial (así lo trae el Excel).
- Bifurcación (`RAMIFICACIONES_POR_CODIGO.CONSTATACION_JUDICIAL = ['SENTENCIA_LANZAMIENTO', 'TRABA_LITIS']`):
  en el select se ven "Sin personas vulnerables → Sentencia de Lanzamiento" y "Con personas
  vulnerables → Traba de Litis" (`LABEL_RAMA`).
- El label del estado ahora es solo "Sentencia de Lanzamiento" (antes decía "(sin vulnerables — directo)").
- El circuito Comercial (`SALTOS_LANZAMIENTO_COMERCIAL`) no se tocó. **El documento no lo menciona**:
  conviene confirmar con negocio si sigue vigente.

### Delta 7 — Iniciar Querella
- Si `mesa_tipo_intervencion` está vacío o es "Sin Intervención", la opción del menú `+` aparece
  deshabilitada con una leyenda, y `confirmarNuevaQuerella()` también lo bloquea.
- El mock P-0101 (Carta SAE) ahora tiene `mesa_tipo_intervencion: 'Denunciante'` para que la demo siga funcionando.

### Delta 8 — Tareas y estados C/L (desde el Excel)
- **Fuente única: `docs/SIAJ_Estados_Tareas_v2.xlsx`.** Los ciclos se **regeneraron completos**,
  no se aplicaron cambios incrementales: los 4 de Demanda (hojas 1–4) y Lanzamiento Judicializado (hoja 6).
  Lanzamientos (hoja 5) se cargó a mano.
- Script de regeneración: lo usé desde el scratchpad de la sesión, no está en el repo. Lógica:
  1. Volcar el xlsx: hojas → filas `Estado | Tarea`.
  2. Mapear cada nombre de estado al código: `PRUEBA` → `EN_PRUEBA` en las demandadas y `PRUEBA` en
     las actoras; `APELACIÓN` → `APELACION_LANZ` en LJ; etc.
  3. **Descartar los títulos de sección** numerados en mayúsculas ("4. ETAPA PROBATORIA",
     "6. SENTENCIA 1° INSTANCIA- FAVORABLE"…): 9 en la hoja 1 y 6 en la hoja 2.
  4. Limpieza mínima: se quita la numeración heredada ("4.1 ", "4..4 ") y el guion colgante final.
  Si el Excel cambia, se puede rehacer el script con estas reglas.
- Cantidad de tareas: Demanda Civil demandada 101 · Laboral demandada 99 · Civil actora 136 ·
  Laboral actora 131 · Lanzamiento Judicializado 46.
- **Flujo de las Demandas corregido según el documento:** SENTENCIA_1_FAV y SENTENCIA_1_DESFAV → APELACION;
  SENTENCIA_2_FAV y SENTENCIA_2_DESFAV → REF; REF → EJECUCION_SENTENCIA. Antes las ramas favorables
  saltaban directo a EJECUCION_SENTENCIA.
- **ASIGNADO → EN ANÁLISIS (7 tipos A/B):** las tareas de análisis pasaron de ASIGNADO a EN_ANALISIS.
  ASIGNADO queda sin tareas, como en el resto de los ciclos.
- **Devuelto al Sector Requirente:** 4 tareas en los 7 tipos. Hay un único `DEVUELTO_SECTOR`;
  se eliminaron `DEVUELTO_SECTOR_A/B`.
- Lanzamientos (ciclo A) tiene su propio Acuerdo Extrajudicial (8 tareas, según el Excel). Los otros
  tipos A siguen con el compartido de 13 tareas.
- **Para revisar con negocio** (se cargaron tal cual vienen en el Excel):
  - Filas que parecen sub-títulos y no tareas: "Ofrecimiento de prueba:", "Prueba informativa",
    "Prueba pericial", "SI se deniega:", "Otra prueba".
  - El Excel no cubre Cobro de Cánones, Reclamo a Contratistas, Recuperos, Ejecución de Pólizas,
    Consignaciones ni Desafueros. Esos tipos conservan sus tareas; solo cambiaron el paso de
    ASIGNADO a EN ANÁLISIS y las 4 tareas de Devuelto.

### Delta 9 — Catálogos
- Tipo de Juicio (Configuración): +4 valores (JUI_011–014). El select del formulario de Demanda
  Laboral ya los tenía.
- Tipo de Hecho Demanda Civil y Demanda Laboral (Configuración): +5 valores cada uno
  (`TIPOS_HECHO_DEMANDA_DELTA9`).
- **Nuevo mecanismo:** `CampoFormulario.catalogo` (clave de `configuracion.store`). Si el campo lo
  tiene, las opciones del select salen del catálogo (solo activos, y se conserva el valor ya cargado)
  vía `opcionesDeCampo()` en `FormularioDinamico.tsx`, usado también en DatosTab.
  Hoy solo lo usa `abg_tipo_hecho` de DEMANDA_CIVIL y DEMANDA_LABORAL.
  - Por eso Demanda Civil pasó de texto libre a select.
  - Demanda Laboral ahora muestra los 10 valores del catálogo, porque los 5 viejos (Despido, etc.)
    estaban en Configuración aunque el form solo ofrecía los 5 nuevos.

### Delta 10 — Agrupador de causa del Oficio Penal
- Regla `calcularAgrupadorOficioPenal()`: N° de Causa > N° de IPP > N° de Sumario.
  El resultado es el valor de `numero_causa`.
- En DatosTab, al guardar, el agrupador solo se recalcula si **cambió alguno de los 3 campos**.
  Así un agrupamiento manual ("Agrupar a causa") no se pisa al editar otros datos.
- Si cambia y había agrupador previo, `renombrarAgrupador(anterior, nuevo)` re-agrupa **todas** las
  actuaciones que tenían el valor anterior. Funciona en los dos sentidos: si se vacía la Causa,
  vuelve a IPP/Sumario.
- IPP y Sumario son mutuamente excluyentes en la edición: con uno cargado, el otro queda deshabilitado.
- Demo: P-0100 tiene solo IPP. Al cargar "N° de Causa" en Datos, el agrupador pasa de IPP a la causa.
- El Alta del prototipo no persiste la actuación (`submit()` solo navega), así que la regla se ve en la edición.

### Delta 13 — "Iniciar Juicio" crea siempre una actuación derivada
- **Cambia la regla anterior** "parchea el expediente actual salvo LANZAMIENTO". Ahora los 7 tipos
  crean una actuación nueva:
  - COBRO_CANON, RECLAMO_CONTRAT, RECUPERO, EJECUCION_GAR → `DEMANDA_CIVIL_ACTORA`
  - CONSIGNACION, DESAFUERO → `DEMANDA_LABORAL_ACTORA`
  - LANZAMIENTO → `LANZAMIENTO_JUDICIALIZADO`
- Id de la derivada: `C|L-DA######` para las demandas, `C-LJ######` para el lanzamiento.
- La derivada:
  - Arranca en ASIGNADO con el set completo de `campos_mesa` del modal.
  - Lleva `antecedente_id`, `es_juicio_iniciado` y `fecha_inicio_juicio = hoy`; el timer de impulsorio corre acá.
  - Tiene un vínculo `ANTECEDENTE` hacia el origen y usa `es_principal = tieneCausaReal`.
  - Al confirmar se navega a ella.
- El antecedente:
  - Queda con `es_juicio_iniciado`, `es_principal: false`, la causa común e `id_juicio_derivado`.
  - Tiene un vínculo `JUDICIALIZADO` y una actividad que deja registro.
  - `getAlertaTimer` ignora a cualquier actuación con `id_juicio_derivado`.
  - Ya no ofrece de nuevo "Iniciar Juicio".
- En el header se agregaron los botones "Ver juicio X →" (en el antecedente) y "Antecedente X →" (en la derivada).
- **Tipos nuevos en el catálogo:** `DEMANDA_CIVIL_ACTORA` y `DEMANDA_LABORAL_ACTORA` (TPG_024/025,
  `soloDesdeJuicio: true`). Antes no existían en `TIPOS_GESTION` ni en `TipoGestion`.
  Usan el formulario de la demanda de su fuero (`ALIAS_FORMULARIO` en `formularios.ts`).
- **El Alta filtra `soloDesdeJuicio`**: ni Lanzamiento Judicializado ni las demandas de parte actora
  se pueden dar de alta a mano. Antes LJ aparecía en el alta.
- **Estado final del antecedente:** `FINALIZADO_ANTECEDENTE` (esArchivado, sin tareas), agregado a
  los 7 ciclos A/B (`TIPOS_ANTECEDENTE`). Solo se llega en cascada.
- **Cascada** (`confirmarCausal`): al finalizar la derivada, el antecedente pasa a FINALIZADO con el
  movimiento "Cambio de estado: X → Finalizado" y la descripción "Finalizado en cascada… Causal: …".
  - Guarda `causal_finalizacion`.
  - Si el antecedente ya estaba archivado (Devuelto o Finalizado), no se lo toca.
- **Advertencia blanda "Tareas pendientes"** (modal Volver / Continuar igual, nunca bloquea):
  - Al finalizar la derivada, si el antecedente tiene tareas sin resolver en su estado actual.
  - Al llevar un tipo antecedente a un estado archivado: desde EN_ANALISIS o desde JUICIO_INICIADO
    (nueva rama `JUICIO_INICIADO → DEVUELTO_SECTOR_REQUIRENTE`). En ese caso no aplica el bloqueo duro por tareas.
- **Clasificación Activos/Archivados:** `ESTADOS_CERRADO` (Bandeja y Principal) ahora incluye
  FINALIZADO, TERMINADO y DEVUELTO_SECTOR_REQUIRENTE. Antes una demanda finalizada contaba como activa.

### Delta 14 — "Pedido de Causa Penal"
- `TIPOS_GESTION` → `activo: false`. No se ofrece en el alta (el filtro es `t.activo !== false`) y en
  Configuración → Tipos de Gestión aparece con el badge "Inactivo".
- Se mantienen el tipo, el formulario y las etiquetas para el histórico.
- Se eliminó el mock C-0524/2026 (decisión de Cristian).
- Antes había una sugerencia de pasarlo al módulo de solicitudes; quedó superada por esta baja.

---

## Verificación realizada (2026-11-03)
- `npx tsc --noEmit -p tsconfig.app.json` y `npm run build` sin errores. El repo no tiene config de ESLint.
- Probado en el navegador (vite dev):
  - C-0043 → Iniciar Juicio (Operativo): crea C-LJ######.
  - Bifurcación en Constatación con los labels nuevos.
  - Finalizar la derivada: aparece el modal "Tareas pendientes" del antecedente y, con Continuar igual,
    el antecedente queda FINALIZADO con la actividad de cascada.
  - Desarchivar el antecedente: una actividad; después el botón queda deshabilitado; Volver a archivo → FINALIZADO.
  - P-0100: el timeline muestra las 2 solicitudes ("Sin completar" en 1). Con N° de Causa cargado,
    el agrupador pasa de IPP a 45201/2026 y Sumario queda bloqueado.
  - Alta: no aparecen Pedido de Causa Penal ni los derivados; Penal ofrece "Actuación de Oficio".

## Cambios posteriores a los deltas (misma rama)
- **2026-11-03 — Acuerdo Extrajudicial → Finalizado.** Antes, Acuerdo Extrajudicial no tenía salida: solo se
  podía retroceder. Cristian definió que pasa a Finalizado. `siguiente: 'FINALIZADO'` en el acuerdo compartido
  y en el de Lanzamientos (los 5 tipos del ciclo A).
  - Si quedan tareas sin resolver, aplica la advertencia blanda de "Tareas pendientes", porque Finalizado es
    un estado archivado de un tipo antecedente.
  - "Reactivar gestión" sigue siendo un retroceso a En Análisis, con motivo obligatorio.

- **2026-11-03 — Mediaciones y SECLO con ciclo propio y bifurcación.** Los estados salen de
  `docs/Estados_PRD.xlsx`, que lista los estados de producción por tipo con su clasificación ACTIVO/ARCHIVADO.
  - Antes no tenían ciclo: se elegía libremente un estado de `ESTADOS_POR_TIPO`.
  - Ciclo nuevo: `ASIGNADO → EN_ANALISIS → [SOLICITUD_INFORMACION] → CUMPLIDO_ACUERDO | CUMPLIDO_SIN_ACUERDO`.
    Los dos últimos son finales (esArchivado), cuentan como archivados y se pueden desarchivar.
  - Bifurcación en `getRamificaciones` (`TIPOS_CICLO_ACUERDO`):
    - Desde En Análisis: Solicitud de Información, Cumplido (acuerdo) o Cumplido (no acuerdo).
    - Desde Solicitud de Información: solo el resultado.
  - Sin tareas, porque el Excel de tareas no las define.
  - Mocks para probar: C-0526/2026 (Mediación en En Análisis) y L-0527/2026 (SECLO en Solicitud de Información).
  - **Supuestos a confirmar:**
    - El estado "Archivado" que figura en PRD para estos tipos no se incluyó.
    - "Solicitud de información" se tomó como opcional.
    - El campo "Resultado" del formulario de Mediación (Pendiente/Acuerdo/Fracasó…) quedó redundante con el estado.
- **2026-11-03 — Defensa Civil con ciclo propio y bifurcación.** Estados de `Estados_PRD.xlsx` + decisión
  de Cristian para lo que PRD dejaba abierto. Antes no tenía ciclo: lista libre de `ESTADOS_POR_TIPO`.
  - Ciclo nuevo:
    `ASIGNADO → EN_ANALISIS → ASUME_REPRESENTACION → FINALIZADO | NO_ASUME_REPRESENTACION`
    (No asume representación es final).
  - Bifurcación desde En Análisis en `getRamificaciones`.
  - "Asume representación" pasa a Finalizado. PRD tenía la duda "¿dispara vinculación a juicio?";
    Cristian definió que no, que es un estado simple.
  - Sin tareas.
  - Mock para probar: C-0528/2026 (En Análisis).
- **`Estados_PRD.xlsx` como referencia:** está en `docs/` y es la fuente para las bifurcaciones que faltan.
  Ojo: refleja producción *antes* de los Deltas 3 (todavía tiene Recurso de Queja y el Lanzamiento
  Judicializado viejo de 6 estados), así que no pisa lo definido en los deltas.

## Cambios del 2026-11-05 (misma rama, sin commit)
- **Notificación de campana a Mesa SACO al "Iniciar Juicio".** `confirmarIniciarJuicio()` crea una notificación
  `INICIO_JUICIO` para **cada usuario con `rolBD === 'adm_mesa'`** (5 en `usuarios.ts`). Apunta a la derivada.
  `Topbar.tsx` la muestra con badge violeta "Juicio iniciado". También se corrigió el id de
  `agregarNotificacion` (`NTF_<ts>_<rand>`): al notificar a varios en el mismo ms salían keys duplicadas.
- **Adjuntos múltiples** (sin tocar el Alta). `utils/validarAdjuntos.ts` + `components/ui/AdjuntosInput.tsx`.
  Aplica en: Nueva actividad (C/L), panel de Tarea, solapa Documentos, y campos con archivo de las Solicitudes
  Penales. `Actividad.adjuntos` / `Tarea.adjuntos` (`AdjuntoRef {nombre,size}`); `adjunto_nombre` queda como legado y
  `adjuntosDeActividad()` unifica ambos al mostrar.
  - **Bloqueo de video**: suelto (extensión o MIME `video/*`) y dentro de `.zip`, incluso anidados (3 niveles).
    Se lee el directorio central del ZIP a mano y los anidados se descomprimen con `DecompressionStream`. Un zip
    ilegible, con contraseña o ZIP64 **se rechaza** (no se puede verificar). Solo se mira la extensión de las
    entradas: no se inspeccionan los bytes (un video renombrado a .pdf pasaría).
  - También múltiples: los campos `upload` de los **hitos penales** (`CampoUpload` en `TimelinePenal.tsx`; antes era
    un recuadro decorativo sin input; el valor guardado es la lista de nombres separada por `\n`) y la respuesta de
    solicitudes en `/tareas` (`RespuestaSolicitud.adjuntos`; cada adjunto va también a Documentos del expediente).
  - Quedan con un solo archivo, a propósito: el Alta y el adjunto del chat de Boga (lee el texto de un documento).
- **Vencimiento de actividad genérica.** Menú de la actividad: "Marcar vencimiento cumplido" → reutiliza
  `estado: 'COMPLETADA'` (el mismo que usa Agenda); `alertas.ts` ignora las COMPLETADAS. En Editar: botón
  "Quitar vencimiento" (borra vencimiento y aviso). La tarjeta ahora muestra el chip "Vence / Vence hoy / Venció /
  Vencimiento cumplido" (antes el vencimiento de una actividad no se veía en la tarjeta). El log de auditoría guarda
  `null` cuando se quita un campo (`JSON.stringify` descartaba los `undefined`).
  - Solo aplica a C/L: las genéricas Penal no tienen campo de vencimiento.
  - Ojo, bug previo no tocado: Agenda llama `editarActividad(..., Number(ev.actividad_id), ...)` y `actividad_id` es
    el id string de la actividad, no el índice → "Marcar cumplido" desde Agenda probablemente no hace nada.
- **Exportar bandejas a Excel.** La del Letrado ya existía (`exportarBandejaExcel`). **Mesa SACO no la tenía en
  ninguna rama**: se agregó `exportarMesaSacoExcel` + botón en `MesaSaco.page.tsx` (lista plana filtrada, 9 columnas).
  Estaba documentado como **Delta 18** (Parte A) en el docx. **2026-11-12: se retiró del docx de Deltas** (sección, fila
  del índice y 2 capturas); pasa al documento de cambio aparte. La numeración queda 17 → 19. El Excel del Letrado
  suma las columnas Tipo de Juicio y Tipo de Hecho. **El Delta 20 (adjuntos múltiples + bloqueo de video) también se
  retiró del docx el 2026-11-12** y pasó al mismo documento de cambio (`docs/Cambio_Bandejas/`); numeración 19 → 21.
- **Documentación en el docx** (`docs/Deltas3_Etapa2/SIAJ_Deltas3_Etapa2.docx`): Delta 18 exportar bandejas (Parte A),
  **19** campana a Mesa SACO (Parte B), **20** adjuntos múltiples + video y **21** vencimiento (Parte C). Cada uno con
  placeholders "CAPTURA PENDIENTE" (21 en total en el documento). Se agregaron también al índice y a los textos de
  portada ("7 deltas nuevos, 15 a 21"). Sin Word para renderizarlo: validado por XML y mammoth.

## 2026-11-17 — El documento de cambio de bandejas vuelve a los Deltas (post-producción)
- Desarrollo estimó el doc de cambio v2 (`Desktop/SIAJ_Documento_de_Cambio_Bandejas_v2.docx`, 16/11), pero se decidió
  **no pedir ningún cambio antes de producción**: todo pasa a este docx, para aplicar después de la puesta en producción.
- El docx se regeneró desde la versión de HEAD (que todavía tenía los Deltas 18 y 20). Script en el scratchpad de la sesión.
  - **18** reescrito según la v2: exporta solo las filas filtradas (sin completar causa ni "Incluido por"), con
    Tipo de Juicio y Tipo de Hecho. Mesa SACO **suma Estado**: era una omisión, la marcó desarrollo. Referencia GDE, Línea y SIGEJ son solo de Mesa.
  - **20** (adjuntos múltiples + video) restaurado tal cual.
  - Nuevos: **29** filtro Carátula/Remitente · **30** Tipo de Juicio/Hecho en la bandeja del Letrado (Parte A) ·
    **31** renombre "Elevación a Juicio" → "Requerimiento de Elevación a Juicio (Etapa Intermedia)" (Parte B; no aplica al
    prototipo, que no tiene ese estado) · **32** actividades procesales de ese estado (Parte C, **a definir con Penal**).
  - El renombre "Carta SAE Suceso/Denuncia" no se documenta: ya lo implementó desarrollo.
  - El Excel modelo se copió a `docs/Deltas3_Etapa2/SIAJ_Modelo_Excel_Bandejas.xlsx`.
- Prototipo alineado: `construirFilasBandejaExport(items)` ya no completa causas; los dos Excel usan `labelEstado` y Mesa suma Estado.

## Documentos reeditados — `docs/Deltas3_Etapa2/` (2026-11-03)
- **`SIAJ_Deltas3_Etapa2.docx`** — reedición del documento de Deltas 3, con el mismo formato y estilo.
  - Organizado en 4 partes:
    - A: Alta y datos — deltas 1, 2, 10, 12, 14.
    - B: Ciclos de estados — 3, 5, 8, 13, 15, 16, 17.
    - C: Línea de tiempo — 4, 6, 7.
    - D: Catálogos — 9, 11.
    - Anexos.
  - Se mantiene la numeración original y se suman los **Deltas 15** (Acuerdo Extrajudicial → Finalizado),
    **16** (Mediaciones/SECLO) y **17** (Defensa Civil).
  - Cada delta tiene: recuadro de HU y estado de implementación, el detalle, y las capturas existentes o
    placeholders "📷 CAPTURA PENDIENTE" (14 en total) para lo que todavía no tiene captura.
  - Cómo se construyó: no hay Word ni LibreOffice en la máquina. Se tomó el paquete del .docx original, se
    reutilizaron sus bloques XML (banners, tablas, capturas, objetos Excel embebidos) y se generaron los bloques
    nuevos con los mismos estilos (Arial; colores 1a7a8a / 2c5f6e / 1b3a5c / d6eaf8 / fff9c4).
  - Verificado: XML bien formado, referencias consistentes y apertura con mammoth. **No se renderizó en Word.**
- **`SIAJ_Deltas3_Estados_y_Tareas.xlsx`** — para desarrollo, generado desde `estadosProcesales.ts`.
  Hojas: Índice · Cambios · Estados · Bifurcaciones · Tareas · Catálogos.
  - Si cambian los ciclos, hay que regenerarlo. El exportador y el armado con exceljs quedaron en el
    scratchpad de la sesión, no en el repo.

## Para confirmar con negocio
1. Circuito Comercial del Lanzamiento Judicializado (saltos directos): no figura en los deltas.
2. Filas del Excel que parecen sub-títulos (ver Delta 8).
3. Tareas de los 6 tipos A/B que el Excel no cubre.
4. Si "Actuación de Oficio" debe tener barra propia en Principal → "Por rol".

## Delta 22 — Principal: filtro "Por letrado" (2026-11-05, rama `feat/principal-por-letrado`)
- Coordinador y Gerente: tercer segmento "Por letrado" junto a Mías / Mi área (o Todo), con desplegable de letrados
  (Coordinador: los que comparten alguna de sus áreas; Gerente: todos). Detalle técnico en `src/pages/Home/Home_CLAUDE.md`.
- Documentado como Delta 22 (Parte A) en el docx; 2 capturas pendientes. El docx ya cubre los deltas 1–22.

## Delta 23 — Rediseño visual del sidebar (2026-11-05, rama `feat/delta-sidebar`)
- Fuente: `claude-docs/SIAJ_Delta_Sidebar.docx` (probado en vivo sobre siajtest, 22/10/2026). Cambio solo visual: fondo `#0B2545`, texto
  `slate-200/300`, sombra lateral, bloque de marca en columna (`logoTrenes.svg` en blanco, `w-44`, y «SIAJ» 20px `tracking-[0.18em]` debajo),
  ítems con `rounded-lg px-3 py-2.5`, hover `bg-white/[.08]` y activo `bg-blue-500/[.22]` + barra izquierda `#60A5FA` (con `aria-current="page"`).
  El fondo del overlay vuelve a oscurecerse (`bg-black/40`), como indica el delta. Implementado en `src/components/layout/Sidebar.tsx`.
- Documentado como Delta 23 (Parte A) en `docs/Deltas3_Etapa2/SIAJ_Deltas3_Etapa2.docx`, con 1 captura pendiente. El docx cubre los deltas 1–23.
- Los ratios de contraste del delta (15,39 / 10,36 / 11,44) son del documento fuente; no se recalcularon.

## Delta 24 — Principal: tarjetas de indicadores más compactas (2026-11-05, rama `feat/delta-sidebar`)
- Pedido de Cristian ("ocupan mucho espacio"): las 5 KpiCard dejan de ser cuadradas (`aspect-square`, ~255 px) y pasan a ~105 px de alto:
  `px-3 py-3 gap-1.5`, círculo `w-8 h-8` (ícono 16), número `text-xl`. Sin cambios en etiqueta, grilla ni tarjeta destacada (navy). Es un ajuste
  propio del prototipo: el PRD las tiene cuadradas. `src/pages/Home/homeShared.tsx` (`KpiCard`).
- Documentado como Delta 24 (Parte A) en el docx, con 1 captura pendiente. El docx cubre los deltas 1–24.

## Delta 33 — Bandeja de Actuaciones: botón "Mis actuaciones" (2026-11-19, rama `develop`, sin commit)
- Origen: el filtro Letrado (desplegable con el catálogo) genera confusión; el prototipo tenía "★ Mis actuaciones" dentro del desplegable. Sin impacto
  en BD (filtra por el letrado asignado). Botón (chip) junto a "Urgentes", sincronizado con `filtros.letrado` (`BandejaAbogado.page.tsx`).
  Icono `star` (`StarIcon`) sumado a `src/components/ui/Icon.tsx`.
- **Para todos los roles**: el Letrado abre la bandeja con el botón activo (default `filtros.letrado = su id`; "Limpiar filtros" vuelve a eso).
  **Cambio de visibilidad en el prototipo**: el `poolBase` del Letrado pasó de "solo lo suyo" a "actuaciones de sus áreas" (como el Coordinador);
  ve la columna y el filtro Letrado y puede apagar el botón para ver las de sus pares. **Supuesto mío (alcance = sus áreas), a confirmar con negocio.**
- Documentado como Delta 33 (Parte A) en el docx, con captura del Letrado; índice y portada actualizados ("15 a 33", 19 deltas nuevos).
- Limitación del mock: Casano (UR_004) tiene todas las actuaciones activas de Civil, así que al apagar el botón no aparecen las de otros letrados.

## Deltas 31/32/34 — Penal: etapa Intermedia, hitos nuevos y REF (2026-11-19, rama `develop`, sin commit)
- Fuente: `Descargas/CUADRO SIAJ.xlsx` (hito **Excepciones**: 6 actividades Sí/No, en Instrucción y en Requerimiento de Elevación a Juicio; hito **Planteo de Nulidad**:
  Absoluta/Relativa, en todas las etapas) + pedido del REF como etapa. Todo en `src/data/etapasPenales.ts` (+ `grupo?` en `SubActividadPenal`, `types/index.ts`; encabezado
  "Hito: …" en el listado de Nueva Actividad de `TimelinePenal.tsx`).
- Ciclo penal ahora: En Análisis → Aceptado → Instrucción → **INTERMEDIA** («Requerimiento de Elevación a Juicio (Etapa Intermedia)») → Juicio → **REF** → Ejecución Penal → Archivo.
  `numero` de etapas: Instrucción 3, Intermedia 4, Juicio 5, REF 6, Ejecución 7, Archivo 8.
- INTERMEDIA lleva: Excepciones (I.1.x), Prueba, Conciliación, Reparación Integral, Probation, Apelación/Queja/Casación, **Elevación a Juicio** (se movió desde Instrucción; ya no está en INS) y Nulidad.
- REF: R.1 Análisis, R.2 Redacción, R.3 Presentación, R.4 Control formal, R.5 Concesión/denegación (SI_NO), R.6 Queja (si se deniega), R.7 Montos, + Nulidad. Basado en las 7 tareas del REF de Civil (`DC_REF_*`).
  Si se deniega → Queja; la tarea "SI se deniega:" de Civil está vacía en el Excel: se dejó así para validar con el negocio.
- Numeración provisional (I.x, R.x, 5.16/5.17, 3.3, 6.8, 7.2, 8.3). Los hitos nuevos usan el molde Sí/No (escrito, organismo, resolución, observaciones, plazo apelar).
- Docx: Delta 31 (estado implementado), Delta 32 reescrito (definido), **Delta 34** nuevo (REF, Parte B) con 3 capturas; índice y portada ("15 a 34", 20 deltas nuevos).
- OJO: `tsc --noEmit -p .` NO chequea nada (tsconfig raíz es de referencias). Usar `npx tsc --noEmit -p tsconfig.app.json`.

## Delta 27 corregido — "Cargada en SIGEJ" la marca Mesa SACO (2026-11-19, rama `develop`, sin commit)
- Cristian: la marca NO la pone el letrado; la marca **Mesa SACO** (da de alta la actuación en SIAJ, la carga después en SIGEJ y tilda que ya lo hizo) (`rolBD === 'adm_mesa'`). Antes estaba al revés (letrado sí, Mesa solo veía).
- Ahora: botón en el encabezado del detalle solo para Mesa, y en la Bandeja Mesa SACO la celda de la columna SIGEJ es un botón (Cargada / Pendiente) con `stopPropagation`
  (no abre la actuación). El resto de los roles ve la etiqueta verde "SIGEJ" sin botón. Cada cambio sigue quedando como movimiento en el timeline.
- Lógica compartida en `src/utils/cargadaSigej.ts` (`puedeMarcarSigej`, `alternarCargadaSigej`); la usan `DetalleExpediente.page.tsx` y `MesaSaco.page.tsx`.
- Texto del Delta 27 reescrito en el docx. **Pendiente:** rehacer la captura de la Bandeja Mesa SACO (la columna ahora son botones); el navegador no devolvía capturas.

## HCM-318 — Ajustes del 22/12/2026 al prototipo (rama `feat/hcm318-ajustes-22dic`)
Fuente: docs `docs/Deltas3_Etapa2/HCM-318/SIAJ_HCM-318_1..4_*.docx`, textos marcados «Ajuste 22/12/2026» (respuestas a desarrollo, GSP-1083).
- **Finalizar con tareas pendientes:** al confirmar la causal, si la propia actuación tiene tareas sin resolver (ni cumplidas ni "no procedente") en su estado actual,
  aparece «Tareas pendientes» (Volver / Continuar igual). Después, si corresponde, el aviso del antecedente. «Finalizado» ya no se deshabilita por tareas en curso
  cuando es el siguiente estado del ciclo (demandas y LJ).
- **Retroceso:** solo se ofrecen los estados recorridos (`src/utils/recorridoEstados.ts`, a partir de los movimientos «Cambio/Retroceso de estado»). No se puede
  volver a la rama no elegida. Es retroceso si el destino está en ese recorrido (ya no se compara la posición en la lista). Para lo que no tiene
  historial ver los ajustes del 23/12 (abajo).
- **Causales «Otra» / «Otro»:** aclaración obligatoria; se guarda como `Otra (texto)` en `causal_finalizacion`.
- **Título del movimiento al finalizar:** «X → Finalizado — Causal: …» para todas las causales, también en la cascada del antecedente.
- **Desarchivado:** sin cambios; «Volver a archivo» ya se puede sin cargar la actividad.
- **Pendiente:** punto de SIGEJ en actuaciones existentes (a confirmar con Mesa SACO).

## HCM-318 — Ajustes del 23/12/2026 al prototipo (rama `develop`)
Fuente: docs y Excel de `docs/Deltas3_Etapa2/HCM-318/`, textos marcados «Ajuste 23/12/2026» (consultas 18 a 22 de desarrollo, GSP-1083).
- **Punto 18, catálogo de tareas:** 647 tareas (hoja «Tareas» del Excel). Se quitaron 21 títulos y encabezados de las 4 Demandas y se actualizaron 212 textos a la
  redacción del Excel, con los mismos ID (`src/data/estadosProcesales.ts`). La hoja «Equivalencias» es para la migración de desarrollo.
- **Punto 19:** el estado «En Prueba» pasa a llamarse «Prueba» (el código no cambia).
- **Punto 20, retroceso sin historial:** se ofrecen todos los estados anteriores del ciclo, incluidas las dos ramas de cada bifurcación, y el letrado elige. Lo mismo
  para lo anterior al primer cambio registrado. Con historial no se ofrece la rama que no se eligió.
- **Punto 21:** Lanzamientos Judicializados ya coincidía con el doc 1; sin cambios.
- **Punto 22, «Mis actuaciones»:** el botón y la opción «★» del filtro dependen de tener letrado asociado, no del rol. Nuevo `Usuario.sinLetrado`, marcado en
  Mesa SACO (UR_028 a UR_031) y en los Referentes Tentori (UR_026) y Struzka (UR_027); López sí tiene. Reparto aprobado por Cristian. Letrado y Asistente abren con
  el botón activo; Coordinador y Referente, sin activar.
- **«Limpiar filtros»:** vuelve al estado inicial del rol, aunque se haya entrado por un enlace de la Principal, y vacía el buscador.
