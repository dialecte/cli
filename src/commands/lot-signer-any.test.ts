/**
 * The forms any signer takes (SGN-1 step 6): `lot stop`, a start's keep and the text of `lot brief` through the
 * validator's any row, `lot choice` never writing a not-a-lot go-ahead, a path move of `lot brief` signed by a person or
 * the orchestrator, and a person signing from the main checkout passing.
 */
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { FIRST_WORD } from '../../test/forbidden-words-workspace.constants.ts'
import { configureMachine } from '../../test/forbidden-words-workspace.ts'
import { ENTRY_ONE_LOT, MOVE_REASON, R1_MOVED } from '../../test/lot-brief-move.constants.ts'
import { movableLot } from '../../test/lot-brief-move.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { QUESTION_LOT } from '../../test/lot-questions.constants.ts'
import { createQuestionLot } from '../../test/lot-questions.ts'
import { createdBy, createStartWorkspace, snapshotOf } from '../../test/lot-start-workspace.ts'
import { STOP_NOW, STOP_REASON } from '../../test/lot-stop-workspace.constants.ts'
import { git, initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The call a row runs, and a reading of everything the call may write. */
type Arranged = { cwd: string; argv: string[]; written: () => string }

type Row = {
	title: string
	arrange: () => Arranged
	exitCode: number
	output: unknown
	changed: boolean
}

/** `lot stop <lot> --reason <text> --by <by>` from the lot's repository. */
function stopOf(by: string) {
	return function arrange(): Arranged {
		const lot = createQuestionLot()
		return {
			cwd: lot.workspace.repository,
			argv: ['stop', QUESTION_LOT, '--reason', STOP_REASON, '--by', by],
			written: () => JSON.stringify(snapshotOf(lot.lotFolder)),
		}
	}
}

/** `lot start <brief> --keep <why> --by <by> --reason <text>`. */
function keptStartOf(by: string) {
	return function arrange(): Arranged {
		const start = createStartWorkspace()
		return {
			cwd: start.cwd,
			argv: [
				'start',
				start.workspace.briefPath,
				'--keep',
				'held for the review',
				'--by',
				by,
				'--reason',
				'a spike',
			],
			written: () => JSON.stringify(createdBy(start).lots),
		}
	}
}

/** `lot choice <folder> --by person-a <decision>` from inside a repository, the hand-over folder outside it. */
function choiceOf(decision: string) {
	return function arrange(): Arranged {
		const repository = realpathSync(temporaryFolder('signer-any-repository-'))
		initializeRepository({ root: repository, files: { 'README.md': 'choice\n' } })
		const folder = join(realpathSync(temporaryFolder('signer-any-choice-')), 'lot')
		mkdirSync(folder, { recursive: true })
		return {
			cwd: repository,
			argv: ['choice', folder, '--by', 'person-a', decision],
			written: () => JSON.stringify(snapshotOf(folder)),
		}
	}
}

/** `lot brief` signed `by` with a `--from` file that does not exist: a refusal of the signer reads no new brief. */
function unreadBriefOf(by: string) {
	return function arrange(): Arranged {
		const lot = movableLot(ENTRY_ONE_LOT)
		configureMachine({})
		git({
			root: lot.workspace.repository,
			args: ['config', 'dialecte.forbiddenWords', FIRST_WORD],
		})
		return {
			cwd: lot.workspace.repository,
			argv: ['brief', LOT_NAME, '--from', 'missing.json', '--by', by, '--reason', MOVE_REASON],
			written: () => readFileSync(join(lot.lotFolder, 'brief.json'), 'utf8'),
		}
	}
}

/** A path move of `lot brief` signed `by`, from the main checkout. */
function moveOf(by: string) {
	return function arrange(): Arranged {
		const lot = movableLot(ENTRY_ONE_LOT)
		const briefPath = join(lot.lotFolder, 'brief.json')
		const stored = JSON.parse(readFileSync(briefPath, 'utf8')) as Record<string, unknown>
		const from = join(temporaryFolder('signer-any-brief-'), 'brief.json')
		writeFileSync(from, `${JSON.stringify({ ...stored, lots: R1_MOVED }, null, 2)}\n`)
		return {
			cwd: lot.workspace.repository,
			argv: ['brief', LOT_NAME, '--from', from, '--by', by, '--reason', MOVE_REASON],
			written: () => readFileSync(briefPath, 'utf8'),
		}
	}
}

/** A row refused with `exitCode` and nothing written. */
function refused(params: Omit<Row, 'changed'>): Row {
	return { ...params, changed: false }
}

/** A row that passes and writes. */
function passed(params: { title: string; arrange: Row['arrange']; says: string }): Row {
	const { title, arrange, says } = params
	return { title, arrange, exitCode: 0, output: expect.stringContaining(says), changed: true }
}

const ROWS: Row[] = [
	refused({
		title: 'lot stop by a placeholder -> refused',
		arrange: stopOf('<your name>'),
		exitCode: 2,
		output:
			'lot stop: refused: --by <your name> is a placeholder, not a name: sign with your own name',
	}),
	passed({
		title: 'lot stop by lot-session -> stopped',
		arrange: stopOf('lot-session'),
		says: 'stopped',
	}),
	passed({
		title: 'lot stop by a person from the main checkout -> stopped',
		arrange: stopOf('michelguerin'),
		says: 'stopped',
	}),
	refused({
		title: "a start's keep by a placeholder -> refused, no lot",
		arrange: keptStartOf('<your name>'),
		exitCode: 2,
		output:
			'lot start: refused: --by <your name> is a placeholder, not a name: sign with your own name',
	}),
	passed({
		title: "a start's keep by claude -> started",
		arrange: keptStartOf('claude'),
		says: ' started',
	}),
	refused({
		title: 'lot brief by a blank signer -> refused before the new brief is read',
		arrange: unreadBriefOf('  '),
		exitCode: 1,
		output: expect.stringContaining('--by is empty'),
	}),
	refused({
		title: 'lot brief by a signer of two lines -> refused before the new brief is read',
		arrange: unreadBriefOf('person-a\nperson-b'),
		exitCode: 1,
		output: expect.stringContaining('--by is more than one line'),
	}),
	refused({
		title: 'lot brief by a placeholder -> refused before the new brief is read',
		arrange: unreadBriefOf('<your name>'),
		exitCode: 1,
		output:
			'lot brief: refused: --by <your name> is a placeholder, not a name: sign with your own name',
	}),
	refused({
		title: 'lot brief by a forbidden word -> refused before the new brief is read',
		arrange: unreadBriefOf(FIRST_WORD),
		exitCode: 1,
		output: 'lot brief: --by holds a forbidden word: nothing written',
	}),
	refused({
		title: 'lot choice of a not-a-lot go-ahead -> refused',
		arrange: choiceOf('not a store lot: a spike'),
		exitCode: 2,
		output: expect.stringMatching(/^lot choice: .*not-a-lot/),
	}),
	passed({
		title: 'lot choice of any other decision -> written',
		arrange: choiceOf('keep the old flag'),
		says: 'lot choice: by person-a - ',
	}),
	refused({
		title: 'a path move by claude -> refused, the brief kept',
		arrange: moveOf('claude'),
		exitCode: 1,
		output: `lot brief: ${LOT_NAME}: a path move is signed by a person or the orchestrator, not claude (a lot session or a station): nothing written`,
	}),
	refused({
		title: 'a path move by a station -> refused, the brief kept',
		arrange: moveOf('fixer'),
		exitCode: 1,
		output: `lot brief: ${LOT_NAME}: a path move is signed by a person or the orchestrator, not fixer (a lot session or a station): nothing written`,
	}),
	passed({
		title: 'a path move by the orchestrator -> rewritten',
		arrange: moveOf('orchestrator'),
		says: 'rewritten',
	}),
	passed({
		title: 'a path move by a person -> rewritten',
		arrange: moveOf('michelguerin'),
		says: 'rewritten',
	}),
]

describe('the forms any signer takes, and a path move', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$title', ({ arrange, exitCode, output, changed }) => {
		const { cwd, argv, written } = arrange()
		const before = written()

		const result = runLot({ cwd, argv, now: STOP_NOW })

		expect({
			exitCode: result.exitCode,
			output: result.output,
			changed: written() !== before,
		}).toEqual({ exitCode, output, changed })
	})
})
