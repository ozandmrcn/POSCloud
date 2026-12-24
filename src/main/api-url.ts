// Checks `POS_API_URL` while building. Error messages never contain the value, so the address does
// not end up in public build logs.

const localHosts = ['localhost', '127.0.0.1']

export function parseApiUrl(
  value: string | undefined,
  { development }: { development: boolean },
): string {
  if (!value) {
    throw new Error('POS_API_URL is not set. Copy .env.example to .env and fill it in.')
  }

  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('POS_API_URL is not a valid URL.')
  }

  const localDevelopment =
    development && url.protocol === 'http:' && localHosts.includes(url.hostname)
  if (url.protocol !== 'https:' && !localDevelopment) {
    throw new Error(
      'POS_API_URL must use https. http is allowed only for localhost while developing.',
    )
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('POS_API_URL must not contain credentials, a query or a fragment.')
  }

  return url.href.replace(/\/+$/, '')
}
