# PPT generation

**Status: Decided** (2026-12-11)

## Decision

- **Our own small PPTX writer**, in core, instead of pptxgenjs.
  - pptxgenjs lacks the two features we need (embedded fonts and fades), hides some settings needed to match the preview, and sets only the Latin font slot.
  - Our slides are simple (text boxes on a coloured background), so the writer's scope is small and fixed.
- Zipping with **fflate**.
- Runs in core with no browser code: it returns the file's bytes, and a platform service saves or downloads them.

## Mapping from the slide layout

- Each slide in the layout ([slide-rendering.md](slide-rendering.md)) becomes one PPT slide, with text boxes at the same positions in points.
- Text boxes: no inner padding (margins come from the layout), wrapping on, PowerPoint's automatic shrinking off, line spacing fixed in points.
- **Fonts set in every slot**, including the complex-script slot PowerPoint uses for Kannada and Devanagari, plus the text's language (e.g. `kn-IN`, `hi-IN`). Otherwise PowerPoint ignores the chosen font for those scripts.
- Fonts embedded ([fonts.md](fonts.md)).
- **Kept simple for editing in PowerPoint:** no templates or placeholders. The background is set on the slide master; each version on each slide is a plain text box. Bulk changes use PowerPoint's own tools (Format Background, then Apply to All; Replace Fonts).
  - Fonts are set directly on the text (needed for Indian scripts), so **changing the font in the slide master doesn't change the lyrics**. Expected, not a bug.
  - Changes made in PowerPoint don't come back into the app.
- **Background images** (service slides) are a locked picture behind the text, cropped at the slide's edges, or smaller than the slide. Not a background fill: the crop was ignored there when a sample was opened, squashing the image. Each image file is stored once, however many slides use it. JPEG and PNG only. *(Added 2026-12-31.)*
- Sections: one per song or service slide ([export.md](../features/export.md)).
- Speaker notes: song title and section label ([export.md](../features/export.md)).
- Fades between slides, as an option: a fade transition on every slide (supported since PowerPoint 2007), 0.4 s long. PowerPoint 2007 ignores the length and uses its own.
- The stage PPT (Phase 4) uses the same writer with the stage layout, so the slide count matches by construction.

## Managing the risk

- **First milestone:** a one-slide PPT with Kannada text and an embedded font opens cleanly (no "needs repair") in PowerPoint on Windows.
- Sample exports (`make test-ppts`) are checked with Microsoft's file-format validator (`tools/pptx-validate`) on every pull request. It needs .NET, or Docker: `docker run --rm -v "$PWD":/w -w /w mcr.microsoft.com/dotnet/sdk:8.0 dotnet run --project tools/pptx-validate -- test-output/ppt`.
- Test files are opened in PowerPoint on Windows whenever the writer changes in a way the validator can't judge (appearance, fonts).
