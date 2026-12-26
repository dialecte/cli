/** The help definition of `dialecte orchestrate`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte orchestrate`: its help entry. */
export const ORCHESTRATE_DEFINITION = defineCommand({
	name: 'orchestrate',
	entry: {
		family: 'Workspace',
		summary: 'The orchestrator state of a workspace',
		usage: [
			'dialecte orchestrate status [--workspace <path>] [--json]',
			'dialecte orchestrate person-lines --queue <file> [--json]',
			'dialecte orchestrate gather [--repository <path>] [--json]',
			'dialecte orchestrate init [--workspace <path>] [--repo <path>]... [--json]',
			'dialecte orchestrate lane <name> --repo <path>... [--workspace <path>] [--json]',
			'dialecte orchestrate takeover --session <id> [--lane <name>] [--workspace <path>] [--json]',
			'dialecte orchestrate current [--lane <name>] [--workspace <path>] [--json]',
		],
		notes: [
			'status - reads state.json and log.jsonl below the state home for the selected workspace and prints the render of state.json; a missing, stale or unreadable STATE.md and skipped log lines are notes; nothing is written',
			'--workspace - selects a workspace path (relative to the current folder); by default it is inferred, the same from a repository, its subfolders and its worktrees: the folder above the repository holding _commit-plan/ or .worktrees/, else the parent of the repository; in no repository, such a folder at or above the current one, else the current one when it holds repositories; never the home folder or above it; else the current folder, which init refuses',
			'--json - the versioned whole status document { schema, workspace, outcome, state, statusLine, damage, notes }, each damage and note with its code; described by orchestrate-status.schema.json (schema 1)',
			'the state home is $XDG_STATE_HOME when it is absolute, else ~/.local/state; it must be outside the workspace',
			"person-lines - reads the person queue file and lists what still waits on the person, per driver: each open line with its command and whether its verb would take it now (ready, would refuse with the reasons, or not checked for a verb that is not judged), each open question as it is; only approve lines are judged, by the verb's own readers, and nothing is run or written; a damaged line is listed as damage, the rest is still listed",
			'--queue - the queue file (relative to the current folder); required, there is no default',
			'person-lines --json - the versioned document { schema, queue, outcome, open, closed, drivers, damaged }, each entry with its readiness (null for a question); described by orchestrate-person-lines.schema.json (schema 1)',
			'gather - reads the open change requests of one repository through its host, oldest first, one line each: number, title, head, draft, queued and its checks (the failing ones named, else the pending ones); nothing is written',
			'--repository - the folder of the repository to read (relative to the current folder); the current folder by default',
			"gather --json - the versioned document { schema, repository, changeRequests }, each with its checks and queue state; a moment's view, not a snapshot; described by orchestrate-gather.schema.json (schema 1)",
			'init - writes the missing state of the workspace, one running lane per repository named by its path from the workspace (`.` the workspace itself): its direct child checkouts, and itself when it is one; a state already there or damaged is never overwritten; a workspace that cannot be inferred is named with --workspace',
			'--repo - a repository the lanes are written for, instead of the checkouts found (relative to the current folder, repeatable); a subfolder or a worktree names its repository, which must be at or inside the workspace',
			'init --json - the versioned document { schema, workspace, written, lanes }, each lane with its repos and the session holding it or null; described by orchestrate-lanes.schema.json (schema 1)',
			"lane - makes the named lane hold exactly the --repo repositories (checked as init's), adding the lane when the name is new and keeping every other field and its sessions; a re-run changes nothing; lanes may share a repository",
			'takeover - records the session on one lane, the one --lane names, else the only one holding the repository of the current folder (in no repository, the only lane of the state); the last session of a lane holds it, and one already holding it is not recorded again',
			'current - prints the lanes of the caller and who holds each: the one --lane names, else those holding the repository of the current folder, else in no repository every lane; it writes nothing and takes no lock',
			'--session - the id takeover records, as the caller says it; nothing is read from the environment',
			'--lane - the lane meant, by name; the normal form when several lanes hold one repository',
			'lane, takeover and current need a state that init wrote; they answer the init --json document, with the one lane for lane and takeover',
		],
		exitCodes: [
			'1  status: orchestrator state is missing or damaged (state.json, or a damaged or unreadable log)',
			'0  person-lines: the queue file was read with no damage (a line the verb would refuse is a listing, not a failure)',
			'1  person-lines: the queue file is missing or unreadable, its shape line is missing or unknown, or a line is damaged (everything readable is still listed)',
			'1  gather: the host refused a read (nothing partial is printed)',
			'1  init: a state is already there or damaged, another process is writing it, or the write failed',
			'1  lane, takeover, current: no state or a damaged one; lane and takeover: another process is writing it, or the write failed',
			'2  no verb or an unknown one, unknown arguments or options, an empty value or one starting with -- for a verb that reads the state, --queue missing, the selected workspace is not a directory, --repository is not a directory, or the state home is inside it or cannot be read',
			'2  init: no workspace can be inferred, a --repo is in no repository checkout of the workspace, or the workspace holds none or cannot be read',
			'2  lane, takeover, current: a missing name, --repo or --session, an unknown --lane, a --repo in no repository checkout of the workspace, no lane holding the repository, or for takeover several candidate lanes',
		],
		example: 'dialecte orchestrate status --workspace . --json',
	},
})
