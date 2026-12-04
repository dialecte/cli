import { basename, join } from 'node:path'

import { isPresent } from '../file-system.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import { lotsOfFeature } from '../store/feature-lots.ts'
import { readIdentity } from '../store/identity.ts'
import { lotRefusalExit } from '../store/lot-exits.ts'
import { resolveLot } from '../store/resolve-lot.ts'
import { LOT_SESSION_SIGNER } from '../store/signer-rules.constants.ts'
import { isLotWorkplace, mainCheckoutPlaceOf, ownWorktreeRefusal } from '../store/signer-rules.ts'
import { BY_OPTION } from '../store/store.constants.ts'
import {
	BARE_VERB_TEXTS,
	DESIGN_VERB,
	FEATURE_FLAG,
	FLAG_PREFIX,
	FORM_WORD_POSITIONS,
	JSON_FLAG,
	NAMELESS_VERBS,
	OUTSIDE_COMMANDS,
	PLACE_REFUSALS,
	VERB_PLACES,
} from './verb-places.constants.ts'

import type { CommandResult } from '../command-result.types.ts'
import type { VerbPlaceRow } from './verb-places.types.ts'

/** The row of `VERB_PLACES` the words after `lot` select; undefined for no verb or an unknown one. */
export function verbPlaceOf(params: { argv: readonly string[] }): VerbPlaceRow | undefined {
	const { argv } = params
	const [verb] = argv
	if (verb === undefined) return undefined
	const rows: readonly VerbPlaceRow[] = VERB_PLACES
	return rows.find(
		(row) => row.verb === verb && (row.form === undefined || formMatches({ row, argv })),
	)
}

/** The refusal of a lot verb run from a place its row does not allow; undefined when the verb may run. */
export function placeRefusalOf(params: {
	cwd: string
	argv: readonly string[]
}): CommandResult | undefined {
	const { cwd, argv } = params
	const row = verbPlaceOf({ argv })
	if (row === undefined || row.checkedBy === 'verb') return undefined
	const line = refusalLineOf({ cwd, argv, row })
	if (line === undefined) return undefined
	return lotRefusalExit({ lines: [line], json: argv.includes(JSON_FLAG) })
}

/**
 * Whether the cli's global orchestrator check steps aside for these words: the row answers a wrong signer with its
 * own route, or its place is one the guard refuses with a line that works from where the person is.
 */
export function globalSignerCheckSkipped(params: {
	command: string
	cwd: string
	argv: readonly string[]
}): boolean {
	const { command, cwd, argv } = params
	if (command !== 'lot') return false
	const row = verbPlaceOf({ argv })
	if (row === undefined) return false
	if (row.signerRoute) return true
	if (row.place !== 'main' && row.place !== 'outside') return false
	return placeRefusalOf({ cwd, argv }) !== undefined
}

/** Whether the row's form is in the words: a flag as a word, a decide state or station step at its position. */
function formMatches(params: { row: VerbPlaceRow; argv: readonly string[] }): boolean {
	const { row, argv } = params
	const { form } = row
	if (form === undefined) return true
	if (form.startsWith(FLAG_PREFIX)) return argv.slice(1).includes(form)
	return argv[FORM_WORD_POSITIONS[row.verb]] === form
}

/** The one line a wrong place is refused with; undefined when the verb may run. */
function refusalLineOf(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): string | undefined {
	const { row, argv } = params
	if (row.place === 'main') return mainLineOf(params)
	// a signer row's verb requires --by: with none it is a usage error the verb answers, never a place refusal
	if (row.place === 'signer' && signerOf({ argv }) === undefined) return undefined
	if (row.place === 'workplace' || (row.place === 'signer' && !isPersonSigner({ argv })))
		return workplaceLineOf(params)
	if (row.place === 'outside' || row.place === 'signer') return outsideLineOf(params)
	return undefined
}

/** The value of `--by` in the words; undefined when it is absent or has no value. */
function signerOf(params: { argv: readonly string[] }): string | undefined {
	const index = params.argv.indexOf(BY_OPTION)
	return index < 0 ? undefined : params.argv[index + 1]
}

/** Whether `--by` names someone other than the lot's own session: the signer rows then run outside the workplace. */
function isPersonSigner(params: { argv: readonly string[] }): boolean {
	const by = signerOf(params)
	return by !== undefined && by.trim().toLowerCase() !== LOT_SESSION_SIGNER
}

/** The lot folder the words name: undefined for no word, an unknown word, a folder that is no lot, an ambiguous index. */
function lotOf(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): string | undefined {
	const word = params.argv[1]
	if (word === undefined || word.startsWith(FLAG_PREFIX)) return undefined
	if (NAMELESS_VERBS.includes(params.row.verb)) return undefined
	const resolved = resolveLot({ argument: word, cwd: params.cwd, mode: 'write' })
	return 'lot' in resolved ? resolved.lot : undefined
}

/** The verb as a refusal names it: its form too, but for the verbs whose form is a step of their own walk. */
function verbTextOf(params: { row: VerbPlaceRow }): string {
	const { verb, form } = params.row
	return form === undefined || BARE_VERB_TEXTS.includes(verb) ? verb : `${verb} ${form}`
}

/** The words after `lot` as the line to run reads them: the lot word by the lot's full name, each as a shell takes it. */
function wordsOf(params: { argv: readonly string[]; lotFolder?: string }): string {
	return params.argv
		.map((word, index) =>
			shellWord(params.lotFolder !== undefined && index === 1 ? basename(params.lotFolder) : word),
		)
		.join(' ')
}

/** The refusal of a verb that writes into the lot's worktree, run from anywhere else. */
function workplaceLineOf(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): string | undefined {
	const { cwd, argv, row } = params
	const lotFolder = lotOf(params)
	if (lotFolder === undefined || isLotWorkplace({ cwd, lotFolder })) return undefined
	const identity = readIdentity({ lotFolder })
	// a simulated lot, or one with no worktree recorded, has no workplace
	if (identity === undefined || identity.simulated || typeof identity.worktree !== 'string')
		return undefined
	const values = {
		verb: verbTextOf({ row }),
		lot: basename(lotFolder),
		worktree: shellWord(identity.worktree),
	}
	if (!isPresent(join(identity.worktree, '.git')))
		return fillMessage({ template: PLACE_REFUSALS.gone, values })
	return fillMessage({
		template: PLACE_REFUSALS.workplace,
		values: { ...values, words: wordsOf({ argv, lotFolder }) },
	})
}

/** The refusal of a verb that runs from the main checkout of the lot's repository, run from anywhere else. */
function mainLineOf(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): string | undefined {
	const { cwd, argv, row } = params
	const verb = verbTextOf({ row })
	const lotFolder = lotOf(params)
	if (lotFolder !== undefined) {
		const place = mainCheckoutPlaceOf({ cwd, lotFolder })
		if (place === undefined || place.here) return undefined
		return fillMessage({
			template: PLACE_REFUSALS.main,
			values: {
				verb,
				lot: basename(lotFolder),
				main: shellWord(place.main),
				words: wordsOf({ argv, lotFolder }),
			},
		})
	}
	if (row.verb === 'close' && row.form !== FEATURE_FLAG) return undefined
	const place = nameless({ cwd, argv, row })
	if (place === undefined || place.here) return undefined
	return fillMessage({
		template: PLACE_REFUSALS.mainNoLot,
		values: { verb, main: shellWord(place.main), words: wordsOf({ argv }) },
	})
}

/** The main checkout a verb that names no lot is judged against: its own repository's, or the feature's repository's. */
function nameless(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): ReturnType<typeof mainCheckoutPlaceOf> {
	const { cwd, argv, row } = params
	if (row.verb !== 'close') return mainCheckoutPlaceOf({ cwd })
	const inGit = mainCheckoutPlaceOf({ cwd })
	if (inGit !== undefined) return inGit
	const feature = argv[argv.indexOf(FEATURE_FLAG) + 1]
	if (feature === undefined) return undefined
	const lots = lotsOfFeature({ feature, cwd })
	const repositories = new Set(lots.map((lotFolder) => readIdentity({ lotFolder })?.repository))
	if (lots.length === 0 || repositories.size !== 1 || repositories.has(undefined)) return undefined
	return mainCheckoutPlaceOf({ cwd, lotFolder: lots[0] })
}

/** The refusal of a verb that releases what a person decided, run from the lot's own workplace: today's text. */
function outsideLineOf(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): string | undefined {
	const { cwd, row } = params
	const lotFolder = lotOf(params)
	if (lotFolder === undefined) return undefined
	const command =
		row.verb === DESIGN_VERB && row.form !== undefined
			? fillMessage({
					template: OUTSIDE_COMMANDS.design,
					values: { form: row.form.slice(FLAG_PREFIX.length) },
				})
			: fillMessage({ template: OUTSIDE_COMMANDS.verb, values: { verb: row.verb } })
	return ownWorktreeRefusal({ lotFolder, cwd, command })
}
