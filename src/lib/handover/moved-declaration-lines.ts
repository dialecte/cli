/** The lines `handover run` prints for the lot files a move handled. */
import {
	LANDED_LOT_FILE,
	LOT_FILE_CHANGED_DURING_HANDOVER,
	LOT_FILE_KEPT,
	LOT_FILE_NOT_ARCHIVED,
	LOT_FILE_NOT_EMPTIED_REFUSED,
	LOT_FILE_NOT_EMPTIED_THROWN,
	LOT_FILE_NOT_OWNED,
} from './archived-declarations.constants.ts'
import { archivedDeclarationPath } from './archived-declarations.ts'
import { ARCHIVED_LOT_FILE, LOT_FILE_ARCHIVED } from './handover.constants.ts'

import type { MovedDeclaration } from './archived-declarations.types.ts'

/**
 * One line per lot file a move archived (its archive), archived but could not empty (why), failed to archive (why),
 * or left non-empty as it is (why);
 * none for the rest.
 * @intent print what a hand-over move did to the lot files
 * @internal
 */
export function movedDeclarationLines(params: {
	moved: readonly MovedDeclaration[]
	folder: string
}): string[] {
	return params.moved.flatMap(function movedLine(declaration): string[] {
		const { decision, file, packagePath } = declaration
		const { folder } = params
		if (declaration.notEmptied === 'refused')
			return [
				LOT_FILE_NOT_EMPTIED_REFUSED.replace('{archive}', () => declaration.archive).replace(
					'{reason}',
					() => declaration.failure ?? '',
				),
			]
		if (declaration.notEmptied === 'thrown')
			return [
				LOT_FILE_NOT_EMPTIED_THROWN.replace('{archive}', () => declaration.archive).replace(
					'{reason}',
					() => declaration.failure ?? '',
				),
			]
		if (declaration.notEmptied === 'changed')
			return [
				LOT_FILE_CHANGED_DURING_HANDOVER.replace('{path}', () => file).replace(
					'{archive}',
					() => declaration.archive,
				),
			]
		if (declaration.failure)
			return [
				LOT_FILE_NOT_ARCHIVED.replace('{path}', () => file).replace(
					'{reason}',
					() => declaration.failure ?? '',
				),
			]
		if (decision.kind === 'write')
			return [LOT_FILE_ARCHIVED.replace('{path}', () => declaration.archive)]
		if (decision.kind === 'untouched' && !declaration.empty)
			return [LOT_FILE_NOT_OWNED.replace('{path}', () => file)]
		if (decision.kind === 'keep')
			return [
				LOT_FILE_KEPT.replace('{path}', () => file)
					.replace('{archived}', () =>
						archivedDeclarationPath({ folder, packagePath, name: ARCHIVED_LOT_FILE }),
					)
					.replace('{landed}', () =>
						archivedDeclarationPath({ folder, packagePath, name: LANDED_LOT_FILE }),
					),
			]
		return []
	})
}
