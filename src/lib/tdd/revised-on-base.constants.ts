/** The words of the lot base's answer for a revised case, why it gave none, and the path of the throwaway copy cut out of a cause. */
import { BASE_RED_FOLDER_PREFIX, BASE_RED_TREE_FOLDER } from './tdd.constants.ts'

/** The words every surface adds to a `revised` case: `{why}` the cause of no answer, `{files}` the files the lot adds. */
export const REVISED_ANSWER_WORDS = {
	passes: 'passes on the base too',
	red: 'fails on the base',
	none: 'the base gives no answer ({why})',
	lacks: "the base can't load {files}",
} as const

export const REVISED_NO_ANSWER_WHY = {
	otherBase: 'the run is measured from another base than the lot base',
	timedOut: 'its run there did not end in time',
	lacksFile: 'it lacks a file the test reads',
} as const

/** The words in place of an answer that no longer stands: the test code changed since, or the lot base moved. */
export const REVISED_OUT_OF_DATE_WORDS = {
	testCode: 'its test code changed after the base was asked: run dialecte tdd red',
	lotBase: 'the lot base changed after it was asked: run dialecte tdd red',
} as const

/** The path of the base's throwaway copy, up to the package it holds, wherever a cause names a file of it. */
export const BASE_COPY_PATH_PATTERN = new RegExp(
	`[^\\s'"]*/${BASE_RED_FOLDER_PREFIX}[^/]+/${BASE_RED_TREE_FOLDER}/`,
	'g',
)
