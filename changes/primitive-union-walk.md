### Fixed

- The member walk behind coverage, members and the API index no longer descends into a member typed as a literal union, an enum, a bigint literal union or a branded primitive, so no String or Number members are listed for it. A branded primitive is a leaf even when its brand carries a callable: the callable is not listed either.
