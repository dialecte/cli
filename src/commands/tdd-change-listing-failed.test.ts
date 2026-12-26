/**
 * A run that cannot list the change while a `moved` entry names a case still fails closed (no accept travels), and now
 * says why on its output, once, instead of leaving the reason to a later refusal.
 */
import { rmSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { CASES_NOT_LISTED_FAILURE } from '../lib/tdd/case-listing.constants.ts'
import { CHANGE_LISTING_FAILED_NOTE } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

const NOW = new Date('2026-12-25T12:00:00.000Z')
const BROKEN_FILE = 'src/broken.test.ts'
const BROKEN_TEST = ["throw new Error('cannot collect')", ''].join('\n')
const GOOD_TEST = [
	"import { expect, it } from 'vitest'",
	"it('one plus one → two', () => { expect(1 + 1).toBe(3) })",
	'',
].join('\n')
const MOVE = {
	from: 'src/old.test.ts::one plus one → two',
	to: 'src/good.test.ts::one plus one → two',
	reason: 'a split',
}

/** A package whose base holds the moved case's file, now gone; a test file fails to collect; a lot file moves the case. */
function packageWithUnlistableChange(): string {
	const root = createVitestPackage({ files: { 'src/old.test.ts': GOOD_TEST } })
	rmSync(join(root, 'src/old.test.ts'))
	writeFiles({
		root,
		files: {
			[BROKEN_FILE]: BROKEN_TEST,
			'src/good.test.ts': GOOD_TEST,
			'.dialecte/lot.json': JSON.stringify({ moved: [MOVE] }),
		},
	})
	return root
}

describe('the change cannot be listed', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it.each(['red', 'green'])(
		'tdd %s with a case-form moved entry → one note names the listing failure',
		async (subcommand) => {
			const root = packageWithUnlistableChange()

			const run = await runTdd({ cwd: root, argv: [subcommand], now: () => NOW })

			expect(run.output.split('\n').filter((line) => line.startsWith('moved entries: '))).toEqual([
				CHANGE_LISTING_FAILED_NOTE.replace('{reason}', () =>
					CASES_NOT_LISTED_FAILURE.replace('{count}', '1').replace('{files}', BROKEN_FILE),
				),
			])
		},
	)
})
