/** The stub shape judged syntactically: what passes as stubs and types, and what is real production. */
import { stubOnlyChange } from './stub-shape.ts'

import { describe, expect, it } from 'vitest'

type Row = { name: string; file?: string; before: string; after: string; stubOnly: boolean }

const REAL = 'export function real() {\n\treturn 1\n}\n'
const OTHER = 'export function other() {\n\treturn 2\n}\n'
const IMPORT_TYPE = "import type { X } from './x.ts'\n"
const THROW = "throw new Error('not implemented: s')"
const STUB = `export function s(): never {\n\t${THROW}\n}\n`
const CLASS = 'export class C {\n\trun() {\n\t\treturn 1\n\t}\n}\n'

const CALLS_FETCH = 'export function load() {\n\treturn fetch()\n}\n'
const CALLS_PARSE = "export function load() {\n\treturn JSON.parse('1')\n}\n"
const METHOD = `\tgo(): never {\n\t\t${THROW}\n\t}\n`
const BASE = 'export class Base {\n\trun() {\n\t\treturn 1\n\t}\n}\n'
const CHILD = `${BASE}\nexport class C extends Base {\n\tstop() {\n\t\treturn 2\n\t}\n}\n`

const GETTER = `\tget size(): number {\n\t\t${THROW}\n\t}\n`
const SETTER = `\tset size(value: number) {\n\t\t${THROW}\n\t}\n`
const FIELD = 'export class C {\n\tsize = 1\n}\n'
const SUB = 'export class C extends Base'
const GO = `\tgo(): never {\n\t\t${THROW}\n\t}\n`

/** The real base class, then a class holding `members` under the `head`. */
function onBase({ members, head = SUB }: { members: string; head?: string }): string {
	return `${BASE}\n${head} {\n${members}}\n`
}

/** An error class whose constructor passes `given` to its base. */
function errorClass(given: string): string {
	return `export class E extends Error {\n\tconstructor(a: string) {\n\t\tsuper(${given})\n\t}\n}\n`
}
const COMPUTED = '`file ${a.trim()} not found`'
const HEADER = '/** Module. */\n'

/** An exported function stub of that name. */
function namedStub(name: string): string {
	return `export function ${name}(): never {\n\tthrow new Error('not implemented: ${name}')\n}\n`
}

/** A new class holding one stub method, under the `head` written before its brace. */
function stubClass(head: string, member = 'go()'): string {
	return `${head} {\n\t${member}: never {\n\t\t${THROW}\n\t}\n}\n`
}

const rows: Row[] = [
	{
		name: 'S1 new file, two stubs and a type',
		before: '',
		after: `export type T = string\n\n${STUB}\nexport const t = (): never => {\n\t${THROW}\n}\n`,
		stubOnly: true,
	},
	{ name: 'S2 stub added to real code', before: REAL, after: `${REAL}\n${STUB}`, stubOnly: true },
	{
		name: 'S3 stub signature edited',
		before: STUB,
		after: STUB.replace('s()', 's(a: string)'),
		stubOnly: true,
	},
	{
		name: 'S4 import type and interface',
		before: REAL,
		after: `${IMPORT_TYPE}\n${REAL}\nexport interface Y {\n\tx: X\n}\n`,
		stubOnly: true,
	},
	{
		name: 'S5 default function stub',
		before: '',
		after: STUB.replace('export', 'export default'),
		stubOnly: true,
	},
	{
		name: 'S6 declare const',
		before: REAL,
		after: `${REAL}\ndeclare const VERSION: string\n`,
		stubOnly: true,
	},
	{
		name: 'S7 JavaScript stub',
		file: 'src/a.js',
		before: REAL,
		after: `${REAL}\nexport function s() {\n\t${THROW}\n}\n`,
		stubOnly: true,
	},
	{
		name: 'S8 async stub',
		before: REAL,
		after: `${REAL}\nexport async function s(): Promise<never> {\n\t${THROW}\n}\n`,
		stubOnly: true,
	},
	{
		name: 'S9 overloads and abstract member',
		before: `export abstract class A {\n\trun() {\n\t\treturn 1\n\t}\n}\n`,
		after: `export abstract class A {\n\trun() {\n\t\treturn 1\n\t}\n\n\tabstract stop(): void\n}\n\nexport function f(a: string): void\nexport function f(a: number): void\nexport function f(): never {\n\t${THROW}\n}\n`,
		stubOnly: true,
	},
	{
		name: 'S10 stub with no blank line',
		before: `${REAL}\n${OTHER}`,
		after: `${REAL}\n${STUB}${OTHER}`,
		stubOnly: true,
	},
	{
		name: 'S11 header kept, import type first',
		before: `// Header\n\n${REAL}`,
		after: `// Header\n\n${IMPORT_TYPE}\n${REAL}`,
		stubOnly: true,
	},
	{
		name: 'S12 constructor in a new class',
		before: '',
		after: `export class C {\n\tconstructor(a: string) {\n\t\t${THROW}\n\t}\n}\n`,
		stubOnly: true,
	},
	{
		name: 'S13 stub body made real',
		before: STUB,
		after: STUB.replace(THROW, 'return 1 as never'),
		stubOnly: false,
	},
	{ name: 'S14 real code edited', before: REAL, after: REAL.replace('1', '2'), stubOnly: false },
	{
		name: 'S14b import type under a JSDoc',
		before: `/** Header. */\n${REAL}`,
		after: `/** Header. */\n${IMPORT_TYPE}${REAL}`,
		stubOnly: false,
	},
	{
		name: 'S15 real code reformatted only',
		before: REAL,
		after: 'export function real() { return 1 }\n',
		stubOnly: false,
	},
	{
		name: 'S16 comment added in real code',
		before: REAL,
		after: REAL.replace('\treturn', '\t// one\n\treturn'),
		stubOnly: false,
	},
	{
		name: 'S17 new exported const value',
		before: REAL,
		after: `${REAL}\nexport const LIMIT = 3\n`,
		stubOnly: false,
	},
	{
		name: 'S18 an enum',
		before: REAL,
		after: `${REAL}\nexport enum E {\n\tA,\n}\n`,
		stubOnly: false,
	},
	{
		name: 'S19 field initialiser',
		before: '',
		after: 'export class C {\n\tx: number = 1\n}\n',
		stubOnly: false,
	},
	{
		name: 'S20 stub with two statements',
		before: REAL,
		after: `${REAL}\nexport function s() {\n\tconst a = 1\n\t${THROW}\n}\n`,
		stubOnly: false,
	},
	{
		name: 'S21 throw of another message',
		before: REAL,
		after: `${REAL}\n${STUB.replace('not implemented: s', 'missing')}`,
		stubOnly: false,
	},
	{
		name: 'S22 value import',
		before: REAL,
		after: `import { x } from './x.ts'\n\n${REAL}`,
		stubOnly: false,
	},
	{
		name: 'S22b import of an inline type',
		before: REAL,
		after: `import { type X } from './x.ts'\n\n${REAL}`,
		stubOnly: false,
	},
	{
		name: 'S22c barrel re-export of a stub',
		before: REAL,
		after: `export { s } from './s.ts'\n\n${REAL}`,
		stubOnly: false,
	},
	{ name: 'S23 deleted function', before: `${REAL}\n${OTHER}`, after: REAL, stubOnly: false },
	{ name: 'S24 broken file', before: REAL, after: `${REAL}\nexport function (\n`, stubOnly: false },
	{
		name: 'S25 a JSON file',
		file: 'src/a.json',
		before: '{}\n',
		after: '{ "a": 1 }\n',
		stubOnly: false,
	},
	{
		name: 'S26 object-literal method added',
		before: 'export const registry = {\n\ta: 1,\n}\n',
		after: `export const registry = {\n\ta: 1,\n\ts(): never {\n\t\t${THROW}\n\t}\n}\n`,
		stubOnly: false,
	},
	{
		name: 'S27 function nested in a real body',
		before: REAL,
		after: REAL.replace('\treturn', `\tfunction s(): never {\n\t\t${THROW}\n\t}\n\treturn`),
		stubOnly: false,
	},
	{
		name: 'S28 decorated class',
		before: REAL,
		after: `${REAL}\n${stubClass('@tag\nexport class D')}`,
		stubOnly: false,
	},
	{
		name: 'S28b class extending a call',
		before: REAL,
		after: `${REAL}\n${stubClass('export class D extends f()')}`,
		stubOnly: false,
	},
	{
		name: 'S28c computed member name',
		before: REAL,
		after: `${REAL}\n${stubClass('export class D', '[key]()')}`,
		stubOnly: false,
	},
	{
		name: 'S29 constructor added to real class',
		before: CLASS,
		after: CLASS.replace('\trun', `\tconstructor() {\n\t\t${THROW}\n\t}\n\n\trun`),
		stubOnly: false,
	},
	{
		name: 'S30 JS stub named like a function',
		file: 'src/a.js',
		before: REAL,
		after: `${REAL}\nexport function real() {\n\t${THROW}\n}\n`,
		stubOnly: false,
	},
	{
		name: 'S30b TS stub named like a function',
		before: REAL,
		after: `${REAL}\nexport function real(): never {\n\t${THROW}\n}\n`,
		stubOnly: false,
	},
	{
		name: 'S31 stub named like a called global',
		before: CALLS_FETCH,
		after: `${CALLS_FETCH}\n${namedStub('fetch')}`,
		stubOnly: false,
	},
	{
		name: 'S32 stub named like a property',
		before: CALLS_PARSE,
		after: `${CALLS_PARSE}\n${namedStub('parse')}`,
		stubOnly: true,
	},
	{
		name: 'S33 method stub in a real class',
		before: CLASS,
		after: CLASS.replace(/}\n$/, `\n${METHOD}}\n`),
		stubOnly: true,
	},
	{
		name: 'S34 method stub, class extends',
		before: CHILD,
		after: CHILD.replace(/}\n$/, `\n${METHOD}}\n`),
		stubOnly: false,
	},
	{
		name: 'S35 new stub class extends Base',
		before: BASE,
		after: `${BASE}\nexport class D extends Base {\n\tx: string\n\n\tconstructor() {\n\t\t${THROW}\n\t}\n}\n`,
		stubOnly: true,
	},
	{
		name: 'S36 template literal throw',
		before: REAL,
		after: `${REAL}\n${STUB.replace("'not implemented: s'", '`not implemented: s`')}`,
		stubOnly: true,
	},
	{
		name: 'S37 deleted file of stub and type',
		before: `export type T = string\n\n${STUB}`,
		after: '',
		stubOnly: true,
	},
	{
		name: 'S38 stub doubles a real method',
		before: CLASS,
		after: CLASS.replace('\n}\n', `\n\n\trun(): never {\n\t\t${THROW}\n\t}\n}\n`),
		stubOnly: false,
	},
	{
		name: 'S39 static stub, instance method',
		before: CLASS,
		after: CLASS.replace('\n}\n', `\n\n\tstatic run(): never {\n\t\t${THROW}\n\t}\n}\n`),
		stubOnly: true,
	},
	{
		name: 'S40 getter stub beside a real field',
		before: FIELD,
		after: FIELD.replace('\n}\n', `\n\n${GETTER}}\n`),
		stubOnly: false,
	},
	{
		name: 'S41 get and set stub pair',
		before: CLASS,
		after: CLASS.replace('\n}\n', `\n\n${GETTER}\n${SETTER}}\n`),
		stubOnly: true,
	},
	{
		name: 'S42 stub subclass method edited',
		before: onBase({ members: GO }),
		after: onBase({ members: GO.replace('go()', 'go(a: string)') }),
		stubOnly: true,
	},
	{
		name: 'S43 stub constructor edited',
		before: onBase({ members: `\tconstructor() {\n\t\t${THROW}\n\t}\n`, head: 'export class C' }),
		after: onBase({
			members: `\tconstructor(a: string) {\n\t\t${THROW}\n\t}\n`,
			head: 'export class C',
		}),
		stubOnly: true,
	},
	{
		name: 'S44 empty constructor, class gone',
		before: onBase({ members: `\tconstructor() {}\n\n${GO}` }),
		after: BASE,
		stubOnly: true,
	},
	{
		name: 'S45 super() constructor, class gone',
		before: onBase({ members: `\tconstructor() {\n\t\tsuper()\n\t}\n\n${GO}` }),
		after: BASE,
		stubOnly: true,
	},
	{
		name: 'S46 stub subclass deleted',
		before: onBase({ members: GO }),
		after: BASE,
		stubOnly: true,
	},
	{
		name: 'S47 real constructor, class gone',
		before: onBase({ members: `\tconstructor() {\n\t\tsuper()\n\t\tthis.run()\n\t}\n\n${GO}` }),
		after: BASE,
		stubOnly: false,
	},
	{
		name: 'S48 field with a value, class gone',
		before: onBase({ members: `\tsize = 1\n\n${GO}` }),
		after: BASE,
		stubOnly: false,
	},
	{
		name: 'S49 new class, empty constructor',
		before: BASE,
		after: onBase({ members: `\tconstructor() {}\n\n${GO}`, head: 'export class C' }),
		stubOnly: false,
	},
	{
		name: 'S50 computed super() added',
		before: 'export class E extends Error {}\n',
		after: errorClass(COMPUTED),
		stubOnly: false,
	},
	{
		name: 'S51 super() rewritten as computed',
		before: errorClass('a'),
		after: errorClass(COMPUTED),
		stubOnly: false,
	},
	{
		name: 'S52 super() kept, stub edited',
		before: onBase({ members: `\tconstructor(a: string) {\n\t\tsuper(a)\n\t}\n\n${GO}` }),
		after: onBase({
			members: `\tconstructor(a: string) {\n\t\tsuper(a)\n\t}\n\n${GO.replace('go()', 'go(a: string)')}`,
		}),
		stubOnly: true,
	},
	{
		name: 'S53 new file, header and blank line',
		before: '',
		after: `${HEADER}\n${STUB}`,
		stubOnly: true,
	},
	{
		name: 'S54 new file, trailing comment',
		before: '',
		after: `${STUB}// the end\n`,
		stubOnly: true,
	},
	{
		name: 'S55 deleted file with a header',
		before: `${HEADER}\n${STUB}`,
		after: '',
		stubOnly: true,
	},
	{
		name: 'S56 new file, header and real code',
		before: '',
		after: `${HEADER}\n${REAL}`,
		stubOnly: false,
	},
]

describe('stubOnlyChange', () => {
	it.each(rows)('$name', (row) => {
		const change = { file: row.file ?? 'src/a.ts', before: row.before, after: row.after }

		expect(stubOnlyChange(change)).toBe(row.stubOnly)
	})
})
