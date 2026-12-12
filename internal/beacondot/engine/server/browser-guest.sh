#!/bin/sh
set -eu
profile="${1:-}"
case "$profile" in
  *[!a-f0-9]*|'') exit 64 ;;
esac
[ "${#profile}" = 24 ] || exit 64
account="bd$profile"
home="/var/lib/beacon-browser/$profile"
if ! id "$account" >/dev/null 2>&1; then
  useradd --system --user-group --create-home --home-dir "$home" --shell /usr/sbin/nologin "$account"
  chmod 700 "$home"
fi
cd "$home"
exec runuser -u "$account" -- /usr/bin/python3 /usr/local/lib/beacon-browser.py "$home"
