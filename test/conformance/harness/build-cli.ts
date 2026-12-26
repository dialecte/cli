/** Builds the cli of this checkout into a folder of the run, so the suite never runs the checkout's `dist/`. */
import { execFile } from 'node:child_process'
import { copyFileSync, readFileSync, statSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'

import { PACKAGE_MANIFEST_FILE } from '../../../src/lib/package-json.constants.ts'
import { OUT_DIR, OUT_DIR_FLAG } from '../../../src/lib/release/build-swap.constants.ts'
import { MAX_OUTPUT_BYTES } from '../../forged-cli-run.constants.ts'
import {
	BUILD_TIMEOUT_MS,
	BUILT_BIN,
	DEPENDENCIES_FOLDER,
	NO_DECLARATIONS_FLAG,
	PACKAGE_ROOT,
	TSUP_BIN,
} from './build-cli.constants.ts'

/** The bundle and the package's shipped folders laid out in `folder`; the path of its bin. */
export async function buildCli(params: { folder: string }): Promise<string> {
	const bin = join(params.folder, BUILT_BIN)
	await promisify(execFile)(
		process.execPath,
		[TSUP_BIN, OUT_DIR_FLAG, dirname(bin), NO_DECLARATIONS_FLAG],
		{ cwd: PACKAGE_ROOT, timeout: BUILD_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES },
	)
	copyFileSync(
		join(PACKAGE_ROOT, PACKAGE_MANIFEST_FILE),
		join(params.folder, PACKAGE_MANIFEST_FILE),
	)
	for (const name of [DEPENDENCIES_FOLDER, ...shippedFolders()])
		symlinkSync(join(PACKAGE_ROOT, name), join(params.folder, name), 'junction')
	return bin
}

/** The folders the manifest's `files` ships, beside the build's own. */
function shippedFolders(): string[] {
	const manifest: { files: string[] } = JSON.parse(
		readFileSync(join(PACKAGE_ROOT, PACKAGE_MANIFEST_FILE), 'utf8'),
	)
	return manifest.files.filter(function isFolderBesideTheBuild(entry) {
		// a `!` entry leaves files out; it names no path of its own
		if (entry.startsWith('!') || entry === OUT_DIR) return false
		return statSync(join(PACKAGE_ROOT, entry)).isDirectory()
	})
}
