import { slideFontFaces } from '~/lib/slide-fonts'

// Declares the slide fonts on every page.
export default defineNuxtPlugin(() => {
  const { baseURL } = useRuntimeConfig().app
  useHead({ style: [{ key: 'slide-fonts', innerHTML: slideFontFaces(baseURL) }] })
})
