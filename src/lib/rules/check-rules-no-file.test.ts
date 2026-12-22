/**
 * A rules check on a run that judges no file (its whole change committed) still masks a contributor's consumer
 * names, even when its package holds a bad `allowReferences` (read only where a file is judged): the run does not
 * throw.
 */
import { createQualityLot } from '../../../test/quality-workspace.ts'
import { git, isolateGitConfig, temporaryFolder } from '../../../test/scratch-repository.ts'
import { checkRules } from './check-rules.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllEnvs())

const PACKAGE_JSON = `${JSON.stringify({
	name: '@x/runtime',
	version: '1.0.0',
	exports: { '.': { types: './dist/index.d.ts', default: './dist/index.js' } },
	dialecte: { profile: 'contributor', allowReferences: ['clause citation'] },
})}\n`

const NAMED_FILE = 'src/core/size.ts'
const NAMED = [
	'export function Qzacme12(items: readonly string[]): number {',
	'\treturn items.length',
	'}',
	'',
].join('\n')
const NAMED_RESIGNED = [
	'export function Qzacme12(items: readonly string[], empty = false): number {',
	"\treturn empty ? items.length : items.filter((item) => item !== '').length",
	'}',
	'',
].join('\n')
const IMPORTER_FILE = 'src/use/total.ts'
const IMPORTER = [
	"import { Qzacme12 } from '../core/size.ts'",
	'',
	'export function total(items: readonly string[]): number {',
	'\treturn Qzacme12(items) + 1',
	'}',
	'',
].join('\n')

describe('checkRules on a run with no file', () => {
	it('a bad allowReferences and a committed change naming a consumer name → no throw, the name masked in every finding', () => {
		isolateGitConfig()
		const lot = createQualityLot({
			base: { [NAMED_FILE]: NAMED, [IMPORTER_FILE]: IMPORTER },
			commits: [{ [NAMED_FILE]: NAMED_RESIGNED }],
			packageJson: PACKAGE_JSON,
		})
		git({ root: lot.root, args: ['config', 'dialecte.consumerNames', 'Qzacme12'] })
		function run() {
			return checkRules({
				root: lot.root,
				givenFiles: [],
				environment: { XDG_CONFIG_HOME: temporaryFolder('dialecte-config-') },
				quality: { commit: lot.cut, source: 'lot' },
			})
		}

		const check = run()

		expect({
			files: check.files,
			messages: check.findings.map((finding) => finding.message),
			holdsName: JSON.stringify(check).toLowerCase().includes('qzacme12'),
		}).toEqual({
			files: [],
			messages: ['`(private)` (src/core) is used by src/use: signature, behaviour'],
			holdsName: false,
		})
	})
})
