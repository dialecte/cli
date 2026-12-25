/** The declaration and the removals the key-order rows of `lot <list> --remove` use. */

/** A declaration whose lists sit before another key, so a list moved to the end shows in the text. */
export const KEY_ORDER_DECLARATION = {
	accept: [
		{ case: 'src/a.test.ts::a > one', reason: 'a reason' },
		{ case: 'src/b.test.ts::b > two', reason: 'another reason' },
	],
	gone: [
		{ file: 'src/a.test.ts', reason: 'a reason' },
		{ file: 'src/b.test.ts', reason: 'another reason' },
	],
	tdd: 'exempt: a rename',
}

/** Each removal that leaves its list non-empty, and the declaration written after it: same keys, same order. */
export const KEY_ORDER_REMOVALS = [
	{
		verb: 'accept',
		entry: 'src/a.test.ts::a > one',
		written: {
			accept: [{ case: 'src/b.test.ts::b > two', reason: 'another reason' }],
			gone: KEY_ORDER_DECLARATION.gone,
			tdd: KEY_ORDER_DECLARATION.tdd,
		},
	},
	{
		verb: 'gone',
		entry: 'src/b.test.ts',
		written: {
			accept: KEY_ORDER_DECLARATION.accept,
			gone: [{ file: 'src/a.test.ts', reason: 'a reason' }],
			tdd: KEY_ORDER_DECLARATION.tdd,
		},
	},
] as const
