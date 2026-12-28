#!/usr/bin/env bash
# A virtual machine that stands in for the rented server, for CI: deploy/test/vm.sh start
# It is reachable from this computer only, as `ssh server-root`, http://127.0.0.1 and https://laporan.localhost.
set -euo pipefail
cd "$(dirname "$0")/../.."

work=$PWD/tmp/server-test
image=ubuntu-26.04-server-cloudimg-amd64.img
from=https://cloud-images.ubuntu.com/releases/26.04/release
mkdir -p "$work" ~/.ssh

[ "${1:-}" = start ] || { echo "Usage: vm.sh start" >&2; exit 1; }

sudo chmod 666 /dev/kvm
sudo sysctl -q net.ipv4.ip_unprivileged_port_start=80
curl -fsSL "$from/$image" -o "$work/$image"
(cd "$work" && curl -fsSL "$from/SHA256SUMS" | grep "$image\$" | sha256sum -c -)

# One key for the person who rents the server, one for GitHub Actions.
for key in owner actions; do [ -f ~/.ssh/$key ] || ssh-keygen -q -t ed25519 -N '' -C "$key" -f ~/.ssh/$key; done
cat >>~/.ssh/config <<'EOF'
Host server-root
  User root
  IdentityFile ~/.ssh/owner
Host server
  User deploy
  IdentityFile ~/.ssh/owner
Host server-actions
  User deploy
  IdentityFile ~/.ssh/actions
Host server server-root server-actions
  HostName 127.0.0.1
  Port 2222
  IdentitiesOnly yes
  StrictHostKeyChecking accept-new
  LogLevel ERROR
EOF

cat >"$work/user-data" <<EOF
#cloud-config
disable_root: false
users:
  - name: root
    ssh_authorized_keys:
      - $(cat ~/.ssh/owner.pub)
EOF
cloud-localds "$work/seed.img" "$work/user-data"
qemu-img create -q -f qcow2 -F qcow2 -b "$work/$image" "$work/disk.qcow2" 50G
qemu-system-x86_64 -enable-kvm -cpu host -smp "${VM_PROCESSORS:-1}" -m "${VM_MEMORY:-2048}" \
  -drive "file=$work/disk.qcow2,if=virtio,discard=unmap" -drive "file=$work/seed.img,format=raw,if=virtio" \
  -nic user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:2222-:22,hostfwd=tcp:127.0.0.1:80-:80,hostfwd=tcp:127.0.0.1:443-:443 \
  -display none -serial "file:$work/console.log" -daemonize

for _ in $(seq 60); do
  ssh -n -o ConnectTimeout=3 server-root true 2>/dev/null && echo "The machine is up." && exit 0
  sleep 3
done
tail -50 "$work/console.log"
echo "::error::The machine did not start"
exit 1
