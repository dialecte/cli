import type { LotStatusQuestionRecord } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { AnswerRecord } from './store.types.ts'

/** What an `onAnswered` hook receives: the lot folder, the lot's full name, the question and its recorded answer. */
export type AnswerHookInput = {
	lotFolder: string
	lot: string
	question: LotStatusQuestionRecord
	answer: AnswerRecord
}

/** A hook run after an answer is recorded and on every `already` retry; it must be idempotent. */
export type AnswerHook = (input: AnswerHookInput) => void
