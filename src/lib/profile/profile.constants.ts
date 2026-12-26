import type { Profile } from './profile.types.ts'

/** Every value `"dialecte": { "profile" }` may hold. */
export const PROFILES: readonly Profile[] = ['contributor', 'consumer']

/** The profile of a package that declares none. */
export const DEFAULT_PROFILE: Profile = 'consumer'

/** The refusal of a value that is no profile: it names the key, never the value. */
export const INVALID_PROFILE = 'dialecte.profile: not a profile; profiles: contributor, consumer'
