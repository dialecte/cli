import type { LostCommit, LostUnread } from './lost-work.types.ts'

/** What reading the landed changes answers: the commits whose change the landed tip holds, or why not read. */
export type LandedChangesRead = { landed: string[] } | { unread: LostUnread }

/** The routes an unread line ends on: the verb that reads again, and the command a person deletes it anyway with. */
export type DeletionRoutes = { again: string; anyway: string }

/** The one answer a removal is decided on: it may go, it would lose commits, or a read it rests on is unread. */
export type Deletion = { go: true } | { lost: LostCommit[] } | { unread: string }
