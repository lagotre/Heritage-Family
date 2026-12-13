'use client'
import { useState } from 'react'
import Foto from './Foto'
import {
  Familia, Persona, Relacion, agregar, cambiarPadres, edad, eliminar, fechaBonita, falleció, guardar,
  hijosDe, leerFecha, nombreCompleto, nuevoId, parejaEn, unionesDe,
} from '@/lib/datos'

type Modo = { tipo: 'ver' } | { tipo: 'editar' } | { tipo: 'nuevo'; rel: Relacion }
type Props = {
  familia: Familia
  id: string
  cambiar: (f: Familia) => Promise<boolean>
  abrir: (id: string) => void
  cerrar: () => void
}

/** Recorta y reduce la foto para que la app siga liviana. */
async function reducirFoto(archivo: File): Promise<string> {
  const img = await createImageBitmap(archivo)
  const lado = Math.min(img.width, img.height)
  const c = document.createElement('canvas')
  c.width = c.height = Math.min(320, lado)
  c.getContext('2d')!.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.8)
}

export default function Ficha({ familia, id, cambiar, abrir, cerrar }: Props) {
  const [modo, setModo] = useState<Modo>({ tipo: 'ver' })
  const p = familia.personas.find((x) => x.id === id)
  if (!p) return null
  const persona = (pid: string | null) => familia.personas.find((x) => x.id === pid)
  const uniones = unionesDe(familia, id)
  const parejas = uniones.map((u) => persona(parejaEn(u, id))).filter((x): x is Persona => Boolean(x))
  const hijosPorPareja = uniones
    .map((u) => ({ u, otro: persona(parejaEn(u, id)), hijos: hijosDe(familia, u.id) }))
    .filter((g) => g.hijos.length)
  const sinAsignar = uniones.filter((u) => !u.b).flatMap((u) => hijosDe(familia, u.id))
  const unionPadres = familia.uniones.find((u) => u.id === p.padres)
  const padres = unionPadres ? [persona(unionPadres.a), persona(unionPadres.b)].filter((x): x is Persona => Boolean(x)) : []
  const raiz = familia.uniones.find((u) => u.id === familia.raiz)!
  const fundador = raiz.a === id || raiz.b === id

  /** Parejas de padres posibles para esta persona, para corregir de quién es hijo. */
  const opcionesPadres = () => {
    if (!unionPadres) return []
    const posibles = [unionPadres.a, unionPadres.b].filter((x): x is string => Boolean(x))
    const lista = new Map<string, string>()
    for (const de of posibles) {
      const suyas = unionesDe(familia, de)
      for (const u of suyas) {
        const otro = persona(parejaEn(u, de))
        lista.set(u.id, otro ? `${nombreCompleto(persona(de)!)} y ${nombreCompleto(otro)}` : `${nombreCompleto(persona(de)!)} (otro padre o madre sin registrar)`)
      }
      if (!suyas.some((u) => !u.b)) lista.set(`solo:${de}`, `${nombreCompleto(persona(de)!)} (otro padre o madre sin registrar)`)
    }
    return [...lista].map(([valor, texto]) => ({ valor, texto }))
  }

  const enlaces = (titulo: string, lista: Persona[]) =>
    lista.length > 0 && (
      <section>
        <h3>{titulo}</h3>
        {lista.map((x) => (
          <button key={x.id} className="enlace" onClick={() => abrir(x.id)}>{nombreCompleto(x)}</button>
        ))}
      </section>
    )

  const dato = (nombre: string, valor?: string) => (
    <><dt>{nombre}</dt><dd>{valor || <em>por completar</em>}</dd></>
  )

  return (
    <aside className="panel" role="dialog" aria-label={`Ficha de ${nombreCompleto(p)}`}>
      <button className="cerrar" onClick={cerrar} aria-label="Cerrar ficha">×</button>
      {modo.tipo === 'ver' && (
        <>
          <Foto p={p} grande />
          <h2>{nombreCompleto(p)}</h2>
          <dl>
            {dato('Nacimiento', fechaBonita(p.nacimiento))}
            {falleció(p) && dato('Fallecimiento', fechaBonita(p.fallecimiento) || 'Fecha desconocida')}
            {dato('Edad', edad(p) && (falleció(p) ? `vivió ${edad(p)}` : edad(p)))}
            {dato('Lugar de nacimiento', p.lugarNacimiento)}
            {dato('Profesión', p.profesion)}
            {dato('Ciudad', p.ciudad)}
            {dato('País', p.pais)}
          </dl>
          {enlaces('Padres', padres)}
          {enlaces('Parejas', parejas)}
          {hijosPorPareja.map((g) => (
            <div key={g.u.id}>
              {enlaces(g.otro ? `Hijos con ${nombreCompleto(g.otro)}` : parejas.length ? 'Hijos (falta indicar el otro padre o madre)' : 'Hijos', g.hijos)}
            </div>
          ))}
          <div className="acciones">
            <button className="principal" onClick={() => setModo({ tipo: 'editar' })}>Editar ficha</button>
            <button onClick={() => setModo({ tipo: 'nuevo', rel: 'pareja' })}>+ Pareja</button>
            <button onClick={() => setModo({ tipo: 'nuevo', rel: 'hijo' })}>+ Hijo o hija</button>
            {fundador && !p.padres && (
              <button onClick={() => setModo({ tipo: 'nuevo', rel: 'padre' })}>+ Padre o madre</button>
            )}
            <button
              className="peligro"
              onClick={async () => {
                const r = eliminar(familia, id)
                if (typeof r === 'string') return alert(r)
                if (confirm(`¿Eliminar la ficha de ${nombreCompleto(p)}?`) && (await cambiar(r))) cerrar()
              }}
            >
              Eliminar
            </button>
          </div>
        </>
      )}
      {modo.tipo === 'editar' && (
        <Formulario
          titulo="Editar ficha"
          base={p}
          opciones={p.padres ? opcionesPadres() : undefined}
          etiquetaOpciones="Hijo o hija de"
          inicial={p.padres}
          cancelar={() => setModo({ tipo: 'ver' })}
          enviar={async (nueva, opcion) => {
            const f = guardar(familia, nueva)
            if (await cambiar(p.padres ? cambiarPadres(f, id, opcion) : f)) setModo({ tipo: 'ver' })
          }}
        />
      )}
      {modo.tipo === 'nuevo' && (
        <Formulario
          key={modo.rel}
          titulo={{ hijo: 'Nuevo hijo o hija', pareja: 'Nueva pareja', padre: 'Nuevo padre o madre' }[modo.rel] + ` de ${p.nombre1}`}
          base={{ id: nuevoId(), nombre1: '', nombre2: '', apellido1: '', apellido2: '' }}
          opciones={
            modo.rel === 'hijo'
              ? [
                  ...uniones.map((u) => {
                    const o = persona(parejaEn(u, id))
                    return { valor: u.id, texto: o ? `${p.nombre1} y ${nombreCompleto(o)}` : `${p.nombre1} (otro padre o madre sin registrar)` }
                  }),
                  ...(uniones.length && !uniones.some((u) => !u.b) ? [{ valor: 'solo', texto: `${p.nombre1} (otro padre o madre sin registrar)` }] : []),
                ]
              : undefined
          }
          etiquetaOpciones="¿Hijo o hija de qué pareja?"
          casillas={modo.rel === 'pareja' ? sinAsignar : undefined}
          cancelar={() => setModo({ tipo: 'ver' })}
          enviar={async (nueva, opcion, marcados) => {
            const union = opcion === 'solo' ? undefined : opcion || undefined
            if (await cambiar(agregar(familia, id, modo.rel, nueva, union, marcados))) {
              setModo({ tipo: 'ver' })
              abrir(nueva.id)
            }
          }}
        />
      )}
    </aside>
  )
}

function Formulario(props: {
  titulo: string
  base: Persona
  opciones?: { valor: string; texto: string }[]
  etiquetaOpciones?: string
  inicial?: string
  casillas?: Persona[]
  enviar: (p: Persona, opcion: string, marcados: string[]) => Promise<void>
  cancelar: () => void
}) {
  const [p, setP] = useState(props.base)
  const [nace, setNace] = useState(fechaBonita(p.nacimiento))
  const [muere, setMuere] = useState(fechaBonita(p.fallecimiento))
  // Con varias parejas no se preselecciona ninguna: hay que elegir.
  const [opcion, setOpcion] = useState(props.inicial ?? (props.opciones?.length === 1 ? props.opciones[0].valor : ''))
  const [marcados, setMarcados] = useState<string[]>([])
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const campo = (clave: 'nombre1' | 'nombre2' | 'apellido1' | 'apellido2' | 'lugarNacimiento' | 'profesion' | 'ciudad' | 'pais', etiqueta: string, obligatorio = false) => (
    <label>
      {etiqueta}
      <input value={p[clave] ?? ''} required={obligatorio} maxLength={60} onChange={(e) => setP({ ...p, [clave]: e.target.value })} />
    </label>
  )

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    const nacimiento = leerFecha(nace)
    const fallecimiento = leerFecha(muere)
    if (nacimiento === null || fallecimiento === null) return setError('Escribe las fechas como DD/MM/AAAA, o solo el año.')
    if (nacimiento && fallecimiento && fallecimiento.slice(0, 4) < nacimiento.slice(0, 4))
      return setError('El fallecimiento no puede ser anterior al nacimiento.')
    setGuardando(true)
    await props.enviar({ ...p, nombre1: p.nombre1.trim(), nacimiento, fallecimiento, fallecido: p.fallecido || Boolean(fallecimiento) }, opcion, marcados)
    setGuardando(false)
  }

  return (
    <form onSubmit={enviar}>
      <h2>{props.titulo}</h2>
      {props.opciones && props.opciones.length > 1 && (
        <label>
          {props.etiquetaOpciones}
          <select value={opcion} required onChange={(e) => setOpcion(e.target.value)}>
            <option value="" disabled>Elige…</option>
            {props.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
          </select>
        </label>
      )}
      {props.casillas && props.casillas.length > 0 && (
        <fieldset>
          <legend>Marca SOLO los hijos que son de esta pareja</legend>
          {props.casillas.map((h) => (
            <label className="casilla" key={h.id}>
              <input
                type="checkbox"
                checked={marcados.includes(h.id)}
                onChange={(e) => setMarcados(e.target.checked ? [...marcados, h.id] : marcados.filter((x) => x !== h.id))}
              />
              {nombreCompleto(h)}
            </label>
          ))}
        </fieldset>
      )}
      <div className="foto-campo">
        <Foto p={p} />
        <label>
          Fotografía
          <input
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const archivo = e.target.files?.[0]
              if (!archivo) return
              try {
                const foto = await reducirFoto(archivo)
                setP((v) => ({ ...v, foto }))
                setError('')
              } catch {
                setError('No se pudo leer la foto. Prueba con una imagen JPG o PNG.')
              }
            }}
          />
        </label>
      </div>
      <div className="dos">
        {campo('nombre1', 'Primer nombre', true)}
        {campo('nombre2', 'Segundo nombre')}
        {campo('apellido1', 'Primer apellido')}
        {campo('apellido2', 'Segundo apellido')}
        <label>Nacimiento<input value={nace} onChange={(e) => setNace(e.target.value)} placeholder="DD/MM/AAAA o año" /></label>
        <label>Fallecimiento<input value={muere} onChange={(e) => setMuere(e.target.value)} placeholder="Vacío si vive" /></label>
      </div>
      <label className="casilla">
        <input type="checkbox" checked={Boolean(p.fallecido)} onChange={(e) => { setP({ ...p, fallecido: e.target.checked }); if (!e.target.checked) setMuere('') }} />
        Ya falleció (aunque no se sepa la fecha)
      </label>
      {campo('lugarNacimiento', 'Lugar de nacimiento')}
      {campo('profesion', 'Profesión')}
      <div className="dos">
        {campo('ciudad', 'Ciudad')}
        {campo('pais', 'País')}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="acciones">
        <button className="principal" type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" onClick={props.cancelar}>Cancelar</button>
      </div>
    </form>
  )
}
