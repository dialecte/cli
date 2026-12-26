/** The help's render constants, the registry of the command definitions (`definitions/<name>.constants.ts`) and the command map computed from them. */
import { renamedEntriesOf } from '../review-rounds/review-round-verbs.ts'
import { commandMapOf } from './define-command.ts'
import { API_DEFINITION } from './definitions/api.constants.ts'
import { ASK_DEFINITION } from './definitions/ask.constants.ts'
import { AUDIT_DEFINITION } from './definitions/audit.constants.ts'
import { BENCH_DEFINITION } from './definitions/bench.constants.ts'
import { CHANGELOG_DEFINITION } from './definitions/changelog.constants.ts'
import { CI_DEFINITION } from './definitions/ci.constants.ts'
import { CONFIG_DEFINITION } from './definitions/config.constants.ts'
import { CONTRIB_DEFINITION } from './definitions/contrib.constants.ts'
import { CORPUS_DEFINITION } from './definitions/corpus.constants.ts'
import { COVERAGE_DEFINITION } from './definitions/coverage.constants.ts'
import { DOCTOR_DEFINITION } from './definitions/doctor.constants.ts'
import { EXPLAIN_DEFINITION } from './definitions/explain.constants.ts'
import { FACTS_DEFINITION } from './definitions/facts.constants.ts'
import { FIXTURE_DEFINITION } from './definitions/fixture.constants.ts'
import { GATE_DEFINITION } from './definitions/gate.constants.ts'
import { HANDOVER_DEFINITION } from './definitions/handover.constants.ts'
import { HEALTH_DEFINITION } from './definitions/health.constants.ts'
import { INBOX_DEFINITION } from './definitions/inbox.constants.ts'
import { LOT_DEFINITION } from './definitions/lot.constants.ts'
import { MEMBERS_DEFINITION } from './definitions/members.constants.ts'
import { MODELS_DEFINITION } from './definitions/models.constants.ts'
import { MUTANTS_DEFINITION } from './definitions/mutants.constants.ts'
import { NARROWING_DEFINITION } from './definitions/narrowing.constants.ts'
import { NEW_DEFINITION } from './definitions/new.constants.ts'
import { ORCHESTRATE_DEFINITION } from './definitions/orchestrate.constants.ts'
import { PLAN_DEFINITION } from './definitions/plan.constants.ts'
import { RULES_DEFINITION } from './definitions/rules.constants.ts'
import { RUN_DEFINITION } from './definitions/run.constants.ts'
import { RUNNER_DEFINITION } from './definitions/runner.constants.ts'
import { SCHEMA_DEFINITION } from './definitions/schema.constants.ts'
import { SKILLS_DEFINITION } from './definitions/skills.constants.ts'
import { STANDARD_DEFINITION } from './definitions/standard.constants.ts'
import { TDD_DEFINITION } from './definitions/tdd.constants.ts'
import { TEXT_DEFINITION } from './definitions/text.constants.ts'
import { WORKTREE_DEFINITION } from './definitions/worktree.constants.ts'

import type { CommandFamily, CommandMap } from './command-map.types.ts'

/** The families, in the order the help prints them. */
export const COMMAND_FAMILIES: readonly CommandFamily[] = [
	'Discover',
	'Use',
	'Grow',
	'Plan',
	'Check',
	'Hand over',
	'Workspace',
	'Maintain',
]

/** The first line of the global help. */
export const GLOBAL_HELP_TITLE = 'dialecte - the Dialecte cli: discover, use and grow a Dialecte'

/** The lines under the families: where the rest of the help is. */
export const GLOBAL_HELP_FOOTER = [
	'dialecte <command> --help      that command only',
	'dialecte --help --json         every command, verb, flag and exit code',
] as const

/**
 * The flags of the zero-config commands (coverage, bench, narrowing, audit), each with its value: the global
 * notes print them, and a usage line's `[zero-config flags]` stands for them.
 */
export const ZERO_CONFIG_FLAGS = {
	overrides: [
		'--namespace <Name>',
		'--entry <import>',
		'--constants-dir <dir>',
		'--out <dir>',
		'--version <v>',
		'--tsconfig <f>',
	],
	formatting: ['--format-config <path>', '--no-format'],
} as const

/** What a usage line writes in place of the zero-config flags. */
export const ZERO_CONFIG_USAGE = '[zero-config flags]'

/** A flag of a usage line: `--name`, not inside a word. */
export const USAGE_FLAG_PATTERN = /(?<![\w-])--[a-z][a-z0-9-]*/g

/** A verb: a bare lowercase word (`finding`, `no-reuse`), not a placeholder, a file name or a flag. */
export const VERB_SHAPE_PATTERN = /^[a-z][a-z-]*$/

/** What holds for every command, after the footer of the global help. */
export const GLOBAL_HELP_NOTES = [
	'Exit codes: 0 an answer or green, 1 nothing found or a failed check, 2 usage or refused;',
	'a command says when it differs. --help or -h before -- prints that command only, runs nothing.',
	'',
	'Zero-config (coverage, bench, narrowing, audit): namespace = capitalized package name, versions',
	'from src/<version>/definition/; core is benched through a built-in test dialect. Override in the',
	'package.json "dialecte" field or with flags:',
	`  ${ZERO_CONFIG_FLAGS.overrides.join('  ')}`,
	`Generated files are formatted with the package's oxfmt: ${ZERO_CONFIG_FLAGS.formatting.join(' | ')}.`,
	'Env: COVERAGE_CHILD_CAP=N (cap child edges).',
] as const

/** The width the family names are padded to on their line of the global help. */
export const FAMILY_COLUMN_WIDTH = 12

/** The space between the commands of a family's line. */
export const FAMILY_COMMAND_SEPARATOR = '  '

/** The indentation of a section's usage lines, notes, exit codes and example. */
export const SECTION_INDENT = '  '

/** The most columns a note line of a section takes, its indentation included. */
export const NOTE_WIDTH = 100

/** The start of a note about one verb or flag (`run - ...`): its continuation lines hang under the text after it. */
export const NOTE_VERB_PATTERN = /^\S+ - /

/** The headings of a command section. */
export const SECTION_HEADINGS = {
	exitCodes: 'exit codes:',
	example: 'e.g.',
} as const

/** The words every usage line of a command starts with, before the command's name. */
export const USAGE_PREFIX = 'dialecte '

/** Every listed command's definition, in help order (family order, then the order inside a family). */
export const COMMAND_DEFINITIONS = [
	API_DEFINITION,
	MEMBERS_DEFINITION,
	SCHEMA_DEFINITION,
	EXPLAIN_DEFINITION,
	STANDARD_DEFINITION,
	FACTS_DEFINITION,
	ASK_DEFINITION,
	RUN_DEFINITION,
	FIXTURE_DEFINITION,
	NEW_DEFINITION,
	LOT_DEFINITION,
	INBOX_DEFINITION,
	HEALTH_DEFINITION,
	PLAN_DEFINITION,
	GATE_DEFINITION,
	TDD_DEFINITION,
	RULES_DEFINITION,
	CONTRIB_DEFINITION,
	CHANGELOG_DEFINITION,
	CI_DEFINITION,
	MUTANTS_DEFINITION,
	HANDOVER_DEFINITION,
	ORCHESTRATE_DEFINITION,
	RUNNER_DEFINITION,
	WORKTREE_DEFINITION,
	DOCTOR_DEFINITION,
	MODELS_DEFINITION,
	SKILLS_DEFINITION,
	CORPUS_DEFINITION,
	CONFIG_DEFINITION,
	BENCH_DEFINITION,
	COVERAGE_DEFINITION,
	NARROWING_DEFINITION,
	AUDIT_DEFINITION,
	TEXT_DEFINITION,
] as const

/** The command map: each definition's entry under its name, then the renamed commands (from `RENAMED_FORMS`). */
export const COMMAND_MAP: CommandMap = commandMapOf({
	definitions: COMMAND_DEFINITIONS,
	renamed: renamedEntriesOf(),
})
