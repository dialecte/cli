/** A station named by its number: `Station 3`, `Stations 2`. */
export const STATION_NUMBER_NAMED = /\bStations? \d/

/** A table row whose first cell starts with a station number: `| 5   | Full gate`, `| 1a Test |`. */
export const STATION_NUMBER_TABLE_ROW = /^\|\s*\d+[a-c]?\b/

/** The patterns a page must not match to name no station by number. */
export const STATION_NUMBER_PATTERNS: readonly RegExp[] = [
	STATION_NUMBER_NAMED,
	STATION_NUMBER_TABLE_ROW,
]

/** The patterns a page must not match to name no cli version. */
export const CLI_VERSION_PATTERNS: readonly RegExp[] = [
	/\bcli \d+\.\d+/,
	/`@dialecte\/cli` \d+\.\d+/,
	/@dialecte\/cli \d+\.\d+/,
	/@dialecte\/cli@\^\d+/,
	/\bcli (?:older than|from) \d/,
]

/** The patterns a page must not match to name no gate run the walk does not ask. */
export const UNASKED_GATE_PATTERNS: readonly RegExp[] = [
	/after every agent hands back/i,
	/fast gate per (?:behaviour|step)/i,
	/gate --fast\b[^.\n]{0,40}\bper step/i,
	/\b(?:runs|then|with) the fast gate\b/i,
]

/** Pages of the dialecte-lot skill, relative to the repository root. */
export const LOT_SKILL_PAGE = 'skills/dialecte-lot/SKILL.md'
export const LOT_STATIONS_PAGE = 'skills/dialecte-lot/references/stations.md'
export const LOT_MODEL_TIERS_PAGE = 'skills/dialecte-lot/references/model-tiers.md'
export const LOT_BRIEFS_PAGE = 'skills/dialecte-lot/references/briefs.md'
export const LOT_CI_FIRST_PAGE = 'skills/dialecte-lot/references/ci-first.md'
export const LOT_STANDARD_CHECK_PAGE = 'skills/dialecte-lot/references/standard-check.md'
export const LOT_DESIGN_PAGE = 'skills/dialecte-lot/references/design.md'

/** Pages of the dialecte-contributing skill, relative to the repository root. */
export const CONTRIBUTING_SKILL_PAGE = 'skills/dialecte-contributing/SKILL.md'
export const CONTRIBUTING_LOT_IN_A_PACKAGE_PAGE =
	'skills/dialecte-contributing/references/lot-in-a-package.md'
export const CONTRIBUTING_LANDING_CHANGES_PAGE =
	'skills/dialecte-contributing/references/landing-changes.md'
export const CONTRIBUTING_CODE_RULES_PAGE = 'skills/dialecte-contributing/references/code-rules.md'

/** The markdown link target by which the skill page of dialecte-lot links its design page. */
export const LOT_DESIGN_LINK = '](references/design.md)'
