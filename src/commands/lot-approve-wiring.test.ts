/**
 * `lot approve` and the wiring sites table (WIR-1 D5, rows 5.4-5.5): every fault of the stored brief against the
 * lot's table is a reason, one per site; a compile site whose old export is still declared at the landed head is a
 * reason naming it; a design recorded without the table after a start that had one is a reason naming the heading.
 */
import { join } from 'node:path'

import { PLAN_HEADING, PLAN_WITHOUT_WIRING_TEXT } from '../../test/brief-workspace.constants.ts'
import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { headOf } from '../../test/handover-store-scenario.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { wiringPlanOf, wiringRowOf, wiringSectionOf } from '../../test/wiring-fixtures.ts'
import { appendDesignLine, designHashOf, writeDesignCopy } from '../lib/design/design-records.ts'
import { replaceWhole } from '../lib/store/publish.ts'
import { appendScopeChanges } from '../lib/store/scope-changes.ts'
import { approvalRefusals } from './lot-approve-readiness.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReopenRead } from './lot-approve.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LOT = '0001-repo-wiring'
const FIRST = 'subscribe'
const SECOND = 'unsubscribe'
const FIRST_FILE = 'src/dataflow/subscribe.ts'
const SECOND_FILE = 'src/dataflow/unsubscribe.ts'
const HEADING = 'Wiring sites'
const NONE = 'none'
const NAMES = [FIRST, SECOND, HEADING, NONE]

/** The reopen check answering that no reopen stands in the way. */
const NO_REOPEN: ReopenRead = { reason: undefined }

const SECOND_ROW = wiringRowOf({
	site: `\`${SECOND}\``,
	file: `\`src/dataflow/${SECOND}.ts\``,
})

/** The table binding both sites by their behaviours (`row`). */
const ROW_PLAN = wiringPlanOf({ sections: wiringSectionOf({ rows: [wiringRowOf(), SECOND_ROW] }) })

/** The table marking the first site `compile`: the old export of that name, in its own file. */
const COMPILE_PLAN = wiringPlanOf({
	sections: wiringSectionOf({
		rows: [wiringRowOf({ bound: 'compile', oldExport: `\`${FIRST}\` in \`${FIRST_FILE}\`` })],
	}),
})

/** The table saying the design touches no production path but new files. */
const NEW_FILES_PLAN = wiringPlanOf({
	sections: wiringSectionOf({
		rows: [
			wiringRowOf({
				site: NONE,
				file: '-',
				step: '-',
				bound: '-',
				oldExport: '-',
				note: 'new files only',
			}),
		],
	}),
})

/** A behaviour binding one site: its name in backticks, alone. */
function bindingOf(site: string): string {
	return `a call -> \`${site}\` does its one thing`
}

const UNBOUND = ['a call -> the data set is left as it is', 'a second call -> nothing changes']

type Row = {
	name: string
	/** The lot's `plan.md` copy. */
	plan: string
	/** The designs recorded after the start, in order (none: the plan copy is the source). */
	designs: string[]
	behaviours: string[]
	/** The brief's scope entries (the dataflow folder when left out). */
	scope?: string[]
	/** The scope entries a `lot scope --drop` took out afterwards. */
	dropped?: string[]
	/** The scope entries a `lot scope --add` appended afterwards, each as the verb records it (no trailing `/`). */
	added?: string[]
	/** The files of the landed head over the base's: `src/dataflow/subscribe.ts` is removed first, so it is absent unless given. */
	head: Record<string, string>
	/** The names each wiring reason holds, one entry per reason. */
	reasons: string[][]
}

describe('dialecte lot approve - the wiring sites', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<Row>([
		{
			name: '5.4 two step sites the stored brief leaves unbound -> one reason per site',
			plan: ROW_PLAN,
			designs: [],
			behaviours: UNBOUND,
			head: { [FIRST_FILE]: `export function ${FIRST}(): void {}\n` },
			reasons: [[FIRST], [SECOND]],
		},
		{
			name: '5.5 an old export still declared at the landed head -> a reason naming it',
			plan: COMPILE_PLAN,
			designs: [],
			behaviours: UNBOUND,
			head: { [FIRST_FILE]: `export function ${FIRST}(retyped: boolean): void {}\n` },
			reasons: [[FIRST]],
		},
		{
			name: '5.5 an old export gone at the landed head -> no reason',
			plan: COMPILE_PLAN,
			designs: [],
			behaviours: UNBOUND,
			head: { [FIRST_FILE]: 'export function subscribeAll(): void {}\n' },
			reasons: [],
		},
		{
			name: '6.1 an export star in the old export file at the landed head -> read as not gone, a reason',
			plan: COMPILE_PLAN,
			designs: [],
			behaviours: UNBOUND,
			head: { [FIRST_FILE]: "export * from './subscribe-all.ts'\n" },
			reasons: [[FIRST]],
		},
		{
			name: '6.2 the old export file absent at the landed head -> read as gone, no reason',
			plan: COMPILE_PLAN,
			designs: [],
			behaviours: UNBOUND,
			head: {},
			reasons: [],
		},
		{
			name: '5.3 a lot started without the table, no design recorded -> no wiring reason',
			plan: PLAN_WITHOUT_WIRING_TEXT,
			designs: [],
			behaviours: UNBOUND,
			head: { [FIRST_FILE]: `export function ${FIRST}(): void {}\n` },
			reasons: [],
		},
		{
			name: '5.3 a design recorded without the table after a start that had one -> a reason naming the heading',
			plan: ROW_PLAN,
			designs: [PLAN_WITHOUT_WIRING_TEXT],
			behaviours: [bindingOf(FIRST), bindingOf(SECOND)],
			head: { [FIRST_FILE]: `export function ${FIRST}(): void {}\n` },
			reasons: [[HEADING]],
		},
		{
			name: '5.3 a start without the table, a design with it, then a design without it -> a reason naming the heading',
			plan: PLAN_WITHOUT_WIRING_TEXT,
			designs: [ROW_PLAN, PLAN_WITHOUT_WIRING_TEXT],
			behaviours: [bindingOf(FIRST), bindingOf(SECOND)],
			head: { [FIRST_FILE]: `export function ${FIRST}(): void {}\n` },
			reasons: [[HEADING]],
		},
		{
			name: '5.3 a start without the table and every design without it -> no reason',
			plan: PLAN_WITHOUT_WIRING_TEXT,
			designs: [PLAN_WITHOUT_WIRING_TEXT, PLAN_WITHOUT_WIRING_TEXT],
			behaviours: UNBOUND,
			head: { [FIRST_FILE]: `export function ${FIRST}(): void {}\n` },
			reasons: [],
		},
		{
			name: '5.4 a site file dropped from the scope afterwards -> an outside-scope reason',
			plan: ROW_PLAN,
			designs: [],
			behaviours: [bindingOf(FIRST), bindingOf(SECOND)],
			scope: [FIRST_FILE, SECOND_FILE],
			dropped: [SECOND_FILE],
			head: { [FIRST_FILE]: `export function ${FIRST}(): void {}\n` },
			reasons: [[SECOND]],
		},
		{
			name: '5.4 none, new files only, a folder added to the scope that holds base files -> a reason',
			plan: NEW_FILES_PLAN,
			designs: [],
			behaviours: UNBOUND,
			scope: ['src/dataflow/created.ts'],
			added: ['src/dataflow'],
			head: { [FIRST_FILE]: `export function ${FIRST}(): void {}\n` },
			reasons: [[NONE]],
		},
	])('$name', (row) => {
		const workspace = createBriefWorkspace()
		const { repository } = workspace
		writeFiles({
			root: repository,
			files: { [`src/dataflow/${SECOND}.ts`]: `export function ${SECOND}() {}\n` },
		})
		git({ root: repository, args: ['add', '-A'] })
		git({ root: repository, args: ['commit', '-q', '-m', 'chore: a second site'] })
		const base = headOf(repository)
		const lotFolder = writeStoreLot({
			workspace,
			name: LOT,
			scope: row.scope ?? ['src/dataflow/'],
			feature: 'dataflow-subscribe',
			repository,
			worktree: repository,
			branch: 'main',
			base: { ref: 'main', commit: base },
			brief: {
				steps: [
					{ title: 'subscribe one data set', spec: PLAN_HEADING, behaviours: row.behaviours },
				],
				lots: [
					{
						paths: row.scope ?? ['src/dataflow/'],
						message: 'feat(dataflow): subscribe a data set',
					},
				],
			},
		})
		replaceWhole({ path: join(lotFolder, 'plan.md'), text: row.plan })
		appendScopeChanges({
			lotFolder,
			changes: [
				...(row.dropped ?? []).map((path) => ({
					schema: 1 as const,
					at: '2026-12-22T10:00:00.000Z',
					op: 'drop' as const,
					paths: [path],
					by: 'person-a',
					reason: 'narrowed',
				})),
				...(row.added ?? []).map((path) => ({
					schema: 1 as const,
					at: '2026-12-22T10:00:01.000Z',
					op: 'add' as const,
					paths: [path],
					by: 'person-a',
					reason: 'widened',
				})),
			],
		})
		for (const design of row.designs) {
			const hash = designHashOf(Buffer.from(design))
			writeDesignCopy({ lotFolder, hash, text: design })
			appendDesignLine({
				lotFolder,
				line: {
					schema: 1,
					kind: 'recorded',
					at: '2026-12-22T10:00:00.000Z',
					file: '/plans/DESIGN.md',
					hash,
					from: 'file',
				},
			})
		}
		git({ root: repository, args: ['rm', '-q', FIRST_FILE] })
		writeFiles({ root: repository, files: row.head })
		git({ root: repository, args: ['add', '-A'] })
		git({ root: repository, args: ['commit', '-q', '-m', 'feat: the lot lands'] })
		const head = headOf(repository)

		const refusals = approvalRefusals({
			place: {
				lot: LOT,
				lotFolder,
				worktree: repository,
				branch: 'main',
				baseRef: 'main',
				state: 'working',
			},
			changeRequest: {
				number: 7,
				url: 'https://host.test/pull/7',
				title: 'feat: x',
				body: '',
				state: 'open',
				draft: true,
				queued: false,
				head,
			},
			checks: {
				head,
				state: 'green',
				failing: [],
				pending: [],
				checks: [{ name: 'ci-ok', outcome: 'passed' }],
			},
			landed: head,
			queue: undefined,
			reopenRead: NO_REOPEN,
		})

		const wiring = refusals
			.map((reason) => NAMES.filter((name) => new RegExp(`\\b${name}\\b`).test(reason)))
			.filter((named) => named.length > 0)
			.sort((first, second) => first.join().localeCompare(second.join()))
		expect(wiring).toEqual(row.reasons)
	})
})
