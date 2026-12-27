import { STATION_NAMES } from './next-station.constants.ts'

/**
 * The orchestrator as a signer: the approver the cli's own lots take (its independent critic), recorded as this one word
 * in any casing and spacing.
 */
export const ORCHESTRATOR_SIGNER = 'orchestrator'

/**
 * The refusal of a verb that releases or approves what a person decided, run from the lot's own worktree or one of its
 * review throwaways: `{command}` the verb's own words (`lot design: approve`, `lot unkeep`).
 */
export const OWN_WORKTREE_REFUSAL =
	"{command} from the main checkout, not the lot's worktree; nothing written"

/** The signer a lot's own session signs as, from its workplace. */
export const LOT_SESSION_SIGNER = 'lot-session'

/**
 * The refusal of `--by orchestrator` from a lot's workplace (SAFE 3.5) on a form a lot signs (an `any` form):
 * `{lot}` the lot's name, `{signer}` the signer a lot signs as.
 */
export const WORKPLACE_SIGNER_REFUSAL =
	"--by orchestrator is signed from the main checkout: from lot {lot}'s worktree, sign --by {signer}"

/**
 * The refusal of `--by orchestrator` from a lot's workplace on `lot brief` (SGN-1 D7): a lot signs a change of text, a
 * move is signed from the main checkout. `{lot}` the lot's name, `{signer}` the signer a lot signs as, `{main}` the main
 * checkout, `{line}` the words after `dialecte` with each orchestrator signer put as `<person>`.
 */
export const WORKPLACE_BRIEF_SIGNER_REFUSAL =
	"--by orchestrator is signed from the main checkout: from lot {lot}'s worktree, sign --by {signer} for a change of text alone; a path move or an appended entry is signed by a person or the orchestrator from the main checkout: cd {main} && npx --no-install dialecte {line}"

/** The refusal of `--by orchestrator` on a lot approval of another package than the cli: `{package}` its name. */
export const APPROVAL_SIGNER_REFUSAL =
	"lot approve: {package} lots are approved by a person: --by orchestrator is for the cli's own lots"

/**
 * The refusals of a person's signature (design LEH-SKW 0.1): `{verb}` the lot verb (`accept`), `{path}` the main
 * checkout of the lot's repository, `{who}` the signer, `{main}` where a person signs.
 */
export const PERSON_SIGNER_REFUSALS = {
	place:
		"lot {verb} --by is a person's signature: run it from the main checkout {path} of the lot's repository",
	signer:
		'lot {verb} --by {who}: a person signs here, not an orchestrator, a lot session or a station, from the main checkout {main}',
} as const

/**
 * The refusal of a signer that is no person on a person form with no place check, so it names no main checkout:
 * `{command}` the command (`ask answer`, `lot answer`), `{who}` the signer.
 */
export const PERSON_NO_PLACE_SIGNER_REFUSAL =
	'{command} --by {who}: a person signs here, not an orchestrator, a lot session or a station'

/** The command each person form with no place check is refused under. */
export const PERSON_NO_PLACE_COMMANDS: Readonly<Record<string, string>> = {
	'ask.answer': 'ask answer',
	'answer.person': 'lot answer',
}

/**
 * The refusal of `--by orchestrator` from a lot's workplace on a form a person or the orchestrator signs (SGN-1 D1):
 * a place fault, the main checkout route alone. `{verb}` the command and verb (`lot scope`), `{lot}` the lot's name,
 * `{main}` its repository's main checkout, `{line}` the words after `dialecte` with each orchestrator signer put as
 * `<person>`.
 */
export const WORKPLACE_MAIN_ROUTE_REFUSAL =
	"{verb}: refused: --by orchestrator signs this from the main checkout, never from lot {lot}'s worktree: cd {main} && npx --no-install dialecte {line}"

/** The words that make a signer an agent label: one whole word of a signer's name (split on `-`, `_`, space, `.`). */
export const AGENT_SIGNER_WORDS: readonly string[] = [
	'session',
	'lot',
	'lane',
	'agent',
	'claude',
	'orch',
	'orchestrator',
	'critic',
	'verifier',
	...STATION_NAMES.flatMap((station) => station.split('-')),
]

/** Where a signer's name splits into words. */
export const SIGNER_WORD_SEPARATOR = /[-_ .]+/

/** The signer a stand-in for a name holds: a template placeholder (`<your name>`). */
export const PLACEHOLDER_SIGNER = /[<>]/

/** The refusal of a placeholder signer, on every form: `{verb}` the form's words, `{who}` the signer. */
export const PLACEHOLDER_SIGNER_REFUSAL =
	'{verb}: refused: --by {who} is a placeholder, not a name: sign with your own name'

/** The refusal of a lot session or a station on a form a person or the orchestrator signs: `{verb}`, `{who}`. */
export const SESSION_SIGNER_REFUSAL =
	'{verb}: refused: --by {who} is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout'

/**
 * The line a person runs, after the refusal of a session: `{main}` the repository's main checkout, `{line}` the words
 * after `dialecte` with each signer put as `<person>`.
 */
export const SESSION_SIGNER_ROUTE = ': cd {main} && npx --no-install dialecte {line}'

/** The same line outside every git repository: there is no main checkout to start in. */
export const SESSION_SIGNER_ROUTE_OUTSIDE_GIT = ': npx --no-install dialecte {line}'

/** The signer a verb that takes the independent review signs as, besides a person and the orchestrator. */
export const INDEPENDENT_SIGNER = 'independent-reviewer'

/** What the runnable line of a refusal puts where the refused signer was. */
export const PERSON_PLACEHOLDER = '<person>'
