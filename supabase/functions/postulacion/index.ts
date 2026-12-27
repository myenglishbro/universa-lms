// UNIVERSA · Edge Function `postulacion`: formulario público para postular como docente.
//
// Despliegue:   supabase functions deploy postulacion --no-verify-jwt   (quien postula no tiene sesión)
// Variables:    SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las inyecta Supabase. La llave de servicio vive SOLO aquí.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { MAX_ARCHIVO, postular } from './logica.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const responder = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return responder(405, { error: 'Método no permitido' })
  if (Number(req.headers.get('content-length') ?? 0) > 2 * MAX_ARCHIVO + 100_000) return responder(413, { error: 'The files are too large' })

  const form = await req.formData().catch(() => null)
  if (!form) return responder(400, { error: 'Invalid form' })
  const servidor = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  try {
    const { status, cuerpo } = await postular(servidor, form)
    return responder(status, cuerpo)
  } catch {
    return responder(500, { error: 'Unexpected server error' })
  }
})
