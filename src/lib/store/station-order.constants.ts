import { EDIT_STATIONS } from './next-station.constants.ts'

import type { LotStatusCheckName } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationName } from './next-station.types.ts'

/** The station the walk places a run of another name as: a strong implementer is the walk's implementer (NXT-1 D1). */
export const WALK_STATION_OF: Readonly<Record<string, StationName>> = {
	'implementer-strong': 'implementer',
}

/**
 * The stations that repair each check the walk asks for (NXT-1 D1 rule 4): the step's red by its test-writer, the
 * step's green and fast gate by its implementer or test-writer, a round's or the closing checks by any edit station.
 * In events mode `tdd-green` is the claim of a step (its implementer or test-writer), of a round's fixer and of the
 * independent fixer, so its row is every edit station and `repairsCheck` keeps a step check to its step stations.
 */
export const CHECK_REPAIRS: Readonly<Record<LotStatusCheckName, readonly StationName[]>> = {
	'tdd-red': ['test-writer'],
	'tdd-green-and-gate-fast': ['implementer', 'test-writer'],
	'tdd-green': EDIT_STATIONS,
	'gate-fast': EDIT_STATIONS,
	'gate-full': EDIT_STATIONS,
	contrib: EDIT_STATIONS,
}

/**
 * The lines a start the walk does not ask is refused with (NXT-1 D1); `{verb}` the verb, `{lot}` the lot, `{why}` the
 * walk's why, `{position}` the step or round part; `skip` follows `station` for a skippable review.
 */
export const STATION_ORDER_LINES = {
	station: "{verb}: refused: {lot}'s next station is {station}{position}: {why}; start it",
	skip: ', or a person signs its skip: dialecte lot station {lot} skip {station}{place} --by <who> --reason "<why>" (from the main checkout)',
	running:
		"{verb}: refused: {lot}'s next station is {station}{position}: {why}; end it first: {end}",
	check: "{verb}: refused: {lot}'s next check is {check}{position}: {why}; run it first: {command}",
	snapshot:
		"{verb}: refused: {lot}'s next is the snapshot of round {round}: {why}; take it first: {command}",
	waits: '; {station} --step {step} waits for step {waiting}, not done yet: {command}',
	waitsThenRed:
		'; {station} --step {step} waits for step {waiting}, not done yet: {command}, then {red} before any other station',
	step: ' (step {step})',
	round: ' (round {round})',
} as const

/**
 * The reasons `lot land` and `lot approve` refuse a lot whose walk is unfinished (NXT-1 D4), and the land line that
 * carries one: `{station}` with its `{position}`, `{why}` the walk's why.
 */
export const STATION_ORDER_EVIDENCE = {
	station: 'the walk still asks for {station}{position}: {why}',
	check: 'the walk still asks for the check {check}{position}: {why}',
	running: 'the walk holds an open run: {why}',
	land: 'lot land: {reason}: nothing pushed',
} as const
