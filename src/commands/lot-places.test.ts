/**
 * The place a lot verb runs from, through `runLot` and the cli spawned: a verb run from the wrong place is
 * refused before it writes, the refusal names the line for the right place, and the cli's global orchestrator check
 * steps aside only for the rows whose guard answers with a line that works.
 */
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { runCliProcess } from '../../test/forged-cli-run.ts'
import { addLandingLot, landingLotOf } from '../../test/landing-lot.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** How long one spawned cli may run. */
const SPAWN_TIMEOUT = 60_000

/** The refusal of `--by orchestrator` from a lot's workplace, as the cli's dispatch words it. */
function workplaceSignerLine(params: { name: string }): string {
	return `--by orchestrator is signed from the main checkout: from lot ${params.name}'s worktree, sign --by lot-session`
}

/** What a spawned cli answered: its exit and everything it printed, trimmed. */
async function spawned(params: { argv: string[]; cwd: string }) {
	const run = await runCliProcess({ ...params, timeout: SPAWN_TIMEOUT })

	return { exitCode: run.exitCode, stdout: run.stdout.trim(), stderr: run.stderr.trim() }
}

describe('lot verbs through runLot, from the wrong place', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot station start from the main checkout -> refused, nothing appended to the lot events', () => {
		const lot = landingLotOf()
		const main = realpathSync(lot.repository.root)

		expect({
			result: runLot({ cwd: main, argv: ['station', lot.name, 'start', 'test-writer'] }),
			events: existsSync(join(lot.lotFolder, STORE_FILES.events)),
		}).toEqual({
			result: {
				exitCode: 2,
				output: `lot station writes into lot ${lot.name}: run it in its worktree: cd ${lot.worktree} && npx --no-install dialecte lot station ${lot.name} start test-writer`,
			},
			events: false,
		})
	})

	it("lot close from the lot's worktree -> refused naming the main checkout, the worktree and its branch stay", () => {
		const lot = landingLotOf()
		const main = realpathSync(lot.repository.root)

		expect({
			result: runLot({ cwd: lot.worktree, argv: ['close', lot.name] }),
			worktree: existsSync(join(lot.worktree, '.git')),
			branches: git({ root: main, args: ['branch', '--list', lot.branch] }).trim() !== '',
		}).toEqual({
			result: {
				exitCode: 2,
				output: `lot close runs from the main checkout of lot ${lot.name}'s repository: cd ${main} && npx --no-install dialecte lot close ${lot.name}`,
			},
			worktree: true,
			branches: true,
		})
	})

	it("lot answer from the lot's worktree -> today's text: a lot session cannot answer its own questions", () => {
		const lot = landingLotOf()

		expect(runLot({ cwd: lot.worktree, argv: ['answer', lot.name, 'q1', 'fix'] })).toEqual({
			exitCode: 2,
			output: "lot answer from the main checkout, not the lot's worktree; nothing written",
		})
	})

	it("lot answer --by person-a <lot> q1 fix, the option before the id, from the lot's worktree -> today's text: the lot is found past the option", () => {
		const lot = landingLotOf()

		expect({
			result: runLot({
				cwd: lot.worktree,
				argv: ['answer', '--by', 'person-a', lot.name, 'q1', 'fix'],
			}),
			answers: existsSync(join(lot.lotFolder, 'answers')),
		}).toEqual({
			result: {
				exitCode: 2,
				output: "lot answer from the main checkout, not the lot's worktree; nothing written",
			},
			answers: false,
		})
	})

	it('lot review --comments from the main checkout -> refused before ci.jsonl is written', () => {
		const lot = landingLotOf()
		const main = realpathSync(lot.repository.root)

		expect({
			result: runLot({ cwd: main, argv: ['review', lot.name, '--comments', '--round', '1'] }),
			ci: existsSync(join(lot.lotFolder, 'ci.jsonl')),
		}).toEqual({
			result: {
				exitCode: 2,
				output: `lot review --comments writes into lot ${lot.name}: run it in its worktree: cd ${lot.worktree} && npx --no-install dialecte lot review ${lot.name} --comments --round 1`,
			},
			ci: false,
		})
	})
})

describe('lot close and lot prune from the main checkout', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot close of a word naming no lot, from the lot worktree and from the main checkout -> the same answer as today: the target is unknown, nothing closed', () => {
		const lot = landingLotOf()
		const main = realpathSync(lot.repository.root)
		const unknown = {
			exitCode: 2,
			output:
				'kept    no-such-lot  (no hand-over nor lot named or indexed no-such-lot: nothing closed for it)',
		}

		expect([
			runLot({ cwd: lot.worktree, argv: ['close', 'no-such-lot'] }),
			runLot({ cwd: main, argv: ['close', 'no-such-lot'] }),
		]).toEqual([unknown, unknown])
	})

	it('lot close of a word naming no lot, from a folder outside git -> the same answer as today: the folder is in no git repository', () => {
		const cwd = realpathSync(temporaryFolder('dialecte-close-unknown-outside-'))

		expect(runLot({ cwd, argv: ['close', 'no-such-lot'] })).toEqual({
			exitCode: 2,
			output: `lot close: ${cwd} is in no git repository`,
		})
	})

	it("lot close <lot> <a lot of another repository> from the first lot's main checkout -> the guard judges the first word alone: the second keeps today's resolution, nothing refused", () => {
		const lot = landingLotOf()
		const other = landingLotOf()
		const main = realpathSync(lot.repository.root)

		const result = runLot({ cwd: main, argv: ['close', lot.name, other.lotFolder] })

		expect({
			exitCode: result.exitCode,
			refused: String(result.output).includes('runs from the main checkout'),
			kept: String(result.output).includes(
				`kept    ${other.lotFolder}  (lot ${other.name} working`,
			),
		}).toEqual({ exitCode: 1, refused: false, kept: true })
	})
})

describe('the cli global signer check and the verb places', { timeout: STORE_CASE_TIMEOUT }, () => {
	it("lot approve --by orchestrator from the lot's worktree -> the guard's main line, not the --by lot-session line", async () => {
		const lot = landingLotOf()
		const main = realpathSync(lot.repository.root)

		await expect(
			spawned({ argv: ['lot', 'approve', lot.name, '--by', 'orchestrator'], cwd: lot.worktree }),
		).resolves.toEqual({
			exitCode: 2,
			stdout: '',
			stderr: `lot approve runs from the main checkout of lot ${lot.name}'s repository: cd ${main} && npx --no-install dialecte lot approve ${lot.name} --by orchestrator`,
		})
	})

	it("lot design --approve --by orchestrator from the lot's own worktree -> the outside text of the guard, not the workplace signer line", async () => {
		const lot = landingLotOf()

		await expect(
			spawned({
				argv: ['lot', 'design', lot.name, '--approve', '--by', 'orchestrator'],
				cwd: lot.worktree,
			}),
		).resolves.toEqual({
			exitCode: 2,
			stdout: '',
			stderr: "lot design: approve from the main checkout, not the lot's worktree; nothing written",
		})
	})

	const STILL_REFUSED: { title: string; argv: (lot: LandingLot) => string[] }[] = [
		{
			title: 'lot keep',
			argv: (lot) => ['lot', 'keep', lot.name, '--by', 'orchestrator', '--reason', 'r'],
		},
		{
			title: 'lot stop',
			argv: (lot) => ['lot', 'stop', lot.name, '--reason', 'r', '--by', 'orchestrator'],
		},
	]

	for (const row of STILL_REFUSED)
		it(`${row.title} --by orchestrator from the lot's worktree -> the workplace signer line, as before`, async () => {
			const lot = landingLotOf()

			await expect(spawned({ argv: row.argv(lot), cwd: lot.worktree })).resolves.toEqual({
				exitCode: 2,
				stdout: '',
				stderr: workplaceSignerLine({ name: lot.name }),
			})
		})

	it("lot scope --add --by orchestrator from the lot's worktree -> the guard's main line", async () => {
		const lot = landingLotOf()
		const main = realpathSync(lot.repository.root)
		const words = `lot scope ${lot.name} --add src/y.ts --by orchestrator --reason r`

		await expect(spawned({ argv: words.split(' '), cwd: lot.worktree })).resolves.toEqual({
			exitCode: 2,
			stdout: '',
			stderr: `lot scope --add runs from the main checkout of lot ${lot.name}'s repository: cd ${main} && npx --no-install dialecte ${words}`,
		})
	})

	it("lot unkeep of another lot --by orchestrator from a lot's own worktree -> the main-checkout line naming the worktree's lot", async () => {
		const lot = landingLotOf()
		const other = addLandingLot({ lot, name: '0002-repo-y', branch: 'feat/y' })
		const main = realpathSync(lot.repository.root)

		await expect(
			spawned({
				argv: ['lot', 'unkeep', other.name, '--by', 'orchestrator', '--reason', 'r'],
				cwd: lot.worktree,
			}),
		).resolves.toEqual({
			exitCode: 2,
			stdout: '',
			stderr: `lot unkeep: refused: --by orchestrator signs this from the main checkout, never from lot ${lot.name}'s worktree: cd ${main} && npx --no-install dialecte lot unkeep ${other.name} --by <person> --reason r`,
		})
	})
})
