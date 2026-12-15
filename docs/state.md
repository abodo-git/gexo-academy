# State

Where the work stands and what will bite you. This is the file to read first after a pause, a restart, or a
handover; `docs/decisions.md` says why things are the way they are, this says what they are.

## Where it stands

- `main` carries the phases in `docs/academy-builder/references/10-build-phases.md` through phase 5 plus the
  learner's account page; phase 6 is next.
- The local push gate (`npm run push`) is types, lint, unit tests, the corpus lint, the schema/migration drift
  check and the build - about 1.7 minutes. It does **not** run the browser suite.
- The browser suite is CI's: `.github/workflows/ci.yml` runs it on every push to `main` against a real Postgres
  14 service, on a four-core runner, in about 50s with no flakes. `workflow_dispatch` is on, and the three
  latency logs upload as an artifact.

## The rule that keeps fix-forward safe

**A red CI on a commit must not stay red past the next unit.** The next unit does not start until CI on the
pushed commit is green; if it is red, that commit is the work until it is green. Nothing deploys from `main`,
so fix-forward is acceptable - but only at one commit deep, never three units later, which is how the first
flake hid.

Check it with the vault token:

    TOKEN=$(cat ~/.vault/github-token-abodo-git-cf9c87/password)
    curl -s -H "Authorization: token $TOKEN" \
      "https://api.github.com/repos/abodo-git/gexo-academy/actions/runs?per_page=3"

The run's own log carries the reading worth citing: `gate latency:` and `gate box:` lines at the end of the
End-to-end step.

## Operational notes

- **Free the ports before any suite run.** A killed or interrupted suite leaves `next start` on 3100 and the
  PGlite server on 5433, and `scripts/push.sh` refuses to start on a busy port (correctly: it would test
  someone else's server). Kill by pid, not by name:

      for port in 3100 5433; do
        pid=$(ss -ltnp | grep ":$port " | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | head -1)
        [ -n "$pid" ] && kill -9 "$pid"
      done

- **Bracket your pkill patterns.** `pkill -f "next start -p 3100"` matches the shell that is running it and
  kills your own command; `pkill -f "next[ ]start -p 3100"` does not. The same applies to `db[-]server.ts`.
- **Do not chain a commit with the gate in one command.** A shell call here has a two-minute limit and
  `npm run gate` can exceed it, which leaves the commit unlanded and the tree dirty with no error to read.
  Commit in its own call.
- **The GitHub token** is a symlink at `~/.config/gexo/github-token` to
  `~/.vault/github-token-abodo-git-cf9c87/password`. A sandbox restart can drop `~/.config`; recreate the
  symlink rather than copying the secret.
- **A long gate or suite** cannot run inside one shell call. Launch it with
  `setsid nohup npm run push > /tmp/pushX.log 2>&1 &` and poll the log.
