import { COMMAND_FAMILIES } from '../src/lib/command-map/command-map.constants.ts'
import { listedCommands } from '../src/lib/command-map/render-help.ts'
import { ALL_COMMANDS_ITEM, COMMANDS_ROUTE } from './sidebar.constants.ts'

import type { CommandsSidebar, SidebarGroup } from './sidebar.types.ts'

/** The commands sidebar: a first "All commands" item, then one group per family, in help order, each command once. */
export function buildCommandsSidebar(): CommandsSidebar {
	const commands = listedCommands()
	const groups = COMMAND_FAMILIES.map((family): SidebarGroup => ({
		text: family,
		items: commands
			.filter((command) => command.entry.family === family)
			.map((command) => ({ text: command.name, link: `${COMMANDS_ROUTE}${command.name}` })),
	})).filter((group) => group.items.length > 0)
	return [ALL_COMMANDS_ITEM, ...groups]
}
