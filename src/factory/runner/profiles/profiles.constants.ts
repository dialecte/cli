import {
	genericLoadsSkill,
	genericRanAndFailed,
	genericServedModelsOf,
	genericSessionOptions,
} from './acp-generic-profile.ts'
import {
	claudeLoadsSkill,
	claudeRanAndFailed,
	claudeSessionOptions,
	quotaServedModelsOf,
} from './claude-code-profile.ts'

import type { VendorProfileId } from '../runner.types.ts'
import type { VendorProfile } from '../session-options.types.ts'

/** The one profile registry; a row names its profile by id. */
export const PROFILES: Readonly<Record<VendorProfileId, VendorProfile>> = {
	'claude-code': {
		id: 'claude-code',
		sandbox: true,
		configLookup: 'id',
		configIds: { model: 'model', effort: 'effort', mode: 'mode' },
		askMode: 'default',
		defaultEffort: 'default',
		sessionOptions: claudeSessionOptions,
		servedModelsOf: quotaServedModelsOf,
		loadsSkill: claudeLoadsSkill,
		ranAndFailed: claudeRanAndFailed,
	},
	'acp-generic': {
		id: 'acp-generic',
		sandbox: false,
		configLookup: 'category',
		configIds: { model: 'model', effort: 'thought_level', mode: 'mode' },
		askMode: 'default',
		defaultEffort: 'default',
		sessionOptions: genericSessionOptions,
		servedModelsOf: genericServedModelsOf,
		loadsSkill: genericLoadsSkill,
		ranAndFailed: genericRanAndFailed,
	},
}
