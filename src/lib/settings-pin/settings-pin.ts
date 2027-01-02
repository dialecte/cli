/**
 * The settings of a root hashed in two halves: the repository half (`code`, `profiles`, `policy`) and the
 * personal half. Old homes are never refused.
 */
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { stableJson } from '../../factory/stable-json.ts'
import { CONFIG_KEYS } from '../config/config-keys.constants.ts'
import { ConfigRefusal } from '../config/config-refusal.ts'
import { resolveConfig } from '../config/resolve-config.ts'
import { sha256Of } from '../corpus/corpus-lock.ts'
import { errorReasonOf } from '../error-reason.ts'
import { errorCodeOf } from '../file-system.ts'
import { DIALECTE_JSON_FILE } from '../gate/step-source.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { PACKAGE_MANIFEST_FILE } from '../package-json.constants.ts'
import { readManifest } from '../package-json.ts'
import { STATIONS } from '../stations/station-agents.constants.ts'
import { SETTINGS_PIN_TEXTS } from './settings-pin.constants.ts'

import type { ConfigClass, ConfigValue } from '../config/config.types.ts'
import type { SettingsPinRead } from './settings-pin.types.ts'

/** The settings of `root` hashed in two halves, or the refusal of the settings. */
export function settingsPinOf(params: { root: string }): SettingsPinRead {
	const { root } = params
	try {
		const resolved = resolveConfig({
			root,
			environment: process.env,
			platform: process.platform,
			home: homedir(),
		})
		if (resolved.refusals.length > 0)
			return { refused: new ConfigRefusal(resolved.refusals).message }
		const packageJson = packageFieldOf({ root })
		if ('refused' in packageJson) return packageJson
		const dialecteJson = dialecteJsonOf({ root })
		if ('refused' in dialecteJson) return dialecteJson
		const dialecterc = layerValuesOf({ values: resolved.values, layer: 'project' })
		const personal = layerValuesOf({ values: resolved.values, layer: 'personal' })
		return {
			repository: {
				code: hashOf({
					packageJson: packageJson.field,
					dialecteJson: dialecteJson.text,
					dialecterc,
				}),
				profiles: hashOf(STATIONS.map(({ name, tier, access }) => ({ name, tier, access }))),
				policy: resolved.policy?.digest ?? null,
			},
			personal: { personal: hashOf(personal) },
		}
	} catch (error) {
		return { refused: errorReasonOf(error) }
	}
}

/** package.json `"dialecte"`, null without one, or why the file does not read. */
function packageFieldOf(params: { root: string }): { field: unknown } | { refused: string } {
	try {
		const read = readManifest(params)
		if ('unread' in read) return { refused: read.unread.text }
		return { field: read.manifest.dialecte ?? null }
	} catch (error) {
		return unreadSettingsOf({ path: join(params.root, PACKAGE_MANIFEST_FILE), error })
	}
}

/** The text of dialecte.json, never parsed; null without the file, or why it does not read. */
function dialecteJsonOf(params: { root: string }): { text: string | null } | { refused: string } {
	const path = join(params.root, DIALECTE_JSON_FILE)
	try {
		return { text: readFileSync(path, 'utf8') }
	} catch (error) {
		if (errorCodeOf(error) === 'ENOENT') return { text: null }
		return unreadSettingsOf({ path, error })
	}
}

function unreadSettingsOf(params: { path: string; error: unknown }): { refused: string } {
	const values = { path: params.path, reason: errorReasonOf(params.error) }
	return { refused: fillMessage({ template: SETTINGS_PIN_TEXTS.unreadSettings, values }) }
}

/** The values of the keys of one class, by key. */
function layerValuesOf(params: {
	values: readonly ConfigValue[]
	layer: ConfigClass
}): Record<string, unknown> {
	const keys = new Set<string>(
		CONFIG_KEYS.filter((spec) => spec.layer === params.layer).map((spec) => spec.key),
	)
	return Object.fromEntries(
		params.values.filter((value) => keys.has(value.key)).map((value) => [value.key, value.value]),
	)
}

function hashOf(value: unknown): string {
	return sha256Of(stableJson(value))
}
