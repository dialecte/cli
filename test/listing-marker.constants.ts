/** The environment variable that names the file the marker test writes when it is collected (a listing or a run). */
export const LISTING_MARKER_VARIABLE = 'LISTING_MARKER_FILE'

/** Where the marker test goes in a lot's worktree. */
export const LISTING_MARKER_TEST_FILE = 'src/dataflow/marks-listing.test.ts'

/** A test file that writes the file the variable names when it is collected, then holds one passing case. */
export const LISTING_MARKER_TEST = [
	"import { writeFileSync } from 'node:fs'",
	"import { it } from 'vitest'",
	`const target = process.env.${LISTING_MARKER_VARIABLE}`,
	"if (target) writeFileSync(target, 'collected\\n')",
	"it('stands for a listing', () => {})",
	'',
].join('\n')
