import { AGENT_SKILL_FOLDERS } from '../src/lib/skills/sync-skills.constants.ts'

/** The first host skills folder a skills sync writes: the folder the sync-output cases use. */
export const [SYNC_SKILLS_FOLDER = ''] = Object.values(AGENT_SKILL_FOLDERS)

/** The skill a sync installs in that folder, as its manifest lists it. */
export const SYNCED_SKILL = 'dialecte'

/** A file of the synced skill: a sync output while git does not track it. */
export const SYNCED_SKILL_FILE = `${SYNC_SKILLS_FOLDER}/${SYNCED_SKILL}/SKILL.md`

/** A file of the same skills folder no manifest lists: production whatever git says. */
export const UNLISTED_SKILL_FILE = `${SYNC_SKILLS_FOLDER}/mine/SKILL.md`
