// Generated from judgement-answer.schema.json by npm run schema:generate. Do not edit.

/** What a judgement's agent answers: what it found for each claim */
export type JudgementAnswer = {
	claims: readonly {
		line: number
		claim: string
		result: 'holds' | 'differs' | 'not-found' | 'absent'
		at?: string
		note: string
	}[]
}
