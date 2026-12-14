# Developer pages

Routes here are for whoever builds the product, not for whoever learns from it. They
answer 404 in a production build, so they cannot be reached from the app anyone uses,
and the navigation does not link to them outside development.

They also live in their own group because a `loading.tsx` above a page puts it in a
Suspense boundary, and a `notFound()` after the response starts streaming cannot change
the status. Without a boundary the refusal is a real 404 rather than a 200 with a
not-found page inside it.
