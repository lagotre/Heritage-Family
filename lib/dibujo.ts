// Calcula dónde va cada persona, rama y hoja del árbol. No dibuja nada.
import { Familia, Persona, Union, hijosDe, parejaEn, unionesDe } from './datos'

export const ANCHO = 112 // ancho de una persona
export const ALTO = 162 // foto + nombre
export const FOTO = 76
const PAREJA = 44 // espacio entre dos personas de una pareja (ahí va el corazón)
const HERMANOS = 26
const FILA = 344 // distancia entre generaciones

// Cada pareja tiene un color: el mismo de las ramas que llevan a sus hijos.
const COLORES = ['#1d4ed8', '#c026d3', '#047857', '#c2410c', '#6d28d9', '#0e7490', '#be123c', '#a16207']
const color = (id: string, i: number) => COLORES[([...id].reduce((n, c) => n + c.charCodeAt(0), 0) + i) % COLORES.length]
export const COLOR_RAIZ = '#334155'

export type Dibujo = {
  nodos: { p: Persona; x: number; y: number; color: string }[]
  ramas: { d: string; color: string; grosor: number }[]
  corazones: { x: number; y: number; color: string }[]
  botones: { union: string; x: number; y: number; color: string; texto: string; titulo: string; abierto: boolean }[]
  hojas: { x: number; y: number; giro: number; tam: number }[]
  ancho: number
  alto: number
}

type Grupo = { u: Union; de: Persona; otro?: Persona; hijos: Persona[] }
type Rama = Grupo & { color: string; sub: Bloque[]; iDe: number; iOtro: number }
type Bloque = { fila: Persona[]; colores: string[]; grupos: Rama[]; ancho: number; anchoFila: number; anchoHijos: number }

const corto = (p: Persona) => p.nombre1 || 'sin nombre'
const suma = (xs: number[], sep: number) => xs.reduce((a, b) => a + b, 0) + sep * Math.max(0, xs.length - 1)

export function dibujar(f: Familia, plegadas: Set<string>): Dibujo {
  const porId = new Map(f.personas.map((p) => [p.id, p]))
  const vistos = new Set<string>()

  /** Las relaciones de una persona, cada una con sus propios hijos. */
  function grupos(p: Persona): Grupo[] {
    const lista: Grupo[] = unionesDe(f, p.id).map((u) => ({
      u, de: p, otro: porId.get(parejaEn(u, p.id) ?? ''), hijos: hijosDe(f, u.id),
    }))
    // Hijos que una pareja tiene con otra persona: se muestran para no perderlos.
    for (const { otro } of [...lista]) {
      if (!otro) continue
      for (const u of unionesDe(f, otro.id)) {
        const hijos = hijosDe(f, u.id)
        if (hijos.length && !lista.some((g) => g.u.id === u.id))
          lista.push({ u, de: otro, otro: porId.get(parejaEn(u, otro.id) ?? ''), hijos })
      }
    }
    return lista.filter((g) => g.otro || g.hijos.length)
  }

  function medir(p: Persona, raiz = false): Bloque {
    vistos.add(p.id)
    const lista = grupos(p)
    const parejas = lista.filter((g) => g.de === p && g.otro)
    // Con dos parejas, la persona queda en el centro y cada pareja a un lado.
    const fila = parejas.length === 2 ? [parejas[0].otro!, p, parejas[1].otro!] : [p, ...parejas.map((g) => g.otro!)]
    for (const g of lista) if (g.otro && !fila.includes(g.otro)) fila.splice(fila.indexOf(g.de) + 1, 0, g.otro)
    fila.forEach((x) => vistos.add(x.id))

    const ramas: Rama[] = lista.map((g, i) => ({
      ...g,
      color: raiz && g.u.id === f.raiz ? COLOR_RAIZ : color(p.id, i),
      iDe: fila.indexOf(g.de),
      iOtro: g.otro ? fila.indexOf(g.otro) : -1,
      sub: [],
    }))
    // De izquierda a derecha según de dónde salen, para que las ramas no se crucen.
    ramas.sort((a, b) => salida(a) - salida(b))
    for (const r of ramas) if (!plegadas.has(r.u.id)) r.sub = r.hijos.filter((h) => !vistos.has(h.id)).map((h) => medir(h))

    const colores = fila.map((x) => ramas.find((r) => r.otro === x)?.color ?? ramas[0]?.color ?? color(p.id, 0))
    if (ramas.length > 1) colores[fila.indexOf(p)] = COLOR_RAIZ
    const anchoFila = suma(fila.map(() => ANCHO), PAREJA)
    const anchoHijos = suma(ramas.flatMap((r) => r.sub.map((s) => s.ancho)), HERMANOS)
    return { fila, colores, grupos: ramas, anchoFila, anchoHijos, ancho: Math.max(anchoFila, anchoHijos) }
  }

  function salida(r: Rama) {
    return r.iOtro < 0 ? r.iDe : (r.iDe + r.iOtro) / 2
  }

  const d: Dibujo = { nodos: [], ramas: [], corazones: [], botones: [], hojas: [], ancho: 0, alto: 0 }
  const hoja = (x: number, y: number, giro: number, tam = 1) => d.hojas.push({ x, y, giro, tam })

  function ubicar(b: Bloque, izq: number, y: number) {
    const x0 = izq + (b.ancho - b.anchoFila) / 2
    const centro = (i: number) => x0 + i * (ANCHO + PAREJA) + ANCHO / 2
    b.fila.forEach((p, i) => d.nodos.push({ p, x: centro(i) - ANCHO / 2, y, color: b.colores[i] }))
    d.alto = Math.max(d.alto, y + ALTO)

    let hx = izq + (b.ancho - b.anchoHijos) / 2
    b.grupos.forEach((g, k) => {
      // Punto del que nace la rama: el corazón de la pareja, o la persona si falta el otro.
      let ax = centro(g.iDe)
      let ay = y + FOTO // nace de la foto y pasa por detrás del nombre
      if (g.iOtro >= 0) {
        const a = centro(Math.min(g.iDe, g.iOtro))
        const z = centro(Math.max(g.iDe, g.iOtro))
        const cy = y + FOTO / 2
        ax = (a + z) / 2
        if (Math.abs(g.iDe - g.iOtro) === 1) {
          ay = cy
          d.ramas.push({ d: `M${a + FOTO / 2},${cy} Q${ax},${cy - 9} ${z - FOTO / 2},${cy}`, color: g.color, grosor: 3 })
          d.corazones.push({ x: ax, y: cy - 4, color: g.color })
          hoja(ax - 14, cy - 8, -140, 0.75)
          hoja(ax + 14, cy - 8, -40, 0.75)
        } else {
          // Parejas que no quedan juntas: la línea pasa por debajo de los nombres.
          ay = y + ALTO + 8 + k * 6
          d.ramas.push({ d: `M${a},${y + ALTO} V${ay} H${z} V${y + ALTO}`, color: g.color, grosor: 2.5 })
          ax = centro(g.iOtro)
          d.corazones.push({ x: ax, y: ay, color: g.color })
        }
      }
      if (!g.hijos.length) return

      const abierto = !plegadas.has(g.u.id)
      const n = g.hijos.length
      const cuantos = n === 1 ? '1 hijo/a' : `${n} hijos`
      const texto = b.grupos.length > 1 ? (g.otro ? `${n} con ${corto(g.otro)}` : `${n} sin otro registrado`) : cuantos
      // Primero todas las etiquetas, escalonadas; debajo las líneas horizontales, cada una a su altura.
      const by = y + ALTO + 10 + k * 26
      const bus = y + ALTO + 18 + b.grupos.length * 26 + k * 24
      d.botones.push({
        union: g.u.id, x: ax, y: by, color: g.color, abierto, texto,
        titulo: `${cuantos} de ${corto(g.de)}${g.otro ? ` y ${corto(g.otro)}` : ' (otro padre o madre sin registrar)'}`,
      })
      if (!abierto) {
        d.ramas.push({ d: `M${ax},${ay} V${by}`, color: g.color, grosor: 3.5 })
        d.alto = Math.max(d.alto, by + 20)
        return
      }
      d.ramas.push({ d: `M${ax},${ay} C${ax - 4},${ay + (bus - ay) * 0.4} ${ax + 4},${ay + (bus - ay) * 0.7} ${ax},${bus}`, color: g.color, grosor: 4 })

      for (const sub of g.sub) {
        const hx0 = hx + (sub.ancho - sub.anchoFila) / 2
        const cx = hx0 + sub.fila.indexOf(g.hijos.find((h) => sub.fila.includes(h))!) * (ANCHO + PAREJA) + ANCHO / 2
        const cy = y + FILA
        const dx = cx - ax
        if (Math.abs(dx) < 2) d.ramas.push({ d: `M${ax},${bus} V${cy}`, color: g.color, grosor: 2.5 })
        else {
          const s = Math.sign(dx)
          const r = Math.min(26, Math.abs(dx) / 2)
          const medio = ax + dx / 2
          const comba = Math.min(9, Math.abs(dx) / 20)
          d.ramas.push({
            d: `M${ax},${bus - 6} Q${ax},${bus} ${ax + s * r},${bus} Q${medio},${bus - comba} ${cx - s * r},${bus} Q${cx},${bus} ${cx},${bus + r} V${cy}`,
            color: g.color, grosor: 2.5,
          })
          for (let t = 1; t * 150 < Math.abs(dx) - 60; t++) hoja(ax + s * t * 150, bus - comba / 2, t % 2 ? -55 : 55, 0.8)
        }
        if (bus + 46 < cy) hoja(cx + 1, bus + 40, dx < 0 ? -150 : -30)
        if (bus + 70 < cy) hoja(cx - 1, bus + 62, dx < 0 ? -40 : -140, 0.8)
        ubicar(sub, hx, cy)
        hx += sub.ancho + HERMANOS
      }
    })
  }

  const fundadora = f.uniones.find((u) => u.id === f.raiz)!
  const bloque = medir(porId.get(fundadora.a)!, true)
  ubicar(bloque, 0, 0)
  d.ancho = bloque.ancho
  return d
}
