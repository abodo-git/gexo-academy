#!/usr/bin/env bash
# The only way a change reaches main: run the gate, then push, in that order.
#
# The gate here is the local one: types, lint, unit tests, the corpus lint, the schema/migration
# drift check and the build. It does not run the browser tests any more - on this box those take
# 8-15 minutes on one core with a flake in most runs, while the hosted runner runs the same suite in
# 50.9s with none (docs/decisions.md has the table). A green push therefore means "the code
# compiles, the rules hold and the units pass"; the end-to-end suite is CI's, and its result arrives
# a couple of minutes later on the commit itself.
#
# The gate and the push are one command on purpose. Every failure of this kind so
# far came from a human chaining two commands with the wrong separator, so the
# separator lives in here where it cannot be mistyped.
set -euo pipefail

BRANCH=main
REMOTE=github.com/abodo-git/gexo-academy.git
# A file holding a GitHub token with push access. Set GITHUB_TOKEN_FILE, or put the
# token in ~/.config/gexo/github-token. Nothing here names a machine-specific path.
TOKEN_FILE=${GITHUB_TOKEN_FILE:-$HOME/.config/gexo/github-token}

die() {
  printf 'push refused: %s\n' "$1" >&2
  exit 1
}

cd "$(dirname "$0")/.."

# A dirty tree means the gate would describe code that is not what gets pushed.
[ -z "$(git status --porcelain)" ] || die "working tree is not clean; commit first, so the gate describes the tree that is pushed"
[ -s "$TOKEN_FILE" ] || die "no GitHub token at $TOKEN_FILE"

# A server left on the gate's port from an interrupted run would answer the gate's
# requests, so the gate would test code it did not build. Measured: an aborted launch
# left one behind and two builds wrote into .next at once.
gate_port=${GATE_PORT:-3100}
if command -v ss >/dev/null 2>&1 && ss -ltn 2>/dev/null | grep -q ":${gate_port} "; then
  die "port ${gate_port} is already in use; something else is serving, so the gate would test it"
fi

head_sha=$(git rev-parse HEAD)
printf 'gate: running on %s\n' "$head_sha"

if ! npm run gate; then
  die "the gate failed, so nothing was pushed"
fi

# If the tree changed while the gate ran, the green result belongs to another commit.
[ "$(git rev-parse HEAD)" = "$head_sha" ] || die "HEAD moved while the gate ran; run this again"

token=$(cat "$TOKEN_FILE")
# --no-verify: the gate just ran on this exact tree, and the hook would run it twice.
git push --no-verify "https://x-access-token:${token}@${REMOTE}" "HEAD:${BRANCH}"

remote_sha=$(git ls-remote "https://x-access-token:${token}@${REMOTE}" "refs/heads/${BRANCH}" | cut -f1)
[ "$remote_sha" = "$head_sha" ] || die "pushed, but the remote head is $remote_sha while HEAD is $head_sha"

printf 'pushed: %s -> %s, gate green\n' "$head_sha" "$BRANCH"
