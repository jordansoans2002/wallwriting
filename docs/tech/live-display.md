# Live display

**Status: Decided** (2027-01-01)

How the app shows slides on another screen. What it does is in [../features/live-display.md](../features/live-display.md).

## Windows

1. **The display window is a page of the app**, `/display`, opened by the operator's tab. It only draws: it knows nothing about songs or settings. It's opened as `/display/index.html`, because the hosted site only finds a page by its file's full address.
2. **The operator's tab decides what's on screen** and sends the display a **finished slide layout** ([slide-rendering.md](slide-rendering.md)), the same data the preview draws from. The slide on screen is therefore a copy, and can't change while someone types.
3. **They talk over a `BroadcastChannel`**, named after the live session. Either side can reload and carry on: the display asks for the current slide when it opens, and keeps showing the last one while the operator's tab reloads.
4. **Fonts and images come from the device.** The display loads a slide's fonts before drawing it, so letters never change shape on screen. Background images are read from the device's storage by id. The operator's tab sends the list of everything the presentation uses at the start, and again when it changes, so nothing loads in the middle of a service.
5. **Keys pressed in the display window** are passed back to the operator's tab, because the window may have the focus.
6. **The operator's tab keeps its live session through a reload**, in the tab's session storage, and finds the window again.
7. **The display keeps the screen awake** with a wake lock, where the browser has one.

## What's on screen

The logic is in **core** (`packages/core/src/live/`), so the desktop app and the phone remote can use the same rules.

- **Finding the place after an edit.** Slides are worked out again on every change, so a slide's number means nothing after one. The app compares the song's slides now with those when the slide was shown: what's unchanged at the start and end keeps its place, and the slide on screen is looked for in what's left. If it was deleted, Next goes to the slide that followed it. If its whole song was removed, Next goes to the song after it.
- **A service slide brought up out of turn** is kept beside the place in the presentation, not instead of it, so Next and Previous know where to go on.
- **Update display** is lit when the slide on screen would look different if shown again.

## Opening full-screen on a chosen screen

- **Chrome and Edge** list the screens through the Window Management API, after asking permission once.
- A browser only lets a page go full-screen in answer to a click or key press, and opening the window may use up that click. So:
  1. **Present** opens the window on the chosen screen;
  2. the operator's **next click or key press**, wherever it is in the app, is passed on to the display ("capability delegation"), which then goes full-screen;
  3. if that fails, **clicking the display window** does it.
- **Other browsers:** the user drags the window to its screen, then presses **Full screen** in the live bar, or clicks the window.
- **Not used:** opening a window already full-screen (we could only find an origin trial, Chrome 119 to 122), and automatic full-screen (needs an administrator's policy on each computer).

**Tested** 2027-01-01 on staging, in Chrome 159 on Windows with a second screen: the window opened on the chosen screen, went full-screen on the operator's next click, and stayed there while the operator kept working. The test page is `/dev/display-test/index.html`. Not tested yet on a Mac with a second screen.

## Still to decide

- Reload safety: installing the website and keeping the app's files offline.
