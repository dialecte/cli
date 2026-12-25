/**
 * The `lot brief` path-move fixtures (SCE-1): a store lot whose worktree holds one commit, its commit entries as given,
 * and a move run as a person runs it: a new brief holding new entries, signed, from a place of the repository.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runLot } from '../src/commands/lot.ts'
import { MOVE_REASON, PERSON } from './lot-brief-move.constants.ts'
import { LOT_NAME } from './lot-describe.constants.ts'
import { changeRequestLot } from './lot-describe.ts'
import { git, temporaryFolder } from './scratch-repository.ts'

import type { BriefLot } from '../src/lib/store/brief.types.ts'
import type { MoveLotFixture, MoveOutcome, MovePlace } from './lot-brief-move.types.ts'
import type { ChangeRequestLot } from './lot-describe.types.ts'

/**
 * A started lot on `main` whose worktree commits `src/x.ts` and the fixture's files, its brief holding the fixture's
 * entries and start scope, then `added` added to its scope by a person (`lot scope --add`).
 */
export function movableLot(fixture: MoveLotFixture): ChangeRequestLot {
	const lot = changeRequestLot({
		lotFiles: fixture.files,
		brief: { lots: fixture.stored, scope: fixture.scope },
	})
	runLot({
		cwd: lot.workspace.repository,
		argv: ['scope', LOT_NAME, '--add', fixture.added, '--by', PERSON, '--reason', MOVE_REASON],
	})
	return lot
}

/** The commit entries of the lot's stored brief. */
export function storedLotsOf(lot: ChangeRequestLot): BriefLot[] {
	const brief = JSON.parse(readFileSync(join(lot.lotFolder, 'brief.json'), 'utf8')) as {
		lots: BriefLot[]
	}
	return brief.lots
}

/**
 * `lot brief <lot> --from <the stored brief with lots> --by <by> --reason`, run from `place` (the main checkout when
 * left out); its exit code and output lines, and the stored entries read after it.
 */
export function moveOutcomeOf(params: {
	lot: ChangeRequestLot
	lots: BriefLot[]
	by?: string
	place?: MovePlace
}): MoveOutcome {
	const { lot } = params
	const stored = JSON.parse(readFileSync(join(lot.lotFolder, 'brief.json'), 'utf8')) as Record<
		string,
		unknown
	>
	const from = join(temporaryFolder('dialecte-moved-brief-'), 'brief.json')
	writeFileSync(from, `${JSON.stringify({ ...stored, lots: params.lots }, null, 2)}\n`)
	const result = runLot({
		cwd: placeOf({ lot, place: params.place ?? 'main' }),
		argv: ['brief', LOT_NAME, '--from', from, '--by', params.by ?? PERSON, '--reason', MOVE_REASON],
	})
	return { exitCode: result.exitCode, lines: result.output.split('\n'), lots: storedLotsOf(lot) }
}

/** The folder a move runs from: the main checkout, the lot's worktree, or a second worktree of the repository. */
function placeOf(params: { lot: ChangeRequestLot; place: MovePlace }): string {
	const { lot, place } = params
	if (place === 'main') return lot.workspace.repository
	if (place === 'own-worktree') return lot.worktree
	const other = join(lot.workspace.workspace, '.worktrees', 'other-lot')
	git({
		root: lot.workspace.repository,
		args: ['worktree', 'add', '-q', '-b', 'feat/other', other, 'main'],
	})
	return other
}

/** The lot's worktree no longer reads as git: its `.git` file removed, so any git read in it fails. */
export function unreadWorktreeOf(lot: ChangeRequestLot): void {
	rmSync(join(lot.worktree, '.git'), { force: true })
}

/** The lot's worktree on an unborn branch: its HEAD names no commit, so its committed paths do not read. */
export function unbornHeadOf(lot: ChangeRequestLot): void {
	git({ root: lot.worktree, args: ['symbolic-ref', 'HEAD', 'refs/heads/unborn'] })
}

/** The lot's `scope-changes.jsonl` holding a line that does not read: its effective scope is unknown. */
export function unreadScopeOf(lot: ChangeRequestLot): void {
	writeFileSync(join(lot.lotFolder, 'scope-changes.jsonl'), 'not json\n')
}

/**
 * A `lot brief` refusal: one line, `lot brief: ... : nothing written`, holding every word of `words` (a path, an entry
 * as `entry <n>`, a signer...).
 */
export function refusalNaming(params: { words: string[] }): RegExp {
	const lookaheads = params.words.map((word) => `(?=.*${escapedOf(word)})`).join('')
	return new RegExp(`^${lookaheads}lot brief: .+: nothing written$`)
}

/** The `lot brief` written line of a move signed by `by`: the lot, the changed fields, the signer. */
export function rewrittenBy(params: { by: string }): RegExp {
	return new RegExp(
		`^lot brief: ${escapedOf(LOT_NAME)} rewritten \\(.+\\) by ${escapedOf(params.by)}$`,
	)
}

function escapedOf(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
