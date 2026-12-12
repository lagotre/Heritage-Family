'use client'
import { useEffect, useRef, useState } from 'react'
import Ficha from './Ficha'
import Foto from './Foto'
import {
  Familia, Persona, Union, edad, esFamilia, falleció, fechaBonita, hijosDe, nombreCompleto, parejaEn, unionesDe,
} from '@/lib/datos'

const CLAVE = 'legado-historico'
const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export default function Arbol({ inicial }: { inicial: Familia }) {
  const [familia, setFamilia] = useState<Familia | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [plegadas, setPlegadas] = useState<Set<string>>(new Set())
  const [zoom, setZoom] = useState(1)
  const [busca, setBusca] = useState('')
  const [globo, setGlobo] = useState<{ p: Persona; x: number; y: number } | null>(null)
  const lienzo = useRef<HTMLDivElement>(null)
  const arbol = useRef<HTMLDivElement>(null)
  const arrastre = useRef<{ x: number; y: number; izq: number; arr: number } | null>(null)

  useEffect(() => {
    let datos = inicial
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE) || 'null')
      if (esFamilia(guardado)) datos = guardado
    } catch {}
    setFamilia(datos)
  }, [inicial])

  const centrar = () => {
    const l = lienzo.current
    if (l) l.scrollTo({ left: (l.scrollWidth - l.clientWidth) / 2, top: 0 })
  }
  const listo = familia !== null
  useEffect(() => { if (listo) centrar() }, [listo])

  if (!familia) return <p className="cargando">Abriendo el álbum familiar…</p>

  const porId = new Map(familia.personas.map((p) => [p.id, p]))

  function cambiar(f: Familia) {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(f))
    } catch {
      alert('No hay espacio en este navegador para guardar más fotos. Descarga un respaldo.')
      return false
    }
    setFamilia(f)
    return true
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
      abrirRamas.delete(sup.a)
      if (sup.b) abrirRamas.delete(sup.b)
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

  /** Una persona con sus parejas y, debajo, sus descendientes. */
  function nodo(p: Persona, vistos: Set<string>): React.ReactNode {
    if (vistos.has(p.id)) return null
    vistos.add(p.id)
    const uniones = unionesDe(familia!, p.id)
    const hijos = uniones.flatMap((u) => hijosDe(familia!, u.id))
    const plegada = plegadas.has(p.id)
    return (
      <>
        <div className="pareja">
          {tarjeta(p)}
          {uniones.map((u) => {
            const o = porId.get(parejaEn(u, p.id) ?? '')
            return o ? <div className="conyuge" key={u.id}>{tarjeta(o)}</div> : null
          })}
          {hijos.length > 0 && (
            <button
              className="plegar"
              aria-expanded={!plegada}
              onClick={() => {
                const n = new Set(plegadas)
                n.has(p.id) ? n.delete(p.id) : n.add(p.id)
                setPlegadas(n)
              }}
            >
              {plegada ? '▸' : '▾'} {hijos.length} {hijos.length === 1 ? 'hijo' : 'hijos'}
            </button>
          )}
        </div>
        {hijos.length > 0 && !plegada && (
          <ul className="hijos">{hijos.map((h) => <li key={h.id}>{nodo(h, vistos)}</li>)}</ul>
        )}
      </>
    )
  }

  // Parte superior: parejas fundadoras, bajando mientras haya una sola rama.
  const vistos = new Set<string>()
  const cabeza: Union[] = []
  let union: Union | undefined = familia.uniones.find((u) => u.id === familia.raiz)
  let ramas: Persona[] = []
  while (union) {
    cabeza.push(union)
    const miembros = [union.a, union.b].filter((x): x is string => Boolean(x))
    miembros.forEach((m) => vistos.add(m))
    const propias = [...new Set(miembros.flatMap((m) => unionesDe(familia, m)))]
    ramas = propias.flatMap((u) => hijosDe(familia, u.id))
    const unica: Persona | undefined = ramas.length === 1 ? ramas[0] : undefined
    union = unica ? unionesDe(familia, unica.id).find((u) => hijosDe(familia, u.id).length) : undefined
  }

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

  async function importar(archivo?: File) {
    if (!archivo) return
    try {
      const datos = JSON.parse(await archivo.text())
      if (!esFamilia(datos)) throw new Error()
      if (confirm('Esto reemplaza el árbol de este navegador por el del respaldo. ¿Continuar?') && cambiar(datos)) setAbierta(null)
    } catch {
      alert('Ese archivo no es un respaldo válido.')
    }
  }

  return (
    <main>
      <header>
        <div>
          <h1>Legado Histórico</h1>
          <p>{familia.personas.length} integrantes de la familia</p>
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
          <label className="boton">
            Restaurar
            <input type="file" accept=".json" hidden onChange={(e) => { importar(e.target.files?.[0]); e.target.value = '' }} />
          </label>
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
          {cabeza.map((u) => (
            <div className="fundadores" key={u.id}>
              {tarjeta(porId.get(u.a)!)}
              {u.b && <><i aria-hidden>❦</i>{tarjeta(porId.get(u.b)!)}</>}
            </div>
          ))}
          {ramas.length > 0 && <ul className="ramas">{ramas.map((h) => <li key={h.id}>{nodo(h, vistos)}</li>)}</ul>}
        </div>
      </div>

      {globo && (
        <div className="globo" style={{ left: globo.x, top: globo.y }} role="tooltip">
          <b>{nombreCompleto(globo.p)}</b>
          <span>Nació: {fechaBonita(globo.p.nacimiento) || 'sin dato'}</span>
          {falleció(globo.p) && <span>Falleció: {fechaBonita(globo.p.fallecimiento) || 'fecha desconocida'}</span>}
          <span>Edad: {edad(globo.p) || 'sin dato'}</span>
          <span>Ciudad: {globo.p.ciudad || 'sin dato'}</span>
        </div>
      )}

      {abierta && <Ficha key={abierta} familia={familia} id={abierta} cambiar={cambiar} abrir={irA} cerrar={() => setAbierta(null)} />}
    </main>
  )
}
