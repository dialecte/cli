import { configOptionOf, configOptionsOf } from './config-options.ts'
import { refusalOf } from './refusal.ts'
import { CONFIG_LOOKUP_WORDS } from './runner.constants.ts'
import { ACP_METHODS } from './start-agent.constants.ts'

import type { JsonRpcConnection } from './json-rpc.types.ts'
import type { AppliedSettings, ConfigOption } from './open-session.types.ts'
import type { ResolvedTier, RunnerRefusal } from './runner.types.ts'
import type { VendorProfile } from './session-options.types.ts'

/**
 * Re-sends model, effort and mode in that order on a session just opened and reads each back (R1, R2): the model must
 * be offered, the effort option is looked for only after the model is set, and every answer must show the value set.
 */
export async function applySettings(params: {
	rpc: JsonRpcConnection
	profile: VendorProfile
	sessionId: string
	resolved: ResolvedTier
	advertised: readonly ConfigOption[]
}): Promise<AppliedSettings | RunnerRefusal> {
	const { rpc, profile, sessionId, resolved } = params
	const { configIds } = profile
	const by = profile.configLookup
	const offered = configOptionOf({ options: params.advertised, id: configIds.model, by })
	if (offered === undefined && params.advertised.length === 0)
		return refusalOf({
			refusal: 'config-not-applied',
			detail: `the agent advertises no configOptions, ${configIds.model} cannot be set`,
		})
	if (!offered?.values.includes(resolved.model))
		return refusalOf({ refusal: 'model-not-offered', detail: resolved.model })

	function setOf(set: {
		id: string
		label?: string | undefined
		value: string
		options: readonly ConfigOption[]
	}) {
		return setOption({ rpc, sessionId, ...set })
	}

	const afterModel = await setOf({
		id: offered.id,
		value: resolved.model,
		options: params.advertised,
	})
	if ('refusal' in afterModel) return afterModel

	const effortOption = configOptionOf({ options: afterModel.options, id: configIds.effort, by })
	if (effortOption === undefined && resolved.effort !== undefined)
		return refusalOf({
			refusal: 'effort-not-offered',
			detail: `${resolved.model} offers no option ${CONFIG_LOOKUP_WORDS[by]} ${configIds.effort}`,
		})
	let options = afterModel.options
	let effort: string | undefined
	if (effortOption !== undefined) {
		effort = resolved.effort ?? profile.defaultEffort
		const afterEffort = await setOf({ id: effortOption.id, value: effort, options })
		if ('refusal' in afterEffort) return afterEffort
		options = afterEffort.options
	}

	const modeOption = configOptionOf({ options, id: configIds.mode, by })
	const modeId = modeOption?.id ?? configIds.mode
	const modeLabel =
		modeOption === undefined
			? `${configIds.mode} (no option ${CONFIG_LOOKUP_WORDS[by]} ${configIds.mode} advertised)`
			: undefined
	const afterMode = await setOf({ id: modeId, label: modeLabel, value: profile.askMode, options })
	if ('refusal' in afterMode) return afterMode
	return {
		model: resolved.model,
		...(effort === undefined ? {} : { effort }),
		mode: profile.askMode,
		modeOptionId: modeId,
	}
}

/** One `set_config_option`: the options it answered with, or `config-not-applied` when it errored or shows another value. */
export async function setOption(params: {
	rpc: JsonRpcConnection
	sessionId: string
	id: string
	/** What the refusal detail calls the option (default its id). */
	label?: string | undefined
	value: string
}): Promise<{ options: readonly ConfigOption[] } | RunnerRefusal> {
	const { rpc, sessionId, id, value } = params
	const label = params.label ?? id
	const answer = await rpc.request({
		method: ACP_METHODS.setConfigOption,
		params: { sessionId, configId: id, value },
	})
	if ('error' in answer)
		return refusalOf({ refusal: 'config-not-applied', detail: `${label}: ${answer.error.message}` })
	const options = configOptionsOf({ answer: answer.result })
	const current = configOptionOf({ options, id })?.currentValue
	if (current !== value)
		return refusalOf({
			refusal: 'config-not-applied',
			detail: `${label}: asked ${value}, the agent shows ${String(current)}`,
		})
	return { options }
}
