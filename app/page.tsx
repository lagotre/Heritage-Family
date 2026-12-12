import { readFile } from 'node:fs/promises'
import path from 'node:path'
import Arbol from '@/components/Arbol'
import { FAMILIA_INICIAL, esFamilia } from '@/lib/datos'

// Datos reales: archivo local que no se sube a GitHub. Si no existe, se empieza en blanco.
async function cargarInicial() {
  try {
    const json = JSON.parse(await readFile(path.join(process.cwd(), 'datos', 'familia.local.json'), 'utf8'))
    if (esFamilia(json)) return json
  } catch {}
  return FAMILIA_INICIAL
}

export default async function Pagina() {
  return <Arbol inicial={await cargarInicial()} />
}
