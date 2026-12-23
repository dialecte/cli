/** A command's help definition, declared once with its name, and the command map computed from the definitions. */
import type {
	CommandDefinition,
	CommandMap,
	RenamedCommandName,
	RenamedEntry,
} from './command-map.types.ts'

/** A command's help definition, its name kept as the literal it is written as. */
export function defineCommand<const Name extends string>(
	definition: CommandDefinition<Name>,
): CommandDefinition<Name> {
	return definition
}

/** The command map: each definition's entry under its name, then the renamed commands. */
export function commandMapOf(params: {
	definitions: readonly CommandDefinition[]
	renamed: Record<RenamedCommandName, RenamedEntry>
}): CommandMap {
	const listed = Object.fromEntries(params.definitions.map(({ name, entry }) => [name, entry]))
	// Object.fromEntries loses the literal keys; command-definitions.test.ts pins the value (D3)
	return { ...listed, ...params.renamed } as CommandMap
}
