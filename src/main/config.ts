// Set at build time from `POS_API_URL` (see electron.vite.config.mts). The user never types it.
declare const __POS_API_URL__: string

export const apiUrl = (): string => __POS_API_URL__

// Set from `POS_WEB_URL`; empty when the build has no TV menu.
declare const __POS_WEB_URL__: string

export const webUrl = (): string => __POS_WEB_URL__
