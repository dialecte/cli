/**
 * The fixtures of the station settings pin cases: a lot on a machine of its own, its settings files, its two settings
 * records and what they hold. The caller restores the environment (`vi.unstubAllEnvs`).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { PERSONAL_RECORDS_FOLDER } from '../src/lib/settings-pin/settings-pin.constants.ts'
import { settingsPinOf } from '../src/lib/settings-pin/settings-pin.ts'
import { appendSettingsRecords } from '../src/lib/settings-pin/settings-record.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { configureMachine } from './forbidden-words-workspace.ts'
import { createStationLot, workplaceOf } from './lot-station-workspace.ts'

import type {
	SettingsPin,
	SettingsRecordEntry,
} from '../src/lib/settings-pin/settings-pin.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'

/** The time of every record these helpers append. */
export function recordedAt(): string {
	return '2026-01-01T00:00:00.000Z'
}

export function policyFileOf({ workspace }: Pick<StationLot, 'workspace'>): string {
	return join(workspace.repository, '.git', 'dialecte-policy.json')
}

/** A policy bounding the load budget at `max`: 8 is the one a lot is pinned under. */
export function policyBoundAt(max: number): string {
	return `{ "schema": 1, "bounds": { "load.budget": { "max": ${max} } } }\n`
}

/** A working lot, its worktree made, on a machine of the case's own. */
export function machineLot(params: { configHome?: 'unset'; simulated?: true } = {}) {
	const { simulated, configHome } = params
	const lot = createStationLot(simulated && { simulated, repositoryIsWorktree: true })
	const { userFile } = configureMachine({ configHome })
	workplaceOf({ lot })
	const configFile = join(dirname(userFile), 'config.yml')
	return { lot, userFile, configFile, policyFile: policyFileOf(lot) }
}

export function writeText(params: { file: string; text: string }): void {
	mkdirSync(dirname(params.file), { recursive: true })
	writeFileSync(params.file, params.text)
}

export function pinOf(lot: Pick<StationLot, 'worktree'>): SettingsPin {
	const read = settingsPinOf({ root: lot.worktree })
	if ('refused' in read) throw new Error(read.refused)
	return read
}

/** One record appended in each half, holding the settings as they are now. */
export function record(params: {
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'worktree' | 'workspace'>
	entry: SettingsRecordEntry
}): void {
	const { lot, entry } = params
	const { lotFolder, name, workspace } = lot
	const commonFolder = join(workspace.repository, '.git')
	const pin = pinOf(lot)
	appendSettingsRecords({ lotFolder, lot: name, commonFolder, at: recordedAt(), entry, pin })
}

/** A lot pinned as `lot start` leaves it, its personal settings and its policy written first. */
export function pinnedLot(params: { configHome?: 'unset' } = {}) {
	const machine = machineLot(params)
	writeText({ file: machine.configFile, text: 'schema: 1\nload:\n  budget: 4\n' })
	writeText({ file: machine.policyFile, text: policyBoundAt(8) })
	record({ lot: machine.lot, entry: { op: 'pin' } })
	return machine
}

export function editPolicy({ policyFile }: { policyFile: string }): void {
	writeText({ file: policyFile, text: policyBoundAt(9) })
}

/** A pinned lot whose policy then changed, its two records deleted when `unrecorded`. */
export function changedPolicyLot(params: { unrecorded?: true } = {}) {
	const machine = pinnedLot()
	editPolicy(machine)
	if (params.unrecorded) for (const file of Object.values(recordFiles(machine.lot))) rmSync(file)
	return machine
}

/** Writes the personal load budget: 12 is over the pinned policy's bound. */
export function budget(value: number) {
	return ({ configFile }: { configFile: string }) =>
		writeText({ file: configFile, text: `schema: 1\nload:\n  budget: ${value}\n` })
}

export function recordFiles({
	name,
	lotFolder,
	workspace,
}: Pick<StationLot, 'name' | 'lotFolder' | 'workspace'>) {
	const personal = join(workspace.repository, '.git', PERSONAL_RECORDS_FOLDER, `${name}.jsonl`)
	return { repository: join(lotFolder, STORE_FILES.settings), personal }
}

function textOf(file: string): string | undefined {
	return existsSync(file) ? readFileSync(file, 'utf8') : undefined
}

/** The text of each half, undefined without its file. */
export function textsOf(lot: Parameters<typeof recordFiles>[0]) {
	const files = recordFiles(lot)
	return { repository: textOf(files.repository), personal: textOf(files.personal) }
}

/** The lines of a half that read as JSON. */
function parsed(text = ''): Record<string, unknown>[] {
	const lines = text.split('\n').filter((line) => line.startsWith('{'))
	return lines.map((line) => JSON.parse(line) as Record<string, unknown>)
}

export function linesOf(lot: Parameters<typeof recordFiles>[0]) {
	const texts = textsOf(lot)
	return { repository: parsed(texts.repository), personal: parsed(texts.personal) }
}

export function opsOf(lot: Parameters<typeof recordFiles>[0]) {
	const { repository, personal } = linesOf(lot)
	return { repository: repository.map(({ op }) => op), personal: personal.map(({ op }) => op) }
}
