/** Where an installed cli's bin links sit in a folder, as the repository-cli test helpers write them. */
export const FAKE_CLI_BIN_FOLDER = 'node_modules/.bin'

/** The fake installed cli's package folder. */
export const FAKE_CLI_PACKAGE_FOLDER = 'node_modules/@dialecte/cli'

/** The fake installed cli's script, from the package folder. */
export const FAKE_CLI_SCRIPT_FILE = 'cli.js'

/** The fake installed cli's script, from the folder holding `node_modules`. */
export const FAKE_CLI_SCRIPT_PATH = `${FAKE_CLI_PACKAGE_FOLDER}/${FAKE_CLI_SCRIPT_FILE}`

/** The target of the `.bin/dialecte` link, from the bin folder. */
export const FAKE_CLI_LINK_TARGET = `../@dialecte/cli/${FAKE_CLI_SCRIPT_FILE}`

/** The name of the bin link. */
export const FAKE_CLI_BIN_NAME = 'dialecte'
