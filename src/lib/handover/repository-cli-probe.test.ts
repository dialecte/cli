/** The repository-cli probe asks only the repository's own `node_modules/.bin/dialecte`, never a cli found by `npx` in a parent folder or on the path. */
import { chmodSync, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { FAKE_CLI_SCRIPT_PATH } from '../../../test/repository-cli-probe.constants.ts'
import { writeBinLink, writeFakeCli } from '../../../test/repository-cli-probe.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import {
	createScratchRepository,
	initializeRepository,
	temporaryFolder,
} from '../../../test/scratch-repository.ts'
import { HANGING_PROBE_ELAPSED_BOUND_MS } from '../../../test/test-timing.constants.ts'
import { askRepositoryCli } from './repository-cli-probe.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RepositoryCliAnswer } from './handover.types.ts'

const PROBE_TIMEOUT_MILLISECONDS = 60_000
const SHORT_PROBE_TIMEOUT_MILLISECONDS = 300
/** Twice the bound the hanging probe must return within, in seconds. */
const HANGING_SLEEP_SECONDS = (2 * HANGING_PROBE_ELAPSED_BOUND_MS) / 1000
const ANSWERING_SCRIPT = `#!/usr/bin/env node\nconsole.log('handover run')\n`

/** A repository at `<parent>/repo`, the parent a new temporary folder. */
function repositoryUnderParent(): { parent: string; root: string } {
	const parent = temporaryFolder('dialecte-probe-parent-')
	const root = initializeRepository({ root: join(parent, 'repo') })
	return { parent, root }
}

/** A `.bin/dialecte` link whose target does not exist. */
function writeDanglingBinLink(params: { root: string }): void {
	writeBinLink({ folder: params.root })
}

/** A cli answering `handover run` whose script lacks the execute bit. */
function writeNonExecutableCli(params: { root: string }): void {
	writeFakeCli({ folder: params.root, script: ANSWERING_SCRIPT })
	chmodSync(join(params.root, FAKE_CLI_SCRIPT_PATH), 0o644)
}

/** A fake `npx` first on the path: it touches a marker (returned) then runs `lines`. */
function putFakeNpxFirst(params: { lines: string }): string {
	const fake = temporaryFolder('dialecte-fake-npx-')
	const marker = join(fake, 'npx-ran')
	writeFileSync(join(fake, 'npx'), `#!/bin/sh\ntouch '${marker}'\n${params.lines}\n`)
	chmodSync(join(fake, 'npx'), 0o755)
	vi.stubEnv('PATH', `${fake}:${process.env.PATH}`)
	return marker
}

/** The answer of the probe, asked inside an assertion: a probe that throws fails the case on its matcher. */
function answerOf(params: Parameters<typeof askRepositoryCli>[0]): RepositoryCliAnswer | undefined {
	let answer: RepositoryCliAnswer | undefined
	expect(() => {
		answer = askRepositoryCli(params)
	}).not.toThrow()
	return answer
}

describe('askRepositoryCli', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	afterEach(() => {
		vi.unstubAllEnvs()
	})

	it('a repository with no node_modules → absent', () => {
		const root = createScratchRepository()

		const answer = answerOf({ root, timeout: PROBE_TIMEOUT_MILLISECONDS })

		expect(answer).toBe<RepositoryCliAnswer>('absent')
	})

	it("a cli answering handover run in the parent folder's node_modules, none in the repository → absent", () => {
		const { parent, root } = repositoryUnderParent()
		writeFakeCli({ folder: parent, script: ANSWERING_SCRIPT })

		const answer = answerOf({ root, timeout: PROBE_TIMEOUT_MILLISECONDS })

		expect(answer).toBe<RepositoryCliAnswer>('absent')
	})

	it('no own bin, a fake npx answering handover run → absent, and npx never ran', () => {
		const root = createScratchRepository()
		const marker = putFakeNpxFirst({ lines: `echo 'handover run'\nexit 0` })

		const answer = answerOf({ root, timeout: PROBE_TIMEOUT_MILLISECONDS })

		expect(answer).toBe<RepositoryCliAnswer>('absent')
		expect(existsSync(marker)).toBe(false)
	})

	it.each([
		{
			name: 'own bin printing usage, npx answering',
			ownScript: `#!/usr/bin/env node\nconsole.log('usage')\n`,
			npxLines: `echo 'handover run'\nexit 0`,
			expected: 'lacks' as const,
		},
		{
			name: 'own bin answering, npx exiting 1',
			ownScript: ANSWERING_SCRIPT,
			npxLines: `exit 1`,
			expected: 'runs' as const,
		},
	])('$name → $expected, and npx never ran', ({ ownScript, npxLines, expected }) => {
		const root = createScratchRepository()
		writeFakeCli({ folder: root, script: ownScript })
		const marker = putFakeNpxFirst({ lines: npxLines })

		const answer = answerOf({ root, timeout: PROBE_TIMEOUT_MILLISECONDS })

		expect(answer).toBe<RepositoryCliAnswer>(expected)
		expect(existsSync(marker)).toBe(false)
	})

	it('the own bin prints handover run and exits 0 → runs, and it ran in the repository root', () => {
		const root = createScratchRepository()
		const cwdFile = join(temporaryFolder('dialecte-probe-cwd-'), 'cwd.txt')
		writeFakeCli({
			folder: root,
			script: `#!/usr/bin/env node\nrequire('node:fs').writeFileSync(${JSON.stringify(cwdFile)}, process.cwd())\nconsole.log('handover run')\n`,
		})

		const answer = answerOf({ root, timeout: PROBE_TIMEOUT_MILLISECONDS })

		expect(answer).toBe<RepositoryCliAnswer>('runs')
		expect(readFileSync(cwdFile, 'utf8')).toBe(realpathSync(root))
	})

	it.each([
		{ name: 'exit 0 without the answer', script: `#!/usr/bin/env node\nconsole.log('usage')\n` },
		{
			name: 'exit 1 after printing handover run',
			script: `#!/usr/bin/env node\nconsole.log('handover run')\nprocess.exit(1)\n`,
		},
	])('the own bin: $name → lacks', ({ script }) => {
		const root = createScratchRepository()
		writeFakeCli({ folder: root, script })

		const answer = answerOf({ root, timeout: PROBE_TIMEOUT_MILLISECONDS })

		expect(answer).toBe<RepositoryCliAnswer>('lacks')
	})

	it.each([
		{
			name: 'a dangling .bin/dialecte link',
			expected: 'absent' as const,
			prepare: writeDanglingBinLink,
		},
		{
			name: 'a bin without the execute bit',
			expected: 'lacks' as const,
			prepare: writeNonExecutableCli,
		},
	])('$name → $expected', ({ prepare, expected }) => {
		const root = createScratchRepository()
		prepare({ root })
		expect(existsSync(join(root, 'node_modules'))).toBe(true)

		const answer = answerOf({ root, timeout: PROBE_TIMEOUT_MILLISECONDS })

		expect(answer).toBe<RepositoryCliAnswer>(expected)
	})

	it('the own bin sleeps past the bound → timed-out, returned well before the sleep ends', () => {
		const root = createScratchRepository()
		writeFakeCli({
			folder: root,
			script: `#!/bin/sh\necho 'handover run'\nexec sleep ${HANGING_SLEEP_SECONDS}\n`,
		})
		const began = Date.now()

		const answer = answerOf({ root, timeout: SHORT_PROBE_TIMEOUT_MILLISECONDS })

		expect(answer).toBe<RepositoryCliAnswer>('timed-out')
		expect(Date.now() - began).toBeLessThan(HANGING_PROBE_ELAPSED_BOUND_MS)
	})
})
