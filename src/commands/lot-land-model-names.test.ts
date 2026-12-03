/**
 * `dialecte lot land <id>`: a lot whose commit messages, changelog entries, rendered title or rendered body (above its
 * kept part) name a tier-map model or a vendor or model recorded on its stations is refused before anything is pushed
 * (the commit and changes holds, before any entry or rebase; the title and body holds, before the push). Tier names are
 * read from the tier map; recorded values are made up.
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { changeRequestUrlOf, recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import { cloneRepository, git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { NO_NAME_MODEL } from '../lib/command-map/public-names.constants.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { MODEL_TIERS } from '../lib/models/model-tiers.constants.ts'
import { runLotBrief } from './lot-brief.ts'
import { runLotLand } from './lot-land.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOUN = 'change request'

/** The first model of the tier map that holds a space: its first word is a tier name the lot must not use. */
function spacedModel(): string {
	const model = Object.values(MODEL_TIERS.vendors)
		.flatMap((vendor) => Object.values(vendor.tiers))
		.map((tier) => tier.model)
		.filter((name) => name !== NO_NAME_MODEL)
		.find((name) => name.includes(' '))
	if (model === undefined) throw new Error('no spaced model in the tier map')
	return model
}

const TIER_WORD = spacedModel().split(' ')[0]

/** A station event of the lot's events file, recording a made-up vendor and model. */
const STATION_START = {
	at: '2026-11-01T10:00:00.000Z',
	kind: 'station.start',
	station: 'implementer',
	vendor: 'vendor-x',
	model: 'model-y',
}

type LotSetup = {
	/** The lot commit's message; the lot's own when left out. */
	message?: string
	/** Files the lot's commit writes besides `src/x.ts`. */
	lotFiles?: Record<string, string>
	/** Files main holds besides the template, before the lot is cut. */
	mainFiles?: Record<string, string>
	/** Paths the lot's commit deletes. */
	lotDeletes?: string[]
	/** Brief fields over the lot's public text. */
	brief?: Record<string, unknown>
	/** The station events the lot recorded. */
	events?: Record<string, unknown>[]
}

/**
 * A store lot a landing can read (its template, records and tests on its worktree), its commit reworded as the setup
 * says, its station events written, the repository pushed to a bare origin whose main then moves on (a landing that
 * rebased would move the lot's HEAD).
 */
function landableLot(setup: LotSetup = {}) {
	const lot = changeRequestLot({
		lotFiles: {
			'changes/x.md': '### Added\n\n- `x` answers one.\n',
			...setup.lotFiles,
		},
		brief: setup.brief,
		mainFiles: setup.mainFiles,
		lotDeletes: setup.lotDeletes,
	})
	if (setup.message !== undefined)
		git({ root: lot.worktree, args: ['commit', '-q', '--amend', '-m', setup.message] })
	if (setup.events !== undefined)
		writeFileSync(
			join(lot.lotFolder, 'events.jsonl'),
			setup.events.map((event) => `${JSON.stringify(event)}\n`).join(''),
		)
	const origin = git({ root: lot.worktree, args: ['remote', 'get-url', 'origin'] }).trim()
	moveOriginMain(origin)
	return { ...lot, sha: git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim(), origin }
}

/** Another clone of origin pushes a commit to its main: origin's main is ahead of the lot's base. */
function moveOriginMain(origin: string): void {
	const other = cloneRepository({
		origin,
		into: join(temporaryFolder('dialecte-land-origin-'), 'other'),
	})
	writeFiles({ root: other, files: { 'docs/other.md': 'other\n' } })
	git({ root: other, args: ['add', '-A'] })
	git({ root: other, args: ['commit', '-qm', 'docs: other'] })
	git({ root: other, args: ['push', '-q', 'origin', 'main'] })
}

type Lot = ReturnType<typeof landableLot>

/** The landing of the lot, then what the host was asked, what origin holds, the lot's HEAD and its landing record. */
function landedFrom(params: { lot: Lot; host?: ReturnType<typeof recordingHost> }) {
	const { lot } = params
	const host = params.host ?? recordingHost()
	const landed = runLotLand({ cwd: lot.worktree, argv: [LOT_NAME], host: host.host })
	return {
		landed,
		changed: host.calls.filter((call) => /^(open|edit) /.test(call)),
		pushed: git({
			root: lot.workspace.repository,
			args: ['ls-remote', '--heads', 'origin', 'feat/x'],
		}).trim(),
		head: git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim(),
		landing: existsSync(join(lot.lotFolder, 'landing.json')),
		host,
	}
}

/** What a refused landing leaves before any entry, rebase or push: nothing. */
function untouched(lot: Lot) {
	return { changed: [], pushed: '', head: lot.sha, landing: false }
}

function escapedForPattern(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** The refusal of `template` filled with `values`, the keys of `patterns` standing for a pattern each. */
function refusalPattern(params: {
	template: string
	values: Record<string, string>
	patterns?: Record<string, string>
}): RegExp {
	const marks = Object.fromEntries(
		Object.keys(params.patterns ?? {}).map((key) => [key, `@@${key}@@`]),
	)
	let text = escapedForPattern(
		fillMessage({ template: params.template, values: { ...params.values, ...marks } }),
	)
	for (const [key, pattern] of Object.entries(params.patterns ?? {}))
		text = text.replaceAll(`@@${key}@@`, pattern)
	return new RegExp(text)
}

const NOUNS = { changeRequestNoun: NOUN }

describe('dialecte lot land: the model names of the lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a commit message line naming a tier model → exit 1 with the commit text; no entry, no landing record, nothing pushed, HEAD not rebased', async () => {
		const { LANDING_NAME_LINES } = await import('../lib/handover/landing-names.constants.ts')
		const lot = landableLot({
			message: `feat(x): x answers one\n\nA clean line.\nWorks with ${TIER_WORD} too.\n`,
		})

		const result = landedFrom({ lot })

		expect({
			exitCode: result.landed.exitCode,
			output: result.landed.output,
			left: {
				changed: result.changed,
				pushed: result.pushed,
				head: result.head,
				landing: result.landing,
			},
		}).toEqual({
			exitCode: 1,
			output: expect.stringContaining(
				`lot land: ${fillMessage({
					template: LANDING_NAME_LINES.commit.slice('lot land: '.length),
					values: {
						sha: lot.sha.slice(0, SHORT_SHA_LENGTH),
						line: '4',
						name: TIER_WORD,
						lot: LOT_NAME,
					},
				})}`,
			),
			left: untouched(lot),
		})
	})

	it('a changes entry naming a recorded vendor → exit 1 with the changes text; the same holds', async () => {
		const { LANDING_NAME_LINES } = await import('../lib/handover/landing-names.constants.ts')
		const lot = landableLot({
			lotFiles: { 'changes/x.md': '### Added\n\n- `x` answers one with vendor-x.\n' },
			events: [STATION_START],
		})

		const result = landedFrom({ lot })

		expect({
			exitCode: result.landed.exitCode,
			output: result.landed.output,
			left: {
				changed: result.changed,
				pushed: result.pushed,
				head: result.head,
				landing: result.landing,
			},
		}).toEqual({
			exitCode: 1,
			output: expect.stringContaining(
				fillMessage({
					template: LANDING_NAME_LINES.changes,
					values: { file: 'changes/x.md', line: '3', name: 'vendor-x' },
				}),
			),
			left: untouched(lot),
		})
	})

	it('a lot that deletes a changes entry naming a recorded vendor and names it in a file outside changes/ → no changes refusal: lands as before', () => {
		const lot = landableLot({
			mainFiles: { 'changes/old.md': '### Added\n\n- `x` once worked with vendor-x.\n' },
			lotDeletes: ['changes/old.md'],
			lotFiles: {
				'changes/x.md': '### Added\n\n- `x` answers one.\n',
				'src/note.ts': '// a note on vendor-x\nexport {}\n',
			},
			events: [STATION_START],
		})

		const result = landedFrom({ lot })

		expect({
			exitCode: result.landed.exitCode,
			named: /names a model or vendor/.test(result.landed.output),
			pushed: result.pushed !== '',
		}).toEqual({ exitCode: 0, named: false, pushed: true })
	})

	it('a brief message naming a recorded model, the commit reworded clean → refused with the title text after the unrendered prefix; nothing pushed, no change request opened', async () => {
		const { LANDING_NAME_LINES } = await import('../lib/handover/landing-names.constants.ts')
		const lot = landableLot({
			events: [STATION_START],
			brief: { lots: [{ paths: ['src/', 'changes/'], message: 'feat(x): model-y answers one' }] },
		})

		const result = landedFrom({ lot })

		expect({
			exitCode: result.landed.exitCode,
			output: result.landed.output,
			changed: result.changed,
			pushed: result.pushed,
		}).toEqual({
			exitCode: 1,
			output: expect.stringContaining(
				`lot land: ${fillMessage({
					template: LANDING_NAME_LINES.title,
					values: { ...NOUNS, name: 'model-y', lot: LOT_NAME },
				})}`,
			),
			changed: [],
			pushed: '',
		})
	})

	it('the lot refused for its title → still ready: lot brief accepts a clean message', async () => {
		const { LANDING_NAME_LINES } = await import('../lib/handover/landing-names.constants.ts')
		const lot = landableLot({
			events: [STATION_START],
			brief: { lots: [{ paths: ['src/', 'changes/'], message: 'feat(x): model-y answers one' }] },
		})
		const landed = landedFrom({ lot }).landed
		const briefFile = join(lot.lotFolder, 'brief.json')
		const brief = JSON.parse(readFileSync(briefFile, 'utf8')) as { lots: { message: string }[] }
		const next = join(temporaryFolder('dialecte-brief-next-'), 'brief.json')
		writeFileSync(
			next,
			JSON.stringify({
				...brief,
				lots: brief.lots.map((entry) => ({ ...entry, message: 'feat(x): x answers one' })),
			}),
		)

		const accepted = runLotBrief({
			cwd: lot.worktree,
			argv: [LOT_NAME, '--from', next, '--by', 'tester', '--reason', 'neutral wording'],
		})

		expect({
			landed: landed.exitCode,
			titled: landed.output.includes(
				fillMessage({
					template: LANDING_NAME_LINES.title,
					values: { ...NOUNS, name: 'model-y', lot: LOT_NAME },
				}),
			),
			accepted: accepted.exitCode,
		}).toEqual({ landed: 1, titled: true, accepted: 0 })
	})

	it('a brief summary naming the first word of a tier model → refused with the body text and its line after the unrendered prefix; nothing pushed', async () => {
		const { LANDING_NAME_LINES } = await import('../lib/handover/landing-names.constants.ts')
		const lot = landableLot({ brief: { summary: `X answers one, as ${TIER_WORD} would.` } })

		const result = landedFrom({ lot })

		expect({
			exitCode: result.landed.exitCode,
			refused: refusalPattern({
				template: `lot land: ${LANDING_NAME_LINES.body}`,
				values: { ...NOUNS, line: '3', name: TIER_WORD, lot: LOT_NAME },
			}).test(result.landed.output),
			changed: result.changed,
			pushed: result.pushed,
		}).toEqual({ exitCode: 1, refused: true, changed: [], pushed: '' })
	})

	it('an events file that cannot be read → exit 1 with the unreadable text; no entry, nothing pushed', async () => {
		const { LANDING_NAME_LINES } = await import('../lib/handover/landing-names.constants.ts')
		const lot = landableLot({ events: [STATION_START] })
		const file = join(lot.lotFolder, 'events.jsonl')
		chmodSync(file, 0o000)

		const result = landedFrom({ lot })

		expect({
			exitCode: result.landed.exitCode,
			refused: refusalPattern({
				template: `lot land: ${LANDING_NAME_LINES.unreadable}`,
				values: { file },
				patterns: { reason: '.+' },
			}).test(result.landed.output),
			left: { changed: result.changed, pushed: result.pushed, landing: result.landing },
		}).toEqual({
			exitCode: 1,
			refused: true,
			left: { changed: [], pushed: '', landing: false },
		})
	})

	it('a reused change request whose kept part names a tier model, and no other name → lands as before: pushed and edited', () => {
		const lot = landableLot()
		const host = recordingHost()
		landedFrom({ lot, host })
		const [opened] = host.bodies
		host.setChangeRequest({
			title: 'feat(x): x answers one',
			body: `${opened}\n\nChecked with ${TIER_WORD}.\n`,
			number: 7,
			url: changeRequestUrlOf(7),
			state: 'open',
			draft: true,
			queued: false,
			head: '',
			base: 'main',
		})

		const result = landedFrom({ lot, host })

		expect({
			exitCode: result.landed.exitCode,
			named: /names a model or vendor/.test(result.landed.output),
			pushed: result.pushed !== '',
			edits: result.changed.filter((call) => call.startsWith('edit')).length,
		}).toEqual({ exitCode: 0, named: false, pushed: true, edits: 1 })
	})

	it('a lot naming nothing → lands as before: pushed and the change request opened', () => {
		const lot = landableLot()

		const result = landedFrom({ lot })

		expect({
			exitCode: result.landed.exitCode,
			opened: result.changed.length,
			pushed: result.pushed !== '',
		}).toEqual({ exitCode: 0, opened: 1, pushed: true })
	})
})
