/**
 * R9: `lot design --approve` and `--waive` through the person-or-orchestrator rows of the signer policy (SGN-1 step 3):
 * a lot session, a station and an agent label are told the runnable line a person signs with, before any review is read
 * and before the need is judged, with no design line written; a placeholder is refused; a person and the orchestrator
 * pass.
 */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import { design, designLinesOf, designLot, saveReadyVerdict } from '../../test/design-workspace.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignLot } from '../../test/design-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A lot with its design recorded and no saved review: an approval read past the signer would ask for one. */
function unreviewedLot(): DesignLot {
	const lot = designLot()
	const recorded = design({ lot, words: ['--from', lot.designFile] })
	if (recorded.exitCode !== 0) throw new Error(recorded.output)
	return lot
}

/** A lot with its design recorded and a READY review beside it. */
function reviewedLot(): DesignLot {
	const lot = unreviewedLot()
	saveReadyVerdict({ designFile: lot.designFile })
	return lot
}

/** A lot with no design recorded and a need for one. */
function declaredLot(): DesignLot {
	return designLot({ declared: true })
}

/** A lot that needs no design and records none: a waiver read past the signer would say so. */
function needlessLot(): DesignLot {
	return designLot()
}

function approveWords(by: string): string[] {
	return ['--approve', '--by', by]
}

function waiveWords(reason: Reason) {
	return function words(by: string): string[] {
		return ['--waive', '--by', by, '--reason', reason.value]
	}
}

function fromMain(lot: DesignLot): string {
	return lot.cwd
}

/** A linked worktree of the same repository that is not the lot's. */
function fromOtherWorktree(lot: DesignLot): string {
	const path = join(temporaryFolder('signer-other-'), 'other')
	git({ root: lot.cwd, args: ['worktree', 'add', '-q', '-b', 'other', path] })
	return realpathSync(path)
}

type Expected = { main: string; name: string }

/** A reason and the one shell word the refusal's line writes it as. */
type Reason = { value: string; quoted: string }

const SPACED: Reason = { value: 'late fixes checked', quoted: "'late fixes checked'" }
const APOSTROPHE: Reason = {
	value: "person's late fixes checked",
	quoted: "'person'\\''s late fixes checked'",
}

type Row = {
	title: string
	by: string
	lotOf: () => DesignLot
	cwdOf: (lot: DesignLot) => string
	words: (by: string) => string[]
	exitCode: number
	output: (expected: Expected) => unknown
	written: { kind: string; by: string }[]
}

/** The refusal of a lot session, a station or an agent label, its line ending with `tail`. */
function sessionOf(params: { by: string; tail: string }) {
	return function refusal({ main, name }: Expected): string {
		return `lot design: refused: --by ${params.by} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot design ${name} ${params.tail}`
	}
}

function placeholderOutput(): string {
	return 'lot design: refused: --by <your name> is a placeholder, not a name: sign with your own name'
}

/** A refused approval on the lot of `lotOf`. */
function approveRefused(params: { title: string; by: string; lotOf: Row['lotOf'] }): Row {
	return {
		...params,
		cwdOf: fromMain,
		words: approveWords,
		exitCode: 2,
		output: sessionOf({ by: params.by, tail: '--approve --by <person>' }),
		written: [],
	}
}

/** A refused waiver on the lot of `lotOf`. */
function waiveRefused(params: {
	title: string
	by: string
	lotOf: Row['lotOf']
	reason?: Reason
}): Row {
	const { reason = SPACED, ...row } = params
	return {
		...row,
		cwdOf: fromMain,
		words: waiveWords(reason),
		exitCode: 2,
		output: sessionOf({ by: row.by, tail: `--waive --by <person> --reason ${reason.quoted}` }),
		written: [],
	}
}

/** A passing approval or waiver: one line of `kind` signed `by`. */
function signed(params: {
	title: string
	by: string
	kind: 'approved' | 'waived'
	lotOf: Row['lotOf']
	words: Row['words']
}): Row {
	const { kind, ...row } = params
	return {
		...row,
		cwdOf: fromMain,
		exitCode: 0,
		output: ({ name }) => expect.stringContaining(`lot design: ${name} ${kind}`),
		written: [{ kind, by: row.by }],
	}
}

const PLACEHOLDER = '<your name>'

const ROWS: Row[] = [
	approveRefused({ title: 'approve, no review saved', by: 'lot-session', lotOf: unreviewedLot }),
	approveRefused({ title: 'approve, no review saved', by: 'test-writer', lotOf: unreviewedLot }),
	approveRefused({ title: 'approve, no review saved', by: 'claude', lotOf: unreviewedLot }),
	approveRefused({ title: 'approve, nothing recorded', by: 'lot-session', lotOf: declaredLot }),
	approveRefused({ title: 'approve, a READY review', by: 'lot-session', lotOf: reviewedLot }),
	approveRefused({
		title: 'approve, a READY review',
		by: 'independent-reviewer',
		lotOf: reviewedLot,
	}),
	{
		title: 'approve, a READY review',
		by: PLACEHOLDER,
		lotOf: reviewedLot,
		cwdOf: fromMain,
		words: approveWords,
		exitCode: 2,
		output: placeholderOutput,
		written: [],
	},
	waiveRefused({ title: 'waive, a design needed', by: 'lot-session', lotOf: declaredLot }),
	waiveRefused({ title: 'waive, a design needed', by: 'test-writer', lotOf: declaredLot }),
	waiveRefused({
		title: 'waive, a design needed',
		by: 'claude',
		lotOf: declaredLot,
		reason: APOSTROPHE,
	}),
	waiveRefused({ title: 'waive, a design needed', by: 'independent-reviewer', lotOf: declaredLot }),
	{
		...waiveRefused({
			title: 'waive, a design needed, from another worktree',
			by: 'lot-session',
			lotOf: declaredLot,
		}),
		cwdOf: fromOtherWorktree,
	},
	waiveRefused({ title: 'waive, no design needed', by: 'lot-session', lotOf: needlessLot }),
	{
		title: 'waive, a design needed',
		by: PLACEHOLDER,
		lotOf: declaredLot,
		cwdOf: fromMain,
		words: waiveWords(SPACED),
		exitCode: 2,
		output: placeholderOutput,
		written: [],
	},
	signed({
		title: 'approve',
		by: 'michelguerin',
		kind: 'approved',
		lotOf: reviewedLot,
		words: approveWords,
	}),
	signed({
		title: 'approve',
		by: 'orchestrator',
		kind: 'approved',
		lotOf: reviewedLot,
		words: approveWords,
	}),
	signed({
		title: 'waive',
		by: 'michelguerin',
		kind: 'waived',
		lotOf: declaredLot,
		words: waiveWords(SPACED),
	}),
	signed({
		title: 'waive',
		by: 'orchestrator',
		kind: 'waived',
		lotOf: declaredLot,
		words: waiveWords(SPACED),
	}),
]

describe('lot design --by is a person or the orchestrator', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$title --by $by', ({ by, lotOf, cwdOf, words, exitCode, output, written }) => {
		const lot = lotOf()
		const main = realpathSync(lot.cwd)
		const before = designLinesOf(lot).length

		const result = design({ lot, words: words(by), cwd: cwdOf(lot) })

		expect({
			exitCode: result.exitCode,
			output: result.output,
			written: (designLinesOf(lot).slice(before) as { kind: string; by: string }[]).map((line) => ({
				kind: line.kind,
				by: line.by,
			})),
		}).toEqual({ exitCode, output: output({ main, name: lot.name }), written })
	})
})
