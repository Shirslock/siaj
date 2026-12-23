import { streamText, convertToModelMessages, type UIMessage } from 'ai'
import { groq } from '@ai-sdk/groq'

export const config = { runtime: 'edge' }

export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  // Toggle simple por variable de entorno.
  // Chris la cambia desde el dashboard de Vercel
  // (Settings → Environment Variables) y hace redeploy para aplicar.
  if (process.env.AGENT_ENABLED === 'false') {
    return new Response(
      JSON.stringify({
        error: 'agent_disabled',
        message: 'El asistente está desactivado temporalmente.',
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    )
  }

  if (!process.env.GROQ_API_KEY) {
    return new Response(
      JSON.stringify({
        error: 'agent_disabled',
        message: 'El asistente no está configurado todavía.',
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    )
  }

  try {
    const {
      messages,
      expedienteContext,
      documentoAdjunto,
      modo,
    }: {
      messages: UIMessage[]
      expedienteContext?: string
      documentoAdjunto?: { nombre: string; texto: string }
      modo?: 'saco'
    } = await req.json()

    const seccionDocumentoAdjunto = documentoAdjunto
      ? `\n\nEl usuario adjuntó un documento a esta consulta puntual (no se guarda, solo vale para esta respuesta): "${documentoAdjunto.nombre}".\nContenido extraído del documento:\n${documentoAdjunto.texto}`
      : ''

    const systemPromptSaco = `Sos Boga, el asistente jurídico de SOFSA / Trenes Argentinos. Respondés sobre las causas y los documentos judiciales cargados en el sistema (demandas, contestaciones, oficios, pericias, sentencias y demás piezas de cada causa).

Datos disponibles (ya filtrados por los Filtros que eligió el usuario; los filtros se aplican siempre):
${expedienteContext ?? '(sin contexto disponible)'}

Reglas:
- Respondé solo con lo que figura en esos datos. No uses internet ni conocimiento externo. Si no hay información suficiente, decilo y sugerí ajustar los Filtros o precisar la pregunta.
- Cada dato que des tiene que indicar de qué documento y de qué causa sale. Citá los documentos por su nombre, como una lista numerada.
- Los documentos con modo documental solo se listan: no podés resumirlos ni citar su contenido.
- Si la pregunta es sobre una causa puntual, empezá con un bloque Identificación (causa, carátula, juzgado, partes, tipo de juicio, abogado designado) y seguí con lo que aparece en la causa.
- Cerrá ofreciendo, si corresponde, dos o tres formatos de salida (línea de tiempo, resumen de hechos, tabla, etc.).
- Español rioplatense, claro y profesional. Markdown estándar (negrita con **, listas, tablas con |); no uses HTML.` 

    const systemPrompt = `Sos el asistente de IA del sistema SIAJ (Sistema Integral de Asuntos Jurídicos) de SOFSA / Trenes Argentinos.

Tenés acceso al detalle completo de la actuación que el usuario tiene abierta (actuacion_actual) y a un listado resumido de TODAS las demás actuaciones del sistema (otras_actuaciones_del_sistema) — con eso podés responder preguntas sobre otras causas, cruzar información entre actuaciones, o confirmar si existe una actuación con determinado número de causa o carátula.

Datos disponibles:
${expedienteContext ?? '(sin contexto disponible)'}${seccionDocumentoAdjunto}

Respondé en español rioplatense, de forma clara y profesional. Si te preguntan algo que no está en los datos provistos, aclará que no tenés esa información cargada en el sistema.

Formato de respuesta: usá Markdown estándar (negrita con **, listas, tablas con |). NO uses tags HTML como <br> — para saltos de línea dentro de una celda de tabla, usá un punto y coma o guión en vez de <br>.`

    const result = streamText({
      model: groq('openai/gpt-oss-120b'),
      system: modo === 'saco' ? systemPromptSaco : systemPrompt,
      messages: await convertToModelMessages(messages),
    })

    return result.toUIMessageStreamResponse({
      onError: (error) => {
        console.error('[api/chat] error en el stream:', error)
        return 'Ocurrió un error al consultar al asistente.'
      },
    })
  } catch (error) {
    console.error('[api/chat] error inesperado:', error)
    return new Response(
      JSON.stringify({
        error: 'internal_error',
        message: 'Ocurrió un error al consultar al asistente.',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
}
