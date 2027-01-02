/**
 * The branch a lot lands on, as its record answers it: the branch written at its start; for an older record a base
 * branch it was cut from, or for a stacked one its parent's answer; else why it names none and the way out.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace, writeStoreLot } from '../../../test/brief-workspace.ts'
import { replaceRecord } from '../../../test/damaged-lot-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { STACK_FILE, STACK_SCHEMA } from '../store/stack.constants.ts'
import { writeStack } from '../store/stack.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { recordedBaseOf } from './recorded-base.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RecordedBase } from './recorded-base.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LOT = '0003-repo-lot'
const PARENT = '0002-repo-parent'
const ROOT = '0001-repo-root'
const CUT = 'a'.repeat(40)
const PARENT_CUT = 'b'.repeat(40)
const ROOT_CUT = 'c'.repeat(40)

type RecordedLot = {
	name: string
	base: { ref: string; commit: string; branch?: string }
	/** The lot its stack.json names. */
	on?: string
	damaged?: 'identity' | 'stack'
	/** Written as its identity's `base` over the one above; `undefined` leaves the record without one. */
	rewritten?: { base: unknown }
}

/** The records of `lots` written in one store; the folder of the first, the lot asked about. */
function askedFolderOf(lots: readonly RecordedLot[]): string {
	const workspace = createBriefWorkspace()
	const folders = lots.map((lot) => {
		const lotFolder = writeStoreLot({
			workspace,
			name: lot.name,
			scope: ['src/'],
			base: lot.base,
		})
		if (lot.on !== undefined)
			writeStack({ lotFolder, record: { schema: STACK_SCHEMA, parent: lot.on } })
		if (lot.damaged === 'stack') writeFileSync(join(lotFolder, STACK_FILE), '{')
		if (lot.damaged === 'identity') rmSync(join(lotFolder, STORE_FILES.identity))
		if (lot.rewritten !== undefined) rewriteBase({ lotFolder, base: lot.rewritten.base })
		return lotFolder
	})
	return folders[0] ?? ''
}

function rewriteBase(params: { lotFolder: string; base: unknown }): void {
	const { lotFolder } = params
	const name = STORE_FILES.identity
	const identity = JSON.parse(readFileSync(join(lotFolder, name), 'utf8')) as object
	replaceRecord({
		folder: lotFolder,
		name,
		text: JSON.stringify({ ...identity, base: params.base }),
	})
}

/** What `run` answers; what it threw, for the assertion to show, when it throws. */
function asserted(run: () => RecordedBase): RecordedBase | { threw: string } {
	try {
		return run()
	} catch (error) {
		return { threw: String(error) }
	}
}

function unnamedText(params: { lot: string; ref: string }): string {
	const { lot, ref } = params
	return `lot base unread: the record of ${lot} names no branch to land on (it was started at ${ref}): stop it (dialecte lot stop ${lot} --reason "<why>"), start it again with a brief that names a new branch (dialecte lot start <brief.json> --from ${lot}), and bring its commits over by hand`
}

function unreadText(params: { lot: string; reason: string }): string {
	return `lot base unread: the records of ${params.lot} do not read (${params.reason}): repair them by hand`
}

const IDENTITY_REASON = 'identity.json is missing or does not read as a lot identity'
const STACK_REASON = 'stack.json does not read as a stack record'
const CYCLE_REASON = 'stack.json names a lot already on the stack'

describe('recordedBaseOf', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; lots: RecordedLot[]; expected: RecordedBase }>([
		{
			name: 'a record naming its branch → that branch and its cut, whatever its ref',
			lots: [{ name: LOT, base: { ref: 'abc1234', commit: CUT, branch: 'trunk' } }],
			expected: { branch: 'trunk', commit: CUT },
		},
		{
			name: 'an older record cut from main → main',
			lots: [{ name: LOT, base: { ref: 'main', commit: CUT } }],
			expected: { branch: 'main', commit: CUT },
		},
		{
			name: 'an older record cut from master → master',
			lots: [{ name: LOT, base: { ref: 'master', commit: CUT } }],
			expected: { branch: 'master', commit: CUT },
		},
		{
			name: "an older record cut from origin's main → main",
			lots: [{ name: LOT, base: { ref: 'origin/main', commit: CUT } }],
			expected: { branch: 'main', commit: CUT },
		},
		{
			name: "an older record cut from origin's master → master",
			lots: [{ name: LOT, base: { ref: 'origin/master', commit: CUT } }],
			expected: { branch: 'master', commit: CUT },
		},
		{
			name: 'an older record at a short commit → unread, the way out named',
			lots: [{ name: LOT, base: { ref: 'abc1234', commit: CUT } }],
			expected: { refusal: unnamedText({ lot: LOT, ref: 'abc1234' }) },
		},
		{
			name: 'an older record naming another branch → not believed, unread',
			lots: [{ name: LOT, base: { ref: 'feat/other', commit: CUT } }],
			expected: { refusal: unnamedText({ lot: LOT, ref: 'feat/other' }) },
		},
		{
			name: 'a stacked record naming its branch → its own, the parent not read',
			lots: [
				{
					name: LOT,
					base: { ref: 'feat/parent', commit: CUT, branch: 'trunk' },
					on: PARENT,
				},
				{ name: PARENT, base: { ref: 'abc1234', commit: PARENT_CUT } },
			],
			expected: { branch: 'trunk', commit: CUT },
		},
		{
			name: 'a record naming its branch beside a damaged stack record → its branch',
			lots: [
				{ name: LOT, base: { ref: 'abc1234', commit: CUT, branch: 'trunk' }, damaged: 'stack' },
			],
			expected: { branch: 'trunk', commit: CUT },
		},
		{
			name: "an older stacked record → its parent's branch and its own cut",
			lots: [
				{ name: LOT, base: { ref: 'feat/parent', commit: CUT }, on: PARENT },
				{ name: PARENT, base: { ref: 'abc1234', commit: PARENT_CUT, branch: 'trunk' } },
			],
			expected: { branch: 'trunk', commit: CUT },
		},
		{
			name: "an older stacked record whose ref reads main → still its parent's branch",
			lots: [
				{ name: LOT, base: { ref: 'main', commit: CUT }, on: PARENT },
				{ name: PARENT, base: { ref: 'abc1234', commit: PARENT_CUT, branch: 'trunk' } },
			],
			expected: { branch: 'trunk', commit: CUT },
		},
		{
			name: 'an older stack two deep → the branch of the lot at its foot',
			lots: [
				{ name: LOT, base: { ref: 'feat/parent', commit: CUT }, on: PARENT },
				{ name: PARENT, base: { ref: 'feat/root', commit: PARENT_CUT }, on: ROOT },
				{ name: ROOT, base: { ref: 'master', commit: ROOT_CUT } },
			],
			expected: { branch: 'master', commit: CUT },
		},
		{
			name: 'an older stack two deep on a record that names no branch → unread, that lot named',
			lots: [
				{ name: LOT, base: { ref: 'feat/parent', commit: CUT }, on: PARENT },
				{ name: PARENT, base: { ref: 'feat/root', commit: PARENT_CUT }, on: ROOT },
				{ name: ROOT, base: { ref: 'abc1234', commit: ROOT_CUT } },
			],
			expected: { refusal: unnamedText({ lot: ROOT, ref: 'abc1234' }) },
		},
		{
			name: 'an identity that does not read → unread, to repair by hand',
			lots: [{ name: LOT, base: { ref: 'main', commit: CUT }, damaged: 'identity' }],
			expected: { refusal: unreadText({ lot: LOT, reason: IDENTITY_REASON }) },
		},
		{
			name: 'an older record cut from main beside a damaged stack record → unread, never main',
			lots: [{ name: LOT, base: { ref: 'main', commit: CUT }, damaged: 'stack' }],
			expected: { refusal: unreadText({ lot: LOT, reason: STACK_REASON }) },
		},
		{
			name: 'an older stacked record whose parent identity does not read → unread, the parent named',
			lots: [
				{ name: LOT, base: { ref: 'feat/parent', commit: CUT }, on: PARENT },
				{ name: PARENT, base: { ref: 'main', commit: PARENT_CUT }, damaged: 'identity' },
			],
			expected: { refusal: unreadText({ lot: PARENT, reason: IDENTITY_REASON }) },
		},
		{
			name: "an older stacked record whose parent's stack record is damaged → unread, the parent named",
			lots: [
				{ name: LOT, base: { ref: 'feat/parent', commit: CUT }, on: PARENT },
				{ name: PARENT, base: { ref: 'main', commit: PARENT_CUT }, damaged: 'stack' },
			],
			expected: { refusal: unreadText({ lot: PARENT, reason: STACK_REASON }) },
		},
		{
			name: 'an older record whose stack record names itself → unread',
			lots: [{ name: LOT, base: { ref: 'feat/parent', commit: CUT }, on: LOT }],
			expected: { refusal: unreadText({ lot: LOT, reason: CYCLE_REASON }) },
		},
		{
			name: 'an older stack of two lots naming each other → unread, the lot closing the cycle named',
			lots: [
				{ name: LOT, base: { ref: 'feat/parent', commit: CUT }, on: PARENT },
				{ name: PARENT, base: { ref: 'feat/lot', commit: PARENT_CUT }, on: LOT },
			],
			expected: { refusal: unreadText({ lot: PARENT, reason: CYCLE_REASON }) },
		},
		{
			name: 'an older stack whose cycle does not hold the lot asked about → unread, the lot closing the cycle named',
			lots: [
				{ name: LOT, base: { ref: 'feat/parent', commit: CUT }, on: PARENT },
				{ name: PARENT, base: { ref: 'feat/root', commit: PARENT_CUT }, on: ROOT },
				{ name: ROOT, base: { ref: 'feat/parent', commit: ROOT_CUT }, on: PARENT },
			],
			expected: { refusal: unreadText({ lot: ROOT, reason: CYCLE_REASON }) },
		},
		{
			name: 'a record with no base → unread, to repair by hand',
			lots: [{ name: LOT, base: { ref: 'main', commit: CUT }, rewritten: { base: undefined } }],
			expected: { refusal: unreadText({ lot: LOT, reason: IDENTITY_REASON }) },
		},
		{
			name: 'a record whose branch is a number → unread, to repair by hand',
			lots: [
				{
					name: LOT,
					base: { ref: 'main', commit: CUT },
					rewritten: { base: { ref: 'main', commit: CUT, branch: 7 } },
				},
			],
			expected: { refusal: unreadText({ lot: LOT, reason: IDENTITY_REASON }) },
		},
		{
			name: 'a record whose branch is empty → unread, to repair by hand',
			lots: [{ name: LOT, base: { ref: 'main', commit: CUT, branch: '' } }],
			expected: { refusal: unreadText({ lot: LOT, reason: IDENTITY_REASON }) },
		},
	])('$name', ({ lots, expected }) => {
		const lotFolder = askedFolderOf(lots)

		const answer = asserted(() => recordedBaseOf({ lotFolder }))

		expect(answer).toStrictEqual(expected)
	})
})
