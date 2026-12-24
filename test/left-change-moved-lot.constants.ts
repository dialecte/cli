import { NEW_CASE_NAME } from './left-change-lot.constants.ts'
import { A4_RENAMED_TITLE } from './orphaned-reds-lot.constants.ts'

/** The file a `lot moved` entry of the left-change rows names as the new home of `NEW_FILE`'s cases. */
export const MOVED_TO_FILE = 'src/dataflow/extra-renamed.test.ts'
/** The carried case's label in `MOVED_TO_FILE`: the case keeps its title. */
export const MOVED_TO_LABEL = `${MOVED_TO_FILE}::${NEW_CASE_NAME}`
export const MOVED_FILE_REASON = 'the file was renamed, its cases kept'

/** The head of the gate's note about a moved entry that carries nothing. */
export const UNUSED_MOVED_NOTE = 'unused moved entry'

/** The renamed A4's call with another body: its test code differs from the red's. */
export const A4_RENAMED_CHANGED_CALL = `\tit('${A4_RENAMED_TITLE}', () => { expect(add(-1, 2)).toEqual(1) })`

/** When a person records a `lot moved` entry after the renamed case earned its own red. */
export const MOVED_AFTER_RED_AT = new Date('2026-11-24T09:42:00.000Z')

/** The head of the line of a moved entry whose source red retired through its target's own red. */
export const SUPERSEDED_HEAD = 'superseded  '

/** Where a row renames the base's `RETIRE_FILE` to, git pairing the two. */
export const MOVED_PAIR_FILE = 'src/dataflow/add-renamed.test.ts'

/** A file the base never held and no red names: the `from` of a moved entry that carries nothing. */
export const UNUSED_FROM_FILE = 'src/dataflow/old.test.ts'
export const UNUSED_REASON = 'the file was split, nothing of it was red'
