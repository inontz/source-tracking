'use client'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="th" className="dark">
      <body style={{ background: '#262523', color: '#f5f4f0', fontFamily: 'sans-serif' }}>
        <div style={{ maxWidth: 520, margin: '20vh auto', padding: 24, textAlign: 'center' }}>
          <h1 style={{ fontSize: 20, marginBottom: 12 }}>เกิดข้อผิดพลาดในแอป</h1>
          <p style={{ fontSize: 14, opacity: 0.7, marginBottom: 20 }}>{error.message || 'โหลดแอปไม่สำเร็จ'}</p>
          <button
            onClick={reset}
            style={{ padding: '8px 16px', borderRadius: 6, border: 0, cursor: 'pointer' }}
          >
            ลองใหม่
          </button>
        </div>
      </body>
    </html>
  )
}
