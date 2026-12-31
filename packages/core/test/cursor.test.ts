import { describe, expect, it } from 'vitest'
import { DEFAULT_BREAK_RULES, slidesAtLine, songSlides, type SongSlidesInput } from '../src'

//             1    2    3   4          5    6   7    8    9      10   11  12   13
const first = '[1]\na1\n\n[Chorus]\nc1\n\n[2]\nb1\n---\nb2\n\n[3]\nd1\n'
//              1    2         3   4    5   6      7   8    9
const second = '[1]\nA1\n[Chorus]\nC1\n[2]\nB1\n---\nB2\n[3]\nD1\n'

/** The slides at a line, with a title slide in front as in the preview. */
function at(line: number, position: 0 | 1 = 0, input: Partial<SongSlidesInput> = {}) {
  const lyrics: SongSlidesInput['lyrics'] = input.lyrics ?? [first, second]
  const { slides } = songSlides({
    rules: DEFAULT_BREAK_RULES,
    repeatChorus: false,
    stanzas: '',
    ...input,
    lyrics,
  })
  return slidesAtLine(
    [undefined, ...slides],
    position,
    lyrics[position]!,
    DEFAULT_BREAK_RULES,
    line,
  )
}

describe('slidesAtLine', () => {
  it('finds the slide in either version', () => {
    expect(at(2).slides).toEqual([1])
    expect(at(10).slides).toEqual([4])
    expect(at(8, 1).slides).toEqual([4])
    expect(at(10, 1).slides).toEqual([5])
  })

  it('takes a label as the first slide of its section, other lines as the slide before', () => {
    expect(at(7).slides).toEqual([3])
    expect(at(9).slides).toEqual([3])
    expect(at(11).slides).toEqual([4])
    expect(at(14).slides).toEqual([5])
  })

  it('finds every slide of a repeated chorus', () => {
    expect(at(5, 0, { repeatChorus: true }).slides).toEqual([2, 5, 7])
  })

  it('finds nothing for an unselected stanza, and says so', () => {
    expect(at(8, 0, { stanzas: '1, 3' })).toEqual({ slides: [], notShown: true })
    expect(at(13, 0, { stanzas: '3, 1' }).slides).toEqual([1])
  })

  it('does not call a section without lyrics yet unselected', () => {
    expect(at(3, 0, { lyrics: ['[1]\na\n[2]\n', null] })).toEqual({ slides: [], notShown: false })
    expect(at(1, 0, { lyrics: ['', null] })).toEqual({ slides: [], notShown: false })
  })

  it('follows slides cut by lines per slide', () => {
    const lyrics: SongSlidesInput['lyrics'] = ['\n[1]\na\nb\nc\nd\n', null]
    expect(at(1, 0, { lyrics, linesPerSlide: 2 }).slides).toEqual([1])
    expect(at(4, 0, { lyrics, linesPerSlide: 2 }).slides).toEqual([1])
    expect(at(5, 0, { lyrics, linesPerSlide: 2 }).slides).toEqual([2])
  })

  it('finds slides when only one version has labels', () => {
    const lyrics: SongSlidesInput['lyrics'] = ['[1]\na\n[2]\nb', 'A\n\nB']
    expect(at(3, 1, { lyrics }).slides.length).toBe(1)
  })
})
