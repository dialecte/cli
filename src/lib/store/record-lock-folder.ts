/** Where the record lock of a review record lives (D1), from the record's path alone. */
import { dirname } from 'node:path'

import { lotFolderOf } from './lot-folder.ts'

/**
 * The folder that holds the record lock of the review record file at `path`, from the path alone (never the cwd): the
 * lot folder when the record's folder is one, else the record's own folder, a hand-over folder of no lot, where the
 * lock lives with the record it guards.
 *
 * @intent find the folder of the record lock for a review record
 * @internal
 */
export function lockFolderOfRecordFile(params: { path: string }): string {
	const folder = dirname(params.path)
	return lotFolderOf({ folder }) ?? folder
}
