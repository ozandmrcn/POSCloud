// Which addresses a TV screen may show. The web app keeps the chosen screen in the query, and the
// language in front of the path.

const TV_PATH = /^(\/[a-z]{2})?\/tv\/?$/

export function isTvAddress(url: string, webUrl: string): boolean {
  try {
    const actual = new URL(url)
    const base = new URL(webUrl)
    const prefix = base.pathname.replace(/\/+$/, '')
    return (
      actual.origin === base.origin &&
      actual.pathname.startsWith(prefix) &&
      TV_PATH.test(actual.pathname.slice(prefix.length))
    )
  } catch {
    return false
  }
}

/** The part of a TV address that says which screen it shows, or '' while none is chosen. */
export function screenQuery(url: string): string {
  try {
    const params = new URL(url).searchParams
    const device = params.get('device')
    const screen = params.get('screen')
    return device && screen ? new URLSearchParams({ device, screen }).toString() : ''
  } catch {
    return ''
  }
}

export function tvAddress(webUrl: string, query: string): string {
  return `${webUrl.replace(/\/+$/, '')}/tv${query ? `?${query}` : ''}`
}
