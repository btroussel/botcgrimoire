import { describe, expect, it } from 'vitest'

import { arrangeTour, boardTour, drawerTour, hintsOff, isNewTo, markSeen, replayBoardTour, stepsToShow, townTour } from './tour'

const everywhere = () => true

describe('the tour', () => {
  it('walks the whole board once, then never again', () => {
    expect(stepsToShow(boardTour, undefined, everywhere)).toEqual(boardTour)
    const seen = markSeen(undefined, boardTour)
    expect(stepsToShow(boardTour, seen, everywhere)).toEqual([])
  })

  it('keeps a step whose control is missing for a board that has it', () => {
    const noReminder = (target: string) => target !== 'chip'
    const first = stepsToShow(boardTour, undefined, noReminder)
    expect(first).not.toContain('dragReminder')
    expect(stepsToShow(boardTour, markSeen(undefined, first), everywhere)).toEqual(['dragReminder'])
  })

  it('shows the arrangement its own step, apart from the board\'s', () => {
    expect(stepsToShow(arrangeTour, markSeen(undefined, boardTour), everywhere)).toEqual(['arrangeTap'])
  })

  it('shows nothing once hints are off, until the tour is asked for again', () => {
    const off = hintsOff(markSeen(undefined, ['holdToken']))
    expect(stepsToShow(boardTour, off, everywhere)).toEqual([])
    expect(stepsToShow(arrangeTour, off, everywhere)).toEqual([])
    const again = replayBoardTour(markSeen(off, ['arrangeTap']))
    expect(stepsToShow(boardTour, again, everywhere)).toEqual(boardTour)
    expect(stepsToShow(arrangeTour, again, everywhere)).toEqual([])
  })

  it('calls a step new only to someone who played before it went live', () => {
    expect(isNewTo('arrangeTap', undefined)).toBe(false)
    expect(isNewTo('arrangeTap', Date.parse('2026-11-30T20:00:00Z'))).toBe(true)
    expect(isNewTo('arrangeTap', Date.parse('2026-12-09T20:00:00Z'))).toBe(false)
  })

  it('shows a player only the steps of their grimoire the board did not already show', () => {
    const afterBoard = markSeen(undefined, boardTour)
    expect(stepsToShow(townTour, afterBoard, everywhere)).toEqual(['townGuess', 'townShow'])
    expect(stepsToShow(townTour, undefined, everywhere)).not.toContain('plaque')
  })

  it('gives the reference its own step, once', () => {
    expect(stepsToShow(drawerTour, undefined, everywhere)).toEqual(['drawerWider'])
    expect(stepsToShow(drawerTour, markSeen(undefined, drawerTour), everywhere)).toEqual([])
  })
})
