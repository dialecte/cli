import { relayFolderOf, relaySocketRemovedOf } from '../relay/relay-folder.ts'
import { stationRefusalOf } from './station-refusal.ts'

import type { RelayAddress, RelaySocketHold } from '../relay/relay.types.ts'
import type { StationRunRefusal, RunnerDeps } from './station-run.types.ts'

/** The relay folder of a run, or the refusal: no relay on win32, or a folder that is not the user's alone. */
export function relayFolderForRunOf(params: {
	deps: RunnerDeps
}): { path: string } | StationRunRefusal {
	const { deps } = params
	if (deps.platform === 'win32') {
		return stationRefusalOf({
			refusal: 'relay-not-on-this-platform',
			values: { platform: deps.platform },
		})
	}
	return relayFolderOf({
		stateHome: deps.stateHome,
		...(deps.uid !== undefined && { uid: deps.uid }),
	})
}

/** The address of the run's socket once it is cleared, so the interrupt hook can unlink the socket. */
export function relaySocketHoldOf(): RelaySocketHold {
	let held: RelayAddress | undefined
	return {
		hold(address) {
			held = address
		},
		unlink() {
			if (held !== undefined) relaySocketRemovedOf({ address: held })
		},
	}
}
