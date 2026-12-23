/** The help definition of `dialecte plan`: its name, written once, and its help entry. */
import { defineCommand } from '../define-command.ts'

/** `dialecte plan`: its help entry. */
export const PLAN_DEFINITION = defineCommand({
	name: 'plan',
	entry: {
		family: 'Plan',
		summary:
			"What can start now in a plan's lot block, whether the block is valid, a mark on an entry",
		usage: [
			'dialecte plan next <plan.md> [--json] [--all]',
			'dialecte plan check <plan.md> [--json]',
			'dialecte plan mark <plan.md> <id> done --by <who> [--reason <text>]',
			'dialecte plan mark <plan.md> <id> done --landed <sha> --by <who> --reason <text>',
			'dialecte plan mark <plan.md> <id> superseded --by <who> --reason <text> [--replaced-by <id>]...',
		],
		notes: [
			"the block - one fenced ```json dialecte-lots block in the plan, or the file <plan without .md>.lots.json beside it (both or neither: refused); each entry's id, kind (lot, fix, spec, person), dependsOn, scope per repository, heavy steps, brief and match (branch, handover, feature); unknown keys refused, every fault at once",
			'next - proposes only, starts and writes nothing: the state of each entry read from the stores, the hand-over registries and the worktrees of its repositories (files only, no git process: a lot reads committed by its registry entry or its landed fact, landed.json, which lot land, lot close and worktree prune write once its landing is merged), the open lots, the lots that can start in critical-path order (shares:, merge:, unverified, stacks, next command), the held ones with each scope pair met (a ready lot meeting an open lot is proposed with shares: <pair> (<lot>, forecast clean) when the last forecast that lot recorded is known and shows no conflict inside the met entries; it stays held on a met lock file, a conflict inside the met entries, or an open lot with no known forecast; two ready lots that meet are both proposed), the landed lots (lot <name> committed: hand-over committed in <folder>, branch on <target>; until lot close closes that hand-over), person entries without a mark, the spec work, what each entry waits for, the parked ones, the live heavy steps with the load against twice the cores and the available memory against 2 GB (advice only); --all lists the done entries; --json { plan, repositories, counts, entries, proposals, held, landed, specWork, heavy, unknown }',
			'check - the block parses and every repository is a git main checkout (two names for one common folder refused); one line when valid; --json { plan, valid, faults }',
			"mark - a person entry only: appends { plan, id, state: done, by, reason, at } to <state>/dialecte/plans/<sha256 of the plan's real path, 16 hex>.jsonl, once (again: already); per machine; --landed <sha> for a lot or fix entry landed outside the lot store (a lot landed by hand, or stopped after its work landed in another lot): one --landed per repository of the entry (<repository>:<sha>; a bare <sha> for an entry of one repository); origin fetched, each commit must be on origin's base branch of its repository and change a path of the entry's scope there; the mark records { landed: [{ commit, repository }] } and the entry reads done by them (realizedBy kind landed); an entry its records already say done takes none (answered, nothing recorded); a lot or fix entry takes no plain mark, a person entry no --landed",
			'mark superseded - an entry of any kind other entries replaced: appends { plan, id, state: superseded, by, reason, at, replacedBy } (each --replaced-by an id of the block, never the entry itself; replacedBy [] when none is given), once (again: already); --reason required, --landed refused; the entry reads done (realizedBy kind superseded, name the --by), so nothing waits on it; the replacing entries do not take over its dependents (a dependent that needs their work names them in its dependsOn); --all lists it as <id> (superseded by <ids>); an entry its records already say done takes none (answered, nothing recorded)',
		],
		exitCodes: [
			'1  next: no lot or fix can start now (spec work may still be listed)',
			'2  usage; no block or an invalid one (every fault listed); a repository that is not a git checkout; mark: a lot or fix entry without --landed (or without --reason), a person entry with it, a commit not on the base branch of origin, an unknown id; superseded without --reason, with --landed, or a --replaced-by not in the block or the entry itself; --replaced-by with done',
		],
		example: 'dialecte plan next 33-LOT-ENGINE.md',
	},
})
