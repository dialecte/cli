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
		notes: [
			"the table is the release's: the personal key models (vendor, tier, { model, effort? }) replaces a tier for runner run, read at each run from the settings of the lot's worktree",
			'the agent is given the model family only (the first word), so a version written in the key changes nothing, and a policy oneOf written with versions bounds the text, not the version served',
			'a pinned profile reads the rows of models.anthropic only: those of the other vendors are accepted and not read',
		],
		exitCodes: ['1  an unknown vendor', '2  no vendor known'],
		example: 'dialecte models --vendor openai',
	},
})
