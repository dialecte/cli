/** The packages, cases and texts of the lot whose printed routes are walked without editing production. */
import {
	ADD_ONE_PYTEST_TEXT,
	ADD_PYTEST_FILE,
	ADDER_FILE,
	ADDER_IMPLEMENTED_TEXT,
	ADDER_SUBTRACTING_TEXT,
	PACKAGE_TOML_TEXT,
} from './tdd-runners-python-workspace.constants.ts'

export const PACKAGE_A = 'packages/a'
export const PACKAGE_B = 'packages/b'
export const WALK_REASON = 'the code is right already'
export const WALK_PERSON = 'a-person'
/** The setup's runs, the person's signature after them, then the run that records it: a void cuts what came before. */
export const SETUP_RED_AT = new Date('2026-11-24T09:30:00.000Z')
export const SETUP_GREEN_AT = new Date('2026-11-24T09:35:00.000Z')
export const WALK_AT = new Date('2026-11-24T10:00:00.000Z')
export const WALK_RED_AT = new Date('2026-11-24T10:05:00.000Z')

const VITEST_PACKAGE = `${JSON.stringify({
	name: 'demo',
	type: 'module',
	devDependencies: { vitest: '^4.1.8' },
})}\n`
const VITEST_ADD =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const VITEST_SUBTRACTING =
	'export function add(left: number, right: number): number {\n\treturn left - right\n}\n'
function vitestTestFrom(from: string): string {
	return [
		`import { add } from '${from}'`,
		"import { expect, it } from 'vitest'",
		"it('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
		'',
	].join('\n')
}

/** One runner's package: its manifests, code, test file and the one case's label. */
export const WALK_RUNNERS = {
	vitest: {
		manifests: { 'package.json': VITEST_PACKAGE },
		elsewhereManifests: { 'package.json': VITEST_PACKAGE },
		ignore: 'node_modules\n',
		code: 'src/add.ts',
		right: VITEST_ADD,
		wrong: VITEST_SUBTRACTING,
		test: 'src/add.test.ts',
		testText: vitestTestFrom('./add.ts'),
		elsewhereText: vitestTestFrom('../../a/src/add.ts'),
		noted: `// note\n${vitestTestFrom('./add.ts')}`,
		label: 'src/add.test.ts::one plus two → three',
	},
	pytest: {
		manifests: { 'package.json': '{ "name": "demo" }\n', 'pyproject.toml': PACKAGE_TOML_TEXT },
		elsewhereManifests: {
			'package.json': '{ "name": "demo" }\n',
			'pyproject.toml': PACKAGE_TOML_TEXT.replace('["."]', '[".", "../a"]'),
		},
		ignore: 'node_modules\n__pycache__\n.pytest_cache\n',
		code: ADDER_FILE,
		right: ADDER_IMPLEMENTED_TEXT,
		wrong: ADDER_SUBTRACTING_TEXT,
		test: ADD_PYTEST_FILE,
		testText: ADD_ONE_PYTEST_TEXT,
		elsewhereText: ADD_ONE_PYTEST_TEXT,
		noted: `# note\n${ADD_ONE_PYTEST_TEXT}`,
		label: `${ADD_PYTEST_FILE}::test_one`,
	},
}

/** The lot of the no-green clause: `add` red while `extra.ts` is there, then `extra.ts` deleted. */
export const NO_GREEN_ADD_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
export const NO_GREEN_SUB_STUB =
	"export function sub(left: number, right: number): number {\n\tthrow new Error('not implemented: sub')\n}\n"
export const NO_GREEN_EXTRA = 'export const extra = 1\n'
export const NO_GREEN_ADD_TEST = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'',
].join('\n')
export const NO_GREEN_SUB_TEST = [
	"import { sub } from './sub.ts'",
	"import { expect, it } from 'vitest'",
	"it('two minus one → one', () => { expect(sub(2, 1)).toBe(1) })",
	'',
].join('\n')
export const NO_GREEN_ADD_LABEL = 'src/add.test.ts::one plus two → three'
export const NO_GREEN_SUB_LABEL = 'src/sub.test.ts::two minus one → one'
