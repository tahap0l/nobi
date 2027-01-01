#!/bin/bash
# What a static relay for other machines does where nothing of the computer it was built on is: with an empty folder for its
# whole system, on a machine behind a real sshd, and in a container of an image that has nothing but busybox. For CI: it
# needs cargo, sudo, docker, openssh-server and busybox-static, and must not be run as root (an sshd of root's wants an
# account of its own).
#
#   scripts/far-test.sh target/far/nobi-hook-x86_64
set -euo pipefail

relay=$(readlink -f "${1:?which relay}")
[ "$(id -u)" != 0 ] || { echo "not as root"; exit 2; }
fail() { echo "::error::$*"; exit 1; }
version=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)

empty=$(mktemp -d)
box=nobi-far-trial
trap 'rm -rf "$empty"; docker rm -f "$box" >/dev/null 2>&1 || true; docker rmi "$box" >/dev/null 2>&1 || true' EXIT
cp "$relay" "$empty/nobi-hook"
said=$(sudo chroot "$empty" /nobi-hook --version) || fail "it doesn't run where there is nothing else"
[ "$said" = "nobi $version" ] || fail "it says it is \"$said\", and this is Nobi $version"
echo "It runs in an empty folder: $said"

export NOBI_TEST_RELAY=$relay
# One at a time: what is released has one door for the whole account.
trial() { cargo test --locked -p nobi-hook --features far --test far -- --test-threads=1 "$@"; }
# A day on another machine, and what a hostile one may try.
trial
sudo mkdir -p /run/sshd
trial --ignored over_ssh

image=$empty/image
mkdir -p "$image"/{bin,etc,tmp,root}
cp "$(command -v busybox)" "$image/bin/busybox"
"$image/bin/busybox" --list | grep -vx busybox | while read -r name; do ln -s busybox "$image/bin/$name"; done
echo 'root:x:0:0::/root:/bin/sh' > "$image/etc/passwd"
tar -C "$image" -c . | docker import --change 'CMD ["sleep","600"]' - "$box" > /dev/null
docker run -d --name "$box" --network none "$box" > /dev/null
NOBI_TEST_CONTAINER=$box trial --ignored in_a_container
echo "The relay does its day on another machine and in a container."
