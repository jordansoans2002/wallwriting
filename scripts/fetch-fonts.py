#!/usr/bin/env python3
"""Fetch the slide fonts into apps/web/public/fonts (docs/tech/fonts.md).

    python3 -m venv /tmp/fonts-venv && /tmp/fonts-venv/bin/pip install fonttools==4.60.2
    /tmp/fonts-venv/bin/python scripts/fetch-fonts.py

Only needed to add or update fonts: the font files are committed. The families
must match packages/core/src/fonts/catalogue.ts.

- Noto: the "full" builds, which include English letters, digits and punctuation
  as well as the script's own letters ("hinted" builds leave out the letters).
  Plain Noto Sans and Noto Serif are the English fonts, so "hinted" is enough.
  Noto Sans Kannada uses the "googlefonts" build: in "full", the English letters
  of the bold file are regular weight.
- Anek: published as variable fonts only. PowerPoint needs one file per style, so
  regular and bold are cut from them here.
"""
from __future__ import annotations

import io
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fontTools.pens.areaPen import AreaPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

OUT = Path(__file__).resolve().parent.parent / "apps/web/public/fonts"

NOTO = "https://cdn.jsdelivr.net/gh/notofonts/notofonts.github.io@927c66893c0e66891357875a401c6191729a8883/fonts"
ANEK = "https://raw.githubusercontent.com/googlefonts/Anek/34074c6b406f4112e20c7ad10254a6e954d0324b"
NOTO_LICENCE = "https://raw.githubusercontent.com/notofonts/notofonts.github.io/927c66893c0e66891357875a401c6191729a8883/fonts/LICENSE"

# Noto's name for the script, Anek's name, and a letter range the font must cover.
SCRIPTS = [
    ("", "Latin", "AZ"),
    ("Kannada", "Kannada", "ಕಹ"),
    ("Devanagari", "Devanagari", "कह"),
    ("Tamil", "Tamil", "கஹ"),
    ("Telugu", "Telugu", "కహ"),
    ("Malayalam", "Malayalam", "കഹ"),
    ("Bengali", "Bangla", "কহ"),
    ("Gujarati", "Gujarati", "કહ"),
    ("Gurmukhi", "Gurmukhi", "ਕਹ"),
    ("Oriya", "Odia", "କହ"),
]
# Noto builds other than "full" (see above).
BUILDS = {"Noto Sans": "hinted", "Noto Serif": "hinted", "Noto Sans Kannada": "googlefonts"}
# In every font, so a line like "ಯೇಸು, (x2)!" needs no second font.
COMMON = "AZaz0123456789 ,.!?()'\"-:;‘’“”–—"


def get(url: str) -> bytes:
    with urllib.request.urlopen(url) as response:
        return response.read()


def weight_of(data: bytes, letters: str) -> list[float]:
    """How much ink each letter has, for its size."""
    font = TTFont(io.BytesIO(data))
    glyphs, cmap, em = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm
    areas = []
    for letter in letters:
        pen = AreaPen(glyphs)
        glyphs[cmap[ord(letter)]].draw(pen)
        areas.append(abs(pen.value) / em**2)
    return areas


def check_bold(family: str, regular: bytes, bold: bytes, letters: str) -> None:
    letters = "AZaz09" + letters
    pairs = zip(letters, weight_of(regular, letters), weight_of(bold, letters))
    light = [letter for letter, r, b in pairs if b < r * 1.04]
    if light:
        raise SystemExit(f"{family}: no heavier in bold: {light}")


def check(data: bytes, family: str, style: str, letters: str) -> None:
    font = TTFont(io.BytesIO(data))
    names, os2 = font["name"], font["OS/2"]
    found = (names.getDebugName(1), names.getDebugName(2))
    if found != (family, style):
        raise SystemExit(f"{family} {style}: the file calls itself {found}")
    if os2.fsType != 0:
        raise SystemExit(f"{family} {style}: embedding is limited (fsType {os2.fsType})")
    if "fvar" in font:
        raise SystemExit(f"{family} {style}: still a variable font")
    if bool(os2.fsSelection & 0x20) != style.startswith("Bold"):
        raise SystemExit(f"{family} {style}: wrong bold flag")
    missing = [c for c in COMMON + letters if ord(c) not in font.getBestCmap()]
    if missing:
        raise SystemExit(f"{family} {style}: missing {missing}")


def save(family: str, style: str, data: bytes, letters: str) -> None:
    check(data, family, style, letters)
    folder = OUT / family.lower().replace(" ", "-")
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{family.replace(' ', '')}-{style.replace(' ', '')}.ttf"
    path.write_bytes(data)
    print(f"{path.relative_to(OUT)}  {len(data) // 1024} KB")


def static(variable: bytes, weight: int) -> bytes:
    font = TTFont(io.BytesIO(variable), recalcTimestamp=False)
    font = instancer.instantiateVariableFont(
        font, {"wght": weight, "wdth": 100}, updateFontNames=True
    )
    out = io.BytesIO()
    font.save(out)
    return out.getvalue()


def noto_job(family: str, build: str, styles: list[str], letters: str) -> None:
    file = family.replace(" ", "")
    data = {
        style: get(f"{NOTO}/{file}/{build}/ttf/{file}-{style.replace(' ', '')}.ttf")
        for style in styles
    }
    check_bold(family, data["Regular"], data["Bold"], letters)
    for style in styles:
        save(family, style, data[style], letters)


def anek_job(script: str, letters: str) -> None:
    path = f"fonts/Anek{script}/variable/Anek{script}[wdth,wght].ttf"
    variable = get(f"{ANEK}/{urllib.parse.quote(path)}")
    data = {"Regular": static(variable, 400), "Bold": static(variable, 700)}
    check_bold(f"Anek {script}", data["Regular"], data["Bold"], letters)
    for style in data:
        save(f"Anek {script}", style, data[style], letters)


def main() -> None:
    licences = {"Noto": get(NOTO_LICENCE), "Anek": get(f"{ANEK}/OFL.txt")}
    with ThreadPoolExecutor(max_workers=6) as pool:
        jobs = []
        for noto, anek, letters in SCRIPTS:
            # Indian scripts have no italics; browsers and PowerPoint slant them.
            styles = ["Regular", "Bold"] + ([] if noto else ["Italic", "Bold Italic"])
            for kind in ("Sans", "Serif"):
                family = f"Noto {kind} {noto}".strip()
                build = BUILDS.get(family, "full")
                jobs.append(pool.submit(noto_job, family, build, styles, letters))
            jobs.append(pool.submit(anek_job, anek, letters))
        for job in jobs:
            job.result()
    for folder in OUT.iterdir():
        if folder.is_dir():
            (folder / "OFL.txt").write_bytes(licences[folder.name.split("-")[0].title()])


if __name__ == "__main__":
    main()
