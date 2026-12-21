/** The files a station-tree lot's repository commits before any station runs. */
export const STATION_TREE_COMMITTED_FILES: Readonly<Record<string, string>> = {
	'package.json': '{ "name": "scratch", "type": "module" }\n',
	'.gitignore': 'dist/\n',
	'src/a.ts': 'export const a = 1\n',
	'src/a.test.ts': "import { a } from './a.ts'\nvoid a\n",
}

/** The message of the commit that holds them. */
export const STATION_TREE_COMMIT_MESSAGE = 'station tree fixture'

/** The station the anchor end of a station-tree lot names. */
export const STATION_TREE_ANCHOR_STATION = 'test-reviewer'
