### Changed

- Every setting key belongs to a class: project (judges code, the committed `.dialecterc`), policy (how a team works, the policy file) or personal (a machine or a person). The registry names the class and the layers a key may be set in; a key set in a layer its class does not allow is refused naming the right home.
- A personal setting can come from a repository's `.dialecterc.local` (read from the main checkout through the git common dir, never committed), between the `repos:` entries of `config.yml` and the environment. `forbiddenWords` and `consumerNames` stay out of it.
- The policy file `dialecte-policy.json` in the git common dir (strict JSON, `schema: 1`) holds policy settings and bounds. A bound (`max`, `min`, `oneOf`) on a personal key path refuses an effective value outside it and leaves the key without a value, so no lower source takes over. A policy file that cannot be read refuses and drops every personal value of that resolution.
- A resolution can take flag values (the highest source of a personal key) and keys added by a pack after the base registry; a pack key that reuses a name or breaks the registry rule is refused.
