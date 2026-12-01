/** `commitFaults`: a host signature in a lot commit's trailers, author or committer, and a forbidden word in its message. */
import { FORBIDDEN_WORD } from '../../../test/lot-describe.constants.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { VENDOR_HOSTS } from '../models/model-tiers.constants.ts'
import { commitFaults } from './commit-messages.ts'
import { forbiddenWordPatterns } from './forbidden-words.ts'

import { describe, expect, it } from 'vitest'

import type { VendorHost } from '../models/model-tiers.types.ts'
import type { CommitFault, CommitIdentity, LotCommit } from './commit-messages.types.ts'

/** The author and committer of a commit that names no host. */
const PERSON: CommitIdentity = { name: 'Lot Person', mail: 'lot@example.test' }

/** Stands for a signature while the host table holds none: the case still runs, and fails on its assertion. */
const MISSING_SIGNATURE = 'no signature in the host table'

const SHA = 'a'.repeat(40)

/** The signatures a host's agent writes, from the host table; none when the entry has no `signatures`. */
function signaturesOf(host: VendorHost): readonly string[] {
	return (host as VendorHost & { signatures?: readonly string[] }).signatures ?? []
}

/** The first signature of the first host: the one the single-field rows use. */
function firstSignature(): string {
	const [host] = VENDOR_HOSTS
	return (host && signaturesOf(host)[0]) ?? MISSING_SIGNATURE
}

/** An identity a signature names: a mail address as the mail, a domain as the mail's domain, else the name. */
function identityNaming(signature: string): CommitIdentity {
	if (signature.includes('@')) return { name: 'Lot Helper', mail: signature }
	if (/^\S+\.[a-z]{2,}$/i.test(signature))
		return { name: 'Lot Helper', mail: `helper@${signature}` }
	return { name: signature, mail: 'helper@example.test' }
}

/** The identity as a trailer value and a fault's value show it. */
function shownIdentity(identity: CommitIdentity): string {
	return `${identity.name} <${identity.mail}>`
}

/**
 * Words that hold a signature without being it: the signature inside a longer word on either side, a strict part of a
 * mail address or domain (its part before the `@` or its first label), and a mail at a longer domain ending with it.
 */
function nearMissesOf(signature: string): { trailers: string[]; mails: string[] } {
	const parts = signature.split(/[@.\s]/).filter((part) => part !== '' && part !== signature)
	const isDomain = !signature.includes('@') && /^\S+\.[a-z]{2,}$/i.test(signature)
	return {
		trailers: [`${signature}x`, `x${signature}`, ...parts.slice(0, 1)],
		mails: isDomain ? [`helper@x${signature}`] : [],
	}
}

/** Ordinary people's trailers and identities: no host signature may fault any of them. */
const ORDINARY_TRAILERS = [
	'Reviewed-by: Jane Doe <jane@example.org>',
	'Signed-off-by: Sam Lee <sam@example.com>',
	'Co-authored-by: Pat Code <pat.code@mail.example.net>',
	'Helped-by: Robin Pilot <robin@example.org>',
	'Acked-by: Agent Smith <agent.smith@example.org>',
]
const ORDINARY_IDENTITIES: CommitIdentity[] = [
	{ name: 'Jane Doe', mail: 'jane@example.org' },
	{ name: 'Pat Code', mail: 'pat.code@mail.example.net' },
	{ name: 'Robin Pilot', mail: 'robin@example.org' },
	{ name: 'Agent Smith', mail: 'agent.smith@example.org' },
]

/** A commit by the person, its message `message`, unless the row gives another author or committer. */
function commitOf(params: {
	message: string
	author?: CommitIdentity
	committer?: CommitIdentity
	sha?: string
}): LotCommit {
	return {
		sha: params.sha ?? SHA,
		author: params.author ?? PERSON,
		committer: params.committer ?? PERSON,
		message: params.message,
	}
}

/** A message whose trailer block holds `trailer`. */
function messageWithTrailer(trailer: string): string {
	return `feat(x): x answers one\n\nThe change itself.\n\n${trailer}\n`
}

const PLAIN_MESSAGE = 'feat(x): x answers one\n\nThe change itself.\n'

describe('commitFaults', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	const testCases: Record<
		string,
		{ commits: () => LotCommit[]; expected: (signature: string) => CommitFault[] }
	> = {
		'a host signature as a Co-authored-by trailer → a fault of field trailer Co-authored-by, its value':
			{
				commits: () => [
					commitOf({
						message: messageWithTrailer(
							`Co-authored-by: ${shownIdentity(identityNaming(firstSignature()))}`,
						),
					}),
				],
				expected: (signature) => [
					{
						sha: SHA,
						field: 'trailer Co-authored-by',
						value: shownIdentity(identityNaming(signature)),
					},
				],
			},
		'a host signature as the author → a fault of field author, the identity': {
			commits: () => [
				commitOf({ message: PLAIN_MESSAGE, author: identityNaming(firstSignature()) }),
			],
			expected: (signature) => [
				{ sha: SHA, field: 'author', value: shownIdentity(identityNaming(signature)) },
			],
		},
		'a host signature as the committer → a fault of field committer, the identity': {
			commits: () => [
				commitOf({ message: PLAIN_MESSAGE, committer: identityNaming(firstSignature()) }),
			],
			expected: (signature) => [
				{ sha: SHA, field: 'committer', value: shownIdentity(identityNaming(signature)) },
			],
		},
		'a host signature in upper case as the author → a fault all the same: matched whatever the case':
			{
				commits: () => [
					commitOf({
						message: PLAIN_MESSAGE,
						author: identityNaming(firstSignature().toUpperCase()),
					}),
				],
				expected: (signature) => [
					{
						sha: SHA,
						field: 'author',
						value: shownIdentity(identityNaming(signature.toUpperCase())),
					},
				],
			},
		'a host signature in the message body only, and a trailer-shaped line of it in a middle paragraph → no fault: only the last trailer block is read':
			{
				commits: () => [
					commitOf({
						message: [
							'feat(x): x answers one',
							'',
							`The ${firstSignature()} sync target is left as it is.`,
							'',
							`Co-authored-by: ${shownIdentity(identityNaming(firstSignature()))}`,
							'',
							'More prose after it, so that paragraph is no trailer block.',
							'',
						].join('\n'),
					}),
				],
				expected: () => [],
			},
		'a host signature in the subject line → no fault: the whole message is read for forbidden words only':
			{
				commits: () => [
					commitOf({ message: `feat(x): the ${firstSignature()} target answers one\n` }),
				],
				expected: () => [],
			},
		'a forbidden word in the message → a fault of field message line 3, the word': {
			commits: () => [
				commitOf({ message: `feat(x): x answers one\n\nThe ${FORBIDDEN_WORD} note.\n` }),
			],
			expected: () => [{ sha: SHA, field: 'message line 3', value: FORBIDDEN_WORD }],
		},
	}

	for (const [title, testCase] of Object.entries(testCases))
		it(title, () => {
			const signatures = VENDOR_HOSTS.flatMap(signaturesOf)

			expect(
				commitFaults({
					commits: testCase.commits(),
					signatures,
					patterns: forbiddenWordPatterns([FORBIDDEN_WORD]),
				}),
			).toEqual(testCase.expected(firstSignature()))
		})

	it("every host's every signature as a Co-authored-by trailer → one fault per commit, in order", () => {
		const signatures = VENDOR_HOSTS.flatMap(signaturesOf)
		const named = signatures.length ? signatures : [MISSING_SIGNATURE]
		const commits = named.map((signature, index) =>
			commitOf({
				sha: String(index).padStart(40, '0'),
				message: messageWithTrailer(`Co-authored-by: ${shownIdentity(identityNaming(signature))}`),
			}),
		)

		expect(commitFaults({ commits, signatures, patterns: [] })).toEqual(
			named.map((signature, index) => ({
				sha: String(index).padStart(40, '0'),
				field: 'trailer Co-authored-by',
				value: shownIdentity(identityNaming(signature)),
			})),
		)
	})
	it('every signature inside a longer word, a strict part of it, or a mail at a longer domain → no fault: a signature matches only as a whole name or address', () => {
		const signatures = VENDOR_HOSTS.flatMap(signaturesOf)
		const named = signatures.length ? signatures : [MISSING_SIGNATURE]
		const cases = named.map((signature) => ({ signature, ...nearMissesOf(signature) }))

		expect(
			cases.map(({ signature, trailers, mails }) => ({
				signature,
				neverItself: [...trailers, ...mails].every((word) => word !== signature),
				faults: commitFaults({
					commits: [
						...trailers.map((word) =>
							commitOf({
								message: messageWithTrailer(`Reviewed-by: ${word}`),
								author: { name: word, mail: 'person@example.test' },
							}),
						),
						...mails.map((mail) =>
							commitOf({ message: PLAIN_MESSAGE, author: { name: 'Lot Helper', mail } }),
						),
					],
					signatures: [signature],
					patterns: [],
				}),
			})),
		).toEqual(cases.map(({ signature }) => ({ signature, neverItself: true, faults: [] })))
	})
})

describe('the host table', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('every host → at least one signature', () => {
		expect(VENDOR_HOSTS.map((host) => signaturesOf(host).length > 0)).toEqual(
			VENDOR_HOSTS.map(() => true),
		)
	})

	it("the table's signatures → no fault on ordinary people's trailers and identities: no signature is a common word", () => {
		const signatures = VENDOR_HOSTS.flatMap(signaturesOf)

		expect(
			commitFaults({
				commits: [
					...ORDINARY_TRAILERS.map((trailer) => commitOf({ message: messageWithTrailer(trailer) })),
					...ORDINARY_IDENTITIES.map((identity) =>
						commitOf({ message: PLAIN_MESSAGE, author: identity, committer: identity }),
					),
				],
				signatures: signatures.length ? signatures : [MISSING_SIGNATURE],
				patterns: [],
			}),
		).toEqual([])
	})
})
