/**
 * The path operands of a refused session's runnable line (SGN-1): a path typed from a subfolder is resolved there and
 * printed relative to the main checkout the line starts in, for `lot verify`, `lot design --approve`, `lot risk` and
 * `lot scope --add`.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { join, relative } from 'node:path'

import { design, designLot, saveVerdict } from '../../test/design-workspace.ts'
import { landingLotOf } from '../../test/landing-lot.ts'
import { startRealLot } from '../../test/lot-handover-workspace.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { derivedLineOf, writeRiskLines } from '../../test/risk-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Call = {
	cwd: string
	argv: string[]
	/** The line a person runs from the main checkout. */
	line: string
	/** The record a signature would be written to. */
	record: string
}

type Row = { verb: string; command?: string; callOf: () => Call }

/** `lot verify` of a lot folder typed relative to a subfolder. */
function verifyCall(): Call {
	const lot = landingLotOf()
	const snapshot = runLot({ cwd: lot.worktree, argv: ['snapshot', lot.name, '--round', '1'] })
	if (snapshot.exitCode !== 0) throw new Error(snapshot.output)
	const main = realpathSync(lot.workspace.repository)
	const cwd = join(main, 'check notes')
	mkdirSync(cwd)
	const folder = relative(cwd, realpathSync(lot.lotFolder))
	return {
		cwd,
		argv: ['verify', folder, '--by', 'claude', '--note', 'late fixes checked'],
		line: `cd ${main} && npx --no-install dialecte lot verify .git/dialecte-lots/${lot.name} --by <person> --note 'late fixes checked'`,
		record: join(lot.lotFolder, 'verify.jsonl'),
	}
}

/** `lot design --approve` with a `--verdict` file typed relative to its folder. */
function designCall(): Call {
	const lot = designLot({ declared: true })
	const recorded = design({ lot, words: ['--from', lot.designFile] })
	if (recorded.exitCode !== 0) throw new Error(recorded.output)
	const main = realpathSync(lot.cwd)
	const cwd = join(main, 'review notes')
	mkdirSync(cwd)
	saveVerdict({ designFile: lot.designFile, folder: cwd, name: 'verdict.md' })
	return {
		cwd,
		argv: ['design', lot.name, '--approve', '--by', 'claude', '--verdict', 'verdict.md'],
		line: `cd ${main} && npx --no-install dialecte lot design ${lot.name} --approve --by <person> --verdict 'review notes/verdict.md'`,
		record: join(lot.lotFolder, 'design.jsonl'),
	}
}

/** `lot risk` below the class of a lot folder typed relative to a subfolder. */
function riskCall(): Call {
	const lot = createStationLot()
	writeRiskLines({ folder: lot.lotFolder, lines: [derivedLineOf({ class: 'high', reasons: [] })] })
	const main = realpathSync(lot.workspace.repository)
	const cwd = join(main, 'risk notes')
	mkdirSync(cwd)
	const folder = relative(cwd, realpathSync(lot.lotFolder))
	const flags = ['--effort', 'low', '--class', 'high']
	return {
		cwd,
		argv: ['risk', folder, ...flags, '--by', 'claude', '--reason', 'late fixes checked'],
		line: `cd ${main} && npx --no-install dialecte lot risk .git/dialecte-lots/${lot.name} --effort low --class high --by <person> --reason 'late fixes checked'`,
		record: join(lot.lotFolder, 'risk.jsonl'),
	}
}

/** `lot scope --add` of a lot folder typed relative to a subfolder; the added path is a repository entry. */
function scopeCall(): Call {
	const lot = startRealLot()
	const main = realpathSync(lot.start.repository)
	const cwd = join(main, 'scope notes')
	mkdirSync(cwd)
	const folder = relative(cwd, realpathSync(lot.lotFolder))
	const flags = ['--add', 'docs/notes.md']
	return {
		cwd,
		argv: ['scope', folder, ...flags, '--by', 'claude', '--reason', 'late fixes checked'],
		line: `cd ${main} && npx --no-install dialecte lot scope .git/dialecte-lots/${lot.lotName} --add docs/notes.md --by <person> --reason 'late fixes checked'`,
		record: join(lot.lotFolder, 'scope-changes.jsonl'),
	}
}

/** `lot risk` below the class of a folder of a subfolder, typed there by its bare name. */
function bareNameCall(): Call {
	const lot = createStationLot()
	const main = realpathSync(lot.workspace.repository)
	const cwd = join(main, 'sub')
	mkdirSync(join(cwd, 'lot-a'), { recursive: true })
	const flags = ['--effort', 'low', '--class', 'high']
	return {
		cwd,
		argv: ['risk', 'lot-a', ...flags, '--by', 'claude', '--reason', 'late fixes checked'],
		line: `cd ${main} && npx --no-install dialecte lot risk sub/lot-a --effort low --class high --by <person> --reason 'late fixes checked'`,
		record: join(cwd, 'lot-a', 'risk.jsonl'),
	}
}

const ROWS: Row[] = [
	{ verb: 'verify', callOf: verifyCall },
	{ verb: 'design', callOf: designCall },
	{ verb: 'risk', callOf: riskCall },
	{ verb: 'scope', callOf: scopeCall },
	{ verb: 'risk, a lot folder by its bare name', command: 'risk', callOf: bareNameCall },
]

/** The signers a record file names; none without the file. */
function signersIn(record: string): string[] {
	if (!existsSync(record)) return []
	return readFileSync(record, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((text) => (JSON.parse(text) as { by?: string }).by)
		.filter((by) => by === 'claude')
		.map(String)
}

describe('the runnable line of a refused session', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)(
		'lot $verb from a subfolder -> the typed path printed relative to main',
		({ verb, command = verb, callOf }) => {
			const call = callOf()

			const result = runLot({ cwd: call.cwd, argv: call.argv })

			expect({
				exitCode: result.exitCode,
				output: result.output,
				signers: signersIn(call.record),
			}).toEqual({
				exitCode: 2,
				output: `lot ${command}: refused: --by claude is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: ${call.line}`,
				signers: [],
			})
		},
	)
})
