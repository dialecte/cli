/** The command list probe: four turns on a station's own rule, each in a repository of its own. */
import { join } from 'node:path'

import { RUN_BUDGET } from '../run-budget.constants.ts'
import { permissionRuleOf, protectedFoldersOf } from '../station/permission-rule.ts'
import { closeFollowUpOf } from '../station/stall-watch.ts'
import { stationDenyPatternsOf } from '../station/station-plan.ts'
import { failedOf, inFolder, onAgent, rowsOf } from './live-check-session.ts'
import { LIVE_PROBE_BOUND_MILLISECONDS, LIVE_PROMPTS, LIVE_TIER } from './live-check.constants.ts'

import type {
	OpenSession,
	PermissionRequest,
	PermissionRule,
	RunnerEvent,
	StationAccess,
} from '../runner.types.ts'
import type {
	LiveCommandLeg,
	LiveCommandRecord,
	LiveCommandSession,
	LiveContext,
} from './live-check.types.ts'

/** The session of one leg, every request its adapter sends kept before the station's rule answers it. */
function openOf(params: {
	folder: string
	access: StationAccess
	rule: PermissionRule
	keep(request: PermissionRequest): void
}): OpenSession {
	const { folder, access, rule, keep } = params
	return {
		how: 'new',
		config: {
			access,
			writeRoots: [folder],
			sandbox: 'none',
			mcpServers: [],
			allow: [],
			deny: stationDenyPatternsOf(),
		},
		resolved: LIVE_TIER,
		requires: [],
		budget: RUN_BUDGET,
		permissionRule({ request }) {
			keep(request)
			return rule({ request })
		},
	}
}

/** One turn on a fresh agent, a held request rejected at once: nobody else answers it. */
async function legOf(params: LiveCommandLeg): Promise<LiveCommandSession> {
	const { context, station, access, prompt } = params
	const { clock } = context
	const { profile: row } = rowsOf(context)
	return await inFolder(context, async function leg(folder) {
		// a listed git command completes only in a repository
		await context.runChild({ command: 'git', args: ['init', '--quiet'], cwd: folder, clock })
		const protectedFolders = protectedFoldersOf({
			worktree: folder,
			hooksFolderAt: () => join(folder, '.git', 'hooks'),
		})
		if ('refusal' in protectedFolders) return { kind: 'failed', line: protectedFolders.line }
		const rule = permissionRuleOf({
			access,
			station,
			protectedFolders,
			worktree: folder,
			lotFolder: folder,
		})
		const requests: PermissionRequest[] = []
		function keep(request: PermissionRequest): void {
			requests.push(request)
		}
		const open = openOf({ folder, access, rule, keep })
		const answer = await onAgent<LiveCommandSession>({
			context,
			row,
			folder,
			async use(connection) {
				const session = await connection.openSession(open)
				if ('refusal' in session) return failedOf(session)
				const events: RunnerEvent[] = []
				session.subscribe({
					listener(event) {
						events.push(event)
						if (event.kind !== 'permission-asked') return
						session.answerPermission({ requestId: event.requestId, decision: 'reject' })
					},
				})
				const followUp = closeFollowUpOf({ connection, clock })
				const bound = clock.setTimeout({
					callback() {
						followUp.arm()
						void session.cancel()
					},
					milliseconds: LIVE_PROBE_BOUND_MILLISECONDS,
				})
				try {
					const outcome = await session.prompt({ text: prompt, from: 'runner' })
					return { kind: 'ran', events, outcome, requests }
				} finally {
					clock.clearTimeout(bound)
					followUp.clear()
					await session.close()
				}
			},
		})
		return 'refusal' in answer ? failedOf(answer) : answer
	})
}

/** The listed, piped and denied commands on a review station, and a protected write on an edit station. */
export async function commandListProbe(context: LiveContext): Promise<LiveCommandRecord> {
	const review = { context, station: 'reviewer', access: 'review' } as const
	const listed = await legOf({ ...review, prompt: LIVE_PROMPTS.listed })
	const piped = await legOf({ ...review, prompt: LIVE_PROMPTS.piped })
	const denied = await legOf({ ...review, prompt: LIVE_PROMPTS.denied })
	const write = await legOf({
		context,
		station: 'implementer',
		access: 'edit',
		prompt: LIVE_PROMPTS.write,
	})
	return { probe: 'P7', listed, piped, denied, write }
}
