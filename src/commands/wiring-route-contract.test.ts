/**
 * The routes the wiring faults print (WIR-1 D6, row 6.3, RTE-1): each route a wiring line prints is followed with the
 * verb it names, from a real lot over a real repository, and the fault no longer prints. A full step (six
 * behaviours) is followed too: its route says to replace a behaviour, never to add one.
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { PLAN_HEADING } from '../../test/brief-workspace.constants.ts'
import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { isolateTemporaryFolders } from '../../test/design-workspace.ts'
import { headOf } from '../../test/handover-store-scenario.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { wiringPlanOf, wiringRowOf, wiringSectionOf } from '../../test/wiring-fixtures.ts'
import { replaceWhole } from '../lib/store/publish.ts'
import { approvalRefusals } from './lot-approve-readiness.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReopenRead } from './lot-approve.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LOT = '0001-repo-wiring'
const FIRST = 'subscribe'
const SECOND = 'unsubscribe'
const MISSING = 'missing'
const FIRST_FILE = 'src/dataflow/subscribe.ts'
const SECOND_FILE = 'src/dataflow/unsubscribe.ts'
const NAMES = [FIRST, SECOND, MISSING]
const NO_REOPEN: ReopenRead = { reason: undefined }

const SECOND_ROW = wiringRowOf({ site: `\`${SECOND}\``, file: `\`${SECOND_FILE}\`` })
const ROW_PLAN = wiringPlanOf({ sections: wiringSectionOf({ rows: [wiringRowOf(), SECOND_ROW] }) })
/** A table naming a site its file does not declare at the base: a fault only the design route repairs. */
const MISSING_PLAN = wiringPlanOf({
	sections: wiringSectionOf({
		rows: [wiringRowOf(), SECOND_ROW, wiringRowOf({ site: `\`${MISSING}\`` })],
	}),
})
const COMPILE_PLAN = wiringPlanOf({
	sections: wiringSectionOf({
		rows: [wiringRowOf({ bound: 'compile', oldExport: `\`${FIRST}\` in \`${FIRST_FILE}\`` })],
	}),
})

/** A behaviour binding one site: its name in backticks, alone. */
function bindingOf(site: string): string {
	return `a call -> \`${site}\` does its one thing`
}

const BOTH_BOUND = [bindingOf(FIRST), bindingOf(SECOND)]
/** Both sites bound again, by behaviours that differ from `BOTH_BOUND`: a changed brief, so the wiring check runs. */
const REBOUND = [`a call -> \`${FIRST}\` acts once`, `a call -> \`${SECOND}\` acts once`]
const FILLERS = ['a call -> nothing changes', 'a second call -> the set is kept']
const FULL_FILLERS = [1, 2, 3, 4].map((count) => `call ${count} -> the data set is kept`)
const FULL_STEP_BOUND = [...BOTH_BOUND, ...FULL_FILLERS]
const FULL_STEP_UNBOUND = [...FULL_FILLERS, 'call 5 -> kept as it is', 'call 6 -> kept as it was']

type Printed = { exitCode: number; output: string }

/** The lot a case runs over: each verb a route names, and the reasons `lot approve` gives at the repository's head. */
type Lot = {
	briefRun: (behaviours: string[]) => Printed
	approveRun: () => Printed
	scopeAdd: (file: string) => void
	designFrom: (text: string) => void
	commitFirstFile: (text: string) => void
}

/** A step of the case: a verb run over the lot, what it prints. */
type Run = (lot: Lot) => Printed

/** `lot brief` with a new brief holding `behaviours`. */
function briefWith(behaviours: string[]): Run {
	return (lot) => lot.briefRun(behaviours)
}

/** What `lot approve` gives after `act` ran over the lot. */
function approveAfter(act: (lot: Lot) => void): Run {
	return (lot) => {
		act(lot)
		return lot.approveRun()
	}
}

/** What `lot approve` gives with nothing done before it. */
const approveFirst: Run = approveAfter(() => {})

type Row = {
	name: string
	plan: string
	scope: string[]
	/** The stored brief's behaviours. */
	stored: string[]
	/** The first run: what prints the fault and its route. */
	first: Run
	/** The words the printed route holds, as printed (D6): the verb it names with its arguments. */
	route: string[]
	/** The words the printed route never holds (D6: a step below six behaviours is never told to replace one). */
	notRoute: string[]
	/** The route followed with the verb it names, then the fault read again. */
	follow: Run
	/** The sites the first run names, and the exit codes of the first and of the followed run. */
	named: string[]
	exits: [number, number]
}

/** The sites the text names in backticks (a file path holding a site's name names no site). */
function sitesNamedIn(text: string): string[] {
	return NAMES.filter((name) => text.includes(`\`${name}\``))
}

describe(
	'dialecte wiring routes - each printed route is taken',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each<Row>([
			{
				name: '6.3 brief, unbound site -> lot brief with the behaviour added takes it',
				plan: ROW_PLAN,
				scope: ['src/dataflow/'],
				stored: BOTH_BOUND,
				first: briefWith(FILLERS),
				route: ['`lot brief` again'],
				notRoute: ['replace'],
				follow: briefWith(REBOUND),
				named: [FIRST, SECOND],
				exits: [1, 0],
			},
			{
				name: '6.3 brief, shared behaviour -> replacing it with one site each takes it',
				plan: ROW_PLAN,
				scope: ['src/dataflow/'],
				stored: BOTH_BOUND,
				first: briefWith([`a call -> \`${FIRST}\` and \`${SECOND}\` both act`, FILLERS[0]]),
				route: ['replace a behaviour of step 1', '`lot brief` again'],
				notRoute: [],
				follow: briefWith(REBOUND),
				named: [FIRST, SECOND],
				exits: [1, 0],
			},
			{
				name: '6.3 brief, full step unbound -> replacing a behaviour takes it',
				plan: ROW_PLAN,
				scope: ['src/dataflow/'],
				stored: FULL_STEP_BOUND,
				first: briefWith(FULL_STEP_UNBOUND),
				route: ['replace a behaviour of step 1', '`compile`', `lot design ${LOT} --from`],
				notRoute: [],
				follow: briefWith([...FULL_FILLERS, ...REBOUND]),
				named: [FIRST, SECOND],
				exits: [1, 0],
			},
			{
				name: '6.3 brief, shared fault note -> lot brief with the behaviour takes it',
				plan: ROW_PLAN,
				scope: ['src/dataflow/'],
				stored: [FILLERS[0], bindingOf(SECOND)],
				first: briefWith([FILLERS[1], bindingOf(SECOND)]),
				route: [`add a behaviour holding \`${FIRST}\``],
				notRoute: ['replace'],
				follow: briefWith(BOTH_BOUND),
				named: [FIRST],
				exits: [0, 0],
			},
			{
				name: '6.3 approve, unbound sites -> lot brief with the behaviours takes it',
				plan: ROW_PLAN,
				scope: ['src/dataflow/'],
				stored: FILLERS,
				first: approveFirst,
				route: [`lot brief ${LOT} --from`],
				notRoute: ['replace'],
				follow: approveAfter((lot) => lot.briefRun(BOTH_BOUND)),
				named: [FIRST, SECOND],
				exits: [0, 0],
			},
			{
				name: '6.3 approve, full step unbound -> replacing a behaviour takes it',
				plan: ROW_PLAN,
				scope: ['src/dataflow/'],
				stored: FULL_STEP_UNBOUND,
				first: approveFirst,
				route: [
					'replace a behaviour of step 1',
					'`compile`',
					`lot brief ${LOT} --from`,
					`lot design ${LOT} --from`,
				],
				notRoute: [],
				follow: approveAfter((lot) => lot.briefRun(FULL_STEP_BOUND)),
				named: [FIRST, SECOND],
				exits: [0, 0],
			},
			{
				name: '6.3 approve, old export kept -> committing its removal takes it',
				plan: COMPILE_PLAN,
				scope: ['src/dataflow/'],
				stored: FILLERS,
				first: approveAfter((lot) =>
					lot.commitFirstFile(`export function ${FIRST}(retyped: boolean) {}\n`),
				),
				route: [`lot land ${LOT}`],
				notRoute: [],
				follow: approveAfter((lot) => lot.commitFirstFile('export function subscribeAll() {}\n')),
				named: [FIRST],
				exits: [0, 0],
			},
			{
				name: '6.3 approve, table fault -> lot design --from with the table takes it',
				plan: MISSING_PLAN,
				scope: ['src/dataflow/'],
				stored: [...BOTH_BOUND, bindingOf(MISSING)],
				first: approveFirst,
				route: [`lot design ${LOT} --from`],
				notRoute: [],
				follow: approveAfter((lot) => lot.designFrom(ROW_PLAN)),
				named: [MISSING],
				exits: [0, 0],
			},
			{
				name: '6.3 approve, site outside scope -> lot scope --add takes it',
				plan: ROW_PLAN,
				scope: [FIRST_FILE],
				stored: BOTH_BOUND,
				first: approveFirst,
				route: [`lot scope ${LOT} --add`],
				notRoute: [],
				follow: approveAfter((lot) => lot.scopeAdd(SECOND_FILE)),
				named: [SECOND],
				exits: [0, 0],
			},
		])('$name', (row) => {
			const workspace = createBriefWorkspace()
			const { repository } = workspace
			writeFiles({ root: repository, files: { [SECOND_FILE]: `export function ${SECOND}() {}\n` } })
			git({ root: repository, args: ['add', '-A'] })
			git({ root: repository, args: ['commit', '-q', '-m', 'chore: a second site'] })
			const lotFolder = writeStoreLot({
				workspace,
				name: LOT,
				scope: row.scope,
				feature: 'dataflow-subscribe',
				repository,
				worktree: repository,
				branch: 'main',
				base: { ref: 'main', commit: headOf(repository) },
				brief: {
					steps: [{ title: 'subscribe one data set', spec: PLAN_HEADING, behaviours: row.stored }],
					lots: [{ paths: row.scope, message: 'feat(dataflow): subscribe a data set' }],
				},
			})
			replaceWhole({ path: join(lotFolder, 'plan.md'), text: row.plan })

			const lot: Lot = {
				briefRun(behaviours) {
					const stored = JSON.parse(readFileSync(join(lotFolder, 'brief.json'), 'utf8')) as {
						steps: { title: string; spec: string; behaviours: string[] }[]
					}
					const from = join(temporaryFolder('dialecte-route-brief-'), 'brief.json')
					writeFileSync(
						from,
						`${JSON.stringify({ ...stored, steps: [{ ...stored.steps[0], behaviours }] }, null, 2)}\n`,
					)
					return runLot({
						cwd: repository,
						argv: ['brief', LOT, '--from', from, '--by', 'person-a', '--reason', 'route'],
					})
				},
				approveRun() {
					const head = headOf(repository)
					const output = approvalRefusals({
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
					}).join('\n')
					return { exitCode: 0, output }
				},
				scopeAdd(file) {
					runLot({
						cwd: repository,
						argv: ['scope', LOT, '--add', file, '--by', 'person-a', '--reason', 'route'],
					})
				},
				designFrom(text) {
					writeFiles({ root: repository, files: { 'DESIGN.md': text } })
					const file = realpathSync(join(repository, 'DESIGN.md'))
					// a design in a temporary folder is refused as wiped: point the system's temporary folder elsewhere
					isolateTemporaryFolders()
					// the repository lives in /tmp on some systems, where the command refuses a design as wiped
					const recorded = runLot({
						cwd: repository,
						argv: ['design', LOT, '--from', file],
						sharedTemporaryRoots: [],
					})
					expect(recorded.exitCode, recorded.output).toBe(0)
				},
				commitFirstFile(text) {
					writeFiles({ root: repository, files: { [FIRST_FILE]: text } })
					git({ root: repository, args: ['add', '-A'] })
					git({ root: repository, args: ['commit', '-q', '-m', 'fix: the first file changes'] })
				},
			}

			const printed = row.first(lot)
			const after = row.follow(lot)

			expect({
				named: sitesNamedIn(printed.output),
				routeNamed: row.route.every((word) => printed.output.includes(word)),
				routeFree: row.notRoute.every((word) => !printed.output.includes(word)),
				exits: [printed.exitCode, after.exitCode],
				namedAfter: sitesNamedIn(after.output),
			}).toEqual({
				named: row.named,
				routeNamed: true,
				routeFree: true,
				exits: row.exits,
				namedAfter: [],
			})
		})
	},
)
