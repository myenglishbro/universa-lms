// UNIVERSA · Edge Function `grabaciones`: abre y confirma la subida de una grabación a Google Drive; la administración ve y borra.
// El video NO pasa por aquí: va del navegador a Google.
//
// Despliegue:   supabase functions deploy grabaciones
// Secretos:     GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y GOOGLE_REFRESH_TOKEN (Edge Functions > Secrets). Nunca en React.
// Piloto:       GRABACIONES_SALONES = ids de salón separados por comas, o * para todos. Vacío = botón oculto, sin redesplegar.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { crearDrive } from './drive.ts'
import { manejar } from './logica.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const responder = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return responder(405, { error: 'Method not allowed' })
  const auth = req.headers.get('Authorization') ?? ''
  const origen = req.headers.get('Origin') ?? ''
  const url = Deno.env.get('SUPABASE_URL')!
  const usuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const servidor = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })

  const sesion = await servidor.auth.getUser(auth.replace(/^Bearer\s+/i, ''))
  if (!sesion.data?.user) return responder(401, { error: 'Sign in again' })

  const clienteId = Deno.env.get('GOOGLE_CLIENT_ID')
  const secreto = Deno.env.get('GOOGLE_CLIENT_SECRET')
  const refresco = Deno.env.get('GOOGLE_REFRESH_TOKEN')
  if (!clienteId || !secreto || !refresco) return responder(503, { error: 'Recording uploads are not set up yet' })

  const body = await req.json().catch(() => null)
  const { status, cuerpo } = await manejar({ usuario, servidor, drive: crearDrive({ clienteId, secreto, refresco }), uid: sesion.data.user.id, origen, piloto: Deno.env.get('GRABACIONES_SALONES') ?? '' }, body)
  return responder(status, cuerpo)
})
