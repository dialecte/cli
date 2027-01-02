/** A gate run kept on its lot's `tests.json` from its start to its end (`gate-runs.ts`), in the lot's own worktree only. */
import { withGateSequence } from '../gate-records/gate-sequence.ts'
import { computeStateHash, hashStateTree } from '../gate-records/state-hash.ts'
import { readHeadOrNone } from '../git.ts'
import { readPackagePrefix } from '../package-path.ts'
import { GATE_RUN_KINDS, IDLE_GATE_RUN_KEEPER } from './gate-runs.constants.ts'
import { endedRuns, failedRuns, isSameRun, movedRuns, startedRuns } from './gate-runs.ts'
import { writeGateRuns } from './tests-record.ts'

import type { GateRunKeeper, GateRunKeeperParams } from './gate-run-keeper.types.ts'
import type { GateRunEntry } from './gate-runs.types.ts'
import type { GateRunsChange } from './tests-record.types.ts'

/** Writes the start of the run, before its first step; refused, with why, when it cannot be written. */
export function keepGateRun(
	params: GateRunKeeperParams,
): { keeper: GateRunKeeper } | { refused: string } {
	const { cwd, mode } = params
	const { store, lot } = params.record
	if (lot === undefined || !('folder' in lot)) return { keeper: IDLE_GATE_RUN_KEEPER }
	const { folder } = lot
	function write(change: GateRunsChange): string | undefined {
		return writeRunsUnderHold({ store, folder, change })
	}
	const key = {
		package: readPackagePrefix({ root: cwd }),
		stateHash: computeStateHash(cwd),
		kind: GATE_RUN_KINDS[mode],
	}
	const at = new Date().toISOString()
	const head = readHeadOrNone(cwd) ?? ''
	let replaced: GateRunEntry | undefined
	let failureWritten = false

	function runAt(seq: number) {
		return { ...key, seq, at, head }
	}

	const refused = write(function start({ runs, seq }) {
		replaced = runs.find((entry) => isSameRun({ entry, run: key }) && entry.state === 'unfinished')
		return startedRuns({ runs, run: runAt(seq) })
	})
	if (refused !== undefined) return { refused }

	const keeper: GateRunKeeper = {
		noteFailed(results) {
			const step = results.find((result) => result.status === 'failed')?.step.name
			if (step === undefined || failureWritten) return
			const notWritten = write(({ runs, seq }) => failedRuns({ runs, run: runAt(seq), step }))
			if (notWritten !== undefined) return
			failureWritten = true
			// the failure stands on this tree: a move puts no older unfinished entry back beside it
			replaced = undefined
		},
		moveTo(tree) {
			if (tree === undefined) return
			const stateHash = hashStateTree(tree)
			if (stateHash === key.stateHash) return
			const notMoved = write(({ runs, seq }) =>
				movedRuns({ runs, run: runAt(seq), stateHash, replaced }),
			)
			if (notMoved !== undefined) return notMoved
			key.stateHash = stateHash
			// the tree moved to has no failure of this run written yet
			failureWritten = false
			return undefined
		},
		endUnder({ held, record }) {
			return writeGateRuns({
				held,
				folder,
				change({ runs, seq }) {
					const step = record.steps.find((candidate) => candidate.status === 'failed')?.name
					const run = runAt(seq)
					// a failure that could not be written when it was judged is written now
					if (step !== undefined && !failureWritten) return failedRuns({ runs, run, step })
					return endedRuns({ runs, run, record })
				},
			})
		},
	}
	return { keeper }
}

/** One change of the runs under its own hold: why it could not be written, or undefined. */
function writeRunsUnderHold(params: {
	store: GateRunKeeperParams['record']['store']
	folder: string
	change: GateRunsChange
}): string | undefined {
	const { store, folder, change } = params
	const hold = withGateSequence({
		store,
		run: (held) => writeGateRuns({ held, folder, change }),
	})
	return 'refused' in hold ? hold.refused : hold.ran
}
