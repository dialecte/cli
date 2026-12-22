/** The commit hook, relative to the repository root. */
export const HOOK_FILE = '.husky/pre-commit'

/** The command the `test:hook` package script must hold: the very command of the commit hook. */
export const TEST_HOOK_COMMAND = `sh ${HOOK_FILE}`

/** The exit the stand-in cli of the main checkout gives. */
export const MAIN_BUILD_EXIT = 3

/** The route a refusal for a missing build names. */
export const BUILD_ROUTE = 'npm run build'

/** The arguments the hook hands the judge. */
export const JUDGE_ARGUMENTS = 'gate --hook'

/** The file a stand-in cli writes its arguments to, beside itself. */
export const RECORD_FILE = 'argv.txt'

/** The file a stand-in cli writes its working folder to, beside itself. */
export const CWD_FILE = 'cwd.txt'

/** The commit-msg hook, relative to the repository root. */
export const COMMIT_MSG_HOOK_FILE = '.husky/commit-msg'

/** The arguments the commit-msg hook hands the judge, before the message file git hands the hook. */
export const COMMIT_MSG_JUDGE_ARGUMENTS = 'gate --commit-msg'

/** The line that lets a merge through the commit-msg hook before it looks for a build. */
export const COMMIT_MSG_MERGE_LINE = '[ -f "$(git rev-parse --git-dir)/MERGE_HEAD" ] && exit 0'
