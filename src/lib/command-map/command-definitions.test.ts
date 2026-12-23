/** The command definitions: one file per listed command under `definitions/`, the registry and the map computed from them. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { renamedEntriesOf } from '../review-rounds/review-round-verbs.ts'
import { COMMAND_DEFINITIONS, COMMAND_FAMILIES, COMMAND_MAP } from './command-map.constants.ts'
import { listedCommands } from './render-help.ts'

import { describe, expect, it } from 'vitest'

import type { CommandDefinition } from './command-map.types.ts'

/** The folder of the definition files, one `<name>.constants.ts` per listed command. */
const DEFINITIONS_FOLDER = join(import.meta.dirname, 'definitions')

/** The file suffix of a definition file. */
const DEFINITION_SUFFIX = '.constants.ts'

/** Each definition file's name without its suffix, with the one definition it exports; no folder reads as no file. */
async function definitionFilesOf(): Promise<Map<string, CommandDefinition | undefined>> {
	const files = existsSync(DEFINITIONS_FOLDER)
		? readdirSync(DEFINITIONS_FOLDER).filter((file) => file.endsWith(DEFINITION_SUFFIX))
		: []
	const pairs = await Promise.all(
		files.map(async function definitionOf(file): Promise<[string, CommandDefinition | undefined]> {
			const exported: Record<string, CommandDefinition | undefined> = await import(
				join(DEFINITIONS_FOLDER, file)
			)
			const name = file.slice(0, -DEFINITION_SUFFIX.length)
			return [name, exported[definitionConstantOf(name)]]
		}),
	)
	return new Map(pairs)
}

/** The constant a definition file exports: `lot` → `LOT_DEFINITION`. */
function definitionConstantOf(name: string): string {
	return `${name.toUpperCase().replaceAll('-', '_')}_DEFINITION`
}

describe('the command definitions', () => {
	it('D1 the definitions folder → one file per listed command, each declaring its own name', async () => {
		const files = await definitionFilesOf()
		const declared = [...files].map(([file, definition]) => [file, definition?.name]).sort()
		const listed = listedCommands()
			.map(({ name }) => [name, name])
			.sort()
		expect(declared).toEqual(listed)
	})

	it('D2 the registry → the files’ own definitions, once each, in help order', async () => {
		const files = await definitionFilesOf()
		const registry = COMMAND_DEFINITIONS.map((definition) => [
			definition.name,
			definition === files.get(definition.name),
		])
		const helpOrder = COMMAND_FAMILIES.flatMap((family) =>
			listedCommands().filter((command) => command.entry.family === family),
		)
		expect(registry).toEqual(helpOrder.map(({ name }) => [name, true]))
	})

	it('D3 the command map → the definitions’ entries, then the renamed commands', () => {
		expect(Object.entries(COMMAND_MAP)).toEqual([
			...COMMAND_DEFINITIONS.map(({ name, entry }) => [name, entry]),
			...Object.entries(renamedEntriesOf()),
		])
	})
})
