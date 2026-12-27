import type { ModelTierName } from '../../lib/models/model-tiers.types.ts'
import type { JudgementAnswer } from '../json-schema/generated/judgement-answer.schema.generated.ts'
import type { JUDGEMENT_KIND_KEYS } from './judgement.constants.ts'

export type { JudgementAnswer }

/** A key of a kind's front matter. */
export type JudgementKindKey = (typeof JUDGEMENT_KIND_KEYS)[number]

/** A judgement kind as read from its file: `hash` is the sha256 of the file's bytes. */
export type JudgementKind = {
	name: string
	description: string
	tier: ModelTierName
	prompt: string
	hash: string
}

/** The judged file: its text and hash from one read. */
export type JudgementSubject = { name: string; hash: string; text: string }

/** One claim of an answer. */
export type JudgementClaim = JudgementAnswer['claims'][number]

/** What the agent says about one claim. */
export type ClaimResult = JudgementClaim['result']

/** An agent's message read as an answer, or why it is none. */
export type JudgementAnswerRead = { answer: JudgementAnswer } | { faults: readonly string[] }

/** A claim with what the engine takes it for. */
export type SettledClaim = JudgementClaim & { settled: ClaimResult | 'unproven' }
