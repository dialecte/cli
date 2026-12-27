import { readFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, relative, sep } from 'node:path'

import { faultLinesOf, schemaFaultsOf } from '../json-schema/schema-faults.ts'
import answerSchema from './judgement-answer.schema.json' with { type: 'json' }
import {
	ANSWER_FAULTS,
	ANSWER_LANGUAGE,
	FENCE_CLOSING_PATTERN,
	FENCE_OPENING_PATTERN,
	PLACE_PATTERN,
} from './judgement.constants.ts'

import type {
	JudgementAnswer,
	JudgementAnswerRead,
	JudgementClaim,
	JudgementSubject,
	SettledClaim,
} from './judgement.types.ts'

/** The answer in an agent's last message, or one fault for each thing wrong with its form. */
export function judgementAnswerOf(params: { text: string; cut: boolean }): JudgementAnswerRead {
	const { text, cut } = params
	if (cut) return { faults: [ANSWER_FAULTS.cut] }

	let value: unknown
	try {
		value = JSON.parse(lastAnswerBlockOf({ text }) ?? text)
	} catch {
		// the caught message quotes the agent's text: never passed on
		return { faults: [ANSWER_FAULTS.noJson] }
	}

	const faults = schemaFaultsOf({
		value,
		schema: answerSchema,
		schemas: { 'judgement-answer.schema.json': answerSchema },
	})
	if (faults.length > 0) return { faults: faultLinesOf({ faults }) }
	return { answer: value as JudgementAnswer }
}

/** Each claim with what the engine can stand behind: never better than the agent said. */
export function settledClaimsOf(params: {
	answer: { claims: readonly JudgementClaim[] }
	subject: JudgementSubject
	repository: string
	refusedLooks: number
}): readonly SettledClaim[] {
	const { answer, subject, repository, refusedLooks } = params
	const lineCount = lineCountOf({ text: subject.text })

	return answer.claims.map(function settledOf(claim) {
		const isProven =
			isLineOf({ line: claim.line, count: lineCount }) &&
			isBackedBy({ claim, repository, refusedLooks })
		return { ...claim, settled: isProven ? claim.result : ('unproven' as const) }
	})
}

/** The content of the last block marked as JSON, or undefined when there is none. */
function lastAnswerBlockOf(params: { text: string }): string | undefined {
	let open: { fence: string; language: string; lines: string[] } | undefined
	let last: string | undefined
	for (const line of params.text.split('\n')) {
		if (open === undefined) {
			const [, fence, language = ''] = FENCE_OPENING_PATTERN.exec(line) ?? []
			if (fence !== undefined) open = { fence, language: language.toLowerCase(), lines: [] }
			continue
		}
		const closing = FENCE_CLOSING_PATTERN.exec(line)?.[1]
		if (closing === undefined || closing.length < open.fence.length) {
			open.lines.push(line)
			continue
		}
		if (open.language === ANSWER_LANGUAGE) last = open.lines.join('\n')
		open = undefined
	}
	// a block left open is still the last one: it must not give way to an earlier draft
	return open?.language === ANSWER_LANGUAGE ? open.lines.join('\n') : last
}

/** How many lines a text has: a last newline ends a line and starts none. */
export function lineCountOf(params: { text: string }): number {
	const { text } = params
	return text === '' ? 0 : text.replace(/\n$/u, '').split('\n').length
}

/** Whether a text of `count` lines has the line numbered `line`. */
export function isLineOf(params: { line: number; count: number }): boolean {
	const { line, count } = params
	return line >= 1 && line <= count
}

/** Whether what a claim says rests on something: its place, or a search nothing was refused to. */
function isBackedBy(params: {
	claim: JudgementClaim
	repository: string
	refusedLooks: number
}): boolean {
	const { claim, repository, refusedLooks } = params
	switch (claim.result) {
		case 'holds':
		case 'differs':
			return claim.at !== undefined && isPlaceInside({ place: claim.at, repository })
		case 'not-found':
		case 'absent':
			return refusedLooks === 0
	}
}

/** The file and lines `path:line` or `path:from-to` names; undefined for any other form and a backwards range. */
export function placeOf(params: {
	place: string
}): { path: string; from: number; to: number } | undefined {
	const [, path, from, to = from] = PLACE_PATTERN.exec(params.place) ?? []
	if (path === undefined || from === undefined || Number(from) > Number(to)) return undefined
	return { path, from: Number(from), to: Number(to) }
}

/** Whether `path:line` or `path:from-to` names lines of a file that is really inside the repository. */
function isPlaceInside(params: { place: string; repository: string }): boolean {
	const { repository } = params
	const place = placeOf({ place: params.place })
	if (place === undefined) return false
	const { path, from, to } = place
	try {
		// not joined: that would fold a `..` before the link in front of it is followed
		const file = realpathSync.native(isAbsolute(path) ? path : `${repository}${sep}${path}`)
		const inner = relative(realpathSync.native(repository), file)
		if (inner === '..' || inner.startsWith(`..${sep}`) || isAbsolute(inner)) return false
		if (!statSync(file).isFile()) return false
		const count = lineCountOf({ text: readFileSync(file, 'utf8') })
		return isLineOf({ line: from, count }) && isLineOf({ line: to, count })
	} catch {
		return false
	}
}
