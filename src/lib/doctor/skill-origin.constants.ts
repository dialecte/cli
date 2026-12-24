/** The folder whose last occurrence in a link target names the package the link points into. */
export const MODULES_FOLDER = 'node_modules'

/** A synced link that no longer resolves. */
export function danglingLinkItem(params: { name: string }): string {
	return `${params.name} is a dangling link`
}

/** A synced link into a package other than the one that now ships the skill. */
export function movedLinkItem(params: {
	name: string
	linkedInto: string
	origin: string
}): string {
	return `${params.name} linked into ${params.linkedInto}, ${params.origin} now ships it`
}

/** A synced copy taken from a package other than the one that now ships the skill. */
export function movedCopyItem(params: {
	name: string
	copiedFrom: string
	origin: string
}): string {
	return `${params.name} copied from ${params.copiedFrom}, ${params.origin} now ships it`
}

/** A synced copy of another version than the installed one. */
export function versionCopyItem(params: {
	name: string
	origin: string
	recorded: string | undefined
	installed: string
}): string {
	return `${params.name} of ${params.origin} ${params.recorded ?? 'an unknown version'}, ${params.installed} installed`
}
