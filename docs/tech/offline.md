# Opening without internet

**Status: Decided** (2027-01-02)

How the website reopens without internet after a reload, a crash or a closed tab. What the user gets is in [../features/live-display.md](../features/live-display.md#not-depending-on-the-internet).

## Decisions

1. **A service worker keeps the app's own files in the browser**: pages, code, screen text, icons and the default font (Noto Sans, all scripts), about 8 MB. It needs no permission, and works in an ordinary tab. Presentations, presets and images stay in IndexedDB ([device-storage.md](device-storage.md)).
2. **The other fonts are kept when first used.** All of them would be another 11 MB. A font never used on a device needs the internet the first time.
3. **The app always opens from the kept files, even when online.** Trying the internet first could hang on weak church Wi-Fi.
4. **The version never changes during a service:**
   - a new version is downloaded in the background, and takes over once every tab and display window is closed (a reload isn't enough);
   - for people who never close tabs, an **Update** button shows by the version number in the Presentations panel. It's hidden while presenting, and refused while any tab has a display window open.
5. **All or nothing.** The list has every file's SHA-256. If one can't be downloaded, or isn't the one listed, the version in use stays and the browser tries again later. Files already downloaded, or unchanged since the last version, aren't downloaded again.
6. **Written by hand** (`apps/web/service-worker/`), not with a library such as Workbox: it's short, and the update rules above are the important part. `build.mjs` adds the file list after `nuxt generate`.
7. **Not in development:** it only starts in the built site. `make preview` has its own port (4000), because the browser would otherwise show the kept build at the address `make dev` uses.
8. **Installing is the user's choice**, and never needed for opening without internet. It adds an icon and a window of its own. Chrome and Edge show an **Install** button by the version number; **Update** takes its place when a new version is ready. Safari and Firefox don't let a site offer it, so there's no button there. The icon is a placeholder.
9. **Icons are built into the app.** By default a static Nuxt site asks api.iconify.design for some of them.

## Not tested yet

- The installed app with a second screen (on staging).
- Safari and Firefox.
