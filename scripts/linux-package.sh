#!/bin/bash
# Does the .deb go in and out as it should? Installs it, gives a user of its own Nobi's hooks beside one of theirs, removes
# the package as that user would with sudo, and looks what is left: Nobi's hooks have to be gone, everything else has to be
# there, and an update must take nothing out. Changes the system it runs on: for CI, or a machine nobody uses.
#
#   sudo scripts/linux-package.sh release/Nobi-*-linux-amd64.deb
set -euo pipefail

deb=$(readlink -f "${1:?which .deb}")
[ "$(id -u)" = 0 ] || { echo "run it with sudo"; exit 2; }
[ ! -e /usr/bin/nobi ] || { echo "Nobi is installed here already: not touched"; exit 2; }
fail() { echo "::error::$*"; exit 1; }

user=nobi-trial
useradd --create-home --shell /bin/sh "$user"
home=$(getent passwd "$user" | cut -d: -f6)
trap 'dpkg --purge nobi >/dev/null 2>&1 || true; pkill -u "$user" || true; userdel --remove "$user" >/dev/null 2>&1 || true' EXIT

apt-get install -y --no-install-recommends "$deb" >/dev/null
for file in /usr/bin/nobi /usr/share/applications/Nobi.desktop; do
    [ -e "$file" ] || fail "the package brought no $file"
done
missing=$(ldd /usr/bin/nobi | grep 'not found' || true)
[ -z "$missing" ] || fail "nobi lacks: $missing"
/usr/bin/nobi --version

relay=$home/.local/share/nobi/bin/nobi-hook
settings=$home/.claude/settings.json
hooks() {
    install -d -o "$user" -g "$user" "$home/.claude"
    cat > "$settings" <<JSON
{
  "model": "opus",
  "hooks": {
    "Stop": [
      { "hooks": [{ "type": "command", "command": "$home/bin/ding.sh" }] },
      { "hooks": [{ "type": "command", "command": "$relay Stop" }] }
    ],
    "PreToolUse": [{ "matcher": "*", "hooks": [{ "type": "command", "command": "$relay PreToolUse" }] }]
  }
}
JSON
    chown "$user:$user" "$settings"
}

hooks
SUDO_USER=$user dpkg --install "$deb" >/dev/null
grep -q "$relay Stop" "$settings" || fail "an update took the hooks out"

SUDO_USER=$user apt-get remove -y nobi
[ ! -e /usr/bin/nobi ] || fail "the program is still there"
if grep -q nobi-hook "$settings"; then
    cat "$settings"
    fail "Nobi's hooks are still in the user's settings"
fi
grep -q ding.sh "$settings" || fail "a hook of the user's own went with them"
grep -q '"model": "opus"' "$settings" || fail "the user's settings aren't what they were"
[ "$(stat -c %U "$settings")" = "$user" ] || fail "the settings are $(stat -c %U "$settings")'s now"
[ -z "$(find "$home" -user root)" ] || fail "root left something in the user's home folder"

# Nobody to do it for: the package goes all the same.
apt-get install -y --no-install-recommends "$deb" >/dev/null
hooks
env -u SUDO_USER -u PKEXEC_UID apt-get remove -y nobi >/dev/null || fail "without a user behind it the package can't be removed"
[ ! -e /usr/bin/nobi ] || fail "the program is still there"
echo "The package goes in and out as it should."
