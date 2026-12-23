# dialecte rules

<!-- dialecte-reference: generated from the command map by npm run doc:generate; edit the map, not this block -->

Code-rules self-check of the changed files (syntax tree, not greps)

```text
rules - Code-rules self-check of the changed files (syntax tree, not greps)

  dialecte rules [<files...>] [--no-base] [--json]
  dialecte rules --base <ref> [--json]

  types / constants in their files, named functions, no await in an argument, object parameters,
    full words, no standard citation (nor, in a contributor profile, a plan tag, acceptance
    criterion or ticket number); temporary-root-shared; raw-git-repository on test and test support
    files (a git clone / git init argument list in a git call, init --bare aside: make the
    repository through a test helper that gives it an identity; allowable); bare-tmpdir on
    production files (every temporary folder under one scratch root; allowable); their messages name
    the cli helpers only in the cli
  a contributor: no consumer name nor forbidden word (git config dialecte.forbiddenWords and
    $XDG_CONFIG_HOME/dialecte/forbidden-words, else ~/.config/dialecte/forbidden-words; whole words,
    any case); no list: one line, and the check is not run; a word of a private list prints as
    (private) in every finding; a list file that cannot be read: only that unreadable-file finding
    prints, every other finding prints message withheld, and the quality result is left out
  without files: the changed list a scoped gate step hands (DIALECTE_GATE_CHANGED), else the files
    changed against HEAD and the new ones; a file it cannot read or parse is an error
  quality rules: argument-mutation, query-in-loop, long-function on implementation files;
    table-branch, without-export-xml, export-without-queries, fixture-builder, plan-tag on
    test-shaped files; on test-shaped Dialecte changes: xml-splice, xml-replace, transaction-spy,
    act-repeats-call, act-snapshot, act-format-check, inline-document-long, expected-fixture,
    fixture-case-comment (warning), test-file-long, fixture-file-long, fixtures-module,
    fixture-builder an error; in an app only Dialecte-change script files are judged, the others
    counted in one line (a contributor package is never an app); with the gate base, an error on a
    line the change did not add is a warning; without a gate base, or with an empty-tree one (as
    gate --release hands), the order every caller shares: in the worktree of a store lot its lot
    base read from git (its fork point from the base branch, or from the line of the lot it was
    started on while that lot is open; never the base recorded at its start, which a rebase leaves
    behind; with no base branch found, the newest of the commit it recorded at its start, when HEAD
    holds it, and a release tag descending from that commit, else no base), else the merge-base with
    the base branch (skipped, for an empty-tree base and for a run without a gate base, when it is
    the commit of HEAD), else the last release tag <name>@v<version>, else no base and every error
    kept; a lot base that cannot be read (its stack parent unreadable) is no base, never the
    merge-base, said in a rules: no base (<why>) line by every run that reads the order: without a
    gate base, with an empty-tree one, and on the contrib rules row; a run without a gate base
    prints one line naming it (rules: base <sha> (the lot <name> | the merge-base with <branch> |
    the merge-base with the base branch | the release tag <tag>), or rules: no base (<why>) when the
    lot base cannot be read)
  changelog-edit (an error), in a package keeping a changes/ folder: CHANGELOG.md edited without the
    package version bumped; write the entry in changes/<lot>.md (dialecte changelog)
  released-changelog (an error, no opt-out), on CHANGELOG.md in every package: a released ##
    [<version>] section the change altered - lines added, removed or reordered (a run of blank and
    link reference definition lines holding a definition compares as one blank line: a definition
    renders nothing), the section removed, or its heading repeated - judged against the base branch
    and where the change left it (a section main corrected after the branch point, or a release the
    branch predates, is no finding); the release base a rehearsal hands its hooks
    (DIALECTE_RELEASE_BASE, to the scoped rules step alone) replaces the base branch; no base
    branch: one line, not judged (--json: releasedChangelogNotJudged)
  unregistered-refusal (an error, no opt-out), on the modules
    src/lib/engine-exits/covered-modules.json lists: a string or template literal holding two spaced
    words; move it into a keyed registry or a *_LINES object; each list entry is read as a package
    path (a leading ./ or a repeated / is cleaned) and must name a file of the package: an entry
    naming none (missing, a directory, outside the package, a .. segment, absolute, empty, a
    trailing space) is one error on the list file, line 1, naming the entry as written, the valid
    entries still covering their modules; limits: a change that only deletes a covered module is not
    judged (the list entry goes stale and is caught at the next run that judges anything), an entry
    differing only in case passes on a case-insensitive file system and covers nothing there
  host-seam (an error, no opt-out), in the cli package only: a breach of the host seam in a judged
    file - a vendor's tool literal outside src/lib/host/<vendor>/, an import of a vendor's folder
    from outside it (but the generic vendor, contract and selection files), a file of
    src/lib/config/ importing a host file other than host.constants.ts, and a vendor's
    change-request noun printed in a source string, spelled in an identifier or held in a file path
    outside the vendor's folders (src/lib/host/<vendor>/, test/fixtures/host-contract/<vendor>/;
    test files: the noun in identifiers and paths only); never softened by a base, since main holds
    none; a change to a production file of src/lib/host/ or to a file of the rule judges every seam
    file of the tree once, each breach reported once; limit: the commit hook and the gate run main's
    cli, so a change of the vendor list is judged with the new list by CI
  --base <ref>: the files changed from the merge-base of <ref> and HEAD to the worktree are judged
    (deletions left out; uncommitted ones in), that merge-base the base of the softening as a gate
    base would be; files given with it, or a ref naming no commit, exit 2
  base-aware rules (warnings, against the base the run judges the change from: --base; else in a
    store lot its lot base, a lot with none refused; else outside a lot, in a scoped gate step, the
    base the gate handed when it is no empty tree (source base-branch when it is the merge-base
    below, else gate); else the merge-base of HEAD with the upstream base branch (origin/HEAD, main
    or master, or dialecte.baseBranch, read at origin's copy when there is one), HEAD's own commit
    included (the uncommitted change); never a release tag): duplicate-read, an added function
    reading the same element and three or more attributes as an existing one (a named set counts
    three), or whose name shares two words with an existing function it does not call (generic words
    such as read, list, file, path or name left out); shared-export-changed, an export imported by a
    file of another folder (a sub-folder included) newly shared, re-signed (its parameters, return
    type, or a sibling .types.ts type they name), its body changed, or removed; docs-not-updated, in
    a contributor library (no bin), a public api.json entry added, re-signed or removed whose doc
    page (doc/ Markdown or README naming its last two route segments, or its whole route in a code
    span) the change did not touch; one line names where they stand: quality: since <short> (lot |
    base-branch | flag | gate), or quality: not run (--no-base | no commit yet | not a git
    repository), no line without a package.json; no base found (no base branch, a base branch
    sharing no commit with HEAD, a shallow history, a gate base naming no commit, a lot with no lot
    base, its why naming a release tag found in its place: never the quality base) exits 2 with
    rules: no base for the base-aware rules: <why>. Fix: <fix>, the fix fitting the run (a bare run,
    a scoped gate step or hook, a lot, a shallow clone), nothing judged nor recorded; notes under
    it: public API: <route> removed: still named by <pages>, ! public API unknown (<why>), aliases
    changed, when a tsconfig or Vite config changed (the base edges read with the aliases of the
    tree); a run that judged the whole change writes dialecte-quality.json in the worktree git
    folder; contrib never runs them
  --no-base: skips the base-aware rules and says so (quality: not run (--no-base)); every other rule
    and the softening base unchanged; with --base, exit 2
  --json: dialecteChanges (the verdict of each file), notJudged, baseLine, qualityLine, quality (the
    base, the examined files, duplicates, sharedExports, publicApi, docs); described by
    rules.schema.json (schema 1)
  opt-out: // dialecte-allow <rule>[, <rule>]: <reason> (15 characters at least) on the line or the
    line before (for argument-mutation, long-function also in the comments before the function, its
    doc comment included; for act-repeats-call, act-snapshot, act-format-check inside an act also
    the line before the act); fixture-file-long: <!-- dialecte-allow fixture-file-long: <reason> -->
    on the first line of the fixture; invalid-allow, unused-allow; --json counts the findings
    silenced per rule in allowed
  an API index that cannot be read: query-in-loop does not run, one line names the file and why
  commit-identity (an error, no opt-out), in a store lot's worktree: each commit since the lot base
    whose trailer (the last trailer block only), author or committer names a coding-agent host, or
    whose message holds a forbidden word or reference, on its short sha; outside a lot no commit is
    read
  not judged: an alias of a parameter or of a query (aliases are not followed); query-in-loop is
    syntactic and one level (a read in a function the loop calls is not seen); a table imported from
    a sibling file; plan-tag flags round, step or station followed by a number in a title (reword
    it, or opt out); fixture-builder reads a <word> placeholder in a template string as XML (opt
    out); act-repeats-call counts a call after an early-return arm that makes the same call as two;
    a *Query-named binding that is no query, or a run with no readable API index (no core groups),
    can make a unit of a call chain

exit codes:
  1  an error finding
  2  --base with files, a --base naming no commit, --base with --no-base, no base for the base-aware rules
e.g. dialecte rules src/commands/lot.ts
```

Flags: `--no-base`, `--json`, `--base`
<!-- /dialecte-reference -->

- `dialecte rules [<files...>] [--json]` checks the code rules on the syntax tree of the changed files
  (or the files given): exported types outside a `*.types.ts` file, module constants outside a
  `*.constants.ts` file, functions declared as `const`, an `await` inside an argument, standard
  citations and the package's `referencePatterns` (and, in a contributor, plan tags, acceptance criteria
  and ticket numbers: see [Profiles](../../README.md#profiles)) are errors, and so is a test that takes the system's temporary folder itself as
  its root (`tmpdir()` handed to a call that lists or scans a folder, or given as `root` / `cwd` /
  `scratchRoot`...: other tests and processes share it; `mkdtempSync(join(tmpdir(), '<prefix>-'))`
  gives the test a folder of its own), and so is a test or test support file that runs `git clone` or `git init`
  itself (`raw-git-repository`: a `git clone` / `git init` argument list in a git call, a `'git'` program or a shell
  string starting with `git`, `init --bare` aside: such a repository has no identity, green where git falls back to
  user@host and red on a CI machine; make it through a test helper that gives it an identity); so is a production
  file that calls `tmpdir()` (`bare-tmpdir`: every temporary folder under one scratch root the package cleans;
  allowable). Both messages name the cli's own helpers only when the checked package is the cli
  (`cloneRepository` / `initializeRepository` of `test/scratch-repository.ts`; `makeScratchFolder`, whose
  `src/lib/scratch/` is exempt): in core or a dialecte those helpers are not there;
  positional parameters (beyond a leading `query` / `tx`, a
  symmetric pair aside) and abbreviated names are warnings. A file it cannot read (a file given that is not
  there, no read permission) or a script that does not parse is an error of that file (`unreadable-file`),
  never a silent skip. Without file arguments it reads the changed list a scoped gate step hands
  (`DIALECTE_GATE_CHANGED`: its text files still on disk; a list it cannot read is an error) and writes the
  gate's selection (the files it checked); outside a gate, the files changed against HEAD and the new ones,
  that result recorded in the worktree's git folder (`dialecte-rules.json`: when, HEAD, the state hash, the
  files, the errors and warnings), which `dialecte lot recap` reads; a run on named files records nothing.
  Quality rules, on implementation files (a test-shaped file is exempt):
  - `argument-mutation` (error): a function changes what a parameter refers to (a mutating method such as
    `.push` or `.add`, an assignment to a property, `delete`, `++`, `Object.assign` with it first); return the
    new value instead. Rebinding the parameter, a copy, a write through `query` / `tx`, a `reduce` accumulator
    are not flagged. A write through `this` (`this.x = ...`, `this.items.push(...)`, `delete this.x`, `this.n++`) is
    one too, in a class the `class` rule does not admit (an opted-out class included); the constructor and static
    blocks build, they are not judged, and `this` inside a nested `function` or class is not the instance's.
  - `class` (error): functional first, a class passes only when a package entry exports it (a typed public
    facade: the `exports` map of `package.json`, its sources followed through `export *`, `export * as`,
    `export { a as b } from`, an imported name exported again and `export default`; type-only exports count), it
    `implements` an interface (a store), or it is an `Error` subclass holding only fields and a constructor.
    Inferred from the code, no config. Any other class is an error, kept only with
    `// dialecte-allow class: <why>`; else write functions over explicit state.
  - `query-in-loop` (error): a query read (a method of the API indexes' `q` entries, `perf` and writes aside)
    called on a query binding inside a loop or a loop callback (`map`, `forEach`, ...); read them in one query
    before the loop. A call through a `perf` segment (`doc.query.perf.getRecord()`) is never a query read. Without an API index the rule does not run.
  - `long-function` (warning): a function body over 60 lines that are neither blank nor comment-only; split it.

  Test-shape rules, on test-shaped files (a test file, a name ending `-fixtures.ts`, `.test-fixtures.ts` or
  `-cases.ts`, a file under the package's top-level `test/` folder):
  - `table-branch` (error): an act or a per-case callback branches on a field of its case; one table per
    behaviour.
  - `without-export-xml` (error): a `.withoutExport(` act reads exported XML; use `withExport` with
    `expectedQueries`.
  - `export-without-queries` (error): a case of a `.withExport(` table with no (or empty) `expectedQueries`
    and `unexpectedQueries`; give it one.
  - `fixture-builder` (warning): a function returns XML built with a substitution (a value inside the XML, or
    the element name itself: `` `<${tag} .../>` ``); write each fixture as inline XML.
  - `plan-tag` (error): a title, a table key or the file name carries a plan or round tag; say what the case
    checks.

  An opt-out silences `raw-git-repository`, `bare-tmpdir` or one of these nine rules: `// dialecte-allow <rule>[, <rule>]: <reason>`, the reason at
  least 15 characters, on the finding's line or the line before it (for `argument-mutation`, `class`
  and `long-function`, also anywhere in the comments right before the function or class, its doc comment included). A
  malformed opt-out, a rule it cannot silence or a reason too short is an `invalid-allow` error; an opt-out
  that covers no finding is an `unused-allow` warning (never for a rule that did not run). `--json` (and the
  rules record) counts the findings the opt-outs silenced, per rule, in `allowed`. With the gate base (a
  scoped gate step), an error of these rules on a line the change did not add is a warning ending
  `(not added by this change)`. An empty-tree gate base (the release list, or no base branch found) knows no
  change, so it takes the one order every caller shares: the lot base of the store lot whose worktree holds the
  package, read from git (its fork point from the base branch, or from its parent's line while the lot it was
  started on is open; never the base recorded at its start, which a rebase leaves behind; a lot base that cannot be
  read, such as an unreadable stack parent, is no base, with a `rules: no base (<why>)` line; with no base branch
  found, the newest of the commit the lot recorded at its start, when HEAD holds it, and a release tag descending
  from that commit, else no base), else the base branch's merge-base with HEAD (for this empty-tree request, a merge-base equal to
  HEAD's commit knows no change and is skipped, on a branch or detached), else the package's last release tag `<name>@v<version>` reachable from HEAD (only the lines added
  since that release count), else every error is kept: no empty-tree softening. A plain `rules` run (no gate
  base) keeps them errors. An API index that cannot be read (not JSON, a skill shipped twice) fails
  nothing: `query-in-loop` does not run and one line names the file and why. Not judged: an alias of a
  parameter (`const set = params.items; set.add(x)`), a read in a function the loop calls (`query-in-loop` is
  syntactic: it sees the reads written inside the loop), a table imported from a sibling file. `plan-tag`
  flags `round` or `step` followed by a number in a title (`step 2 of the import`): reword it, or opt out.
  `fixture-builder` reads `<` followed by a letter as XML, so a returned text with a `<word>` placeholder and a
  substitution (`` `usage: <name> ${value}` ``) is flagged too: opt out with the reason.

- `commit-identity` (error, no opt-out): in a store lot's worktree, the lot's commits since its lot base (read from git,
  as the base-aware rules read it) are read with their author, committer and message. A trailer of the message's last
  trailer block (never its body or subject), an author or a committer whose name or mail holds a coding-agent host's
  signature (the exact names, addresses and domains of the host table, matched whole whatever the case), and a forbidden
  word or reference anywhere in the message are each an error on the commit's short sha, naming the field
  (`trailer <key>`, `author`, `committer`, `message line <n>`) and the value (a private list's word masked as (private), in a trailer key too). Outside a store lot no commit is read.
  `lot land` refuses the same faults before anything is pushed.
