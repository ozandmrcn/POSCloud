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
  return parseAddress('POS_API_URL', value, development)
}

/** The web app's address, for the TV menu. Optional: without it the app offers no TV screens. */
export function parseWebUrl(
  value: string | undefined,
  { development }: { development: boolean },
): string {
  return value ? parseAddress('POS_WEB_URL', value, development) : ''
}

function parseAddress(name: string, value: string, development: boolean): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} is not a valid URL.`)
  }

  const localDevelopment =
    development && url.protocol === 'http:' && localHosts.includes(url.hostname)
  if (url.protocol !== 'https:' && !localDevelopment) {
    throw new Error(`${name} must use https. http is allowed only for localhost while developing.`)
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error(`${name} must not contain credentials, a query or a fragment.`)
  }

  return url.href.replace(/\/+$/, '')
}
