/**
 * Minimal styled error page for OAuth failures. Kept separate from React so it
 * can be returned straight from a Route Handler.
 */
export function htmlError(title: string, detail: string, backHref: string): Response {
  const esc = (value: string) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const body = `<!doctype html>
<html lang="th"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0a0e17; color:#e7eefc;
    font:15px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", "Noto Sans Thai", sans-serif; }
  .box { max-width:470px; padding:32px; border:1px solid #1f2b40; border-radius:14px;
    background:linear-gradient(180deg,#131a29,#0f1420); }
  h1 { margin:0 0 10px; font-size:19px; }
  p { margin:0 0 20px; color:#93a3bd; font-size:14px; }
  a { display:inline-block; padding:10px 18px; border-radius:10px; background:#38bdf8; color:#071322;
    font-weight:700; text-decoration:none; font-size:14px; }
</style></head>
<body><div class="box">
  <h1>${esc(title)}</h1>
  <p>${esc(detail)}</p>
  <a href="${esc(backHref)}">กลับไปหน้าสแกน</a>
</div></body></html>`;

  return new Response(body, {
    status: 400,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}
