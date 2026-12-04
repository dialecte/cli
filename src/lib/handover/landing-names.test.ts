/**
 * The model-name holds of a landing, pure: the names (the tier map's, then the lot's recorded ones), how a name is
 * matched, the four predicates (commit, changes, title, body) and the body's lines above the kept part. Tier names are
 * read from the tier map; recorded values are made up.
 */
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { RENDERER_COMMENT_PATTERN } from '../change-request/change-request.constants.ts'
import { aboveKeptLines, linesAboveKept } from '../change-request/sent-body.ts'
import { NO_NAME_MODEL, SHARED_SKILLS_KEY } from '../command-map/public-names.constants.ts'
import { registryNames } from '../command-map/public-names.ts'
import { HOST_VENDOR_NAMES } from '../host/host.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { MODEL_TIERS, VENDOR_HOSTS, VENDOR_IDS } from '../models/model-tiers.constants.ts'
import { AGENT_SKILL_FOLDERS } from '../skills/sync-skills.constants.ts'
import { CLAUDE_MODEL_ALIASES } from '../stations/station-agents.constants.ts'

import { describe, expect, it } from 'vitest'

import type { LotCommit } from '../rules/commit-messages.types.ts'
import type { LandingNameFault } from './landing-names.types.ts'

/** The models of the tier map but the no-name sentinel, in map order. */
function mapModels(): string[] {
	return Object.values(MODEL_TIERS.vendors)
		.flatMap((vendor) => Object.values(vendor.tiers))
		.map((tier) => tier.model)
		.filter((model) => model !== NO_NAME_MODEL)
}

/** The first word of each model of the tier map that holds a space, in map order. */
function mapFirstWords(): string[] {
	return mapModels()
		.filter((model) => model.includes(' '))
		.map((model) => model.split(' ')[0])
}

/** The first model of the tier map that holds a space. */
function spacedModel(): string {
	const model = mapModels().find((name) => name.includes(' '))
	if (model === undefined) throw new Error('no spaced model in the tier map')
	return model
}

/** The names without duplicates, case ignored, the first spelling kept. */
function dedupedIgnoringCase(names: readonly string[]): string[] {
	const seen = new Set<string>()
	return names.filter((name) => {
		const key = name.toLowerCase()
		if (seen.has(key)) return false
		seen.add(key)
		return true
	})
}

const SPACED = spacedModel()
const FIRST_WORD = SPACED.split(' ')[0]
const NAMES = ['model-y']

/** A lot folder whose `events.jsonl` holds `events` (none when undefined). */
function lotFolderWith(events: Record<string, unknown>[] | undefined): string {
	const folder = temporaryFolder('dialecte-landing-names-')
	if (events !== undefined)
		writeFileSync(
			join(folder, 'events.jsonl'),
			events.map((event) => `${JSON.stringify(event)}\n`).join(''),
		)
	return folder
}

/** A station event of `kind`. */
function stationEvent(params: { kind: string; vendor?: unknown; model?: unknown }) {
	const { kind, ...fields } = params
	return { at: '2026-11-01T10:00:00.000Z', kind, station: 'implementer', ...fields }
}

/** A commit of the lot with `message`. */
function commitOf(params: { sha: string; message: string }): LotCommit {
	const person = { name: 'Lot Person', mail: 'lot@example.test' }
	return { ...params, author: person, committer: person, trailers: [] }
}

describe('landingNamesOf', () => {
	it('a lot with no events file → the tier models in map order, then their first words', async () => {
		const { landingNamesOf } = await import('./landing-names.ts')
		expect(landingNamesOf({ lotFolder: lotFolderWith(undefined) })).toEqual({
			names: dedupedIgnoringCase([...mapModels(), ...mapFirstWords()]),
		})
	})

	it('the no-name sentinel of the tier map → left out of the names', async () => {
		const { landingNamesOf } = await import('./landing-names.ts')
		expect(landingNamesOf({ lotFolder: lotFolderWith(undefined) })).toEqual({
			names: expect.not.arrayContaining([NO_NAME_MODEL]),
		})
	})

	it('the vendor and model of a station start and end → added after the tier names, trimmed, empty ones dropped, no duplicate whatever the case', async () => {
		const { landingNamesOf } = await import('./landing-names.ts')
		const lotFolder = lotFolderWith([
			stationEvent({ kind: 'station.start', vendor: 'vendor-x', model: 'model-y' }),
			stationEvent({ kind: 'station.end', vendor: ' VENDOR-X ', model: '   ' }),
			stationEvent({ kind: 'station.end', vendor: '', model: 'Model-Y' }),
		])

		expect(landingNamesOf({ lotFolder })).toEqual({
			names: dedupedIgnoringCase([...mapModels(), ...mapFirstWords(), 'vendor-x', 'model-y']),
		})
	})

	it('a recorded vendor or model that is no string → ignored', async () => {
		const { landingNamesOf } = await import('./landing-names.ts')
		const lotFolder = lotFolderWith([
			stationEvent({ kind: 'station.start', vendor: 7, model: null }),
		])

		expect(landingNamesOf({ lotFolder })).toEqual({
			names: dedupedIgnoringCase([...mapModels(), ...mapFirstWords()]),
		})
	})

	it('an events file that cannot be read → the unreadable refusal naming the file, never a throw', async () => {
		const { landingNamesOf } = await import('./landing-names.ts')
		const { LANDING_NAME_LINES } = await import('./landing-names.constants.ts')
		const lotFolder = lotFolderWith([stationEvent({ kind: 'station.start', vendor: 'vendor-x' })])
		const file = join(lotFolder, 'events.jsonl')
		chmodSync(file, 0o000)

		const [beforeFile] = LANDING_NAME_LINES.unreadable.split('{file}')
		expect(landingNamesOf({ lotFolder })).toEqual({
			refusal: expect.stringContaining(`${beforeFile}${file})`),
		})
	})

	/** What an events path that holds no readable file must give: the refusal, built from the constants at run time. */
	type NotAFileRow = {
		title: string
		fixture: (file: string) => void
		expected: (params: { file: string; template: string; reason: string }) => { refusal: unknown }
	}

	function exactRefusal(params: { file: string; template: string; reason: string }) {
		const { file, template, reason } = params
		return { refusal: fillMessage({ template, values: { file, reason } }) }
	}

	function refusalNamingFile(params: { file: string; template: string }) {
		const [beforeFile] = params.template.split('{file}')
		return { refusal: expect.stringContaining(`${beforeFile}${params.file})`) }
	}

	const NOT_A_FILE_ROWS: NotAFileRow[] = [
		{
			title:
				'a folder standing at the events path → the unreadable refusal naming the path, no names',
			fixture: (file) => mkdirSync(file),
			expected: exactRefusal,
		},
		{
			title:
				'a link to a folder at the events path → the unreadable refusal naming the path, no names',
			fixture: (file) => {
				mkdirSync(join(dirname(file), 'elsewhere'))
				symlinkSync('elsewhere', file)
			},
			expected: exactRefusal,
		},
		{
			title:
				'a link to nothing at the events path → the unreadable refusal naming the path, no names',
			fixture: (file) => symlinkSync('gone.jsonl', file),
			expected: refusalNamingFile,
		},
	]

	it.each(NOT_A_FILE_ROWS)('$title', async ({ fixture, expected }) => {
		const { landingNamesOf } = await import('./landing-names.ts')
		const { LANDING_NAME_LINES, EVENTS_NOT_A_FILE_REASON } =
			await import('./landing-names.constants.ts')
		const lotFolder = temporaryFolder('dialecte-landing-names-')
		const file = join(lotFolder, 'events.jsonl')
		fixture(file)

		expect(landingNamesOf({ lotFolder })).toEqual(
			expected({ file, template: LANDING_NAME_LINES.unreadable, reason: EVENTS_NOT_A_FILE_REASON }),
		)
	})

	it('a link to a readable events file at the events path → the file is read, its recorded vendor added to the names', async () => {
		const { landingNamesOf } = await import('./landing-names.ts')
		const target = join(
			lotFolderWith([stationEvent({ kind: 'station.start', vendor: 'vendor-x' })]),
			'events.jsonl',
		)
		const lotFolder = temporaryFolder('dialecte-landing-names-')
		symlinkSync(target, join(lotFolder, 'events.jsonl'))

		expect(landingNamesOf({ lotFolder })).toEqual({
			names: dedupedIgnoringCase([...mapModels(), ...mapFirstWords(), 'vendor-x']),
		})
	})
})

describe('tierModelNames', () => {
	it('the tier map → its models in map order, then the first word of each that holds a space, not lowercased nor deduplicated', async () => {
		const { tierModelNames } = await import('../models/model-names.ts')
		expect(tierModelNames()).toEqual([...mapModels(), ...mapFirstWords()])
	})
})

describe('registryNames', () => {
	it('the registries → the list as before the tier names moved: lowercase, no duplicate', () => {
		const expected = [
			...VENDOR_IDS,
			...mapModels(),
			...mapFirstWords(),
			...CLAUDE_MODEL_ALIASES,
			...VENDOR_HOSTS.map((host) => host.agent),
			...VENDOR_HOSTS.filter((host) => host.agent.includes('-')).map(
				(host) => host.agent.split('-')[0],
			),
			...Object.keys(AGENT_SKILL_FOLDERS).filter((key) => key !== SHARED_SKILLS_KEY),
			...HOST_VENDOR_NAMES,
		].map((name) => name.toLowerCase())

		expect(registryNames()).toEqual([...new Set(expected)])
	})
})

type MatchCase = {
	title: string
	names: string[]
	text: string
	fault: LandingNameFault | undefined
}

const MATCH_CASES: MatchCase[] = [
	{
		title: 'a whole word → a fault',
		names: NAMES,
		text: 'built with model-y today',
		fault: { where: 'title', name: 'model-y' },
	},
	{
		title: 'a name in capitals → a fault naming it as the text spells it',
		names: NAMES,
		text: 'built with MODEL-Y today',
		fault: { where: 'title', name: 'MODEL-Y' },
	},
	{
		title: 'a letter before the name → no fault',
		names: NAMES,
		text: 'built with xmodel-y',
		fault: undefined,
	},
	{
		title: 'a digit after the name → no fault',
		names: NAMES,
		text: 'built with model-y2',
		fault: undefined,
	},
	{
		title: 'an underscore after the name → no fault',
		names: NAMES,
		text: 'built with model-y_',
		fault: undefined,
	},
	{
		title: 'a name bounded by a slash → a fault',
		names: NAMES,
		text: 'built with a/model-y/b',
		fault: { where: 'title', name: 'model-y' },
	},
	{
		title: 'the first word of a tier model inside a hyphenated id → a fault naming the word',
		names: [FIRST_WORD],
		text: `built with ${FIRST_WORD}-x today`,
		fault: { where: 'title', name: FIRST_WORD },
	},
	{
		title: 'the first word of a tier model glued to a letter → no fault',
		names: [FIRST_WORD],
		text: `built with ${FIRST_WORD}s today`,
		fault: undefined,
	},
	{
		title:
			'a name that holds a shorter one (an id and its variant) → the longer reported whole, whichever is listed first',
		names: ['vendor-x', 'vendor-x-long'],
		text: 'built with vendor-x-long today',
		fault: { where: 'title', name: 'vendor-x-long' },
	},
	{
		title: 'a name with a regex character → matched literally',
		names: ['model.y'],
		text: 'built with modelxy and model.y',
		fault: { where: 'title', name: 'model.y' },
	},
	{
		title: 'no name at all → no fault',
		names: [],
		text: 'built with model-y today',
		fault: undefined,
	},
]

describe('how a name is matched', () => {
	for (const testCase of MATCH_CASES)
		it(testCase.title, async () => {
			const { titleNameFault } = await import('./landing-names.ts')
			expect(titleNameFault({ names: testCase.names, title: testCase.text })).toEqual(
				testCase.fault,
			)
		})
})

describe('commitNameFault', () => {
	const cases: {
		title: string
		commits: LotCommit[]
		fault: LandingNameFault | undefined
	}[] = [
		{
			title:
				'two commits naming a model → the first commit, its first naming line, its first match',
			commits: [
				commitOf({
					sha: 'a'.repeat(40),
					message: 'feat(x): x\n\nclean line\nuses model-y and vendor-x\nalso vendor-x',
				}),
				commitOf({ sha: 'b'.repeat(40), message: 'fix(x): model-y again' }),
			],
			fault: { where: 'commit', sha: 'a'.repeat(40), line: 4, name: 'model-y' },
		},
		{
			title: 'only the second commit naming a model → the second, its subject being line 1',
			commits: [
				commitOf({ sha: 'a'.repeat(40), message: 'feat(x): x' }),
				commitOf({ sha: 'b'.repeat(40), message: 'fix(x): MODEL-Y again' }),
			],
			fault: { where: 'commit', sha: 'b'.repeat(40), line: 1, name: 'MODEL-Y' },
		},
		{
			title: 'commits naming nothing → no fault',
			commits: [commitOf({ sha: 'a'.repeat(40), message: 'feat(x): x\n\nclean' })],
			fault: undefined,
		},
		{ title: 'no commit → no fault', commits: [], fault: undefined },
	]

	for (const testCase of cases)
		it(testCase.title, async () => {
			const { commitNameFault } = await import('./landing-names.ts')
			expect(
				commitNameFault({ names: ['vendor-x', 'model-y'], commits: testCase.commits }),
			).toEqual(testCase.fault)
		})
})

describe('changesNameFault', () => {
	const cases: {
		title: string
		entries: { file: string; text: string }[]
		fault: LandingNameFault | undefined
	}[] = [
		{
			title: 'entries in path order, two naming a model → the first of them, its first naming line',
			entries: [
				{ file: 'changes/a.md', text: 'Fixes x.\n' },
				{ file: 'changes/b.md', text: 'Fixes x.\n\nWorks with model-y.\n' },
				{ file: 'changes/c.md', text: 'model-y\n' },
			],
			fault: { where: 'changes', file: 'changes/b.md', line: 3, name: 'model-y' },
		},
		{
			title: 'entries naming nothing → no fault',
			entries: [{ file: 'changes/a.md', text: 'Fixes x.\n' }],
			fault: undefined,
		},
		{ title: 'no entry → no fault', entries: [], fault: undefined },
	]

	for (const testCase of cases)
		it(testCase.title, async () => {
			const { changesNameFault } = await import('./landing-names.ts')
			expect(changesNameFault({ names: NAMES, entries: testCase.entries })).toEqual(testCase.fault)
		})
})

describe('titleNameFault', () => {
	it('a title naming a model → a fault with the name as spelled and no line', async () => {
		const { titleNameFault } = await import('./landing-names.ts')
		expect(titleNameFault({ names: NAMES, title: 'fix(x): Model-Y answers' })).toEqual({
			where: 'title',
			name: 'Model-Y',
		})
	})

	it('a title naming nothing → no fault', async () => {
		const { titleNameFault } = await import('./landing-names.ts')
		expect(titleNameFault({ names: NAMES, title: 'fix(x): x answers' })).toBeUndefined()
	})
})

const TEMPLATE = `### Summary

<!-- dialecte:summary -->

<!-- dialecte:kept -->
### For the reviewer

- [ ] The code is reviewed
`

/** A rendered body: a renderer comment, blanks, a summary line, then the kept heading and the person's part. */
function bodyWith(params: { summary: string; kept: string }): string {
	return `<!-- dialecte: rendered from the lot's records -->

### Summary

${params.summary}

### For the reviewer

${params.kept}
`
}

describe('bodyNameFault', () => {
	it('a name in the kept part only → no fault', async () => {
		const { bodyNameFault } = await import('./landing-names.ts')
		const body = bodyWith({ summary: 'X lands.', kept: 'Checked with model-y.' })

		expect(bodyNameFault({ names: NAMES, template: TEMPLATE, body })).toBeUndefined()
	})

	it('a name above the kept part → its line number in the whole body, the comment and blank lines counted', async () => {
		const { bodyNameFault } = await import('./landing-names.ts')
		const body = bodyWith({ summary: 'X lands with model-y.', kept: 'Checked.' })

		expect(bodyNameFault({ names: NAMES, template: TEMPLATE, body })).toEqual({
			where: 'body',
			line: 5,
			name: 'model-y',
		})
	})

	it('a name above and another in the kept part → the one above', async () => {
		const { bodyNameFault } = await import('./landing-names.ts')
		const body = bodyWith({ summary: 'X lands with vendor-x.', kept: 'Checked with model-y.' })

		expect(bodyNameFault({ names: ['model-y', 'vendor-x'], template: TEMPLATE, body })).toEqual({
			where: 'body',
			line: 5,
			name: 'vendor-x',
		})
	})

	it('a name in a renderer comment line above the kept part → a fault: a comment is counted, not skipped', async () => {
		const { bodyNameFault } = await import('./landing-names.ts')
		const body = `<!-- dialecte: rendered by model-y -->\n\n### Summary\n\nX lands.\n\n### For the reviewer\n\nChecked.\n`

		expect(bodyNameFault({ names: NAMES, template: TEMPLATE, body })).toEqual({
			where: 'body',
			line: 1,
			name: 'model-y',
		})
	})

	it('the placeholder body an earlier landing wrote → no fault, whatever it holds', async () => {
		const { bodyNameFault } = await import('./landing-names.ts')
		const body = 'Lot model-y. The full suite runs on CI; the merge queue lands it.'

		expect(bodyNameFault({ names: NAMES, template: TEMPLATE, body })).toBeUndefined()
	})

	it('a body with no kept heading → every line is above it', async () => {
		const { bodyNameFault } = await import('./landing-names.ts')
		const body = 'X lands.\n\nWith model-y.\n'

		expect(bodyNameFault({ names: NAMES, template: TEMPLATE, body })).toEqual({
			where: 'body',
			line: 3,
			name: 'model-y',
		})
	})
})

describe('linesAboveKept', () => {
	const body = bodyWith({ summary: 'X lands.', kept: 'Checked.' })

	it('a body with blanks, a renderer comment and a kept part → the lines above the kept heading with their 1-based numbers', () => {
		expect(linesAboveKept({ template: TEMPLATE, body })).toEqual([
			{ line: 1, text: "<!-- dialecte: rendered from the lot's records -->" },
			{ line: 2, text: '' },
			{ line: 3, text: '### Summary' },
			{ line: 4, text: '' },
			{ line: 5, text: 'X lands.' },
			{ line: 6, text: '' },
		])
	})

	it('the same body → the same region as aboveKeptLines reads, blank and comment lines aside', () => {
		expect(
			linesAboveKept({ template: TEMPLATE, body })
				.map((entry) => entry.text)
				.filter((text) => text.trim() !== '' && !RENDERER_COMMENT_PATTERN.test(text.trim())),
		).toEqual(aboveKeptLines({ template: TEMPLATE, body }))
	})

	it('the placeholder body → no line', () => {
		const placeholder = 'Lot x. The full suite runs on CI; the merge queue lands it.'

		expect(linesAboveKept({ template: TEMPLATE, body: placeholder })).toEqual([])
	})

	it('a body with no anchor → every line, numbered from 1', () => {
		expect(linesAboveKept({ template: TEMPLATE, body: 'a\n\nb' })).toEqual([
			{ line: 1, text: 'a' },
			{ line: 2, text: '' },
			{ line: 3, text: 'b' },
		])
	})
})
