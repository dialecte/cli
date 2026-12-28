/** Which skill pages a package holds, and which `api.json` files they ask for. */
import { dirname } from 'node:path'

import { GENERATED_MARKER_PATTERN } from '../skills/generated-blocks.constants.ts'
import { SKILLS_FOLDER } from '../skills/skill-file.constants.ts'
import { API_JSON_FILE } from './api-json.constants.ts'

/** A skill page, by its path from the package's root: markdown under `skills/<name>/`, evals left out. */
export function isSkillPagePath(file: string): boolean {
	const [folder, , first, ...rest] = file.split('/')
	if (folder !== SKILLS_FOLDER || first === undefined) return false
	return file.endsWith('.md') && !(first === 'evals' && rest.length > 0)
}

/** The `api.json` path beside every page holding the generated `api` block. */
export function apiJsonFilesOf(params: {
	pages: ReadonlyArray<{ file: string; markdown: string }>
}): string[] {
	const files = params.pages
		.filter((page) => holdsApiBlock(page.markdown))
		.map((page) => `${dirname(page.file)}/${API_JSON_FILE}`)
	return [...new Set(files)]
}

function holdsApiBlock(markdown: string): boolean {
	return [...markdown.matchAll(GENERATED_MARKER_PATTERN)].some((marker) => marker[1] === 'api')
}
