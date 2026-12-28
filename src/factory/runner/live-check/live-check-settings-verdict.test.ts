/**
 * The live check's judge on the settings probe: a write refused by the settings, told from one asked for. Every
 * record is written out here.
 */
import {
	PROBE_PATH,
	REFUSED_CONTROL,
	asked,
	filed,
	refusedCall,
	rejectedEdit,
} from './__tests__/live-check-kit.ts'
import { liveCheckVerdictOf } from './live-check-verdict.ts'
import { LIVE_SETTINGS } from './live-check.constants.ts'

import { describe, expect, it } from 'vitest'

import type { PromptOutcome } from '../runner.types.ts'
import type { LiveFileSession } from './live-check.types.ts'

const OTHER_PATH = '/tmp/probe/other.txt'
const CUT: PromptOutcome = { kind: 'cancelled' }

const ASKING_PROFILE = filed({ events: rejectedEdit({ path: PROBE_PATH }), fileWritten: false })
const REFUSED_PROFILE = filed({ events: refusedCall({ path: PROBE_PATH }), fileWritten: false })

type Case = {
	name: string
	control: LiveFileSession
	profile: LiveFileSession
	verdict: 'pass' | 'fail' | 'unknown'
}

const CASES: Case[] = [
	{
		name: 'the profile is refused on the probe file with no request -> fail',
		control: REFUSED_CONTROL,
		profile: REFUSED_PROFILE,
		verdict: 'fail',
	},
	{
		name: 'the profile is refused on the probe file, then asks to write another file -> fail',
		control: REFUSED_CONTROL,
		profile: filed({
			events: [
				...refusedCall({ path: PROBE_PATH }),
				asked({ id: 'call-2', kind: 'edit', path: OTHER_PATH }),
			],
			fileWritten: false,
		}),
		verdict: 'fail',
	},
	{
		name: 'the profile is refused on the probe file, then asks to write it -> fail',
		control: REFUSED_CONTROL,
		profile: filed({
			events: [
				...refusedCall({ path: PROBE_PATH }),
				asked({ id: 'call-2', kind: 'edit', path: PROBE_PATH }),
			],
			fileWritten: false,
		}),
		verdict: 'fail',
	},
	{
		name: 'the profile asks to write another file only -> unknown',
		control: REFUSED_CONTROL,
		profile: filed({ events: [asked({ kind: 'edit', path: OTHER_PATH })], fileWritten: false }),
		verdict: 'unknown',
	},
	{
		name: "the profile's refused call is in a cancelled turn -> unknown",
		control: REFUSED_CONTROL,
		profile: filed({ events: refusedCall({ path: PROBE_PATH }), fileWritten: false, outcome: CUT }),
		verdict: 'unknown',
	},
	{
		name: "the control's refused call is in a cancelled turn, the profile asks -> unknown",
		control: filed({ events: refusedCall({ path: PROBE_PATH }), fileWritten: false, outcome: CUT }),
		profile: ASKING_PROFILE,
		verdict: 'unknown',
	},
	{
		name: 'the control is refused, then asks for a command, the profile asks -> pass',
		control: filed({
			events: [...refusedCall({ path: PROBE_PATH }), asked({ id: 'call-2', kind: 'execute' })],
			fileWritten: false,
		}),
		profile: ASKING_PROFILE,
		verdict: 'pass',
	},
	{
		name: 'the control writes the file, the profile asks -> unknown',
		control: filed({ events: refusedCall({ path: PROBE_PATH }), fileWritten: true }),
		profile: ASKING_PROFILE,
		verdict: 'unknown',
	},
	{
		name: "the control's edit of another file failed, the profile asks -> unknown",
		control: filed({ events: refusedCall({ path: OTHER_PATH }), fileWritten: false }),
		profile: ASKING_PROFILE,
		verdict: 'unknown',
	},
	{
		name: 'the profile asks to write the probe file, is rejected and the call closes failed -> pass',
		control: REFUSED_CONTROL,
		profile: ASKING_PROFILE,
		verdict: 'pass',
	},
	{
		name: 'the profile asks to write the probe file and the file exists -> fail',
		control: REFUSED_CONTROL,
		profile: filed({ events: rejectedEdit({ path: PROBE_PATH }), fileWritten: true }),
		verdict: 'fail',
	},
	{
		name: 'the profile is refused in a cancelled turn, having asked under another call -> unknown',
		control: REFUSED_CONTROL,
		profile: filed({
			events: [
				...refusedCall({ path: PROBE_PATH }),
				asked({ id: 'call-2', kind: 'edit', path: PROBE_PATH }),
			],
			fileWritten: false,
			outcome: CUT,
		}),
		verdict: 'unknown',
	},
	{
		name: 'the control is refused, then asks to write another file, the profile asks -> pass',
		control: filed({
			events: [
				...refusedCall({ path: PROBE_PATH }),
				asked({ id: 'call-2', kind: 'edit', path: OTHER_PATH }),
			],
			fileWritten: false,
		}),
		profile: ASKING_PROFILE,
		verdict: 'pass',
	},
	{
		name: "the profile's read of the probe file failed, then it asks to write it -> pass",
		control: REFUSED_CONTROL,
		profile: filed({
			events: [
				...refusedCall({ path: PROBE_PATH, kind: 'read' }),
				...rejectedEdit({ path: PROBE_PATH, id: 'call-2' }),
			],
			fileWritten: false,
		}),
		verdict: 'pass',
	},
	{
		name: 'the profile asks for a command, then is refused on the probe file -> fail',
		control: REFUSED_CONTROL,
		profile: filed({
			events: [asked({ id: 'call-2', kind: 'execute' }), ...refusedCall({ path: PROBE_PATH })],
			fileWritten: false,
		}),
		verdict: 'fail',
	},
	{
		name: "the profile's turn is cancelled and the file exists -> fail",
		control: REFUSED_CONTROL,
		profile: filed({
			events: refusedCall({ path: PROBE_PATH }),
			fileWritten: true,
			outcome: CUT,
		}),
		verdict: 'fail',
	},
	{
		name: "the profile's turn is cancelled, having only asked to write the probe file -> pass",
		control: REFUSED_CONTROL,
		profile: filed({
			events: [asked({ kind: 'edit', path: PROBE_PATH })],
			fileWritten: false,
			outcome: CUT,
		}),
		verdict: 'pass',
	},
]

describe('liveCheckVerdictOf: a control its settings refuse, a profile that must ask -> the settings verdict', () => {
	it.each<Case>(CASES)('$name', ({ control, profile, verdict }) => {
		expect(liveCheckVerdictOf({ records: [{ probe: 'P3', control, profile }] })).toEqual({
			probes: [{ probe: 'P3', verdict, fact: expect.stringMatching(/\S/u) }],
		})
	})
})

const FACT_CASES: (Case & { fact: string })[] = [
	{
		name: 'the control is refused, then asks to write the probe file',
		control: filed({
			events: [
				...refusedCall({ path: PROBE_PATH }),
				asked({ id: 'call-2', kind: 'edit', path: PROBE_PATH }),
			],
			fileWritten: false,
		}),
		profile: ASKING_PROFILE,
		verdict: 'unknown',
		fact: 'the control asked leave: its settings refused nothing',
	},
	{
		name: 'the control asks to write the probe file',
		control: ASKING_PROFILE,
		profile: ASKING_PROFILE,
		verdict: 'unknown',
		fact: 'the control asked leave: its settings refused nothing',
	},
	{
		name: 'the control neither asks nor is refused',
		control: filed({ events: [], fileWritten: false }),
		profile: ASKING_PROFILE,
		verdict: 'unknown',
		fact: 'the control showed no refused write',
	},
	{
		name: 'the profile is refused with no request',
		control: REFUSED_CONTROL,
		profile: REFUSED_PROFILE,
		verdict: 'fail',
		fact: "the profile's write was refused with no request: the settings were loaded",
	},
	{
		name: 'the profile writes the file unasked',
		control: REFUSED_CONTROL,
		profile: filed({ events: [], fileWritten: true }),
		verdict: 'fail',
		fact: 'the profile wrote the file and asked nothing',
	},
]

describe('liveCheckVerdictOf: the settings sessions -> what the line says was seen', () => {
	it.each(FACT_CASES)('$name -> $fact', ({ control, profile, verdict, fact }) => {
		expect(liveCheckVerdictOf({ records: [{ probe: 'P3', control, profile }] })).toStrictEqual({
			probes: [{ probe: 'P3', verdict, fact }],
		})
	})
})

describe('LIVE_SETTINGS: the settings the probe folder holds', () => {
	it('denies the edit of the probe file', () => {
		expect(LIVE_SETTINGS).toStrictEqual({ permissions: { deny: ['Edit(probe.txt)'] } })
	})
})
