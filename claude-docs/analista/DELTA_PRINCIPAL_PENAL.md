# Delta — Principal: tarjetas propias del área Penal

**Estado:** implementado en el prototipo por el Arquitecto (sin commit ni push al 2026-11-20). Pendiente de validación con negocio.
**Pantalla:** Principal (`/home`). **Origen:** pedido del cliente para Penal (tarjetas distintas a Civil/Laboral).

## Historia de usuario
Como **letrado o coordinador del área Penal**, quiero ver en Principal indicadores propios de mi trabajo (oficios, querellas, defensas penales y cartas SAE), para saber de un vistazo cuántos oficios tengo en trámite y cuántos cumplí, y cuántas causas penales activas llevo.

## Tarjetas (orden fijo)
| # | Tarjeta | Qué cuenta | Semáforo | Click |
|---|---------|-----------|----------|-------|
| 1 | Oficios en trámite | Oficios del área Penal no cerrados | Rojo | Bandeja `tipo=OFICIO&area=PENAL` |
| 2 | Oficios cumplidos | Oficios del área Penal en estado final, sobre el total del alcance | Verde | Bandeja `tipo=OFICIO&tab=archivados&area=PENAL` |
| 3 | Querellas activas | Tipo Querella, no cerrada | — | Bandeja `tipo=QUERELLA&area=PENAL` |
| 4 | Defensas penales activas | Tipo Defensa Penal, no cerrada | — | Bandeja `tipo=DEFENSA_PENAL&area=PENAL` |
| 5 | Carta SAE Suceso / Denuncia | Tipo Carta SAE Suceso/Denuncia, no cerrada | — | Bandeja `tipo=CARTA_SUCESO&area=PENAL` |

Todas conservan el filtro de alcance (`letrado=`) del tablero.

## Criterios de aceptación
1. Si el alcance contiene solo actuaciones de Penal, la fila de KPIs muestra las 5 tarjetas penales en lugar de las de Civil/Laboral.
2. Si el alcance contiene solo Civil y/o Laboral, la fila no cambia.
3. Si el alcance mezcla áreas (coordinador con Penal más Civil/Laboral, Gerente en «Todo», «Por letrado» con letrado mixto), aparece un selector «Civil/Laboral | Penal» sobre la fila. Por defecto: Civil/Laboral.
4. El selector cambia solo la fila de tarjetas; Vencimientos, Audiencias, «Por rol» y «Por estado procesal» siguen mostrando todo el alcance.
5. Oficios en trámite se muestra en rojo y Oficios cumplidos en verde.
6. «Cumplidos» incluye oficios cerrados aunque no figuren entre las actuaciones activas.
7. El número de cada tarjeta coincide con la cantidad de filas que muestra la Bandeja al hacer click.
8. Con la vista Penal elegida en alcance mixto, los conteos y los deep-links consideran solo el área Penal.

## Reglas / supuestos
- «En trámite» = no cerrado; «cumplido» = estado final del ciclo genérico de Oficios (mismo criterio de «cerrado» que la Bandeja). **No se modificó el ciclo de estados.**
- Querellas, Defensas y Carta SAE cuentan solo activas.

## Pendientes de validar con negocio
- Que «cumplido» equivalga al estado final genérico de Oficios (hoy no existe un estado «Cumplido»; candidato del Estados_PRD: Respondido | Finalizado).
- Que el selector sea la solución para usuarios con áreas mezcladas.
- Si el semáforo debe tener umbrales (hoy es solo el color de la tarjeta, no depende del valor).

## Cómo probar el prototipo
- Vista Penal pura: usuario UR_019 (Desideri) → 1/1/1/1/1.
- Mezcla con selector: Gerente (UR_018, UR_026 o UR_027) en «Todo».
- CASANO (UR_004) es solo Civil/Laboral: no ve el selector.

## Referencias técnicas (Arquitecto)
`src/pages/Home/homeShared.tsx` (`kpisPenal`, tono `verde`), `src/pages/Home/Home.page.tsx` (selector y deep-links), `src/pages/Home/Home_CLAUDE.md` (sección KPIs Penal), mock P-0103/P-0104/P-0105.
