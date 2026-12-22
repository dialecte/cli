/**
 * The faults of a lot's commits: a coding-agent host signature in a trailer, the author or the committer, and a
 * forbidden word or reference pattern anywhere in the message. The signatures live in the host table only
 * (`VENDOR_HOSTS`); the trailers are the ones git reads (`%(trailers)`, git's default rules), never the body.
 */
import { readGit } from '../git.ts'
import { VENDOR_HOSTS } from '../models/model-tiers.constants.ts'
import {
	COMMIT_FAULT_FIELDS,
	GIT_TRAILER_PINS,
	LOT_COMMIT_FIELD_COUNT,
	LOT_COMMITS_FORMAT,
	TRAILER_FIELD_SEPARATOR,
	TRAILER_KEY_VALUE_SEPARATOR,
} from './commit-messages.constants.ts'
import { findReferences, readReferencePatterns } from './committed-text.ts'
import { wholeWordsPatternOf } from './forbidden-words.ts'
import { maskPrivateWords, privateMaskerOf } from './mask-private-words.ts'

import type {
	CommitFault,
	CommitIdentity,
	CommitTrailer,
	LotCommit,
	LotCommitsRange,
} from './commit-messages.types.ts'
import type { ReferencePattern } from './committed-text.types.ts'

/**
 * The faults of `commits`, per commit in order: each trailer of its last trailer block whose value holds a signature,
 * then its author, then its committer (as `<name> <<mail>>`), then each match of `patterns` in its whole message. A
 * signature matches whatever the case, only as a whole name or address: no letter, digit or `_` touches it. A word of
 * a private list is masked in every field and value.
 */
export function commitFaults(params: {
	commits: readonly LotCommit[]
	/** Every host's signatures, from the host table. */
	signatures: readonly string[]
	patterns: readonly ReferencePattern[]
}): CommitFault[] {
	const signature = signatureExpressionOf(params.signatures)
	const masker = privateMaskerOf({ patterns: params.patterns })
	function masked(text: string): string {
		return maskPrivateWords({ text, masker })
	}
	return params.commits.flatMap(function faultsOfCommit(commit) {
		const { sha } = commit
		function named(text: string): boolean {
			return signature?.test(text) ?? false
		}
		const trailers = commit.trailers
			.filter((trailer) => named(trailer.value))
			.map((trailer) => ({
				sha,
				field: masked(COMMIT_FAULT_FIELDS.trailer.replace('{key}', () => trailer.key)),
				value: masked(trailer.value),
			}))
		const identities = (['author', 'committer'] as const)
			.map((field) => ({
				sha,
				field: COMMIT_FAULT_FIELDS[field],
				value: shownIdentity(commit[field]),
			}))
			.filter((fault) => named(fault.value))
			.map((fault) => ({ ...fault, value: masked(fault.value) }))
		const words = findReferences({ text: commit.message, patterns: params.patterns }).map(
			(match) => ({
				sha,
				field: COMMIT_FAULT_FIELDS.message.replace('{line}', () => String(match.line)),
				value: masked(match.text),
			}),
		)
		return [...trailers, ...identities, ...words]
	})
}

/** Every signature of the host table, host by host. */
export function hostSignatures(): string[] {
	return VENDOR_HOSTS.flatMap((host) => host.signatures)
}

/**
 * The commits of `base..HEAD` in `root`, or of `range` as given, oldest first, as `git log -z` gives them: sha,
 * author, committer, trailers, message.
 */
export function readLotCommits(params: { root: string } & LotCommitsRange): LotCommit[] {
	const output = readGit({
		root: params.root,
		args: [
			...GIT_TRAILER_PINS,
			'log',
			'-z',
			'--reverse',
			LOT_COMMITS_FORMAT,
			'range' in params ? params.range : `${params.base}..HEAD`,
		],
	})
	const fields = output.split('\0')
	const commits: LotCommit[] = []
	for (
		let start = 0;
		start + LOT_COMMIT_FIELD_COUNT <= fields.length;
		start += LOT_COMMIT_FIELD_COUNT
	) {
		const [
			sha = '',
			authorName = '',
			authorMail = '',
			committerName = '',
			committerMail = '',
			trailerField = '',
			message = '',
		] = fields.slice(start, start + LOT_COMMIT_FIELD_COUNT)
		const trimmedSha = sha.trim()
		if (trimmedSha === '') continue
		commits.push({
			sha: trimmedSha,
			author: { name: authorName, mail: authorMail },
			committer: { name: committerName, mail: committerMail },
			message,
			trailers: trailersOfField({ field: trailerField }),
		})
	}
	return commits
}

/**
 * The faults of the lot's commits `base..HEAD` (or `range`) in `root`: the host table's signatures, the package's
 * reference patterns and, for a contributor, its machine's forbidden words (`readReferencePatterns`).
 */
export function lotCommitFaults(
	params: {
		root: string
		/** The commits of the range when the caller read them already; read here when absent. */
		commits?: readonly LotCommit[]
	} & LotCommitsRange,
): CommitFault[] {
	return commitFaults({
		commits: params.commits ?? readLotCommits(params),
		signatures: hostSignatures(),
		patterns: readReferencePatterns(params.root),
	})
}

/**
 * The trailers of git's trailer field of one commit: pieces split on `\x1f`, each on its first `\x1e` into key and
 * value (trimmed). A piece without `\x1e` (a trailer value holding a `\x1f` byte) joins the previous trailer's value
 * with one space, so a signature in it still faults under that key; with no previous trailer, which git never gives,
 * it becomes a trailer with an empty key.
 */
function trailersOfField(params: { field: string }): CommitTrailer[] {
	if (params.field === '') return []
	const trailers: CommitTrailer[] = []
	for (const piece of params.field.split(TRAILER_FIELD_SEPARATOR)) {
		const at = piece.indexOf(TRAILER_KEY_VALUE_SEPARATOR)
		const previous = trailers.at(-1)
		if (at >= 0) trailers.push({ key: piece.slice(0, at), value: piece.slice(at + 1).trim() })
		else if (previous !== undefined) previous.value = `${previous.value} ${piece.trim()}`
		else trailers.push({ key: '', value: piece.trim() })
	}
	return trailers
}

/** One expression finding any of `signatures` whole, whatever the case; undefined without a signature. */
function signatureExpressionOf(signatures: readonly string[]): RegExp | undefined {
	if (signatures.length === 0) return undefined
	const { source } = wholeWordsPatternOf({ words: signatures })
	return new RegExp(source, 'iu')
}

/** An identity as a trailer value and a fault show it: `<name> <<mail>>`. */
function shownIdentity(identity: CommitIdentity): string {
	return `${identity.name} <${identity.mail}>`
}
