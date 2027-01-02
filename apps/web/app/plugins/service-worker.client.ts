import { listenForInstall } from '~/lib/app-install'
import { startServiceWorker } from '~/lib/app-update'

// Only in the built site: in development it would serve old files.
export default defineNuxtPlugin(() => {
  if (import.meta.dev) return
  listenForInstall()
  const { baseURL } = useRuntimeConfig().app
  startServiceWorker(`${baseURL}sw.js`).catch(console.error)
})
