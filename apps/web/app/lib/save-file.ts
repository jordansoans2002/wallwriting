// Saves a file the app made. In the browser it's a download; the apps will save
// it their own way (docs/tech/platform.md).
export function saveFile(fileName: string, content: Uint8Array | string, type: string) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** A name without the characters Windows and macOS don't allow in file names. */
export function safeFileName(name: string): string {
  return name
    .replace(/[\\/:*?"<>|\n\r\t]+/g, '-')
    .trim()
    .replace(/\.+$/, '')
}
