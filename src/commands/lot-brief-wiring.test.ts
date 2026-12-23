/**
 * `dialecte lot brief` and the wiring sites table (WIR-1 D4, rows 5.1-5.3): a new brief never leaves a step site
 * unbound that the stored brief binds (refused, every site named); a site the stored brief already leaves unbound is
 * a note and the brief is written; the table read is the last recorded design's, else the plan copy.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { PLAN_HEADING, PLAN_WITHOUT_WIRING_TEXT } from '../../test/brief-workspace.constants.ts'
import { createBriefWorkspace, writeStoreLot } from '../../test/brief-workspace.ts'
import { headOf } from '../../test/handover-store-scenario.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { wiringPlanOf, wiringRowOf, wiringSectionOf } from '../../test/wiring-fixtures.ts'
import { appendDesignLine, designHashOf, writeDesignCopy } from '../lib/design/design-records.ts'
import { replaceWhole } from '../lib/store/publish.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LOT = '0001-repo-wiring'
const FIRST = 'subscribe'
const SECOND = 'unsubscribe'
const SITES = [FIRST, SECOND]
const HEADING = 'Wiring sites'
const NAMES = [...SITES, HEADING]

/** The plan's table rows of both sites, bound by step 1. */
const BOTH_ROWS = wiringPlanOf({
	sections: wiringSectionOf({
		rows: [
			wiringRowOf(),
			wiringRowOf({ site: `\`${SECOND}\``, file: `\`src/dataflow/${SECOND}.ts\`` }),
		],
	}),
})

/** The plan whose table holds the first site only: the second one is an `out` row. */
const FIRST_ROW_ONLY = wiringPlanOf({
	sections: wiringSectionOf({
		rows: [
			wiringRowOf(),
			wiringRowOf({
				site: `\`${SECOND}\``,
				file: `\`src/dataflow/${SECOND}.ts\``,
				step: 'out',
				bound: '-',
				note: 'not part of this lot',
			}),
		],
	}),
})

/** A behaviour binding one site: its name in backticks, alone. */
function bindingOf(site: string): string {
	return `a call -> \`${site}\` does its one thing`
}

/** A behaviour binding no site. */
const UNBOUND_BEHAVIOUR = 'a call -> the data set is left as it is'

type Row = {
	name: string
	/** The lot's `plan.md` copy. */
	plan: string
	/** The designs recorded after the start, in order (none: the plan copy is the source). */
	designs: string[]
	stored: string[]
	next: string[]
	exitCode: number
	/** The sites the output names (whole words). */
	named: string[]
	/** The sites a `!` note line names. */
	noted: string[]
	written: boolean
}

/** The sites and the table heading the text names, as whole words. */
function sitesNamedIn(text: string): string[] {
	return NAMES.filter((name) => new RegExp(`\\b${name}\\b`).test(text))
}

describe('dialecte lot brief - the wiring sites', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<Row>([
		{
			name: '5.1 a new brief leaving two bound sites unbound -> refused naming both, nothing written',
			plan: BOTH_ROWS,
			designs: [],
			stored: [bindingOf(FIRST), bindingOf(SECOND)],
			next: [UNBOUND_BEHAVIOUR, 'a second call -> the data set is left alone'],
			exitCode: 1,
			named: SITES,
			noted: [],
			written: false,
		},
		{
			name: '5.2 a site unbound in the stored brief -> a note naming it, the brief written',
			plan: BOTH_ROWS,
			designs: [],
			stored: [UNBOUND_BEHAVIOUR, bindingOf(SECOND)],
			next: ['a call -> the data set is left as it was', bindingOf(SECOND)],
			exitCode: 0,
			named: [FIRST],
			noted: [FIRST],
			written: true,
		},
		{
			name: '5.3 a lot started without the table -> nothing read, the brief written',
			plan: PLAN_WITHOUT_WIRING_TEXT,
			designs: [],
			stored: [bindingOf(FIRST), bindingOf(SECOND)],
			next: [UNBOUND_BEHAVIOUR, 'a second call -> the data set is left alone'],
			exitCode: 0,
			named: [],
			noted: [],
			written: true,
		},
		{
			name: '5.3 a design recorded after the start -> its table binds, not the plan copy',
			plan: FIRST_ROW_ONLY,
			designs: [BOTH_ROWS],
			stored: [bindingOf(FIRST), bindingOf(SECOND)],
			next: [bindingOf(FIRST), UNBOUND_BEHAVIOUR],
			exitCode: 1,
			named: [SECOND],
			noted: [],
			written: false,
		},
	])('$name', (row) => {
		const workspace = createBriefWorkspace()
		writeFiles({
			root: workspace.repository,
			files: { [`src/dataflow/${SECOND}.ts`]: `export function ${SECOND}() {}\n` },
		})
		git({ root: workspace.repository, args: ['add', '-A'] })
		git({ root: workspace.repository, args: ['commit', '-q', '-m', 'chore: a second site'] })
		const lotFolder = writeStoreLot({
			workspace,
			name: LOT,
			scope: ['src/dataflow/'],
			feature: 'dataflow-subscribe',
			repository: workspace.repository,
			base: { ref: 'main', commit: headOf(workspace.repository) },
			brief: {
				steps: [{ title: 'subscribe one data set', spec: PLAN_HEADING, behaviours: row.stored }],
				lots: [{ paths: ['src/dataflow/'], message: 'feat(dataflow): subscribe a data set' }],
			},
		})
		replaceWhole({ path: join(lotFolder, 'plan.md'), text: row.plan })
		for (const design of row.designs) {
			const hash = designHashOf(Buffer.from(design))
			writeDesignCopy({ lotFolder, hash, text: design })
			appendDesignLine({
				lotFolder,
				line: {
					schema: 1,
					kind: 'recorded',
					at: '2026-12-22T10:00:00.000Z',
					file: '/plans/DESIGN.md',
					hash,
					from: 'file',
				},
			})
		}
		const briefFile = join(lotFolder, 'brief.json')
		const storedValue = JSON.parse(readFileSync(briefFile, 'utf8')) as {
			steps: { title: string; spec: string; behaviours: string[] }[]
		}
		const nextText = `${JSON.stringify(
			{ ...storedValue, steps: [{ ...storedValue.steps[0], behaviours: row.next }] },
			null,
			2,
		)}\n`
		const from = join(temporaryFolder('dialecte-new-brief-'), 'brief.json')
		writeFileSync(from, nextText)
		const storedText = readFileSync(briefFile, 'utf8')

		const result = runLot({
			cwd: workspace.repository,
			argv: ['brief', LOT, '--from', from, '--by', 'person-a', '--reason', 'reworded'],
		})

		const lines = result.output.split('\n')
		expect({
			exitCode: result.exitCode,
			named: sitesNamedIn(result.output),
			noted: sitesNamedIn(lines.filter((line) => line.startsWith('!')).join('\n')),
			written: readFileSync(briefFile, 'utf8') === nextText,
			untouched: readFileSync(briefFile, 'utf8') === storedText,
		}).toEqual({
			exitCode: row.exitCode,
			named: row.named,
			noted: row.noted,
			written: row.written,
			untouched: !row.written,
		})
	})
})
