import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { Familia, Persona, Union, esFamilia } from './datos'

let cliente: SupabaseClient | undefined
function nube() {
  // Valores públicos (van también en el navegador). Las variables de entorno, si existen, mandan.
  // TODO: cuando haya cuentas, las políticas de Supabase son las que protegen los datos.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kykhdgvsadlxajiwxasd.supabase.co'
  const clave = process.env.NEXT_PUBLIC_SUPABASE_KEY || 'sb_publishable_5AhSNDxzOGtwZnBdpCKkzQ_ayyBy_eV'
  return (cliente ??= createClient(url, clave))
}

export async function cargar(): Promise<Familia> {
  const [p, u, a] = await Promise.all([
    nube().from('personas').select('datos').order('id').limit(5000),
    nube().from('uniones').select('id,a,b').order('id').limit(5000),
    nube().from('ajustes').select('valor').eq('clave', 'raiz').single(),
  ])
  const error = p.error || u.error || a.error
  if (error) throw error
  // El orden numérico mantiene primo2 antes de primo10.
  const porId = (x: { id: string }, y: { id: string }) => x.id.localeCompare(y.id, 'es', { numeric: true })
  const familia = {
    raiz: a.data!.valor as string,
    personas: p.data!.map((f) => f.datos as Persona).sort(porId),
    uniones: (u.data as Union[]).sort(porId),
  }
  if (!esFamilia(familia)) throw new Error('Los datos del árbol están incompletos.')
  return familia
}

/** Las fotos nuevas llegan como data:…; se suben y en la ficha queda solo su dirección. */
async function subirFoto(p: Persona): Promise<Persona> {
  if (!p.foto?.startsWith('data:')) return p
  const archivo = await (await fetch(p.foto)).blob()
  const ruta = `${crypto.randomUUID()}.jpg`
  const fotos = nube().storage.from('fotos')
  const { error } = await fotos.upload(ruta, archivo, { contentType: 'image/jpeg' })
  if (error) throw error
  return { ...p, foto: fotos.getPublicUrl(ruta).data.publicUrl }
}

/** Envía solo lo que cambió, para no pisar lo que otras personas estén editando. */
export async function guardarCambios(antes: Familia, despues: Familia) {
  const cambiados = <T extends { id: string }>(a: T[], b: T[]) => {
    const previos = new Map(a.map((x) => [x.id, JSON.stringify(x)]))
    return b.filter((x) => previos.get(x.id) !== JSON.stringify(x))
  }
  const borrados = <T extends { id: string }>(a: T[], b: T[]) => {
    const quedan = new Set(b.map((x) => x.id))
    return a.filter((x) => !quedan.has(x.id)).map((x) => x.id)
  }
  const personas = await Promise.all(cambiados(antes.personas, despues.personas).map(subirFoto))
  const { error } = await nube().rpc('aplicar_cambios', {
    p_personas: personas,
    p_uniones: cambiados(antes.uniones, despues.uniones),
    borrar_personas: borrados(antes.personas, despues.personas),
    borrar_uniones: borrados(antes.uniones, despues.uniones),
    p_raiz: antes.raiz === despues.raiz ? null : despues.raiz,
  })
  if (error) throw error
}
