/** Hot-file owners on the forecast's pair lines: the entries a policy table gives the own shared paths of a pair. */
import { homedir } from 'node:os'

import { ConfigRefusal } from '../config/config-refusal.ts'
import { readPolicySettings } from '../config/read-policy-settings.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { matchesGlob } from '../tdd/match-glob.ts'
import { runBoundedGit } from './bounded-git.ts'
import { FORECAST_SHARED_CAP, HOT_FILE_TEXTS } from './forecast.constants.ts'

import type { ComparisonOutcome, HotEntries, HotFileEntry, HotFileTable } from './forecast.types.ts'

/** A table read: the table, or why it cannot be read. */
type HotTableRead = { table: HotFileTable } | { unreadable: string }

/** The entries of `table` for `paths`, capped, and how many were left out. */
export function hotEntriesOf(params: {
	paths: readonly string[]
	table: HotFileTable
}): HotEntries {
	const { paths, table } = params
	const all = paths.flatMap(function entriesOfPath(path): HotFileEntry[] {
		return Object.entries(table)
			.filter(([glob]) => matchesGlob({ path, glob }))
			.map(([glob, owner]) => ({
				path,
				glob,
				owner: owner.owner,
				...(owner.side === undefined ? {} : { side: owner.side }),
			}))
	})
	return {
		entries: all.slice(0, FORECAST_SHARED_CAP),
		more: Math.max(all.length - FORECAST_SHARED_CAP, 0),
	}
}

/** Why the table cannot be read: the refusal as the settings library prints it. */
export function unreadableReasonOf(params: { error: unknown }): string {
	const { error } = params
	if (error instanceof ConfigRefusal && error.findings[0] !== undefined) {
		const first = new ConfigRefusal([error.findings[0]]).message
		const others = error.findings.length - 1
		const refusal =
			others === 0
				? first
				: fillMessage({
						template: HOT_FILE_TEXTS.moreFindings,
						values: { finding: first, count: String(others) },
					})
		return fillMessage({
			template: HOT_FILE_TEXTS.unreadable,
			values: { refusal },
		})
	}
	const message = error instanceof Error ? error.message : String(error)
	return fillMessage({
		template: HOT_FILE_TEXTS.unreadable,
		values: { refusal: message.split('\n')[0] ?? '' },
	})
}

/** The table of the run, read at most once: the table, or why it cannot be read. */
export function hotTableReaderOf(params: { root: string }): () => HotTableRead {
	let read: HotTableRead | undefined
	return function readTable() {
		if (read !== undefined) return read
		try {
			const settings = readPolicySettings({
				root: params.root,
				environment: process.env,
				platform: process.platform,
				home: homedir(),
			})
			read = { table: settings.hotFileOwners ?? {} }
		} catch (error) {
			read = { unreadable: unreadableReasonOf({ error }) }
		}
		return read
	}
}

/** The paths a lot's own work changed since main, per snapshot; undefined when git cannot tell. */
export function ownPathsReaderOf(params: {
	root: string
	main: string
	limitMs: number
}): (snapshot: string) => ReadonlySet<string> | undefined {
	const known = new Map<string, ReadonlySet<string> | undefined>()
	return function readOwnPaths(snapshot) {
		if (known.has(snapshot)) return known.get(snapshot)
		const result =
			params.main === '' || snapshot === ''
				? undefined
				: runBoundedGit({
						root: params.root,
						args: ['diff', '--name-only', '--no-renames', '-z', `${params.main}...${snapshot}`],
						limitMs: params.limitMs,
					})
		const paths =
			result === undefined || result.timedOut || result.status !== 0
				? undefined
				: new Set(result.stdout.split('\0').filter((path) => path !== ''))
		known.set(snapshot, paths)
		return paths
	}
}

/** A pair's outcome with its hot entries; a clean pair sharing own paths reads unknown when the table cannot be read. */
export function hotOfPair(params: {
	outcome: ComparisonOutcome
	self: string
	other: string
	readOwnPaths: (snapshot: string) => ReadonlySet<string> | undefined
	readTable: () => HotTableRead
}): { outcome: ComparisonOutcome; hot?: HotEntries } {
	const { outcome } = params
	if (outcome.verdict === 'unknown') return { outcome }
	let own = outcome.shared
	for (const snapshot of [params.self, params.other]) {
		if (own.length === 0) return { outcome }
		const mine = params.readOwnPaths(snapshot)
		if (mine !== undefined) own = own.filter((path) => mine.has(path))
	}
	if (own.length === 0) return { outcome }
	const read = params.readTable()
	if ('unreadable' in read)
		return outcome.verdict === 'clean'
			? { outcome: { verdict: 'unknown', reason: read.unreadable } }
			: { outcome }
	const hot = hotEntriesOf({ paths: own, table: read.table })
	return hot.entries.length === 0 ? { outcome } : { outcome, hot }
}
