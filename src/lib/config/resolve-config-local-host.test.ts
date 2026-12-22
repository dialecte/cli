/** A refused local file brings no `host`: an origin no vendor serves stays unserved, the selection fails closed. */
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { vendorOrRefusalOf } from '../host/select-host.ts'
import { createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { trackLocalFile } from './__tests__/tracked-local-file.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

describe('host selection over a tracked local file', { timeout: STORE_CASE_TIMEOUT }, () => {
	afterEach(() => {
		vi.unstubAllEnvs()
	})

	it('R9 a tracked local file setting host to a known vendor, an origin no vendor serves -> the no-vendor refusal, no vendor chosen', () => {
		const workspace = createSettingsWorkspace({
			origin: 'https://git.company.com/team/repo.git',
			local: 'schema: 1\nhost: github\n',
		})
		trackLocalFile(workspace)
		vi.stubEnv('HOME', workspace.home)
		vi.stubEnv('XDG_CONFIG_HOME', workspace.environment.XDG_CONFIG_HOME)

		expect(vendorOrRefusalOf({ root: workspace.root })).toEqual({
			refusal:
				'no host vendor for git.company.com: it is none of the known vendors (github); set the key `host` to one of them in the personal config.yml',
		})
	})
})
