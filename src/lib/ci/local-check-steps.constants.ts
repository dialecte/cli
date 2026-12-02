/** The env key whose `${{ }}` value makes a step read the gate's base commit. */
export const CI_BASE_VARIABLE = 'BASE'

/** The mark a derived step's line ends with. */
export const FROM_CI_MARK = '(from CI check)'

/** The suffix a derived step's name takes when a listed step already uses it. */
export const FROM_CI_NAME_SUFFIX = ' (CI)'

/** The event a local run reads the workflow for: what CI runs on a change request. */
export const LOCAL_EVENT = 'pull_request'

/** The only `if:` read locally: `github.event_name == '<event>'` or `!= '<event>'`, its `${{ }}` taken off first. */
export const EVENT_CONDITION_PATTERN = /^github\.event_name\s*(==|!=)\s*'([^']*)'$/

/** An expression wrapped in `${{ }}`: its inside. */
export const WRAPPED_EXPRESSION_PATTERN = /^\$\{\{([\s\S]*)\}\}$/

/** What starts an expression in a workflow value: such a value is CI's to compute. */
export const EXPRESSION_START = '${{'

/** A job's `uses` that names a workflow of the same repository. */
export const LOCAL_WORKFLOW_PREFIX = './'

/** A step the gate does not run: `{name}` the step, `{why}` one of `LEFT_TO_CI_REASONS`. */
export const LEFT_TO_CI_LINE = 'left to CI: {name} ({why})'

/** Why a step of the check job is left to CI. */
export const LEFT_TO_CI_REASONS = {
	condition: 'its if is read on CI: {expression}',
	multiLine: 'a run of several lines',
	expression: 'its env {key} is an expression',
	runExpression: 'its run holds an expression',
	noRun: 'no run',
	otherWorkflow: 'it calls {uses}',
	noBase: 'no base commit',
} as const

/** A workflow file of the check job that is no readable YAML: `{file}` its path under the package root. */
export const CHECK_JOB_UNREADABLE_LINE = 'CI check job unreadable: {file}'

/** The first word of a command that is an option: the cli words of a derived step stop before it. */
export const OPTION_PREFIX = '-'
