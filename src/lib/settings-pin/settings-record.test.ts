/** The two settings records of a lot: where each half goes, how the repository one reads, which pin rules. */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { appendSettingsRecords, pinnedPolicyOf, readSettingsRecords } from './settings-record.ts'

import { describe, expect, it } from 'vitest'

import type { RepositoryRecord, SettingsPin } from './settings-pin.types.ts'

const LOT = '0001-settings'
const AT = '2027-01-02T10:00:00.000Z'
const PIN: SettingsPin = {
	repository: { code: 'c'.repeat(64), profiles: 'f'.repeat(64), policy: 'a'.repeat(64) },
	personal: { personal: 'e'.repeat(64) },
}

/** The JSON lines of a file, parsed. */
function linesOf(file: string): unknown[] {
	return readFileSync(file, 'utf8')
		.split('\n')
		.filter((line) => line !== '')
		.map((line) => JSON.parse(line) as unknown)
}

/** Every file below `folder`, relative to it, sorted. */
function filesOf(folder: string): string[] {
	return readdirSync(folder, { recursive: true, encoding: 'utf8' })
		.filter((path) => statSync(join(folder, path)).isFile())
		.map((path) => relative(folder, join(folder, path)))
		.sort()
}

/** A repository record as a line of the file holds it. */
function recordOf(params: {
	op: 'pin' | 'run' | 'repin'
	policy: string | null
}): RepositoryRecord {
	const head = { schema: 1 as const, at: AT, ...PIN.repository, policy: params.policy }
	if (params.op === 'pin') return { ...head, op: 'pin' }
	if (params.op === 'run') return { ...head, op: 'run', run: 'run-1' }
	return { ...head, op: 'repin', by: 'someone', reason: 'the policy moved' }
}

const GOOD_LINE = `${JSON.stringify(recordOf({ op: 'pin', policy: null }))}\n`

describe('STORE_FILES settings', () => {
	it('STORE_FILES settings -> settings.jsonl', () => {
		const names: Record<string, string> = STORE_FILES

		expect(names.settings).toBe('settings.jsonl')
	})
})

describe('appendSettingsRecords', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** A git common folder and the folder of a lot being built in it, under a temporary name. */
	function foldersOf(): { root: string; commonFolder: string; lotFolder: string } {
		const root = temporaryFolder('dialecte-settings-record-')
		const commonFolder = join(root, '.git')
		const lotFolder = join(commonFolder, 'dialecte-lots', `.${LOT}.tmp-1`)
		mkdirSync(lotFolder, { recursive: true })
		return { root, commonFolder, lotFolder }
	}

	it('one pin -> the repository half in the lot folder, the personal half in the common folder outside it', () => {
		const { root, commonFolder, lotFolder } = foldersOf()

		expect(() =>
			appendSettingsRecords({
				lotFolder,
				lot: LOT,
				commonFolder,
				at: AT,
				entry: { op: 'pin' },
				pin: PIN,
			}),
		).not.toThrow()

		expect(filesOf(root)).toEqual([
			join('.git', 'dialecte-lots', `.${LOT}.tmp-1`, 'settings.jsonl'),
			join('.git', 'dialecte-settings', `${LOT}.jsonl`),
		])
		expect(linesOf(join(lotFolder, 'settings.jsonl'))).toStrictEqual([
			{ schema: 1, at: AT, op: 'pin', ...PIN.repository },
		])
		expect(linesOf(join(commonFolder, 'dialecte-settings', `${LOT}.jsonl`))).toStrictEqual([
			{ schema: 1, at: AT, op: 'pin', ...PIN.personal },
		])
	})

	it('a run then a re-pin -> appended in order, the run id in both halves, who and why in the repository half alone', () => {
		const { commonFolder, lotFolder } = foldersOf()
		const common = { lotFolder, lot: LOT, commonFolder, at: AT, pin: PIN }

		expect(() => {
			appendSettingsRecords({ ...common, entry: { op: 'run', run: 'run-1' } })
			appendSettingsRecords({
				...common,
				entry: { op: 'repin', by: 'someone', reason: 'the policy moved' },
			})
		}).not.toThrow()

		expect(linesOf(join(lotFolder, 'settings.jsonl'))).toStrictEqual([
			{ schema: 1, at: AT, op: 'run', run: 'run-1', ...PIN.repository },
			{
				schema: 1,
				at: AT,
				op: 'repin',
				by: 'someone',
				reason: 'the policy moved',
				...PIN.repository,
			},
		])
		expect(linesOf(join(commonFolder, 'dialecte-settings', `${LOT}.jsonl`))).toStrictEqual([
			{ schema: 1, at: AT, op: 'run', run: 'run-1', ...PIN.personal },
			{ schema: 1, at: AT, op: 'repin', ...PIN.personal },
		])
	})
})

describe(
	'appendSettingsRecords after a torn personal line',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a torn personal line -> the new line is whole, on its own line', () => {
			const commonFolder = temporaryFolder('dialecte-settings-torn-')
			const lotFolder = join(commonFolder, 'dialecte-lots', LOT)
			const file = join(commonFolder, 'dialecte-settings', `${LOT}.jsonl`)
			const torn = '{"schema":1,"at":"2027'
			mkdirSync(lotFolder, { recursive: true })
			mkdirSync(join(commonFolder, 'dialecte-settings'))
			writeFileSync(file, torn)

			expect(() =>
				appendSettingsRecords({
					lotFolder,
					lot: LOT,
					commonFolder,
					at: AT,
					entry: { op: 'pin' },
					pin: PIN,
				}),
			).not.toThrow()

			const [first, second = '', ...rest] = readFileSync(file, 'utf8').split('\n')
			expect([first, rest]).toStrictEqual([torn, ['']])
			expect(JSON.parse(second)).toStrictEqual({ schema: 1, at: AT, op: 'pin', ...PIN.personal })
		})
	},
)

describe('readSettingsRecords', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** A lot folder whose repository records are `text`. */
	function lotFolderOf(text: string): string {
		const lotFolder = temporaryFolder('dialecte-settings-read-')
		writeFileSync(join(lotFolder, 'settings.jsonl'), text)
		return lotFolder
	}

	it('no file -> no record', () => {
		const lotFolder = temporaryFolder('dialecte-settings-read-')

		expect(() => readSettingsRecords({ lotFolder })).not.toThrow()
		expect(readSettingsRecords({ lotFolder })).toStrictEqual({ records: [] })
	})

	it('a pin, a run and a re-pin -> the records in file order', () => {
		const records = [
			recordOf({ op: 'pin', policy: null }),
			recordOf({ op: 'run', policy: 'b'.repeat(64) }),
			recordOf({ op: 'repin', policy: 'd'.repeat(64) }),
		]
		const lotFolder = lotFolderOf(records.map((record) => `${JSON.stringify(record)}\n`).join(''))

		expect(() => readSettingsRecords({ lotFolder })).not.toThrow()
		expect(readSettingsRecords({ lotFolder })).toStrictEqual({ records })
	})

	it('a record file that cannot be read (a folder at its place) -> refused, naming the file', () => {
		const lotFolder = temporaryFolder('dialecte-settings-read-')
		const file = join(lotFolder, 'settings.jsonl')
		mkdirSync(file)

		expect(() => readSettingsRecords({ lotFolder })).not.toThrow()
		expect(readSettingsRecords({ lotFolder })).toStrictEqual({
			refused: expect.stringContaining(file),
			kind: 'unreadable',
		})
	})

	it('a re-pin without a pin line -> the records', () => {
		const records = [recordOf({ op: 'repin', policy: 'd'.repeat(64) })]
		const lotFolder = lotFolderOf(`${JSON.stringify(records[0])}\n`)

		expect(() => readSettingsRecords({ lotFolder })).not.toThrow()
		expect(readSettingsRecords({ lotFolder })).toStrictEqual({ records })
	})

	const withoutPolicy = { schema: 1, at: AT, op: 'pin', code: 'c', profiles: 'f' }
	const unsigned = { schema: 1, at: AT, op: 'repin', reason: 'moved', ...PIN.repository }
	const withoutRun = { schema: 1, at: AT, op: 'run', ...PIN.repository }
	const signed = recordOf({ op: 'repin', policy: null })

	it.each([
		{ name: 'a torn last line', text: `${GOOD_LINE}{"schema":1,"at":"2027`, count: 1 },
		{
			name: 'a whole last line without its line feed',
			text: `${GOOD_LINE}${GOOD_LINE.trimEnd()}`,
			count: 1,
		},
		{ name: 'a line that is no JSON', text: `not json\n${GOOD_LINE}`, count: 1 },
		{
			name: 'a line of schema 2',
			text: `${GOOD_LINE}${JSON.stringify({ ...recordOf({ op: 'pin', policy: null }), schema: 2 })}\n`,
			count: 1,
		},
		{ name: 'a line without its policy', text: `${JSON.stringify(withoutPolicy)}\n`, count: 1 },
		{
			name: 'a line of an unknown op',
			text: `${JSON.stringify({ ...recordOf({ op: 'pin', policy: null }), op: 'drop' })}\n`,
			count: 1,
		},
		{ name: 'a re-pin without who signed it', text: `${JSON.stringify(unsigned)}\n`, count: 1 },
		{ name: 'a run without its run id', text: `${JSON.stringify(withoutRun)}\n`, count: 1 },
		{
			name: 'a re-pin without reason',
			text: `${JSON.stringify({ ...signed, reason: undefined })}\n`,
			count: 1,
		},
		{
			name: 'a re-pin signed by a blank',
			text: `${JSON.stringify({ ...signed, by: ' ' })}\n`,
			count: 1,
		},
		{ name: 'two lines that do not read', text: `null\n${GOOD_LINE}[]\n`, count: 2 },
	])('$name -> refused, naming the file and the count', ({ text, count }) => {
		const lotFolder = lotFolderOf(text)
		const file = join(lotFolder, 'settings.jsonl')

		expect(() => readSettingsRecords({ lotFolder })).not.toThrow()
		expect(readSettingsRecords({ lotFolder })).toStrictEqual({
			refused: `${file} holds ${count} line(s) that do not read: upgrade the cli, or have a person remove them`,
			kind: 'unreadable',
		})
	})

	it.each([
		{ name: 'an emptied file', text: '' },
		{
			name: 'a file of run lines only',
			text: `${JSON.stringify(recordOf({ op: 'run', policy: null }))}\n`,
		},
	])('$name -> refused, no pin', ({ text }) => {
		const lotFolder = lotFolderOf(text)
		const file = join(lotFolder, 'settings.jsonl')

		expect(() => readSettingsRecords({ lotFolder })).not.toThrow()
		expect(readSettingsRecords({ lotFolder })).toStrictEqual({
			refused: `${file} holds no pin, so nothing can be compared`,
			kind: 'no-pin',
		})
	})
})

describe('pinnedPolicyOf', () => {
	const first = 'a'.repeat(64)
	const other = 'b'.repeat(64)
	const last = 'd'.repeat(64)

	it.each([
		{ name: 'no record: none', records: [], expected: undefined },
		{
			name: 'a pin then a run of another policy: the pin',
			records: [recordOf({ op: 'pin', policy: first }), recordOf({ op: 'run', policy: other })],
			expected: { policy: first },
		},
		{
			name: 'a run alone: none',
			records: [recordOf({ op: 'run', policy: first })],
			expected: undefined,
		},
		{
			name: 'a run before the pin: the pin',
			records: [recordOf({ op: 'run', policy: other }), recordOf({ op: 'pin', policy: first })],
			expected: { policy: first },
		},
		{
			name: 'a re-pin alone: the re-pin',
			records: [recordOf({ op: 'repin', policy: other })],
			expected: { policy: other },
		},
		{
			name: 'two pins: the first',
			records: [recordOf({ op: 'pin', policy: first }), recordOf({ op: 'pin', policy: other })],
			expected: { policy: first },
		},
		{
			name: 'a pin of no policy file: null',
			records: [recordOf({ op: 'pin', policy: null }), recordOf({ op: 'run', policy: other })],
			expected: { policy: null },
		},
		{
			name: 'two re-pins and a later run: the last re-pin',
			records: [
				recordOf({ op: 'pin', policy: first }),
				recordOf({ op: 'repin', policy: other }),
				recordOf({ op: 'repin', policy: last }),
				recordOf({ op: 'run', policy: first }),
			],
			expected: { policy: last },
		},
		{
			name: 'a re-pin that removed the policy file: null',
			records: [recordOf({ op: 'pin', policy: first }), recordOf({ op: 'repin', policy: null })],
			expected: { policy: null },
		},
	])('$name', ({ records, expected }) => {
		expect(() => pinnedPolicyOf({ records })).not.toThrow()
		expect(pinnedPolicyOf({ records })).toStrictEqual(expected)
	})
})
