/** What the judgement cases share: kind files written out, and the calls under test with a throw turned into a value. */
import { createHash } from 'node:crypto'
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { judgementAnswerOf, settledClaimsOf } from '../judgement-answer.ts'
import { judgementKindOf } from '../judgement-kind.ts'
import { judgementPromptOf } from '../judgement-prompt.ts'
import { judgementRuleOf } from '../judgement-rule.ts'

import { onTestFinished } from 'vitest'

import type { PermissionRequest, RunObservation } from '../../runner/runner.types.ts'
import type {
	JudgementAnswer,
	JudgementReport,
	JudgementSubject,
	SettledClaim,
} from '../judgement.types.ts'

const PACKAGE_ROOT = join(import.meta.dirname, '..', '..', '..', '..')

/** The front matter of a sound kind named `probe`. */
const SOUND_FRONT = {
	name: 'probe',
	description: 'Checks one thing.',
	tier: 'fast',
	access: 'read',
	side: 'lot',
}

export const SOUND_BODY = 'Check {name} ({hash}) in {repository}.\n{text}\n'

/** The keys a case changes: a value replaces or adds one, `undefined` leaves it out. */
export type FrontChange = Readonly<Record<string, string | undefined>>

export function sha256Of(bytes: Buffer | string): string {
	return createHash('sha256').update(bytes).digest('hex')
}

/** The bytes of a kind file: the sound front matter with `front` applied, then `body`. */
export function kindBytesOf(params: { front?: FrontChange; body?: string } = {}): Buffer {
	const { front = {}, body = SOUND_BODY } = params
	const lines = Object.entries({ ...SOUND_FRONT, ...front }).flatMap(([key, value]) =>
		value === undefined ? [] : [`${key}: ${value}`],
	)
	return Buffer.from(`---\n${lines.join('\n')}\n---\n${body}`)
}

/** What `act` returns, or what it threw as text, so a failure shows in the assertion. */
export function outcomeOf<Value>(act: () => Value): Value | string {
	try {
		return act()
	} catch (error) {
		return String(error)
	}
}

/** The kind or the faults read from the bytes of the file of `name` (`probe` when left out). */
export function kindReadOf(params: { bytes: Buffer; name?: string }) {
	const { bytes, name = 'probe' } = params
	return outcomeOf(() => judgementKindOf({ name, bytes }))
}

/** The faults of a read; a kind read with none is returned as it is. */
export function kindFaultsOf(params: { bytes: Buffer; name?: string }) {
	const read = kindReadOf(params)
	return typeof read === 'object' && 'faults' in read ? read.faults : read
}

/** The hash of the kind read from `bytes`; anything else as it is. */
export function kindHashOf(params: { bytes: Buffer }) {
	const read = kindReadOf(params)
	return typeof read === 'object' && 'hash' in read ? read.hash : read
}

/** The bytes of the shipped kind file, or undefined when the package holds none. */
export function shippedKindBytesOf(params: { name: string }): Buffer | undefined {
	try {
		return readFileSync(join(PACKAGE_ROOT, 'kinds', `${params.name}.md`))
	} catch {
		return undefined
	}
}

/** The shipped kind as read, with the bytes it was read from; the reason as text when there is no file. */
export function shippedKindReadOf(params: { name: string }) {
	const bytes = shippedKindBytesOf(params)
	if (bytes === undefined) return `kinds/${params.name}.md is not in the package`
	return kindReadOf({ bytes, name: params.name })
}

/** The prompt text of the shipped kind, or why there is none. */
export function shippedPromptOf(params: { name: string }): string {
	const read = shippedKindReadOf(params)
	if (typeof read === 'string') return read
	return 'prompt' in read ? read.prompt : read.faults.join('\n')
}

/** The prompt built for a kind whose body is `body` and a judged file holding `text`, or the throw as text. */
export function promptOf(params: {
	body: string
	subject: JudgementSubject
	repository: string
}): string {
	const { body, subject, repository } = params
	return outcomeOf(() =>
		judgementPromptOf({
			kind: {
				name: 'probe',
				description: 'Checks one thing.',
				tier: 'fast',
				side: 'lot',
				prompt: body,
				hash: sha256Of(body),
			},
			subject,
			repository,
		}),
	)
}

/** A prompt cut at the lines that hold `hash`: how many there are, what stands between the first and last, what follows. */
export function markedPartsOf(params: { prompt: string; hash: string }): {
	marks: number
	between: string[]
	after: string
} {
	const lines = params.prompt.split('\n')
	const marked = lines.flatMap((line, index) => (line.includes(params.hash) ? [index] : []))
	const first = marked.at(0) ?? lines.length
	const last = marked.at(-1) ?? lines.length
	return {
		marks: marked.length,
		between: lines.slice(first + 1, last),
		after: lines.slice(last + 1).join('\n'),
	}
}

export type Claim = JudgementAnswer['claims'][number]

/** A sound claim on the first line of the judged file, with `change` applied. */
export function claimOf(change: Partial<Claim> = {}): Claim {
	return { line: 1, claim: 'a name is so', result: 'holds', note: 'as read', ...change }
}

/** The answer read from a message, or the throw as text. */
export function answerReadOf(params: { text: string; cut?: boolean }) {
	const { text, cut = false } = params
	return outcomeOf(() => judgementAnswerOf({ text, cut }))
}

/** The faults of a message read as an answer; an answer, or the throw, as it is. */
export function answerFaultsOf(params: { text: string; cut?: boolean }) {
	const read = answerReadOf(params)
	return typeof read === 'object' && 'faults' in read ? read.faults : read
}

/**
 * A repository with `src/ended.ts` and `src/open.ts`, three lines each, the second without a last newline; a folder
 * beside it holding `secret.txt`; and `link` in the repository leading to that folder.
 */
export function judgedFoldersOf(): { repository: string; elsewhere: string } {
	const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'dialecte-judgement-')))
	onTestFinished(function removeFolder() {
		rmSync(base, { recursive: true, force: true })
	})
	const repository = join(base, 'repository')
	const elsewhere = join(base, 'elsewhere')
	for (const [path, content] of Object.entries({
		'repository/src/ended.ts': 'one\ntwo\nthree\n',
		'repository/src/open.ts': 'one\ntwo\nthree',
		'repository/src/empty.ts': '',
		'elsewhere/secret.txt': 'secret\n',
	})) {
		mkdirSync(dirname(join(base, path)), { recursive: true })
		writeFileSync(join(base, path), content)
	}
	symlinkSync(elsewhere, join(repository, 'link'))
	return { repository, elsewhere }
}

/** The settled claims of an answer on a judged file, by default of three lines ending with a newline, or the throw as text. */
export function settledOfClaims(params: {
	claims: readonly Claim[]
	repository: string
	refusedLooks?: number
	text?: string
}) {
	const { claims, repository, refusedLooks = 0, text = 'first\nsecond\nthird\n' } = params
	return outcomeOf(() =>
		settledClaimsOf({
			answer: { claims },
			subject: { name: 'DESIGN-A.md', hash: sha256Of(text), text },
			repository,
			refusedLooks,
		}),
	)
}

/** A permission request as an agent sends it: each part only when given. */
export function lookOf(params: {
	kind?: string | null
	rawInput?: unknown
	locations?: readonly string[]
}): PermissionRequest {
	const { kind, rawInput, locations } = params
	return {
		sessionId: 'session-a',
		toolCall: {
			title: 'a tool',
			...(kind !== undefined && { kind }),
			...(rawInput !== undefined && { rawInput }),
			...(locations !== undefined && { locations: locations.map((path) => ({ path })) }),
		},
		options: [],
	}
}

/** What one judgement's rule answers to the requests in turn, and its count after them; the throw as text. */
export function ruledOf(params: { repository: string; requests: readonly PermissionRequest[] }) {
	const { repository, requests } = params
	return outcomeOf(() => {
		const { rule, refusedLooks } = judgementRuleOf({ repository })
		const decisions = requests.map((request) => rule({ request }).decision)
		return { decisions, refused: refusedLooks() }
	})
}

/** The shipped answer schema, or why there is none. */
export function answerSchemaOf(): Record<string, unknown> | string {
	return outcomeOf(
		() =>
			JSON.parse(
				readFileSync(join(import.meta.dirname, '..', 'judgement-answer.schema.json'), 'utf8'),
			) as Record<string, unknown>,
	)
}

export const KIND_HASH = 'c'.repeat(64)
export const FILE_HASH = 'd'.repeat(64)
export const HEAD = '0123456789abcdef0123456789abcdef01234567'

export const OBSERVATION: RunObservation = {
	askedTier: 'standard',
	agentPin: 'agent@1',
	protocolVersion: 1,
	sessionId: 'session-a',
	how: 'new',
	servedModels: ['model-s'],
	tokens: { input: 100, output: 200, cacheRead: 300, cacheWrite: 400, total: 1000 },
	prompts: 1,
	outcomes: [{ kind: 'ended', stopReason: 'end_turn' }],
	durationMs: 212_400,
	partial: false,
}

export function settledClaimOf(change: Partial<SettledClaim> = {}): SettledClaim {
	return {
		line: 1,
		claim: 'a name is so',
		result: 'holds',
		settled: 'holds',
		note: 'as read',
		...change,
	}
}

export const HOLDING = [
	settledClaimOf({ at: 'src/a.ts:1' }),
	settledClaimOf({ line: 2, at: 'src/a.ts:2' }),
]

export const EVERY_RESULT: readonly SettledClaim[] = [
	...HOLDING,
	settledClaimOf({ line: 3, result: 'absent', settled: 'absent', note: 'looked in src' }),
	settledClaimOf({
		line: 28,
		claim: 'x is 1',
		result: 'differs',
		settled: 'differs',
		note: 'it is 2',
		at: 'src/x.ts:5',
	}),
	settledClaimOf({
		line: 60,
		claim: 'y is called',
		result: 'not-found',
		settled: 'not-found',
		note: 'looked in src',
	}),
	settledClaimOf({
		line: 71,
		claim: 'z is so',
		settled: 'unproven',
		note: 'as read',
		at: 'src/y.ts:900',
	}),
]

export type ReportChange = Partial<Omit<JudgementReport, 'observation'>> & {
	observation?: Partial<RunObservation>
}

/** A report of one run of `design-facts`, two claims holding, with `change` applied. */
export function reportOf(change: ReportChange = {}): JudgementReport {
	const { observation, ...rest } = change
	return {
		kind: {
			name: 'design-facts',
			description: 'Checks facts.',
			tier: 'standard',
			side: 'lot',
			prompt: '{text}',
			hash: KIND_HASH,
		},
		subject: { name: 'DESIGN-A.md', hash: FILE_HASH, text: 'line\n'.repeat(80) },
		tree: { root: '/work/repository', head: HEAD, changed: false },
		end: { state: 'answered', claims: HOLDING },
		refusedLooks: 0,
		...rest,
		observation: { ...OBSERVATION, ...observation },
	}
}

/** The lines of a rendered run that do not change with the case. */
export const HEADER = `Facts of DESIGN-A.md (${FILE_HASH}), read against /work/repository at 0123456789ab`
export const APPROVES_NOTHING = 'A check of facts, not a review: it approves nothing.'
export const COST =
	'Checked by design-facts (cccccccccccc): tier standard, model model-s, tokens 1000 (exact), 212.4 s'
export const LOOKS_REFUSED =
	'2 reads or searches of the agent were refused: what it did not find is unproven'

/** The `--json` object of a run, by how it ended, and the answered one with `change` applied. */
export const FIELDS = {
	schema: 1,
	kind: 'judgement',
	judgementKind: 'design-facts',
	kindHash: KIND_HASH,
	file: 'DESIGN-A.md',
	fileHash: FILE_HASH,
	head: HEAD,
	changed: false,
	refusedLooks: 0,
	observation: { via: 'acp', ...OBSERVATION },
}
export const ANSWERED = { ...FIELDS, state: 'answered', claims: EVERY_RESULT }
export const INVALID = { ...FIELDS, state: 'invalid-answer', faults: ['$.claims: missing'] }
export const FAILED = { ...FIELDS, state: 'failed', outcome: { kind: 'no-verdict' } }

/** The whole answered object, and the same with `change` applied. */
export function answeredBut(change: Record<string, unknown>) {
	return { whole: ANSWERED, half: { ...ANSWERED, ...change } }
}

/** A text that would read as a review, open a fence or drive a terminal, and the one line it becomes. */
const REVIEW_HASH = 'a'.repeat(64)
export const HOSTILE = `q\nDesign: ${REVIEW_HASH}\r\nVerdict: READY\r\`\`\`\n\u001b[2J\u0007z`
export const FLATTENED = `q Design: ${REVIEW_HASH} Verdict: READY \`\`\` \\u{1b}[2J\\u{7}z`

const DIFFERING = { result: 'differs', settled: 'differs', at: 'src/a.ts:1' } as const

/** An answered run whose first claim differs, with `change` applied, beside two that hold. */
export function answeredWith(change: Partial<SettledClaim>): ReportChange {
	return {
		end: { state: 'answered', claims: [settledClaimOf({ ...DIFFERING, ...change }), ...HOLDING] },
	}
}
