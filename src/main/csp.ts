// The renderer loads only its own files and never touches the network.
// The dev server needs inline scripts (React refresh), inline styles and a websocket (HMR).
export function contentSecurityPolicy(mode: 'development' | 'production'): string {
  const dev = mode === 'development'
  const inline = dev ? " 'unsafe-inline'" : ''

  return [
    "default-src 'none'",
    `script-src 'self'${inline}`,
    `style-src 'self'${inline}`,
    "img-src 'self' data:",
    "font-src 'self'",
    dev ? "connect-src 'self' ws:" : "connect-src 'none'",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}
