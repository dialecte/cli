import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'

import { GUIDE_SIDEBAR } from '../../.vitepress/sidebar.constants.ts'
import { NAV, SOURCE_URL } from '../../.vitepress/site.constants.ts'
import { pageFileOfRoute } from './page-route.ts'

import MarkdownIt from 'markdown-it'
import { createMarkdownRenderer } from 'vitepress'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const ROOT = join(import.meta.dirname, '..', '..')
const DOC_FOLDER = join(ROOT, 'doc')
const GUIDE_FOLDER = join(DOC_FOLDER, 'guide')
const REPOSITORY_URL = SOURCE_URL
const SITE_URL = 'https://dialecte.github.io/cli'
const LLMS_LINKS = ['/cli/llms.txt', '/cli/llms-full.txt']
const README_HEADINGS = [
	'# @dialecte/cli',
	'## Install',
	'## Commands',
	'## Profiles',
	'## The base branch',
	'## MCP server',
	'## How it fits the ecosystem',
]

/** The slice of a markdown-it token the link reader uses. */
type LinkToken = {
	type: string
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
	it('the README → no link to the site, no doc/ link', () => {
		const readme = readFileSync(join(ROOT, 'README.md'), 'utf8')

		expect({
			siteUrl: readme.includes(SITE_URL),
			docLink: linkTargetsOf(readme).filter((target) => /^(\.\/)?doc\//.test(target)),
		}).toEqual({ siteUrl: false, docLink: [] })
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
		const renderer = await createMarkdownRenderer(DOC_FOLDER, {}, '/cli/')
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
		const problems = pages.flatMap((page) =>
			linkTargetsOf(readFileSync(page, 'utf8')).flatMap((target) => {
				const label = `${page.slice(DOC_FOLDER.length + 1)} → ${target}`
				if (target === REPOSITORY_URL || target.startsWith(`${REPOSITORY_URL}/`)) return []
				if (target.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(target)) return [label]
				const [path, anchor] = target.split('#')
				const file = path === '' ? page : resolve(dirname(page), path)
				if (!file.startsWith(DOC_FOLDER + sep) || !existsSync(file)) return [label]
				if (anchor === undefined || anchor === '') return []
				return new RegExp(`<h[1-6][^>]* id="${anchor}"`).test(htmlOf(file)) ? [] : [label]
			}),
		)

		expect(problems).toEqual([])
	})
})
