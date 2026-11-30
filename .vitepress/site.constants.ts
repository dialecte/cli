/** The site's address prefix. */
export const SITE_BASE = '/cli/'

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
		items: [
			{ text: 'llms.txt', link: `${SITE_BASE}llms.txt`, target: '_blank' },
			{ text: 'llms-full.txt', link: `${SITE_BASE}llms-full.txt`, target: '_blank' },
		],
	},
	{ text: 'Source', link: SOURCE_URL },
]
