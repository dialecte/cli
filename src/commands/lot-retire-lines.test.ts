/** The texts `lot gone` prints, pinned word for word. */
import { RETIRE_LINES } from './lot-retire.constants.ts'

import { describe, expect, it } from 'vitest'

describe('RETIRE_LINES', () => {
	it('T-1: stillListed says a red is retired only when its case left the file or the change', () => {
		expect(RETIRE_LINES.stillListed).toBe(
			'lot gone: {case} is still in its test file: put it right (restore its test form, or lot revised and tdd red); a red is retired only when its case left the file or the change',
		)
	})
})
