/**
 * Whether a test case is new or changed since the base: its file is new; or the test call that defines it
 * is not in the base file as it is now; or a title of its name is written as a string in the file now and
 * was not at the base (a row added to a table, a renamed describe). A title the file computes (`%s`, a
 * template) is judged by its call alone; a `$key` row is a case of the base by the values it renders.
 * Without a location, any change to the file counts. And whether a case is provably one of the base,
 * whatever its call now: what a `revised` entry may declare without a red.
 */
import { DOLLAR_TOKEN, REGEX_SPECIAL, RENDERED_STRING_SOURCE } from './case-of-change.constants.ts'
import { CASE_NAME_SEPARATOR } from './tdd.constants.ts'
import { listTestCalls, testCallTextAt } from './test-source.ts'

import type { ChangedTestFile, SourceLocation, TestCall } from './tdd.types.ts'

export function isCaseOfChange(params: {
	file: ChangedTestFile
	name: string
	location: SourceLocation | undefined
}): boolean {
	const { text, baseText } = params.file
	if (baseText === undefined) return true
	if (!params.location) return text !== baseText
	const call = testCallTextAt({ text, file: params.file.file, location: params.location })
	if (call === undefined || !baseText.includes(call)) return true
	return params.name
		.split(CASE_NAME_SEPARATOR)
		.some(
			(title) =>
				isWrittenAsString({ text, title }) && !isWrittenAsString({ text: baseText, title }),
		)
}

/**
 * The base provably holds the case: its file exists at the base, and no title of its name written as a
 * string now is missing from it (no row added, no describe renamed). When its own title (the last of its
 * name) is the literal title of an `it` / `test` call at the base or now, the base holds a test call naming
 * the case (that title, a describe path naming its other titles) and the file now holds no more of them:
 * a test moved to another describe, or a second one of that title, is not proof. Otherwise (a table row, a
 * computed title) its own title is written as a string at the base and no more times now (a new test
 * reusing a title of the base elsewhere makes every case of that title unprovable), or it renders a
 * `$key` format of the base (`holdsDollarTitle`). A title the file computes and the base does not write
 * is not proof.
 */
export function isCaseOfBase(params: { file: ChangedTestFile; name: string }): boolean {
	const { text, baseText } = params.file
	if (baseText === undefined) return false
	const titles = params.name.split(CASE_NAME_SEPARATOR)
	if (!holdsOwnTitle({ file: params.file.file, text, baseText, titles })) return false
	return !titles.some(
		(title) => isWrittenAsString({ text, title }) && !isWrittenAsString({ text: baseText, title }),
	)
}

/**
 * The base holds the case's own title, no more times now than there: as test calls naming the case when
 * the title is a literal test title at the base or now, else as string literals, or as the rendering of a
 * `$key` format of the base (`holdsDollarTitle`).
 */
function holdsOwnTitle(params: {
	file: string
	text: string
	baseText: string
	titles: readonly string[]
}): boolean {
	const { file, text, baseText, titles } = params
	const ownTitle = titles.at(-1) ?? ''
	const baseCalls = listTestCalls({ text: baseText, file })
	const calls = listTestCalls({ text, file })
	const isTestTitle = [...baseCalls, ...calls].some((call) => !call.each && call.title === ownTitle)
	if (isTestTitle) {
		const namingAtBase = baseCalls.filter((call) => namesCase({ call, titles })).length
		const namingNow = calls.filter((call) => namesCase({ call, titles })).length
		return namingAtBase > 0 && namingNow <= namingAtBase
	}
	const writtenAtBase = countWrittenAsString({ text: baseText, title: ownTitle })
	if (writtenAtBase > 0) return countWrittenAsString({ text, title: ownTitle }) <= writtenAtBase
	return holdsDollarTitle({ ownTitle, text, baseText, baseCalls, calls, titles })
}

/**
 * The own title renders a `$key` format of the base: some `.each` / `.for` call of the base has that format
 * under the case's describe titles, every value it renders is a string literal written at the base and no
 * more times now, and the file holds no more calls of that format and describe path than the base. The proof
 * is by value and by call: the case is not tied to its own call.
 */
function holdsDollarTitle(params: {
	ownTitle: string
	text: string
	baseText: string
	baseCalls: readonly TestCall[]
	calls: readonly TestCall[]
	titles: readonly string[]
}): boolean {
	const { ownTitle, text, baseText, baseCalls, calls, titles } = params
	return baseCalls.some((call) => {
		if (!call.each || !describesCase({ call, titles })) return false
		const pattern = dollarFormatPattern({ format: call.title })
		const values = pattern?.exec(ownTitle)?.slice(1)
		if (!values) return false
		const writtenAtBaseAndNoMoreNow = values.every((value) => {
			if (value === '') return false
			const writtenAtBase = countWrittenAsString({ text: baseText, title: value })
			return writtenAtBase > 0 && countWrittenAsString({ text, title: value }) <= writtenAtBase
		})
		if (!writtenAtBaseAndNoMoreNow) return false
		return countSameCalls({ calls, call }) <= countSameCalls({ calls: baseCalls, call })
	})
}

/** How many of the calls have the call's format under the same describe path. */
function countSameCalls(params: { calls: readonly TestCall[]; call: TestCall }): number {
	const { calls, call } = params
	return calls.filter((other) => isSameCall({ call, other })).length
}

/** Two calls of one format under the same describe path. */
function isSameCall(params: { call: TestCall; other: TestCall }): boolean {
	const { call, other } = params
	return (
		other.title === call.title &&
		other.describePath.length === call.describePath.length &&
		other.describePath.every((title, index) => title === call.describePath[index])
	)
}

/**
 * The expression a case title of an `.each` / `.for` format must match, each `$key` token a single-quoted
 * string; undefined when the format holds no token, a malformed one (a key ending in `.` or holding a `$`),
 * or a `%` token.
 */
function dollarFormatPattern(params: { format: string | undefined }): RegExp | undefined {
	const { format } = params
	if (format === undefined || format.includes('%')) return undefined
	const tokens = [...format.matchAll(DOLLAR_TOKEN)]
	if (tokens.length === 0) return undefined
	if (tokens.some((token) => token[1].endsWith('.') || token[1].includes('$'))) return undefined
	const literals = format.split(DOLLAR_TOKEN).filter((_part, index) => index % 2 === 0)
	const source = literals
		.map((literal) => literal.replace(REGEX_SPECIAL, '\\$&'))
		.join(RENDERED_STRING_SOURCE)
	return new RegExp(`^${source}$`)
}

/**
 * The test call names the case: its literal title is the case's own (an `.each` title is a format), and
 * each describe around it names the matching title of the case (a computed describe title matches any).
 */
function namesCase(params: { call: TestCall; titles: readonly string[] }): boolean {
	const { call, titles } = params
	if (call.each || call.title !== titles.at(-1)) return false
	return describesCase({ call, titles })
}

/** Each describe around the call names the matching describe title of the case (a computed one matches any). */
function describesCase(params: { call: TestCall; titles: readonly string[] }): boolean {
	const { call, titles } = params
	if (call.describePath.length !== titles.length - 1) return false
	return call.describePath.every((title, index) => title === undefined || title === titles[index])
}

/** The title is a string literal of the text: `'title'`, `"title"` or `` `title` ``. */
export function isWrittenAsString(params: { text: string; title: string }): boolean {
	return countWrittenAsString(params) > 0
}

/** How many string literals of the text are the title. */
function countWrittenAsString(params: { text: string; title: string }): number {
	const escaped = params.title.replace(REGEX_SPECIAL, '\\$&')
	return params.text.match(new RegExp(`(['"\`])${escaped}\\1`, 'g'))?.length ?? 0
}
