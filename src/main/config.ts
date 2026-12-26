// Set at build time from `POS_API_URL` (see electron.vite.config.mts). The user never types it.
declare const __POS_API_URL__: string

export const apiUrl = (): string => __POS_API_URL__
