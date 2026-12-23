/** The `host-seam` rule's words and the files that hold it. */
import type { HostSeamFindingKind } from '../host/host-seam.types.ts'

/** What each kind of breach breaks and where it belongs; `{text}` is the literal, specifier, identifier or path. */
export const HOST_SEAM_MESSAGES: Readonly<Record<HostSeamFindingKind, string>> = {
	'tool-literal':
		"the vendor's tool {text} outside its folder: run it through the host adapter (src/lib/host/<vendor>/)",
	'vendor-import':
		"an import of the vendor's folder ({text}) from outside it: go through the generic host files",
	'config-import':
		'a config file importing {text}: the config folder reads of the host only host.constants.ts',
	'noun-identifier':
		"the vendor's change-request noun in the identifier {text}: name it with the host's own words",
	'noun-path':
		"the vendor's change-request noun in the file path {text}: name it with the host's own words",
	'noun-text':
		"the vendor's change-request noun printed in {text}: print the host's noun (HostNouns) instead",
}

/** The rule's own files start with this path from the package root: the rule's name, after `check-`. */
export const HOST_SEAM_RULE_FILE_PREFIX = 'src/lib/rules/check-host-seam.'
