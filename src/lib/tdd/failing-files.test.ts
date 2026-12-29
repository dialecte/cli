import { realpathSync } from 'node:fs'

import {
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { computeStateTree } from '../gate-records/state-hash.ts'
import { namesOwnFilesOnly } from './failing-files.ts'

import { describe, expect, it } from 'vitest'

/** Files the end's tree holds; `ADDED` are written after it, and `CHANGED` differ from it. */
const HELD = {
	'package.json': '{ "name": "demo", "type": "module" }\n',
	'tsconfig.build.json': '{}\n',
	'src/pick.ts': 'export const pick = 1\n',
	'src/pick.test.ts': 'export const first = 1\n',
	'src/kept.test.ts': 'export const kept = 1\n',
	'src/test/kit.ts': 'export const kit = 1\n',
}
const CHANGED = {
	'tsconfig.build.json': '{ "extends": "./tsconfig.json" }\n',
	'src/pick.ts': 'export const pick = 2\n',
	'src/pick.test.ts': 'export const first = 2\n',
	'src/test/kit.ts': 'export const kit = 2\n',
}
const ADDED = {
	'src/add.test.ts': 'export const added = 1\n',
	'src/extra.ts': 'export const extra = 1\n',
}

/** Output of tsc. */
const TSC_TEST =
	"src/add.test.ts(2,16): error TS2322: Type 'number' is not assignable to type 'string'."
const TSC_PRODUCTION =
	"src/pick.ts(2,14): error TS2322: Type 'string' is not assignable to type 'number'."
const NPM_ECHO = ['', '> check', '> tsc -p tsconfig.build.json', ''].join('\n')
/** Output of oxlint: its one-line form, and its framed form. */
const OXLINT_LINE =
	"src/add.test.ts:1:7: warning eslint(no-unused-vars): Variable 'spare' is declared but never used. Unused variables should start with a '_'. help: Consider removing this declaration."
const OXLINT_FRAMED = [
	'',
	"  ! eslint(no-unused-vars): Variable 'spare' is declared but never used. Unused variables should start with a '_'.",
	'   ,-[src/add.test.ts:1:7]',
	' 1 | const spare = 2',
	'   :       ^^|^^',
	"   :         `-- 'spare' is declared here",
	' 2 | export const   label: string = 3',
	'   `----',
	'  help: Consider removing this declaration.',
	'',
	'Found 1 warning and 0 errors.',
	'Finished in 5ms on 1 file with 95 rules using 12 threads.',
].join('\n')
/** Output of oxfmt. */
const OXFMT = [
	'Checking formatting...',
	'',
	'src/add.test.ts (0ms)',
	'',
	'Format issues found in above 1 files. Run without `--check` to fix.',
	'Finished in 9ms on 2 files using 12 threads.',
].join('\n')
/** Output of the rules. */
const RULES_TEST_ERROR =
	'src/pick.test.ts:2:4  error  plan-tag  title `step 2 adds` carries a plan tag: say what the case checks'
const RULES_PRODUCTION_WARNING =
	'src/pick.ts:2:17  warning  positional-parameters  `pick` takes positional parameters: take one params object (a leading query or tx may stay)'
const RULES_PRODUCTION_ERROR =
	'src/pick.ts:1:14  error  class  class `Box` is no public facade nor store: a class passes when a package entry exports it (`exports` in package.json, re-exports followed), it `implements` an interface, or it is an Error subclass holding only fields and a constructor; else write functions over explicit state, or keep it with `dialecte-allow class: <why>`'
const RULES_SUMMARY = 'rules: 5 file(s), 1 error(s), 1 warning(s)'

/** A repository whose end tree holds `HELD`, then changed and added to. */
function changedRepository(): { root: string; endTree: string } {
	const root = temporaryFolder('dialecte-failing-files-')
	initializeRepository({ root, files: HELD })
	const endTree = computeStateTree(root)
	writeFiles({ root, files: { ...CHANGED, ...ADDED } })
	return { root, endTree }
}

/** One failed step's last lines; `{root}` stands for the package root's real path, as a tool prints it. */
const CASES = [
	{ title: 'tsc on a test file added since', tail: TSC_TEST, own: true },
	{ title: 'tsc on a production file the end held', tail: TSC_PRODUCTION, own: false },
	{
		title: 'tsc on a test file and on that production file',
		tail: `${TSC_TEST}\n${TSC_PRODUCTION}`,
		own: false,
	},
	{ title: 'an absolute path', tail: `{root}/${OXLINT_LINE}`, own: true },
	{ title: 'oxlint’s one-line form', tail: OXLINT_LINE, own: true },
	{ title: 'oxlint’s framed form', tail: OXLINT_FRAMED, own: true },
	{ title: 'oxfmt', tail: OXFMT, own: true },
	{
		title: 'an npm echo naming tsconfig.build.json above a test’s error',
		tail: `${NPM_ECHO}\n${TSC_TEST}`,
		own: true,
	},
	{
		title: 'a production file added since',
		tail: TSC_TEST.replace('src/add.test.ts', 'src/extra.ts'),
		own: true,
	},
	{
		title: 'a test file changed since',
		tail: TSC_TEST.replace('src/add.test.ts', 'src/pick.test.ts'),
		own: true,
	},
	{
		title: 'a test file left as the end held it',
		tail: TSC_TEST.replace('src/add.test.ts', 'src/kept.test.ts'),
		own: false,
	},
	{
		title: 'a rules error in a test beside a warning in production',
		tail: `${RULES_TEST_ERROR}\n${RULES_PRODUCTION_WARNING}\n${RULES_SUMMARY}`,
		rules: true,
		own: true,
	},
	{
		title: 'a rules error in production beside one in a test',
		tail: `${RULES_TEST_ERROR}\n${RULES_PRODUCTION_ERROR}\n${RULES_SUMMARY}`,
		rules: true,
		own: false,
	},
	{
		title: 'rules warnings alone',
		tail: `${RULES_PRODUCTION_WARNING}\n${RULES_SUMMARY}`,
		rules: true,
		own: false,
	},
	{ title: 'no file named', tail: NPM_ECHO, own: false },
	{
		title: 'a path the worktree does not hold',
		tail: TSC_TEST.replace('src/add.test.ts', 'src/gone.test.ts'),
		own: false,
	},
	{
		title: 'a line opening with a word too long for a file name',
		tail: `${'a'.repeat(300)} failed`,
		own: false,
	},
	{
		title: 'a helper under a declared production folder, changed since',
		tail: TSC_TEST.replace('src/add.test.ts', 'src/test/kit.ts'),
		productionFolders: ['src/test'],
		own: false,
	},
]

/** `run()`'s answer, its failure an assertion's. */
async function asserted<Answer>(run: () => Answer): Promise<Answer | undefined> {
	let answer: Answer | undefined

	await expect(
		Promise.resolve().then(() => {
			answer = run()
		}),
	).resolves.toBeUndefined()

	return answer
}

describe('namesOwnFilesOnly', () => {
	it.each(CASES)(
		'$title → own files alone: $own',
		async ({ tail, rules = false, productionFolders = [], own }) => {
			const { root, endTree } = changedRepository()

			const result = await asserted(() =>
				namesOwnFilesOnly({
					root,
					endTree,
					tail: tail.replace('{root}', realpathSync(root)),
					rules,
					declaration: { productionFolders, generatedDocs: [] },
				}),
			)

			expect(result).toBe(own)
		},
	)

	it('the end recorded no tree → not own files alone', async () => {
		const { root } = changedRepository()

		const result = await asserted(() =>
			namesOwnFilesOnly({
				root,
				endTree: undefined,
				tail: TSC_TEST,
				rules: false,
				declaration: { productionFolders: [], generatedDocs: [] },
			}),
		)

		expect(result).toBe(false)
	})
})
