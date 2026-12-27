/**
 * The rules every signed store verb shares (KEEP 3.3, SAFE 3.5): the orchestrator recorded as one word; one predicate
 * for a lot's workplace (its worktree or one of its review throwaways), from which a lot's own session may neither run
 * the verbs on what a person decided nor sign as the orchestrator; and the cli's own lots as the only ones the
 * orchestrator approves.
 */
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

import { END_OF_OPTIONS } from '../command-map/verb-options.constants.ts'
import { realPathOf, realPathThroughAncestors } from '../file-system.ts'
import { tryReadGit } from '../git.ts'
import { isPathArgument } from '../handover/handover-store-read.ts'
import { OPTION_PREFIX } from '../handover/store-lot-guard.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { THROWAWAY_WORKTREE_PATTERN } from '../plan/plan.constants.ts'
import { forbiddenWordRefusal, storedLotByRefusal } from '../review-rounds/option-checks.ts'
import { shellWord } from '../shell-quote.ts'
import { CLI_PACKAGE } from '../skills/cli-invocations.constants.ts'
import { readIdentity } from './identity.ts'
import { commonFolderOfLotFolder } from './lot-records.ts'
import { isFolderOperand, lotOfWorktree } from './resolve-lot.ts'
import { SIGNER_PATH_OPERANDS, SIGNER_POLICY } from './signer-policy.constants.ts'
import { signerCandidatesOf, signerFormOf, signingOptionsOf } from './signer-policy.ts'
import {
	AGENT_SIGNER_WORDS,
	APPROVAL_SIGNER_REFUSAL,
	INDEPENDENT_SIGNER,
	LOT_SESSION_SIGNER,
	ORCHESTRATOR_SIGNER,
	OWN_WORKTREE_REFUSAL,
	PERSON_NO_PLACE_COMMANDS,
	PERSON_NO_PLACE_SIGNER_REFUSAL,
	PERSON_SIGNER_REFUSALS,
	PERSON_PLACEHOLDER,
	PLACEHOLDER_SIGNER,
	PLACEHOLDER_SIGNER_REFUSAL,
	SESSION_SIGNER_REFUSAL,
	SESSION_SIGNER_ROUTE,
	SESSION_SIGNER_ROUTE_OUTSIDE_GIT,
	SIGNER_WORD_SEPARATOR,
	WORKPLACE_BRIEF_SIGNER_REFUSAL,
	WORKPLACE_MAIN_ROUTE_REFUSAL,
	WORKPLACE_SIGNER_REFUSAL,
} from './signer-rules.constants.ts'
import { listLotIdentities, locateStore, workTreeHolding } from './store-folder.ts'
import { BY_OPTION } from './store.constants.ts'

import type { SignerLine, SignerPathKind, SignerRefusalParams } from './signer-policy.types.ts'
import type { MainCheckoutPlace } from './signer-rules.types.ts'

/** The orchestrator in any casing and spacing is recorded as the one word every view names. */
export function recordedByOf(params: { by: string }): string {
	const { by } = params
	return isOrchestratorSigner(by) ? ORCHESTRATOR_SIGNER : by
}

/**
 * The refusal of `command` run from the lot's own worktree, or from a review throwaway beside it (`-round-<n>` or
 * `-verify`, the rule `worktree prune` maps throwaways by); undefined elsewhere.
 */
export function ownWorktreeRefusal(params: {
	lotFolder: string
	cwd: string
	/** The verb's own words the refusal starts with (`lot design: approve`, `lot unkeep`). */
	command: string
}): string | undefined {
	const workplace = lotWorkplaceOf({ cwd: params.cwd })
	if (workplace === undefined || workplace !== realPathOf(params.lotFolder)) return undefined
	return fillMessage({ template: OWN_WORKTREE_REFUSAL, values: { command: params.command } })
}

/**
 * The refusal of a person's signature `by` on `verb` (design LEH-SKW 0.1, D10), or undefined when it stands: the verb
 * runs in the main checkout of the repository whose git common folder holds the lot store (any linked worktree, the
 * lot's own included, and any other repository are refused), and `by` is a person: not the orchestrator, a lot
 * session or a station, and no forbidden word. Git only: the lot's identity is never read.
 */
export function personSignerRefusal(params: {
	by: string
	cwd: string
	/** The lot verb signed (`accept`): the refusal starts with `lot <verb>`. */
	verb: string
	lotFolder: string
}): string | undefined {
	const { by, cwd, verb } = params
	const place = mainCheckoutPlaceOf({ cwd, lotFolder: params.lotFolder })
	const main = place?.main ?? commonFolderOfLotFolder(realPathOf(params.lotFolder))
	// the signer first: a signer that is no person is told where a person signs, from wherever it asks
	if (signerKindOf({ by }) !== 'person')
		return fillMessage({ template: PERSON_SIGNER_REFUSALS.signer, values: { verb, who: by, main } })
	if (place === undefined || !place.here)
		return fillMessage({ template: PERSON_SIGNER_REFUSALS.place, values: { verb, path: main } })
	return storedLotByRefusal({ lotFolder: params.lotFolder, verb, by })
}

/**
 * The one validator of every `--by` (SGN-1 D1): the refusal of `by` on the form's row of the policy table, or undefined.
 * A placeholder is refused on every form; then a person-only form reads `personSignerRefusal` (with a lot) or the kind
 * and the forbidden words (with none), a person-or-orchestrator form refuses a session, an `any` form the words only.
 */
export function signerRefusalOf(params: SignerRefusalParams): string | undefined {
	const { form, by, cwd, lotFolder } = params
	const verb = params.verb ?? form
	const placeholder = placeholderRefusalOf({ verb, by })
	if (placeholder !== undefined) return placeholder
	const policy = SIGNER_POLICY[form]
	if (policy === 'person' && lotFolder !== undefined && cwd !== undefined)
		return personSignerRefusal({ by, cwd, verb, lotFolder })
	if (policy === 'person' && signerKindOf({ by }) !== 'person')
		return fillMessage({
			template: PERSON_NO_PLACE_SIGNER_REFUSAL,
			values: { command: PERSON_NO_PLACE_COMMANDS[form], who: by },
		})
	if (policy !== 'person' && policy !== 'any' && isSessionRefused({ by, policy }))
		return sessionRefusalOf({ verb, by, line: params.line })
	return forbiddenByRefusal({ ...params, verb })
}

/** The refusal of a placeholder signer (`<your name>`), refused on every form; undefined for any other. */
export function placeholderRefusalOf(params: { verb: string; by: string }): string | undefined {
	const { verb, by } = params
	if (!PLACEHOLDER_SIGNER.test(by)) return undefined
	return fillMessage({ template: PLACEHOLDER_SIGNER_REFUSAL, values: { verb, who: by } })
}

/** The refusal of a session, followed by the line a person runs from the main checkout when the verb gave its words. */
function sessionRefusalOf(params: { verb: string; by: string; line?: SignerLine }): string {
	const { verb, by, line } = params
	const refusal = fillMessage({ template: SESSION_SIGNER_REFUSAL, values: { verb, who: by } })
	if (line === undefined) return refusal
	const main = mainCheckoutPlaceOf({
		cwd: line.root ?? line.cwd,
		lotFolder: line.lotFolder,
	})?.main
	const typed = typedCommandOf({ words: pathWordsOf({ ...line, main }) })
	const route =
		main === undefined
			? fillMessage({ template: SESSION_SIGNER_ROUTE_OUTSIDE_GIT, values: { line: typed } })
			: fillMessage({
					template: SESSION_SIGNER_ROUTE,
					values: { main: shellWord(main), line: typed },
				})
	return `${refusal}${route}`
}

/**
 * The words of a line as they read from `main` (D1's path rule), unquoted: each path operand resolved from where it was
 * typed, printed relative to `main` when inside it, else absolute; every other word as typed.
 */
function pathWordsOf(params: {
	words: readonly string[]
	cwd: string
	main?: string
	operand?: string
}): string[] {
	const [command, ...argv] = params.words
	const operands = SIGNER_PATH_OPERANDS[`${command} ${argv[0]}`]
	const printed = [...params.words]
	if (operands === undefined) return printed
	const valueOptions = signingOptionsOf({ command, argv })?.valueOptions ?? []
	let positionalSeen = false
	let optionsEnded = false
	// after the command and its verb
	for (let index = 2; index < printed.length; index++) {
		const word = printed[index]
		if (!optionsEnded && word === END_OF_OPTIONS) optionsEnded = true
		else if (!optionsEnded && word.startsWith(OPTION_PREFIX)) {
			const option = word.slice(OPTION_PREFIX.length)
			if (!valueOptions.includes(option)) continue
			index++
			const kind = operands.options?.[option]
			if (kind !== undefined && index < printed.length)
				printed[index] = pathWordOf({ ...params, word: printed[index], kind })
		} else if (!positionalSeen) {
			positionalSeen = true
			const kind = operands.positional
			if (kind !== undefined)
				printed[index] = pathWordOf({ ...params, word: params.operand ?? word, kind })
		}
	}
	return printed
}

/** One operand under the path rule; a `lot` word the verb reads as an id or a store name stays as typed. */
function pathWordOf(params: {
	word: string
	kind: SignerPathKind
	cwd: string
	main?: string
}): string {
	const { word, kind, cwd, main } = params
	if (kind === 'lot' && !isFolderOperand({ argument: word, cwd })) return word
	const path = realPathThroughAncestors(resolve(cwd, word))
	if (main === undefined) return path
	const inside = relative(realPathOf(main), path)
	if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return path
	// a `lot` operand keeps looking like a path, never like the id or name it would read as
	return kind === 'lot' && !isPathArgument(inside) ? `./${inside}` : inside
}

/** The words as one shell line, the value of each `--by` put as `<person>`. */
function typedCommandOf(params: { words: readonly string[] }): string {
	return params.words
		.map(function personFor(word, index, words) {
			if (words[index - 1] === BY_OPTION) return PERSON_PLACEHOLDER
			if (word.startsWith(`${BY_OPTION}=`)) return `${BY_OPTION}=${PERSON_PLACEHOLDER}`
			return shellWord(word)
		})
		.join(' ')
}

/** Whether a lot session or a station signs a form that takes a person or the orchestrator (the independent reviewer, where allowed). */
function isSessionRefused(params: { by: string; policy: string }): boolean {
	const independent =
		params.policy === 'person-orchestrator-or-independent' &&
		params.by.trim().toLowerCase() === INDEPENDENT_SIGNER
	return signerKindOf({ by: params.by }) === 'session' && !independent
}

/** The refusal of a `--by` holding a forbidden word: the lot's repository when there is a lot, else `root`. */
function forbiddenByRefusal(params: {
	by: string
	verb: string
	root?: string
	lotFolder?: string
}): string | undefined {
	const { by, verb, lotFolder, root } = params
	if (lotFolder !== undefined) return storedLotByRefusal({ lotFolder, verb, by })
	if (root === undefined) return undefined
	return forbiddenWordRefusal({ root, verb, options: [{ option: BY_OPTION, text: by }] })
}

/**
 * What `by` signs as: the orchestrator, the lot's own session, a station or an agent label (a `session`: one of its
 * whole words is an agent or station word, never a substring), or a person.
 */
export function signerKindOf(params: { by: string }): 'orchestrator' | 'session' | 'person' {
	const { by } = params
	if (isOrchestratorSigner(by)) return 'orchestrator'
	const words = by.trim().toLowerCase().split(SIGNER_WORD_SEPARATOR)
	return words.some((word) => AGENT_SIGNER_WORDS.includes(word)) ? 'session' : 'person'
}

/** The main worktree of the repository whose git common folder is `common`: the first `git worktree list` names. */
function mainWorktreeOf(params: { common: string }): string | undefined {
	const listed = tryReadGit({ root: params.common, args: ['worktree', 'list', '--porcelain'] })
	const first = listed?.split('\n').find((line) => line.startsWith('worktree '))
	return first === undefined ? undefined : first.slice('worktree '.length)
}

/** Whether `by` signs as the orchestrator: trimmed and case-folded, it is `orchestrator`. */
export function isOrchestratorSigner(by: string): boolean {
	return by.trim().toLowerCase() === ORCHESTRATOR_SIGNER
}

/**
 * The real path of the lot whose workplace `cwd` is: its own worktree, or a `-round-<n>` or `-verify` throwaway beside
 * it; undefined elsewhere (the main checkout, a clone, a folder of no repository).
 */
export function lotWorkplaceOf(params: { cwd: string }): string | undefined {
	const { cwd } = params
	// the lot's own worktree, its link, or a `-round-<n>` throwaway of its index
	const own = lotOfWorktree({ cwd })
	if (own !== undefined) return realPathOf(own)
	const workTree = workTreeHolding({ from: cwd })
	if (workTree === undefined) return undefined
	const here = realPathOf(workTree)
	const lotName = THROWAWAY_WORKTREE_PATTERN.exec(basename(here))?.[1]
	const store = locateStore({ from: workTree })?.store
	if (lotName === undefined || store === undefined) return undefined
	// a `-verify` throwaway: the lot whose worktree is its sibling, the suffix stripped
	const sibling = join(dirname(here), lotName)
	const holder = listLotIdentities({ store }).find(function isBeside(entry) {
		const { worktree } = entry.identity
		// the lot's worktree may be gone: its path resolved through its nearest present ancestor, as git's
		return typeof worktree === 'string' && realPathThroughAncestors(worktree) === sibling
	})
	return holder === undefined ? undefined : realPathOf(join(store, holder.name))
}

/**
 * The refusal of `--by orchestrator` (any candidate of the line, in any casing and spacing) from a lot's workplace, for
 * any verb that signs: `command` the cli command, `argv` the words after it; undefined otherwise. A form a person or the
 * orchestrator signs (or a person alone) is told the main checkout route with the runnable line; an `any` form keeps
 * the lot-session route; `lot brief`, whose words cannot tell a move from a change of text, is told both. Pure argv work first: the workplace is read only when a candidate is the orchestrator.
 */
export function workplaceSignerRefusal(params: {
	command: string
	argv: readonly string[]
	cwd: string
}): string | undefined {
	const { command, argv } = params
	const candidates = signerCandidatesOf(params)
	if (!candidates.some((candidate) => isOrchestratorSigner(candidate.value))) return undefined
	const lotFolder = lotWorkplaceOf({ cwd: params.cwd })
	if (lotFolder === undefined) return undefined
	const lot = basename(lotFolder)
	const form = signerFormOf({ command, argv })
	if (form === undefined || (form !== 'brief' && SIGNER_POLICY[form] === 'any'))
		return fillMessage({
			template: WORKPLACE_SIGNER_REFUSAL,
			values: { lot, signer: LOT_SESSION_SIGNER },
		})
	const main = mainCheckoutPlaceOf({ cwd: params.cwd, lotFolder })?.main
	const words = pathWordsOf({ words: [command, ...argv], cwd: params.cwd, main })
	const placed = words.slice(1).map(function personFor(word, index) {
		const replaced = candidates.find(
			(candidate) => candidate.index === index && isOrchestratorSigner(candidate.value),
		)
		if (replaced === undefined) return shellWord(word)
		return replaced.inline ? `${BY_OPTION}=${PERSON_PLACEHOLDER}` : PERSON_PLACEHOLDER
	})
	return fillMessage({
		template: form === 'brief' ? WORKPLACE_BRIEF_SIGNER_REFUSAL : WORKPLACE_MAIN_ROUTE_REFUSAL,
		values: {
			verb: `${command} ${argv[0]}`,
			lot,
			signer: LOT_SESSION_SIGNER,
			main: shellWord(main ?? ''),
			line: [command, ...placed].join(' '),
		},
	})
}

/** The refusal of `--by orchestrator` on a lot approval of a package other than the cli; undefined otherwise. */
export function approvalSignerRefusal(params: {
	by: string
	packageName: string
}): string | undefined {
	if (!isOrchestratorSigner(params.by) || params.packageName === CLI_PACKAGE) return undefined
	return fillMessage({ template: APPROVAL_SIGNER_REFUSAL, values: { package: params.packageName } })
}

/**
 * Whether `cwd` is the workplace of the lot in `lotFolder`: its worktree or a review throwaway of it (`lotWorkplaceOf`),
 * or the work tree its identity names as its worktree (the shape where the identity names the repository). A simulated
 * lot, whose identity names no worktree, has no workplace.
 */
export function isLotWorkplace(params: { cwd: string; lotFolder: string }): boolean {
	const { cwd, lotFolder } = params
	if (lotWorkplaceOf({ cwd }) === realPathOf(lotFolder)) return true
	const worktree = readIdentity({ lotFolder })?.worktree
	const workTree = workTreeHolding({ from: cwd })
	if (typeof worktree !== 'string' || workTree === undefined) return false
	return realPathThroughAncestors(worktree) === realPathOf(workTree)
}

/**
 * The main checkout of the repository whose git common folder holds the lot store of `lotFolder` (the cwd's own
 * repository with no lot), and whether `cwd` is it: git only, the lot's identity is never read. Undefined with no lot
 * when `cwd` is outside git.
 */
export function mainCheckoutPlaceOf(params: {
	cwd: string
	lotFolder?: string
}): MainCheckoutPlace | undefined {
	const { cwd } = params
	const cwdCommon = tryReadGit({
		root: cwd,
		args: ['rev-parse', '--path-format=absolute', '--git-common-dir'],
	})?.trim()
	const common =
		params.lotFolder === undefined
			? cwdCommon
			: commonFolderOfLotFolder(realPathOf(params.lotFolder))
	if (common === undefined) return undefined
	const main = mainWorktreeOf({ common })
	if (main === undefined && params.lotFolder === undefined) return undefined
	const cwdTop = tryReadGit({ root: cwd, args: ['rev-parse', '--show-toplevel'] })?.trim()
	const here =
		main !== undefined &&
		cwdCommon !== undefined &&
		cwdTop !== undefined &&
		realPathOf(cwdCommon) === realPathOf(common) &&
		realPathOf(cwdTop) === realPathOf(main)
	return { main: main ?? common, here }
}
