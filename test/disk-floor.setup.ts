/**
 * Suite setup (vitest `setupFiles`): the disk floor of `lot start` never reads the volume the suite runs on. A case
 * about the floor gives its own reading through the start's `diskFree` seam.
 */
import { setDefaultDiskFree } from '../src/lib/heavy/disk-floor.ts'
import { GIGABYTE } from '../src/lib/heavy/machine-load.constants.ts'

setDefaultDiskFree({ free: 1024 * GIGABYTE })
