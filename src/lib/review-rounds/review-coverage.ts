/** Whether a content was reviewed: decided from what each review read, never from when it ran. */
import type { Reading, ReviewCoverage } from './review-coverage.types.ts'

/** The last reading of exactly `content` decides; a reading of another content never does. */
export function reviewCoverageOf(params: {
	readings: readonly Reading[]
	content: string
}): ReviewCoverage {
	const last = [...params.readings].reverse().find((reading) => reading.content === params.content)
	if (last === undefined) return { kind: 'uncovered', last: undefined }
	if (last.word === 'approve') return { kind: 'covered', by: last.by }
	if (last.word === 'asks-fixes') return { kind: 'asks-fixes', by: last.by }
	// a fix was made, or its fixer found nothing to change: somebody must look again
	return { kind: 'uncovered', last: last.by }
}
