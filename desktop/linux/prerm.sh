#!/bin/sh
# Same function in postinst.sh and prerm.sh, as packages embed each file. Runs lexicon as each person who should get the
# icon: whoever started the installer, plus everyone with an open session.
lexicon_as_people() {
  for id in "$SUDO_UID" "$PKEXEC_UID" $(ls /run/user 2>/dev/null); do
    case $id in ''|*[!0-9]*) continue ;; esac
    [ "$id" -ge 1000 ] && [ "$id" -ne 65534 ] && echo "$id"
  done | sort -u | while read -r id; do
    person=$(getent passwd "$id") || continue
    name=$(echo "$person" | cut -d: -f1)
    home=$(echo "$person" | cut -d: -f6)
    [ -d "$home" ] || continue
    timeout 20 runuser -u "$name" -- env -i PATH=/usr/bin:/bin HOME="$home" USER="$name" \
      XDG_RUNTIME_DIR="/run/user/$id" DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$id/bus" \
      /usr/bin/lexicon "$1" </dev/null >/dev/null 2>&1 || true
  done
}

# Keep the icon during an upgrade. $1 is "remove" on Debian and 0 on Fedora.
case $1 in remove|0) lexicon_as_people --remove-launcher ;; esac
exit 0
