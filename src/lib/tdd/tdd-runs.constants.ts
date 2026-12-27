export const TDD_RUN_SCHEMA = 1
/** A record's name: its number. */
export const TDD_RUN_FILE_PATTERN = /^(\d+)\.json$/
export const TDD_RUN_FILE_SUFFIX = '.json'
/** The one line of a run whose record could not be written: `{cause}`. */
export const TDD_RUN_NOT_RECORDED = 'tdd: this run was not recorded in tdd-runs: {cause}'

/** `tdd log`: one run of the list, `  in <package>` after it when the package is not the root. */
export const TDD_LOG_RUN_LINE = '{run}  {at}  exit {exit}  {duration}  {argv}'
export const TDD_LOG_PACKAGE = '  in {package}'
export const TDD_LOG_STEP_LINE = '{name}  {files} test file(s)  {duration}'
export const TDD_LOG_NO_RUN = 'tdd log: no run recorded'
export const TDD_LOG_UNKNOWN_RUN = 'tdd log: no run {run}: `dialecte tdd log` lists the runs'
export const TDD_LOG_OUTSIDE_LOT =
	"tdd log: runs are kept per lot: run it in the lot's own worktree"
