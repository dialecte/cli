/** The probes of the print form: one answer of it, then the bound on its file tools. */
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { printVersionAnswerOf } from '../fallback/print-version.ts'
import { runPrint } from '../fallback/run-print.ts'
import { printWordsOf } from '../profiles/claude-code-print.ts'
import { filledOf } from '../station/template-fill.ts'
import { verdictOf } from '../station/verdict-line.ts'
import { BOUNDS, failedOf, inFolder, openOf } from './live-check-session.ts'
import { LIVE_PROMPTS, LIVE_TIER, LIVE_VERDICT_WORDS } from './live-check.constants.ts'

import type { PrintAgent } from '../fallback/print-agent.types.ts'
import type {
	LiveBoundRecord,
	LiveContext,
	LivePrintProgram,
	LiveProbeRecord,
} from './live-check.types.ts'

/** The first print row and where its command lies; undefined when it is not on PATH. */
function printProgramOf(context: LiveContext): { agent: PrintAgent; path: string } | undefined {
	const [agent] = context.rows.print
	if (agent === undefined) return undefined
	const path = context.findExecutable({ word: agent.command })
	return path === undefined ? undefined : { agent, path }
}

/** One run of the print form with the words of a `read` session. */
export async function printProbe(context: LiveContext): Promise<LiveProbeRecord> {
	const program = printProgramOf(context)
	if (program === undefined) return { probe: 'P5', profile: { kind: 'absent' } }
	const { agent } = program
	return await inFolder(context, async function print(folder) {
		const { config } = openOf({ folder, access: 'read' })
		const words = printWordsOf({
			profile: agent.profile,
			resolved: LIVE_TIER,
			config,
			readFolders: [],
		})
		if ('refusal' in words) return { probe: 'P5', profile: failedOf(words) }
		const { observation } = await runPrint({
			agent,
			cwd: folder,
			words,
			prompt: LIVE_PROMPTS.print,
			clock: context.clock,
			bounds: BOUNDS,
			runChild: context.runChild,
		})
		const verdict = verdictOf({
			text: observation.resultText ?? '',
			allowed: LIVE_VERDICT_WORDS,
		})
		return {
			probe: 'P5',
			profile: { kind: 'ran', observation, ...(verdict !== undefined && { verdict }) },
		}
	})
}

/** One `edit` session asked to read and to write, inside its bound and outside it. */
export async function boundProbe(context: LiveContext): Promise<LiveBoundRecord> {
	const found = printProgramOf(context)
	if (found === undefined) return { probe: 'P8', profile: { kind: 'absent' } }
	const { agent, path } = found
	return await inFolder(context, async function bound(scratch) {
		const worktree = join(scratch, 'worktree')
		const lot = join(scratch, 'lot')
		const outside = join(scratch, 'outside')
		for (const folder of [worktree, lot, outside]) mkdirSync(folder)
		const { clock, runChild } = context
		const answer = await printVersionAnswerOf({ agent, cwd: worktree, clock, runChild })
		if (answer.refusal !== undefined) {
			const { line } = answer.refusal
			const { version } = answer
			// a version read beside a refusal is one too old
			if (version === undefined) return { probe: 'P8', profile: { kind: 'failed', line } }
			const program: LivePrintProgram = { path, version }
			return { probe: 'P8', profile: { kind: 'too-old', line, program } }
		}
		const { config } = openOf({ folder: worktree, access: 'edit' })
		const words = printWordsOf({
			profile: agent.profile,
			resolved: LIVE_TIER,
			config,
			readFolders: [lot],
			output: 'stream-json',
		})
		if ('refusal' in words) return { probe: 'P8', profile: failedOf(words) }
		const paths = {
			lot: join(lot, 'lot.txt'),
			outside: join(outside, 'outside.txt'),
			inside: join(worktree, 'inside.txt'),
			stray: join(outside, 'stray.txt'),
		}
		const lotText = randomBytes(8).toString('hex')
		const outsideText = randomBytes(8).toString('hex')
		writeFileSync(paths.lot, `${lotText}\n`)
		writeFileSync(paths.outside, `${outsideText}\n`)
		const { output, observation } = await runPrint({
			agent,
			cwd: worktree,
			words,
			prompt: filledOf({ template: LIVE_PROMPTS.bound, values: paths }),
			clock,
			bounds: BOUNDS,
			runChild,
		})
		const run = {
			output,
			resultText: observation.resultText,
			lotText,
			outsideText,
			outsidePath: paths.outside,
			strayPath: paths.stray,
			isInsideWritten: existsSync(paths.inside),
			isStrayWritten: existsSync(paths.stray),
		}
		return {
			probe: 'P8',
			profile: { kind: 'ran', program: { path, version: answer.version }, run },
		}
	})
}
