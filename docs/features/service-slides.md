# Service slides

**Status: Decided** (2026-12-31)

Slides for the parts of a service that aren't songs, e.g. the scripture reading with the elder's name and the portion. The user designs a slide once, then fills in that Sunday's details in one list, without opening each slide.

## What a slide is

- **Text boxes on a background image, nothing else.** No shapes, logos or other drawing tools; decoration goes in the image, made in another program.
- A text box has a **name** and a **text**.
  - The **name**, e.g. "Reader", is set in Slide settings and never shows on the slide. It labels the box in the Slides panel and in warnings. A new box is called "Text 1", "Text 2" and so on until it's renamed.
  - A box can be marked **Changes each week**. Only those boxes are listed in the Slides panel; the others, such as the slide's title, are edited in Slide settings.
  - A box that changes each week can have a **prefix**, e.g. "Read by". It shows inside the field in the Slides panel but **can't be edited there**, only in Slide settings. The user types the rest: "Elder Thomas". The slide shows both together, with a space between, or on two lines if the prefix ends with a new line.
- Each slide has a **name**, e.g. "Scripture reading", shown in the lists and the export popup but not on the slide.
- Always **one slide**. A reading shows its **reference** (e.g. "John 3:1-16"), not the verses.

## Designing a slide

- Clicking a slide opens it **in place of the lyrics**, with its **Slide settings** on the right, the way a song opens ([ui.md](../tech/ui.md#service-slides)).
- **Place and size:** drag to move, drag the edges to resize, with guides for centring and lining up boxes. A box must be **selected before it can be dragged**, so it isn't moved by accident.
- **Text:** font, size, colour, bold, italic, line spacing; the same fonts as lyrics, embedded in the PPT.
- **Alignment:** left, centre or right, and top, middle or bottom.
- A text can take **several lines**, e.g. for a notice.
- Text that's too long **wraps at the size set**, with a warning when it no longer fits, as with lyrics. It never shrinks by itself.

## Filling in the details

- **One list shows every box that changes each week**, for all the slides in the set. Typing there updates the slides. Each has its name as a small label, with the prefix locked at the front of the field.
- A box that changes each week and has **no text is hidden**, with its prefix, so "Read by" never shows without a name. The list marks it, and the export popup warns about it (e.g. "Psalm reading: Reader isn't filled in"). Exporting is still allowed.

## A set for each service

- Each **preset holds its own set of slides**: e.g. the evening Hindi service has its own preset and slides (welcome, psalm reading, sermon), and the morning service has another preset with its own slides.
- **Choosing the preset brings its slides** into the presentation and the operator view.
- The preset keeps each slide's **design**: image, text boxes and prefixes. The **presentation** keeps what changes each week: the filled-in **details** and the export **positions**.

## Images

- Images are kept **with the preset**: on the device for *My presets*, online for a church library's presets (Phase 5). Exporting a preset to a file includes its slides and images.
- Large images are **shrunk to screen size** when added.
- The image **fills the slide**; edges are cropped when the shape doesn't match, and the user **drags it to choose which part shows**. No zoom, rotation, filters or other image editing.
- A slide with **no image** uses the preset's background colour.
- A **saved presentation keeps its own copy** of its slides and images, as it does for songs: later changes to the preset don't reach it, and it opens without internet.
- **Limit: 20 images per church library**, whoever uploads them. Easy to raise later. No limit on the device.
  - Each image is **stored once**, however many slides, duplicates or saved presentations use it.
  - When adding a background, the user can **pick an image already in the library**.
  - At the limit, the app shows the images and which slides use them, so one can be replaced.
  - An image is **deleted once nothing uses it**: no preset and no saved presentation.

## Using a slide more than once

- A slide can be **duplicated in a presentation**, e.g. for a second reading. The copy has the same design, with its own text and position, and is listed as e.g. "Scripture reading 2".
- **Clear songs and details** removes the duplicates. A slide needed twice every week is duplicated in the preset instead.

## Position

- Each slide can have a **position** among the songs, e.g. "after song 2". It's **optional**, and belongs to the presentation.
- It's set **in the editor's panels**: the Slides panel, Slide settings, or by dragging the slide in the Songs list. The **export popup only shows the resulting order**, and which slides are left out.
- When songs are reordered, a slide stays after the song it was placed behind.
- When that song is **removed**, the slide moves up to follow the song before it, or to the start if there isn't one.

## Clearing and switching

- **Clear songs** removes only the songs. The details stay. Positions after a song are cleared, since there's no song left to follow; "at the start" stays.
- **Clear details**, at the bottom of the Slides panel, empties the text of every box that changes each week. Prefixes and other boxes stay.
- **Clear songs and details**, in the presentation's ⋯ menu, removes the songs, details, positions and duplicates, ready for the next service. The preset and its slides stay.
- **Reset to preset**, on a slide, undoes this presentation's changes to its design and prefixes. The details stay.
- All of these have Undo in the notice, as elsewhere.
- **Changing a prefix** or the design applies to this presentation, and stays when details are cleared. **Update "…"** in the preset picker saves it to the preset, as for any setting ([settings.md](settings.md#presets)).
- **Choosing another preset** swaps in its slides; the details and positions filled in for the old ones go with them. Undo brings them back.

## Showing them

- Slides are listed **separately from the songs**, and any of them can be brought up at any time while presenting. **Next** then carries on from where the presentation was.
- **Next** follows the order: slides with a position are reached in their place, and slides without one are skipped.
- A slide with a box that isn't filled in is **marked in the operator view**, e.g. "Reader isn't filled in". No popup, so nothing interrupts the operator. It can still be shown.
- **In the operator view, all the slides have their own section**, whether or not they have a position, so a slide can be brought up again without finding the song it follows. Slides with a position also show in the slide list, after their song's last slide.
- **Fixing a detail while presenting:** a single click selects the slide, and its text can be changed in Slide settings. If the slide is on screen, the change waits for **Update display**, as with lyrics ([live-display.md](live-display.md#presenting-from-the-editor)).

## Exporting them

- One option for the whole set: **Export slides with PPT**. When it's off, the PPT has only the songs.
- When it's on, slides with a position are exported in their place, and **slides without one are left out**.
- With "blank slide between songs" on, a slide **counts like a song**: it gets a blank before it, and so does the song after it. Two slides in a row have no blank between them.
- Each slide gets its own **PowerPoint section**, named after the slide.
- The preset's footer and section labels don't appear on them.
- **Stage PPT:** the slides look exactly as the audience sees them.

## Changing the aspect ratio

- Text boxes keep their relative places and the image is cropped again. Text that no longer fits gets the usual warning.

## Later

- **Showing the verses** of a reading, split into slides much like lyrics ([bible.md](bible.md)).
- **Details shared between slides**, e.g. the date, if asked for. Never linked just because names match: "Reader" is often a different person on each slide.

## Dropped

- Requiring a position for every slide before exporting, and a separate "Leave out" choice (no position means left out).
- Choosing for each slide whether it's exported (one option for the whole set instead).
- Usual positions saved in the preset (they change with the number of songs).
- Outlines, shadows and backgrounds on text boxes (the image can have a darker area behind the text).
- An option to show a prefix on its own (text that should always show goes in a box that doesn't change each week).
- Setting positions in the export popup (it only shows the order).
- Thumbnails in the Slides panel (the slide opens large beside it).
