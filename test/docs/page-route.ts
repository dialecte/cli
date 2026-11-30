import { join } from 'node:path'

/**
 * The `doc/` file a site route names: `/` the home page, `/x/` an index, `/x` a page; an anchor and a `.html` ending
 * are left out (`/guide/concepts#the-base-branch` is `doc/guide/concepts.md`).
 */
export function pageFileOfRoute(route: string): string {
	const docFolder = join(import.meta.dirname, '..', '..', 'doc')
	const path = route.split('#')[0].replace(/\.html$/, '')
	if (path === '/' || path === '') return join(docFolder, 'index.md')
	if (path.endsWith('/')) return join(docFolder, `${path.slice(1)}index.md`)
	return join(docFolder, `${path.slice(1)}.md`)
}
