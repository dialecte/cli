### Changed

- A generated source file (`*.generated.*`) is production. It was left out of the production hash.
- What a package declares (`dialecte.tdd.production`, `dialecte.generatedDocs`, its skills' `api.json` files and the file kinds of `tsconfig.build.json`) is read at the lot's base. A declaration counts once it is merged.
- A file that `tsconfig.build.json` includes and leaves out by a name pattern, such as `**/*.fixtures.ts`, is test code. A folder, an exact path or a bare extension left out changes nothing.
- Every open lot rebases onto the main branch, then runs `dialecte tdd green`.
