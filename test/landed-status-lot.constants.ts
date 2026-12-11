/** The CI-first lot `lot status` reads once landed, in the tests of its next line. */

/** A workflow whose `ci-ok` job runs on pull requests and merge groups: the repository lands lots through change requests. */
export const CI_FIRST_WORKFLOW = [
	'name: ci',
	'on: [pull_request, merge_group]',
	'jobs:',
	'  ci-ok:',
	'    name: ci-ok',
	'',
].join('\n')

/** The change request the landing record names. */
export const LANDED_CHANGE_REQUEST = { number: 7, url: 'https://host.test/pull/7' }
