/** The rows of the printed lines: a moved declaration and the lines it prints. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { RECORD_LOCK_REFUSAL } from '../store/update-record.constants.ts'
import {
	LANDED_LOT_FILE,
	LOT_FILE_CHANGED_DURING_HANDOVER,
	LOT_FILE_CHANGED_REASON,
	LOT_FILE_KEPT,
	LOT_FILE_NOT_ARCHIVED,
	LOT_FILE_NOT_OWNED,
	PACKAGE_ARCHIVES_FOLDER,
} from './archived-declarations.constants.ts'
import { ARCHIVED_LOT_FILE, LOT_FILE_ARCHIVED } from './handover.constants.ts'

import type { MovedDeclaration } from './archived-declarations.types.ts'

export const FOLDER = '/handover'
const FILE = '/work/packages/ui/.dialecte/lot.json'
const ARCHIVE = `${FOLDER}/${PACKAGE_ARCHIVES_FOLDER}/packages/ui/${ARCHIVED_LOT_FILE}`
const LANDED = `${FOLDER}/${PACKAGE_ARCHIVES_FOLDER}/packages/ui/${LANDED_LOT_FILE}`
const FAILURE = 'the archive could not be written'
const LOCK_REFUSAL = fillMessage({
	template: RECORD_LOCK_REFUSAL,
	values: { path: FILE, pid: '4242', started: '2026-12-24T17:00:00Z' },
})
const LINK_REFUSAL = `refused to replace a symbolic link: ${FILE}`

const BASE: MovedDeclaration = {
	packagePath: 'packages/ui',
	file: FILE,
	decision: { kind: 'write', name: ARCHIVED_LOT_FILE },
	archive: ARCHIVE,
	empty: false,
}

export const LINE_ROWS: {
	name: string
	moved: MovedDeclaration[]
	lines: string[]
}[] = [
	{
		name: 'an emptying that found the lot file changed (notEmptied changed)',
		moved: [{ ...BASE, failure: LOT_FILE_CHANGED_REASON, notEmptied: 'changed' }],
		lines: [
			fillMessage({
				template: LOT_FILE_CHANGED_DURING_HANDOVER,
				values: { path: FILE, archive: ARCHIVE },
			}),
		],
	},
	{
		name: 'an emptying refused at the lock wait',
		moved: [{ ...BASE, failure: LOCK_REFUSAL, notEmptied: 'refused' }],
		lines: [
			`lot file archived to ${ARCHIVE}, not emptied: ${LOCK_REFUSAL}; the next run empties it if it still holds the archived bytes`,
		],
	},
	{
		name: 'an emptying that threw at a link',
		moved: [{ ...BASE, failure: LINK_REFUSAL, notEmptied: 'thrown' }],
		lines: [
			`lot file archived to ${ARCHIVE}, not emptied: ${LINK_REFUSAL}; fix that, then run the hand-over again`,
		],
	},
	{
		name: 'a failure only',
		moved: [{ ...BASE, failure: FAILURE }],
		lines: [
			fillMessage({ template: LOT_FILE_NOT_ARCHIVED, values: { path: FILE, reason: FAILURE } }),
		],
	},
	{
		name: 'a write decision',
		moved: [BASE],
		lines: [fillMessage({ template: LOT_FILE_ARCHIVED, values: { path: ARCHIVE } })],
	},
	{
		name: 'an untouched, non-empty declaration',
		moved: [{ ...BASE, decision: { kind: 'untouched' } }],
		lines: [fillMessage({ template: LOT_FILE_NOT_OWNED, values: { path: FILE } })],
	},
	{
		name: 'a keep decision',
		moved: [{ ...BASE, decision: { kind: 'keep' } }],
		lines: [
			fillMessage({
				template: LOT_FILE_KEPT,
				values: { path: FILE, archived: ARCHIVE, landed: LANDED },
			}),
		],
	},
]
