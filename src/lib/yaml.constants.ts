/** How the cli reads a YAML file: a fault still throws, and no warning is printed, since one quotes the source line. */
export const YAML_READ_OPTIONS = { logLevel: 'error' } as const
