import type { SongItem } from '@wallwriting/core'

/** The names of the versions a song shows, in order, e.g. "Kannada + English"; empty for none. */
export function shownVersionNames(item: SongItem): string {
  return item.shownVersions
    .map((id) => item.song.versions.find((v) => v.id === id)?.name)
    .filter(Boolean)
    .join(' + ')
}
