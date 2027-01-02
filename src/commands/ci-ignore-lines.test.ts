/** `dialecte ci sync | check` on the ignore lines of a package's `.gitignore`, and the help note on them. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { OWN_TEST_PATH } from '../../test/ci-package.constants.ts'
import { ciPackage } from '../../test/ci-package.ts'
import { CI_DEFINITION } from '../lib/command-map/definitions/ci.constants.ts'
import { runCi } from './ci.ts'

import { describe, expect, it } from 'vitest'

const OWN_LINE = `ci: own ${OWN_TEST_PATH}`
const OLD_IGNORE = '*.local\n'
const NEW_IGNORE =
	'*.local\n\n# Files of the dialecte cli, never committed (added by dialecte ci sync)\n/.dialecterc.local*\n'
const DIFF = [
	'--- .gitignore (repository)',
	'+++ .gitignore (template)',
	'@@ -1,1 +1,4 @@',
	' *.local',
	'+',
	'+# Files of the dialecte cli, never committed (added by dialecte ci sync)',
	'+/.dialecterc.local*',
]
const IGNORE_NOTE =
	"ignore lines - sync adds to .gitignore each line the cli needs that it lacks, under one comment (/.dialecterc.local*, a person's own settings); check reports a missing one; the rest of the file is never changed"

/** A package in step with the template but for its `.gitignore`, which holds `*.local` alone. */
function packageWithoutTheLine(): { root: string; ignored: () => string } {
	const root = ciPackage()
	runCi({ cwd: root, argv: ['sync'] })
	const file = join(root, '.gitignore')
	writeFileSync(file, OLD_IGNORE)
	return { root, ignored: () => readFileSync(file, 'utf8') }
}

describe('dialecte ci sync, the ignore lines', () => {
	it('a package without the line, then again → updated with its diff, then in step', () => {
		const { root, ignored } = packageWithoutTheLine()

		const first = runCi({ cwd: root, argv: ['sync'] })
		const second = runCi({ cwd: root, argv: ['sync'] })

		expect({ first, second, file: ignored() }).toEqual({
			first: {
				exitCode: 0,
				output: ['ci: updated .gitignore', ...DIFF, OWN_LINE].join('\n'),
			},
			second: { exitCode: 0, output: ['ci: in step with the template', OWN_LINE].join('\n') },
			file: NEW_IGNORE,
		})
	})

	it('--dry-run over a package without the line → the same lines, the file unchanged', () => {
		const { root, ignored } = packageWithoutTheLine()

		const result = runCi({ cwd: root, argv: ['sync', '--dry-run'] })

		expect({ result, file: ignored() }).toEqual({
			result: {
				exitCode: 0,
				output: [
					'ci: updated .gitignore',
					...DIFF,
					OWN_LINE,
					'ci: --dry-run, nothing written',
				].join('\n'),
			},
			file: OLD_IGNORE,
		})
	})
})

describe('dialecte ci check, the ignore lines', () => {
	it('a package without the line → exit 1 with the diff and the fix, nothing written', () => {
		const { root, ignored } = packageWithoutTheLine()

		const result = runCi({ cwd: root, argv: ['check'] })

		expect({ result, file: ignored() }).toEqual({
			result: {
				exitCode: 1,
				output: [
					'ci: .gitignore differs from the template',
					...DIFF,
					'ci: run dialecte ci sync',
					OWN_LINE,
				].join('\n'),
			},
			file: OLD_IGNORE,
		})
	})
})

describe('CI_DEFINITION, the ignore lines', () => {
	it('the notes of ci → hold the whole note on the ignore lines', () => {
		expect(CI_DEFINITION.entry.notes).toContain(IGNORE_NOTE)
	})
})
