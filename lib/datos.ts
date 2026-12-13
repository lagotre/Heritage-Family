export type Persona = {
  id: string
  nombre1: string
  nombre2: string
  apellido1: string
  apellido2: string
  foto?: string
  nacimiento?: string // "AAAA" o "AAAA-MM-DD"
  fallecimiento?: string
  fallecido?: boolean
  lugarNacimiento?: string
  profesion?: string
  ciudad?: string
  pais?: string
  padres?: string // id de la unión de sus padres
}
// Cada relación se guarda una sola vez: una unión de pareja; los hijos apuntan a ella.
export type Union = { id: string; a: string; b: string | null }
export type Familia = { raiz: string; personas: Persona[]; uniones: Union[] }
export type Relacion = 'hijo' | 'pareja' | 'padre'

export const FAMILIA_INICIAL: Familia = {
  raiz: 'raiz',
  personas: [
    { id: 'abuelo', nombre1: 'Abuelo', nombre2: '', apellido1: '', apellido2: '' },
    { id: 'abuela', nombre1: 'Abuela', nombre2: '', apellido1: '', apellido2: '' },
  ],
  uniones: [{ id: 'raiz', a: 'abuelo', b: 'abuela' }],
}

export const nuevoId = () => Math.random().toString(36).slice(2, 10)

export const nombreCompleto = (p: Persona) =>
  [p.nombre1, p.nombre2, p.apellido1, p.apellido2].filter(Boolean).join(' ') || 'Sin nombre'

export const falleció = (p: Persona) => Boolean(p.fallecido || p.fallecimiento)

export function edad(p: Persona, hoy = new Date()): string {
  if (!p.nacimiento || (falleció(p) && !p.fallecimiento)) return ''
  const n = p.nacimiento.split('-').map(Number)
  const f = p.fallecimiento
    ? p.fallecimiento.split('-').map(Number)
    : [hoy.getFullYear(), hoy.getMonth() + 1, hoy.getDate()]
  const completa = n.length === 3 && f.length === 3
  let años = f[0] - n[0]
  if (completa && (f[1] < n[1] || (f[1] === n[1] && f[2] < n[2]))) años--
  if (años < 0) return ''
  return `${completa ? '' : 'aprox. '}${años} años`
}

export function fechaBonita(f?: string): string {
  if (!f) return ''
  const [a, m, d] = f.split('-')
  return d ? `${d}/${m}/${a}` : a
}

/** Acepta "AAAA" o "DD/MM/AAAA". Devuelve "" si está vacío y null si no es válida. */
export function leerFecha(texto: string): string | null {
  const t = texto.trim()
  if (!t) return ''
  const hoy = new Date()
  if (/^\d{4}$/.test(t)) return +t >= 1700 && +t <= hoy.getFullYear() ? t : null
  const m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (!m) return null
  const [d, mes, a] = [+m[1], +m[2], +m[3]]
  const fecha = new Date(a, mes - 1, d)
  if (a < 1700 || fecha.getMonth() !== mes - 1 || fecha.getDate() !== d || fecha > hoy) return null
  return `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export const unionesDe = (f: Familia, id: string) => f.uniones.filter((u) => u.a === id || u.b === id)
export const hijosDe = (f: Familia, unionId: string) =>
  f.personas
    .filter((p) => p.padres === unionId)
    .sort((x, y) => (x.nacimiento || '9999').localeCompare(y.nacimiento || '9999'))
export const parejaEn = (u: Union, id: string) => (u.a === id ? u.b : u.a)

export function guardar(f: Familia, persona: Persona): Familia {
  return { ...f, personas: f.personas.map((p) => (p.id === persona.id ? persona : p)) }
}

/**
 * Agrega un familiar de `de`.
 * - hijo: en la unión `union` (o una nueva sin pareja).
 * - pareja: crea la relación y le asigna solo los `hijos` que se indiquen.
 * - padre: sube una generación desde la pareja fundadora.
 */
export function agregar(f: Familia, de: string, rel: Relacion, nueva: Persona, union?: string, hijos: string[] = []): Familia {
  let { raiz, personas, uniones } = f
  if (rel === 'hijo') {
    let destino = union
    if (!destino) {
      destino = nuevoId()
      uniones = [...uniones, { id: destino, a: de, b: null }]
    }
    nueva = { ...nueva, padres: destino }
  } else if (rel === 'pareja') {
    const id = nuevoId()
    const anteriores = new Set(personas.filter((p) => hijos.includes(p.id)).map((p) => p.padres))
    uniones = [...uniones, { id, a: de, b: nueva.id }]
    personas = personas.map((p) => (hijos.includes(p.id) ? { ...p, padres: id } : p))
    uniones = sinVacias({ raiz, personas, uniones }, anteriores)
  } else {
    const id = nuevoId()
    uniones = [...uniones, { id, a: nueva.id, b: null }]
    personas = personas.map((p) => (p.id === de ? { ...p, padres: id } : p))
    raiz = id
  }
  return { raiz, personas: [...personas, nueva], uniones }
}

/** Quita las uniones sin pareja que se quedaron sin hijos. */
function sinVacias(f: Familia, revisar: Set<string | undefined>): Union[] {
  return f.uniones.filter(
    (u) => !revisar.has(u.id) || u.b !== null || u.id === f.raiz || f.personas.some((p) => p.padres === u.id),
  )
}

/** Cambia de quién es hijo alguien. `destino` es el id de una unión, o "solo:<id>" para un solo padre o madre. */
export function cambiarPadres(f: Familia, id: string, destino: string): Familia {
  const anterior = f.personas.find((p) => p.id === id)?.padres
  if (!destino || destino === anterior) return f
  let uniones = f.uniones
  if (destino.startsWith('solo:')) {
    const de = destino.slice(5)
    destino = nuevoId()
    uniones = [...uniones, { id: destino, a: de, b: null }]
  }
  const personas = f.personas.map((p) => (p.id === id ? { ...p, padres: destino } : p))
  return { ...f, personas, uniones: sinVacias({ ...f, personas, uniones }, new Set([anterior])) }
}

/** Devuelve la familia sin esa persona, o un texto explicando por qué no se puede. */
export function eliminar(f: Familia, id: string): Familia | string {
  let { raiz, personas, uniones } = f
  const bloqueo = 'Esta persona tiene hijos registrados. Elimina primero a sus hijos.'
  for (const u of unionesDe(f, id)) {
    const otro = parejaEn(u, id)
    if (otro) {
      uniones = uniones.map((x) => (x.id === u.id ? { id: u.id, a: otro, b: null } : x))
      continue
    }
    const hijos = hijosDe(f, u.id)
    if (hijos.length) {
      const siguiente = hijos.length === 1 && u.id === raiz ? unionesDe(f, hijos[0].id)[0] : undefined
      if (!siguiente) return bloqueo
      raiz = siguiente.id
      personas = personas.map((p) => (p.id === hijos[0].id ? { ...p, padres: undefined } : p))
    }
    uniones = uniones.filter((x) => x.id !== u.id)
  }
  if (!uniones.some((u) => u.id === raiz)) return 'No se puede eliminar a la persona que inicia el árbol.'
  return { raiz, uniones, personas: personas.filter((p) => p.id !== id) }
}

export function esFamilia(x: unknown): x is Familia {
  const f = x as Familia
  return Boolean(f && Array.isArray(f.personas) && Array.isArray(f.uniones) && f.uniones.some((u) => u.id === f.raiz))
}
