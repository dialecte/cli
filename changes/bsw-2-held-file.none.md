Internal: on Windows, `npm run build` of the cli waits up to 5 s for a file of `dist/` another process has open, instead of failing at once; no command prints or behaves differently.
