import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { StatusPill } from './StatusPill'
import { Switch } from './Switch'

describe('StatusPill', () => {
  it.each(['success', 'warning', 'danger'] as const)('shows words and an icon for %s', (tone) => {
    const html = renderToStaticMarkup(<StatusPill tone={tone} label="Status text" />)
    expect(html).toContain('Status text')
    expect(html).toContain('<svg')
    expect(html).toContain(`data-tone="${tone}"`)
  })
})

describe('Switch', () => {
  it('exposes its state to assistive technology', () => {
    const html = renderToStaticMarkup(<Switch label="Start" checked onChange={() => {}} />)
    expect(html).toContain('role="switch"')
    expect(html).toContain('aria-checked="true"')
  })
})
