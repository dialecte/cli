import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'

import { README_ANCHOR_PAGES } from '../../.vitepress/command-pages.constants.ts'
import { GUIDE_SIDEBAR } from '../../.vitepress/sidebar.constants.ts'
import {
	LLMS_FILES,
	NAV,
	SITE_BASE,
	SITE_URL,
	SOURCE_URL,
} from '../../.vitepress/site.constants.ts'
import { pageFileOfRoute } from './page-route.ts'

import MarkdownIt from 'markdown-it'
import { createMarkdownRenderer } from 'vitepress'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const ROOT = join(import.meta.dirname, '..', '..')
const DOC_FOLDER = join(ROOT, 'doc')
const GUIDE_FOLDER = join(DOC_FOLDER, 'guide')
const REPOSITORY_URL = SOURCE_URL
const LLMS_LINKS = LLMS_FILES.map((file) => `${SITE_BASE}${file}`)
const LLMS_URLS = LLMS_FILES.map((file) => `${SITE_URL}${file}`)
const README_HEADINGS = [
	'# @dialecte/cli',
	'## Install',
	'## Documentation',
	'## Commands',
	'## Profiles',
	'## The base branch',
	'## MCP server',
	'## How it fits the ecosystem',
]

/** The slice of a markdown-it token the link reader uses. */
type LinkToken = {
	type: string
	tag?: string
	markup?: string
	content?: string
	attrGet: (name: string) => string | number | null
	children: LinkToken[] | null
}

type NavEntry = { link?: string; items?: NavEntry[] }

/** Every link of the nav, the items of a menu included. */
function navLinksOf(entries: readonly NavEntry[]): string[] {
	return entries.flatMap((entry) => [
		...(entry.link === undefined ? [] : [entry.link]),
		...navLinksOf(entry.items ?? []),
	])
}

/** The text without its leading frontmatter block. */
function bodyOf(text: string): string {
	return text.replace(/^---\n[\s\S]*?\n---\n/, '')
}

/** The target of every Markdown link of a page, fences and code spans left out by the parser. */
function linkTargetsOf(text: string): string[] {
	return linkTargetsIn(new MarkdownIt({ html: true }).parse(bodyOf(text), {}))
}

/** The href of every link token, children included. */
function linkTargetsIn(tokens: readonly LinkToken[]): string[] {
	return tokens.flatMap((token) => [
		...(token.type === 'link_open' ? [String(token.attrGet('href') ?? '')] : []),
		...linkTargetsIn(token.children ?? []),
	])
}

/** The heading lines of a file: every line starting with `#` outside a fence. */
function headingLinesOf(text: string): string[] {
	let inFence = false
	return text.split('\n').filter((line) => {
		if (/^\s*(```|~~~)/.test(line)) {
			inFence = !inFence
			return false
		}
		return !inFence && line.startsWith('#')
	})
}

/** The site links of a text grouped by the slug of the `##` section they sit in, each section's in order. */
function siteLinksBySectionOf(text: string): Record<string, string[]> {
	const groups: Record<string, string[]> = {}
	let section = ''
	const tokens = new MarkdownIt({ html: true }).parse(bodyOf(text), {}) as LinkToken[]
	tokens.forEach((token, index) => {
		if (token.type === 'heading_open' && token.tag === 'h2') {
			section = (tokens[index + 1]?.content ?? '')
				.toLowerCase()
				.replace(/[^a-z0-9 -]/g, '')
				.replace(/ /g, '-')
			return
		}
		for (const href of linkTargetsIn([token]).filter((target) => target.startsWith(SITE_URL)))
			groups[section] = [...(groups[section] ?? []), href]
	})
	return groups
}

/** The site links of a text written as bare autolinks (`<https://...>`), not as worded links. */
function siteAutolinksOf(text: string): string[] {
	return new MarkdownIt({ html: true })
		.parse(bodyOf(text), {})
		.flatMap((token) => token.children ?? [])
		.filter((token) => token.type === 'link_open' && token.markup === 'autolink')
		.map((token) => String(token.attrGet('href') ?? ''))
		.filter((href) => href.startsWith(SITE_URL))
}

/** Whether a `doc/` page renders a heading of that id, each page rendered once with the site's prefix. */
async function headingCheckerOf(): Promise<(params: { file: string; anchor: string }) => boolean> {
	const renderer = await createMarkdownRenderer(DOC_FOLDER, {}, SITE_BASE)
	const rendered = new Map<string, string>()
	function htmlOf(file: string): string {
		const known = rendered.get(file)
		if (known !== undefined) return known
		const html = renderer.render(readFileSync(file, 'utf8'), {
			relativePath: file.slice(DOC_FOLDER.length + 1),
		})
		rendered.set(file, html)
		return html
	}
	return function hasHeading(params: { file: string; anchor: string }): boolean {
		return new RegExp(`<h[1-6][^>]* id="${params.anchor}"`).test(htmlOf(params.file))
	}
}

describe('the guide, the nav and the home page', () => {
	it('the guide sidebar against doc/guide → the same pages both ways', () => {
		expect(
			readdirSync(GUIDE_FOLDER)
				.filter((file) => file.endsWith('.md'))
				.map((file) => `/guide/${file.slice(0, -3)}`)
				.sort(),
		).toEqual(GUIDE_SIDEBAR.map((item) => item.link).sort())
	})

	it('the nav links and the home page actions → the home page and the roadmap exist, every internal link names a page, the llms links read as the build writes them', () => {
		expect(
			['index.md', 'roadmap.md'].filter((file) => !existsSync(join(DOC_FOLDER, file))),
		).toEqual([])
		const frontmatter = parse(
			/^---\n([\s\S]*?)\n---/.exec(readFileSync(join(DOC_FOLDER, 'index.md'), 'utf8'))?.[1] ?? '',
		) as { hero?: { actions?: { link: string }[] } }
		const links = [
			...navLinksOf(NAV),
			...(frontmatter.hero?.actions ?? []).map((action) => action.link),
		]
		const internal = links.filter((link) => !/^https?:/.test(link) && !LLMS_LINKS.includes(link))
		const external = links.filter((link) => /^https?:/.test(link))

		expect({
			missing: internal.filter((link) => !existsSync(pageFileOfRoute(link))),
			llms: links.filter((link) => link.endsWith('.txt')),
			outsideRepository: external.filter(
				(link) => link !== REPOSITORY_URL && !link.startsWith(`${REPOSITORY_URL}/`),
			),
			actions: (frontmatter.hero?.actions ?? []).length > 0,
		}).toEqual({ missing: [], llms: LLMS_LINKS, outsideRepository: [], actions: true })
	})
})

describe('the README', () => {
	it('the README → its documentation, profile and base-branch sections each link their page on the site, written as worded links; every site link names an existing page and heading; no doc/ link', async () => {
		const readme = readFileSync(join(ROOT, 'README.md'), 'utf8')
		const targets = linkTargetsOf(readme)
		const siteLinks = targets.filter((target) => target.startsWith(SITE_URL))
		const hasHeading = await headingCheckerOf()

		expect({
			bySection: siteLinksBySectionOf(readme),
			autolinks: siteAutolinksOf(readme),
			broken: siteLinks.filter((link) => {
				const [route, anchor] = `/${link.slice(SITE_URL.length)}`.split('#')
				const file = pageFileOfRoute(route)
				if (!existsSync(file)) return true
				return anchor !== undefined && anchor !== '' && !hasHeading({ file, anchor })
			}),
			docLink: targets.filter((target) => /^(\.\/)?doc\//.test(target)),
		}).toEqual({
			bySection: Object.fromEntries([
				['documentation', [SITE_URL]],
				...Object.entries(README_ANCHOR_PAGES).map(([anchor, route]) => [
					anchor,
					[`${SITE_URL}${route.slice(1)}`],
				]),
			]),
			autolinks: [],
			broken: [],
			docLink: [],
		})
	})

	it("the README's headings → exactly the npm page's sections, in order", () => {
		expect(headingLinesOf(readFileSync(join(ROOT, 'README.md'), 'utf8'))).toEqual(README_HEADINGS)
	})
})

describe('the hand-written pages', () => {
	it('every Markdown link → a relative path to an existing page or heading, or a URL under the repository; never a root path nor the site', async () => {
		const pages = [
			...GUIDE_SIDEBAR.map((item) => join(DOC_FOLDER, `${item.link.slice(1)}.md`)),
			join(DOC_FOLDER, 'index.md'),
			join(DOC_FOLDER, 'roadmap.md'),
		]
		expect(pages.filter((page) => !existsSync(page))).toEqual([])
		const hasHeading = await headingCheckerOf()
		const problems = pages.flatMap((page) =>
			linkTargetsOf(readFileSync(page, 'utf8')).flatMap((target) => {
				const label = `${page.slice(DOC_FOLDER.length + 1)} → ${target}`
				if (target === REPOSITORY_URL || target.startsWith(`${REPOSITORY_URL}/`)) return []
				if (LLMS_URLS.includes(target)) return []
				if (target.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(target)) return [label]
				const [path, anchor] = target.split('#')
				const file = path === '' ? page : resolve(dirname(page), path)
				if (!file.startsWith(DOC_FOLDER + sep) || !existsSync(file)) return [label]
				if (anchor === undefined || anchor === '') return []
				return hasHeading({ file, anchor }) ? [] : [label]
			}),
		)

		expect(problems).toEqual([])
	})
})

describe('the agents page', () => {
	it('the agents page → links both llms files on the site', () => {
		const targets = linkTargetsOf(readFileSync(join(GUIDE_FOLDER, 'agents.md'), 'utf8'))

		expect(LLMS_URLS.filter((url) => !targets.includes(url))).toEqual([])
	})
})
