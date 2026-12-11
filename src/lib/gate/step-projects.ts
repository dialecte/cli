import { readCommandProjects, wordsPastRedirections } from '../tdd/ci-test-projects.ts'
import { shellCommands } from '../tdd/shell-words.ts'
import { VITEST_RUN_SUBCOMMANDS } from '../tdd/tdd.constants.ts'
import { withoutFlagValues } from '../tdd/vitest-flag-values.ts'
import { NPM_RUN_PATTERN, VITEST_COMMAND_PATTERN } from './gate-config.constants.ts'
import {
	BROWSER_INSTANCE_PATTERN,
	FILE_SKIP_PREFIXES,
	FILE_SKIP_WORDS,
	KEY_PROJECT_TEXT_PATTERN,
	NAME_FILTER_PREFIXES,
	NAME_FILTER_WORDS,
	NEGATED_PROJECT_PREFIX,
	NON_AND_CHAIN_PATTERN,
	QUOTED_SEGMENT_PATTERN,
	STEP_NARROWING_PREFIXES,
	STEP_NARROWING_WORDS,
} from './step-projects.constants.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { ProbedProject } from '../tdd/tdd.types.ts'
import type { GateStep } from './gate-config.types.ts'

/** A step that counts tests and runs vitest: its command names it, or the npm script it runs does. */
export function isVitestTestStep(params: { step: GateStep; packageJson: PackageJson }): boolean {
	const { step } = params
	if (step.counts !== 'tests') return false
	if (VITEST_COMMAND_PATTERN.test(step.run)) return true
	const script = NPM_RUN_PATTERN.exec(step.run)?.[1]
	return (
		script !== undefined && VITEST_COMMAND_PATTERN.test(params.packageJson.scripts?.[script] ?? '')
	)
}

/**
 * A vitest test step whose command, or the npm script it runs, holds a test-name filter (`-t`, `--testNamePattern`,
 * `--tagsFilter`, any spelling): no file it loads ran whole. Read from the step's own command and that one script,
 * as `isVitestTestStep` reads them.
 */
export function isNameNarrowed(params: { step: GateStep; packageJson: PackageJson }): boolean {
	const { step, packageJson } = params
	if (!isVitestTestStep({ step, packageJson })) return false
	const script = NPM_RUN_PATTERN.exec(step.run)?.[1]
	const texts = [step.run, ...(script === undefined ? [] : [packageJson.scripts?.[script] ?? ''])]
	return texts.some(holdsNameFilter)
}

/**
 * A vitest test step whose command, or the npm script it runs, skips files (`--shard`, `--exclude`, `--changed`,
 * `--related`, `related`, a positional file filter): the files it runs ran whole, the suite as a whole did not.
 */
export function isFileNarrowed(params: { step: GateStep; packageJson: PackageJson }): boolean {
	const { step, packageJson } = params
	if (!isVitestTestStep({ step, packageJson })) return false
	const script = NPM_RUN_PATTERN.exec(step.run)?.[1]
	const texts = [
		shellCommands(step.run),
		...(script === undefined ? [] : [scriptCommandsWithArguments({ step, script, packageJson })]),
	]
	return texts.some((commands) => commands.some(skipsFiles))
}

/** The npm script's commands, the arguments after `--` of the step's `npm run` appended to the last one. */
function scriptCommandsWithArguments(params: {
	step: GateStep
	script: string
	packageJson: PackageJson
}): string[][] {
	const commands = shellCommands(params.packageJson.scripts?.[params.script] ?? '')
	const run = shellCommands(params.step.run).find((words) => words[0] === 'npm')
	const dashes = run?.indexOf('--') ?? -1
	const extra = run && dashes >= 0 ? run.slice(dashes + 1) : []
	const last = commands.length - 1
	return commands.map((words, index) => (index === last ? [...words, ...extra] : words))
}

/**
 * A command's words without the values of its vitest options (`-t related` leaves `-t`); the words up to the vitest
 * word are kept as they are, and a command with no vitest word is returned whole.
 */
function wordsWithoutValues(words: readonly string[]): string[] {
	const start = words.findIndex((word) => VITEST_COMMAND_PATTERN.test(word))
	if (start < 0) return [...words]
	return [...words.slice(0, start + 1), ...withoutFlagValues({ words: words.slice(start + 1) })]
}

/** A command that holds a vitest word and a file-skip word or a positional file filter. */
function skipsFiles(words: readonly string[]): boolean {
	const start = words.findIndex((word) => VITEST_COMMAND_PATTERN.test(word))
	if (start < 0) return false
	return (
		wordsWithoutValues(words).some(
			(word) =>
				FILE_SKIP_WORDS.includes(word) ||
				FILE_SKIP_PREFIXES.some((prefix) => word.startsWith(prefix)),
		) || hasPositionalFilter(wordsPastRedirections(words))
	)
}

/**
 * The command already holds a file filter: a word after the vitest word that is no flag, no value of a flag and no
 * run subcommand (the first such word may be one); launcher words before the vitest word are not filters; no vitest
 * word, no filter. The values of the flags are dropped here, once.
 */
export function hasPositionalFilter(words: readonly string[]): boolean {
	const start = words.findIndex((word) => VITEST_COMMAND_PATTERN.test(word))
	if (start < 0) return false
	const operands = withoutFlagValues({ words: words.slice(start + 1) }).filter(
		(word) => !word.startsWith('-'),
	)
	return operands.some((word, at) => !(at === 0 && VITEST_RUN_SUBCOMMANDS.includes(word)))
}

/** The text has a name-filter word, bare or with an equals sign. */
function holdsNameFilter(text: string): boolean {
	return shellCommands(text)
		.flat()
		.some(
			(word) =>
				NAME_FILTER_WORDS.includes(word) ||
				NAME_FILTER_PREFIXES.some((prefix) => word.startsWith(prefix)),
		)
}

/**
 * The project names a vitest test step's command selects, as read (a negated `!name` kept), sorted and unique;
 * undefined when the step makes no claim (not vitest, an unreadable command, no positive project named, or a command
 * that runs only part of a project).
 */
export function testProjectsOf(params: {
	step: GateStep
	packageJson: PackageJson
}): string[] | undefined {
	const { step, packageJson } = params
	if (!isVitestTestStep({ step, packageJson })) return undefined
	const read = readCommandProjects({ run: step.run, packageJson })
	if ('reason' in read) return undefined
	const names = read.names
	// a list with no positive name selects nothing: no claim; a negated name beside a positive one is kept, it excludes
	if (!names.some((name) => !name.startsWith(NEGATED_PROJECT_PREFIX))) return undefined
	const texts = [step.run, ...read.scripts.map((script) => packageJson.scripts?.[script] ?? '')]
	if (texts.some(narrows) || texts.some(chainsBeyondAnd)) return undefined
	return [...new Set(names)].sort()
}

/**
 * The text chains commands with `;`, `||` or a single `&` outside quotes: the shell's exit follows the last command of
 * such a chain, so a project that failed could read as passed. Chains joined only by `&&` keep their claim.
 */
function chainsBeyondAnd(text: string): boolean {
	return NON_AND_CHAIN_PATTERN.test(text.replace(QUOTED_SEGMENT_PATTERN, ''))
}

/**
 * The text has a command word that runs only part of the selected tests. Read per command: the values of a vitest
 * command's options are no word (`--reporter related`); a command with no vitest word (an `npm run` step whose script
 * holds it, with its `--` extras) is read as it is.
 */
function narrows(text: string): boolean {
	return shellCommands(text).some((words) =>
		wordsWithoutValues(words).some(
			(word) =>
				STEP_NARROWING_WORDS.includes(word) ||
				STEP_NARROWING_PREFIXES.some((prefix) => word.startsWith(prefix)),
		),
	)
}

/**
 * The project a test key names (`|<project>| <file>`), with its parent for a browser instance; undefined for a bare file.
 * A project literally named like a browser instance (`x (y)`) reads as an instance of `x`: such a project is unsupported,
 * and a claim naming `x` also takes it.
 */
export function projectOfKey(key: string): Pick<ProbedProject, 'name' | 'parent'> | undefined {
	const name = KEY_PROJECT_TEXT_PATTERN.exec(key)?.[1]?.trim()
	if (!name) return undefined
	return { name, parent: BROWSER_INSTANCE_PATTERN.exec(name)?.[1] ?? name }
}
