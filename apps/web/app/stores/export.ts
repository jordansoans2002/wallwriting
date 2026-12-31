import type { Presentation } from '@wallwriting/core'
import { defineStore } from 'pinia'

/** What the export dialog is open for (components/editor/ExportDialog.vue). */
export const useExportStore = defineStore('export', () => {
  const open = ref(false)
  const presentation = shallowRef<Presentation | null>(null)
  /** One song only; null for the whole presentation. */
  const itemId = ref<string | null>(null)

  function start(p: Presentation, onlyItemId: string | null = null) {
    presentation.value = p
    itemId.value = onlyItemId
    open.value = true
  }

  return { open, presentation, itemId, start }
})
