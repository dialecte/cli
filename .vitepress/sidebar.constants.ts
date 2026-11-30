import type { SidebarItem } from './sidebar.types.ts'

/** The first item of the commands sidebar: the generated index of every command. */
export const ALL_COMMANDS_ITEM: SidebarItem = { text: 'All commands', link: '/commands/' }

/** The route under which every command page sits. */
export const COMMANDS_ROUTE = '/commands/'

/** The guide pages, in reading order: the one list of them. */
export const GUIDE_SIDEBAR: SidebarItem[] = [
	{ text: 'Getting started', link: '/guide/getting-started' },
	{ text: 'The lot engine', link: '/guide/lot-engine' },
	{ text: 'Concepts', link: '/guide/concepts' },
	{ text: 'By hand', link: '/guide/by-hand' },
	{ text: 'Working with agents', link: '/guide/agents' },
	{ text: 'Developing the cli', link: '/guide/developing' },
]
