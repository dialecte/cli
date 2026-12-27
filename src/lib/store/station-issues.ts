/** The one reader of "may this station write this file". */
import { existsSync, readFileSync } from 'node:fs'
import { basename, join, posix, sep } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { readEvents } from '../events/read-events.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { readGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { PACKAGE_MANIFEST_FILE } from '../package-json.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { STATIONS } from '../stations/station-agents.constants.ts'
import { createModuleResolver } from '../tdd/module-resolver.ts'
import { declarationOrManifest, readPackageDeclaration } from '../tdd/package-declaration.ts'
import { stubOnlyChange } from '../tdd/stub-shape.ts'
import {
	isPackageTestCode,
	isProductionPath,
	readLedger,
	readSyncOutputs,
} from '../tdd/tdd-files.ts'
import { SOURCE_FILE_PATTERN } from '../tdd/tdd.constants.ts'
import { moduleSpecifiers } from '../tdd/test-source.ts'
import { FROZEN_EDIT_LINES } from './frozen-edit-refusal.constants.ts'
import { damagedReasonOf, heldTreeOf, readLastEnd } from './last-end.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { isMidMerge, kindOfFile, outsideGenerators, readContents } from './read-drift.ts'
import { openEditStart } from './running-edit-refusal.ts'
import { UNCHECKED_FILES_SEPARATOR, UNCHECKED_FILES_SHOWN } from './station-check.constants.ts'
import { stationCheckOf, unreadRefusalLines } from './station-check.ts'
import {
	FROZEN_FILE_STATES,
	REASONS_SEPARATOR,
	STATION_ISSUES_LINES,
} from './station-issues.constants.ts'
import { STORE_FILES } from './store.constants.ts'

import type { LotEvent } from '../events/event.types.ts'
import type { StationDefinition } from '../stations/station-agents.types.ts'
import type { PackageDeclaration } from '../tdd/package-declaration.types.ts'
import type { LastEnd } from './last-end.types.ts'
import type { StationCheck } from './station-check.types.ts'
import type {
	ForeignFile,
	HelperSearch,
	RunningStationCheck,
	StationIssue,
	StationIssuesCheckParams,
	StationIssuesInput,
	Stretch,
	Stretches,
	UnreadStationParams,
} from './station-issues.types.ts'

/**
 * The files that differ between the two trees that the station may not write: those of a kind its definition does not
 * write, less what a generator run made and, for a station that writes stubs, its stub-only production changes. Throws
 * when a read fails.
 */
export function stationIssuesOf(params: StationIssuesInput): StationIssue[] {
	const toTree = params.toTree ?? computeStateTree(params.root)
	const input = { ...params, toTree }
	return issuesAmong({ input, foreign: foreignFilesOf(input) })
}

/** The issues of the running edit station, or of the station an end closes, as a station check. */
export function stationIssuesCheck(params: StationIssuesCheckParams): StationCheck {
	const { input, verb } = params
	const lot = input.identity.name
	let station: string = STATION_ISSUES_LINES.unnamedStation
	return stationCheckOf<StationCheck>({
		make: function check() {
			const { worktree } = input.identity
			if (worktree === null) return { kind: 'clear' }
			const { events } = readEvents({ file: join(params.lotFolder, STORE_FILES.events) })
			const run = params.run ?? openEditStart(params)?.run
			const start = events.find((each) => each.kind === 'station.start' && each.run === run)
			if (run === undefined || start === undefined) return { kind: 'clear' }
			station = String(start.station)
			const writes = definitionOf(station)?.writes ?? []
			if (writes.includes('test') && writes.includes('production')) return { kind: 'clear' }
			if (!existsSync(worktree)) return { kind: 'unchecked', reason: FROZEN_EDIT_LINES.noWorktree }
			if (isMidMerge(worktree)) return { kind: 'unchecked', reason: STATION_ISSUES_LINES.midMerge }
			const root = params.packageRoot ?? worktree
			return judgedCheckOf({ params, root, events, start, station })
		},
		unreadLinesOf: (problem) =>
			unreadLinesOf({
				verb,
				station,
				lot,
				problem,
				lotFolder: params.lotFolder,
				root: params.packageRoot ?? input.identity.worktree,
			}),
	})
}

/** The refusal of a station check over a read that failed. */
function unreadLinesOf(params: UnreadStationParams): string[] {
	const { verb, station = STATION_ISSUES_LINES.unnamedStation, lot, problem } = params
	const { lotFolder, root } = params
	return unreadRefusalLines({
		head: fillMessage({
			template: STATION_ISSUES_LINES.unread,
			values: { verb, station, lot, problem },
		}),
		route: STATION_ISSUES_LINES.unreadRoute,
		problem,
		lotFolder,
		root,
	})
}

/**
 * The check of the running edit station of the lot whose own worktree is `cwd`, for a red, a green or a commit;
 * clear outside a lot and for a damaged one. A read that fails is a refusal.
 */
export function runningStationCheck(params: {
	cwd: string
	verb: string
	toTree?: string
	/** The declaration the caller's run already read. */
	declaration?: PackageDeclaration
}): RunningStationCheck {
	const { cwd, verb, toTree, declaration } = params
	const lotFolder = ownLotFolderOf({ cwd })
	if (lotFolder === undefined) return { kind: 'clear' }
	const lot = basename(lotFolder)
	const answer = stationCheckOf<RunningStationCheck>({
		make: function check() {
			const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
			if (input === undefined) return { kind: 'clear' }
			const made = stationIssuesCheck({
				input,
				lotFolder,
				verb,
				toTree,
				packageRoot: cwd,
				...(declaration && { declaration }),
			})
			if (made.kind === 'clear') return made
			if (made.kind !== 'unchecked') return { kind: 'refused', lines: made.lines }
			const station =
				openEditStart({ lotFolder, input })?.station ?? STATION_ISSUES_LINES.unnamedStation
			const values = { verb, station, lot: input.identity.name, reason: made.reason }
			return {
				kind: 'unchecked',
				line: fillMessage({ template: STATION_ISSUES_LINES.unchecked, values }),
			}
		},
		unreadLinesOf: (problem) => unreadLinesOf({ verb, lot, problem, lotFolder, root: cwd }),
	})
	return answer.kind === 'unread' ? { kind: 'refused', lines: answer.lines } : answer
}

/** The package-relative names of the files that differ between the two trees. */
export function treeDiffOf(params: { root: string; fromTree: string; toTree: string }): string[] {
	const { root, fromTree, toTree } = params
	const args = ['diff-tree', '-r', '-z', '--name-only', '--no-renames', '--relative']
	return readGit({ root, args: [...args, fromTree, toTree] })
		.split('\0')
		.filter(Boolean)
}

/** Each stretch judged: an issue refuses; else what could not be settled, the damaged lines of the events last. */
function judgedCheckOf(args: {
	params: StationIssuesCheckParams
	root: string
	events: readonly LotEvent[]
	start: LotEvent
	station: string
}): StationCheck {
	const { params, root, events, start, station } = args
	const last = readLastEnd({ lotFolder: params.lotFolder, worktree: root })
	const { stretches, lost, startTree } = stretchesOf({ params, root, events, start, last })
	// read only when a file differs: with nothing to judge, a package.json that does not read refuses nothing
	let read: Pick<StationIssuesInput, 'declaration' | 'syncOutputs'> | undefined
	const issues = new Map<string, StationIssue>()
	const changedSince = new Set<string>()
	const textGone = new Set<string>()
	const closed = new Set<string>()
	// only an end leaves a package below the top unjudged
	const below =
		params.run === undefined || stretches.length === 0
			? undefined
			: packagesBelow({ root, tree: startTree ?? stretches[0].fromTree })
	for (const stretch of stretches) {
		if (treeDiffOf({ root, ...stretch }).length === 0) continue
		read ??= {
			declaration: judgedDeclarationOf({ given: params.declaration, root }),
			syncOutputs: readSyncOutputs(root),
		}
		const input = { root, station, ...read, ...stretch }
		const foreign = foreignFilesOf({ ...input, isUnjudged: below?.holds })
		const gone = goneTextsOf({ root, tree: stretch.fromTree, foreign })
		for (const file of gone) textGone.add(file)
		const judged = foreign.filter((each) => !gone.has(each.file))
		for (const issue of issuesAmong({ input, foreign: judged }))
			if (stretch.standIn) changedSince.add(issue.file)
			else if (stretch.closed) closed.add(issue.file)
			else issues.set(issue.file, issue)
	}
	const unnamed = [...issues.values()].filter(
		(issue) => !isNamed({ file: issue.file, lines: params.named }),
	)
	const found = { changedSince, textGone, closed, below: below?.named ?? new Set<string>() }
	const unsettled = unsettledOf({ last, lost, ...found })
	// a refusal comes from the one stretch no later start closed: its route names that stretch's tree
	const open = stretches.find((each) => !each.standIn && !each.closed)
	if (unnamed.length > 0 && open) {
		const files = unnamed.map((issue) => issue.file)
		const helpers =
			read && definitionOf(station)?.stubs
				? testHelpersOf({ root, ...read, files, ...open })
				: new Set<string>()
		const routeTree = open.fromTree
		const tree = String(start.stateTree ?? routeTree)
		const trees = { tree, routeTree }
		const lines = refusalLinesOf({ params, station, start, ...trees, issues: unnamed, helpers })
		return { kind: 'edited', lines, ...(unsettled !== '' && { unchecked: unsettled }) }
	}
	const damaged = damagedReasonOf({ damaged: last.damaged })
	if (unsettled !== '') return { kind: 'unchecked', reason: unsettled }
	return damaged === undefined ? { kind: 'clear' } : { kind: 'unchecked', reason: damaged }
}

/** The reasons of what could not be settled, each once, in one text; empty when everything was. */
function unsettledOf(params: {
	last: LastEnd
	lost: readonly string[]
	changedSince: ReadonlySet<string>
	textGone: ReadonlySet<string>
	closed: ReadonlySet<string>
	below: ReadonlySet<string>
}): string {
	const { last, changedSince, textGone, closed, below } = params
	const reasons = [...params.lost]
	function add(line: { template: string; values: Record<string, string> }): void {
		reasons.push(fillMessage(line))
	}
	if (changedSince.size > 0 && last.kind === 'end')
		add({
			template: STATION_ISSUES_LINES.changedSince,
			values: {
				run: String(last.end.run),
				at: last.end.at,
				files: shownFilesOf([...changedSince]),
			},
		})
	if (textGone.size > 0)
		add({ template: STATION_ISSUES_LINES.textGone, values: { files: shownFilesOf([...textGone]) } })
	if (closed.size > 0)
		add({ template: STATION_ISSUES_LINES.closed, values: { files: shownFilesOf([...closed]) } })
	if (below.size > 0)
		add({
			template: STATION_ISSUES_LINES.packageBelow,
			values: { folders: shownFilesOf([...below]) },
		})
	return [...new Set(reasons)].join(REASONS_SEPARATOR)
}

/** The files under a folder below the top that holds its own package.json in the tree; the folders met are named. */
function packagesBelow(params: { root: string; tree: string }) {
	const folders = filesOfTree(params)
		.filter((file) => posix.basename(file) === PACKAGE_MANIFEST_FILE)
		.map((file) => posix.dirname(file))
		.filter((folder) => folder !== '.')
		// the nearest package first
		.sort((one, other) => other.length - one.length)
	const named = new Set<string>()
	function holds(file: string): boolean {
		const folder = folders.find((each) => file.startsWith(`${each}/`))
		if (folder !== undefined) named.add(folder)
		return folder !== undefined
	}
	return { holds, named }
}

/** True when one of the file lines of a frozen-test refusal holds the file. */
function isNamed(params: { file: string; lines?: readonly string[] }): boolean {
	const { file, lines = [] } = params
	return Object.values(FROZEN_FILE_STATES).some((state) =>
		lines.includes(fillMessage({ template: FROZEN_EDIT_LINES.file, values: { state, file } })),
	)
}

/**
 * The stretches where the run is the latest (D8): from its start tree to the next station start's (else to now; the
 * open edit station is judged to now), and, once every later station has ended, from the last end's tree to now. A lost
 * start tree is stood in for by the tree of a last end recorded before the start.
 */
function stretchesOf(args: {
	params: StationIssuesCheckParams
	root: string
	events: readonly LotEvent[]
	start: LotEvent
	last: LastEnd
}): Stretches {
	const { params, root, events, start, last } = args
	const after = events.slice(events.indexOf(start) + 1)
	const laterStarts = after.filter((each) => each.kind === 'station.start')
	const [next] =
		laterStarts.length > 0 && openEditStart(params)?.run !== start.run ? laterStarts : []
	let tree: string | undefined
	function now(): string {
		tree ??= params.toTree ?? computeStateTree(root)
		return tree
	}
	const stretches: Stretch[] = []
	const lost: string[] = []

	const own = startTreeOf({ root, start })
	const startTree = 'held' in own ? own.held : undefined
	const standIn =
		'lost' in own && last.kind === 'end' && last.later.some((each) => each.id === start.id)
			? last
			: undefined
	const from =
		'held' in own
			? { fromTree: own.held, events: after, standIn: false }
			: standIn && 'held' in standIn.tree
				? { fromTree: standIn.tree.held, events: standIn.later, standIn: true }
				: undefined
	if (from === undefined && 'lost' in own) {
		lost.push(own.lost)
		if (standIn && 'lost' in standIn.tree) lost.push(standIn.tree.lost)
	}
	const to = next === undefined ? { held: now() } : startTreeOf({ root, start: next })
	if ('lost' in to) lost.push(to.lost)
	else if (from) stretches.push({ ...from, toTree: to.held, closed: next !== undefined })

	const ended = laterStarts.every((later) =>
		after.some((each) => each.kind === 'station.end' && each.run === later.run),
	)
	if (
		next === undefined ||
		!ended ||
		last.kind !== 'end' ||
		!after.some((each) => each.id === last.end.id)
	)
		return { stretches, lost, startTree }
	if ('lost' in last.tree) lost.push(last.tree.lost)
	else
		stretches.push({
			fromTree: last.tree.held,
			toTree: now(),
			events: last.later,
			standIn: false,
			closed: false,
		})
	return { stretches, lost, startTree }
}

/** The tree a station start recorded, held by git, else why it is lost. */
function startTreeOf(params: {
	root: string
	start: LotEvent
}): { held: string } | { lost: string } {
	const { root, start } = params
	const values = { run: String(start.run), at: start.at }
	if (typeof start.stateTree !== 'string')
		return { lost: fillMessage({ template: STATION_ISSUES_LINES.noStartTree, values }) }
	const tree = heldTreeOf({ root, tree: start.stateTree })
	return 'held' in tree
		? tree
		: { lost: fillMessage({ template: STATION_ISSUES_LINES.startTreeGone, values }) }
}

/** The declaration the check judges by: the caller's, else the package's at its lot base. */
function judgedDeclarationOf(params: {
	given: PackageDeclaration | undefined
	root: string
}): PackageDeclaration {
	const { root } = params
	return (
		params.given ??
		declarationOrManifest({
			read: readPackageDeclaration({ root }),
			packageJson: readPackageJson(root),
		})
	)
}

/** The differing files of a kind the station does not write, less what a generator run made. */
function foreignFilesOf(
	input: StationIssuesInput & { toTree: string; isUnjudged?: (file: string) => boolean },
): ForeignFile[] {
	const { root, station, fromTree, toTree, events, declaration, syncOutputs, isUnjudged } = input
	const writes = definitionOf(station)?.writes ?? []
	const files = treeDiffOf({ root, fromTree, toTree })
	return outsideGenerators({ root, fromTree, toTree, files, events }).flatMap(
		function foreignOf(file) {
			if (isUnjudged?.(file)) return []
			const kind = kindOfFile({ root, file, declaration, syncOutputs })
			return kind === undefined || writes.includes(kind) ? [] : [{ file, kind }]
		},
	)
}

/** The foreign files less the stub-only changes of a station that writes stubs, each with why it is one. */
function issuesAmong(params: {
	input: StationIssuesInput & { toTree: string }
	foreign: ForeignFile[]
}): StationIssue[] {
	const { input, foreign } = params
	const { root, fromTree, toTree } = input
	const stubs = definitionOf(input.station)?.stubs === true
	const files = foreign.map((each) => each.file)
	if (!stubs || files.length === 0) return foreign.map((each) => ({ ...each, reason: 'kind' }))
	const before = textsOf({ root, tree: fromTree, files })
	const after = textsOf({ root, tree: toTree, files })
	return foreign.flatMap(function issueOf(each): StationIssue[] {
		if (each.kind !== 'production' || !SOURCE_FILE_PATTERN.test(each.file))
			return [{ ...each, reason: 'kind' }]
		const change = {
			file: each.file,
			before: before.get(each.file) ?? '',
			after: after.get(each.file) ?? '',
		}
		return stubOnlyChange(change) ? [] : [{ ...each, reason: 'not-a-stub' }]
	})
}

/** The text of each of the source files the tree holds; an absent one has no entry. */
function textsOf(params: {
	root: string
	tree: string
	files: readonly string[]
}): ReadonlyMap<string, string> {
	const { root } = params
	const sources = params.files.filter((file) => SOURCE_FILE_PATTERN.test(file))
	if (sources.length === 0) return new Map()
	return new Map(
		[...readContents({ ...params, files: sources })].map(([file, content]) => [
			file,
			readGit({ root, args: ['cat-file', 'blob', objectIdOf(content)] }),
		]),
	)
}

/** The foreign files whose text in `tree` git no longer holds: no route could give it back. */
function goneTextsOf(params: {
	root: string
	tree: string
	foreign: readonly ForeignFile[]
}): ReadonlySet<string> {
	const { root, tree } = params
	const files = params.foreign.map((each) => each.file)
	if (files.length === 0) return new Set()
	const contents = [...readContents({ root, tree, files })]
	const input = contents.map(([, content]) => `${objectIdOf(content)}\n`).join('')
	// one line per object asked, in order; `<id> missing` for one git does not hold
	const answers = readGit({ root, args: ['cat-file', '--batch-check'], input }).split('\n')
	return new Set(
		contents.filter((_, index) => answers[index].endsWith(' missing')).map(([file]) => file),
	)
}

/** The object id of a `<mode> <type> <object>` entry. */
function objectIdOf(content: string): string {
	return content.slice(content.lastIndexOf(' ') + 1)
}

/**
 * The files added since `fromTree`, held by no recorded production state (a red's stub is production), that a test
 * file changed since then imports and no production file imports: test helpers in the wrong folder.
 */
function testHelpersOf(params: HelperSearch): ReadonlySet<string> {
	const { root, fromTree, toTree, declaration, syncOutputs } = params
	const started = new Set(filesOfTree({ root, tree: fromTree }))
	const recorded = recordedProductionOf(root)
	const added = params.files.filter((file) => !started.has(file) && !recorded.has(file))
	if (added.length === 0) return new Set()
	const resolveModule = createModuleResolver({ root })
	function importedBy(files: readonly string[]): ReadonlySet<string> {
		const sources = files.filter(
			(file) => SOURCE_FILE_PATTERN.test(file) && existsSync(join(root, file)),
		)
		return new Set(
			sources.flatMap(function targetsOf(from) {
				const text = readFileSync(join(root, from), 'utf8')
				return moduleSpecifiers({ text, file: from }).flatMap((specifier) => {
					const found = resolveModule({ specifier, from })
					return found.kind === 'local' ? [found.file.split(sep).join(posix.sep)] : []
				})
			}),
		)
	}
	const changedTests = treeDiffOf({ root, fromTree, toTree }).filter((file) =>
		isPackageTestCode({ root, file, declaration }),
	)
	const byTests = importedBy(changedTests)
	const named = added.filter((file) => byTests.has(file))
	if (named.length === 0) return new Set()
	const production = filesOfTree({ root, tree: toTree }).filter((file) =>
		isProductionPath({ root, file, declaration, syncOutputs }),
	)
	const byProduction = importedBy(production)
	return new Set(named.filter((file) => !byProduction.has(file)))
}

/** The production files the tdd ledger's recorded states hold; none when it cannot be read. */
function recordedProductionOf(root: string): ReadonlySet<string> {
	const ledger = readLedger(root)
	if ('failure' in ledger) return new Set()
	const states = Object.values(ledger.production ?? {}).flatMap((each) => Object.values(each))
	return new Set(states.flatMap((files) => Object.keys(files)))
}

/** The package-relative names of the files the tree holds. */
function filesOfTree(params: { root: string; tree: string }): string[] {
	const { root, tree } = params
	return readGit({ root, args: ['ls-tree', '-r', '-z', '--name-only', tree] })
		.split('\0')
		.filter(Boolean)
}

/** The refusal: the head, one line per file, one route per reason, then the merge and generator lines. */
function refusalLinesOf(params: {
	params: StationIssuesCheckParams
	station: string
	start: LotEvent
	tree: string
	routeTree: string
	issues: readonly StationIssue[]
	helpers: ReadonlySet<string>
}): string[] {
	const { station, start, tree, routeTree, helpers } = params
	const { verb, input } = params.params
	const definition = definitionOf(station)
	const route = definition?.stubs
		? STATION_ISSUES_LINES.routeStubWriter
		: definition?.writes.includes('production')
			? STATION_ISSUES_LINES.routeImplementer
			: STATION_ISSUES_LINES.routeReviewer
	const values = { verb, station, lot: input.identity.name, run: String(start.run), tree }
	return [
		fillMessage({ template: STATION_ISSUES_LINES.head, values }),
		...params.issues.map(({ kind, file }) =>
			fillMessage({ template: STATION_ISSUES_LINES.file, values: { kind, file } }),
		),
		...(helpers.size > 0 ? [STATION_ISSUES_LINES.routeHelper] : []),
		...(params.issues.some((issue) => !helpers.has(issue.file))
			? [fillMessage({ template: route, values: { tree: routeTree } })]
			: []),
		STATION_ISSUES_LINES.merge,
		STATION_ISSUES_LINES.generator,
	]
}

/** At most `UNCHECKED_FILES_SHOWN` files, the rest counted. */
function shownFilesOf(files: readonly string[]): string {
	const sorted = [...files].sort()
	const shown = sorted.slice(0, UNCHECKED_FILES_SHOWN).join(UNCHECKED_FILES_SEPARATOR)
	const count = sorted.length - UNCHECKED_FILES_SHOWN
	return count > 0
		? shown + fillMessage({ template: STATION_ISSUES_LINES.more, values: { count: String(count) } })
		: shown
}

function definitionOf(station: string): StationDefinition | undefined {
	return STATIONS.find((definition) => definition.name === station)
}
