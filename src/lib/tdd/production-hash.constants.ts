/** Git's object type word, in `ls-tree` output, of an entry that is a nested repository's commit. */
export const GITLINK_OBJECT_TYPE = 'commit'

/** The git arguments listing every entry of a tree, one per path, NUL-terminated. */
export const LS_TREE_ARGS = ['ls-tree', '-r', '-z']

/** One `ls-tree` entry: `<mode> <type> <object>\t<path>`. */
export const LS_TREE_ENTRY_PATTERN = /^(\S+) (\S+) (\S+)\t([\s\S]*)$/
