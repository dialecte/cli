import { answerModels } from './answer-models.ts'

import { describe, expect, it } from 'vitest'

describe('answerModels', () => {
	it('vendor openai -> standard Sol, strong Sol (high), frontier Astra', () => {
		const { output, exitCode } = answerModels({ vendor: 'openai', json: false })

		expect(exitCode).toBe(0)
		expect(output).toMatch(/^standard {2}Sol$/m)
		expect(output).toMatch(/^strong {4}Sol \(high\)$/m)
		expect(output).toMatch(/^frontier {2}Astra$/m)
		expect(output).toContain('checked 2026-10-28')
		expect(answerModels({ vendor: 'anthropic', json: false }).output).toContain(
			'checked 2026-12-25',
		)
		expect(output).toMatch(/^fast {6}search and locate/m)
	})

	it('unknown vendor -> exit 1 with the known ids', () => {
		const { output, exitCode } = answerModels({ vendor: 'acme', json: false })

		expect(exitCode).toBe(1)
		expect(output).toContain('unknown vendor "acme"')
		expect(output).toContain('anthropic, openai, google, microsoft')
	})

	it('vendor microsoft -> the mai-code ids, the note naming Copilot and copilot --model', () => {
		const { output, exitCode } = answerModels({ vendor: 'microsoft', json: true })

		expect(exitCode).toBe(0)

		expect(output).toContain('mai-code-2-flash')

		const parsed = JSON.parse(output)

		expect(parsed.tiers).toEqual({
			fast: { model: 'mai-code-2-flash' },
			standard: { model: 'mai-code-2-flash' },
			strong: { model: 'mai-code-2' },
			frontier: { model: 'mai-code-2' },
		})
		expect(parsed.note).toContain('Copilot')
		expect(parsed.note).toContain('copilot --model')

		const text = answerModels({ vendor: 'microsoft', json: false })

		expect(text.exitCode).toBe(0)
		expect(text.output).toMatch(/^strong {4}mai-code-2$/m)
	})

	it('vendor anthropic -> frontier Fable 5.2', () => {
		const parsed = JSON.parse(answerModels({ vendor: 'anthropic', json: true }).output)

		expect(parsed.tiers.frontier).toEqual({ model: 'Fable 5.2' })
	})

	it.each([
		['fast', 'Haiku 5.5'],
		['standard', 'Sonnet 5.6'],
		['strong', 'Opus 5.6'],
		['frontier', 'Fable 5.2'],
	])('vendor anthropic -> %s tier is %s', (tier, model) => {
		const parsed = JSON.parse(answerModels({ vendor: 'anthropic', json: true }).output)

		expect(parsed.tiers[tier]).toEqual({ model })
	})

	it.each([
		['anthropic', '2026-12-25'],
		['openai', '2026-10-28'],
		['google', '2026-10-28'],
		['microsoft', '2026-10-28'],
	])('vendor %s, text -> checked %s', (vendor, date) => {
		const { output } = answerModels({ vendor, json: false })

		expect(output).toContain(`vendor ${vendor}  (checked ${date})`)
	})

	it.each([
		['anthropic', '2026-12-25'],
		['openai', '2026-10-28'],
		['google', '2026-10-28'],
		['microsoft', '2026-10-28'],
	])('vendor %s, json -> checkedAt %s', (vendor, date) => {
		const { checkedAt } = JSON.parse(answerModels({ vendor, json: true }).output)

		expect(checkedAt).toBe(date)
	})

	it('no vendor known -> exit 2 with the command to set it', () => {
		const { output, exitCode } = answerModels({ vendor: undefined, json: false })

		expect(exitCode).toBe(2)
		expect(output).toContain('dialecte skills sync --vendor')
	})

	it('--json -> the tiers, the date and the definitions as data', () => {
		const { output } = answerModels({ vendor: 'google', json: true })
		const parsed = JSON.parse(output)

		expect(parsed.vendor).toBe('google')
		expect(parsed.checkedAt).toBe('2026-10-28')
		expect(JSON.parse(answerModels({ vendor: 'anthropic', json: true }).output).checkedAt).toBe(
			'2026-12-25',
		)
		expect(parsed.tiers.strong).toEqual({ model: 'Pro' })
		expect(parsed.note).toContain('flagship')
		expect(Object.keys(parsed.definitions)).toEqual(['fast', 'standard', 'strong', 'frontier'])
	})

	it('the tier definitions: one review agent for both passes, no split review', () => {
		const { definitions } = JSON.parse(answerModels({ vendor: 'anthropic', json: true }).output)

		expect(definitions.strong).toContain('the review (one agent, both passes)')
		expect(definitions.fast).toContain('does file X say Y')
		expect(definitions.standard).toContain('independent readers of a standard')
		expect(Object.values(definitions).join(' ')).not.toMatch(/pass 1|pass 2/)
	})
})
