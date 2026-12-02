/** `dialecte changelog`: its verbs, usage and lines. */

export const CHANGELOG_VERBS = ['check', 'release'] as const

export const CHANGELOG_USAGE =
	'usage: dialecte changelog check [--base <revision>] | dialecte changelog release <x.y.z> [--date YYYY-MM-DD]'

/** The lines it prints; `{count}`, `{fragments}`, `{version}`, `{date}`, `{file}`, `{problem}`, `{value}` filled. */
export const CHANGELOG_LINES = {
	readable: 'changelog: {fragments}, every one readable',
	problem: 'changelog: {file}: {problem}',
	refused: 'changelog: {problem}',
	released: 'changelog: {version} - {date} written in CHANGELOG.md, {fragments} folded and deleted',
	refolded:
		'changelog: {version} - {date} folded again in CHANGELOG.md, {fragments} added and deleted',
	refoldBreaking:
		'changelog: a breaking entry joined [{version}]: its summary was kept as written, check it still reads true',
	unknownBase: '--base {value} names no commit of this repository',
} as const

/** Why the base branch's changelog is unreadable when git lists an entry that is no file, by git object type. */
export const BASE_ENTRY_REASONS: Readonly<Record<string, string>> = {
	tree: 'it is a tree, not a file',
	commit: 'it is a submodule, not a file',
	unread: 'git returned no content',
}
