import type { Metadata, Viewport } from 'next'
import { IBM_Plex_Mono, IBM_Plex_Sans_Thai } from 'next/font/google'
import { Toaster } from '@/components/ui/sonner'
import './globals.css'

const plexThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex-thai',
})

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-mono',
})

export const metadata: Metadata = {
  title: 'Bastion — สแกนช่องโหว่ Repository',
  description:
    'เชื่อมต่อ GitLab หรือ GitHub แล้วสแกน repository เพื่อค้นหา secret ที่รั่วไหล dependency ที่มีช่องโหว่ โค้ดที่เสี่ยง และการตั้งค่าที่ไม่ปลอดภัย',
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#1a1f2b',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="th" className={`dark bg-background ${plexThai.variable} ${plexMono.variable}`}>
      <body className="font-sans antialiased">
        {children}
        <Toaster theme="dark" position="bottom-right" />
      </body>
    </html>
  )
}
