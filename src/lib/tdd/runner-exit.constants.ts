/** The texts and exit codes of a run's judgement (`runner-exit.ts`). */
import type { TestRunner } from './tdd.types.ts'

/** The exits of each runner that say nothing failed; pytest answers 5 when no case ran. */
export const CLEAN_EXITS: Readonly<Record<TestRunner, readonly number[]>> = {
	vitest: [0],
	node: [0],
	pytest: [0, 5],
}

/** The exit the three runners answer for failed tests. */
export const FAILED_TESTS_EXIT = 1

export const ENDED_BY_SIGNAL = '{runner} was ended by a signal:'

export const NOT_THE_FAILED_TESTS_EXIT =
	'{runner} ended with exit {exit}, which is not its exit for failed tests:'

export const UNEXPLAINED_EXIT =
	'{runner} ended with exit 1, which no failed case and no unloaded file explains:'

export const ERROR_OUTSIDE_CASES_EXIT =
	'{runner} ended with exit 1, with an error outside its cases:'

/** A failed case in the tail of a failed run, its message after it when it has one. */
export const FAILED_CASE_LINE = 'failed: {file} > {case}'
