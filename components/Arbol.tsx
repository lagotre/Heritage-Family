'use client'
import { useEffect, useRef, useState } from 'react'
import Ficha from './Ficha'
import Foto from './Foto'
import {
  Familia, Persona, Union, edad, falleció, fechaBonita, nombreCompleto, parejaEn, unionesDe,
} from '@/lib/datos'
import { cargar, guardarCambios } from '@/lib/nube'
import { ALTO, ANCHO, dibujar } from '@/lib/dibujo'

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
    const fundadores = l?.querySelector<HTMLElement>('.tarjeta')
    if (!l || !fundadores) return
    const r = fundadores.getBoundingClientRect()
    l.scrollTo({ left: l.scrollLeft + r.left + r.width - l.clientWidth / 2, top: 0 })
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

  const tarjeta = (p: Persona, x: number, y: number, c: string) => (
    <button
      key={p.id}
      style={{ left: x, top: y, width: ANCHO, height: ALTO, '--c': c } as React.CSSProperties}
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

  const dibujo = dibujar(familia, plegadas)
  const alternar = (union: string) => {
    const n = new Set(plegadas)
    n.has(union) ? n.delete(union) : n.add(union)
    setPlegadas(n)
  }

  const resultados = busca.trim()
    ? familia.personas.filter((p) => sinTildes(nombreCompleto(p)).includes(sinTildes(busca.trim()))).slice(0, 8)
    : []

  // Cambia el tamaño sin perder lo que está en el centro de la pantalla.
  function acercar(paso: number) {
    const l = lienzo.current!
    const centro = (l.scrollLeft + l.clientWidth / 2) / l.scrollWidth
    setZoom((z) => Math.max(0.1, Math.min(1.6, z + paso)))
    setTimeout(() => (l.scrollLeft = centro * l.scrollWidth - l.clientWidth / 2), 30)
  }

  function verTodo() {
    const l = lienzo.current, a = arbol.current
    if (!l || !a) return
    setZoom(Math.max(0.1, Math.min(1, (l.clientWidth - 40) / dibujo.ancho)))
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
        <div className="arbol" ref={arbol} style={{ zoom, width: dibujo.ancho, height: dibujo.alto }}>
          <svg width={dibujo.ancho} height={dibujo.alto} aria-hidden>
            {dibujo.ramas.map((r, i) => <path key={i} d={r.d} stroke={r.color} strokeWidth={r.grosor} />)}
            {dibujo.hojas.map((h, i) => (
              <path key={i} className="hoja" transform={`translate(${h.x} ${h.y}) rotate(${h.giro}) scale(${h.tam})`} d="M0 0 C4 -8 15 -9 20 0 C15 9 4 8 0 0 Z" />
            ))}
          </svg>
          {dibujo.nodos.map((n) => tarjeta(n.p, n.x, n.y, n.color))}
          {dibujo.corazones.map((h, i) => (
            <span key={i} className="corazon" style={{ left: h.x, top: h.y, color: h.color }} aria-hidden>♥</span>
          ))}
          {dibujo.botones.map((b) => (
            <button
              key={b.union}
              className="plegar"
              style={{ left: b.x, top: b.y, background: b.color }}
              title={b.titulo}
              aria-label={`${b.abierto ? 'Ocultar' : 'Mostrar'} ${b.titulo}`}
              aria-expanded={b.abierto}
              onClick={() => alternar(b.union)}
            >
              {b.abierto ? '▾' : '▸'} {b.texto}
            </button>
          ))}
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
