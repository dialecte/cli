/**
 * The form of a person line (`lineFormOf`): `cd <absolute path> && <this cli> ...` and nothing else gives its folder
 * and the words after the cli's own, quotes taken off; every other text gives the one reason it is refused with.
 */
import { chmodSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { temporaryFolder } from '../../test/scratch-repository.ts'
import { realPathOf } from '../lib/file-system.ts'
import { DISPLAY_ESCAPED_RANGES } from '../lib/print/print.constants.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { lineFormOf } from './orchestrate-line-form.ts'

import { describe, expect, it } from 'vitest'

const NO_CD = 'the line does not start with cd <absolute path> &&'
const HIDDEN =
	'a character that does not show, or a space that is not a plain one: a line break, a tab, a control or an invisible character'
const EXPANDED =
	'the shell would change the line before it runs it ($, a backtick or !): write the value itself, or put the word in single quotes'
const MANY_COMMANDS = 'more than one command'
const NOTE = 'a note in the command'
const NOT_PLAIN =
	'the line is not plain: one space between words, and quotes around a word that holds anything but letters, digits and . _ / @ % + = : , -'
const DOT_FOLDER = 'the folder after cd holds a . or .. part: write its path in full'
const NOT_THIS_CLI =
	"the command is not this cli: after && comes dialecte, npx --no-install dialecte in a folder that installs @dialecte/cli, or node with this cli's own file"

const APPROVE = 'lot approve lot-a --by person-a'
const APPROVE_WORDS = ['lot', 'approve', 'lot-a', '--by', 'person-a']

/** The folders a case's line names, all in one new temporary folder. */
type World = {
	/** An existing folder. */
	folder: string
	/** The judging cli's package folder: `dist/cli.js` (its bin) and `src/cli.ts`. */
	cli: string
	/** A folder beside `cli`, holding another `cli.js` and `other.js`. */
	other: string
	/** A package that installs `@dialecte/cli`. */
	installs: string
	root: string
}

type Refused = { line: (world: World) => string; reason: string | ((world: World) => string) }

type Taken = {
	line: (world: World) => string
	folder: (world: World) => string
	words: string[]
}

function writeAt(params: { root: string; path: string; text?: string }): string {
	const file = join(params.root, params.path)
	mkdirSync(join(file, '..'), { recursive: true })
	writeFileSync(file, params.text ?? '')
	return file
}

/** A package folder of the cli at `folder`: its package.json, its bin and its source entry. */
function writeCliPackage(folder: string): void {
	writeAt({
		root: folder,
		path: 'package.json',
		text: JSON.stringify({ name: '@dialecte/cli', bin: { dialecte: 'dist/cli.js' } }),
	})
	writeAt({ root: folder, path: 'dist/cli.js' })
	chmodSync(join(folder, 'dist/cli.js'), 0o755)
	writeAt({ root: folder, path: 'src/cli.ts' })
}

/** A package at `folder` whose `node_modules/.bin/dialecte` links to its installed `@dialecte/cli`. */
function writeInstallingPackage(folder: string): void {
	writeAt({ root: folder, path: 'package.json', text: JSON.stringify({ name: 'pkg-a' }) })
	writeCliPackage(join(folder, 'node_modules/@dialecte/cli'))
	mkdirSync(join(folder, 'node_modules/.bin'), { recursive: true })
	symlinkSync('../@dialecte/cli/dist/cli.js', join(folder, 'node_modules/.bin/dialecte'))
}

function worldOf(): World {
	const root = realPathOf(temporaryFolder('dialecte-line-form-'))
	const world = {
		root,
		folder: join(root, 'repo'),
		cli: join(root, 'cli'),
		other: join(root, 'other'),
		installs: join(root, 'installs'),
	}
	mkdirSync(world.folder)
	writeCliPackage(world.cli)
	writeAt({ root: world.other, path: 'cli.js' })
	writeAt({ root: world.folder, path: 'other.js' })
	writeInstallingPackage(world.installs)
	return world
}

/** `cd <repo> && <command>`. */
function inRepo(command: string): (world: World) => string {
	return function line(world) {
		return `cd ${world.folder} && ${command}`
	}
}

/** `cd <repo> && dialecte lot approve lot-a --by person-a <tail>`. */
function approveWith(tail: string): (world: World) => string {
	return inRepo(`dialecte ${APPROVE} ${tail}`)
}

function repoOf(world: World): string {
	return world.folder
}

/** An approve line with `--reason` written as `written`, read back as `value`. */
function reasonTaken(params: { written: string; value: string }): Taken {
	return {
		line: approveWith(`--reason ${params.written}`),
		folder: repoOf,
		words: [...APPROVE_WORDS, '--reason', params.value],
	}
}

const TAKEN: Record<string, Taken> = {
	'F1 dialecte': { line: inRepo(`dialecte ${APPROVE}`), folder: repoOf, words: APPROVE_WORDS },
	'F2 npx --no-install dialecte in a package that installs the cli': {
		line: (world) => `cd ${world.installs} && npx --no-install dialecte ${APPROVE}`,
		folder: (world) => world.installs,
		words: APPROVE_WORDS,
	},
	"F2 npx --no-install dialecte in the cli's own package": {
		line: (world) => `cd ${world.cli} && npx --no-install dialecte ${APPROVE}`,
		folder: (world) => world.cli,
		words: APPROVE_WORDS,
	},
	"F3 node with the cli's bin, absolute": {
		line: (world) => `cd ${world.folder} && node ${world.cli}/dist/cli.js ${APPROVE}`,
		folder: repoOf,
		words: APPROVE_WORDS,
	},
	"F3 node with the cli's bin, relative to its package": {
		line: (world) => `cd ${world.cli} && node dist/cli.js ${APPROVE}`,
		folder: (world) => world.cli,
		words: APPROVE_WORDS,
	},
	"F3 node with the cli's bin, relative from a sibling folder": {
		line: inRepo(`node ../cli/dist/cli.js ${APPROVE}`),
		folder: repoOf,
		words: APPROVE_WORDS,
	},
	"F3 node with a link to the cli's bin": {
		line: (world) => {
			symlinkSync(join(world.cli, 'dist/cli.js'), join(world.folder, 'judge.js'))
			return `cd ${world.folder} && node judge.js ${APPROVE}`
		},
		folder: repoOf,
		words: APPROVE_WORDS,
	},
	'F3 node with ./inspect, a path and not the debugger command': {
		line: (world) => {
			symlinkSync(join(world.cli, 'dist/cli.js'), join(world.folder, 'inspect'))
			return `cd ${world.folder} && node ./inspect ${APPROVE}`
		},
		folder: repoOf,
		words: APPROVE_WORDS,
	},
	'F3 node with the cli bin in a folder that holds the PATH delimiter': {
		line: (world) => {
			mkdirSync(join(world.root, `a${delimiter}b`))
			return `cd '${join(world.root, `a${delimiter}b`)}' && node ${world.cli}/dist/cli.js ${APPROVE}`
		},
		folder: (world) => join(world.root, `a${delimiter}b`),
		words: APPROVE_WORDS,
	},
	"F3 node with the cli's source entry": {
		line: (world) => `cd ${world.folder} && node ${world.cli}/src/cli.ts ${APPROVE}`,
		folder: repoOf,
		words: APPROVE_WORDS,
	},
	'F4 a folder with a space in single quotes': {
		line: (world) => {
			mkdirSync(join(world.root, 'with space'))
			return `cd '${world.root}/with space' && dialecte ${APPROVE}`
		},
		folder: (world) => join(world.root, 'with space'),
		words: APPROVE_WORDS,
	},
	'F4 a folder with a space in double quotes': {
		line: (world) => {
			mkdirSync(join(world.root, 'with space'))
			return `cd "${world.root}/with space" && dialecte ${APPROVE}`
		},
		folder: (world) => join(world.root, 'with space'),
		words: APPROVE_WORDS,
	},
	'F5 operators, a group and a # inside double quotes are one word': reasonTaken({
		written: '"checks green; reviewed (round 2) # 4"',
		value: 'checks green; reviewed (round 2) # 4',
	}),
	'F6 a quote and a $ inside single quotes': reasonTaken({
		written: "'it'\\''s $5'",
		value: "it's $5",
	}),
	'F13 a $, a backtick and a ! inside single quotes are text': reasonTaken({
		written: "'$(x) `y` done!'",
		value: '$(x) `y` done!',
	}),
	'F16 shell characters inside double quotes are text': reasonTaken({
		written: '"> a* ~/a {a,b} =a && |"',
		value: '> a* ~/a {a,b} =a && |',
	}),
	'F22 gate --fast, the words as written': {
		line: inRepo('dialecte gate --fast'),
		folder: repoOf,
		words: ['gate', '--fast'],
	},
	'F22 tdd lot approve, the words as written': {
		line: inRepo('dialecte tdd lot approve'),
		folder: repoOf,
		words: ['tdd', 'lot', 'approve'],
	},
	'F26 a folder whose name only starts with dots': {
		line: (world) => {
			mkdirSync(join(world.folder, '..x'))
			return `cd ${world.folder}/..x && dialecte ${APPROVE}`
		},
		folder: (world) => join(world.folder, '..x'),
		words: APPROVE_WORDS,
	},
	'F26 a folder reached through a link gives its real path': {
		line: (world) => {
			symlinkSync(world.folder, join(world.root, 'link'))
			return `cd ${world.root}/link && dialecte ${APPROVE}`
		},
		folder: repoOf,
		words: APPROVE_WORDS,
	},
	'F30 letters and signs that show': reasonTaken({
		written: "'é … → \u{1F600} \u2764'",
		value: 'é … → \u{1F600} \u2764',
	}),
}

/** A printable ASCII character the plain-word set leaves out, bare in a value, and the reason it gives. */
function bareRows(params: { characters: string; reason: string }): Record<string, Refused> {
	return Object.fromEntries(
		[...params.characters].map((character) => [
			`B4 a bare U+00${character.charCodeAt(0).toString(16)}`,
			{ line: approveWith(`--reason a${character}b`), reason: params.reason },
		]),
	)
}

/** A workspace root, and two levels below it a package that installs the cli. */
function writeWorkspaceMember(root: string): string {
	writeAt({ root, path: 'ws/package.json', text: '{"workspaces":["packages/*"]}' })
	const member = join(root, 'ws/packages/member')
	writeInstallingPackage(member)
	return member
}

const REFUSED: Record<string, Refused> = {
	...bareRows({ characters: '!$`', reason: EXPANDED }),
	...bareRows({ characters: '&;|', reason: MANY_COMMANDS }),
	...bareRows({ characters: '#(', reason: NOTE }),
	...bareRows({ characters: '"\')*<>?[\\]^{}~', reason: NOT_PLAIN }),
	'B4 a bare é': { line: approveWith('--reason é'), reason: NOT_PLAIN },
	'B4 U+115F in quotes': { line: approveWith("--reason 'a\u115F'"), reason: HIDDEN },
	'B4 U+180B in quotes': { line: approveWith("--reason 'a\u180B'"), reason: HIDDEN },
	'B4 U+FE00 in quotes': { line: approveWith("--reason 'a\uFE00'"), reason: HIDDEN },
	'B4 U+E0100 in quotes': { line: approveWith("--reason 'a\u{E0100}'"), reason: HIDDEN },
	'B4 U+1680 in quotes': { line: approveWith("--reason 'a\u1680'"), reason: HIDDEN },
	'B4 U+202F in quotes': { line: approveWith("--reason 'a\u202F'"), reason: HIDDEN },
	'B1 an escaped quote in double quotes leaves a second command outside them': {
		line: inRepo('dialecte lot approve lot-a --reason "a\\" --by "; git push #"'),
		reason: MANY_COMMANDS,
	},
	'B1 a backslash before a letter in double quotes': {
		line: approveWith('--reason "a\\\\b"'),
		reason: NOT_PLAIN,
	},
	"B2 node with the bin of another copy of the cli's package": {
		line: (world) => {
			writeCliPackage(join(world.root, 'copy'))
			return `cd ${world.folder} && node ${world.root}/copy/dist/cli.js ${APPROVE}`
		},
		reason: NOT_THIS_CLI,
	},
	"B2 node with another file of the cli's package": {
		line: (world) => {
			writeAt({ root: world.cli, path: 'dist/other.js' })
			return `cd ${world.folder} && node ${world.cli}/dist/other.js ${APPROVE}`
		},
		reason: NOT_THIS_CLI,
	},
	"B2 node with the cli's bin, its file deleted": {
		line: (world) => {
			rmSync(join(world.cli, 'dist/cli.js'))
			return `cd ${world.folder} && node ${world.cli}/dist/cli.js ${APPROVE}`
		},
		reason: NOT_THIS_CLI,
	},
	'B3 npx --no-install of another name': {
		line: (world) => `cd ${world.installs} && npx --no-install other ${APPROVE}`,
		reason: NOT_THIS_CLI,
	},
	'B3 npx --no-install with another option': {
		line: (world) => `cd ${world.installs} && npx --no-install --package=x dialecte ${APPROVE}`,
		reason: NOT_THIS_CLI,
	},
	'npx through a link into a workspace member': {
		line: (world) => {
			symlinkSync(writeWorkspaceMember(world.root), join(world.root, 'member-link'))
			return `cd ${world.root}/member-link && npx --no-install dialecte ${APPROVE}`
		},
		reason: NOT_THIS_CLI,
	},
	'dialecte by a path': { line: inRepo(`./dialecte ${APPROVE}`), reason: NOT_THIS_CLI },
	'a quoted && is no join': {
		line: (world) => `cd ${world.folder} '&&' dialecte ${APPROVE}`,
		reason: NO_CD,
	},
	'a placeholder before a .. part': {
		line: (world) => `cd ${world.folder}/../repo && dialecte ${APPROVE} --reason "<why>"`,
		reason: 'a placeholder <why>',
	},
	'a missing folder written in quotes is named without them': {
		line: (world) => `cd "${world.folder}/no such" && dialecte ${APPROVE}`,
		reason: (world) => `the folder ${world.folder}/no such does not exist`,
	},
	'F8 another program before lot approve': {
		line: inRepo(`git push ${APPROVE}`),
		reason: NOT_THIS_CLI,
	},
	'F9 echo dialecte': { line: inRepo(`echo dialecte ${APPROVE}`), reason: NOT_THIS_CLI },
	'F9 sudo dialecte': { line: inRepo(`sudo dialecte ${APPROVE}`), reason: NOT_THIS_CLI },
	'F9 an assignment before dialecte': {
		line: inRepo(`X=1 dialecte ${APPROVE}`),
		reason: NOT_THIS_CLI,
	},
	'F10 no cli word': { line: inRepo(APPROVE), reason: NOT_THIS_CLI },
	'F11 npx without --no-install': {
		line: (world) => `cd ${world.installs} && npx dialecte ${APPROVE}`,
		reason: NOT_THIS_CLI,
	},
	'F11 npx --yes': {
		line: (world) => `cd ${world.installs} && npx --yes dialecte ${APPROVE}`,
		reason: NOT_THIS_CLI,
	},
	'F27 npx --no-install dialecte in a folder with an .npmrc': {
		line: (world) => {
			writeAt({ root: world.installs, path: '.npmrc' })
			return `cd ${world.installs} && npx --no-install dialecte ${APPROVE}`
		},
		reason: NOT_THIS_CLI,
	},
	'F12 node with another script': {
		line: inRepo(`node other.js ${APPROVE}`),
		reason: NOT_THIS_CLI,
	},
	'F12 node with a cli.js of another folder': {
		line: (world) => `cd ${world.folder} && node ${world.other}/cli.js ${APPROVE}`,
		reason: NOT_THIS_CLI,
	},
	'F12 node with a bin that is not there': {
		line: (world) => `cd ${world.folder} && node ${world.cli}/dist/missing.js ${APPROVE}`,
		reason: NOT_THIS_CLI,
	},
	"F12 node with an option before the cli's bin": {
		line: (world) =>
			`cd ${world.folder} && node --import ./x.js ${world.cli}/dist/cli.js ${APPROVE}`,
		reason: NOT_THIS_CLI,
	},
	'F13 a bare $( )': { line: approveWith('--reason $(x)'), reason: EXPANDED },
	'F13 $( ) in double quotes': { line: approveWith('--reason "$(x)"'), reason: EXPANDED },
	'F13 a bare backtick pair': { line: approveWith('--reason `x`'), reason: EXPANDED },
	'F13 a backtick pair in double quotes': { line: approveWith('--reason "`x`"'), reason: EXPANDED },
	'F13 a variable': { line: approveWith('--reason $X'), reason: EXPANDED },
	'F13 a ! in double quotes': { line: approveWith('--reason "done!x"'), reason: EXPANDED },
	'F13 $( ) holding a pipe is named for the $': {
		line: approveWith('--reason $(a | b)'),
		reason: EXPANDED,
	},
	'F14 a folder in double quotes that holds a $': {
		line: () => `cd "$HOME/x" && dialecte ${APPROVE}`,
		reason: NO_CD,
	},
	'F14 a folder with a ~': { line: () => `cd ~/x && dialecte ${APPROVE}`, reason: NO_CD },
	'F14 a folder with a bare space': {
		line: () => `cd /a b && dialecte ${APPROVE}`,
		reason: NO_CD,
	},
	'F14 a relative folder and a $': {
		line: () => `cd work && dialecte ${APPROVE} $X`,
		reason: NO_CD,
	},
	'F15 a line break after the line': { line: approveWith('--json\n'), reason: HIDDEN },
	'F15 a line break before a second command': {
		line: approveWith('--json\ngit push'),
		reason: HIDDEN,
	},
	'F15 a line break inside quotes': { line: approveWith('--reason "a\nb"'), reason: HIDDEN },
	'F15 a tab': { line: approveWith('--reason\tx'), reason: HIDDEN },
	'F15 a right-to-left mark': { line: approveWith('--reason x\u200F'), reason: HIDDEN },
	'F15 a tab and a relative folder: the character first': {
		line: () => `cd work && dialecte\t${APPROVE}`,
		reason: HIDDEN,
	},
	'F16 a redirection': { line: approveWith('> f'), reason: NOT_PLAIN },
	'F16 a glob': { line: approveWith('--reason a*'), reason: NOT_PLAIN },
	'F16 a bare ~': { line: approveWith('--reason ~/a'), reason: NOT_PLAIN },
	'F16 braces': { line: approveWith('--reason {a,b}'), reason: NOT_PLAIN },
	'F16 an escaped space': { line: approveWith('--reason a\\ b'), reason: NOT_PLAIN },
	'F16 a leading =': { line: approveWith('--reason =a'), reason: NOT_PLAIN },
	'F17 an open quote': { line: approveWith("--reason 'a"), reason: NOT_PLAIN },
	'F17 a glued quote': { line: approveWith("--reason 'a'b"), reason: NOT_PLAIN },
	'F17 two spaces': { line: approveWith(' --json'), reason: NOT_PLAIN },
	'F17 a trailing space': { line: approveWith('--json '), reason: NOT_PLAIN },
	'F18 a space before cd': {
		line: (world) => ` cd ${world.folder} && dialecte ${APPROVE}`,
		reason: NO_CD,
	},
	'F19 a second cd': { line: inRepo(`cd /x && dialecte ${APPROVE}`), reason: MANY_COMMANDS },
	'F19 another command before dialecte': {
		line: inRepo(`git add a && dialecte ${APPROVE}`),
		reason: MANY_COMMANDS,
	},
	'F19 a second command before a note': { line: approveWith('; x # y'), reason: MANY_COMMANDS },
	'a bare group is a note': { line: approveWith('(night mode)'), reason: NOTE },
	'a note before a placeholder': {
		line: inRepo('dialecte lot approve lot-a --by <who> (night mode)'),
		reason: NOTE,
	},
	'a bare placeholder': {
		line: inRepo('dialecte lot approve lot-a --by <who>'),
		reason: 'a placeholder <who>',
	},
	'a placeholder in quotes is named without its quotes': {
		line: approveWith('--reason "<why>"'),
		reason: 'a placeholder <why>',
	},
	'a placeholder among other words of a quoted value': {
		line: approveWith("--reason 'because <why> so'"),
		reason: 'a placeholder <why>',
	},
	'a placeholder before a line that is not plain': {
		line: inRepo('dialecte lot approve lot-a --by <who> > f'),
		reason: 'a placeholder <who>',
	},
	'a placeholder before a missing folder': {
		line: (world) => `cd ${world.folder}-gone && dialecte ${APPROVE} --reason "<why>"`,
		reason: 'a placeholder <why>',
	},
	'F20 a file after cd': {
		line: (world) => `cd ${world.folder}/other.js && dialecte ${APPROVE}`,
		reason: (world) => `the folder ${world.folder}/other.js does not exist`,
	},
	'a folder that does not exist, before the command is read': {
		line: (world) => `cd ${world.folder}-gone && git push`,
		reason: (world) => `the folder ${world.folder}-gone does not exist`,
	},
	'F21 another program': { line: inRepo('git push'), reason: NOT_THIS_CLI },
	'F25 a .. part': {
		line: (world) => `cd ${world.folder}/../repo && dialecte ${APPROVE}`,
		reason: DOT_FOLDER,
	},
	'F25 a . part': {
		line: (world) => `cd ${world.folder}/. && dialecte ${APPROVE}`,
		reason: DOT_FOLDER,
	},
	'F25 a .. part in quotes': {
		line: (world) => `cd '${world.folder}/../repo' && dialecte ${APPROVE}`,
		reason: DOT_FOLDER,
	},
	'F25 a .. part before a folder that does not exist': {
		line: (world) => `cd ${world.folder}/../gone && dialecte ${APPROVE}`,
		reason: DOT_FOLDER,
	},
	'F28 U+3164': { line: approveWith("--reason 'a\u3164'"), reason: HIDDEN },
	'F28 U+FFA0': { line: approveWith("--reason 'a\uFFA0'"), reason: HIDDEN },
	'F28 U+034F': { line: approveWith("--reason 'a\u034F'"), reason: HIDDEN },
	'F28 U+FE0F': { line: approveWith("--reason 'a\uFE0F'"), reason: HIDDEN },
	'F28 U+2800': { line: approveWith("--reason 'a\u2800'"), reason: HIDDEN },
	'F28 U+00A0': { line: approveWith("--reason 'a\u00A0'"), reason: HIDDEN },
	'F28 U+2003': { line: approveWith("--reason 'a\u2003'"), reason: HIDDEN },
	'F28 U+3000': { line: approveWith("--reason 'a\u3000'"), reason: HIDDEN },
	'F28 a lone surrogate': { line: approveWith("--reason 'a\uD800'"), reason: HIDDEN },
	"F31 node's debugger command inspect, a link of that name in the folder": {
		line: (world) => {
			symlinkSync(join(world.cli, 'dist/cli.js'), join(world.folder, 'inspect'))
			return `cd ${world.folder} && node inspect ${APPROVE}`
		},
		reason: NOT_THIS_CLI,
	},
	"F31 node's debugger command inspect, in quotes": {
		line: (world) => {
			symlinkSync(join(world.cli, 'dist/cli.js'), join(world.folder, 'inspect'))
			return `cd ${world.folder} && node 'inspect' ${APPROVE}`
		},
		reason: NOT_THIS_CLI,
	},
	'F31 a file that starts with -': {
		line: (world) => {
			symlinkSync(join(world.cli, 'dist/cli.js'), join(world.folder, '-v'))
			return `cd ${world.folder} && node -v ${APPROVE}`
		},
		reason: NOT_THIS_CLI,
	},
	'F31 a file that starts with -, in quotes': {
		line: (world) => {
			symlinkSync(join(world.cli, 'dist/cli.js'), join(world.folder, '-v'))
			return `cd ${world.folder} && node '-v' ${APPROVE}`
		},
		reason: NOT_THIS_CLI,
	},
}

describe('lineFormOf: a line of the shape', () => {
	it.each(Object.entries(TAKEN))('%s -> its folder and words', (_title, row) => {
		const world = worldOf()
		const text = row.line(world)

		expect(lineFormOf({ text, cliFolder: world.cli })).toEqual({
			folder: row.folder(world),
			words: row.words,
		})
	})

	it.each(['a b', "it's", "'quoted'", 'costs $5', 'one; two'])(
		'F7 a folder and a word built with shellWord from %s -> the same words back',
		(value) => {
			const world = worldOf()
			const folder = join(world.root, value)
			mkdirSync(folder)
			const words = [...APPROVE_WORDS, '--reason', value]
			const text = `cd ${shellWord(folder)} && dialecte ${words.map(shellWord).join(' ')}`

			expect(lineFormOf({ text, cliFolder: world.cli })).toEqual({ folder, words })
		},
	)
})

describe('lineFormOf: any other text', () => {
	it.each(Object.entries(REFUSED))('%s -> its reason', (_title, row) => {
		const world = worldOf()
		const text = row.line(world)
		const reason = typeof row.reason === 'string' ? row.reason : row.reason(world)

		expect(lineFormOf({ text, cliFolder: world.cli })).toEqual({ reason })
	})

	it.each(DISPLAY_ESCAPED_RANGES.map(([first, last]) => [first.toString(16), last.toString(16)]))(
		'F29 every character the printer escapes from U+%s to U+%s, in quotes -> hidden',
		(first, last) => {
			const world = worldOf()
			const from = Number.parseInt(first, 16)
			const codes = Array.from(
				{ length: Number.parseInt(last, 16) - from + 1 },
				(_value, index) => from + index,
			)

			expect(
				codes.map((code) =>
					lineFormOf({
						text: approveWith(`--reason 'a${String.fromCodePoint(code)}'`)(world),
						cliFolder: world.cli,
					}),
				),
			).toEqual(codes.map(() => ({ reason: HIDDEN })))
		},
	)
})

/** `/w`: `a/link` leads to `b/deep/work`, this cli at `cliAt` and another program at `otherAt`. */
function linkedWorld(params: { cliAt: string; otherAt: string }) {
	const root = realPathOf(temporaryFolder('dialecte-line-link-'))
	const work = join(root, 'b/deep/work')
	mkdirSync(work, { recursive: true })
	mkdirSync(join(root, 'a'))
	symlinkSync(work, join(root, 'a/link'))
	writeCliPackage(join(root, params.cliAt))
	writeAt({ root, path: `${params.otherAt}/dist/cli.js` })
	const text = `cd ${root}/a/link && node ../cli/dist/cli.js ${APPROVE}`
	return { root, work, text, cliFolder: join(root, params.cliAt) }
}

describe('lineFormOf: after a cd through a link', () => {
	it('F23 a relative file is read from the real folder: another program there -> not this cli', () => {
		const { text, cliFolder } = linkedWorld({ cliAt: 'a/cli', otherAt: 'b/deep/cli' })

		expect(lineFormOf({ text, cliFolder })).toEqual({ reason: NOT_THIS_CLI })
	})

	it('F24 a relative file is read from the real folder: this cli there -> taken', () => {
		const { text, cliFolder, work } = linkedWorld({ cliAt: 'b/deep/cli', otherAt: 'a/cli' })

		expect(lineFormOf({ text, cliFolder })).toEqual({ folder: work, words: APPROVE_WORDS })
	})

	it('F25 a .. after a link -> the folder is refused, never normalised', () => {
		const { root, cliFolder } = linkedWorld({ cliAt: 'a/cli', otherAt: 'b/deep/cli' })
		const text = `cd ${root}/a/link/../cli && dialecte ${APPROVE}`

		expect(lineFormOf({ text, cliFolder })).toEqual({ reason: DOT_FOLDER })
	})
})
