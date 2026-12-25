import { describe, expect, it } from 'vitest'
import { STACK, layPoster, modeOf, onPage, patch } from '../layout'

const SIZES: Array<[string, number, number]> = [
  ['a desk', 1440, 900],
  ['a big screen', 1920, 1080],
  ['a small laptop', 1280, 720],
  ['a tablet on its side', 1024, 768],
  ['half a desk', 960, 1000],
  ['a small window', 640, 560],
  ['a tablet held up', 820, 1180],
  ['a phone', 390, 844],
  ['the smallest phone', 320, 568],
  ['a phone on its side', 844, 390],
  ['the smallest phone on its side', 568, 320],
]

describe('the poster', () => {
  it.each(SIZES)('shows the whole field, in-goals and all, on %s', (_, w, h) => {
    const l = layPoster(w, h, 21)
    expect(l.fx).toBeGreaterThanOrEqual(0)
    expect(l.fy).toBeGreaterThanOrEqual(0)
    expect(l.fx + l.fw).toBeLessThanOrEqual(w)
    expect(l.fy + l.fh).toBeLessThanOrEqual(h)
  })

  it.each(SIZES)('keeps the words off the grass on %s', (_, w, h) => {
    const l = layPoster(w, h, 21)
    const { band } = l
    const apart = band.x >= l.fx + l.fw || band.y >= l.fy + l.fh
    expect(apart).toBe(true)
  })

  it('leaves a second row for the buttons once the words and buttons stop fitting on one', () => {
    expect(layPoster(STACK - 1, 700, 21).band.h).toBeGreaterThanOrEqual(142)
    expect(layPoster(STACK, 700, 21).band.h).toBeLessThan(142)
  })

  it('stands the field up on a phone, so Queensland run up the screen', () => {
    expect(modeOf(390, 844).mode).toBe('tall')
    const l = layPoster(390, 844, 21)
    expect(onPage(l, 50, 0)[1]).toBeLessThan(onPage(l, -50, 0)[1])
  })

  it('has Queensland run left to right everywhere else', () => {
    const l = layPoster(1440, 900, 21)
    expect(onPage(l, 50, 0)[0]).toBeGreaterThan(onPage(l, -50, 0)[0])
  })

  it.each(SIZES)('measures a patch of grass the right way round on %s', (_, w, h) => {
    const [, , pw, ph] = patch(layPoster(w, h, 21), 10, 5, -10, -5)
    expect(pw).toBeGreaterThan(0)
    expect(ph).toBeGreaterThan(0)
  })
})
