import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Home } from '../screens/Home'
import { SignIn } from '../screens/SignIn'
import { Tutorial } from '../screens/Tutorial'
import { StationList } from './StationList'
import { StatusPill } from './StatusPill'
import { Switch } from './Switch'
import { UpdateStatus } from './UpdateStatus'

describe('Home', () => {
  it.each([
    ['connected', 'Connected'],
    ['connecting', 'Connecting'],
    ['no_internet', 'No internet'],
    ['server_unreachable', 'Server unreachable'],
    ['printer_not_found', 'Printer not found'],
  ] as const)('shows the %s status', (status, label) => {
    const html = renderToStaticMarkup(
      <Home language="en" status={status} onOpenSettings={() => {}} />,
    )
    expect(html).toContain(label)
  })
})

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

describe('SignIn', () => {
  it('shows the revoked-device notice when given one', () => {
    const html = renderToStaticMarkup(
      <SignIn language="en" notice="deviceRevoked" onSignedIn={() => {}} />,
    )
    expect(html).toContain('This PC was removed from the business')
    expect(html).toContain('role="alert"')
  })
})

describe('recent prints', () => {
  it('shows the station and the result', () => {
    const html = renderToStaticMarkup(
      <Home
        language="en"
        status="connected"
        prints={[{ id: '1', station: 'Bar', status: 'FAILED', at: '2026-12-26T10:00:00.000Z' }]}
        onOpenSettings={() => {}}
      />,
    )
    expect(html).toContain('Bar')
    expect(html).toContain('Not printed')
  })
})

describe('Tutorial', () => {
  it('starts at the first step and can be skipped', () => {
    const html = renderToStaticMarkup(<Tutorial language="en" onDone={() => {}} />)
    expect(html).toContain('Sign in with the owner account')
    expect(html).toContain('1 / 4')
    expect(html).toContain('Skip')
  })
})

describe('station list', () => {
  it('shows the printer, the other PC and the old server hint', () => {
    const html = renderToStaticMarkup(
      <StationList
        language="en"
        onOpen={() => {}}
        result={{
          ok: true,
          stations: [
            {
              id: '1',
              name: 'Mutfak',
              isReceiptStation: false,
              route: { printerName: 'POS-80', paperWidth: 80, copies: 1 },
              otherPc: null,
            },
            { id: '2', name: 'Bar', isReceiptStation: false, route: null, otherPc: 'Bar PC' },
          ],
        }}
      />,
    )
    expect(html).toContain('POS-80')
    expect(html).toContain('Printed by Bar PC')
    expect(
      renderToStaticMarkup(<StationList language="en" onOpen={() => {}} result={{ ok: false }} />),
    ).toContain('cannot be shown')
  })
})

describe('updates', () => {
  const render = (state: Parameters<typeof UpdateStatus>[0]['state']) =>
    renderToStaticMarkup(
      <UpdateStatus
        language="en"
        state={state}
        onCheck={() => {}}
        onDownload={() => {}}
        onRestart={() => {}}
      />,
    )

  it('offers the download, shows progress and then the restart', () => {
    expect(render({ status: 'available', version: '1.2.0' })).toContain('Version 1.2.0')
    expect(render({ status: 'downloading', version: '1.2.0', percent: 42 })).toContain('42%')
    expect(render({ status: 'ready', version: '1.2.0' })).toContain('Restart and update')
  })

  it('says on Home that a new version exists', () => {
    const html = renderToStaticMarkup(
      <Home
        language="en"
        status="connected"
        update={{ status: 'available', version: '1.2.0' }}
        onOpenSettings={() => {}}
      />,
    )
    expect(html).toContain('Version 1.2.0 is available.')
  })
})
