import type { SignerForm, SignerPolicy } from '../store/signer-policy.types.ts'
import type { VerbPlace, VerbPlaceRow } from './verb-places.types.ts'

/**
 * Every verb form of `dialecte lot` and the place it runs from; the guard, the cli's signer check and the docs read
 * it. Rows of one verb are tried in order: a form's row before the verb's plain one.
 */
export const VERB_PLACES = [
	{
		command: 'lot',
		verb: 'station',
		form: 'skip',
		place: 'main',
		checkedBy: 'verb',
		signerRoute: true,
	},
	{ command: 'lot', verb: 'station', form: 'start', place: 'workplace' },
	{ command: 'lot', verb: 'station', form: 'end', place: 'workplace' },
	{ command: 'lot', verb: 'station', form: '--from', place: 'workplace' },
	{ command: 'lot', verb: 'finding', place: 'workplace' },
	{ command: 'lot', verb: 'renew', place: 'workplace' },
	{ command: 'lot', verb: 'standard', place: 'workplace' },
	{ command: 'lot', verb: 'decide', form: 'open', place: 'workplace' },
	{ command: 'lot', verb: 'decide', form: 'fix-to-verify', place: 'workplace' },
	{ command: 'lot', verb: 'decide', form: 'fixed', place: 'main' },
	{ command: 'lot', verb: 'decide', form: 'accepted', place: 'main' },
	{ command: 'lot', verb: 'decide', form: 'logged', place: 'main' },
	{ command: 'lot', verb: 'delta', form: '--worktree', place: 'workplace' },
	{ command: 'lot', verb: 'delta', place: 'anywhere' },
	{ command: 'lot', verb: 'review', form: '--comments', place: 'workplace' },
	{ command: 'lot', verb: 'review', place: 'anywhere' },
	{ command: 'lot', verb: 'land', place: 'workplace' },
	{ command: 'lot', verb: 'approve', place: 'main' },
	{ command: 'lot', verb: 'verify', place: 'main' },
	{ command: 'lot', verb: 'close', form: '--feature', place: 'main' },
	{ command: 'lot', verb: 'close', place: 'main' },
	{ command: 'lot', verb: 'prune', place: 'main' },
	{
		command: 'lot',
		verb: 'snapshot',
		form: '--beyond-cap',
		place: 'main',
		checkedBy: 'verb',
		signerRoute: true,
	},
	{ command: 'lot', verb: 'snapshot', place: 'anywhere' },
	{
		command: 'lot',
		verb: 'accept',
		form: '--by',
		place: 'main',
		checkedBy: 'verb',
		signerRoute: true,
	},
	{ command: 'lot', verb: 'accept', place: 'anywhere', checkedBy: 'verb' },
	{ command: 'lot', verb: 'risk', form: '--effort', place: 'anywhere', checkedBy: 'verb' },
	{ command: 'lot', verb: 'risk', form: '--class', place: 'anywhere', checkedBy: 'verb' },
	{ command: 'lot', verb: 'risk', place: 'anywhere' },
	{ command: 'lot', verb: 'design', form: '--approve', place: 'outside' },
	{ command: 'lot', verb: 'design', form: '--waive', place: 'outside' },
	{ command: 'lot', verb: 'design', place: 'anywhere' },
	{ command: 'lot', verb: 'unkeep', place: 'outside' },
	{ command: 'lot', verb: 'answer', place: 'outside' },
	{ command: 'lot', verb: 'scope', form: '--add', place: 'main' },
	{ command: 'lot', verb: 'scope', place: 'signer' },
	{
		command: 'lot',
		verb: 'settings',
		form: '--repin',
		place: 'main',
		checkedBy: 'verb',
		signerRoute: true,
	},
	{ command: 'lot', verb: 'settings', place: 'anywhere' },
	{ command: 'lot', verb: 'brief', place: 'signerOrMain' },
	{ command: 'lot', verb: 'choice', place: 'signer' },
	{ command: 'lot', verb: 'start', place: 'anywhere' },
	{ command: 'lot', verb: 'stop', place: 'anywhere' },
	{ command: 'lot', verb: 'keep', place: 'anywhere' },
	{ command: 'lot', verb: 'describe', place: 'anywhere' },
	{ command: 'lot', verb: 'recap', place: 'anywhere' },
	{ command: 'lot', verb: 'status', place: 'anywhere' },
	{ command: 'lot', verb: 'session', place: 'anywhere' },
	{ command: 'lot', verb: 'report', place: 'anywhere' },
	{ command: 'lot', verb: 'stats', place: 'anywhere' },
	{ command: 'lot', verb: 'prime', place: 'anywhere' },
	{ command: 'lot', verb: 'result', place: 'anywhere' },
	{ command: 'lot', verb: 'wait', place: 'anywhere' },
	{ command: 'lot', verb: 'forecast', place: 'anywhere' },
	{ command: 'lot', verb: 'export', place: 'anywhere' },
	{ command: 'lot', verb: 'exempt', place: 'anywhere', checkedBy: 'verb' },
	{ command: 'lot', verb: 'revised', place: 'anywhere', checkedBy: 'verb' },
	{
		command: 'lot',
		verb: 'gone',
		form: '--by',
		place: 'main',
		checkedBy: 'verb',
		signerRoute: true,
	},
	{ command: 'lot', verb: 'gone', place: 'anywhere', checkedBy: 'verb' },
	{
		command: 'lot',
		verb: 'voided',
		form: '--by',
		place: 'main',
		checkedBy: 'verb',
		signerRoute: true,
	},
	{ command: 'lot', verb: 'voided', place: 'anywhere', checkedBy: 'verb' },
	{ command: 'lot', verb: 'moved', place: 'anywhere', checkedBy: 'verb' },
	{ command: 'lot', verb: 'mutation', place: 'anywhere', checkedBy: 'verb' },
] as const satisfies readonly VerbPlaceRow[]

/**
 * The places the guard judges as a signer row: `--by` required, the lot's session in its workplace, anyone else outside
 * it; a `signerOrMain` verb's own main-checkout rule is the verb's to check.
 */
export const SIGNER_PLACES: readonly VerbPlace[] = ['signer', 'signerOrMain']

/** The policies under which the guard refuses a lot session or a station before it prints any place line. */
export const GUARDED_SIGNER_POLICIES: readonly SignerPolicy[] = [
	'person-or-orchestrator',
	'person-orchestrator-or-independent',
]

/**
 * The forms the guard never refuses by signer: they are known only once the verb has read the effort or the class, so
 * the verb checks them.
 */
export const VERB_CHECKED_SIGNER_FORMS: readonly SignerForm[] = ['start.effort-below', 'risk.below']

/** The verbs whose form is a positional word, and which positional it is (the lot word is the first, 0). */
export const FORM_WORD_POSITIONS: Readonly<Record<string, number | undefined>> = {
	station: 1,
	decide: 2,
}

/** The verbs whose refusals name the verb alone, never its form (the form is a step of the verb's own walk). */
export const BARE_VERB_TEXTS: readonly string[] = ['station']

/** The verbs that name no lot, whatever their words: their words are flags and their values. */
export const NAMELESS_VERBS: readonly string[] = ['prune', 'stats']

/** The flag that asks for JSON: a refusal then answers `{ error, next: null }`. */
export const JSON_FLAG = '--json'

/** The flag whose value names the feature `lot close --feature` closes. */
export const FEATURE_FLAG = '--feature'

/** The prefix of a flag. */
export const FLAG_PREFIX = '--'

/** The refusals of the guard: `{verb}` the verb (and its form), `{lot}`, `{worktree}`, `{main}`, `{words}` the line to run. */
export const PLACE_REFUSALS = {
	workplace:
		'lot {verb} writes into lot {lot}: run it in its worktree: cd {worktree} && npx --no-install dialecte lot {words}',
	gone: 'lot {verb} writes into lot {lot}, whose worktree {worktree} is gone: nothing to run it in',
	main: "lot {verb} runs from the main checkout of lot {lot}'s repository: cd {main} && npx --no-install dialecte lot {words}",
	mainNoLot:
		'lot {verb} runs from the main checkout: cd {main} && npx --no-install dialecte lot {words}',
} as const

/** The words an `outside` refusal starts with: `lot design: approve` for the design forms, `lot <verb>` otherwise. */
export const OUTSIDE_COMMANDS = {
	design: 'lot design: {form}',
	verb: 'lot {verb}',
} as const

/** The verb of `OUTSIDE_COMMANDS.design`. */
export const DESIGN_VERB = 'design'
