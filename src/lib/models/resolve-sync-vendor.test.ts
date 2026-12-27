import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import {
	AGENTS_CHECK_END,
	AGENTS_CHECK_LINE,
	AGENTS_CHECK_START,
} from '../stations/agents-file-check.constants.ts'
import { detectProjectVendor, resolveSyncVendor } from './resolve-sync-vendor.ts'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { VendorId } from './model-tiers.types.ts'

let root: string

function touch(path: string): void {
	mkdirSync(dirname(join(root, path)), { recursive: true })
	writeFileSync(join(root, path), '')
}

function resolve(params: { given?: string; remembered?: VendorId; interactive?: boolean }) {
	return resolveSyncVendor({
		given: params.given,
		remembered: params.remembered,
		cwd: root,
		interactive: params.interactive ?? false,
	})
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'resolve-vendor-'))
})

afterEach(() => {
	rmSync(root, { recursive: true, force: true })
})

describe('resolveSyncVendor', () => {
	it('no TTY, no vendor, nothing detected -> unset, the notice naming --vendor', () => {
		const resolution = resolve({})

		expect(resolution.kind).toBe('unset')
		expect(resolution.kind === 'unset' && resolution.notice).toContain('--vendor')
	})

	it('--vendor openai -> set, without detecting', () => {
		touch('.claude/settings.json')

		expect(resolve({ given: 'openai' })).toEqual({ kind: 'set', vendor: 'openai' })
	})

	it('--vendor acme -> rejected with the known ids', () => {
		expect(() => resolve({ given: 'acme' })).toThrow('anthropic, openai, google, microsoft')
	})

	it('a remembered vendor wins over detection', () => {
		touch('.claude/settings.json')

		expect(resolve({ remembered: 'google' })).toEqual({ kind: 'set', vendor: 'google' })
	})

	it('.claude/ only -> anthropic', () => {
		touch('.claude/settings.json')

		expect(resolve({})).toEqual({ kind: 'set', vendor: 'anthropic' })
	})

	it('a multi-vendor host on a TTY -> ask among every vendor; without a TTY -> unset', () => {
		touch('.github/copilot-instructions.md')

		expect(resolve({ interactive: true })).toEqual({
			kind: 'ask',
			candidates: ['anthropic', 'openai', 'google', 'microsoft'],
		})
		expect(resolve({}).kind).toBe('unset')
	})

	it('nothing detected on a TTY -> ask among every vendor', () => {
		expect(resolve({ interactive: true }).kind).toBe('ask')
	})

	it('.claude holding only the skills a sync wrote is no evidence of Claude Code', () => {
		touch('.claude/skills/.dialecte-skills.json')
		writeFileSync(join(root, '.claude/skills/.dialecte-skills.json'), '{"installed":[]}')

		expect(resolve({}).kind).toBe('unset')
	})

	it('.claude holding anything else as well -> anthropic', () => {
		touch('.claude/skills/.dialecte-skills.json')
		touch('.claude/settings.json')

		expect(resolve({})).toEqual({ kind: 'set', vendor: 'anthropic' })
	})

	it('.claude holding only the skills and station agents a sync wrote is no evidence; a settings.json beside them is, whatever hook it holds', () => {
		mkdirSync(join(root, '.claude/skills'), { recursive: true })
		writeFileSync(
			join(root, '.claude/skills/.dialecte-skills.json'),
			'{"installed":[],"stationAgents":["dialecte-reviewer.md"],"sessionCheck":true}',
		)
		mkdirSync(join(root, '.claude/agents'), { recursive: true })
		writeFileSync(join(root, '.claude/agents/dialecte-reviewer.md'), 'x')
		expect(detectProjectVendor(root)).toEqual({ kind: 'none' })

		const hook = { command: 'npx --no-install @dialecte/cli doctor --brief' }
		writeFileSync(
			join(root, '.claude/settings.json'),
			JSON.stringify({ hooks: { SessionStart: [{ hooks: [hook] }] } }),
		)
		expect(detectProjectVendor(root)).toMatchObject({ kind: 'one', vendor: 'anthropic' })

		writeFileSync(join(root, '.claude/settings.json'), JSON.stringify({ permissions: {} }))
		expect(detectProjectVendor(root)).toMatchObject({ kind: 'one', vendor: 'anthropic' })
	})

	it('.github/skills holding only synced skills is no evidence of Copilot; with its own skill it is', () => {
		touch('.github/skills/.dialecte-skills.json')
		writeFileSync(join(root, '.github/skills/.dialecte-skills.json'), '{"installed":[]}')
		expect(detectProjectVendor(root)).toEqual({ kind: 'none' })

		touch('.github/skills/my-own-skill/SKILL.md')
		expect(detectProjectVendor(root).kind).toBe('choose')
	})

	describe('AGENTS.md and .codex', () => {
		const SECTION = `${AGENTS_CHECK_START}\n\n${AGENTS_CHECK_LINE}\n\n${AGENTS_CHECK_END}\n`

		it('AGENTS.md holding only the sync section, with .codex/ -> no evidence of Codex', () => {
			writeFileSync(join(root, 'AGENTS.md'), SECTION)
			touch('.codex/config.toml')

			expect(detectProjectVendor(root)).toEqual({ kind: 'none' })
		})

		it('AGENTS.md with text of the user and the section, with .codex/ -> openai', () => {
			writeFileSync(join(root, 'AGENTS.md'), `# Mine\n\n${SECTION}`)
			touch('.codex/config.toml')

			expect(detectProjectVendor(root)).toMatchObject({ kind: 'one', vendor: 'openai' })
		})

		it("AGENTS.md being a folder, with .codex/ -> no throw, the user's own: openai", () => {
			mkdirSync(join(root, 'AGENTS.md'))
			touch('.codex/config.toml')

			expect(detectProjectVendor(root)).toMatchObject({ kind: 'one', vendor: 'openai' })
		})
	})
})
