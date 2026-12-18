import type { MovieSummary } from './api'

export type MovieNightParticipant = { id: string; name: string }

export type MovieNightMatch = {
  movie: MovieSummary
  groupFit: number
  consensusCount: number
  memberFits: { id: string; name: string; fit: number }[]
}

/**
 * Blend each person's semantic search ranking into a group shortlist.
 * The score rewards a strong average fit while giving extra weight to the
 * least-matched member. It is a ranking aid, not a probability of enjoyment.
 */
export function blendMovieNightResults(
  participants: MovieNightParticipant[],
  resultLists: MovieSummary[][],
  limit = 12,
): MovieNightMatch[] {
  if (participants.length === 0) return []

  const candidates = new Map<string, { movie: MovieSummary; fits: number[] }>()

  participants.forEach((_, participantIndex) => {
    const movies = resultLists[participantIndex] ?? []
    const seen = new Set<string>()

    movies.forEach((movie, rank) => {
      const key = movie.title.trim().toLocaleLowerCase()
      if (!key || seen.has(key)) return
      seen.add(key)

      let candidate = candidates.get(key)
      if (!candidate) {
        candidate = { movie, fits: Array(participants.length).fill(0) as number[] }
        candidates.set(key, candidate)
      }
      candidate.fits[participantIndex] = (movies.length - rank) / movies.length
    })
  })

  return [...candidates.values()]
    .map(({ movie, fits }) => {
      const meanFit = fits.reduce((sum, fit) => sum + fit, 0) / participants.length
      const weakestFit = Math.min(...fits)
      return {
        movie,
        groupFit: meanFit * 0.7 + weakestFit * 0.3,
        consensusCount: fits.filter((fit) => fit > 0).length,
        memberFits: participants.map((participant, index) => ({
          ...participant,
          fit: fits[index],
        })),
      }
    })
    .sort((a, b) =>
      b.groupFit - a.groupFit ||
      b.consensusCount - a.consensusCount ||
      a.movie.title.localeCompare(b.movie.title),
    )
    .slice(0, Math.max(0, limit))
}
