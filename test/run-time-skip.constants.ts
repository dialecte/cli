/**
 * Whole test-file texts and tables for the run-time skip tests (`zero-case-verdict-run-skip.test.ts`,
 * `tdd-run-time-skip.test.ts`): each text is parsed or run as a whole document. `RUN_SKIP_EDITED_TEXT` is
 * `RUN_SKIP_TEXT` with one replace; the text of a condition form is built from its `ConditionForm`.
 */

/** The refusal of a file every case of which a run-time condition skipped, as the command and the verdict state it. */
export const EXPECTED_SKIPPED_AT_RUN_REASON =
	'every case was skipped at this run by a run-time condition, not by the source: make the cases run here (sync the data they read, set what their condition reads), then run it again; a skipped case proves nothing'

/** The environment variable the gated texts read: set, their cases run; unset, a run skips every one of them. */
export const RUN_SKIP_VARIABLE = 'RUN_SKIP_SYNCED'

/** The test file of the command scenarios, and the default config that runs it. */
export const RUN_SKIP_FILE = 'src/synced.test.ts'
export const RUN_SKIP_CONFIG = 'vitest.config.ts'
export const RUN_SKIP_CONFIG_TEXT = "export default { test: { include: ['src/**/*.test.ts'] } }\n"

/** The two case names of `RUN_SKIP_TEXT`, as a case line shows them. */
export const RUN_SKIP_CASE_NAMES = [
	'synced data > doubles one',
	'synced data > doubles two',
] as const

/** A suite skipped at run time (`describe.skipIf(!process.env.<NAME>)`) around two passing cases, and a typed helper. */
export const RUN_SKIP_TEXT = [
	"import { describe, expect, it } from 'vitest'",
	'',
	'function doubled(value: number): number {',
	'\treturn value * 2',
	'}',
	'',
	`describe.skipIf(!process.env.${RUN_SKIP_VARIABLE})('synced data', () => {`,
	"\tit('doubles one', () => {",
	'\t\texpect(doubled(1)).toBe(2)',
	'\t})',
	"\tit('doubles two', () => {",
	'\t\texpect(doubled(2)).toBe(4)',
	'\t})',
	'})',
	'',
].join('\n')

/** `RUN_SKIP_TEXT` with the helper's type changed only (outside every test call). */
export const RUN_SKIP_EDITED_TEXT = RUN_SKIP_TEXT.replace(
	'function doubled(value: number): number',
	'function doubled(value: Readonly<number>): number',
)

/** Two cases skipped by the source. */
export const AS_WRITTEN_TEXT = [
	"import { expect, it } from 'vitest'",
	'',
	"it.skip('skipped one', () => {",
	'\texpect(1).toBe(2)',
	'})',
	"it.skip('skipped two', () => {",
	'\texpect(1).toBe(2)',
	'})',
	'',
].join('\n')

/** One case skipped by the source, one by a run-time condition. */
export const MIXED_TEXT = [
	"import { expect, it } from 'vitest'",
	'',
	"it.skip('skipped one', () => {",
	'\texpect(1).toBe(2)',
	'})',
	`it.skipIf(process.env.${RUN_SKIP_VARIABLE})('skipped two', () => {`,
	'\texpect(1).toBe(1)',
	'})',
	'',
].join('\n')

/** One case whose options skip it. */
export const OPTIONS_SKIP_TEXT = [
	"import { expect, it } from 'vitest'",
	'',
	"it('a', { skip: true }, () => {",
	'\texpect(1).toBe(1)',
	'})',
	'',
].join('\n')

/** One case under `runIf(false)`. */
export const RUN_IF_FALSE_TEXT = [
	"import { expect, it } from 'vitest'",
	'',
	"it.runIf(false)('a', () => {",
	'\texpect(1).toBe(1)',
	'})',
	'',
].join('\n')

/** One case under `runIf(<variable>)`. */
export const RUN_IF_VARIABLE_TEXT = [
	"import { expect, it } from 'vitest'",
	'',
	`it.runIf(process.env.${RUN_SKIP_VARIABLE})('a', () => {`,
	'\texpect(1).toBe(1)',
	'})',
	'',
].join('\n')

/** A suite skipped by the source around a case gated on a variable. */
export const SKIP_AROUND_GATED_TEXT = [
	"import { describe, expect, it } from 'vitest'",
	'',
	"describe.skip('s', () => {",
	`\tit.skipIf(process.env.${RUN_SKIP_VARIABLE})('a', () => {`,
	'\t\texpect(1).toBe(1)',
	'\t})',
	'})',
	'',
].join('\n')

/** A case gated on a variable whose options skip it as well. */
export const GATED_WITH_OPTIONS_SKIP_TEXT = [
	"import { expect, it } from 'vitest'",
	'',
	`it.skipIf(process.env.${RUN_SKIP_VARIABLE})('a', { skip: true }, () => {`,
	'\texpect(1).toBe(1)',
	'})',
	'',
].join('\n')

/** A case gated on a variable whose options make it a todo as well. */
export const GATED_WITH_OPTIONS_TODO_TEXT = [
	"import { expect, it } from 'vitest'",
	'',
	`it.skipIf(process.env.${RUN_SKIP_VARIABLE})('a', { todo: true }, () => {`,
	'\texpect(1).toBe(1)',
	'})',
	'',
].join('\n')

/** A gated case in a suite whose options skip it: the source skips it. */
export const SUITE_OPTIONS_SKIP_TEXT = [
	"import { describe, expect, it } from 'vitest'",
	'',
	"describe('s', { skip: true }, () => {",
	`\tit.skipIf(process.env.${RUN_SKIP_VARIABLE})('a', () => {`,
	'\t\texpect(1).toBe(1)',
	'\t})',
	'})',
	'',
].join('\n')

/** A gated suite whose `beforeAll` throws: when its condition holds, vitest reports its case skipped all the same. */
export const HOOK_THROWS_TEXT = [
	"import { beforeAll, describe, expect, it } from 'vitest'",
	'',
	`describe.skipIf(!process.env.${RUN_SKIP_VARIABLE})('synced data', () => {`,
	'\tbeforeAll(() => {',
	"\t\tthrow new Error('no data')",
	'\t})',
	"\tit('a', () => {",
	'\t\texpect(1).toBe(1)',
	'\t})',
	'})',
	'',
].join('\n')

/**
 * One gated text whose cases vitest locates elsewhere than at a line's `it`: `at` is the part of the text every case
 * of the run is located at the start of (for a chain, the parenthesis before the title), `cases` how many it reports.
 */
export type LocatedForm = { form: string; text: string; at: string; cases: number }

/** A whole file of one gated `each` / `for` / two-gate chain call. */
function chainTextOf(call: string): string {
	return [
		"import { expect, it } from 'vitest'",
		'',
		`${call} => {`,
		'\texpect(1).toBe(1)',
		'})',
		'',
	].join('\n')
}

/** The gated forms at the places vitest reports their cases. */
export const LOCATED_FORMS: readonly LocatedForm[] = [
	{
		form: 'each after a gate',
		text: chainTextOf(`it.skipIf(!process.env.${RUN_SKIP_VARIABLE}).each([1, 2])('n %s', (n)`),
		at: "('n %s'",
		cases: 2,
	},
	{
		form: 'for after a gate',
		text: chainTextOf(`it.runIf(process.env.${RUN_SKIP_VARIABLE}).for([1, 2])('n %s', (n)`),
		at: "('n %s'",
		cases: 2,
	},
	{
		form: 'gate after a gate',
		text: chainTextOf(
			`it.skipIf(!process.env.${RUN_SKIP_VARIABLE}).runIf(process.env.${RUN_SKIP_VARIABLE})('a', ()`,
		),
		at: "('a'",
		cases: 1,
	},
	{
		form: 'suite each after a gate',
		text: [
			"import { describe, expect, it } from 'vitest'",
			'',
			`describe.skipIf(!process.env.${RUN_SKIP_VARIABLE}).each([1, 2])('s %s', () => {`,
			"\tit('a', () => {",
			'\t\texpect(1).toBe(1)',
			'\t})',
			'})',
			'',
		].join('\n'),
		at: "it('a'",
		cases: 2,
	},
]

/** A pytest file of two cases skipped by a true `skipif` mark. */
export const PYTEST_SKIPPED_TEXT = [
	'import pytest',
	'',
	'@pytest.mark.skipif(True, reason="never")',
	'def test_one():',
	'    assert 1 == 1',
	'',
	'@pytest.mark.skipif(True, reason="never")',
	'def test_two():',
	'    assert 2 == 2',
	'',
].join('\n')

/** The head of a condition text, and the suite call that opens its one suite unless a form names another. */
export const CONDITION_TEXT_HEAD = "import { describe, it } from 'vitest'\n\n"
export const CONDITION_DEFAULT_SUITE = "describe('s'"

/**
 * One form of a condition: `call` is the callee of its one case (`it.skipIf(isCI)`), `suite` the suite call around it
 * (the title argument open, closed by the text builder) when it is not the plain one.
 */
export type ConditionForm = {
	form: string
	call: string
	suite?: string
	/** The suite callback is `async` (a form with `await` in it parses only there). */
	async?: boolean
	/** The file name the text is read under, when its kind follows the name (JSX needs `.tsx`). */
	file?: string
}

/** The forms whose gate a run decides (the leaves, the nodes over a leaf, the path forms). */
export const RUN_TIME_FORMS: readonly ConditionForm[] = [
	{ form: 'identifier', call: 'it.skipIf(isCI)' },
	{ form: 'call', call: 'it.skipIf(isCI())' },
	{ form: 'tagged template', call: 'it.skipIf(tag`x`)' },
	{ form: 'member access', call: 'it.skipIf(process.env.X)' },
	{ form: 'import meta access', call: 'it.skipIf(import.meta.env.CI)' },
	{ form: 'element access', call: "it.skipIf(env['X'])" },
	{ form: 'optional access', call: 'it.skipIf(env?.X)' },
	{ form: 'await', call: 'it.skipIf(await f())', async: true },
	{ form: 'this', call: 'it.skipIf(this.ci)' },
	{ form: 'not over a leaf', call: 'it.skipIf(!x)' },
	{ form: 'double not over a leaf', call: 'it.skipIf(!!x)' },
	{ form: 'plus over a leaf', call: 'it.skipIf(+x)' },
	{ form: 'parentheses over a leaf', call: 'it.skipIf((x))' },
	{ form: 'as over a leaf', call: 'it.skipIf(x as boolean)' },
	{ form: 'satisfies over a leaf', call: 'it.skipIf(x satisfies boolean)' },
	{ form: 'non-null over a leaf', call: 'it.skipIf(x!)' },
	{ form: 'comparison over a leaf', call: 'it.skipIf(x === 1)' },
	{ form: 'and over a leaf', call: 'it.runIf(x && true)' },
	{ form: 'comparison with a leaf on the right', call: 'it.skipIf(1 === x)' },
	{ form: 'and with a leaf on the right', call: 'it.runIf(true && x)' },
	{ form: 'or over a leaf', call: 'it.skipIf(x || false)' },
	{ form: 'or with a leaf on the right', call: 'it.skipIf(false || x)' },
	{ form: 'nullish coalescing over a leaf', call: 'it.skipIf(x ?? false)' },
	{ form: 'nullish coalescing with a leaf on the right', call: 'it.skipIf(null ?? x)' },
	{ form: 'ternary over a leaf', call: 'it.skipIf(x ? 1 : 0)' },
	{ form: 'template over a leaf', call: 'it.skipIf(`${x}`)' },
	{ form: 'spread of a leaf', call: 'it.skipIf(...flags)' },
	{ form: 'minus over a leaf', call: 'it.skipIf(-x)' },
	{ form: 'tilde over a leaf', call: 'it.skipIf(~x)' },
	{ form: 'angle cast over a leaf', call: 'it.skipIf(<boolean>x)' },
	{ form: 'leaf in the ternary then branch', call: 'it.skipIf(true ? x : 0)' },
	{ form: 'leaf in the ternary else branch', call: 'it.skipIf(false ? 0 : x)' },
	{ form: 'this alone', call: 'it.skipIf(this)' },
	{ form: 'await of a literal', call: 'it.skipIf(await 1)', async: true },
	{ form: 'call of a function expression', call: 'it.skipIf((() => true)())' },
	{ form: 'tagged template with a member tag', call: 'it.skipIf(tags.x`x`)' },
	{ form: 'each after a gate', call: 'it.skipIf(x).each([1, 2])' },
	{ form: 'suite each around a gate', call: 'it.skipIf(x)', suite: "describe.each([1, 2])('s %s'" },
	{
		form: 'suite gate around a gate',
		call: 'it.runIf(process.env.X)',
		suite: "describe.skipIf(!synced())('s'",
	},
]

/** The forms whose gate the source decides, or that no list names: no evidence of a run-time skip. */
export const NO_EVIDENCE_FORMS: readonly ConditionForm[] = [
	{ form: 'true', call: 'it.skipIf(true)' },
	{ form: 'false', call: 'it.skipIf(false)' },
	{ form: 'one', call: 'it.skipIf(1)' },
	{ form: 'zero', call: 'it.skipIf(0)' },
	{ form: 'minus one', call: 'it.skipIf(-1)' },
	{ form: 'bigint', call: 'it.skipIf(1n)' },
	{ form: 'string', call: "it.skipIf('x')" },
	{ form: 'empty string', call: "it.skipIf('')" },
	{ form: 'plain template', call: 'it.skipIf(`x`)' },
	{ form: 'regex', call: 'it.skipIf(/x/)' },
	{ form: 'null', call: 'it.skipIf(null)' },
	{ form: 'undefined', call: 'it.skipIf(undefined)' },
	{ form: 'NaN', call: 'it.runIf(NaN)' },
	{ form: 'parentheses over a literal', call: 'it.skipIf((true))' },
	{ form: 'as over a literal', call: 'it.skipIf(true as boolean)' },
	{ form: 'satisfies over a literal', call: 'it.skipIf(true satisfies boolean)' },
	{ form: 'not over a literal', call: 'it.skipIf(!true)' },
	{ form: 'double not over a literal', call: 'it.skipIf(!!1)' },
	{ form: 'plus over a literal', call: 'it.skipIf(+1)' },
	{ form: 'comparison of literals', call: 'it.skipIf(1 === 1)' },
	{ form: 'and of literals', call: 'it.skipIf(true && false)' },
	{ form: 'ternary of literals', call: 'it.skipIf(true ? 1 : 0)' },
	{ form: 'template over a literal', call: 'it.skipIf(`${1}`)' },
	{ form: 'typeof', call: 'it.skipIf(typeof x)' },
	{ form: 'void', call: 'it.skipIf(void x)' },
	{ form: 'new', call: 'it.skipIf(new X())' },
	{ form: 'dynamic import', call: "it.skipIf(import('x'))" },
	{ form: 'arrow', call: 'it.skipIf(() => x)' },
	{ form: 'object', call: 'it.skipIf({})' },
	{ form: 'array', call: 'it.skipIf([])' },
	{ form: 'comma', call: 'it.skipIf((x, 1))' },
	{ form: 'Infinity', call: 'it.runIf(Infinity)' },
	{ form: 'assignment', call: 'it.skipIf(x = 1)' },
	{ form: 'logical assignment', call: 'it.skipIf(x ||= true)' },
	{ form: 'compound assignment', call: 'it.skipIf(x += 1)' },
	{ form: 'prefix increment', call: 'it.skipIf(++x)' },
	{ form: 'delete', call: 'it.skipIf(delete x.y)' },
	{ form: 'angle cast over a literal', call: 'it.skipIf(<boolean>true)' },
	{ form: 'concatenation of literals', call: "it.skipIf('a' + 'b')" },
	{ form: 'function expression', call: 'it.skipIf(function () {})' },
	{ form: 'class expression', call: 'it.skipIf(class {})' },
	// `yield` is no form here: it is reserved in a module, so a text holding it is malformed
	{ form: 'JSX', call: 'it.skipIf(<div />)', file: 'src/a.test.tsx' },
	{ form: 'no argument', call: 'it.skipIf()' },
	{ form: 'source gate beside a run-time gate', call: 'it.skipIf(CI).runIf(false)' },
	{ form: 'source gate of 1 beside a run-time gate', call: 'it.skipIf(process.env.X).runIf(1)' },
	{
		form: 'source gate around a run-time gate',
		call: 'it.runIf(process.env.X)',
		suite: "describe.skipIf(false)('s'",
	},
	{
		form: 'todo under a run-time suite gate',
		call: 'it.todo',
		suite: "describe.skipIf(process.env.X)('s'",
	},
]
