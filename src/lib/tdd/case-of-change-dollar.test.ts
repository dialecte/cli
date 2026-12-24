/**
 * A `$field` table row of the base is a case of the base: the case's own title is the rendering of an
 * `.each` format (`'alpha' row`), every value of it a string the base already writes as a literal.
 */
import { isCaseOfBase } from './case-of-change.ts'

import { describe, expect, it } from 'vitest'

const TEST_FILE = 'src/land.test.ts'

/** A whole test file: the `prelude` (module-level consts), then one describe holding `body`. */
function landTest(params: { prelude?: string; body: string }): string {
	return [
		"import { describe, expect, it } from 'vitest'",
		params.prelude ?? '',
		"describe('land', () => {",
		params.body,
		'})',
		'',
	].join('\n')
}

/** A whole test file holding one `.each` call. */
function landEach(params: { rows: string; format: string; callback: string }): string {
	return landTest({ body: eachCall(params) })
}

/** One `.each` call (`head` is `it.each` unless the shape is another) over `rows`, titled `format`. */
function eachCall(params: {
	rows: string
	format: string
	callback: string
	head?: string
}): string {
	return `\t${params.head ?? 'it.each'}(${params.rows})('${params.format}', ${params.callback})`
}

const ROWS = "[{ label: 'alpha' }, { label: 'beta' }]"
const FORMAT = '$label row'

const PLAIN_CALLBACK = '({ label }) => { expect(label.length).toBeGreaterThan(0) }'

const ASYNC_CALLBACK =
	'async ({ label }) => { await Promise.resolve(); expect(label.length).toBeGreaterThan(0) }'

const HOISTED_CALLBACK =
	'({ label }) => { const length = label.length; expect(length).toBeGreaterThan(0) }'

type Row = { baseText: string; text: string; name: string }

const OF_THE_BASE: Record<string, Row> = {
	'the LG shape: an inline table swept with await and async → of the base': {
		baseText: landEach({ rows: ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
		text: landEach({ rows: ROWS, format: FORMAT, callback: ASYNC_CALLBACK }),
		name: "land > 'alpha' row",
	},
	'rows in a same-file const, the call edited → of the base': {
		baseText: landTest({
			prelude: `const ROWS = ${ROWS}`,
			body: eachCall({ rows: 'ROWS', format: FORMAT, callback: PLAIN_CALLBACK }),
		}),
		text: landTest({
			prelude: `const ROWS = ${ROWS}`,
			body: eachCall({ rows: 'ROWS', format: FORMAT, callback: ASYNC_CALLBACK }),
		}),
		name: "land > 'beta' row",
	},
	'a named const hoisted in the callback → of the base': {
		baseText: landEach({ rows: ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
		text: landEach({ rows: ROWS, format: FORMAT, callback: HOISTED_CALLBACK }),
		name: "land > 'alpha' row",
	},
	'a row added as { label: BRANCH } with const BRANCH = main at the base → of the base (named parity limit)':
		{
			baseText: landTest({
				prelude: "const BRANCH = 'main'",
				body: eachCall({ rows: ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
			}),
			text: landTest({
				prelude: "const BRANCH = 'main'",
				body: eachCall({
					rows: "[{ label: 'alpha' }, { label: 'beta' }, { label: BRANCH }]",
					format: FORMAT,
					callback: PLAIN_CALLBACK,
				}),
			}),
			name: "land > 'main' row",
		},
	'an inner table of a describe.each whose row is added, the inner call edited → of the base': {
		baseText: [
			"import { describe, expect, it } from 'vitest'",
			"describe.each([{ group: 'north' }])('$group group', () => {",
			eachCall({ rows: ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
			'})',
			'',
		].join('\n'),
		text: [
			"import { describe, expect, it } from 'vitest'",
			"describe.each([{ group: 'north' }, { group: 'south' }])('$group group', () => {",
			eachCall({ rows: ROWS, format: FORMAT, callback: ASYNC_CALLBACK }),
			'})',
			'',
		].join('\n'),
		name: "'south' group > 'alpha' row",
	},
	'a label holding a double quote, rendered plainly → of the base': {
		baseText: landEach({
			rows: '[{ label: \'say "hi"\' }]',
			format: FORMAT,
			callback: PLAIN_CALLBACK,
		}),
		text: landEach({ rows: '[{ label: \'say "hi"\' }]', format: FORMAT, callback: ASYNC_CALLBACK }),
		name: `land > 'say "hi"' row`,
	},
	'a label with unicode written raw → of the base': {
		baseText: landEach({
			rows: "[{ label: 'é ü 日本 →' }]",
			format: FORMAT,
			callback: PLAIN_CALLBACK,
		}),
		text: landEach({ rows: "[{ label: 'é ü 日本 →' }]", format: FORMAT, callback: ASYNC_CALLBACK }),
		name: "land > 'é ü 日本 →' row",
	},
	'a nested $a.b path with string leaves → of the base': {
		baseText: landTest({
			body: eachCall({
				rows: "[{ a: { b: 'alpha' } }]",
				format: '$a.b row',
				callback: '({ a }) => { expect(a.b.length).toBeGreaterThan(0) }',
			}),
		}),
		text: landTest({
			body: eachCall({
				rows: "[{ a: { b: 'alpha' } }]",
				format: '$a.b row',
				callback:
					'async ({ a }) => { await Promise.resolve(); expect(a.b.length).toBeGreaterThan(0) }',
			}),
		}),
		name: "land > 'alpha' row",
	},
	'a two-token format → of the base': {
		baseText: landTest({
			body: eachCall({
				rows: "[{ a: 'alpha', b: 'beta' }]",
				format: '$a and $b',
				callback: '({ a, b }) => { expect(a + b).toBe("alphabeta") }',
			}),
		}),
		text: landTest({
			body: eachCall({
				rows: "[{ a: 'alpha', b: 'beta' }]",
				format: '$a and $b',
				callback:
					'async ({ a, b }) => { await Promise.resolve(); expect(a + b).toBe("alphabeta") }',
			}),
		}),
		name: "land > 'alpha' and 'beta'",
	},
	'two plain .each calls of one format already at the base, one edited → every row of the base': {
		baseText: landTest({
			body: [
				eachCall({ rows: "[{ label: 'alpha' }]", format: FORMAT, callback: PLAIN_CALLBACK }),
				eachCall({ rows: "[{ label: 'beta' }]", format: FORMAT, callback: PLAIN_CALLBACK }),
			].join('\n'),
		}),
		text: landTest({
			body: [
				eachCall({ rows: "[{ label: 'alpha' }]", format: FORMAT, callback: ASYNC_CALLBACK }),
				eachCall({ rows: "[{ label: 'beta' }]", format: FORMAT, callback: PLAIN_CALLBACK }),
			].join('\n'),
		}),
		name: "land > 'beta' row",
	},
	'one .each and one skipIf(…).each of one format and describe, both at the base → every row of the base':
		{
			baseText: landTest({
				body: [
					eachCall({ rows: "[{ label: 'alpha' }]", format: FORMAT, callback: PLAIN_CALLBACK }),
					eachCall({
						head: 'it.skipIf(false).each',
						rows: "[{ label: 'beta' }]",
						format: FORMAT,
						callback: PLAIN_CALLBACK,
					}),
				].join('\n'),
			}),
			text: landTest({
				body: [
					eachCall({ rows: "[{ label: 'alpha' }]", format: FORMAT, callback: ASYNC_CALLBACK }),
					eachCall({
						head: 'it.skipIf(false).each',
						rows: "[{ label: 'beta' }]",
						format: FORMAT,
						callback: ASYNC_CALLBACK,
					}),
				].join('\n'),
			}),
			name: "land > 'beta' row",
		},
}

describe('isCaseOfBase: a $-titled table row', () => {
	it.each(Object.entries(OF_THE_BASE))('%s', (_description, row) => {
		expect(
			isCaseOfBase({
				file: { file: TEST_FILE, text: row.text, baseText: row.baseText },
				name: row.name,
			}),
		).toBe(true)
	})
})

/** A describe titled `title` holding `body`, to sit side by side with others in one file. */
function describeBlock(params: { title: string; body: string }): string {
	return [`describe('${params.title}', () => {`, params.body, '})'].join('\n')
}

/** A whole test file holding `blocks` (describes) at its top level. */
function moduleOf(blocks: string[]): string {
	return ["import { describe, expect, it } from 'vitest'", ...blocks, ''].join('\n')
}

function landName(title: string): string {
	return `land > ${title}`
}

type NegativeRow = { baseText: string; text: string; proven: string; unproven: string }

/** A table of `alpha` and one odd label, swept: `alpha` is proven, the odd label is not. */
function oddLabelRow(params: { odd: string; unproven: string }): NegativeRow {
	const rows = `[{ label: 'alpha' }, { label: ${params.odd} }]`
	return {
		baseText: landTest({ body: eachCall({ rows, format: FORMAT, callback: PLAIN_CALLBACK }) }),
		text: landTest({ body: eachCall({ rows, format: FORMAT, callback: ASYNC_CALLBACK }) }),
		proven: landName("'alpha' row"),
		unproven: landName(params.unproven),
	}
}

const ALPHA_ROWS = "[{ label: 'alpha' }]"

const NOT_OF_THE_BASE: Record<string, NegativeRow> = {
	'a row added with a new label → the new row is not of the base, the base rows are': {
		baseText: landEach({ rows: ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
		text: landEach({
			rows: "[{ label: 'alpha' }, { label: 'beta' }, { label: 'gamma' }]",
			format: FORMAT,
			callback: ASYNC_CALLBACK,
		}),
		proven: landName("'alpha' row"),
		unproven: landName("'gamma' row"),
	},
	'a row added reusing a label of the base → every row of that label is not of the base, the other label is':
		{
			baseText: landEach({ rows: ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
			text: landEach({
				rows: "[{ label: 'alpha' }, { label: 'beta' }, { label: 'alpha' }]",
				format: FORMAT,
				callback: ASYNC_CALLBACK,
			}),
			proven: landName("'beta' row"),
			unproven: landName("'alpha' row"),
		},
	'a number value (3 row) → not of the base': oddLabelRow({ odd: '3', unproven: '3 row' }),
	'an object value → not of the base': oddLabelRow({
		odd: '{ id: 1 }',
		unproven: '{ id: 1 } row',
	}),
	"a label holding a single quote (rendered it\\'s) → not of the base": oddLabelRow({
		odd: `"it's"`,
		unproven: "'it\\'s' row",
	}),
	'a label holding a backslash → not of the base': oddLabelRow({
		odd: "'back\\\\slash'",
		unproven: "'back\\slash' row",
	}),
	'a label holding a control character (a newline escape) → not of the base': oddLabelRow({
		odd: "'line\\nbreak'",
		unproven: "'line\\nbreak' row",
	}),
	'a label written as a \\u escape (the source never writes the rendered text) → not of the base':
		oddLabelRow({ odd: "'\\u00e9scaped'", unproven: "'éscaped' row" }),
	'an empty-string label → not of the base': oddLabelRow({ odd: "''", unproven: "'' row" }),
	'a mixed %s and $ format → not of the base, a $ call beside it is': {
		baseText: landTest({
			body: [
				eachCall({ rows: ALPHA_ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
				eachCall({
					rows: "[{ label: 'beta' }]",
					format: '$label and %s',
					callback: PLAIN_CALLBACK,
				}),
			].join('\n'),
		}),
		text: landTest({
			body: [
				eachCall({ rows: ALPHA_ROWS, format: FORMAT, callback: ASYNC_CALLBACK }),
				eachCall({
					rows: "[{ label: 'beta' }]",
					format: '$label and %s',
					callback: ASYNC_CALLBACK,
				}),
			].join('\n'),
		}),
		proven: landName("'alpha' row"),
		unproven: landName("'beta' and { label: 'beta' }"),
	},
	'a second call of the same format and describe added → its format is not proof, another format is':
		{
			baseText: landTest({
				prelude: `const ROWS = ${ALPHA_ROWS}`,
				body: [
					eachCall({ rows: 'ROWS', format: FORMAT, callback: PLAIN_CALLBACK }),
					eachCall({
						rows: "[{ label: 'beta' }]",
						format: '$label kept',
						callback: PLAIN_CALLBACK,
					}),
				].join('\n'),
			}),
			text: landTest({
				prelude: `const ROWS = ${ALPHA_ROWS}`,
				body: [
					eachCall({ rows: 'ROWS', format: FORMAT, callback: PLAIN_CALLBACK }),
					eachCall({
						rows: "[{ label: 'beta' }]",
						format: '$label kept',
						callback: PLAIN_CALLBACK,
					}),
					eachCall({ rows: 'ROWS', format: FORMAT, callback: ASYNC_CALLBACK }),
				].join('\n'),
			}),
			proven: landName("'beta' kept"),
			unproven: landName("'alpha' row"),
		},
	'a format the base lacks → not of the base, a call of the base is': {
		baseText: landTest({
			body: [
				eachCall({ rows: ALPHA_ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
				eachCall({ rows: "[{ label: 'beta' }]", format: '$label kept', callback: PLAIN_CALLBACK }),
			].join('\n'),
		}),
		text: landTest({
			body: [
				eachCall({ rows: ALPHA_ROWS, format: '$label done', callback: ASYNC_CALLBACK }),
				eachCall({ rows: "[{ label: 'beta' }]", format: '$label kept', callback: ASYNC_CALLBACK }),
			].join('\n'),
		}),
		proven: landName("'beta' kept"),
		unproven: landName("'alpha' done"),
	},
	'the formats swapped between two describes → the describe path isolates: only the untouched describe is of the base':
		{
			baseText: moduleOf([
				describeBlock({
					title: 'north',
					body: eachCall({ rows: ALPHA_ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
				}),
				describeBlock({
					title: 'south',
					body: eachCall({ rows: ALPHA_ROWS, format: '$label kept', callback: PLAIN_CALLBACK }),
				}),
				describeBlock({
					title: 'east',
					body: eachCall({ rows: ALPHA_ROWS, format: FORMAT, callback: PLAIN_CALLBACK }),
				}),
			]),
			text: moduleOf([
				describeBlock({
					title: 'north',
					body: eachCall({ rows: ALPHA_ROWS, format: '$label kept', callback: ASYNC_CALLBACK }),
				}),
				describeBlock({
					title: 'south',
					body: eachCall({ rows: ALPHA_ROWS, format: FORMAT, callback: ASYNC_CALLBACK }),
				}),
				describeBlock({
					title: 'east',
					body: eachCall({ rows: ALPHA_ROWS, format: FORMAT, callback: ASYNC_CALLBACK }),
				}),
			]),
			proven: "east > 'alpha' row",
			unproven: "south > 'alpha' row",
		},
}

describe('isCaseOfBase: a $-titled row the rule cannot prove', () => {
	it.each(Object.entries(NOT_OF_THE_BASE))('%s', (_description, row) => {
		const file = { file: TEST_FILE, text: row.text, baseText: row.baseText }

		expect([row.proven, row.unproven].map((name) => isCaseOfBase({ file, name }))).toEqual([
			true,
			false,
		])
	})
})
