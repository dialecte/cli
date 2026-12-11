import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createFakeClock } from '../../../test/fake-clock.ts'
import { createFakeTree } from '../../../test/fake-process-tree.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { runVitestCases } from './run-vitest-cases.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { Clock } from '../progress/clock.types.ts'
import type { CommandVitestSelection, VitestSelectionReader } from './tdd.types.ts'

const BOUND_MS = 600_000
/** Far above every bound of the rows: the watchdog never checks, and its timers never read as the bound's. */
const FAR_MS = 3_600_000_000
const GIVE_UP_MS = 5_000
const PROJECT_NAMES = ['unit']

/**
 * A fake vitest: it leaves `started-<first file>` holding its pid, then writes a one-case report for each file it is
 * given, or, for a file named `loop-*`, sleeps (a leak cap, never a measured wait) until its group is stopped. The
 * report names the files under the root's real path, as vitest does.
 */
const FAKE_VITEST = `#!/bin/sh
root=$(cd "$(dirname "$0")/../.." && pwd -P)
files=""
for argument in "$@"; do
  case "$argument" in *.test.ts) files="$files $argument";; esac
done
first=$(echo $files | cut -d' ' -f1)
echo "$$" > "$root/started-$first"
case "$files" in *loop-*) exec sleep 300;; esac
separator=""
modules=""
for file in $files; do
  modules="$modules$separator{\\"file\\":\\"$root/$file\\",\\"runner\\":\\"vitest\\",\\"errors\\":[],\\"cases\\":[{\\"name\\":\\"case of $file\\",\\"state\\":\\"passed\\",\\"project\\":\\"\\",\\"errors\\":[]}]}"
  separator=","
done
echo "[$modules]" > "$DIALECTE_TDD_REPORT"
`

const roots: string[] = []

/** A package whose vitest is the fake one. */
function packageRoot(): string {
	const root = temporaryFolder('dialecte-ci-projects-')
	writeFileSync(join(root, 'package.json'), '{"name":"demo"}\n')
	mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true })
	const binary = join(root, 'node_modules', '.bin', 'vitest')
	writeFileSync(binary, FAKE_VITEST)
	chmodSync(binary, 0o755)
	roots.push(root)
	return root
}

/** The selection of CI's projects: the held file runs in them, the others where their config holds them. */
function selectionOf(params: { held: string[]; outside: string[] }): VitestSelectionReader {
	const selection: CommandVitestSelection = {
		ci: { kind: 'projects', names: PROJECT_NAMES, source: 'a workflow' },
		projects: [],
		held: params.held,
		outside: params.outside,
		notes: [],
	}
	return {
		select: () => Promise.resolve(selection),
		peek: () => selection,
		checkBase: () => Promise.resolve(undefined),
	}
}

/**
 * A fake clock that records the milliseconds of each timer armed on it. With `elapseOnFirstBound`, the time moves
 * forward by that much as the first bound is armed: the first run "uses" that much of it, under its bound.
 */
function recordingClock(params: { elapseOnFirstBound?: number } = {}) {
	const inner = createFakeClock()
	const armed: number[] = []
	let elapsed = false
	const clock: Clock = {
		...inner,
		setTimeout(call) {
			armed.push(call.milliseconds)
			const timer = inner.setTimeout(call)
			if (!elapsed && call.milliseconds === BOUND_MS && params.elapseOnFirstBound !== undefined) {
				elapsed = true
				inner.advance(params.elapseOnFirstBound)
			}
			return timer
		},
	}
	return { clock, inner, armed }
}

function runOf(params: {
	root: string
	files: string[]
	clock: Clock
	timeoutMs?: number
	vitestSelection?: VitestSelectionReader
}) {
	return runVitestCases({
		root: params.root,
		files: params.files,
		filter: 'all',
		clock: params.clock,
		watchdog: { stallAfter: FAR_MS, checkEvery: FAR_MS, ...createFakeTree() },
		...(params.timeoutMs !== undefined && { timeoutMs: params.timeoutMs }),
		...(params.vitestSelection && { vitestSelection: params.vitestSelection }),
	})
}

/** Resolves once `ready` holds, or after the give-up wait. */
async function until(ready: () => boolean): Promise<void> {
	const giveUpAt = Date.now() + GIVE_UP_MS
	while (!ready() && Date.now() < giveUpAt) await new Promise((resolve) => setImmediate(resolve))
}

function markersOf(root: string): string[] {
	return readdirSync(root).filter((name) => name.startsWith('started-'))
}

afterEach(() => {
	// a fake vitest is its own process group (runChild spawns it detached): stop the ones a row left
	for (const root of roots.splice(0))
		for (const marker of markersOf(root).filter((name) => name.startsWith('started-loop-'))) {
			// a pid below 2 would signal this very process group
			const pid = Number(readFileSync(join(root, marker), 'utf8').trim())
			try {
				if (pid > 1) process.kill(-pid, 'SIGKILL')
			} catch {
				// already gone
			}
		}
})

describe(
	'runVitestCases with CI projects: each invocation has its own bound',
	{ timeout: 30_000 },
	() => {
		it('CI projects and other files, the first run using all but a millisecond of the bound → both invocations arm the whole bound, and both files answer in file order', async () => {
			const root = packageRoot()
			const { clock, armed } = recordingClock({ elapseOnFirstBound: BOUND_MS - 1 })

			const modules = await runOf({
				root,
				files: ['other.test.ts', 'held.test.ts'],
				clock,
				timeoutMs: BOUND_MS,
				vitestSelection: selectionOf({ held: ['held.test.ts'], outside: ['other.test.ts'] }),
			})

			expect({
				armed: armed.filter((milliseconds) => milliseconds === BOUND_MS),
				files: Array.isArray(modules)
					? modules.map((module) => module.file.split('/').at(-1))
					: modules,
			}).toEqual({ armed: [BOUND_MS, BOUND_MS], files: ['other.test.ts', 'held.test.ts'] })
		})

		it.each([
			[
				'a loop in the second invocation',
				{
					held: 'held.test.ts',
					outside: 'loop-other.test.ts',
					running: 'loop-other.test.ts',
					never: undefined,
				},
			],
			[
				'a loop in the first invocation',
				{
					held: 'loop-held.test.ts',
					outside: 'other.test.ts',
					running: 'loop-held.test.ts',
					never: 'other.test.ts',
				},
			],
		])('%s → the run is refused as timed out at its bound', async (_name, row) => {
			const root = packageRoot()
			const { clock, inner } = recordingClock()

			const answer = runOf({
				root,
				files: [row.held, row.outside],
				clock,
				timeoutMs: BOUND_MS,
				vitestSelection: selectionOf({ held: [row.held], outside: [row.outside] }),
			})
			await until(() => existsSync(join(root, `started-${row.running}`)))
			inner.advance(BOUND_MS)
			let answered = false
			void answer.then(
				() => (answered = true),
				() => (answered = true),
			)
			await until(() => answered)
			const settled = answered ? await answer : 'no answer'

			expect({
				answer: settled,
				secondStarted: row.never ? existsSync(join(root, `started-${row.never}`)) : undefined,
			}).toEqual({
				answer: expect.objectContaining({ timedOut: true }),
				secondStarted: row.never ? false : undefined,
			})
		})

		it.each([
			['no selection', { files: ['held.test.ts', 'other.test.ts'], selected: false }],
			['only files a CI project holds', { files: ['held.test.ts'], selected: true }],
		])('%s → one invocation, armed once with the whole bound', async (_name, row) => {
			const { clock, armed } = recordingClock()

			await runOf({
				root: packageRoot(),
				files: row.files,
				clock,
				timeoutMs: BOUND_MS,
				...(row.selected && {
					vitestSelection: selectionOf({ held: ['held.test.ts'], outside: [] }),
				}),
			})

			expect(armed.filter((milliseconds) => milliseconds === BOUND_MS)).toEqual([BOUND_MS])
		})

		it('no bound → no bound timer is armed in either invocation', async () => {
			const { clock, armed } = recordingClock()

			await runOf({
				root: packageRoot(),
				files: ['held.test.ts', 'other.test.ts'],
				clock,
				vitestSelection: selectionOf({ held: ['held.test.ts'], outside: ['other.test.ts'] }),
			})

			expect(armed.filter((milliseconds) => milliseconds !== FAR_MS)).toEqual([])
		})
	},
)
