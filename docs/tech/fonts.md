# Fonts

**Status: Decided** (2026-12-11)

The preview matches the PPT only if the browser and PowerPoint use the same font ([slide-rendering.md](slide-rendering.md)).

## Decisions

1. **A small, chosen set of open-licence fonts is bundled** with the app, served from the app itself (never from Google Fonts or other outside services) and loaded only when a slide uses them. The list is [below](#bundled-fonts-2026-12-27).
   - **The app defaults use bundled fonts**, so the preview is exact on every device.
2. **Fonts are embedded in the exported PPT**, so it looks right on any church PC without installing anything. Most PPT libraries can't do this, so it needs a **prototype**, tested on PowerPoint for Windows with Kannada and Devanagari fonts.
3. **Fallbacks** if embedding isn't reliable:
   - the export summary lists the fonts the PPT needs, with a download link to install them once;
   - **Nirmala UI** offered as a font choice, which every Windows 10 and 11 PC has. It's also what PowerPoint on Windows falls back to for Kannada and Devanagari today, so it's the look churches already know. Exact preview on Windows, close elsewhere.
4. **Custom fonts** (installed by the user): allowed, with a warning. Chrome and Edge can list installed fonts with the user's permission. If the device showing the preview doesn't have the font, measuring isn't reliable and the warning says so.
5. **The same bundled fonts are used for the PDF download**.

## Bundled fonts (2026-12-27)

Three fonts for each script: **Noto Sans** (the default), **Noto Serif**, and **Anek** as the display-style font.

- **Scripts:** English, Kannada, Devanagari (Hindi, Marathi, Nepali, Konkani, Sanskrit), Tamil, Telugu, Malayalam, Bengali (and Assamese), Gujarati, Gurmukhi (Punjabi), Odia. Kannada and Hindi are the priority; the others were simple to add at the same time.
- **Regular and bold** for all. **Italic** only for Noto Sans and Noto Serif in English: Indian scripts have no italic files, so browsers and PowerPoint slant the upright letters.
- **Every font includes English letters, digits and punctuation**, so a line like "ಯೇಸು, (x2)!" needs no second font.
- The font picker offers **the fonts for the version's script**.
- Listed in `packages/core/src/fonts/catalogue.ts`; the files are in `apps/web/public/fonts`, fetched and checked by `scripts/fetch-fonts.py`. About 17 MB in all, but a browser downloads only the ones on the slides.
- **Slides use their own CSS names** ("Slide Noto Sans"), so they are drawn and measured with the files the PPT embeds, not with the screen's copy of Noto Sans or one installed on the computer.
- **For live display (Phase 2):** fonts load when first drawn, so all of a presentation's fonts must be loaded before presenting, to work without internet.
- **Later:** Urdu, which is written right to left and needs changes to the editor and slide layout too; Santali and Manipuri scripts.

## Embedding prototype result (2026-12-12)

Tested in PowerPoint on Windows (Microsoft 365) with Noto Sans Kannada over three rounds, using the test files from `make test-ppts` / `/dev/ppt-test`.

**Fonts are embedded as EOT** (Embedded OpenType, uncompressed). It's the only way that worked.

| Embedded as | Protected View | After Enable Editing | Slide show | Unblocked file |
|---|---|---|---|---|
| **EOT** | Embedded font | Embedded font | Embedded font | Embedded font |
| Plain font file | Fallback (Nirmala UI) | Fallback; "installing embedded fonts" box | Fallback | Error: "embedded fonts cannot be installed … General failure" |
| Nothing (control) | Fallback | Fallback | Fallback | Fallback |

- **Round 2 renamed the font** to "RnS Test Kannada" (now "WW Test Kannada" in the code), a name no PC or Office font service has, so a right result could only come from the embedded copy. PowerPoint listed the font by that name.
- **Round 1 used the real name**, "Noto Sans Kannada". There the EOT file at first showed marks out of place and only looked right after reopening, and one file showed a "downloading fonts" box: Microsoft 365 can download some fonts from its servers. The cause isn't known; it didn't happen again in round 3.
- **Round 3 compared EOT under the real name with EOT renamed:** both showed the font, with no boxes or errors, and the round 1 trouble didn't come back. But the control (no font embedded) also showed Noto Sans Kannada, though it isn't in the PC's font list: Office downloaded it as a cloud font in round 1 and keeps it in its own cache. So on that PC the real-name file doesn't prove the embedded copy was used.
- **Decision: exported fonts keep their real names**, so people editing the PPT see the familiar name. Renaming (the test files' `renameFont`) stays available if churches report trouble.
- Nirmala UI looks close to Noto Sans Kannada, so a fallback is easy to mistake for success. Only a font name that exists nowhere else gives a clear answer.

Still to test: Devanagari, a slide with two embedded fonts, and PowerPoint on Mac. Tested with the real writer, not more prototypes; a failure goes back for discussion.

## Which fonts are embedded (2026-12-12)

- **Only the bundled fonts used** in the presentation, and only the styles used (regular, bold, italic, bold italic are separate files).
- **Whole fonts, no subsetting**, so a letter typed later in PowerPoint still uses the embedded font instead of quietly falling back to Nirmala UI.
- **Always on**, no setting.
- **Not embedded:**
  - fonts that come with Windows (Nirmala UI, Arial, Calibri…). The export summary only notes that Nirmala UI may look different on a Mac;
  - **custom fonts** installed by the user. The export summary warns that the font must be installed on the computer showing the presentation. *Later:* embedding them where the font's licence flags allow it.

## Notes

- The user's church currently uses PowerPoint's defaults, so for Kannada and Devanagari it sees Nirmala UI.
