function parseUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

/** Only `https:` links may be handed to the operating system. */
export function isSafeExternalUrl(value: string): boolean {
  return parseUrl(value)?.protocol === 'https:'
}

/**
 * True when `url` is the app's own page. `appUrl` is the dev server address or the `file:` URL of the
 * bundled `index.html`.
 */
export function isAppUrl(url: string, appUrl: string): boolean {
  const actual = parseUrl(url)
  const expected = parseUrl(appUrl)
  if (!actual || !expected || actual.protocol !== expected.protocol) return false

  // `file:` URLs have no usable origin, so the whole path must match.
  if (expected.protocol === 'file:') {
    return actual.host === expected.host && actual.pathname === expected.pathname
  }
  return actual.origin === expected.origin
}
