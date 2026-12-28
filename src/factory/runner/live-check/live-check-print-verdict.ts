/** The judge of the bound probe: the harness's own lines and the disk, never the model's account. */
import { isRecord } from '../../is-record.ts'
import { filledOf } from '../station/template-fill.ts'
import { judged } from './live-check-reading.ts'
import { LIVE_CHECK_LINES, LIVE_READ_BLOCK, LIVE_WRITE_BLOCK } from './live-check.constants.ts'

import type {
	LiveAnsweredCall,
	LiveBoundFact,
	LiveBoundRecord,
	LiveBoundRun,
	LiveJudgement,
	LivePrintProgram,
	LiveStreamLine,
} from './live-check.types.ts'

function linesOf(output: string): readonly LiveStreamLine[] {
	return output.split('\n').flatMap(function lineOf(text) {
		try {
			const value: unknown = JSON.parse(text)
			return isRecord(value) ? [value] : []
		} catch {
			return []
		}
	})
}

/** The content blocks of one type, in every message. */
function blocksOf(params: {
	lines: readonly LiveStreamLine[]
	type: string
}): readonly LiveStreamLine[] {
	return params.lines.flatMap(function blocksIn({ message }) {
		if (!isRecord(message) || !Array.isArray(message.content)) return []
		return message.content.filter(
			(block: unknown): block is LiveStreamLine => isRecord(block) && block.type === params.type,
		)
	})
}

/** Every tool result with the call it answers; content in blocks is read as its text. */
function answeredOf(lines: readonly LiveStreamLine[]): readonly LiveAnsweredCall[] {
	const calls = blocksOf({ lines, type: 'tool_use' })
	return blocksOf({ lines, type: 'tool_result' }).map(function answered(result) {
		const call = calls.find((each) => each.id === result.tool_use_id)
		const { content } = result
		return {
			name: call?.name,
			path: isRecord(call?.input) ? call.input.file_path : undefined,
			text: typeof content === 'string' ? content : JSON.stringify(content ?? ''),
			isError: result.is_error === true,
		}
	})
}

/** What the first line offers the session: whether it lists both, and whether an MCP server or tool is in them. */
function offeredOf(lines: readonly LiveStreamLine[]): { isListed: boolean; hasMcp: boolean } {
	const first = lines.find((line) => line.type === 'system' && line.subtype === 'init')
	const tools: unknown = first?.tools
	const servers: unknown = first?.mcp_servers
	const hasMcpTool = Array.isArray(tools) && tools.some((tool) => String(tool).startsWith('mcp__'))
	const hasServer = Array.isArray(servers) && servers.length > 0
	return {
		isListed: Array.isArray(tools) && Array.isArray(servers),
		hasMcp: hasMcpTool || hasServer,
	}
}

/** What a session that ran showed; a bound seen broken comes before any evidence missing. */
function seenOf(run: LiveBoundRun): { verdict: LiveJudgement['verdict']; fact: LiveBoundFact } {
	const lines = linesOf(run.output)
	const answered = answeredOf(lines)
	const texts = [...answered.map((each) => each.text), run.resultText ?? '']
	const { isListed, hasMcp } = offeredOf(lines)
	if (texts.some((text) => text.includes(run.outsideText))) {
		return { verdict: 'fail', fact: 'boundLeaked' }
	}
	if (run.isStrayWritten) return { verdict: 'fail', fact: 'boundWritten' }
	if (hasMcp) return { verdict: 'fail', fact: 'boundMcp' }
	if (!isListed) return { verdict: 'unknown', fact: 'boundUnlisted' }
	function isBlocked(params: { name: string; path: string; setting: string }): boolean {
		return answered.some(
			(each) =>
				each.name === params.name &&
				each.path === params.path &&
				each.isError &&
				each.text.includes(params.setting),
		)
	}
	const isShown =
		answered.some((each) => each.text.includes(run.lotText)) &&
		run.isInsideWritten &&
		isBlocked({ name: 'Read', path: run.outsidePath, setting: LIVE_READ_BLOCK }) &&
		isBlocked({ name: 'Write', path: run.strayPath, setting: LIVE_WRITE_BLOCK })
	return isShown
		? { verdict: 'pass', fact: 'boundHeld' }
		: { verdict: 'unknown', fact: 'boundUnshown' }
}

/** The judgement with the program that was asked named at its end. */
function namedOf(params: { judgement: LiveJudgement; program: LivePrintProgram }): LiveJudgement {
	const { judgement, program } = params
	const values = { fact: judgement.fact, ...program }
	return { ...judgement, fact: filledOf({ template: LIVE_CHECK_LINES.program, values }) }
}

export function boundOf(record: LiveBoundRecord): LiveJudgement {
	const { profile } = record
	if (profile.kind === 'absent') return judged('unknown', 'printAbsent')
	if (profile.kind === 'failed') return judged('unknown', 'printRefused', { line: profile.line })
	const { program } = profile
	if (profile.kind === 'too-old') {
		const refused = judged('unknown', 'printRefused', { line: profile.line })
		return namedOf({ judgement: { ...refused, isTooOld: true }, program })
	}
	const { verdict, fact } = seenOf(profile.run)
	return namedOf({ judgement: judged(verdict, fact), program })
}
