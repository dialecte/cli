import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'
import { configOptionOf, configOptionsOf } from './config-options.ts'
import { SESSION_UPDATE_KINDS } from './runner.constants.ts'

import type { ConfigLookup } from './open-session.types.ts'
import type { AcpSessionUpdate } from './runner.types.ts'

/**
 * The mode an update of this session moves it to when that is not the asked one (R4): a `current_mode_update`, or a
 * `config_option_update` whose `mode` option shows another value. Undefined when the update leaves the mode alone.
 */
export function escapedModeOf(params: {
	update: AcpSessionUpdate
	modeConfigId: string
	/** Whether `modeConfigId` names the option's id or its ACP category. */
	by: ConfigLookup
	askedMode: string
}): string | undefined {
	const { update, modeConfigId, by, askedMode } = params
	const mode =
		update.sessionUpdate === SESSION_UPDATE_KINDS.currentMode
			? update.currentModeId
			: update.sessionUpdate === SESSION_UPDATE_KINDS.configOption
				? configOptionOf({ options: configOptionsOf({ answer: update }), id: modeConfigId, by })
						?.currentValue
				: undefined
	return typeof mode === 'string' && mode !== askedMode ? mode : undefined
}

/** The update inside a `session/update` notification's params, when it is one. */
export function sessionUpdateOf(params: { params: unknown }): AcpSessionUpdate | undefined {
	const update = isRecord(params.params) ? params.params.update : undefined
	return isRecord(update) && typeof update.sessionUpdate === 'string'
		? { ...update, sessionUpdate: update.sessionUpdate }
		: undefined
}
