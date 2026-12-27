/**
 * The command pages name no vendor, model or agent harness in prose: identifiers (keys, model ids, paths, flag
 * values) are allowed as code. Names appear here only as identifiers, never in prose: the offending words are built
 * from the registries.
 * @guard
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { MODEL_TIERS, VENDOR_HOSTS } from '../models/model-tiers.constants.ts'
import { commandPageNameFindings, registryNames } from './public-names.ts'

import { describe, expect, it } from 'vitest'

import type { PageNameFinding } from './public-names.types.ts'

const COMMANDS_FOLDER = join(import.meta.dirname, '..', '..', '..', 'doc', 'commands')
const FENCE = '```'

/** The word with its first letter in capitals. */
function capitalised(word: string): string {
	return `${word.charAt(0).toUpperCase()}${word.slice(1)}`
}

/** The registry agent at that index of the host table, first word, as written (lowercase); throws when absent. */
function hostKey(params: { index: number }): string {
	const word = VENDOR_HOSTS[params.index]?.agent.split('-')[0]
	if (!word) throw new Error(`no host at index ${params.index}`)
	return word
}

/** The first word of the registry agent at that index of the host table, capitalised: a product name in prose. */
function hostWord(params: { index: number }): string {
	return capitalised(hostKey(params))
}

/** The first tier model of the registry that holds a space, as written: a model name of several words. */
function spacedModel(): string {
	const model = Object.values(MODEL_TIERS.vendors)
		.flatMap((vendor) => Object.values(vendor.tiers))
		.map((tier) => tier.model)
		.find((name) => name.includes(' ') && !name.startsWith('the '))
	if (!model) throw new Error('no spaced model in the registry')
	return model
}

const LEAD = hostWord({ index: 3 })
const LEAD_KEY = hostKey({ index: 3 })
const OTHER = hostWord({ index: 4 })
const OTHER_KEY = hostKey({ index: 4 })
const SPACED = spacedModel()

type Case = {
	title: string
	text: string
	findings: PageNameFinding[]
}

const CASES: Case[] = [
	{
		title: 'a capitalised registry agent name in prose → a finding with its line and name',
		text: `# Page\n\nThe ${LEAD} host reads the files.\n`,
		findings: [{ line: 3, name: LEAD_KEY }],
	},
	{
		title: 'a code span wrapping a line, its path on the second line → no finding',
		text: `# Page\n\nThe skills go in \`the folder\n.claude/skills/x\` for the target.\n`,
		findings: [],
	},
	{
		title:
			'code spans of a key, a folder, a model id and a flag value → no finding, the longest name wins',
		text: [
			'# Page',
			'',
			'The keys are `anthropic`, the folder is `.claude/skills`, the id is `mai-code-2-flash`,',
			'the other id is `mai-code-2`, and the flag is `--vendor github`.',
			'',
		].join('\n'),
		findings: [],
	},
	{
		title: 'a fenced block of flags, values and paths → no finding',
		text: [
			'# Page',
			'',
			`${FENCE}text`,
			'usage: tool models [--vendor <anthropic|openai>]',
			'  --vendor openai',
			'  --vendor=openai',
			`  [--agent claude,${OTHER_KEY}]`,
			'  .github/x.yml',
			FENCE,
			'',
		].join('\n'),
		findings: [],
	},
	{
		title: 'a fenced block with a capitalised harness name in a sentence → a finding',
		text: [
			'# Page',
			'',
			`${FENCE}text`,
			'usage: tool models',
			`  Run it where ${OTHER} is the host.`,
			FENCE,
			'',
		].join('\n'),
		findings: [{ line: 5, name: OTHER_KEY }],
	},
	{
		title: 'a lowercase name in a prose code span → a finding',
		text: `# Page\n\nRead the ids \`${LEAD_KEY} --model\` takes.\n`,
		findings: [{ line: 3, name: LEAD_KEY }],
	},
	{
		title: 'a capitalised name alone in a code span → a finding',
		text: `# Page\n\nThe target \`${capitalised(LEAD_KEY)}\` is set.\n`,
		findings: [{ line: 3, name: LEAD_KEY }],
	},
	{
		title:
			'an indented fence and a mid-line triple backtick → the fence is left out, the line after the mid-line backticks is prose',
		text: [
			'# Page',
			'',
			'- step one:',
			'',
			`  ${FENCE}text`,
			`  look in .${OTHER_KEY}/rules`,
			`  ${FENCE}`,
			'',
			`A line with ${FENCE}x${FENCE} in the middle and the ${OTHER} host.`,
			'',
			`Then look in .${OTHER_KEY}/rules for more.`,
			'',
		].join('\n'),
		findings: [
			{ line: 9, name: OTHER_KEY },
			{ line: 11, name: OTHER_KEY },
		],
	},
	{
		title: 'a model name of several words → one finding, the longest name',
		text: `# Page\n\nThe ${SPACED} tier is the fast one.\n`,
		findings: [{ line: 3, name: SPACED.toLowerCase() }],
	},
	{
		title: 'a tilde fence holding a lowercase glued name → no finding',
		text: ['# Page', '', '~~~text', `look in .${OTHER_KEY}/rules`, '~~~', ''].join('\n'),
		findings: [],
	},
	{
		title: 'an unclosed fence at the page end holding a lowercase glued name → no finding',
		text: ['# Page', '', `${FENCE}text`, `look in .${OTHER_KEY}/rules`, ''].join('\n'),
		findings: [],
	},
	{
		title: 'a URL inside a code span, then an identifier span later → no finding',
		text: '# Page\n\nSee `https://x.io/a` now.\n\nThe path `.claude/x` is set.\n',
		findings: [],
	},
	{
		title:
			'a link target spanning lines, then a name on a later line → the finding keeps its original line',
		text: [
			'# Page',
			'',
			'A stray a](b link starts',
			'continues here',
			'and closes) here.',
			'',
			`The ${LEAD} host.`,
			'',
		].join('\n'),
		findings: [{ line: 7, name: LEAD_KEY }],
	},
	{
		title:
			'a line opening like a fence with a backtick in its info string → not a fence, both lines are prose',
		text: [
			'# Page',
			'',
			`${FENCE}x${FENCE} then the ${OTHER} host.`,
			`Look in .${OTHER_KEY}/rules for more.`,
			'',
		].join('\n'),
		findings: [
			{ line: 3, name: OTHER_KEY },
			{ line: 4, name: OTHER_KEY },
		],
	},
	{
		title:
			'a stray backtick, then a blank line and prose with a later code span → the span does not open across the blank line, the prose name is a finding',
		text: [
			'# Page',
			'',
			'A `stray tick.',
			'',
			`Prose see .${OTHER_KEY}/rules here and use \`x\` too.`,
			'',
		].join('\n'),
		findings: [{ line: 5, name: OTHER_KEY }],
	},
	{
		title:
			'the same page with CRLF line ends → the blank line still ends the paragraph, the prose name is a finding',
		text: [
			'# Page',
			'',
			'A `stray tick.',
			'',
			`Prose see .${OTHER_KEY}/rules here and use \`x\` too.`,
			'',
		].join('\r\n'),
		findings: [{ line: 5, name: OTHER_KEY }],
	},
	{
		title: 'a link target and a bare URL holding a name → no finding',
		text: [
			'# Page',
			'',
			`See [the page](./${LEAD_KEY}/${OTHER_KEY}.md) and https://example.com/${LEAD_KEY}/${OTHER_KEY} for more.`,
			'',
		].join('\n'),
		findings: [],
	},
]

describe('the command page names', () => {
	const names = registryNames()

	it.each(CASES)('$title', ({ text, findings }) => {
		expect(commandPageNameFindings({ text, names })).toEqual(findings)
	})

	it('every committed command page → no finding in prose', () => {
		const pages = readdirSync(COMMANDS_FOLDER)
			.filter((file) => file.endsWith('.md'))
			.sort()
			.map((file) => ({ name: file, text: readFileSync(join(COMMANDS_FOLDER, file), 'utf8') }))

		expect(
			pages
				.map((page) => ({
					page: page.name,
					findings: commandPageNameFindings({ text: page.text, names }),
				}))
				.filter((page) => page.findings.length > 0),
		).toEqual([])
	})
})
