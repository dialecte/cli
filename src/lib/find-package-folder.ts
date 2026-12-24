import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The folder of the nearest package.json above `startFolder`; by default this file's folder, so the cli's own
 * package. Throws when no package.json is above it.
 */
export function findPackageFolder(params: { startFolder?: string } = {}): string {
	const startFolder = params.startFolder ?? dirname(fileURLToPath(import.meta.url))
	let folder = startFolder
	while (!existsSync(join(folder, 'package.json'))) {
		const parent = dirname(folder)
		if (parent === folder)
			throw new Error(`no package.json above ${startFolder}: cannot read the cli version`)
		folder = parent
	}
	return folder
}
