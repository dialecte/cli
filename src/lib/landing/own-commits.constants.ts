/** The record of a lot's own commits in its folder: one `created <40-hex sha>` line per commit made in its worktree. */
export const OWN_COMMITS_FILE = 'own-commits.log'

/** The hook script `lot start` writes to the lot folder; the config hooks run it through the worktree's `.dialecte/lot` link. */
export const OWN_COMMIT_HOOK_FILE = 'own-commit-hook.sh'

/** The git hook events that record a lot's own commits. */
export const OWN_COMMIT_HOOK_EVENTS = ['post-commit', 'post-merge', 'post-rewrite'] as const

/** The prefix of the hook names in git's configuration: `hook.dialecte-own-<event>.command` and `.event`. */
export const OWN_COMMIT_HOOK_PREFIX = 'dialecte-own-'

/** The oldest git that runs hooks defined in its configuration (major, minor). */
export const OWN_COMMIT_GIT_FLOOR = [2, 54] as const

/** A config write refused because the config is locked is tried this many times, this far apart. */
export const OWN_COMMIT_CONFIG_RETRIES = { tries: 5, delayMs: 100 } as const

/** The text of git's refusal of a config write while another process holds its lock. */
export const OWN_COMMIT_CONFIG_LOCKED = 'could not lock config file'

/**
 * The notes of a start whose own commits are not recorded: `{version}` the git version, `{line}` the version line
 * git printed (or `nothing`), `{reason}` git's refusal of the config write.
 */
export const OWN_COMMIT_NOTES = {
	olderGit:
		"own commits not recorded: git {version} is older than 2.54.0 (hooks in git's configuration); this lot reads landed as before. Upgrade git to record them",
	unreadableVersion:
		'own commits not recorded: the git version is unreadable ({line}); this lot reads landed as before',
	configFailed:
		"own commits not recorded: git's configuration could not be written ({reason}); this lot reads landed as before",
	configFailedKept:
		"own commits made from now on are not recorded: git's configuration could not be written ({reason})",
} as const

/**
 * The hook script: run from the worktree top, it reaches the lot through the worktree's `.dialecte/lot` link (absent
 * outside a lot worktree: it exits at once) and appends the commits the lot creates to its record. Never starts node.
 */
export const OWN_COMMIT_HOOK_SCRIPT = `[ -L .dialecte/lot ] || exit 0                # only a lot worktree's link, never a tracked path
f=.dialecte/lot/own-commits.log
[ -f "$f" ] || exit 0
in_rebase() { for d in rebase-merge rebase-apply; do [ -d "$(git rev-parse --git-path "$d")" ] && return 0; done; return 1; }
case "$1" in
post-commit)
	in_rebase && exit 0                       # a rebase's replays are decided by post-rewrite
	echo "created $(git rev-parse HEAD)" >>"$f" ;;
post-merge)
	git rev-parse -q --verify HEAD^2 >/dev/null || exit 0      # no merge commit: a fast-forward brings, creates nothing
	b=$(git symbolic-ref -q HEAD) || exit 0
	h=$(git rev-parse HEAD)
	# a merge commit another ref already holds was brought (a fast-forward to someone's merge), not created here
	git for-each-ref --contains "$h" --format='%(refname)' | grep -qvx "$b" && exit 0
	echo "created $h" >>"$f" ;;
post-rewrite)
	[ "$2" = rebase ] || exit 0               # amend: post-commit already recorded the new commit
	while read -r old new _; do grep -qx "created $old" "$f" && echo "created $new" >>"$f"; done ;;
esac
exit 0
`

/** One line of the record: `created <sha>`. */
export const OWN_COMMIT_LINE_PATTERN = /^created ([0-9a-f]{40}|[0-9a-f]{64})$/

/** The `rev-list` format a lot's commits are read with: the commit, its tree, its parents. */
export const LOT_COMMIT_FORMAT = '--format=%H %T %P'

/** A tree id as `merge-tree --write-tree` prints it on its first line (SHA-1 or SHA-256). */
export const TREE_ID_PATTERN = /^([0-9a-f]{40}|[0-9a-f]{64})$/

/** The `.command` value of the hook of `event`: `{event}` filled; git appends the hook's own arguments after it. */
export const OWN_COMMIT_HOOK_COMMAND =
	'[ -L .dialecte/lot ] && [ -f .dialecte/lot/own-commit-hook.sh ] && sh .dialecte/lot/own-commit-hook.sh {event}'
