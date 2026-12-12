import { Persona, falleció } from '@/lib/datos'

export default function Foto({ p, grande }: { p: Persona; grande?: boolean }) {
  const clase = `foto${grande ? ' grande' : ''}${falleció(p) ? ' difunto' : ''}`
  if (p.foto) return <img className={clase} src={p.foto} alt="" />
  return (
    <span className={clase} aria-hidden>
      {(p.nombre1[0] || '?') + (p.apellido1[0] || '')}
    </span>
  )
}
