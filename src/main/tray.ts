import { Menu, Tray } from 'electron'
import type { ConnectionStatus } from '../shared/connection-status'
import { createStatusIcon } from './tray-icon'

export interface TrayOptions {
  getStatus: () => ConnectionStatus
  getStatusLabel: (status: ConnectionStatus) => string
  getQuitLabel: () => string
  activate: () => void
  quit: () => void
}

export function trayTooltip(status: ConnectionStatus, label: string): string {
  return `POS Cloud — ${label}`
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
    this.tray?.setContextMenu(
      Menu.buildFromTemplate([
        { label: this.options.getQuitLabel(), click: () => this.options.quit() },
      ]),
    )
  }
}
