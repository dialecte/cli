import { SESSION_LOT } from './lot-session-events.constants.ts'

/** The lot the pure prime tests describe: the session fixtures' lot. */
export const PRIME_LOT = SESSION_LOT

/** Where the lot's records sit in the pure prime tests. */
export const PRIME_PATHS = {
	repository: '/work/repo',
	worktree: `/work/.worktrees/${PRIME_LOT}`,
	folder: `/store/${PRIME_LOT}`,
	brief: `/store/${PRIME_LOT}/brief.json`,
	plan: `/store/${PRIME_LOT}/plan.md`,
	design: `/store/${PRIME_LOT}/design/0123abcd.md`,
} as const

/** The base commit of the lot, and its first 12 characters as the text prints it. */
export const PRIME_BASE_COMMIT = '0123456789abcdef0123456789abcdef01234567'
export const PRIME_BASE_SHORT = '0123456789ab'

/** The second the lot's status is `since` in the pure prime tests. */
export const PRIME_SINCE_SECOND = 20

/** A state hash and its first 12 characters. */
export const PRIME_HASH_A = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0'
export const PRIME_HASH_B = 'f0e1d2c3b4a5f6e7d8c9b0a1f2e3d4c5b6a7f8e9'
