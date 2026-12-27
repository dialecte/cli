/**
 * @guard
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
	CLI_VERSION_PATTERNS,
	CONTRIBUTING_CODE_RULES_PAGE,
	CONTRIBUTING_LANDING_CHANGES_PAGE,
	CONTRIBUTING_LOT_IN_A_PACKAGE_PAGE,
	CONTRIBUTING_SKILL_PAGE,
	LOT_BRIEFS_PAGE,
	LOT_CI_FIRST_PAGE,
	LOT_DESIGN_LINK,
	LOT_DESIGN_PAGE,
	LOT_MODEL_TIERS_PAGE,
	LOT_SKILL_PAGE,
	LOT_STANDARD_CHECK_PAGE,
	LOT_STATIONS_PAGE,
	STATION_NUMBER_PATTERNS,
	UNASKED_GATE_PATTERNS,
} from './lot-skills-text.constants'

import { describe, expect, it } from 'vitest'

const REPOSITORY_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

function offendingLines(params: { page: string; patterns: readonly RegExp[] }): string[] {
	const { page, patterns } = params
	return readFileSync(join(REPOSITORY_ROOT, page), 'utf8')
		.split('\n')
		.flatMap((line, index) =>
			patterns.some((pattern) => pattern.test(line)) ? [`${page}:${index + 1}: ${line}`] : [],
		)
}

function missingLink(params: { page: string; link: string; target: string }): string[] {
	const { page, link, target } = params
	const linked = readFileSync(join(REPOSITORY_ROOT, page), 'utf8').includes(link)
	const present = existsSync(join(REPOSITORY_ROOT, target))
	return [
		...(linked ? [] : [`${page}: no link ${link}`]),
		...(present ? [] : [`${target}: the linked page does not exist`]),
	]
}

describe('dialecte-lot skill text', () => {
	it.each([
		[
			'SKILL.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_SKILL_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'stations.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_STATIONS_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'model-tiers.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_MODEL_TIERS_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'SKILL.md of dialecte-lot -> names no cli version',
			() => offendingLines({ page: LOT_SKILL_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'SKILL.md of dialecte-lot -> names no gate run the walk does not ask',
			() => offendingLines({ page: LOT_SKILL_PAGE, patterns: UNASKED_GATE_PATTERNS }),
		],
		[
			'stations.md of dialecte-lot -> names no gate run the walk does not ask',
			() => offendingLines({ page: LOT_STATIONS_PAGE, patterns: UNASKED_GATE_PATTERNS }),
		],
		[
			'briefs.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_BRIEFS_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'ci-first.md of dialecte-lot -> names no station by number',
			() => offendingLines({ page: LOT_CI_FIRST_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'briefs.md of dialecte-lot -> names no cli version',
			() => offendingLines({ page: LOT_BRIEFS_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'ci-first.md of dialecte-lot -> names no cli version',
			() => offendingLines({ page: LOT_CI_FIRST_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'standard-check.md of dialecte-lot -> names no cli version',
			() => offendingLines({ page: LOT_STANDARD_CHECK_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'briefs.md of dialecte-lot -> names no gate run the walk does not ask',
			() => offendingLines({ page: LOT_BRIEFS_PAGE, patterns: UNASKED_GATE_PATTERNS }),
		],
		[
			'SKILL.md of dialecte-lot -> links its design page',
			() => missingLink({ page: LOT_SKILL_PAGE, link: LOT_DESIGN_LINK, target: LOT_DESIGN_PAGE }),
		],
		[
			'SKILL.md of dialecte-contributing -> names no station by number',
			() => offendingLines({ page: CONTRIBUTING_SKILL_PAGE, patterns: STATION_NUMBER_PATTERNS }),
		],
		[
			'lot-in-a-package.md of dialecte-contributing -> names no station by number',
			() =>
				offendingLines({
					page: CONTRIBUTING_LOT_IN_A_PACKAGE_PAGE,
					patterns: STATION_NUMBER_PATTERNS,
				}),
		],
		[
			'SKILL.md of dialecte-contributing -> names no cli version',
			() => offendingLines({ page: CONTRIBUTING_SKILL_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'landing-changes.md of dialecte-contributing -> names no cli version',
			() =>
				offendingLines({ page: CONTRIBUTING_LANDING_CHANGES_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'lot-in-a-package.md of dialecte-contributing -> names no cli version',
			() =>
				offendingLines({
					page: CONTRIBUTING_LOT_IN_A_PACKAGE_PAGE,
					patterns: CLI_VERSION_PATTERNS,
				}),
		],
		[
			'code-rules.md of dialecte-contributing -> names no cli version',
			() => offendingLines({ page: CONTRIBUTING_CODE_RULES_PAGE, patterns: CLI_VERSION_PATTERNS }),
		],
		[
			'SKILL.md of dialecte-contributing -> names no gate run the walk does not ask',
			() => offendingLines({ page: CONTRIBUTING_SKILL_PAGE, patterns: UNASKED_GATE_PATTERNS }),
		],
		[
			'lot-in-a-package.md of dialecte-contributing -> names no gate run the walk does not ask',
			() =>
				offendingLines({
					page: CONTRIBUTING_LOT_IN_A_PACKAGE_PAGE,
					patterns: UNASKED_GATE_PATTERNS,
				}),
		],
	] as [string, () => string[]][])('%s', (_title, act) => {
		expect(act()).toEqual([])
	})
})
