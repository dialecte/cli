/** The lines of a lot judged against a base that moves or has moved. */
export const MOVED_BASE_LINES = {
	midOperation:
		'tdd {subcommand}: a merge or a rebase is in progress in this worktree: the lot base is read from the commit before it, so every file it brings in would read as an edit of this lot; finish it and commit it, then run tdd {subcommand} again',
	midSquash:
		"tdd {subcommand}: a squash merge is in progress in this worktree: once committed, every file it brings in stays an edit of this lot; a person can undo it with git reset --merge, which also drops anything staged since (commit or set aside the lot's own edits first; restoring the files leaves the squash in progress, and a squash message left behind triggers this line too), then merge the base without --squash and run tdd {subcommand} again; an automated session does not run the reset: it stops and reports this line",
	arrivedBreaks:
		"arrived with the base and fails against this lot's change (it passes on the base)",
	arrivedBaseFails:
		"arrived with the base and fails on the base too: not this lot's change, not counted",
	arrivedUnjudged: 'arrived with the base and fails here; the base cannot judge it',
	arrivedUnlisted: "arrived with the base and cannot run against this lot's change",
	arrivedRunFailed: 'the test files that arrived with the base could not be run',
	arrivedNoCut:
		"the lot's identity records no cut, so the test files that arrived with the base are not known",
	arrivedNoFrom:
		"the lot's recorded cut {cut} shares no history with the base {base}: the test files that arrived with it are not known",
	arrivedRoute:
		"route: the lot's change breaks a test that arrived with the base, and that test is now the lot's to change: in a test-writer station edit each case to the lot's behaviour (a file that cannot run: its imports), record lot revised <file>::<case> \"<reason>\" for each (a file: lot revised <file>), run tdd red (each is recorded revised: a case the base holds owes no red), then tdd green",
	arrivedUnjudgedRoute:
		'route: the arrived run or its base judge did not finish (the reason on each line): a timeout or a busy machine, run tdd green again; a base copy that cannot be made, an input the base copy lacks (a git-ignored file), or a cut the identity does not record, report the line: the lot cannot fix it',
	arrivedOutsideEnd: "; green did not check whether this lot's change caused it",
	arrivedSummary:
		'; arrived with the base since {from}: {files} file(s), {passed} passed, {refused} refused, {baseFails} failing on the base too',
} as const

/** The id of the refusal of an arrived run that failed as a whole: no file to name. */
export const ARRIVED_RUN_ID = 'arrived test files'
