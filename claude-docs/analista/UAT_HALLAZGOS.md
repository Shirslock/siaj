# Hallazgos de UAT — seguimiento funcional

## Hallazgo 7 — Filtro "Tareas" en la línea de tiempo de la causa
**Fuente:** Arquitecto, 2026-11-18 (respuesta ya armada con el usuario y propuesta a desarrollo).

**Problema:** el buscador de texto libre de la línea de tiempo solo busca en título y descripción de las actividades (`TimelineTab.tsx:790` y `:1100`). No busca en los nombres de las tareas, así que el usuario no las encuentra.

**Propuesta a desarrollo:**
- Mostrar cada tarea como una fila, agrupada por etapa, con estado y marca de vencida.
- Que el buscador también encuentre tareas por nombre.
- Cambiar el placeholder a "Buscar actividad o tarea...".

**Pregunta abierta:** ¿existe el estado "En curso" en el sistema real? (verificar en BD QAS / catálogo de estados de tarea).

**Estado:** propuesto, pendiente de confirmación.
