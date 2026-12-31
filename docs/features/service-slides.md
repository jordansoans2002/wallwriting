# Service slides

**Status: Decided** (2026-12-31)

Slides for the parts of a service that aren't songs, e.g. the scripture reading with the elder's name and the portion. The user designs a slide once, then fills in that Sunday's details in one list, without opening each slide.

## What a slide is

- **Text boxes on a background image, nothing else.** No shapes, logos or other drawing tools; decoration goes in the image, made in another program.
- A text box has a **name** and a **text**.
  - The **name**, e.g. "Reader", is set in Slide settings and never shows on the slide. It labels the box on the slide's card and in warnings. A new box is called "Text 1", "Text 2" and so on until it's renamed.
  - A box can be marked **Changes each week**. Only those boxes are on the slide's card; the others, such as the slide's title, are edited in Slide settings.
  - A box that changes each week can have a **prefix**, e.g. "Read by". It shows inside the field on the card but **can't be edited there**, only in Slide settings. The user types the rest: "Elder Thomas". The slide shows both together, with a space between, or on two lines if the prefix ends with a new line.
- Each slide has a **name**, e.g. "Scripture reading", shown in the lists and the export popup but not on the slide.
- Always **one slide**. A reading shows its **reference** (e.g. "John 3:1-16"), not the verses.

## Designing a slide

- Clicking a slide opens it **in place of the lyrics**, with its **Slide settings** on the right, the way a song opens ([ui.md](../tech/ui.md#service-slides)).
- **Place and size:** drag to move, drag the edges to resize, with guides for centring and lining up boxes. A box must be **selected before it can be dragged**, so it isn't moved by accident.
- **Text:** font, size, colour, bold, italic, line spacing; the same fonts as lyrics, embedded in the PPT.
- **Alignment:** left, centre or right, and top, middle or bottom.
- A text can take **several lines**, e.g. for a notice.
- Text that's too long **wraps at the size set**, and never shrinks by itself. **The box grows to fit it**, away from the side the text is aligned to: down for top, up for bottom, both ways for middle. There's a warning only when the text is taller than the slide. *(Growing added 2026-12-31.)*
  - The box goes back to its own size when the text is short again, so one week's long text doesn't change the design or the preset. It can't be dragged smaller than its text.
  - Other boxes don't move out of the way.

## Filling in the details

- **Each slide's card in the Slides panel has a field for every box that changes each week.** Typing there updates the slide. Each has its name as a small label, with the prefix locked at the front of the field.
- **Enter goes to the next field**, on the next slide too, so a whole service is filled in without the mouse. Shift+Enter starts a new line.
- A box that changes each week and has **no text is hidden**, with its prefix, so "Read by" never shows without a name. The list marks it, and the export popup warns about it (e.g. "Psalm reading: Reader isn't filled in"). Exporting is still allowed.

## A set for each service

- Each **preset holds its own set of slides**: e.g. the evening Hindi service has its own preset and slides (welcome, psalm reading, sermon), and the morning service has another preset with its own slides.
- **Choosing the preset brings its slides** into the presentation and the operator view.
- The preset keeps each slide's **design**: image, text boxes and prefixes. The **presentation** keeps what changes each week: the filled-in **details**, the places among the songs, and which slides are hidden.

## Images

- Images are kept **with the preset**: on the device for *My presets*, online for a church library's presets (Phase 5). Exporting a preset to a file includes its slides and images.
- Large images are **shrunk to screen size** when added.
- The image **fills the slide** at first; edges are cropped when the shape doesn't match. It can be **made smaller**, down to the whole image showing with the background colour around it, or **larger**, up to three times, and is **dragged** to choose where it sits. It's never stretched. No rotation, filters or other image editing. *(Size added 2026-12-31: images are often not the slide's shape.)*
- A slide with **no image** uses the preset's background colour.
- A **saved presentation keeps its own copy** of its slides and images, as it does for songs: later changes to the preset don't reach it, and it opens without internet.
- **Limit: 20 images per church library**, whoever uploads them. Easy to raise later. No limit on the device.
  - Each image is **stored once**, however many slides, duplicates or saved presentations use it.
  - When adding a background, the user can **pick an image already in the library**.
  - At the limit, the app shows the images and which slides use them, so one can be replaced.
  - An image is **deleted once nothing uses it**: no preset and no saved presentation.

## Using a slide more than once

- A slide can be **duplicated in a presentation**, e.g. for a second reading. The copy has the same design, with its own text and position, and is listed as e.g. "Scripture reading 2".
- **Clear songs and details** removes the duplicates. A slide needed twice every week is duplicated in the preset instead: **Update "…"** saves the duplicates too, as ordinary slides.

## Position

*(Settled 2026-12-31, after trying a position dropdown, and one list with everything on it. The line for slides that aren't placed was added 2027-01-01.)*

- **The Songs list shows the slides among the songs, by name only.** Dragging there is the only way to place a slide, with **Move up** and **Move down** in the ⋯ menu for the keyboard. The place is saved with the presentation.
- **A slide has no place until the user gives it one.** The Songs list ends with a line, **Not placed**, with those slides below it. Dragging a slide above the line places it, after the last song too; dragging it back below takes it out of the order. A song can't go below the line.
- **A preset's slides begin below the line**, in the preset's order. So do a new slide and a duplicate.
- Slides that aren't placed are **still part of this service**: they can be shown at any time while presenting, and are exported at the end of the PPT. Only **Next** skips them.
- **Only what's dragged moves.** Any number of slides can sit between two songs, and moving or removing a song leaves the slides where they are.
- **Hiding** a slide leaves it out of this service: it isn't in the Songs list or the PPT. The Slides panel **always shows every slide**, the hidden ones greyed out but still possible to fill in. Shown again, a slide goes back to the place it had, or below the line if it had none or the song it followed is gone.
- **Update "…"** also keeps the order the slides are in, for next time; where the songs were, and what was hidden, isn't kept.
- The **export popup only shows the order**, and which slides are hidden.

## Clearing and switching

- **Clear songs** removes only the songs. The slides stay, with their details. Those placed before the first song keep their place; the others are no longer placed.
- **Clear details**, at the bottom of the Slides panel, empties the text of every box that changes each week. Prefixes and other boxes stay.
- **Clear songs and details**, in the presentation's ⋯ menu, removes the songs, details and duplicates, and leaves no slide placed or hidden, ready for the next service. The preset and its slides stay.
- **Reset to preset**, on a slide, undoes this presentation's changes to its design and prefixes. The details stay.
- All of these have Undo in the notice, as elsewhere.
- **Changing a prefix** or the design applies to this presentation, and stays when details are cleared. **Update "…"** in the preset picker saves it to the preset, as for any setting ([settings.md](settings.md#presets)).
- **Choosing another preset** swaps in its slides; the details filled in for the old ones, and their places, go with them. Undo brings them back.

## Showing them

- Any slide can be brought up at any time while presenting. **Next** then carries on from where the presentation was: it shows what would have come next, and **Previous** goes back to the slide that was on screen. If the slide was next anyway, it's simply its turn. *(Built 2027-01-01.)*
- **Next** follows the order: placed slides are reached in their place. Hidden slides, and slides that aren't placed, are skipped.
- A slide with a box that isn't filled in is **marked in the operator view**, e.g. "Reader isn't filled in". No popup, so nothing interrupts the operator. It can still be shown.
- **In the operator view, all the slides have their own section**, hidden or not, so a slide can be brought up again without finding the song it follows. Placed slides also show in the slide list, **in the row of the song they follow**, with their name and a dashed border; those before the first song are at the start of its row. They have no heading of their own, as each is a single slide. Slides that aren't placed are only in the section. *(2027-01-01)*
- **Fixing a detail while presenting:** the pencil beside the slide's name opens Slide settings, where its text can be changed. If the slide is on screen, the change waits for **Update display**, as with lyrics ([live-display.md](live-display.md#presenting-from-the-editor)).

## Exporting them

- One option for the whole set: **Export slides with PPT**. When it's off, the PPT has only the songs.
- When it's on, placed slides are exported in their place, and the ones that aren't placed **at the end**, in the order they're listed. **Hidden** ones are left out.
- With "blank slide between songs" on, a slide **counts like a song**: it gets a blank before it, and so does the song after it. Two slides in a row have no blank between them.
- Each slide gets its own **PowerPoint section**, named after the slide.
- The preset's footer and section labels don't appear on them.
- **Stage PPT:** the slides look exactly as the audience sees them.

## Changing the aspect ratio

- Text boxes keep their relative places and the image is cropped again. Boxes grow if their text wraps more.

## Later

- **Showing the verses** of a reading, split into slides much like lyrics ([bible.md](bible.md)).
- **Details shared between slides**, e.g. the date, if asked for. Never linked just because names match: "Reader" is often a different person on each slide.

## Dropped

- Requiring a position to be chosen for every slide before exporting or picking one from a dropdown (they begin without a place, and are dragged).
- Starting every slide after the last song (Next went through slides nobody had placed).
- A heading for each service slide in the operator view's slide list (there may be many, each with a single slide).
- One panel for songs and slides, with the details on cards between the songs (the details are easier to fill in on their own).
- Choosing for each slide whether it's exported (one option for the whole set instead).
- Places among the songs saved in the preset (they change with the number of songs).
- Outlines, shadows and backgrounds on text boxes (the image can have a darker area behind the text).
- An option to show a prefix on its own (text that should always show goes in a box that doesn't change each week).
- Changing the order in the export popup (it only shows it).
- Thumbnails on the slides' cards (the slide opens large beside it).
