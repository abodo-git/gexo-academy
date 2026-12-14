# Why this group exists

The review queue answers 404 to anyone who may not review proofs, and that answer has to
be a real status rather than a soft one. A `loading.tsx` here would put the segment in a
Suspense boundary, the shell would flush before the policy check ran, and the refusal
would arrive as 200 with not-found UI. Same reason as `(lessons)`, same rule.

The queue is not a secret from reviewers, but it is not a page to advertise either: no
link for a visitor, and no nav item for a learner.
