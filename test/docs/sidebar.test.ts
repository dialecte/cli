/**
 * @guard
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

import { buildCommandsSidebar } from '../../.vitepress/sidebar.ts'
import { COMMAND_FAMILIES } from '../../src/lib/command-map/command-map.constants.ts'
import { listedCommands } from '../../src/lib/command-map/render-help.ts'

import { describe, expect, it } from 'vitest'

import type { SidebarGroup } from '../../.vitepress/sidebar.types.ts'

const COMMANDS_FOLDER = join(import.meta.dirname, '..', '..', 'doc', 'commands')
const ALL_COMMANDS_ITEM = { text: 'All commands', link: '/commands/' }

/** A sidebar entry that is a family group, not a link. */
function isGroup(entry: unknown): entry is SidebarGroup {
	return typeof entry === 'object' && entry !== null && 'items' in entry
}

describe('commands sidebar', () => {
	it('the sidebar → opens with the All commands link', () => {
		expect(buildCommandsSidebar()[0]).toEqual(ALL_COMMANDS_ITEM)
	})

	it('the listed commands → each once under its family, families in help order, links /commands/<name>', () => {
		const commands = listedCommands()
		const families = COMMAND_FAMILIES.filter((family) =>
			commands.some((command) => command.entry.family === family),
		)
		expect(buildCommandsSidebar().slice(1)).toEqual(
			families.map((family) => ({
				text: family,
				items: commands
					.filter((command) => command.entry.family === family)
					.map((command) => ({ text: command.name, link: `/commands/${command.name}` })),
			})),
		)
	})

	it('every doc/commands page but index → has an entry', () => {
		const pages = readdirSync(COMMANDS_FOLDER)
			.filter((file) => file.endsWith('.md') && file !== 'index.md')
			.map((file) => `/commands/${file.slice(0, -3)}`)
		expect(
			buildCommandsSidebar()
				.filter(isGroup)
				.flatMap((group) => group.items.map((item) => item.link)),
		).toEqual(expect.arrayContaining(pages))
	})
})
