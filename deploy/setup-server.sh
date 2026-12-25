#!/usr/bin/env bash
# Prepares a fresh Ubuntu 26.04 server. Run once from your computer, as root; running it again is safe:
#   ssh root@<ip> bash -s -- "'<deploy public key>'" [hostname] < deploy/setup-server.sh
# Without a hostname the app gets <ip-with-dashes>.sslip.io, which works without buying a domain.
set -euo pipefail

DEPLOY_KEY=${1:?public key of the GitHub Actions deploy key}
DOMAIN=${2:-}
APP_HOME=/opt/laporan
export DEBIAN_FRONTEND=noninteractive

[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }
[ ! -e /opt/wa-leads ] || { echo "wa-leads runs on this server. This app needs a server of its own." >&2; exit 1; }

command -v cloud-init >/dev/null && cloud-init status --wait >/dev/null || true
# Months and deadlines use Sydney time, and so do the nightly backup and the logs.
timedatectl set-timezone Australia/Sydney

# Set before Docker starts, so every container gets rotated logs.
mkdir -p /etc/docker
echo '{ "log-driver": "local", "log-opts": { "max-size": "20m", "max-file": "5" } }' >/etc/docker/daemon.json

apt-get -o DPkg::Lock::Timeout=300 update -q
apt-get -o DPkg::Lock::Timeout=300 -y -q upgrade
# Docker comes from Ubuntu's own archive so unattended-upgrades patches it as well.
apt-get -o DPkg::Lock::Timeout=300 -y -q install docker.io docker-compose-v2 ufw unattended-upgrades cron curl jq rsync
systemctl enable --now docker cron

if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi
echo 'vm.swappiness=10' >/etc/sysctl.d/60-laporan.conf
sysctl -q -p /etc/sysctl.d/60-laporan.conf

ufw default deny incoming
ufw default allow outgoing
for port in 22 80 443; do ufw allow "$port/tcp"; done
ufw --force enable

cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
cat >/etc/apt/apt.conf.d/52laporan <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
EOF

id deploy >/dev/null 2>&1 || useradd -m -s /bin/bash deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
{
  cat /root/.ssh/authorized_keys
  echo "restrict $DEPLOY_KEY"
} | sort -u >/home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys

# 00- so it wins over the file cloud-init writes: sshd keeps the first value it reads.
cat >/etc/ssh/sshd_config.d/00-laporan.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
EOF
sshd -t
systemctl reload ssh

install -d -m 750 -o deploy -g deploy "$APP_HOME"
install -d -m 700 -o deploy -g deploy "$APP_HOME/backups"
install -d -o deploy -g deploy "$APP_HOME/releases"
ln -sfn "$APP_HOME/current/deploy/laporan" /usr/local/bin/laporan

if [ ! -f "$APP_HOME/.env" ]; then
  if [ -z "$DOMAIN" ]; then
    ip=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p')
    DOMAIN=${ip//./-}.sslip.io
  fi
  install -m 600 -o deploy -g deploy /dev/null "$APP_HOME/.env"
  cat >"$APP_HOME/.env" <<EOF
DOMAIN=$DOMAIN
POSTGRES_PASSWORD=$(openssl rand -hex 24)
WAHA_API_KEY=$(openssl rand -hex 32)
# Optional: ping URL from healthchecks.io, which then warns by email when something is wrong.
HEALTHCHECK_URL=
EOF
fi

cat >/etc/cron.d/laporan <<'EOF'
PATH=/usr/local/bin:/usr/bin:/bin
30 1 * * * deploy laporan backup nightly 2>&1 | logger -t laporan-backup
0 1 1 * * deploy laporan backup monthly 2>&1 | logger -t laporan-backup
*/5 * * * * deploy laporan check --notify 2>&1 | logger -t laporan-check
EOF

echo "Ready: https://$(sed -n 's/^DOMAIN=//p' "$APP_HOME/.env") after the first deploy."
[ ! -f /var/run/reboot-required ] || echo "Reboot once to finish the system updates."
