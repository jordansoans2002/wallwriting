# Live display

**Status: Decided**

Presenting slides from the app itself. Controlling PowerPoint is a desktop-app feature ([desktop-and-phone.md](desktop-and-phone.md)).

## Starting a presentation

- The user chooses what to present:
  - **audience only**;
  - **audience + stage**;
  - **stage only**.
- For each, the user **chooses a screen**:
  - in **Chrome and Edge**, the app lists the connected screens and opens each window full-screen on the chosen one (the browser asks permission once);
  - in other browsers, the user drags each window to its screen.
- **One screen only:** slides go full-screen on the laptop, with keyboard control.
- The **stage window** uses the stage preset ([settings.md](settings.md#stage-presets)) and always shows the same slide as the audience window.
- Slides look exactly as in the preview: title slides, blank slides between songs, and so on.

## Operator view

- **Presenting always starts here** *(decided 2027-01-01)*. Switching to the editor lasts until the presentation is stopped.
- The **current** slide, large, between the **previous** and **next** ones, plus all slides of the presentation. Small screens leave out the previous slide. *(Previous added 2027-01-01.)*
- **Song list on the left**, the same Songs panel as in the editor *(changed 2026-12-12: was on the right)*:
  - **click** a song to scroll to its slides;
  - no adding songs here: a new song needs its lyrics, so it's added in the editor *(changed 2027-01-01; was a search box under the list. To look at again in Phase 3, when library songs come with their lyrics)*.
- **One click shows a slide** *(changed 2027-01-01; was double-click)*, the previous and next slides at the top included.
- The **Presentations** panel is there too: opening another presentation while presenting asks first. The display keeps the current slide until a slide from the new presentation is shown.
- Song title, section label and slide number ("3 / 8") for orientation.

## Presenting from the editor

- **Always on**, with no setting for it *(decided 2027-01-01)*: double-click and the slide keys only do something while a display is open, and never while typing.
- While presenting, the operator can **switch from the operator view to the editor**, change songs and settings, and the display follows. Changes reach the display when the operator presses **Update display** (or moves to another slide), so half-typed edits never show.
- The user can present **directly from the editor**, without switching to the operator view:
  - **double-click** a slide in the preview to show it;
  - **double-click** a song in the song list to present it;
  - the keyboard controls below work there too.
- The slide currently on screen is clearly marked (e.g. a red border) in the preview and song list.

## Controls

| Action | How |
|---|---|
| Next / previous slide | Arrow keys, and **Page Up / Page Down** (which presentation clickers send) |
| Next / previous song | **Ctrl + ↑ / ↓** (**Cmd** on a Mac, which keeps Ctrl + ↑ / ↓ for itself) |
| **Black screen** | **B**: the screen goes black; press again to return. It **stays black** when moving to another slide, so the next song can be lined up behind it *(2027-01-01)* |
| **Clear text** | Hides the lyrics, keeps the background. Lasts for the **current slide only**: the next slide shows its text *(2027-01-01)* |
| **Jump to a section** | Type its label: **1**, **2**… for stanzas, **C** for chorus, when labels exist. Goes to the **next** one in the song, or back to the nearest if there's none ahead. Within that section already, goes to its first slide |

## Not depending on the internet

- Once a presentation is open, presenting **never needs the internet**: slides, fonts and backgrounds are all on the device.
- **Reload safety:** the website can be installed, and then reopens **without internet** after a reload or crash, restoring the current presentation from the recovery copy ([presentations.md](presentations.md#kept-on-this-device)); after a closed tab, the **Continue** link brings it back. No songs or libraries are kept offline on the website; that's what the apps are for ([libraries.md](libraries.md#offline-use)).
  - Works after **one visit with internet**, installed or not. An **Install** button by the version number (Chrome and Edge) adds the app's own icon and window, if the user wants them. A font never used on the device still needs the internet the first time. *(2027-01-02)*
- **The app never changes version during a service:** a new version takes over once all its tabs and windows are closed, or with an **Update** button by the version number, hidden while presenting. *(2027-01-02)*

## Avoiding accidental changes on screen

- **In the editor, single click selects or scrolls; double-click presents.** In the operator view, which is only for presenting, **one click on a slide shows it** *(changed 2027-01-01)*.
- **Slide controls only work when the cursor isn't in a text box**, e.g. after pressing **Esc** or clicking the preview. In the lyrics box, arrow keys move the cursor as usual.
- **Editing a song that's on screen:** edits appear the **next time a slide is shown**. The slide on screen doesn't change while someone types.

## Other

- **Add a song while presenting:** switch to the editor and add it there; the display carries on. The audience sees nothing until the operator moves to it.
- **Fade between slides:** an option in **Presentation settings** (saved in the preset). The same option adds fades to exported PPTs, with the same fixed short duration ([export.md](export.md)).

## Remote control from a phone

**Status: Decided** (built after saved presentations; see the roadmap)

- The operator starts a **live session** from the display. A phone joins by scanning a **QR code**, which **opens the phone app if it's installed** and the browser otherwise. The phone can:
  - see the song list and slides;
  - go to the next or previous slide;
  - jump to a song or section;
  - use black screen and clear text.
- In the desktop apps, the remote also works **over the local Wi-Fi with no internet** ([desktop-and-phone.md](desktop-and-phone.md#connection)).
- On the website, works **through the internet** (via the app's server). Browsers can't talk directly to devices on the local Wi-Fi. Churches without internet can use a desktop app.
- Doesn't need the presentation to be saved: the live session shares it while presenting.
- **Safety:**
  - the QR code is shown **only on the operator's screen**, never on the audience or stage display, so people in the room can't scan it;
  - sessions end when the presentation is closed.
- The same live-session mechanism can later power **live follow-along** on congregation phones.

## Later

- **Livestream output** (lyrics on a transparent or green background).
- **Live follow-along** on congregation phones.
- **Showing slides from the phone** ([desktop-and-phone.md](desktop-and-phone.md)), mostly to a wireless display. Discussed 2027-01-01 and kept for later. A first step could be **This screen only** on a phone that's mirrored to the TV, moving on with taps and swipes; seeing the controls on the phone while the TV shows the slide needs the Android app.
