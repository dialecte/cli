/**
 * The type exports of `@dialecte/cli/lookups` the described element needs: what `describeElement` takes and
 * returns, and the description types `ElementDescription` is made of.
 */
export const LOOKUP_TYPE_EXPORTS: readonly string[] = [
	'AttributeDescription',
	'ChildDescription',
	'ElementDescription',
	'LoadedDialecte',
]

/** The functions the ask lot exports from the entry: each ships a JSDoc summary in the declaration file. */
export const LOOKUP_DOCUMENTED_FUNCTIONS: readonly string[] = [
	'findInStandard',
	'loadStandardIndexes',
]

/** The runtime exports of `@dialecte/cli/lookups`: what the MCP tools call. */
export const LOOKUP_EXPORTS: readonly string[] = [
	'answerMembers',
	'answerSchema',
	'describeElement',
	'findInStandard',
	'loadStandardIndexes',
	'packagesText',
	'readApiIndexes',
	'readCliVersion',
	'readMemberEntries',
	'readSchemaDialectes',
	'runApi',
	'runDoctor',
	'runModels',
]

/** The file of the consumer the declarations are type-checked with. */
export const LOOKUP_CONSUMER_FILE = 'consumer.ts'

/**
 * A program that serves the lookups: each answer is assigned to the exported `CommandOutput`. It names the
 * package as a consumer does (`@dialecte/cli/lookups`).
 */
export const LOOKUP_CONSUMER_SOURCE = `import type {
	CommandOutput,
	MemberEntriesRead,
	SchemaDialectesRead,
	answerMembers,
	answerSchema,
	runApi,
	runDoctor,
	runModels,
} from '@dialecte/cli/lookups'

type Answered<Lookup extends (...params: never[]) => unknown> = Awaited<ReturnType<Lookup>>

declare const api: Answered<typeof runApi>
declare const doctor: Answered<typeof runDoctor>
declare const models: Answered<typeof runModels>
declare const schema: Answered<typeof answerSchema>
declare const members: Answered<typeof answerMembers>
declare const schemaRead: Extract<SchemaDialectesRead, { kind: 'output' }>
declare const membersRead: Extract<MemberEntriesRead, { kind: 'output' }>

export const answers: CommandOutput[] = [
	api,
	doctor,
	models,
	schema,
	members,
	schemaRead.output,
	membersRead.output,
]
`

/** The status schema as a package consumer names it: the JSON file and the declaration module beside it. */
export const STATUS_SCHEMA_JSON_SPECIFIER = '@dialecte/cli/schemas/orchestrate-status.schema.json'

/** The file of the consumer that imports the shipped schema types (`.mts`: an ES module under every resolution). */
export const SCHEMA_CONSUMER_FILE = 'schema-consumer.mts'

/**
 * A program that imports the status schema's JSON and its declaration module through the package `exports`: a type
 * that comes through a sibling import (`state`, from the state schema) must resolve, and each wrong literal must
 * fail the check, so an unresolved or too wide type is an error.
 */
export const SCHEMA_CONSUMER_SOURCE = `import statusSchema from '${STATUS_SCHEMA_JSON_SPECIFIER}' with { type: 'json' }
import type { OrchestrateStatus } from '@dialecte/cli/schemas/orchestrate-status.schema'
import type { OrchestratorState } from '@dialecte/cli/schemas/orchestrator-state.schema'

type Present = Extract<OrchestrateStatus, { outcome: 'present' }>
type Missing = Extract<OrchestrateStatus, { outcome: 'missing' }>

declare const state: OrchestratorState
declare const present: Present

export const schemaId: string = statusSchema.$id
export const outcomes: OrchestrateStatus['outcome'][] = ['present', 'missing', 'damaged']
export const carried: OrchestratorState = present.state
export const missingState: Missing['state'] = null

// @ts-expect-error 'unknown' is not an outcome
export const wrongOutcome: OrchestrateStatus['outcome'] = 'unknown'
// @ts-expect-error the state of a present status is the state document, never a text
export const wrongState: Present['state'] = 'running'
// @ts-expect-error a missing status carries no state
export const stateOfMissing: Missing['state'] = state
`
