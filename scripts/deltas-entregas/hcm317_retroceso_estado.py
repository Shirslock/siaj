# -*- coding: utf-8 -*-
"""Documento breve para HCM-317 (Estabilización post productivo), punto 2:
bug de retroceso de estado en actuaciones migradas Civil / Laboral, redactado como historia de usuario.

Uso: py -I hcm317_retroceso_estado.py <docx salida>
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'plantilla-trenes'))
from plantilla_trenes import Doc

d = Doc('HCM-317 — Retroceso de estado bloquea la actuación',
        'Bug en PRD con actuaciones migradas Civil / Laboral · Historia de usuario de la corrección')
d.ficha([
    ('Fecha', '11/12/2026'),
    ('Ambiente', 'PRD (corrección crítica)'),
    ('Autor', 'Equipo SIAJ — Cristian Gil'),
    ('Alcance', 'Ticket HCM-317 «SIAJ: Estabilización post productivo», punto 2. Cambiar estado (retroceso) y '
                'checklist de tareas en actuaciones migradas de Civil y Laboral.'),
])

d.h1('1. Problema')
d.p('En las actuaciones migradas de Civil / Laboral, cuando el letrado retrocede el estado y después quiere volver al '
    'estado en el que estaba, la actuación queda bloqueada:')
d.bullets([
    'Al intentar volver, el sistema pide completar las tareas pendientes del estado al que retrocedió.',
    'Esas tareas no se deberían poder marcar: en un retroceso solo se cargan actividades genéricas.',
    'Si el letrado intenta completarlas igual, figuran «En curso» y no lo deja hacer nada.',
])
d.p('Resultado: la actuación no puede avanzar ni volver a su estado original.')

d.h2('1.1 Cómo se reproduce')
d.bullets([
    'Abrir una actuación migrada de Civil o Laboral que esté, por ejemplo, en «Prueba».',
    'Cambiar estado → Retroceder a un estado anterior (por ejemplo, «Traba de Litis»), con el motivo obligatorio.',
    'Intentar volver a «Prueba»: aparece el aviso de tareas pendientes de «Traba de Litis».',
    'Intentar marcar esas tareas: quedan «En curso» y la actuación no permite ninguna otra acción.',
])
d.nota('Esperado: retroceder es una operación excepcional para cargar algo en un estado anterior. El letrado debe '
       'poder cargar actividades genéricas y volver a su estado original, con sus tareas como estaban.')

d.h1('2. Historia de usuario')
d.nota('Como letrado de Civil / Laboral, quiero retroceder una actuación a un estado anterior para cargar una '
       'actividad genérica y después volver a su estado original con sus tareas, sin que la actuación quede '
       'bloqueada.')

d.h1('3. Criterios de aceptación')
d.tabla(['#', 'Criterio'], [
    ['1', 'En un estado al que se llegó por retroceso, el checklist de tareas de ese estado se ve en modo lectura: '
          'no se pueden marcar, no pasan a «En curso» y no se generan tareas nuevas.'],
    ['2', 'En ese estado el letrado puede cargar actividades genéricas (y comentarios), como en cualquier estado.'],
    ['3', 'Al volver al estado original no se pide completar tareas del estado retrocedido: esas tareas no cuentan '
          'como pendientes.'],
    ['4', 'Al volver, el estado original recupera sus tareas tal como estaban antes del retroceso: las cumplidas siguen '
          'cumplidas y las pendientes siguen pendientes, con sus fechas.'],
    ['5', 'Vuelta directa: mientras la actuación está en retroceso, «Cambiar estado» ofrece «Volver a [estado de '
          'origen]» como primera opción, preseleccionada, y la posibilidad de retroceder más. No se pasa por los estados '
          'intermedios: la opción «Avanzar» al estado siguiente se oculta y solo quedan «Volver a [estado de origen]» y '
          '«Retroceder».'],
    ['6', 'Si se retrocede más de una vez seguida (por ejemplo, de Prueba a Traba de Litis y después a Inicio), el '
          'estado de origen sigue siendo el primero (Prueba).'],
    ['7', 'Línea de tiempo: queda el retroceso, con su motivo obligatorio, y la vuelta como un movimiento de sistema '
          'más (ej.: «Vuelta al estado de origen: Prueba (desde retroceso a Inicio)»). En la vuelta el motivo es '
          'opcional.'],
    ['8', 'Fuera de un retroceso no cambia nada: para avanzar se siguen exigiendo las tareas del estado.'],
    ['9', 'Funciona igual en actuaciones migradas y en las creadas en SIAJ, en Civil y en Laboral.'],
    ['10', 'Las actuaciones que hoy ya están bloqueadas por este bug quedan destrabadas: las tareas que quedaron '
           '«En curso» en el estado retrocedido se liberan, para que el letrado pueda volver al estado original.'],
], anchos_cm=[1, 16])

d.h1('4. Cómo probar')
d.bullets([
    'Con una actuación migrada en «Prueba» que tenga tareas cumplidas y pendientes: retroceder a «Traba de Litis».',
    'Verificar que el checklist de «Traba de Litis» no se puede marcar y que se puede cargar una actividad genérica.',
    'Volver a «Prueba»: no aparece el aviso de tareas pendientes y el checklist de «Prueba» está igual que antes.',
    'Retroceder de «Prueba» a «Inicio»: «Cambiar estado» ofrece «Volver a Prueba» directo, sin pasar por «Traba de '
    'Litis», y no muestra «Avanzar». En la línea de tiempo quedan solo el retroceso y la vuelta.',
    'En una actuación que no está en retroceso, verificar que para avanzar se siguen exigiendo las tareas.',
    'Repetir con una actuación creada en SIAJ y con una de Laboral.',
    'Abrir una de las actuaciones hoy bloqueadas y verificar que se puede volver a su estado original.',
])

d.h1('5. Para desarrollo')
d.bullets([
    'Causa (confirmada por desarrollo): al retroceder, las tareas del estado anterior quedan de solo lectura, pero '
    'para volver a avanzar el sistema exige tenerlas completas. Las migradas entraron directo en un estado avanzado, '
    'así que esas tareas nunca se completaron y la actuación queda trabada.',
    'Corrección acordada: mientras la actuación esté en retroceso, se vuelve al estado de origen sin completar '
    'tareas; al llegar, sus tareas quedan como estaban.',
    'Listar las actuaciones que hoy tienen tareas «En curso» en un estado al que se llegó por retroceso, para saber '
    'cuántas hay que destrabar (criterio 10).',
])

d.guardar(sys.argv[1])
print('ok', sys.argv[1])
