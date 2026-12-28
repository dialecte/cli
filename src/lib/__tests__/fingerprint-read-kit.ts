/** Two readings of a worktree's program fingerprint around one change. */
import { programFingerprintOf } from '../program-fingerprint.ts'

/**
 * Reads the worktree before and after `change`: the names one reading holds and the other does not, or holds with
 * another digest, sorted, and the second reading (its names, its text, whether every value is a sha256). A case
 * calls it inside its `expect`, so a reading that throws is that assertion's failure.
 */
export function readAround(params: { worktree: string; change: () => void }): {
	names: string[]
	keys: string[]
	text: string
	allDigests: boolean
} {
	const { worktree, change } = params
	const before = programFingerprintOf({ worktree })
	change()
	const after = programFingerprintOf({ worktree })
	const names = new Set([...before.keys(), ...after.keys()])
	return {
		names: [...names].filter((name) => before.get(name) !== after.get(name)).sort(),
		keys: [...after.keys()],
		text: JSON.stringify([...after]),
		allDigests: [...after.values()].every((value) => /^[0-9a-f]{64}$/.test(value)),
	}
}
