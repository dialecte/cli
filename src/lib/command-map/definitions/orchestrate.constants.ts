/** The help definition of `dialecte orchestrate`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte orchestrate`: its help entry. */
export const ORCHESTRATE_DEFINITION = defineCommand({
	name: 'orchestrate',
	entry: {
		family: 'Workspace',
		summary: 'The read-only orchestrator state of a workspace',
		usage: [
			'dialecte orchestrate status [--workspace <path>] [--json]',
			'dialecte orchestrate person-lines --queue <file> [--json]',
			'dialecte orchestrate gather [--repository <path>] [--json]',
		],
		notes: [
			'status - reads state.json and log.jsonl below the state home for the selected workspace and prints the render of state.json; a missing, stale or unreadable STATE.md and skipped log lines are notes; nothing is written',
			'--workspace - selects a workspace path (relative to the current folder); the current folder is selected by default',
			'--json - the versioned whole status document { schema, workspace, outcome, state, statusLine, damage, notes }, each damage and note with its code; described by orchestrate-status.schema.json (schema 1)',
			'the state home is $XDG_STATE_HOME when it is absolute, else ~/.local/state; it must be outside the workspace',
			"person-lines - reads the person queue file and lists what still waits on the person, per driver: each open line with its command and whether its verb would take it now (ready, would refuse with the reasons, or not checked for a verb that is not judged), each open question as it is; only approve lines are judged, by the verb's own readers, and nothing is run or written; a damaged line is listed as damage, the rest is still listed",
			'--queue - the queue file (relative to the current folder); required, there is no default',
			'person-lines --json - the versioned document { schema, queue, outcome, open, closed, drivers, damaged }, each entry with its readiness (null for a question); described by orchestrate-person-lines.schema.json (schema 1)',
			'gather - reads the open change requests of one repository through its host, oldest first, one line each: number, title, head, draft, queued and its checks (the failing ones named, else the pending ones); nothing is written',
			'--repository - the folder of the repository to read (relative to the current folder); the current folder by default',
			"gather --json - the versioned document { schema, repository, changeRequests }, each with its checks and queue state; a moment's view, not a snapshot; described by orchestrate-gather.schema.json (schema 1)",
		],
		exitCodes: [
			'1  status: orchestrator state is missing or damaged (state.json, or a damaged or unreadable log)',
			'0  person-lines: the queue file was read with no damage (a line the verb would refuse is a listing, not a failure)',
			'1  person-lines: the queue file is missing or unreadable, its shape line is missing or unknown, or a line is damaged (everything readable is still listed)',
			'1  gather: the host refused a read (nothing partial is printed)',
			'2  no verb or an unknown one, unknown arguments or options, --queue missing, the selected workspace is not a directory, --repository is not a directory, or the state home is inside it or cannot be read',
		],
		example: 'dialecte orchestrate status --workspace . --json',
	},
})
