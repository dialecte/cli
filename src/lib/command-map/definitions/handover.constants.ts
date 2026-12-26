/** The help definition of `dialecte handover`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte handover`: its help entry. */
export const HANDOVER_DEFINITION = defineCommand({
	name: 'handover',
	entry: {
		family: 'Hand over',
		summary: 'The guarded commit-by-lots hand-over a human runs, from a lots file',
		usage: [
			'dialecte handover write <lots.json> [--release] [--target <branch>] [--out <id|folder>] [--rehash] [--json]',
			'dialecte handover show [<name|folder>] [--json]',
			'dialecte handover review <name|index|folder> [--json] [--print]',
			'dialecte handover run [<name|folder>] [--rehearse [--keep] [--full]] [--resume-merge] [--not-a-lot --by <who> --reason <text>]',
			'dialecte handover abandon [<name|folder>]',
			'dialecte handover list [--root <dir>] [--json]',
			'dialecte handover --legend',
		],
		notes: [
			"floor - the cli floor of lot (see lot's help) guards handover too, read before any live output opens: the folders read are the current folder's package and the repositories of the hand-overs and lots files its words name (handover <lots.json> included); a cli older than their floor runs nothing (exit 2, the refusal and its fix on standard error), the repository probe of the card included",
			"self-judge - a worktree never judges its own repository, read after the cli floor: a cli started from a linked worktree of the cli repository runs nothing when a folder it reads is in a work tree of that same repository (exit 2, naming the worktree, the path it was started by and the main checkout's build to run, node <main>/dist/cli.js handover …, on standard error; --json { schema, error, next: null }); an installed cli, the main checkout's sources or build, and a cli acting in another repository run; a linked worktree whose main checkout git cannot read runs nothing",
			"stale-build - a stale build judges nothing, read after the self-judge guard: a built cli in a git checkout of the cli whose stamped commit does not hold the checkout's build sources as HEAD does, or that git does not hold, runs nothing, whatever repository it acts on (exit 2, naming the built commit and HEAD; --json { schema, error, next: null }); a rebuild may be running after a merge, so run the command again; if still refused, npm run build in the checkout, and while that build fails run the checkout's own sources, node <checkout>/src/cli.ts handover …; an installed cli and a run from the sources are never stale",
			'write - the hand-over folder (lots.json, snapshot, one-line commit.sh) and its card, registered in <git common dir>/dialecte-handover/<name>.json under the real path of the folder; handover <lots.json> is the same; --out <id> writes into the lot folder, refused (exit 2, nothing written) for a simulated, canceled or failed lot, an open question, a lots file of another worktree or branch; any folder whose hand-over is committed is refused',
			'write --target <branch> - the branch the lots land on, recorded as target in lots.json (default: the base branch resolved at write time); a branch with neither a local nor an origin ref is refused (exit 2, nothing written)',
			'show - the card again, recomputed, nothing written; without an argument the newest of the branch; BLOCKED with a ! line when the target branch moved past the hand-over (merge it first); BLOCKED with a ✗ processes line naming the processes left running in the worktree (no terminal, not under an editor, not named in git config dialecte.personProcesses); BLOCKED with a ✗ merges line when a merge lot not committed yet has no recorded tree, worded as run refuses it',
			"review - opens the hand-over's worktree in a new editor window, started detached (a hand-over holding a merge lot first writes review/lot.diff, the lot's change against head, and opens it too); the editor: git config dialecte.editor in the worktree (its words, no flag added), else the first known editor found on PATH, else code; never $EDITOR; --print prints the command line and starts nothing, --json answers { editor, command, opened }; refused (exit 2) for an unknown hand-over, a worktree that is gone, an editor not found",
			"run - what commit.sh runs: each guard with its time, each lot announced, the hook live, the card; without a folder the one registered hand-over still to run; --rehearse commits in a scratch clone; refuses a canceled lot (exit 2); the lot guard refuses a hand-over folder that is not a lot of the store (exit 2) unless --not-a-lot --by <who> --reason <text> gives the go-ahead, recorded first as a not a store lot: row of its decisions.md (an existing row counts), and always a simulated or damaged lot; a rehearsal prints ! and goes on; holds the machine awake while it runs, and a run that spanned a sleep says so on the DONE card; a run that committed lots archives every non-empty lot file of the worktree (the root's and each tracked package's) in the folder, lots/<package path>/ for a package, lot.landed.json beside a lot.json holding other bytes, and empties it; a run that committed none leaves them as they are; every refusal before the run (usage, nothing or several to run, no store, a canceled, gone, unreadable or abandoned hand-over, a refused go-ahead, an invalid gate config, an abandon that came in between) prints on standard error and nothing on standard output, the header line written only once the checks passed; a run that stops ends with one line on standard error after its lines: handover run: <name> stopped (exit <n>): the hand-over reads <its state now>; the lines on stdout say what ran (--rehearse: the rehearsal of <name> failed (exit <n>); nothing committed)",
			'abandon - marks a hand-over that will not run (abandoned.json) and releases its lock; refuses a lot folder (exit 2): rewrite it with write --rehash --out <full name>, end the lot with lot stop',
			'list - every hand-over folder: repository, worktree, branch, lots, age, state',
			'--legend - every term of the card, what it means, whether to look',
		],
		exitCodes: [
			'2  every verb: an option its usage lines do not name, or a value option given last without its value: the usage printed (--json: { error, usage, next: null } where the verb takes --json); nothing read or written',
			'2  every verb: the cli runs from a linked worktree of the cli repository and the invocation reaches a work tree of that same repository (a worktree never judges its own repository); nothing done',
			"2  every verb: the cli is a stale build, its checkout's build sources no longer those it was built from (run the command again, then npm run build or the checkout's sources); nothing done",
			'2  run: the target branch moved past the hand-over (merge it first) or has no ref, a process left running in the worktree or a process list not known, a gate config the cli cannot run, a canceled lot, a hand-over that is not a lot of the store (without --not-a-lot), a simulated or damaged lot, --not-a-lot without --by and --reason (or --by/--reason without it), a forbidden word in --by or --reason; nothing committed',
			'2  write: a --target branch with neither a local nor an origin ref, no base branch found without --target, an --out the lot folder refuses; nothing written',
		],
		example: 'dialecte handover write ../handover/lots.json',
	},
})
