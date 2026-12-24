/**
 * `dialecte skills sync`: gather the skills shipped in `skills/<name>/SKILL.md` by the app's dependencies
 * (or by every repository of a local workspace with `--from`) and install them into the agents' skill
 * folders.
 *
 * Sync only ever replaces or removes what it installed itself: a link listed in its manifest (or, not in
 * the manifest, one resolving to the very skill folder it is installing), or a copy carrying its marker
 * file. A folder without the marker is never touched, whatever the manifest says; a link not in the
 * manifest that points elsewhere is never touched either. Both are reported as conflicts. Links are
 * unlinked, never followed.
 */
import {
	cpSync,
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	readlinkSync,
	rmSync,
	statSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from 'node:fs'
import { basename, dirname, join, parse, relative, resolve } from 'node:path'

import { isPresent, realPathOf } from '../file-system.ts'
import { CLI_PACKAGE } from './cli-invocations.constants.ts'
import { CONTRIBUTOR_AUDIENCE, SKILL_NAME_PATTERN, SKILLS_FOLDER } from './skill-file.constants.ts'
import { readFrontmatter } from './skill-file.ts'
import {
	COPY_EXCLUDED_FOLDERS,
	COPY_MARKER_FILE,
	MANIFEST_FILE,
	SKILL_ORIGIN_KINDS,
} from './sync-skills.constants.ts'

import type {
	AudienceSelection,
	DiscoveredSkillSources,
	IgnoredSkillSource,
	PackageOrigin,
	SkillOriginKind,
	SkillSource,
	SyncedVersions,
	SyncManifest,
	SyncMode,
	SyncReport,
} from './sync-skills.types.ts'

/**
 * The skills to sync: the cwd package's own `skills/` folder (when the cwd has a package.json), the installed
 * dependencies (or, with `from`, every folder of a workspace), then the running cli package for the names no
 * other origin ships (never with `from`). A folder reached twice (same real path) is read once. A name shipped
 * by two origins takes the cli's copy and reports the others as ignored; any other duplicate throws.
 */
export function discoverSkillSources(params: {
	cwd: string
	from?: string
	/** Absolute path of the running cli's package folder. */
	runningPackage?: string
}): DiscoveredSkillSources {
	const { cwd, from } = params
	const { origins: shippingOrigins, missingDependencies } = from
		? { origins: workspaceOrigins(from), missingDependencies: [] }
		: installedOrigins(cwd)
	const origins = uniqueByRealPath([...ownOrigin(cwd), ...shippingOrigins])
	const { sources, ignored } = resolveDuplicates(origins.flatMap(skillsOf))
	const running =
		from === undefined && params.runningPackage !== undefined
			? runningPackageSources({
					cwd,
					folder: params.runningPackage,
					origins,
					sources,
				})
			: []
	return {
		sources: [...sources, ...running],
		missingDependencies,
		ignored,
		fromRunningPackage: running.map((source) => source.name),
	}
}

/** The cwd package itself, named by its package.json: none when the cwd has no package.json. */
function ownOrigin(cwd: string): PackageOrigin[] {
	if (!existsSync(join(cwd, 'package.json'))) return []
	return [{ origin: originNameOf(cwd), folder: cwd, kind: 'own' }]
}

/** The installed folder of each dependency of the cwd package, and the dependencies not installed. */
function installedOrigins(cwd: string): {
	origins: PackageOrigin[]
	missingDependencies: string[]
} {
	const origins: PackageOrigin[] = []
	const missingDependencies: string[] = []
	for (const name of dependencyNames(cwd)) {
		const folder = findInstalledPackage({ cwd, name })
		if (folder) origins.push({ origin: name, folder, kind: 'installed' })
		else missingDependencies.push(name)
	}
	return { origins, missingDependencies }
}

/** Every folder of a workspace, by folder name, each named by its package.json; one package name twice throws. */
function workspaceOrigins(from: string): PackageOrigin[] {
	const origins = readdirSync(from, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
		.map((entry) => entry.name)
		.sort()
		.map((folderName) => ({
			origin: originNameOf(join(from, folderName)),
			folder: join(from, folderName),
			kind: 'workspace' as const,
		}))
	const folderByOrigin = new Map<string, string>()
	for (const { origin, folder } of origins) {
		const previous = folderByOrigin.get(origin)
		if (previous)
			throw new Error(
				`two workspace folders named ${origin}: ${basename(previous)} and ${basename(folder)}`,
			)
		folderByOrigin.set(origin, folder)
	}
	return origins
}

/** A folder's package.json `name`; the folder name when it has none. */
function originNameOf(folder: string): string {
	const path = join(folder, 'package.json')
	const name: unknown = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).name : undefined
	return typeof name === 'string' ? name : basename(folder)
}

/** The first origin of each real folder. */
function uniqueByRealPath(origins: readonly PackageOrigin[]): PackageOrigin[] {
	const seen = new Set<string>()
	return origins.filter(function isFirstOfItsFolder({ folder }) {
		const real = realPathOf(folder)
		if (seen.has(real)) return false
		seen.add(real)
		return true
	})
}

/** One source per name: the cli's copy wins a name two origins ship; any other duplicate throws. */
function resolveDuplicates(all: readonly SkillSource[]): {
	sources: SkillSource[]
	ignored: IgnoredSkillSource[]
} {
	const byName = new Map<string, SkillSource[]>()
	for (const source of all) byName.set(source.name, [...(byName.get(source.name) ?? []), source])
	const sources: SkillSource[] = []
	const ignored: IgnoredSkillSource[] = []
	for (const [name, shipping] of byName) {
		const [first, second] = shipping
		const cliCopies = shipping.filter((source) => source.origin === CLI_PACKAGE)
		if (second && cliCopies.length !== 1)
			throw new Error(
				cliCopies.length > 1
					? `skill "${name}" is shipped by two copies of ${CLI_PACKAGE}: ${cliCopies.map((source) => source.path).join(' and ')}`
					: `skill "${name}" is shipped by both ${first.origin} and ${second.origin}`,
			)
		const kept = second ? cliCopies[0] : first
		sources.push(kept)
		for (const source of shipping)
			if (source !== kept) ignored.push({ name, origin: source.origin, kept: kept.origin })
	}
	return { sources, ignored }
}

/** The running cli's skills no other origin ships; none when the cwd is the cli itself or its folder is already one of the origins. */
function runningPackageSources(params: {
	cwd: string
	folder: string
	origins: readonly PackageOrigin[]
	sources: readonly SkillSource[]
}): SkillSource[] {
	if (cwdIsTheCli({ cwd: params.cwd })) return []
	const real = realPathOf(params.folder)
	if (params.origins.some(({ folder }) => realPathOf(folder) === real)) return []
	const shipped = new Set(params.sources.map((source) => source.name))
	return skillsOf({ origin: CLI_PACKAGE, folder: params.folder, kind: 'running' }).filter(
		(source) => !shipped.has(source.name),
	)
}

/** The cwd package is the cli: its own skills folder is the truth, so the running package must not bring back a deleted skill. */
function cwdIsTheCli(params: { cwd: string }): boolean {
	return ownOrigin(params.cwd).some(({ origin }) => origin === CLI_PACKAGE)
}

/** The packages `cwd`'s package.json depends on (dependencies, dev and peer), each once. */
export function dependencyNames(cwd: string): string[] {
	const manifest = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'))
	return [
		...new Set([
			...Object.keys(manifest.dependencies ?? {}),
			...Object.keys(manifest.devDependencies ?? {}),
			...Object.keys(manifest.peerDependencies ?? {}),
		]),
	]
}

/** Node's lookup: `node_modules/<name>` in the folder or any parent (hoisted by workspaces). */
export function findInstalledPackage(params: { cwd: string; name: string }): string | undefined {
	let folder = params.cwd
	const { root } = parse(folder)
	for (;;) {
		const candidate = join(folder, 'node_modules', params.name)
		if (existsSync(candidate)) return candidate
		if (folder === root) return undefined
		folder = dirname(folder)
	}
}

function skillsOf(params: PackageOrigin): SkillSource[] {
	const skillsFolder = join(params.folder, SKILLS_FOLDER)
	if (!existsSync(skillsFolder)) return []
	const version = packageVersion(params.folder)
	return readdirSync(skillsFolder, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && isFile(join(skillsFolder, entry.name, 'SKILL.md')))
		.map((entry) => ({
			name: entry.name,
			path: join(skillsFolder, entry.name),
			origin: params.origin,
			kind: params.kind,
			...(version === undefined ? {} : { version }),
			audience: audienceOf(join(skillsFolder, entry.name, 'SKILL.md')),
		}))
}

function isFile(path: string): boolean {
	return existsSync(path) && statSync(path).isFile()
}

/** A SKILL.md that cannot be read is a consumer skill: sync and doctor never stop on it. */
function audienceOf(skillFile: string): SkillSource['audience'] {
	try {
		const { audience } = readFrontmatter(readFileSync(skillFile, 'utf8'))
		return audience === CONTRIBUTOR_AUDIENCE ? 'contributor' : 'consumer'
	} catch {
		return 'consumer'
	}
}

/** A consumer sync installs the consumer skills; a contributing sync installs every skill. */
export function selectAudience(params: {
	sources: readonly SkillSource[]
	contributing: boolean
}): AudienceSelection {
	if (params.contributing) return { selected: [...params.sources], leftOut: [] }
	return {
		selected: params.sources.filter((source) => source.audience === 'consumer'),
		leftOut: params.sources.filter((source) => source.audience === 'contributor'),
	}
}

function packageVersion(folder: string): string | undefined {
	const path = join(folder, 'package.json')
	if (!existsSync(path)) return undefined
	const version: unknown = JSON.parse(readFileSync(path, 'utf8')).version
	return typeof version === 'string' ? version : undefined
}

export function syncSkills(params: {
	sources: readonly SkillSource[]
	targetFolders: readonly string[]
	mode: SyncMode
	/** Keep previously installed skills no source ships now (some dependency could not be found). */
	keepUnshipped?: boolean
	/** The model vendor to remember; the one already in a manifest stays when not given. */
	vendor?: string
	/** Skills shipped but left out of this sync (contributor skills): removed even when unshipped ones are kept. */
	leftOut?: readonly string[]
	/** Remembered in the manifest: the sync installed the contributor skills too. */
	contributing?: boolean
}): SyncReport {
	const report: SyncReport = { installed: [], removed: [], conflicts: [] }
	const shipped = new Set(params.sources.map((source) => source.name))

	for (const targetFolder of params.targetFolders) {
		mkdirSync(targetFolder, { recursive: true })
		const previous = readSyncManifest(targetFolder)
		const previouslyInstalled = previous.installed
		const installed: string[] = []
		const versions: SyncedVersions = {}
		try {
			for (const name of previouslyInstalled.filter((name) => !shipped.has(name))) {
				const entry = join(targetFolder, name)
				if (
					!isOwnedEntry({
						path: entry,
						name,
						listedInManifest: true,
						sourcePath: undefined,
					})
				)
					continue
				if (params.keepUnshipped && !params.leftOut?.includes(name)) {
					installed.push(name)
					if (previous.versions[name]) versions[name] = previous.versions[name]
					continue
				}
				removeEntry(entry)
				addOnce({ list: report.removed, value: name })
			}

			for (const source of params.sources) {
				const destination = join(targetFolder, source.name)
				if (isPresent(destination)) {
					const listedInManifest = previouslyInstalled.includes(source.name)
					if (
						!isOwnedEntry({
							path: destination,
							name: source.name,
							listedInManifest,
							sourcePath: source.path,
						})
					) {
						report.conflicts.push(destination)
						continue
					}
					removeEntry(destination)
				}
				install({ source, destination, mode: params.mode })
				installed.push(source.name)
				if (source.version !== undefined)
					versions[source.name] = {
						package: source.origin,
						version: source.version,
						kind: source.kind,
					}
				addOnce({ list: report.installed, value: source.name })
			}
		} finally {
			writeSyncManifest({
				folder: targetFolder,
				manifest: {
					installed,
					versions,
					vendor: params.vendor ?? previous.vendor,
					...(params.contributing ? { contributing: true as const } : {}),
					stationAgents: previous.stationAgents,
					sessionCheck: previous.sessionCheck,
					settingsCreated: previous.settingsCreated,
					sessionCheckInserted: previous.sessionCheckInserted,
				},
			})
		}
	}
	return report
}

/**
 * Ours: a link listed in the manifest, or one resolving to the exact skill folder being installed (a
 * sync interrupted before writing its manifest); or a copy carrying the marker. Never a plain folder,
 * never a link the user pointed elsewhere.
 */
function isOwnedEntry(params: {
	path: string
	name: string
	listedInManifest: boolean
	/** The skill folder being installed at `path`; undefined when removing an unshipped skill. */
	sourcePath: string | undefined
}): boolean {
	if (!SKILL_NAME_PATTERN.test(params.name) || !isPresent(params.path)) return false
	if (lstatSync(params.path).isSymbolicLink())
		return (
			params.listedInManifest ||
			resolve(dirname(params.path), readlinkSync(params.path)) === params.sourcePath
		)
	return existsSync(join(params.path, COPY_MARKER_FILE))
}

function install(params: { source: SkillSource; destination: string; mode: SyncMode }): void {
	if (params.mode === 'link') {
		try {
			symlinkSync(
				relative(dirname(params.destination), params.source.path),
				params.destination,
				'dir',
			)
			return
		} catch (error) {
			// Windows without Developer Mode refuses symlinks: fall back to a copy.
			if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error
		}
	}
	cpSync(params.source.path, params.destination, {
		recursive: true,
		filter: function keepOutsideExcludedFolders(path: string): boolean {
			return !COPY_EXCLUDED_FOLDERS.includes(relative(params.source.path, path).split(/[\\/]/)[0])
		},
	})
	writeFileSync(join(params.destination, COPY_MARKER_FILE), `${params.source.origin}\n`)
}

/** The manifest a sync wrote in a target folder; empty when there is none. */
export function readSyncManifest(targetFolder: string): SyncManifest {
	const path = join(targetFolder, MANIFEST_FILE)
	if (!existsSync(path)) return { installed: [], versions: {} }
	const manifest: {
		installed?: unknown
		versions?: unknown
		vendor?: unknown
		contributing?: unknown
		stationAgents?: unknown
		sessionCheck?: unknown
		settingsCreated?: unknown
		sessionCheckInserted?: unknown
	} = JSON.parse(readFileSync(path, 'utf8'))
	const installed = Array.isArray(manifest.installed)
		? manifest.installed.filter(
				(name): name is string => typeof name === 'string' && SKILL_NAME_PATTERN.test(name),
			)
		: []
	const versions: SyncedVersions = {}
	if (typeof manifest.versions === 'object' && manifest.versions !== null)
		for (const [name, entry] of Object.entries(manifest.versions))
			if (isSyncedVersion(entry)) versions[name] = entry
	const stationAgents = Array.isArray(manifest.stationAgents)
		? manifest.stationAgents.filter((name): name is string => typeof name === 'string')
		: undefined
	return {
		installed,
		versions,
		...(typeof manifest.vendor === 'string' ? { vendor: manifest.vendor } : {}),
		...(manifest.contributing === true ? { contributing: true as const } : {}),
		...(stationAgents ? { stationAgents } : {}),
		...(manifest.sessionCheck === true ? { sessionCheck: true as const } : {}),
		...(manifest.settingsCreated === true ? { settingsCreated: true as const } : {}),
		...(typeof manifest.sessionCheckInserted === 'string'
			? { sessionCheckInserted: manifest.sessionCheckInserted }
			: {}),
	}
}

/** Writes the manifest of a skills folder; an empty `versions`, an unset or empty field is left out. */
export function writeSyncManifest(params: {
	folder: string
	manifest: Omit<SyncManifest, 'versions'> & Partial<Pick<SyncManifest, 'versions'>>
}): void {
	const {
		versions,
		vendor,
		contributing,
		stationAgents,
		sessionCheck,
		settingsCreated,
		sessionCheckInserted,
		installed,
	} = params.manifest
	const written = {
		installed,
		...(versions && Object.keys(versions).length ? { versions } : {}),
		...(vendor === undefined ? {} : { vendor }),
		...(contributing ? { contributing } : {}),
		...(stationAgents?.length ? { stationAgents } : {}),
		...(sessionCheck ? { sessionCheck } : {}),
		...(settingsCreated ? { settingsCreated } : {}),
		...(sessionCheckInserted ? { sessionCheckInserted } : {}),
	}
	writeFileSync(join(params.folder, MANIFEST_FILE), `${JSON.stringify(written, null, '\t')}\n`)
}

/** Writes the vendor into the manifest of a skills folder, leaving the rest of it as it is. */
export function rememberVendor(params: { folder: string; vendor: string }): void {
	writeSyncManifest({
		folder: params.folder,
		manifest: { ...readSyncManifest(params.folder), vendor: params.vendor },
	})
}

function isOriginKind(value: unknown): value is SkillOriginKind {
	return SKILL_ORIGIN_KINDS.some((kind) => kind === value)
}

function isSyncedVersion(value: unknown): value is SyncedVersions[string] {
	return (
		typeof value === 'object' &&
		value !== null &&
		'package' in value &&
		typeof value.package === 'string' &&
		'version' in value &&
		typeof value.version === 'string' &&
		'kind' in value &&
		isOriginKind(value.kind)
	)
}

/** A symlink is unlinked, never followed: the source folder must survive. */
function removeEntry(path: string): void {
	if (lstatSync(path).isSymbolicLink()) unlinkSync(path)
	else rmSync(path, { recursive: true })
}

function addOnce(params: { list: string[]; value: string }): void {
	if (!params.list.includes(params.value)) params.list.push(params.value)
}
