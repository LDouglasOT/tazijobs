#!/usr/bin/env bash
# Sets up nginx as a reverse proxy for TAZIJOBS on a VPS (Ubuntu/Debian).
# Installs nginx, installs the site config, enables it, and (with --ssl) provisions
# a free HTTPS certificate via certbot.
#
# Usage (run on the VPS, from the repo root):
#   chmod +x scripts/setup-nginx.sh
#   sudo ./scripts/setup-nginx.sh                 # HTTP only
#   sudo ./scripts/setup-nginx.sh --ssl you@email  # HTTP + HTTPS (certbot)
#
# Requirements: the domain's A record must already point to this server's IP,
# and ports 80/443 must be open. The API must be running on 127.0.0.1:4000 (pm2).
set -euo pipefail

DOMAIN="idlinks.online"
APP_PORT="4000"
SRC_CONF="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/deploy/nginx.${DOMAIN}.conf"
SITE_CONF="/etc/nginx/sites-available/${DOMAIN}"
SITE_LINK="/etc/nginx/sites-enabled/${DOMAIN}"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run with sudo: sudo $0 $*" >&2
  exit 1
fi

echo "▸ Installing nginx..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y nginx

echo "▸ Installing site config (${DOMAIN} -> 127.0.0.1:${APP_PORT})..."
cp "${SRC_CONF}" "${SITE_CONF}"
ln -sf "${SITE_CONF}" "${SITE_LINK}"
rm -f /etc/nginx/sites-enabled/default

echo "▸ Testing nginx config..."
nginx -t
systemctl enable nginx
systemctl reload nginx
echo "✓ nginx serving ${DOMAIN} (HTTP)"

# Optional HTTPS via certbot
if [[ "${1:-}" == "--ssl" ]]; then
  EMAIL="${2:-}"
  echo "▸ Installing certbot and provisioning HTTPS for ${EMAIL:-<no-email>}..."
  apt-get install -y certbot python3-certbot-nginx
  if [[ -n "${EMAIL}" ]]; then
    certbot --nginx -d "${DOMAIN}" -d "www.${DOMAIN}" --non-interactive --agree-tos -m "${EMAIL}" --redirect
  else
    certbot --nginx -d "${DOMAIN}" -d "www.${DOMAIN}" --non-interactive --agree-tos --register-unsafely-without-email --redirect
  fi
  systemctl reload nginx
  echo "✓ HTTPS enabled (auto-renew via certbot timer)"
fi

echo
echo "Done. Start/reload the app with:  pm2 startOrReload ecosystem.config.cjs --update-env"
echo "Check:  curl -I http://${DOMAIN}/health"