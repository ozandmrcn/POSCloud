import { Menu, Tray, type MenuItemConstructorOptions } from 'electron'
import type { ConnectionStatus } from '../shared/connection-status'
import { createStatusIcon } from './tray-icon'

export interface TrayOptions {
  getStatus: () => ConnectionStatus
  getStatusLabel: (status: ConnectionStatus) => string
  getMenuLabels: () => {
    open: string
    testPage: string
    quit: string
    openTv?: string
    closeTv?: string
  }
  /** Whether TV menu screens are shown now, chosen but closed, or not in use. */
  tvScreens?: () => 'open' | 'closed' | 'none'
  openTvScreens?: () => void
  closeTvScreens?: () => void
  /** False while the PC is not paired: there is nothing to ask for a test page. */
  canPrintTestPage: () => boolean
  printTestPage: () => void
  activate: () => void
  quit: () => void
}

export function trayTooltip(status: ConnectionStatus, label: string): string {
  return `POS Cloud — ${label}`
}

export function trayMenu(options: TrayOptions): MenuItemConstructorOptions[] {
  const labels = options.getMenuLabels()
  const tv = options.tvScreens?.() ?? 'none'
  const tvItem: MenuItemConstructorOptions[] =
    tv === 'open'
      ? [{ label: labels.closeTv, click: () => options.closeTvScreens?.() }]
      : tv === 'closed'
        ? [{ label: labels.openTv, click: () => options.openTvScreens?.() }]
        : []
  return [
    { label: labels.open, click: () => options.activate() },
    {
      label: labels.testPage,
      enabled: options.canPrintTestPage(),
      click: () => options.printTestPage(),
    },
    ...tvItem,
    { type: 'separator' },
    { label: labels.quit, click: () => options.quit() },
  ]
}

export class TrayController {
  private tray: Tray | null = null

  constructor(private readonly options: TrayOptions) {}

  show(): void {
    if (this.tray) return
    this.tray = new Tray(createStatusIcon(this.options.getStatus()))
    this.setStatus(this.options.getStatus())
    this.tray.on('click', () => this.options.activate())
  }

  setStatus(status: ConnectionStatus): void {
    if (!this.tray) return
    this.tray.setImage(createStatusIcon(status))
    this.tray.setToolTip(trayTooltip(status, this.options.getStatusLabel(status)))
    this.setMenu()
  }

  refresh(): void {
    if (!this.tray) return
    this.setStatus(this.options.getStatus())
  }

  destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }

  private setMenu(): void {
    this.tray?.setContextMenu(Menu.buildFromTemplate(trayMenu(this.options)))
  }
}
