import { describe, expect, it } from 'vitest'
import type { MovieSummary } from './api'
import { blendMovieNightResults } from './movieNight'

const movie = (title: string): MovieSummary => ({ title })

describe('blendMovieNightResults', () => {
  it('puts a strong shared match ahead of a one-person favorite', () => {
    const participants = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ]

    const matches = blendMovieNightResults(participants, [
      [movie('Shared pick'), movie('Solo favorite')],
      [movie('Shared pick'), movie('Other pick')],
    ])

    expect(matches[0].movie.title).toBe('Shared pick')
    expect(matches[0].consensusCount).toBe(2)
    expect(matches[0].groupFit).toBe(1)
  })

  it('penalizes candidates that fit only one person and normalizes title duplicates', () => {
    const participants = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ]

    const matches = blendMovieNightResults(participants, [
      [movie('Arrival'), movie('Dune')],
      [movie('arrival'), movie('Her')],
    ])
    const arrival = matches.find((match) => match.movie.title.toLowerCase() === 'arrival')
    const dune = matches.find((match) => match.movie.title === 'Dune')

    expect(matches.filter((match) => match.movie.title.toLowerCase() === 'arrival')).toHaveLength(1)
    expect(arrival?.consensusCount).toBe(2)
    expect(dune?.consensusCount).toBe(1)
    expect(arrival?.groupFit).toBeGreaterThan(dune?.groupFit ?? 1)
  })
})
