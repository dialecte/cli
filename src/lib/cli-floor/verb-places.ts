import { basename, join } from 'node:path'

import { COMMAND_MAP } from '../command-map/command-map.constants.ts'
import { END_OF_OPTIONS } from '../command-map/verb-options.constants.ts'
import { verbOptionsOf } from '../command-map/verb-options.ts'
import { MONEY_ARITY, MONEY_OPTION } from '../events/station-event.constants.ts'
import { isPresent } from '../file-system.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import { lotsOfFeature } from '../store/feature-lots.ts'
import { readIdentity } from '../store/identity.ts'
import { lotRefusalExit } from '../store/lot-exits.ts'
import { resolveLot } from '../store/resolve-lot.ts'
import { SIGNER_POLICY } from '../store/signer-policy.constants.ts'
import { signerFormOf } from '../store/signer-policy.ts'
import { LOT_SESSION_SIGNER, PERSON_PLACEHOLDER } from '../store/signer-rules.constants.ts'
import {
	isLotWorkplace,
	mainCheckoutPlaceOf,
	ownWorktreeRefusal,
	signerKindOf,
	signerRefusalOf,
} from '../store/signer-rules.ts'
import { BY_OPTION } from '../store/store.constants.ts'
import {
	BARE_VERB_TEXTS,
	DESIGN_VERB,
	FEATURE_FLAG,
	FLAG_PREFIX,
	FORM_WORD_POSITIONS,
	GUARDED_SIGNER_POLICIES,
	JSON_FLAG,
	NAMELESS_VERBS,
	OUTSIDE_COMMANDS,
	PLACE_REFUSALS,
	SIGNER_PLACES,
	VERB_CHECKED_SIGNER_FORMS,
	VERB_PLACES,
} from './verb-places.constants.ts'

import type { CommandResult } from '../command-result.types.ts'
import type { VerbPlaceRow, VerbWords } from './verb-places.types.ts'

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
	return lotRefusalExit({ lines: [line], json: wordsOf({ argv }).options.includes(JSON_FLAG) })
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

/** Whether the row's form is in the words: a flag among the options, a decide state or station step as a positional. */
function formMatches(params: { row: VerbPlaceRow; argv: readonly string[] }): boolean {
	const { row, argv } = params
	const { form } = row
	if (form === undefined) return true
	const read = wordsOf({ argv })
	// `close --feature` is the verb's own run wherever the flag sits, `--` included
	if (form === FEATURE_FLAG) return argv.some(isFeatureWord)
	if (form.startsWith(FLAG_PREFIX)) return read.options.includes(form)
	const position = FORM_WORD_POSITIONS[row.verb]
	return position !== undefined && read.positionals[position]?.word === form
}

/** The one line a wrong signer or place is refused with; undefined when the verb may run. */
function refusalLineOf(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): string | undefined {
	const { row, argv } = params
	// the signer first: no place line carries a --by its own verb would refuse
	const signerLine = signerLineOf(params)
	if (signerLine !== undefined) return signerLine
	if (row.place === 'main') return mainLineOf(params)
	const signer = SIGNER_PLACES.includes(row.place)
	// a signer row's verb requires --by: with none it is a usage error the verb answers, never a place refusal
	if (signer && wordsOf({ argv }).by === undefined) return undefined
	if (row.place === 'workplace' || (signer && !isPersonSigner({ argv })))
		return workplaceLineOf(params)
	if (row.place === 'outside' || signer) return outsideLineOf(params)
	return undefined
}

/**
 * The refusal of a lot session, a station or an agent label signing a form a person or the orchestrator signs, in
 * every place; undefined for any other signer or form.
 */
function signerLineOf(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): string | undefined {
	const { cwd, argv, row } = params
	const { by } = wordsOf({ argv })
	const form = signerFormOf({ command: row.command, argv })
	if (by === undefined || form === undefined || signerKindOf({ by }) !== 'session') return undefined
	if (VERB_CHECKED_SIGNER_FORMS.includes(form)) return undefined
	if (!GUARDED_SIGNER_POLICIES.includes(SIGNER_POLICY[form])) return undefined
	const lotFolder = lotOf(params)
	return signerRefusalOf({
		form,
		verb: `${row.command} ${row.verb}`,
		by,
		cwd,
		lotFolder,
		line: { words: [row.command, ...argv], cwd, lotFolder },
	})
}

/** Whether `--by` names someone other than the lot's own session: the signer rows then run outside the workplace. */
function isPersonSigner(params: { argv: readonly string[] }): boolean {
	const { by } = wordsOf(params)
	return by !== undefined && by.trim().toLowerCase() !== LOT_SESSION_SIGNER
}

/** The lot folder the words name: undefined for no word, an unknown word, a folder that is no lot, an ambiguous index. */
function lotOf(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): string | undefined {
	const word = lotWordOf({ argv: params.argv })?.word
	if (word === undefined || NAMELESS_VERBS.includes(params.row.verb)) return undefined
	if (params.row.form === FEATURE_FLAG) return undefined
	const resolved = resolveLot({ argument: word, cwd: params.cwd, mode: 'write' })
	return 'lot' in resolved ? resolved.lot : undefined
}

/** The lot word: the first positional of the verb's words, wherever it sits among the options. */
function lotWordOf(params: {
	argv: readonly string[]
}): { index: number; word: string } | undefined {
	return wordsOf(params).positionals[0]
}

/**
 * The words after `lot` as the verb reads them: its positionals (their place in `argv` and the word) past the options
 * and the values of its value options, `--` ending the options (every word after it positional), the options before
 * it, and the value of the last `--by` (what the verb records).
 */
function wordsOf(params: { argv: readonly string[] }): VerbWords {
	const { argv } = params
	const [verb] = argv
	const valueOptions = verbOptionsOf({
		name: 'lot',
		usage: COMMAND_MAP.lot.usage,
		accepted: [verb],
	}).valueOptions
	const read: VerbWords = { positionals: [], options: [], by: undefined }
	for (let index = 1; index < argv.length; index++) {
		const word = argv[index]
		if (word === END_OF_OPTIONS) {
			for (let rest = index + 1; rest < argv.length; rest++)
				read.positionals.push({ index: rest, word: argv[rest] })
			break
		}
		if (!word.startsWith(FLAG_PREFIX)) {
			read.positionals.push({ index, word })
			continue
		}
		read.options.push(word)
		if (!valueOptions.includes(word.slice(FLAG_PREFIX.length))) continue
		if (word === BY_OPTION) read.by = argv[index + 1]
		// `--money` takes two words (amount, currency), as the verb reads it
		index += word === MONEY_OPTION ? MONEY_ARITY : 1
	}
	return read
}

/** The verb as a refusal names it: its form too, but for the verbs whose form is a step of their own walk. */
function verbTextOf(params: { row: VerbPlaceRow }): string {
	const { verb, form } = params.row
	return form === undefined || BARE_VERB_TEXTS.includes(verb) ? verb : `${verb} ${form}`
}

/** The words after `lot` as the line to run reads them: the lot word by the lot's full name, each as a shell takes it. */
function lineWordsOf(params: { argv: readonly string[]; lotFolder?: string }): string {
	const lotIndex = lotWordOf({ argv: params.argv })?.index
	return params.argv
		.map((word, index) =>
			shellWord(
				params.lotFolder !== undefined && index === lotIndex ? basename(params.lotFolder) : word,
			),
		)
		.join(' ')
}

/** The line to run of a signed `fixed` typed with no `--by`: a person's signature is put on it. */
function signedWordsOf(params: {
	argv: readonly string[]
	lotFolder: string
	row: VerbPlaceRow
}): string {
	const words = lineWordsOf(params)
	const unsigned =
		params.row.verb === 'decide' && params.row.form === 'fixed' && wordsOf(params).by === undefined
	return unsigned ? `${words} ${BY_OPTION} ${PERSON_PLACEHOLDER}` : words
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
		values: { ...values, words: lineWordsOf({ argv, lotFolder }) },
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
				words: signedWordsOf({ argv, lotFolder, row }),
			},
		})
	}
	// only the verbs that name no lot are judged on the cwd's own repository: an unresolved lot word is the verb's to answer
	if (!NAMELESS_VERBS.includes(row.verb) && row.form !== FEATURE_FLAG) return undefined
	const place = namelessMainPlaceOf({ cwd, argv, row })
	if (place === undefined || place.here) return undefined
	return fillMessage({
		template: PLACE_REFUSALS.mainNoLot,
		values: { verb, main: shellWord(place.main), words: lineWordsOf({ argv }) },
	})
}

/** The main checkout a verb that names no lot is judged against: its own repository's, or the feature's repository's. */
function namelessMainPlaceOf(params: {
	cwd: string
	argv: readonly string[]
	row: VerbPlaceRow
}): ReturnType<typeof mainCheckoutPlaceOf> {
	const { cwd, argv, row } = params
	if (row.verb !== 'close') return mainCheckoutPlaceOf({ cwd })
	const inGit = mainCheckoutPlaceOf({ cwd })
	if (inGit !== undefined) return inGit
	const feature = featureOf({ argv })
	if (feature === undefined) return undefined
	const lots = lotsOfFeature({ feature, cwd })
	const repositories = new Set(lots.map((lotFolder) => readIdentity({ lotFolder })?.repository))
	if (lots.length === 0 || repositories.size !== 1 || repositories.has(undefined)) return undefined
	return mainCheckoutPlaceOf({ cwd, lotFolder: lots[0] })
}

/** Whether a word is the feature flag, alone or with its value (`--feature=f`), as `lot close` reads it. */
function isFeatureWord(word: string): boolean {
	return word === FEATURE_FLAG || word.startsWith(`${FEATURE_FLAG}=`)
}

/** The feature `lot close --feature` names: the word after the flag, anywhere on the line; undefined for none. */
function featureOf(params: { argv: readonly string[] }): string | undefined {
	return params.argv[params.argv.indexOf(FEATURE_FLAG) + 1]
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
