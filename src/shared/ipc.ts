// Contract between the main process and the renderer. Channels and payload types live here.

export interface AppInfo {
  version: string
}

export interface IpcContract {
  'app:getInfo': { args: []; result: AppInfo }
}

export type IpcChannel = keyof IpcContract

/** What the preload script exposes as `window.posCloud`. */
export interface PosCloudApi {
  getAppInfo: () => Promise<AppInfo>
}
