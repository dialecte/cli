import { NEVER_LINE, STATIONS } from '../../../lib/stations/station-agents.constants.ts'
import { commandListLinesOf } from './command-list-lines.ts'
import { STATION_PROMPT_LINES, STATION_REVIEW_LINES } from './station-prompt.constants.ts'
import { filledOf } from './template-fill.ts'

import type { Prime } from '../../json-schema/generated/prime.schema.generated.ts'
import type { RunnableStation, StationVerdicts } from './station-run.types.ts'

/** The prompt of a station run: its position, its embedded definition, the lot's files, scope, findings and questions. */
export function stationPromptOf(params: {
	prime: Prime
	station: RunnableStation
	/** The lines of the station's section of the running cli's stations page. */
	definition: readonly string[]
	verdicts: StationVerdicts
	/** How the run goes: the print form has no shell, so it is told of no command. */
	form: 'session' | 'print'
}): string {
	const { prime, station, definition, verdicts, form } = params
	const lines = STATION_PROMPT_LINES
	const indent = lines.entryIndent
	return [
		filledOf({
			template: lines.run,
			values: {
				station,
				lot: prime.lot,
				position: positionOf({ prime }),
				attempt:
					prime.attempt === null
						? ''
						: filledOf({ template: lines.attempt, values: { attempt: prime.attempt } }),
			},
		}),
		filledOf({ template: lines.definition, values: { station } }),
		...definition.map(function indented(line) {
			return `${lines.definitionIndent}${line}`
		}),
		workLineOf({ prime }),
		...sectionOf({
			header: prime.scope.length === 0 ? undefined : lines.scope,
			entries: prime.scope.map(function scopeEntry(entry) {
				return indent + entry
			}),
			count: prime.scope.length,
		}),
		...sectionOf({
			header: prime.findings.length === 0 ? undefined : lines.findings,
			entries: prime.findings.map(function findingLine(finding) {
				return (
					indent +
					filledOf({
						template: lines.finding,
						values: { ...finding, round: finding.round ?? lines.findingNoRound },
					})
				)
			}),
			count: prime.findings.length,
		}),
		...sectionOf({
			header: prime.questions.length === 0 ? undefined : lines.questions,
			entries: prime.questions.map(function questionLine(question) {
				return indent + filledOf({ template: lines.question, values: question })
			}),
			count: prime.questions.length,
		}),
		...shellLinesOf({ station, form }),
		...localTestsLinesOf({ prime, station, form }),
		lines.record,
		NEVER_LINE,
		...verdictLinesOf({ verdicts }),
	].join('\n')
}

/** What the run is told of the shell: the station's commands, or that there is none. */
function shellLinesOf(params: {
	station: RunnableStation
	form: 'session' | 'print'
}): readonly string[] {
	const { station, form } = params
	if (form === 'print') return [STATION_PROMPT_LINES.shellDenied]
	const isReview = accessOf({ station }) === 'review'
	return [...commandListLinesOf({ station }), ...(isReview ? STATION_REVIEW_LINES : [])]
}

/** The lot's local test set, for a station that edits and has a shell; none when the prime names no set. */
function localTestsLinesOf(params: {
	prime: Prime
	station: RunnableStation
	form: 'session' | 'print'
}): readonly string[] {
	const { prime, station, form } = params
	const { tests } = prime
	if (tests === undefined || form === 'print' || accessOf({ station }) !== 'edit') return []
	return [filledOf({ template: STATION_PROMPT_LINES.localTests, values: { tests } })]
}

function accessOf(params: { station: RunnableStation }) {
	return STATIONS.find(function namedAs(definition) {
		return definition.name === params.station
	})?.access
}

function positionOf(params: { prime: Prime }): string {
	const { step, round } = params.prime.station ?? { step: null, round: null }
	const lines = STATION_PROMPT_LINES
	if (step !== null) return filledOf({ template: lines.step, values: { step } })
	if (round !== null) return filledOf({ template: lines.round, values: { round } })
	return ''
}

function workLineOf(params: { prime: Prime }): string {
	const { files, worktree } = params.prime
	const lines = STATION_PROMPT_LINES
	return [
		filledOf({ template: lines.work, values: { worktree: worktree ?? '', brief: files.brief } }),
		files.plan === null ? '' : filledOf({ template: lines.plan, values: { plan: files.plan } }),
		files.design === null
			? ''
			: filledOf({ template: lines.design, values: { design: files.design } }),
	].join('')
}

function sectionOf(params: {
	header: string | undefined
	entries: readonly string[]
	count: number
}): readonly string[] {
	const { header, entries, count } = params
	if (header === undefined) return []
	return [filledOf({ template: header, values: { count } }), ...entries]
}

function verdictLinesOf(params: { verdicts: StationVerdicts }): readonly string[] {
	const { words, required } = params.verdicts
	if (words.length === 0) return []
	const lines = STATION_PROMPT_LINES
	return [
		filledOf({
			template: required ? lines.verdictRequired : lines.verdictOptional,
			values: { words: words.join(lines.verdictSeparator) },
		}),
	]
}
