import type { Metadata, Viewport } from 'next'
import { Geist } from 'next/font/google'
import 'mapbox-gl/dist/mapbox-gl.css'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })

export const metadata: Metadata = {
  title: 'Go Drop 2.0 | Transport management',
  description: 'A connected workspace for safer school journeys.',
}
export const viewport: Viewport = { themeColor: '#f6f8f7', colorScheme: 'light' }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="bg-background"><body className={`${geist.variable} font-sans antialiased`}>{children}</body></html>
}
