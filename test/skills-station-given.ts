/** Worktrees a station start judges as fine, or cannot judge, that more than the claude manifest tells apart. */
import { writeFiles } from './scratch-repository.ts'
import { createSkillsLot } from './skills-station-lot.ts'

import { vi } from 'vitest'

import type { StationLot } from './lot-station-workspace.types.ts'

/** A user's own `dialecte-lot` folder beside a manifest naming a vendor that has station agents. */
export function ownSkillFolderStationVendor(): StationLot {
	const lot = createSkillsLot()
	writeFiles({
		root: lot.worktree,
		files: {
			'.claude/skills/.dialecte-skills.json': '{ "installed": [], "vendor": "anthropic" }\n',
			'.claude/skills/dialecte-lot/SKILL.md': 'mine\n',
		},
	})
	return lot
}

/** A claude host, no manifest, a user's own `dialecte-lot` folder. */
export function claudeHostOwnSkillFolder(): StationLot {
	const lot = createSkillsLot()
	writeFiles({ root: lot.worktree, files: { '.claude/skills/dialecte-lot/SKILL.md': 'mine\n' } })
	vi.stubEnv('CLAUDECODE', '1')
	return lot
}

/** Two dependencies of the worktree shipping one skill name. */
export function shipOneSkillTwice(lot: StationLot): void {
	writeFiles({
		root: lot.worktree,
		files: {
			'package.json': '{ "name": "scratch", "dependencies": { "a": "1", "b": "1" } }\n',
			'node_modules/a/package.json': '{ "name": "a", "version": "1.0.0" }\n',
			'node_modules/a/skills/shared/SKILL.md': '---\n',
			'node_modules/b/package.json': '{ "name": "b", "version": "1.0.0" }\n',
			'node_modules/b/skills/shared/SKILL.md': '---\n',
		},
	})
}

/** No host, no manifest anywhere, two packages shipping one skill. */
export function noHostNoManifestSkillTwice(): StationLot {
	const lot = createSkillsLot()
	shipOneSkillTwice(lot)
	return lot
}
