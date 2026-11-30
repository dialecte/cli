/** One link of the sidebar. */
export type SidebarItem = { text: string; link: string }

/** One group of the sidebar: a family and its commands. */
export type SidebarGroup = { text: string; items: SidebarItem[] }

/** The commands sidebar: the leading "All commands" link, then one group per family. */
export type CommandsSidebar = Array<SidebarItem | SidebarGroup>
