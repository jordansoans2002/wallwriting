import { describe, expect, it } from 'vitest'
import { moveBox, resizeBox } from '../src'

const box = { x: 0.1, y: 0.1, width: 0.2, height: 0.2 }
const other = { x: 0.6, y: 0.7, width: 0.3, height: 0.1 }
const near = { x: 0.02, y: 0.02 }
const off = { x: 0, y: 0 }
const rounded = (o: object) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number((v as number).toFixed(4))]))

describe('moveBox', () => {
  it('jumps to the middle of the slide, and to another box’s edge', () => {
    const { place, guides } = moveBox(box, 0.29, 0.61, [other], near)
    expect(rounded(place)).toEqual({ ...box, x: 0.4, y: 0.7 })
    expect(guides).toEqual({ x: 0.5, y: 0.7 })
  })
  it('moves freely when far from guides, or when they’re off', () => {
    expect(moveBox(box, 0.05, 0.05, [other], near).guides).toEqual({ x: null, y: null })
    expect(rounded(moveBox(box, 0.29, 0, [other], off).place)).toEqual({ ...box, x: 0.39 })
  })
  it('stays on the slide', () => {
    expect(rounded(moveBox(box, -5, 5, [], near).place)).toEqual({ ...box, x: 0, y: 0.8 })
  })
})

describe('resizeBox', () => {
  it('moves the edges given and keeps the others', () => {
    const wider = resizeBox(box, { x: 'right', y: null }, 0.19, 0.5, [other], near)
    expect(rounded(wider.place)).toEqual({ ...box, width: 0.4 })
    expect(wider.guides).toEqual({ x: 0.5, y: null })
    const corner = resizeBox(box, { x: 'left', y: 'top' }, -0.05, 0.1, [], off).place
    expect(rounded(corner)).toEqual({ x: 0.05, y: 0.2, width: 0.25, height: 0.1 })
  })
  it('never turns inside out or leaves the slide', () => {
    expect(rounded(resizeBox(box, { x: 'left', y: null }, 1, 0, [], near).place)).toMatchObject({
      x: 0.26,
      width: 0.04,
    })
    expect(rounded(resizeBox(box, { x: null, y: 'bottom' }, 0, 3, [], near).place)).toMatchObject({
      y: 0.1,
      height: 0.9,
    })
  })
})
