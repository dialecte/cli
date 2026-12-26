import {
	caseReadingOf,
	foldQuotes,
	isCaseForm,
	ledgerCasesOf,
	namesCase,
	splitCaseId,
} from './case-id.ts'
import { CASE_ARGUMENT_SEPARATOR } from './tdd.constants.ts'

import type {
	ChainKnownParams,
	ChainReadingParams,
	ChainStartsParams,
	FinalTargetsParams,
	ForwardHop,
	ForwardHopsParams,
	ForwardWalkParams,
	MovedChain,
	MovedChainParams,
	MovedSourcesParams,
	SameChainCaseParams,
} from './moved-chain.types.ts'
import type { LotMovedEntry, MovedFrom, TestCaseId } from './tdd.types.ts'

/** A case's identity for the walk's visited set. */
function visitKeyOf(testCase: TestCaseId): string {
	return JSON.stringify([testCase.file, testCase.name, testCase.project])
}

/** The cases, each once by its identity. */
function uniqueCasesOf(cases: readonly TestCaseId[]): TestCaseId[] {
	return [...new Map(cases.map((testCase) => [visitKeyOf(testCase), testCase])).values()]
}

/** Two projects a walk may join: equal, or either unspecified. */
function compatibleProjects(params: { left: string; right: string }): boolean {
	const { left, right } = params
	return left === '' || right === '' || left === right
}

// dialecte-allow duplicate-read: compares two concrete cases of a chain; sameCaseId compares two written ids
/** The one equality of the chain code: quotes folded, projects equal or either unspecified. */
export function sameChainCase(params: SameChainCaseParams): boolean {
	const { left, right } = params
	return (
		left.file === right.file &&
		foldQuotes(left.name) === foldQuotes(right.name) &&
		compatibleProjects({ left: left.project, right: right.project })
	)
}

/** The one `known` list of a call chain: the ledger's cases, then the run's or the change's, each once. */
export function chainKnownOf(params: ChainKnownParams): TestCaseId[] {
	const cases = params.cases.map(({ file, name, project }) => ({ file, name, project }))
	return uniqueCasesOf([...ledgerCasesOf({ ledger: params.ledger }), ...cases])
}

/**
 * The reading of a written case in the chain code: a known case it names first, in that case's spelling; else a trailing
 * bracket word is a project only when a known case runs in it, and part of the title otherwise.
 */
export function chainReadingOf(params: ChainReadingParams): TestCaseId {
	const { written, known } = params
	const reading = caseReadingOf(params)
	if (reading.project === '' || known.some((testCase) => namesCase({ written, testCase })))
		return reading
	if (known.some((testCase) => testCase.project === reading.project)) return reading
	const name = splitCaseId(written).rest.slice(CASE_ARGUMENT_SEPARATOR.length)
	return { file: reading.file, name, project: '' }
}

/** The case sources of `target` through `moved` case entries, transitively, nearest first, each once, each with its own name. */
export function movedSourcesOf(params: MovedSourcesParams): MovedFrom[] {
	const { entries, known } = params
	const hops = entries
		.filter((entry) => isCaseForm(entry.to))
		.map((entry) => ({
			entry,
			from: chainReadingOf({ written: entry.from, known }),
			to: chainReadingOf({ written: entry.to, known }),
		}))
	const visited = new Set([visitKeyOf(params.target)])
	const sources: MovedFrom[] = []
	const queue: TestCaseId[] = [params.target]
	for (const current of queue) {
		for (const hop of hops) {
			if (!sameChainCase({ left: hop.to, right: current })) continue
			const project = current.project || hop.to.project
			if (!compatibleProjects({ left: hop.from.project, right: project })) continue
			const from: TestCaseId = {
				file: hop.from.file,
				name: hop.from.name,
				project: project || hop.from.project,
			}
			const key = visitKeyOf(from)
			if (visited.has(key)) continue
			visited.add(key)
			sources.push({ entry: hop.entry, from })
			queue.push(from)
		}
	}
	return sources
}

/** The case an entry's `to` names when reached in `project`: its own suffix sets the project from there on. */
function arrivalOf(params: {
	entry: LotMovedEntry
	project: string
	known: readonly TestCaseId[]
}): TestCaseId {
	const to = chainReadingOf({ written: params.entry.to, known: params.known })
	return { ...to, project: to.project || params.project }
}

/** The hops leaving `current`: a side naming another project is not followed. */
function hopsFrom(params: ForwardHopsParams): ForwardHop[] {
	const { entries, current, known } = params
	return entries.flatMap(function hopOf(entry): ForwardHop[] {
		if (!isCaseForm(entry.from) || !isCaseForm(entry.to)) return []
		const from = chainReadingOf({ written: entry.from, known })
		if (!sameChainCase({ left: from, right: current })) return []
		const project = current.project || from.project
		const to = arrivalOf({ entry, project, known })
		return compatibleProjects({ left: to.project, right: project }) ? [{ entry, to }] : []
	})
}

/** The final cases the hops reach: a case the change holds, or one no further hop leaves, each once. */
function walkForward(params: ForwardWalkParams): TestCaseId[] {
	const { entries, known, inChange } = params
	const visited = new Set<LotMovedEntry>()
	function targetsOf(hop: ForwardHop): TestCaseId[] {
		visited.add(hop.entry)
		if (inChange.some((testCase) => sameChainCase({ left: testCase, right: hop.to })))
			return [hop.to]
		const onward = hopsFrom({ entries, current: hop.to, known }).filter(
			(next) => !visited.has(next.entry),
		)
		if (onward.length === 0) return [hop.to]
		return onward.flatMap(function onwardOf(next) {
			return visited.has(next.entry) ? [] : targetsOf(next)
		})
	}
	return uniqueCasesOf(params.first.flatMap(targetsOf))
}

/** The entry's `to`, or, when that case is absent from the change now and another entry's `from` names it, that entry's final targets. */
export function finalTargetsOf(params: FinalTargetsParams): TestCaseId[] {
	const { entry, entries, known, inChange } = params
	if (!isCaseForm(entry.to)) return []
	const project = params.project ?? chainReadingOf({ written: entry.from, known }).project
	const first = [{ entry, to: arrivalOf({ entry, project, known }) }].filter(
		({ to }) =>
			params.project === undefined || compatibleProjects({ left: to.project, right: project }),
	)
	return walkForward({ entries, first, known, inChange })
}

/** The sources and the final targets of a chain from a concrete case, carrying its project. */
export function movedChainOf(params: MovedChainParams): MovedChain {
	const { entries, from, known, inChange } = params
	return {
		sources: movedSourcesOf({ entries, target: from, known }).map((source) => source.from),
		targets: walkForward({
			entries,
			first: hopsFrom({ entries, current: from, known }),
			known,
			inChange,
		}),
	}
}

/** Every case one hop or more ahead of `from`, the intermediate ones included. */
function casesAheadOf(params: ForwardHopsParams): TestCaseId[] {
	const { entries, known, current } = params
	const visited = new Set([visitKeyOf(current)])
	const queue: TestCaseId[] = [current]
	for (const reached of queue) {
		for (const { to } of hopsFrom({ entries, current: reached, known })) {
			if (visited.has(visitKeyOf(to))) continue
			visited.add(visitKeyOf(to))
			queue.push(to)
		}
	}
	return queue.slice(1)
}

/**
 * The concrete cases a written `from` names: its one reading when it carries a project; else one per project of the known
 * cases of it and of every case its chain reaches (a hop never run included), one with no project when none.
 */
export function chainStartsOf(params: ChainStartsParams): TestCaseId[] {
	const { entries, written, known } = params
	const reading = chainReadingOf({ written, known })
	if (reading.project !== '') return [reading]
	const reached = [
		reading,
		...movedSourcesOf({ entries, target: reading, known }).map((source) => source.from),
		...casesAheadOf({ entries, current: reading, known }),
	]
	const projects = new Set(
		reached.flatMap((testCase) => [
			testCase.project,
			...known
				.filter((candidate) => sameChainCase({ left: candidate, right: testCase }))
				.map((candidate) => candidate.project),
		]),
	)
	projects.delete('')
	if (projects.size === 0) return [reading]
	return [...projects].map((project) => ({ ...reading, project }))
}
