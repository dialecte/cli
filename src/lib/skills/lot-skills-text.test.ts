/**
 * @guard
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { VERB_PLACES } from '../cli-floor/verb-places.constants.ts'
import { LOCAL_TESTS_LINE } from '../session/local-test-set.constants.ts'
import { SIGNER_POLICY } from '../store/signer-policy.constants.ts'
import { signerKindOf } from '../store/signer-rules.ts'
import {
	CLI_VERSION_PATTERNS,
	CONTRIBUTING_CODE_RULES_PAGE,
	CONTRIBUTING_LANDING_CHANGES_PAGE,
	CONTRIBUTING_LOT_IN_A_PACKAGE_PAGE,
	CONTRIBUTING_SKILL_PAGE,
	LOT_BRIEFS_PAGE,
	LOT_CI_FIRST_PAGE,
	LOT_DESIGN_LINK,
	LOT_DESIGN_PAGE,
	LOT_MODEL_TIERS_PAGE,
	LOT_SKILL_PAGE,
	LOT_STANDARD_CHECK_PAGE,
	LOT_STATIONS_PAGE,
	STATION_NUMBER_PATTERNS,
	UNASKED_GATE_PATTERNS,
} from './lot-skills-text.constants'

import { describe, expect, it } from 'vitest'

const REPOSITORY_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

/** The pages of the two skills that may spell a `lot` command, and the command page of `lot`. */
const SKILL_FOLDERS = ['skills/dialecte-lot', 'skills/dialecte-contributing'] as const
const LOT_HOSTS_PAGE = 'skills/dialecte-lot/references/hosts.md'
const LOT_COMMAND_PAGE = 'doc/commands/lot.md'

/** An inline code span, over a line break included. */
const CODE_SPAN = /`[^`]+`/g

/** A `lot decide` command that writes the `fixed` state, and a `lot scope` command that adds a path. */
const DECIDE_FIXED_COMMAND = /\blot decide\b[\s\S]*\bfixed\b/
const SCOPE_ADD_COMMAND = /\blot scope\b[\s\S]*--add\b/

/** The states a sentence lists as run from the main checkout: "`accepted` and `logged` run from the main checkout". */
const MAIN_CHECKOUT_STATES = /((?:`[a-z-]+`(?:, | and )?)+) run from the main checkout/

/** Who signs `lot decide … fixed`, as SKILL.md says it; `signerKindOf` holds the fact. */
const LOT_SIGNER_SENTENCE =
	'`fixed` is signed: a person or the orchestrator (the bare word `orchestrator` is taken); a lot session, a station and an agent label (`orchestrator-4`) are refused.'

/** Where each page sends a reader for the hook steps that count no tests. */
const HOOK_STEPS_WORDING = [
	{
		page: LOT_SKILL_PAGE,
		wording: '(`lot status` of a CI-first lot names them on its `local tests:` line)',
	},
	{ page: LOT_CI_FIRST_PAGE, wording: '(`lot status` names them on its `local tests:` line)' },
] as const

/** A hand-written list of the cli's hook steps, which went stale once. */
const HOOK_STEPS_BY_NAME = /in the cli, `check`/

/** A session hook the cli writes no more. */
const SESSION_HOOK = /SessionStart/

/** The `fixed` state as the command page of `lot` writes it. */
/** Who signs `lot scope … --add`, as ci-first.md says it; `signerKindOf` holds what is refused. */
const SCOPE_ADD_SIGNER_SENTENCE =
	'A person or the orchestrator signs an `--add`, never the session of a lot.'

const FIXED_STATE_SIGNED =
	'`fixed <round> [note] --by <who>` (a round after the one that raised it, signed by a person or the orchestrator, from the main checkout)'

function offendingLines(params: { page: string; patterns: readonly RegExp[] }): string[] {
	const { page, patterns } = params
	return readFileSync(join(REPOSITORY_ROOT, page), 'utf8')
		.split('\n')
		.flatMap((line, index) =>
			patterns.some((pattern) => pattern.test(line)) ? [`${page}:${index + 1}: ${line}`] : [],
		)
}

function missingLink(params: { page: string; link: string; target: string }): string[] {
	const { page, link, target } = params
	const linked = readFileSync(join(REPOSITORY_ROOT, page), 'utf8').includes(link)
	const present = existsSync(join(REPOSITORY_ROOT, target))
	return [
		...(linked ? [] : [`${page}: no link ${link}`]),
		...(present ? [] : [`${target}: the linked page does not exist`]),
	]
}

/** A page's text with every run of blanks and line breaks as one space. */
function flatTextOf(page: string): string {
	return readFileSync(join(REPOSITORY_ROOT, page), 'utf8').replace(/\s+/g, ' ')
}

/** The markdown pages of the two skills, their eval cases left out. */
function skillPages(): string[] {
	return SKILL_FOLDERS.flatMap((folder) => [
		`${folder}/SKILL.md`,
		...readdirSync(join(REPOSITORY_ROOT, folder, 'references')).map(
			(name) => `${folder}/references/${name}`,
		),
	])
}

/** The blocks of the skill pages (a paragraph or a list item) that spell a command matching `command`. */
function blocksSpelling(command: RegExp): { page: string; block: string; spans: string[] }[] {
	return skillPages().flatMap((page) =>
		readFileSync(join(REPOSITORY_ROOT, page), 'utf8')
			.split(/\n\s*\n|\n(?=\s*[-*] )/)
			.flatMap((block) => {
				const spans = (block.match(CODE_SPAN) ?? []).filter((span) => command.test(span))
				return spans.length ? [{ page, block: block.replace(/\s+/g, ' '), spans }] : []
			}),
	)
}

/** The commands lacking `--by`; a line saying so when the skills spell no such command at all. */
function unsignedCommands(command: RegExp): string[] {
	const blocks = blocksSpelling(command)
	if (!blocks.length) return [`no command of the skills matches ${command}`]
	return blocks.flatMap(({ page, spans }) =>
		spans.filter((span) => !span.includes('--by')).map((span) => `${page}: ${span}`),
	)
}

/** The states of `lot decide` that `VERB_PLACES` runs from the main checkout. */
function mainCheckoutStates(): string[] {
	return VERB_PLACES.flatMap((row) =>
		row.verb === 'decide' && row.place === 'main' && 'form' in row ? [`\`${row.form}\``] : [],
	)
}

describe('dialecte-lot skill text', () => {
	it.each([
		[
			'SKILL.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_SKILL_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'stations.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_STATIONS_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'model-tiers.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_MODEL_TIERS_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'SKILL.md of dialecte-lot -> names no cli version',
			() => offendingLines({ page: LOT_SKILL_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'SKILL.md of dialecte-lot -> names no gate run the walk does not ask',
			() => offendingLines({ page: LOT_SKILL_PAGE, patterns: UNASKED_GATE_PATTERNS }),
		],
		[
			'stations.md of dialecte-lot -> names no gate run the walk does not ask',
			() => offendingLines({ page: LOT_STATIONS_PAGE, patterns: UNASKED_GATE_PATTERNS }),
		],
		[
			'briefs.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_BRIEFS_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'ci-first.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_CI_FIRST_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'briefs.md of dialecte-lot -> names no cli version',
			() => offendingLines({ page: LOT_BRIEFS_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'ci-first.md of dialecte-lot -> names no cli version',
			() => offendingLines({ page: LOT_CI_FIRST_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'standard-check.md of dialecte-lot -> names no cli version',
			() => offendingLines({ page: LOT_STANDARD_CHECK_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'briefs.md of dialecte-lot -> names no gate run the walk does not ask',
			() => offendingLines({ page: LOT_BRIEFS_PAGE, patterns: UNASKED_GATE_PATTERNS }),
		],
		[
			'SKILL.md of dialecte-lot -> links its design page',
			() => missingLink({ page: LOT_SKILL_PAGE, link: LOT_DESIGN_LINK, target: LOT_DESIGN_PAGE }),
		],
		[
			'SKILL.md of dialecte-contributing -> names no station by number',
			() => offendingLines({ page: CONTRIBUTING_SKILL_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'lot-in-a-package.md of dialecte-contributing -> names no station by number',
			() =>
				offendingLines({
					page: CONTRIBUTING_LOT_IN_A_PACKAGE_PAGE,
					patterns: STATION_NUMBER_PATTERNS,
				}),
		],
		[
			'SKILL.md of dialecte-contributing -> names no cli version',
			() => offendingLines({ page: CONTRIBUTING_SKILL_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'landing-changes.md of dialecte-contributing -> names no cli version',
			() =>
				offendingLines({ page: CONTRIBUTING_LANDING_CHANGES_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'lot-in-a-package.md of dialecte-contributing -> names no cli version',
			() =>
				offendingLines({
					page: CONTRIBUTING_LOT_IN_A_PACKAGE_PAGE,
					patterns: CLI_VERSION_PATTERNS,
				}),
		],
		[
			'code-rules.md of dialecte-contributing -> names no cli version',
			() => offendingLines({ page: CONTRIBUTING_CODE_RULES_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'SKILL.md of dialecte-contributing -> names no gate run the walk does not ask',
			() => offendingLines({ page: CONTRIBUTING_SKILL_PAGE, patterns: UNASKED_GATE_PATTERNS }),
		],
		[
			'lot-in-a-package.md of dialecte-contributing -> names no gate run the walk does not ask',
			() =>
				offendingLines({
					page: CONTRIBUTING_LOT_IN_A_PACKAGE_PAGE,
					patterns: UNASKED_GATE_PATTERNS,
				}),
		],
	] as [string, () => string[]][])('%s', (_title, act) => {
		expect(act()).toEqual([])
	})
})

describe('the skills say who signs a command and where it runs', () => {
	it('each `lot decide … fixed` command -> names --by, and its paragraph lists the states of the main checkout', () => {
		expect(SIGNER_POLICY['decide.fixed']).toBe('person-or-orchestrator')
		expect(unsignedCommands(DECIDE_FIXED_COMMAND)).toEqual([])
		for (const { page, block } of blocksSpelling(DECIDE_FIXED_COMMAND)) {
			expect(block).toContain('from the main checkout')
			if (page !== LOT_SKILL_PAGE) continue
			const listed = MAIN_CHECKOUT_STATES.exec(block)?.[1]?.match(CODE_SPAN)
			expect(listed).toEqual(mainCheckoutStates())
		}
	})

	it('each `lot scope … --add` command -> names --by, and its paragraph names the main checkout', () => {
		expect(SIGNER_POLICY['scope.add']).toBe('person-or-orchestrator')
		expect(VERB_PLACES).toContainEqual({
			command: 'lot',
			verb: 'scope',
			form: '--add',
			place: 'main',
		})
		expect(unsignedCommands(SCOPE_ADD_COMMAND)).toEqual([])
		for (const { block } of blocksSpelling(SCOPE_ADD_COMMAND)) {
			expect(block).toContain('from the main checkout')
			expect(block).toContain(SCOPE_ADD_SIGNER_SENTENCE)
		}
	})

	it('SKILL.md of dialecte-lot -> says which signers `fixed` takes and refuses', () => {
		expect(signerKindOf({ by: 'orchestrator' })).toBe('orchestrator')
		expect(signerKindOf({ by: 'orchestrator-4' })).toBe('session')
		expect(flatTextOf(LOT_SKILL_PAGE)).toContain(LOT_SIGNER_SENTENCE)
	})

	it('SKILL.md and ci-first.md -> send to `lot status` for the hook steps and list none by name', () => {
		expect(LOCAL_TESTS_LINE).toBe('local tests: {tests}')
		for (const { page, wording } of HOOK_STEPS_WORDING) {
			expect(flatTextOf(page)).toContain(wording)
			expect(flatTextOf(page)).not.toMatch(HOOK_STEPS_BY_NAME)
		}
	})

	it('hosts.md of dialecte-lot -> names no session hook', () => {
		expect(offendingLines({ page: LOT_HOSTS_PAGE, patterns: [SESSION_HOOK] })).toEqual([])
	})

	it('the command page of lot -> writes the `fixed` state with its signer', () => {
		expect(flatTextOf(LOT_COMMAND_PAGE)).toContain(FIXED_STATE_SIGNED)
	})
})
