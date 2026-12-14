#!/usr/bin/env bash
# The only way a change reaches main: run the gate, then push, in that order.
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
