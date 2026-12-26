### Fixed

- `lot design` no longer misreads a saved review whose code blocks open on list items: a sample could read as its
  verdict, and a real NOT READY could go unseen. The `Design:`, `Verdict:` and `Supersedes:` lines are now read in the
  lines that open the file, and a review holding one further down does not pass the design. A review written under a
  title must be saved again, with those lines first and a `Supersedes:` line for the old file. The lot skill's critic
  brief now asks for a report that starts with those lines.
