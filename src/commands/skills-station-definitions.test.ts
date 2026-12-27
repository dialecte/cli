/**
 * `checkPages` on the dialecte-lot station definitions page, and the shipped page's independent-reviewer section.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { linesWritten, spyStreams } from '../../test/stream-spies.ts'
import { findPackageFolder } from '../lib/find-package-folder.ts'
import { STATIONS_FILE } from '../lib/skills/check-station-definitions.constants.ts'
import { readSections } from '../lib/skills/check-station-definitions.ts'
import { checkPages } from './skills.ts'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StreamSpies } from '../../test/stream-spies.types.ts'

let parent: string
let root: string
let streams: StreamSpies

function write(path: string, content: string): void {
	mkdirSync(dirname(join(root, path)), { recursive: true })
	writeFileSync(join(root, path), content)
}

beforeEach(() => {
	parent = mkdtempSync(join(tmpdir(), 'dialecte-cli-station-definitions-'))
	root = join(parent, 'project')
	mkdirSync(root)
	streams = spyStreams()
})

afterEach(() => {
	vi.restoreAllMocks()
	rmSync(parent, { recursive: true, force: true })
})

describe('checkPages, the dialecte-lot station definitions', () => {
	const LOT_PAGE = `---\nname: dialecte-lot\ndescription: Use it.\n---\n`
	const STATION_PINS: [string, string, string][] = [
		['test-writer', 'standard', 'edit'],
		['test-reviewer', 'strong', 'review'],
		['implementer', 'standard', 'edit'],
		['implementer-strong', 'strong', 'edit'],
		['reviewer', 'strong', 'review'],
		['independent-reviewer', 'strong', 'review'],
		['fixer', 'standard', 'edit'],
		['eval-runner', 'standard', 'edit'],
		['grader', 'strong', 'read'],
		['standard-reader', 'standard', 'read'],
		['searcher', 'fast', 'read'],
	]
	const STATIONS_MD = `# Stations\n\n${STATION_PINS.map(
		([name, tier, access]) =>
			`### ${name}\n\n- Tier: ${tier}\n- Access: ${access}\n\nWhat it does.\n`,
	).join('\n')}`

	beforeEach(() => {
		write('package.json', JSON.stringify({ name: '@acme/lot' }))
		write('skills/dialecte-lot/SKILL.md', LOT_PAGE)
	})

	it('references/stations.md with every station, tier and access as the cli has them -> exit 0', () => {
		write('skills/dialecte-lot/references/stations.md', STATIONS_MD)

		expect(checkPages({ cwd: root, methods: [], workspace: undefined })).toBe(0)
	})

	it('references/stations.md missing -> exit 1', () => {
		expect(checkPages({ cwd: root, methods: [], workspace: undefined })).toBe(1)
	})

	it('a wrong Access line -> exit 1, the error names the station, expected and found', () => {
		const wrong = STATIONS_MD.replace(
			'### grader\n\n- Tier: strong\n- Access: read',
			'### grader\n\n- Tier: strong\n- Access: edit',
		)
		expect(wrong).not.toBe(STATIONS_MD)
		write('skills/dialecte-lot/references/stations.md', wrong)

		expect(checkPages({ cwd: root, methods: [], workspace: undefined })).toBe(1)
		const errors = linesWritten(streams.stderr).join('\n')
		expect(errors).toContain('grader')
		expect(errors).toContain('read')
		expect(errors).toContain('edit')
	})
})

describe('the shipped stations page', () => {
	it('independent-reviewer -> a section on the strong tier with review access', () => {
		const page = readFileSync(join(findPackageFolder(), STATIONS_FILE), 'utf8')

		const section = readSections(page).find((found) => found.name === 'independent-reviewer')

		expect(section?.lines).toEqual(expect.arrayContaining(['- Tier: strong', '- Access: review']))
	})
})
