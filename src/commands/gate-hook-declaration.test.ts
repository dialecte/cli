/**
 * `gate --hook` and the declaration: a commit whose lot base cannot be resolved is refused with the text, and one that
 * repaired a `package.json` the base holds unreadable goes through, saying whose declaration counts.
 */
import { runHookIn } from '../../test/gate-hook.ts'
import {
	commitAll,
	declarationNoteOf,
	repairedVitestLot,
	unreadTextOf,
	unresolveBase,
} from '../../test/package-declaration-lot.ts'
import { countingStep, createCounter } from '../../test/scratch-checks.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A full gate and a hook that run one passing step. */
function hookedDialecte(): Record<string, unknown> {
	const check = countingStep({ counter: createCounter(), name: 'check' })
	return { gate: { full: [check], hook: [check] } }
}

/** Stages a change of the lot that touches no test and no production. */
function stageNote(root: string): void {
	writeFiles({ root, files: { 'README.md': 'A note.\n' } })
	git({ root, args: ['add', '-A'] })
}

describe('gate --hook and the declaration', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('the lot base not resolvable → the commit is refused with the text', async () => {
		const root = createVitestPackage({ dialecte: hookedDialecte() })
		git({ root, args: ['checkout', '-q', '-b', 'lot'] })
		unresolveBase(root)
		commitAll(root)
		stageNote(root)

		const result = await runHookIn({ cwd: root })

		expect(result.exitCode).toBe(1)
		expect(result.output).toContain(unreadTextOf(root))
	})

	it('a base package.json that does not parse, repaired in the work tree → commits, saying so', async () => {
		const root = repairedVitestLot({ dialecte: hookedDialecte() })
		git({ root, args: ['add', '-A'] })

		const result = await runHookIn({ cwd: root })

		expect(result.exitCode).toBe(0)
		expect(result.output).toContain(declarationNoteOf(root))
	})
})
