import type { ModelTierMap, ModelTierName, VendorHost } from './model-tiers.types.ts'

/** The vendor families of the tier map. */
export const VENDOR_IDS = ['anthropic', 'openai', 'google', 'microsoft'] as const

/** What an agent asks for instead of naming a model, cheapest first. */
export const TIER_NAMES = ['fast', 'standard', 'strong', 'frontier'] as const

/** What each tier is for, one line each. */
export const TIER_DEFINITIONS: Readonly<Record<ModelTierName, string>> = {
	fast: 'search and locate, graders with a schema, log and diff summaries, format and shape checks, "does file X say Y"',
	standard:
		'implementer on a mechanical or well-specified lot, fix mode on wording and rename findings, skill-eval runs, independent readers of a standard',
	strong:
		'the orchestrator, an implementer on a design-heavy lot, the review (one agent, both passes), adjudicating a disagreement, the retro',
	frontier:
		'rare: a plan challenge, a cross-repo architecture decision, a stuck lot after the 3-round cap',
}

/**
 * The model each vendor family offers per tier. Refresh with each cli release: a vendor's date is set when its names
 * are checked against its own model page.
 */
export const MODEL_TIERS: ModelTierMap = {
	vendors: {
		anthropic: {
			checkedAt: '2026-12-25',
			tiers: {
				fast: { model: 'Haiku 5.5' },
				standard: { model: 'Sonnet 5.6' },
				strong: { model: 'Opus 5.6' },
				frontier: { model: 'Fable 5.2' },
			},
		},
		openai: {
			checkedAt: '2026-10-28',
			tiers: {
				fast: { model: 'Luna' },
				standard: { model: 'Sol' },
				strong: { model: 'Sol', effort: 'high' },
				frontier: { model: 'Astra' },
			},
		},
		google: {
			checkedAt: '2026-10-28',
			note: "frontier: check Google's own model page for the current flagship (4 Argon, if generally available)",
			tiers: {
				fast: { model: 'Flash-Lite' },
				standard: { model: 'Flash' },
				strong: { model: 'Pro' },
				frontier: { model: 'the current flagship' },
			},
		},
		microsoft: {
			checkedAt: '2026-10-28',
			note: 'served by the Copilot host only: the ids are what `copilot --model` takes',
			tiers: {
				fast: { model: 'mai-code-2-flash' },
				standard: { model: 'mai-code-2-flash' },
				strong: { model: 'mai-code-2' },
				frontier: { model: 'mai-code-2' },
			},
		},
	},
}

/** Files that tell which agent a project is set up for, and the vendor families it serves; every path of an entry must exist. */
export const VENDOR_HOSTS: readonly VendorHost[] = [
	{
		agent: 'claude-code',
		skillTarget: 'claude',
		vendors: ['anthropic'],
		anyOf: [['.claude']],
		signatures: ['noreply@anthropic.com', 'Claude Code'],
		processMarkers: ['CLAUDECODE'],
	},
	{
		agent: 'codex',
		skillTarget: 'agents',
		vendors: ['openai'],
		anyOf: [['AGENTS.md', '.codex']],
		signatures: ['codex@openai.com', 'noreply@openai.com', 'chatgpt-codex-connector[bot]'],
		processMarkers: [],
	},
	{
		agent: 'gemini-cli',
		skillTarget: 'agents',
		vendors: ['google'],
		anyOf: [['.gemini']],
		signatures: ['Gemini CLI', 'gemini-code-assist[bot]'],
		processMarkers: [],
	},
	{
		agent: 'copilot',
		skillTarget: 'agents',
		vendors: ['anthropic', 'openai', 'google', 'microsoft'],
		anyOf: [['.github/copilot-instructions.md'], ['.github/skills']],
		signatures: ['Copilot@users.noreply.github.com', 'copilot-swe-agent[bot]', 'GitHub Copilot'],
		processMarkers: ['COPILOT_CLI'],
	},
	{
		agent: 'cursor',
		skillTarget: 'agents',
		vendors: ['anthropic', 'openai', 'google'],
		anyOf: [['.cursor']],
		signatures: ['cursoragent@cursor.com', 'Cursor Agent'],
		processMarkers: [],
	},
]
