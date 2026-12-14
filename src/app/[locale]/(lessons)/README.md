# Why this group exists

A `loading.tsx` puts the segment in a Suspense boundary, and with a boundary the
response starts streaming before the page resolves. `notFound()` after that point
cannot change the status, so Next answers 200 with the not-found UI: a soft 404.

The lesson page must answer 404 for a draft or an unknown slug, so it lives in its own
group with no `loading.tsx`, while `(public)` keeps its skeleton for the pages that
have no 404 semantics.

This cost an hour of chasing, so it is written down where the next person will move a
file: a route that needs a real 404 does not get a loading boundary above it.
