/**
 * The lists a change of the cli declares (`doc/commands/surface.json`), and the reading of a surface that another
 * build wrote: nothing of that build runs.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { isSiblingCheckout } from '../cli-floor/sibling-checkout.ts'
import { SURFACE_FILE } from '../command-map/command-reference.constants.ts'
import { findPackageFolder } from '../find-package-folder.ts'

import type { CommandSurface, RenamedWords } from '../command-map/command-map.types.ts'
import type { CliSurface, DeclaredStation, DeclaredSurface } from './cli-invocations.types.ts'

/**
 * The lists file of `root` when it is another checkout of the running cli's repository; undefined for any other
 * folder, and when the file is absent or does not read as these lists: the running cli's own lists then hold.
 */
export function readDeclaredSurface(params: {
	root: string
	runningPackage?: string
}): DeclaredSurface | undefined {
	const { root, runningPackage = findPackageFolder() } = params
	const file = join(root, SURFACE_FILE)
	if (!existsSync(file) || !isSiblingCheckout({ root, runningPackage })) return undefined
	const json = parseJson(readFileSync(file, 'utf8'))
	const surface = surfaceOf(json)
	const stations = isRecord(json) ? listOf({ value: json.stations, itemOf: stationOf }) : undefined
	return surface && stations ? { ...surface, stations } : undefined
}

/** A JSON text parsed, or undefined when it is none. */
export function parseJson(text: string): unknown {
	try {
		return JSON.parse(text)
	} catch {
		return undefined
	}
}

/** The commands' names, verbs and flags and the renamed forms of a `--help --json` answer; undefined when it has none. */
export function surfaceOf(json: unknown): CliSurface | undefined {
	if (!isRecord(json)) return undefined
	const commands = listOf({ value: json.commands, itemOf: commandOf })
	const renamed = listOf({ value: json.renamed, itemOf: renamedOf })
	return commands && renamed ? { commands, renamed } : undefined
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Each item of a list read by `itemOf`; undefined when it is no list or one item does not read. */
function listOf<Item>(params: {
	value: unknown
	itemOf: (value: unknown) => Item | undefined
}): Item[] | undefined {
	if (!Array.isArray(params.value)) return undefined
	const items = params.value.map(params.itemOf)
	const read = items.filter((item): item is Item => item !== undefined)
	return read.length === items.length ? read : undefined
}

function commandOf(value: unknown): CommandSurface | undefined {
	if (!isRecord(value) || typeof value.name !== 'string') return undefined
	if (!isWordList(value.verbs) || !isWordList(value.flags)) return undefined
	return { name: value.name, verbs: value.verbs, flags: value.flags }
}

function renamedOf(value: unknown): RenamedWords | undefined {
	if (!isRecord(value) || typeof value.old !== 'string' || typeof value.new !== 'string')
		return undefined
	return { old: value.old, new: value.new }
}

function stationOf(value: unknown): DeclaredStation | undefined {
	if (!isRecord(value) || typeof value.name !== 'string') return undefined
	if (typeof value.tier !== 'string' || typeof value.access !== 'string') return undefined
	return { name: value.name, tier: value.tier, access: value.access }
}

function isWordList(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((word) => typeof word === 'string')
}
