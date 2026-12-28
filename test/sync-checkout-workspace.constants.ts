/** The package of the sync-checkout cases: what it commits, and its one dependency as installed. */
export const APP_FILES: Readonly<Record<string, string>> = {
	'package.json': '{ "name": "app", "dependencies": { "demo-package": "1" } }\n',
	'.gitignore': 'node_modules/\n',
}

export const INSTALLED_FILES: Readonly<Record<string, string>> = {
	'node_modules/demo-package/package.json': '{ "name": "demo-package", "version": "1.0.0" }\n',
	'node_modules/demo-package/skills/demo/SKILL.md': '---\nname: demo\ndescription: Use it.\n---\n',
}
