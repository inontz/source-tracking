import type { Metadata, Viewport } from 'next'
import { IBM_Plex_Sans_Thai, JetBrains_Mono } from 'next/font/google'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import './globals.css'

const plexThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex-thai',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
})

export const metadata: Metadata = {
  title: 'Source Tracking — สแกนช่องโหว่ Repository',
  description: 'สแกน repository เพื่อหา secret, dependency ที่มีช่องโหว่, โค้ดที่เสี่ยง และการตั้งค่าที่ไม่ปลอดภัย',
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#262523',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="th" className={cn('dark bg-background', plexThai.variable, jetbrainsMono.variable)}>
      <body className="font-sans antialiased">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster theme="dark" position="bottom-right" />
      </body>
    </html>
  )
}
