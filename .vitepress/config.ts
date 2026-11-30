import { commandPagesPlugin } from './command-pages.ts'
import { GUIDE_SIDEBAR } from './sidebar.constants.ts'
import { buildCommandsSidebar } from './sidebar.ts'
import { NAV, SITE_BASE } from './site.constants.ts'

import { defineConfig } from 'vitepress'
import llmstxt from 'vitepress-plugin-llms'

// https://vitepress.dev/reference/site-config
export default defineConfig({
	vite: {
		plugins: [llmstxt()],
	},
	srcDir: 'doc',
	base: SITE_BASE,

	title: 'Dialecte cli',
	description: 'The command line of the Dialecte packages',
	head: [['link', { rel: 'icon', href: `${SITE_BASE}logo.svg` }]],
	markdown: {
		config: (md) => {
			md.use(commandPagesPlugin)
		},
	},
	themeConfig: {
		// https://vitepress.dev/reference/default-theme-config
		logo: '/logo.svg',

		search: {
			provider: 'local',
		},

		nav: NAV,

		sidebar: {
			'/commands/': buildCommandsSidebar(),
			'/guide/': GUIDE_SIDEBAR,
		},
	},
})
