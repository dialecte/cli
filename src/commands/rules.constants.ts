/** `rules --base` with files: the flag judges the files the change made since the base, never files given with it. */
export const RULES_BASE_WITH_FILES =
	'rules --base <ref> judges the files changed since the merge-base of <ref> and HEAD: give it no files (exit 2)'

/** The option naming the base `rules` judges the change against: `--base <ref>`. */
export const BASE_OPTION = 'base'

/** The option that skips the base-aware rules, and says so: `--no-base`. */
export const NO_BASE_OPTION = 'no-base'

/** `--base` with `--no-base`: one base or none, never both. */
export const RULES_BASE_AND_NO_BASE = 'rules --base <ref> and --no-base: give one of them (exit 2)'
