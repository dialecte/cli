/** The held child's own timer: none, it keeps the lock until the parent's release file (`RELEASE_FILE`). */
export const HOLD_UNTIL_RELEASED_MS = 0

/** The file the parent writes in the child's folder once its verb returned: the child then frees the lock. */
export const RELEASE_FILE = 'release'

/** The bound of the slow row: the verb's vitest run, the 10 s wait, then the child's release. */
export const LOCK_WAIT_CASE_TIMEOUT = 90_000

/** The slow row's child: waits for the parent's release file, then only frees the lock (`args[1]`). */
export const RELEASE_ON_FILE_SCRIPT = `
	while (!existsSync(join(folder, '${RELEASE_FILE}'))) await new Promise((resolve) => setTimeout(resolve, 50))
	const { releasePidLock } = await import(args[0])
	releasePidLock({ lockPath: args[1] })
`

/** The update a row throws from, and the record text a later update writes at once. */
export const UPDATE_FAILURE = 'the update broke'
export const WRITTEN_TEXT = 'written at once\n'

/** The clock of the verb run. */
export const TDD_NOW = new Date('2026-11-17T12:00:00.000Z')

/** A stub `add` and a test of it that fails against the stub: a first red. */
export const ADD_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
export const ADD_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')
