'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-semibold">เกิดข้อผิดพลาดในหน้านี้</h1>
      <p className="text-sm text-muted-foreground">{error.message || 'โหลดหน้าไม่สำเร็จ กรุณาลองใหม่'}</p>
      <Button onClick={reset}>ลองใหม่</Button>
    </div>
  )
}
