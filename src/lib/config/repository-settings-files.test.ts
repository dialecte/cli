/** `gitFailureOf`: which git errors mean "no repository" and which hide the policy file. */
import { gitFailureOf } from './repository-settings-files.ts'

import { describe, expect, it } from 'vitest'

const DISCOVERY_COMMAND = 'git rev-parse --path-format=absolute --git-common-dir'
const DUBIOUS_FIRST_LINE = "fatal: detected dubious ownership in repository at '/x'"

const FAILURES: Record<string, { error: unknown; reason: string | undefined }> = {
	'discovery found nothing (parent directories) → no repository': {
		error: new Error(
			`${DISCOVERY_COMMAND}: fatal: not a git repository (or any of the parent directories): .git`,
		),
		reason: undefined,
	},
	'discovery found nothing (mount point) → no repository': {
		error: new Error(
			`${DISCOVERY_COMMAND}: fatal: not a git repository (or any parent up to mount point /)`,
		),
		reason: undefined,
	},
	'a named git dir that is not a repository → its message': {
		error: new Error("fatal: not a git repository: '/x'"),
		reason: "fatal: not a git repository: '/x'",
	},
	'dubious ownership → its message': {
		error: new Error(DUBIOUS_FIRST_LINE),
		reason: DUBIOUS_FIRST_LINE,
	},
	'a spawn failure (TypeError) → its message': {
		error: new TypeError("Cannot read properties of undefined (reading 'trim')"),
		reason: "Cannot read properties of undefined (reading 'trim')",
	},
	'a two-line message → its first line only': {
		error: new Error(
			`${DISCOVERY_COMMAND}: ${DUBIOUS_FIRST_LINE}\nTo add an exception for this directory, call: git config`,
		),
		reason: `${DISCOVERY_COMMAND}: ${DUBIOUS_FIRST_LINE}`,
	},
}

describe('gitFailureOf', () => {
	it.each(Object.entries(FAILURES))('%s', (_title, { error, reason }) => {
		expect(gitFailureOf(error)).toBe(reason)
	})
})
