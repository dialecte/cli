/**
 * A whole `tdd green` in a lot records on its end the key and the declared mark it was judged under, both taken before
 * the run; a red, a green with `--base` and a green of a package below the worktree root record none.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createStepLot, eventsOfStep } from '../../test/step-events-lot.ts'
import {
	ADD_CODE,
	ADD_FILE,
	ADD_STUB,
	ADD_TEST,
	ADD_TEST_FILE,
	TDD_NOW,
} from '../../test/step-events-tdd.constants.ts'
import { linkVitest } from '../../test/step-events-tdd.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { declaredMarkOf } from '../lib/store/declared-mark.ts'
import { judgedKeyOf } from '../lib/store/judged-key.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const WRITE_LOT_FILE = "mkdir -p .dialecte && echo '{}' > .dialecte/lot.json"

type Shape = {
	/** The package's folder in the worktree; the root when left out. */
	folder?: string
	/** A hook step the green runs first. */
	hook?: string
	/** The words after `green`. */
	words?: string[]
}

const WRITE_TREE_FILE = `node -e "require('node:fs').writeFileSync('made.txt', 'made')"`

/** The step.end of the red then the green of a lot's one case, with the key and mark read before the green. */
async function greenOf(shape: Shape) {
	const folder = shape.folder ?? '.'
	const hook = shape.hook && {
		dialecte: { gate: { hook: [{ name: 'note', run: shape.hook }] } },
	}
	const lot = createStepLot({
		files: {
			[join(folder, 'package.json')]:
				`${JSON.stringify({ name: 'demo', type: 'module', ...hook })}\n`,
			[join(folder, ADD_FILE)]: ADD_STUB,
		},
	})
	const root = join(lot.worktree, folder)
	linkVitest(root)
	writeFiles({ root, files: { [ADD_TEST_FILE]: ADD_TEST } })
	await runTdd({ cwd: root, argv: ['red'], now: () => TDD_NOW })
	writeFileSync(join(root, ADD_FILE), ADD_CODE)
	const before = {
		key: judgedKeyOf({ root: lot.worktree }),
		declared: declaredMarkOf({
			worktree: lot.worktree,
			lotFolder: lot.lotFolder,
		}),
	}
	const green = await runTdd({
		cwd: root,
		argv: ['green', ...(shape.words ?? [])],
		now: () => TDD_NOW,
	})
	function endOf(step: string) {
		return eventsOfStep({ lot, step }).find((event) => event.kind === 'step.end')
	}

	return {
		exit: green.exitCode,
		before,
		red: endOf('tdd-red'),
		green: endOf('tdd-green'),
	}
}

async function judgedOf(shape: Shape) {
	const { exit, before, green } = await greenOf(shape)

	return { exit, judged: green?.judged, before }
}

/** `run()`'s answer, its failure an assertion's. */
async function asserted<Answer>(run: () => Promise<Answer>): Promise<Answer | undefined> {
	let answer: Answer | undefined

	await expect(
		run().then((value) => {
			answer = value
		}),
	).resolves.toBeUndefined()

	return answer
}

describe('tdd green: the judged fields of its end', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it.each([
		{ name: 'W1: a whole green in a lot', shape: {} },
		{
			name: 'W3: lot.json is written during the run',
			shape: { hook: WRITE_LOT_FILE },
		},
	])('$name → the key and mark taken before the run', async ({ shape }) => {
		const observed = await asserted(() => judgedOf(shape))

		expect({ exit: observed?.exit, judged: observed?.judged }).toStrictEqual({
			exit: 0,
			judged: observed?.before,
		})
	})

	it.each([
		{
			name: 'W2: a package below the worktree root',
			shape: { folder: 'pkg' },
		},
		{ name: 'W2: a green with --base', shape: { words: ['--base', 'main'] } },
	])('$name → no judged field', async ({ shape }) => {
		const observed = await asserted(() => judgedOf(shape))

		expect({ exit: observed?.exit, judged: observed?.judged }).toStrictEqual({
			exit: 0,
			judged: undefined,
		})
	})

	it('W7: a green with no test file whose hook writes a file of the tree → no judged field', async () => {
		const hook = { dialecte: { gate: { hook: [{ name: 'make', run: WRITE_TREE_FILE }] } } }
		const lot = createStepLot({
			files: {
				'package.json': `${JSON.stringify({ name: 'demo', type: 'module', ...hook })}\n`,
				[ADD_FILE]: ADD_STUB,
			},
		})
		linkVitest(lot.worktree)
		writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)

		const observed = await asserted(async () => {
			const green = await runTdd({ cwd: lot.worktree, argv: ['green'], now: () => TDD_NOW })
			const end = eventsOfStep({ lot, step: 'tdd-green' }).find(
				(event) => event.kind === 'step.end',
			)
			return { exit: green.exitCode, judged: end?.judged }
		})

		expect(observed).toStrictEqual({ exit: 0, judged: undefined })
	})

	it('W4: a tdd red → no judged field', async () => {
		const observed = await asserted(() => greenOf({}))
		const red = observed?.red

		expect({ exit: red?.exit, judged: red?.judged }).toStrictEqual({
			exit: 0,
			judged: undefined,
		})
	})
})
