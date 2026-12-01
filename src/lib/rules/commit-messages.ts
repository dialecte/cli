/**
 * The faults of a lot's commits: a coding-agent host signature in a trailer, the author or the committer, and a
 * forbidden word or reference pattern anywhere in the message. The signatures live in the host table only
 * (`VENDOR_HOSTS`); the trailers are the message's last trailer block, never its body.
 */
import { readGit } from '../git.ts'
import { VENDOR_HOSTS } from '../models/model-tiers.constants.ts'
import {
	COMMIT_FAULT_FIELDS,
	GIT_GENERATED_TRAILER_PREFIXES,
	LOT_COMMIT_FIELD_COUNT,
	LOT_COMMITS_FORMAT,
	TRAILER_CONTINUATION_PATTERN,
	TRAILER_LINE_PATTERN,
	TRAILER_SHARE_WITH_GIT_LINE,
} from './commit-messages.constants.ts'
import { findReferences, readReferencePatterns } from './committed-text.ts'
import { wholeWordsPatternOf } from './forbidden-words.ts'

import type {
	CommitFault,
	CommitIdentity,
	CommitTrailer,
	LotCommit,
} from './commit-messages.types.ts'
import type { ReferencePattern } from './committed-text.types.ts'

/**
 * The faults of `commits`, per commit in order: each trailer of its last trailer block whose value holds a signature,
 * then its author, then its committer (as `<name> <<mail>>`), then each match of `patterns` in its whole message. A
 * signature matches whatever the case, only as a whole name or address: no letter, digit or `_` touches it.
 */
export function commitFaults(params: {
	commits: readonly LotCommit[]
	/** Every host's signatures, from the host table. */
	signatures: readonly string[]
	patterns: readonly ReferencePattern[]
}): CommitFault[] {
	const signature = signatureExpressionOf(params.signatures)
	return params.commits.flatMap(function faultsOfCommit(commit) {
		const { sha } = commit
		function named(text: string): boolean {
			return signature?.test(text) ?? false
		}
		const trailers = trailersOf(commit.message)
			.filter((trailer) => named(trailer.value))
			.map((trailer) => ({
				sha,
				field: COMMIT_FAULT_FIELDS.trailer.replace('{key}', () => trailer.key),
				value: trailer.value,
			}))
		const identities = (['author', 'committer'] as const)
			.map((field) => ({
				sha,
				field: COMMIT_FAULT_FIELDS[field],
				value: shownIdentity(commit[field]),
			}))
			.filter((fault) => named(fault.value))
		const words = findReferences({ text: commit.message, patterns: params.patterns }).map(
			(match) => ({
				sha,
				field: COMMIT_FAULT_FIELDS.message.replace('{line}', () => String(match.line)),
				value: match.text,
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
 * The commits of `base..HEAD` in `root`, oldest first, as `git log -z` gives them: sha, author, committer, message.
 */
export function readLotCommits(params: { root: string; base: string }): LotCommit[] {
	const output = readGit({
		root: params.root,
		args: ['log', '-z', '--reverse', LOT_COMMITS_FORMAT, `${params.base}..HEAD`],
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
			message = '',
		] = fields.slice(start, start + LOT_COMMIT_FIELD_COUNT)
		const trimmedSha = sha.trim()
		if (trimmedSha === '') continue
		commits.push({
			sha: trimmedSha,
			author: { name: authorName, mail: authorMail },
			committer: { name: committerName, mail: committerMail },
			message,
		})
	}
	return commits
}

/**
 * The faults of the lot's commits `base..HEAD` in `root`: the host table's signatures, the package's reference
 * patterns and, for a contributor, its machine's forbidden words (`readReferencePatterns`).
 */
export function lotCommitFaults(params: { root: string; base: string }): CommitFault[] {
	return commitFaults({
		commits: readLotCommits(params),
		signatures: hostSignatures(),
		patterns: readReferencePatterns(params.root),
	})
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

/**
 * The trailers of a message's last paragraph when it is a trailer block, as `git interpret-trailers` reads one: never
 * the subject's paragraph; every line a trailer (or a continuation of one), or a quarter of them trailers with one
 * git itself writes. A continuation line joins its trailer's value with one space.
 */
function trailersOf(message: string): CommitTrailer[] {
	const paragraphs = message
		.replace(/\s+$/, '')
		.split(/\r?\n[ \t]*\r?\n/)
		.map((paragraph) => paragraph.split(/\r?\n/))
	const last = paragraphs.at(-1)
	if (paragraphs.length < 2 || last === undefined) return []
	const trailers: CommitTrailer[] = []
	let other = 0
	for (const line of last) {
		const matched = TRAILER_LINE_PATTERN.exec(line)
		const previous = trailers.at(-1)
		if (matched !== null) trailers.push({ key: matched[1] ?? '', value: (matched[2] ?? '').trim() })
		else if (previous !== undefined && TRAILER_CONTINUATION_PATTERN.test(line))
			previous.value = `${previous.value} ${line.trim()}`
		else other += 1
	}
	if (other === 0) return trailers
	const gitLine = last.some((line) =>
		GIT_GENERATED_TRAILER_PREFIXES.some((prefix) => line.startsWith(prefix)),
	)
	return gitLine && trailers.length >= (trailers.length + other) * TRAILER_SHARE_WITH_GIT_LINE
		? trailers
		: []
}
