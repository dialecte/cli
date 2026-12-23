/** The help definition of `dialecte models`: its name, written once, and its help entry. */
import { VENDOR_IDS } from '../../models/model-tiers.constants.ts'
import { defineCommand } from '../define-command.ts'

/** `dialecte models`: its help entry. */
export const MODELS_DEFINITION = defineCommand({
	name: 'models',
	entry: {
		family: 'Workspace',
		summary:
			"Which model each tier (fast, standard, strong, frontier) means for the project's vendor",
		usage: [`dialecte models [--vendor <${VENDOR_IDS.join('|')}>] [--json]`],
		notes: [],
		exitCodes: ['1  an unknown vendor', '2  no vendor known'],
		example: 'dialecte models --vendor openai',
	},
})
