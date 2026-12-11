import { readCommandProjects } from '../tdd/ci-test-projects.ts'
import { shellCommands } from '../tdd/shell-words.ts'
import { NPM_RUN_PATTERN, VITEST_COMMAND_PATTERN } from './gate-config.constants.ts'
import {
	BROWSER_INSTANCE_PATTERN,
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

/** The text has a command word that runs only part of the selected tests. */
function narrows(text: string): boolean {
	return shellCommands(text)
		.flat()
		.some(
			(word) =>
				STEP_NARROWING_WORDS.includes(word) ||
				STEP_NARROWING_PREFIXES.some((prefix) => word.startsWith(prefix)),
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
