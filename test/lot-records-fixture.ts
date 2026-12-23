/** A scratch lot whose folder holds the files of a fixture of `test/fixtures/lot-records/`, and the records read from it. */
import { createHash } from 'node:crypto'
import {
	copyFileSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { readStoreEntries } from '../src/lib/handover/handover-store-read.ts'
import { readLotStateInput, registryOfLotFolder } from '../src/lib/store/lot-records.ts'
import { readStationRecords } from '../src/lib/store/station-records.ts'
import {
	LOT_RECORDS_FIXTURE,
	LOT_RECORDS_WORKTREE,
	ROUND_STATE_PATTERN,
} from './lot-records-fixture.constants.ts'
import { createStationLot } from './lot-station-workspace.ts'

import type { StationRecords } from '../src/lib/store/next-station.types.ts'
import type { LotRecordsFixture } from './lot-records-fixture.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'

/**
 * A lot of a scratch store whose folder holds the fixture's files (a published file is read-only, so each is replaced),
 * a `round-<n>/` folder beside each `round-<n>.state` (git keeps no empty folder), and an identity that names the
 * worktree the fixture's check events name, the effort given and the hash of the fixture's brief.
 */
export function lotOfFixture(params: {
	fixture: LotRecordsFixture
	effort: 'low' | 'medium' | 'high'
}): StationLot {
	const lot = createStationLot()
	const source = join(LOT_RECORDS_FIXTURE, params.fixture)
	for (const file of readdirSync(source)) {
		const target = join(lot.lotFolder, file)
		rmSync(target, { force: true })
		copyFileSync(join(source, file), target)
		const round = ROUND_STATE_PATTERN.exec(file)?.[1]
		if (round !== undefined) mkdirSync(join(lot.lotFolder, `round-${round}`), { recursive: true })
	}
	const identityFile = join(lot.lotFolder, 'identity.json')
	const identity = JSON.parse(readFileSync(identityFile, 'utf8')) as Record<string, unknown>
	rmSync(identityFile, { force: true })
	writeFileSync(
		identityFile,
		`${JSON.stringify({
			...identity,
			// the hash `lot start` records: the sha256 of the brief bytes the folder holds
			briefHash: createHash('sha256')
				.update(readFileSync(join(lot.lotFolder, 'brief.json')))
				.digest('hex'),
			worktree: LOT_RECORDS_WORKTREE,
			effort: { level: params.effort, source: 'brief' },
		})}\n`,
	)
	return lot
}

/** The records of the lot, read the way `lot status` reads them. */
export function recordsOf(params: { lot: StationLot }): StationRecords {
	const lotFolder = realpathSync(params.lot.lotFolder)
	const registry = registryOfLotFolder(lotFolder)
	const input = readLotStateInput({ lotFolder, registry, entries: readStoreEntries(registry) })
	if (input === undefined) throw new Error('the lot of the case does not read')
	return readStationRecords({ lotFolder, input })
}
