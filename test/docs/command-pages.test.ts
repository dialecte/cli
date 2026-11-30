import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { README_ANCHOR_PAGES } from '../../.vitepress/command-pages.constants.ts'
import { commandPagesPlugin } from '../../.vitepress/command-pages.ts'
import { pageFileOfRoute } from './page-route.ts'

import MarkdownIt from 'markdown-it'
import { createMarkdownRenderer } from 'vitepress'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..', '..')
const DOC_FOLDER = join(ROOT, 'doc')
const COMMANDS_FOLDER = join(DOC_FOLDER, 'commands')
const README_LINK = /\(\.\.\/\.\.\/README\.md#([^)\s]+)\)/g

const SITE_OPTIONS = { html: true }

function commandPageFiles(): string[] {
	return readdirSync(COMMANDS_FOLDER).filter((file) => file.endsWith('.md'))
}

describe('command pages plugin', () => {
	it('a commands page with <who> in prose, alone on a line and in a list item → the text, the comment kept', () => {
		const source = [
			'<!-- generated:start -->',
			'',
			'Pass <who> to name it.',
			'',
			'<who>',
			'',
			'- the <who> item',
			'',
		].join('\n')
		expect(
			new MarkdownIt(SITE_OPTIONS)
				.use(commandPagesPlugin)
				.render(source, { relativePath: 'commands/gate.md' }),
		).toBe(
			[
				'<div v-pre>',
				'<!-- generated:start -->',
				'<p>Pass &lt;who&gt; to name it.</p>',
				'&lt;who&gt;',
				'<ul>',
				'<li>the &lt;who&gt; item</li>',
				'</ul>',
				'</div>',
				'',
			].join('\n'),
		)
	})

	it('a commands page with inline code holding ${{ matrix.x }} → wrapped in one v-pre div, braces as written', () => {
		expect(
			new MarkdownIt(SITE_OPTIONS)
				.use(commandPagesPlugin)
				.render('Use `${{ matrix.x }}` here.\n', { relativePath: 'commands/tdd.md' }),
		).toBe(
			['<div v-pre>', '<p>Use <code>${{ matrix.x }}</code> here.</p>', '</div>', ''].join('\n'),
		)
	})

	it('a page outside commands/ → wrapped, <who> kept as HTML, a README link kept as is', () => {
		const source = 'A <who>name</who> and `{{ x }}`.\n\n[x](../../README.md#profiles)\n'
		expect(
			new MarkdownIt(SITE_OPTIONS)
				.use(commandPagesPlugin)
				.render(source, { relativePath: 'guide/concepts.md' }),
		).toBe(
			[
				'<div v-pre>',
				'<p>A <who>name</who> and <code>{{ x }}</code>.</p>',
				'<p><a href="../../README.md#profiles">x</a></p>',
				'</div>',
				'',
			].join('\n'),
		)
	})

	it('an inline render of Click → the text alone, no wrapper', () => {
		expect(
			new MarkdownIt(SITE_OPTIONS)
				.use(commandPagesPlugin)
				.renderInline('Click', { relativePath: 'commands/gate.md' }),
		).toBe('Click')
	})

	it('[the base branch](../../README.md#the-base-branch) in a commands page → the concepts section', () => {
		const source = '[the base branch](../../README.md#the-base-branch)\n'
		expect(
			new MarkdownIt(SITE_OPTIONS)
				.use(commandPagesPlugin)
				.render(source, { relativePath: 'commands/lot.md' }),
		).toContain('href="/guide/concepts#the-base-branch"')
	})

	it('[profiles](../../README.md#profiles) in a commands page → the getting started section', () => {
		const source = '[profiles](../../README.md#profiles)\n'
		expect(
			new MarkdownIt(SITE_OPTIONS)
				.use(commandPagesPlugin)
				.render(source, { relativePath: 'commands/doctor.md' }),
		).toContain('href="/guide/getting-started#profiles"')
	})

	it('a README link with an unmapped anchor (#nowhere) in a commands page → the link as is', () => {
		const source = '[x](../../README.md#nowhere)\n'
		expect(
			new MarkdownIt(SITE_OPTIONS)
				.use(commandPagesPlugin)
				.render(source, { relativePath: 'commands/lot.md' }),
		).toContain('href="../../README.md#nowhere"')
	})

	it('every README link of the committed commands pages → anchor mapped, guide page rendered with that heading id', async () => {
		const anchors = [
			...new Set(
				commandPageFiles().flatMap((file) =>
					[...readFileSync(join(COMMANDS_FOLDER, file), 'utf8').matchAll(README_LINK)].map(
						(match) => match[1],
					),
				),
			),
		]
		expect(anchors.length).toBeGreaterThan(0)
		const renderer = await createMarkdownRenderer(DOC_FOLDER, {}, '/cli/')
		for (const anchor of anchors) {
			expect(Object.keys(README_ANCHOR_PAGES)).toContain(anchor)
			const route = README_ANCHOR_PAGES[anchor] ?? ''
			const pageFile = pageFileOfRoute(route)
			expect(existsSync(pageFile)).toBe(true)
			const html = renderer.render(readFileSync(pageFile, 'utf8'), {
				relativePath: pageFile.slice(DOC_FOLDER.length + 1),
			})
			expect(html).toMatch(new RegExp(`<h[1-6][^>]* id="${anchor}"`))
		}
	})
})
