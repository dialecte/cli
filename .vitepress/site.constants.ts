/** The site's address prefix. */
export const SITE_BASE = '/cli/'

/** The host the site is served from. */
export const SITE_ORIGIN = 'https://dialecte.github.io'

/** The site's address, its prefix included. */
export const SITE_URL = `${SITE_ORIGIN}${SITE_BASE}`

/** The two files for agents the build writes at the site's root. */
export const LLMS_FILES = ['llms.txt', 'llms-full.txt'] as const

/** The repository the site documents. */
export const SOURCE_URL = 'https://github.com/dialecte/cli'

/** The nav bar. The two LLM files are build outputs, not pages: VitePress adds no base to them, so they carry it. */
export const NAV = [
	{ text: 'Home', link: '/' },
	{ text: 'Guide', link: '/guide/getting-started' },
	{ text: 'Commands', link: '/commands/' },
	{ text: 'Roadmap', link: '/roadmap' },
	{
		text: 'LLMs',
		items: LLMS_FILES.map((file) => ({
			text: file,
			link: `${SITE_BASE}${file}`,
			target: '_blank',
		})),
	},
	{ text: 'Source', link: SOURCE_URL },
]
