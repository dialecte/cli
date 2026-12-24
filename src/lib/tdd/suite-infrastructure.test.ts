/**
 * The suite infrastructure of a package: the setup files its vitest configs name and the test helpers they import,
 * read through the presence map, also where the repository has no commit yet.
 */
import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { listSuiteInfrastructure } from './suite-infrastructure.ts'

import { describe, expect, it } from 'vitest'

describe('listSuiteInfrastructure', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('P-3 a repository with no commit -> the setup file and the helper it imports', () => {
		// an orphan branch with its only file removed: HEAD names no commit yet
		const root = initializeRepository({ root: temporaryFolder('dialecte-unborn-') })
		git({ root, args: ['checkout', '-q', '--orphan', 'unborn'] })
		git({ root, args: ['rm', '-rfq', '.'] })
		writeFiles({
			root,
			files: {
				'vitest.config.ts': "export default { test: { setupFiles: ['./src/setup.ts'] } }\n",
				'src/setup.ts': "import './helper.ts'\n",
				'src/helper.ts': 'export const helper = 1\n',
			},
		})

		const files = listSuiteInfrastructure({
			root,
			isTestSupport: (file) => file === 'src/helper.ts',
		})

		expect([...files].sort()).toEqual(['src/helper.ts', 'src/setup.ts'])
	})
})
