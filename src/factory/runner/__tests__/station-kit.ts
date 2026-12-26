/** What the pure station cases share: a `Prime` at any walk position, and a vocabulary written out here, never read from `src/lib`. */
import type { ModelTierMap } from '../../../lib/models/model-tiers.types.ts'
import type { LotStatusStationKind } from '../../json-schema/generated/lot-status.schema.generated.ts'
import type { Prime } from '../../json-schema/generated/prime.schema.generated.ts'
import type { RunnerVocabulary } from '../station/station-run.types.ts'

/** The worktree and lot folder of every `Prime` of the kit. */
export const PRIME_WORKTREE = '/work/lot-a'
export const PRIME_LOT_FOLDER = '/store/lot-a'

/** The fixed path the kit's vocabulary names as its stations page. */
export const VOCABULARY_DEFINITION_PAGE = '/cli/skills/dialecte-lot/references/stations.md'

const CHECKED_AT = '2026-10-28'

const CLAUDE_TIERS: ModelTierMap = {
	vendors: {
		anthropic: {
			checkedAt: CHECKED_AT,
			tiers: {
				fast: { model: 'Haiku 5.5' },
				standard: { model: 'Sonnet 5.5' },
				strong: { model: 'Opus 5.5' },
				frontier: { model: 'Fable 5.2' },
			},
		},
		openai: { checkedAt: CHECKED_AT, tiers: tierRowOf('model-o') },
		google: { checkedAt: CHECKED_AT, tiers: tierRowOf('model-g') },
		microsoft: { checkedAt: CHECKED_AT, tiers: tierRowOf('model-m') },
	},
}

function tierRowOf(model: string): ModelTierMap['vendors']['openai']['tiers'] {
	return {
		fast: { model },
		standard: { model },
		strong: { model },
		frontier: { model },
	}
}

/** What `primeFixtureOf` changes: the walk position, the printed parts, and any field of the `Prime`. */
export type PrimeFixtureParams = {
	station?: string | null
	kind?: LotStatusStationKind
	step?: number | null
	round?: number | null
	attempt?: number | null
	worktree?: string | null
	scope?: readonly string[]
	findings?: Prime['findings']
	questions?: Prime['questions']
	plan?: string | null
	design?: string | null
	thenLine?: string | null
	next?: string | null
}

/** A `Prime` of the lot `lot-a`, the walk at the station asked (`test-writer` step 1 unless said). */
export function primeFixtureOf(params: PrimeFixtureParams = {}): Prime {
	const station = params.station === undefined ? 'test-writer' : params.station
	return {
		lot: 'lot-a',
		state: 'working',
		since: '2026-12-25T00:00:00.000Z',
		effort: 'medium',
		design: null,
		repository: '/work',
		worktree: params.worktree === undefined ? PRIME_WORKTREE : params.worktree,
		branch: 'feat/lot-a',
		base: { ref: 'main', commit: 'a'.repeat(40) },
		station: {
			kind: params.kind ?? 'station',
			station,
			check: null,
			step: params.step === undefined ? (params.round === undefined ? 1 : null) : params.step,
			round: params.round === undefined ? null : params.round,
			why: 'the walk names it',
			unplaced: 0,
			noEnd: [],
		},
		attempt: params.attempt === undefined ? 1 : params.attempt,
		next:
			params.next === undefined
				? 'dialecte lot station lot-a start test-writer --step 1'
				: params.next,
		also: [],
		questions: params.questions ?? [],
		findings: params.findings ?? [],
		scope: params.scope ?? ['src/a.ts'],
		previous: { from: null, entries: [] },
		session: {
			started: null,
			steps: 0,
			rounds: 0,
			stations: 0,
			tokens: { value: null, exact: true, notExact: 0, stations: 0 },
			budget: { steps: 2, rounds: 2 },
			due: null,
			renew: null,
			running: null,
		},
		handedOver: null,
		files: {
			brief: `${PRIME_LOT_FOLDER}/brief.json`,
			plan: params.plan === undefined ? `${PRIME_LOT_FOLDER}/plan.md` : params.plan,
			design: params.design === undefined ? `${PRIME_LOT_FOLDER}/design.md` : params.design,
		},
		thenLine: params.thenLine === undefined ? null : params.thenLine,
	}
}

const JUDGING_STATIONS = ['test-reviewer', 'reviewer', 'independent-reviewer']

/** The stations the kit's vocabulary holds a section for: the runnable ones, written out. */
const DEFINED_STATIONS = [
	'test-writer',
	'test-reviewer',
	'implementer',
	'reviewer',
	'fixer',
	'independent-reviewer',
]

/** A vocabulary written out in the kit: the Claude tiers, an alias reader, the limits 80 and 6, a two-line section per station. */
export function vocabularyFixtureOf(): RunnerVocabulary {
	return {
		tiers: CLAUDE_TIERS,
		hosts: [
			{
				agent: 'claude-code',
				vendors: ['anthropic'],
				anyOf: [],
				signatures: [],
				processMarkers: [],
			},
		],
		modelAlias(name) {
			const word = name.split(' ')[0]?.toLowerCase()
			return word !== undefined && ['haiku', 'sonnet', 'opus', 'fable'].includes(word)
				? word
				: undefined
		},
		judges(station) {
			return JUDGING_STATIONS.includes(station)
		},
		wordLimit: 80,
		moneyDecimals: 6,
		decimalPattern: /^\d+(\.\d+)?$/u,
		tokenTotal(parts) {
			return parts.input + parts.output + parts.cacheRead + parts.cacheWrite
		},
		escape(text) {
			return Array.from(text, function escaped(character) {
				const code = character.codePointAt(0) ?? 0
				return code < 0x20 || code === 0x7f ? `\\u{${code.toString(16)}}` : character
			}).join('')
		},
		definitionOf(station) {
			if (!DEFINED_STATIONS.includes(station)) return undefined
			return [`- Fixture definition of ${station}.`, '- It does its one job.']
		},
		definitionPage: VOCABULARY_DEFINITION_PAGE,
	}
}
