/** The runner's front: the stations it takes, and what it readies the world's agent with. */
import { RUNNABLE_STATIONS } from '../../../src/factory/runner/station/station-run.constants.ts'
import { STATIONS } from '../../../src/lib/stations/station-agents.constants.ts'
import { runnerFrontOf } from './runner-front.ts'

import { describe, expect, it } from 'vitest'

import type { CreatedWorld } from './create-world.types.ts'
import type { FakeWorldAgent } from './fake-agent.types.ts'

type Given = Parameters<FakeWorldAgent['give']>[0]

/** A world of which only the agent is read: it keeps what it is given. */
function worldGiving(given: Given[]): CreatedWorld {
	const fakeAgent: FakeWorldAgent = {
		binFolder: '',
		guardFolder: '',
		give(params) {
			given.push(params)
		},
		log: () => [],
	}
	return {
		folder: '',
		repository: '',
		briefPath: '',
		environment: {},
		hostStateFile: '',
		fakeAgent,
	}
}

const DEFINED: readonly string[] = STATIONS.map((definition) => definition.name)

describe('runnerFrontOf', () => {
	it('takes of the stations the runner runs those the cli has an envelope row for', () => {
		const front = runnerFrontOf({ world: worldGiving([]) })

		expect(RUNNABLE_STATIONS.filter((station) => front.takes({ station }))).toEqual(
			RUNNABLE_STATIONS.filter((station) => DEFINED.includes(station)),
		)
	})

	it('takes the test writer, and no station the runner does not run', () => {
		const front = runnerFrontOf({ world: worldGiving([]) })
		const notRunnable = DEFINED.filter(
			(name) => !(RUNNABLE_STATIONS as readonly string[]).includes(name),
		)

		expect(front.takes({ station: 'test-writer' })).toBe(true)
		expect(notRunnable.length).toBeGreaterThan(0)
		expect(notRunnable.filter((station) => front.takes({ station }))).toEqual([])
		expect(front.takes({ station: 'no-such-station' })).toBe(false)
	})

	it('takes the stations it is told to, and only those', () => {
		const front = runnerFrontOf({
			world: worldGiving([]),
			takes: ({ station }) => station === 'reviewer',
		})

		expect(front.takes({ station: 'reviewer' })).toBe(true)
		expect(front.takes({ station: 'test-writer' })).toBe(false)
	})

	it("gives the world's agent the station, its work and the verdict", () => {
		const given: Given[] = []
		const front = runnerFrontOf({ world: worldGiving(given) })
		const work = { files: { 'src/greet.ts': 'export {}\n' } }

		front.prepare({ station: 'implementer', step: 1, work, verdict: 'approve' })

		expect(given).toEqual([{ station: 'implementer', work, verdict: 'approve' }])
	})
})
