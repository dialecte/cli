import { ANSWER_FORM, PLACEHOLDER_PATTERN } from './judgement.constants.ts'

import type { JudgementKind, JudgementSubject } from './judgement.types.ts'

/** The prompt of one judgement: the kind's text filled, the judged file in it, then the answer's form. */
export function judgementPromptOf(params: {
	kind: JudgementKind
	subject: JudgementSubject
	repository: string
}): string {
	const { kind, subject, repository } = params
	const values: Readonly<Record<string, string>> = {
		name: subject.name,
		hash: subject.hash,
		repository,
		text: markedTextOf({ subject }),
	}
	// one pass with a function: what is filled in is never read again, neither as a placeholder nor as `$&`
	const prompt = kind.prompt.replace(
		PLACEHOLDER_PATTERN,
		(written, word: string) => values[word] ?? written,
	)
	return `${prompt.trimEnd()}\n\n${ANSWER_FORM}\n`
}

/** What a fault of form is sent back with, in the same session. */
export function retryPromptOf(params: { faults: readonly string[] }): string {
	const faults = params.faults.map((fault) => `- ${fault}`).join('\n')
	return `Your last answer could not be taken:\n${faults}\n\nAnswer again, whole, in the form asked for above.\n`
}

/** The judged file, each line with its number, between two marks that hold its hash. */
function markedTextOf(params: { subject: JudgementSubject }): string {
	const { hash, text } = params.subject
	const numbered = text
		.replace(/\n$/u, '')
		.split('\n')
		.map((line, index) => `${index + 1}\t${line}`)
	return [`<<<<< ${hash}`, ...numbered, `>>>>> ${hash}`].join('\n')
}
