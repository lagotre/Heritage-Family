import type { Metadata, Viewport } from 'next'
import { Poppins, Inter } from 'next/font/google'
import './globals.css'

const titulos = Poppins({ subsets: ['latin'], weight: ['600', '700'], variable: '--titulos' })
const texto = Inter({ subsets: ['latin'], variable: '--texto' })

export const metadata: Metadata = {
  title: 'Legado Histórico',
  description: 'El árbol genealógico de nuestra familia',
  robots: { index: false, follow: false },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1 }

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${titulos.variable} ${texto.variable}`}>
      <body>{children}</body>
    </html>
  )
}
