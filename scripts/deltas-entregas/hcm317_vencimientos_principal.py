# -*- coding: utf-8 -*-
"""Documento breve para HCM-317 (Estabilización post productivo): los vencimientos se ven siempre en Principal.
Incluye las definiciones acordadas con desarrollo el 11/12/2026.

Uso: py -I hcm317_vencimientos_principal.py <docx salida>
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'plantilla-trenes'))
from plantilla_trenes import Doc

d = Doc('HCM-317 — Vencimientos en Principal',
        'Corrección post productivo: todo vencimiento cargado en una tarea o actividad se ve en «Vencimientos y tareas»')
d.ficha([
    ('Fecha', '11/12/2026'),
    ('Ambiente', 'PRD (corrección crítica)'),
    ('Autor', 'Equipo SIAJ — Cristian Gil'),
    ('Alcance', 'Ticket HCM-317 «SIAJ: Estabilización post productivo», punto 1. Principal, bloque «Vencimientos y '
                'tareas» y el filtro de la Bandeja al que lleva «Ver todas las actuaciones con alerta». Letrado, Coordinador, '
                'Referente y Gerente; Civil, Laboral y Penal.'),
])

d.h1('1. Problema')
d.p('El usuario puede ponerle fecha de vencimiento a una tarea del catálogo, a una actividad genérica o a un '
    'comentario (reply). En PRD, si no cargó también una fecha de aviso, ese vencimiento no aparece en el bloque '
    '«Vencimientos y tareas» de Principal. El letrado no se entera de lo que le vence salvo que entre a cada actuación.')

d.h1('2. Corrección solicitada')
d.p('Los vencimientos tienen que aparecer siempre en Principal: desde que se cargan, con o sin fecha de aviso, y hasta '
    'que se cumplen o se quitan. La fecha de aviso solo cambia cómo se marca el vencimiento: «Por vencer» en lugar de '
    '«Próxima».')
d.p('Para que lo que se ve en Principal coincida con lo que se lista en la Bandeja, el filtro de la Bandeja al que '
    'lleva el enlace «Ver todas las actuaciones con alerta» también deja de exigir fecha de aviso (ver 3.5).')
d.p('No requiere cambios en la base de datos: usa las fechas de vencimiento y de aviso que ya se guardan. Cambia la '
    'consulta del bloque, cómo se arma la lista y el filtro de la Bandeja (confirmado por desarrollo).')

d.h1('3. Diseño')
d.h2('3.1 Qué se muestra')
d.bullets([
    'Una fila por vencimiento, no por actuación. Si una actuación tiene tres vencimientos, aparecen las tres filas.',
    'Entra todo lo que hoy, en PRD, tenga una fecha de vencimiento cargada por el usuario: tareas del catálogo, '
    'actividades genéricas, comentarios (reply) y, en Penal, los hitos que tengan vencimiento.',
    'El plazo procesal de 90 días (Demanda y Lanzamiento Judicializado) se mantiene como hoy: aparece recién desde '
    'el día 75, como «Por vencer», y el día 90 ya cuenta como «Vencida», igual que en la Bandeja. Antes del día 75 no '
    'se muestra como «Próxima».',
    'Cada fila muestra: fecha de vencimiento, qué vence (nombre de la tarea, actividad o hito), N° de la actuación '
    'con su carátula, y el estado.',
    'Clic en la fila: abre la actuación en la línea de tiempo.',
])
d.h2('3.2 Estados y pestañas')
d.tabla(['Estado', 'Cuándo', 'Color'], [
    ['Vencida', 'La fecha de vencimiento ya pasó (desde el día siguiente al vencimiento).', 'Rojo'],
    ['Por vencer', 'Vence hoy, o ya se llegó a la fecha de aviso y todavía no venció.', 'Ámbar'],
    ['Próxima', 'Todavía no se llegó a la fecha de aviso, o no tiene fecha de aviso.', 'Gris / azul'],
], anchos_cm=[3, 11, 3])
d.bullets([
    'Lo que vence hoy figura como «Por vencer», igual que en la Bandeja y en la campana.',
    'Pestañas: Todas · Vencidas · Por vencer · Próximas. Abre en «Todas». Cada pestaña muestra el total de su grupo.',
    'Orden: primero las vencidas, después por vencer y al final las próximas. Dentro de cada grupo, por fecha de '
    'vencimiento ascendente: en vencidas queda arriba la más antigua (como pide la HU de Principal); en por vencer y '
    'próximas, la que vence antes.',
    'Cantidad: se muestran las primeras 10 filas de cada grupo y un «Ver más» que agrega de a 10. Pensado para '
    'alcances amplios (por ejemplo, un Gerente con «Todo»).',
    'La tarjeta y los contadores de «Por vencer» de Principal no cambian de criterio.',
])
d.h2('3.3 Cuándo sale de la lista')
d.bullets([
    'Tarea: cuando se marca como cumplida o no procedente.',
    'Actividad genérica: cuando se le coloca un reply. En PRD el reply ya quita el vencimiento, y se mantiene.',
    'Comentario (reply) con vencimiento propio: cuando se agrega otro comentario en la misma actividad. Es la misma '
    'regla: responder significa que se atendió.',
    'Cualquier vencimiento: cuando la actuación pasa a un estado archivado (Finalizado, Archivo, etc.).',
    'Más adelante, con los evolutivos de Deltas 3: también sale al marcar el vencimiento como cumplido o quitarlo.',
])
d.h2('3.4 Alcance')
d.bullets([
    'Respeta el alcance que ya tiene Principal según el rol (Mías / Mi área / Todo).',
    'Respeta la visibilidad vigente del área Penal: nadie ve vencimientos de actuaciones que no puede ver.',
])
d.h2('3.5 Enlace a la Bandeja: «Ver todas las actuaciones con alerta»')
d.bullets([
    'Hoy la Bandeja filtrada exige fecha de aviso. Con este cambio, si quedara así, un vencimiento sin aviso se vería '
    'en Principal pero no en la Bandeja: lo mostrado y lo listado no coincidirían.',
    'Por eso el filtro de la Bandeja usa el mismo criterio que Principal: lista las actuaciones que tienen al menos un '
    'vencimiento pendiente (vencido, por vencer o próximo), con o sin fecha de aviso, incluido el plazo de 90 días '
    'desde el día 75.',
    'Resultado: las actuaciones de la Bandeja filtrada son exactamente las que aparecen en el bloque de Principal, con '
    'el mismo alcance (Mías / Mi área / Todo). La Bandeja muestra una fila por actuación; Principal, una por vencimiento.',
    'La campana no cambia: sigue avisando según la fecha de aviso, porque es una notificación y no un listado.',
    'El resto de la Bandeja (otros filtros, orden, Excel) no cambia.',
])

d.h1('4. Cómo probar')
d.bullets([
    'Cargar en una actuación dos actividades con vencimiento a 20 días, sin fecha de aviso: las dos aparecen en '
    'Principal como «Próxima».',
    'Cargarle a una de ellas una fecha de aviso de hoy: pasa a «Por vencer».',
    'Cargar una actividad que vence hoy: aparece en «Por vencer», igual que en la Bandeja y la campana.',
    'Cargar una tarea con vencimiento de ayer: aparece en «Vencidas». Con varias vencidas, la más antigua queda arriba.',
    'Cargar un comentario con vencimiento y después otro comentario en la misma actividad: el primero sale de la lista.',
    'Marcar la tarea como cumplida y colocar un reply en una de las actividades: las dos salen de la lista.',
    'Plazo de 90 días de una Demanda: el día 74 no aparece, el día 75 aparece como «Por vencer» y el día 90 como '
    '«Vencida».',
    'Desde Principal, clic en «Ver todas las actuaciones con alerta»: la Bandeja lista las mismas actuaciones que el '
    'bloque, incluidas las que tienen vencimientos sin fecha de aviso.',
    'Ingresar como Gerente con «Todo»: cada grupo muestra 10 filas y «Ver más» agrega las siguientes 10.',
])

d.h1('5. Pendiente de verificar')
d.bullets([
    'Horizonte de «Próximas»: se muestran todos los vencimientos futuros, sin límite de días (el «Ver más» evita '
    'listas largas). Si negocio prefiere acotar (por ejemplo, los próximos 30 días), se define acá.',
    'Estimación: los 3 días informados por desarrollo eran solo para Principal; se revisan con el agregado del filtro '
    'de la Bandeja (3.5).',
])

d.guardar(sys.argv[1])
print('ok', sys.argv[1])
