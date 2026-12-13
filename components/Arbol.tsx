'use client'
import { useEffect, useRef, useState } from 'react'
import Ficha from './Ficha'
import Foto from './Foto'
import {
  Familia, Persona, Union, edad, falleció, fechaBonita, hijosDe, nombreCompleto, parejaEn, unionesDe,
} from '@/lib/datos'
import { cargar, guardarCambios } from '@/lib/nube'

// Cada pareja tiene un color: el mismo de las líneas que llevan a sus hijos.
const COLORES = ['#1d4ed8', '#c026d3', '#047857', '#c2410c', '#6d28d9', '#0e7490', '#be123c', '#a16207']
const color = (id: string, i: number) => COLORES[([...id].reduce((n, c) => n + c.charCodeAt(0), 0) + i) % COLORES.length]
const tono = (c: string) => ({ '--c': c }) as React.CSSProperties

type Grupo = { u: Union; de: Persona; otro?: Persona; hijos: Persona[] }

const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export default function Arbol() {
  const [familia, setFamilia] = useState<Familia | null>(null)
  const [fallo, setFallo] = useState(false)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [plegadas, setPlegadas] = useState<Set<string>>(new Set())
  const [zoom, setZoom] = useState(1)
  const [busca, setBusca] = useState('')
  const [globo, setGlobo] = useState<{ p: Persona; x: number; y: number } | null>(null)
  const lienzo = useRef<HTMLDivElement>(null)
  const arbol = useRef<HTMLDivElement>(null)
  const arrastre = useRef<{ x: number; y: number; izq: number; arr: number } | null>(null)

  const recargar = () =>
    cargar()
      .then((f) => { setFamilia(f); setFallo(false) })
      .catch((e) => { console.error(e); setFallo(true) })

  // Al volver a la pestaña se traen los cambios que hayan hecho otros.
  useEffect(() => {
    recargar()
    window.addEventListener('focus', recargar)
    return () => window.removeEventListener('focus', recargar)
  }, [])

  const centrar = () => {
    const l = lienzo.current
    if (l) l.scrollTo({ left: (l.scrollWidth - l.clientWidth) / 2, top: 0 })
  }
  const listo = familia !== null
  useEffect(() => { if (listo) centrar() }, [listo])

  if (!familia)
    return (
      <p className="cargando">
        {fallo ? <>No pudimos abrir el álbum familiar. <button onClick={recargar}>Intentar de nuevo</button></> : 'Abriendo el álbum familiar…'}
      </p>
    )

  const porId = new Map(familia.personas.map((p) => [p.id, p]))

  async function cambiar(f: Familia) {
    try {
      await guardarCambios(familia!, f)
      setFamilia(f)
      await recargar()
      return true
    } catch (e) {
      console.error(e)
      alert('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.')
      return false
    }
  }

  const padresDe = (p: Persona) => {
    const u = familia!.uniones.find((x) => x.id === p.padres)
    return u ? [u.a, u.b].map((x) => porId.get(x ?? '')).filter(Boolean).map((x) => nombreCompleto(x!)).join(' y ') : ''
  }

  function irA(id: string) {
    setAbierta(id)
    setBusca('')
    // Despliega las ramas que ocultan a esta persona (o a su pareja).
    const abrirRamas = new Set(plegadas)
    let actual: string | undefined = id
    const u = unionesDe(familia!, id)[0]
    if (!porId.get(id)?.padres && u) actual = parejaEn(u, id) ?? id
    while (actual) {
      const sup: Union | undefined = familia!.uniones.find((x) => x.id === porId.get(actual!)?.padres)
      if (!sup) break
      abrirRamas.delete(sup.id)
      actual = porId.get(sup.a)?.padres ? sup.a : (sup.b ?? sup.a)
    }
    setPlegadas(abrirRamas)
    setTimeout(() => document.getElementById(`p-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' }), 50)
  }

  const tarjeta = (p: Persona) => (
    <button
      id={`p-${p.id}`}
      className={`tarjeta${abierta === p.id ? ' activa' : ''}`}
      onClick={() => { setGlobo(null); setAbierta(p.id) }}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse' || arrastre.current) return
        const r = e.currentTarget.getBoundingClientRect()
        setGlobo({ p, x: r.left + r.width / 2, y: r.bottom })
      }}
      onPointerLeave={() => setGlobo(null)}
    >
      <Foto p={p} />
      <span>
        <b>{[p.nombre1, p.nombre2].filter(Boolean).join(' ')}</b>
        <small>{[p.apellido1, p.apellido2].filter(Boolean).join(' ')}</small>
        {p.nacimiento && <small>{p.nacimiento.slice(0, 4)}{falleció(p) && ` – ${p.fallecimiento?.slice(0, 4) ?? '¿?'}`}</small>}
      </span>
    </button>
  )

  /** Las relaciones de una persona, cada una con sus propios hijos. */
  function grupos(p: Persona): Grupo[] {
    const lista: Grupo[] = unionesDe(familia!, p.id).map((u) => ({
      u, de: p, otro: porId.get(parejaEn(u, p.id) ?? ''), hijos: hijosDe(familia!, u.id),
    }))
    // Hijos que una pareja tiene con otra persona: se muestran aparte para no perderlos.
    for (const { otro } of [...lista]) {
      if (!otro) continue
      for (const u of unionesDe(familia!, otro.id)) {
        const hijos = hijosDe(familia!, u.id)
        if (hijos.length && !lista.some((g) => g.u.id === u.id))
          lista.push({ u, de: otro, otro: porId.get(parejaEn(u, otro.id) ?? ''), hijos })
      }
    }
    return lista.filter((g) => g.otro || g.hijos.length)
  }

  const nombreCorto = (p: Persona) => [p.nombre1, p.nombre2].filter(Boolean).join(' ')

  /** Botón "Hijos de X y Y" y, debajo, esos hijos. `arriba` los reparte en columnas. */
  function descendencia(g: Grupo, c: string, arriba: boolean, vistos: Set<string>) {
    if (!g.hijos.length) return null
    const plegada = plegadas.has(g.u.id)
    return (
      <>
        <button
          className="plegar"
          style={tono(c)}
          aria-expanded={!plegada}
          onClick={() => {
            const n = new Set(plegadas)
            n.has(g.u.id) ? n.delete(g.u.id) : n.add(g.u.id)
            setPlegadas(n)
          }}
        >
          {plegada ? '▸' : '▾'} {g.hijos.length === 1 ? 'Hijo/a' : `${g.hijos.length} hijos`} de {nombreCorto(g.de)}
          {g.otro ? ` y ${nombreCorto(g.otro)}` : ''}
        </button>
        {!plegada && (
          <ul className={arriba ? 'ramas' : 'hijos'} style={tono(c)}>
            {g.hijos.map((h) => <li key={h.id}>{nodo(h, arriba && g.hijos.length === 1, vistos)}</li>)}
          </ul>
        )}
      </>
    )
  }

  /** Una persona con su pareja y, debajo, sus descendientes. Con varias parejas, una columna por cada una. */
  function nodo(p: Persona, arriba: boolean, vistos: Set<string>, fundadores = false): React.ReactNode {
    if (vistos.has(p.id)) return null
    vistos.add(p.id)
    const lista = grupos(p)
    lista.forEach((g) => g.otro && vistos.add(g.otro.id))

    if (lista.length <= 1) {
      const g = lista[0]
      const c = fundadores ? 'var(--tinta)' : color(p.id, 0)
      return (
        <>
          <div className={`familia${g?.otro ? '' : ' sola'}`} style={tono(c)}>
            {tarjeta(p)}
            {g?.otro && <><i aria-label="pareja de">♥</i>{tarjeta(g.otro)}</>}
          </div>
          {g && descendencia(g, c, arriba, vistos)}
        </>
      )
    }
    return (
      <>
        <div className="familia sola" style={tono('var(--tinta)')}>{tarjeta(p)}</div>
        <ul className="parejas">
          {lista.map((g, i) => {
            const c = color(p.id, i)
            return (
              <li key={g.u.id} style={tono(c)}>
                <div className="familia" style={tono(c)}>
                  {g.otro ? (
                    <><em>Pareja de {nombreCorto(g.de)}</em>{tarjeta(g.otro)}</>
                  ) : (
                    <em>Falta indicar el otro padre o madre</em>
                  )}
                </div>
                {descendencia(g, c, false, vistos)}
              </li>
            )
          })}
        </ul>
      </>
    )
  }

  // El árbol empieza en la pareja fundadora.
  const fundadora = familia.uniones.find((u) => u.id === familia.raiz)!

  const resultados = busca.trim()
    ? familia.personas.filter((p) => sinTildes(nombreCompleto(p)).includes(sinTildes(busca.trim()))).slice(0, 8)
    : []

  // Cambia el tamaño sin perder lo que está en el centro de la pantalla.
  function acercar(paso: number) {
    const l = lienzo.current!
    const centro = (l.scrollLeft + l.clientWidth / 2) / l.scrollWidth
    setZoom((z) => Math.max(0.3, Math.min(1.6, z + paso)))
    setTimeout(() => (l.scrollLeft = centro * l.scrollWidth - l.clientWidth / 2), 30)
  }

  function verTodo() {
    const l = lienzo.current, a = arbol.current
    if (!l || !a) return
    setZoom(Math.max(0.3, Math.min(1, (l.clientWidth / a.scrollWidth) * zoom * 0.98)))
    setTimeout(centrar, 50)
  }

  function exportar() {
    const enlace = document.createElement('a')
    enlace.href = URL.createObjectURL(new Blob([JSON.stringify(familia)], { type: 'application/json' }))
    enlace.download = `respaldo-familia-${new Date().toISOString().slice(0, 10)}.json`
    enlace.click()
    URL.revokeObjectURL(enlace.href)
  }

  return (
    <main>
      <header>
        <div>
          <h1>Legado Histórico</h1>
          <p>{familia.personas.length} integrantes · cada color une a una pareja con sus hijos</p>
        </div>
        <div className="buscador">
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar un familiar…" aria-label="Buscar un familiar" />
          {resultados.length > 0 && (
            <ul>{resultados.map((p) => <li key={p.id}><button onClick={() => irA(p.id)}>{nombreCompleto(p)}</button></li>)}</ul>
          )}
        </div>
        <nav>
          <button onClick={() => acercar(-0.15)} aria-label="Alejar">−</button>
          <button onClick={() => acercar(0.15)} aria-label="Acercar">+</button>
          <button onClick={verTodo}>Ver todo</button>
          <button onClick={exportar}>Respaldar</button>
        </nav>
      </header>

      <div
        className="lienzo"
        ref={lienzo}
        onScroll={() => setGlobo(null)}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || (e.target as HTMLElement).closest('button')) return
          const l = lienzo.current!
          arrastre.current = { x: e.clientX, y: e.clientY, izq: l.scrollLeft, arr: l.scrollTop }
          l.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const a = arrastre.current
          if (a) lienzo.current!.scrollTo(a.izq - e.clientX + a.x, a.arr - e.clientY + a.y)
        }}
        onPointerUp={() => (arrastre.current = null)}
        onPointerCancel={() => (arrastre.current = null)}
      >
        <div className="arbol" ref={arbol} style={{ zoom }}>
          {nodo(porId.get(fundadora.a)!, true, new Set(), true)}
        </div>
      </div>

      {globo && (
        <div className="globo" style={{ left: globo.x, top: globo.y }} role="tooltip">
          <b>{nombreCompleto(globo.p)}</b>
          <span>Nació: {fechaBonita(globo.p.nacimiento) || 'sin dato'}</span>
          {falleció(globo.p) && <span>Falleció: {fechaBonita(globo.p.fallecimiento) || 'fecha desconocida'}</span>}
          <span>Edad: {edad(globo.p) || 'sin dato'}</span>
          {padresDe(globo.p) && <span>Hijo/a de: {padresDe(globo.p)}</span>}
          <span>Ciudad: {globo.p.ciudad || 'sin dato'}</span>
        </div>
      )}

      {abierta && <Ficha key={abierta} familia={familia} id={abierta} cambiar={cambiar} abrir={irA} cerrar={() => setAbierta(null)} />}
    </main>
  )
}
