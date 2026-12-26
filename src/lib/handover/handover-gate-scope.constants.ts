/** The wordings of what `handover run` reads of the package's gate before its guards. */

/** `handover run` on a package whose gate config the cli cannot run: `{message}` is the `GateConfigError`'s. */
export const HANDOVER_GATE_CONFIG_REFUSAL =
	'handover run: {message}; nothing staged, nothing committed: fix dialecte.gate in package.json, then run it again'

/** `handover run` on a package whose package.json cannot be read: `{problem}` is the manifest reader's sentence. */
export const HANDOVER_MANIFEST_REFUSAL =
	'handover run: {problem}; nothing staged, nothing committed: fix package.json, then run it again'

/** `handover run` on a repository without package.json whose dialecte.json cannot be read: `{problem}` is the step source's refusal. */
export const HANDOVER_DIALECTE_JSON_REFUSAL =
	'handover run: {problem}; nothing staged, nothing committed: fix dialecte.json, then run it again'
