### Fixed

- A git failure other than "no repository" (an unreadable or refused repository, git missing) is no longer read as "no repository": the settings reader now refuses, naming git and the first line of its reason, and uses no policy file and no personal value (project values still apply). A folder that simply is not in a repository behaves as before.
- A key written more than once in one object of the policy file is refused, as the YAML settings files already do, so a file that says two things never applies; a refused policy file drops the personal values and keeps the project ones.
