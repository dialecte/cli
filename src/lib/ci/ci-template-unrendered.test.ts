/** A template the running renderer cannot render is refused, never written half rendered. */
import { symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { SELECTED_FILES } from './ci-template.constants.ts'
import { readCiTemplate, renderCiFiles } from './ci-template.ts'

import { describe, expect, it } from 'vitest'

import type { CiFacts } from './ci-template.types.ts'

const NO_FACT: CiFacts = {
	cli: 'source',
	typePerf: false,
	docs: false,
	playwright: false,
	testMode: false,
	skillsCheck: false,
}

const DOCS: CiFacts = { ...NO_FACT, docs: true }

const EVERY_FACT: CiFacts = {
	cli: 'installed',
	typePerf: true,
	docs: true,
	playwright: true,
	testMode: true,
	skillsCheck: true,
}

const TWO_CHANGES = /two changes/

const UNCLOSED = 'a\n#{{if docs}}\nb\n'
const NESTED = '#{{if docs}}\n#{{if playwright}}\nb\n#{{end}}\n#{{end}}\n'

function renderOf(params: { facts: CiFacts; text: string }): () => void {
	return function render(): void {
		renderCiFiles({ facts: params.facts, template: new Map([['a.yml', params.text]]) })
	}
}

describe('renderCiFiles on a template it cannot render', () => {
	it.each([
		{
			name: 'a slot left unfilled',
			facts: NO_FACT,
			text: 'run: __dialecte_new__\n',
			marker: '__dialecte_new__',
		},
		{
			name: 'a slot with no cli prefix, unfilled',
			facts: NO_FACT,
			text: 'node: __node_version__\n',
			marker: '__node_version__',
		},
		{
			name: 'a malformed condition line',
			facts: NO_FACT,
			text: '#{{if not docs}}\nb\n#{{end}}\n',
			marker: '#{{if not docs}}',
		},
		{ name: 'a block never closed, its fact true', facts: DOCS, text: UNCLOSED, marker: 'docs' },
		{
			name: 'a block never closed, its fact false',
			facts: NO_FACT,
			text: UNCLOSED,
			marker: 'docs',
		},
		{
			name: 'outer fact true: an if inside a block',
			facts: DOCS,
			text: NESTED,
			marker: 'playwright',
		},
		{
			name: 'outer fact false: an if inside a block',
			facts: NO_FACT,
			text: NESTED,
			marker: 'playwright',
		},
		{ name: 'an end with none open', facts: NO_FACT, text: 'a\n#{{end}}\n', marker: '{{end}}' },
		{
			name: 'a slot with a dash, unfilled',
			facts: NO_FACT,
			text: 'run: __dialecte-new__\n',
			marker: '__dialecte-new__',
		},
		{
			name: 'a condition marker with a space',
			facts: NO_FACT,
			text: '# {{if docs}}\nb\n',
			marker: '# {{if docs}}',
		},
	])('$name → refused, naming it and the two-change route', ({ facts, text, marker }) => {
		const render = renderOf({ facts, text })

		expect(render).toThrow(marker)
		expect(render).toThrow('templates/ci/a.yml')
		expect(render).toThrow(TWO_CHANGES)
	})

	it('a condition naming no fact → refused, naming it and the two-change route', () => {
		const render = renderOf({ facts: NO_FACT, text: '#{{if unknownFact}}\n#{{end}}\n' })

		expect(render).toThrow('unknownFact')
		expect(render).toThrow('templates/ci/a.yml')
		expect(render).toThrow(TWO_CHANGES)
	})
})

describe('readCiTemplate on a folder it cannot read as a template', () => {
	it('a symlink among the template files → refused, naming it', () => {
		const folder = temporaryFolder('dialecte-ci-link-')
		writeFiles({ root: folder, files: { 'templates/ci/a.yml': 'a\n' } })
		symlinkSync('a.yml', join(folder, 'templates/ci/b.yml'))

		expect(() => readCiTemplate({ runningPackage: folder })).toThrow('templates/ci/b.yml')
	})
})

describe('renderCiFiles on the shipped template', () => {
	it.each([
		{
			name: 'cli facts',
			facts: { ...NO_FACT, skillsCheck: true },
			dropped: Object.keys(SELECTED_FILES),
		},
		{ name: 'core-shaped facts', facts: EVERY_FACT, dropped: [] },
	])('$name → every selected file rendered', ({ facts, dropped }) => {
		const template = readCiTemplate()

		expect([...renderCiFiles({ facts, template }).keys()]).toEqual(
			[...template.keys()].filter((path) => !dropped.includes(path)),
		)
	})
})
