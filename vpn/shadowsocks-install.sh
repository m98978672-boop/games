#!/usr/bin/env bash
# ============================================================
#  СВОЙ VPN НА SHADOWSOCKS (AEAD) — один скрипт для Ubuntu 22.04+/Debian 12.
#  ------------------------------------------------------------
#  Зачем второй скрипт: Shadowsocks работает по TCP (например, 443 —
#  как обычный HTTPS), поэтому его трафик труднее отличить от вебса
#  и блокировать, чем UDP-туннели. Клиенты: Shadowsocks (Android/iOS,
#  бесплатно), Outline (официальное приложение Google), Windows/Linux.
#
#  Запуск от root на СВЕЖЕМ сервере:
#
#    curl -fsSL https://m98978672-boop.github.io/games/vpn/shadowsocks-install.sh -o shadowsocks-install.sh
#    sudo bash shadowsocks-install.sh
#
#  Что делает скрипт:
#    1. Ставит shadowsocks-libev + qrencode.
#    2. Генерирует пароль и включает AEAD-шифр (chacha20-ietf-poly1305).
#    3. Слушает TCP-порт (по умолчанию 443), режим tcp_and_udp.
#    4. Печатает ссылку ss:// и QR-код для импорта в клиент.
#
#  Режимы:
#    sudo bash shadowsocks-install.sh          # установка
#    sudo bash shadowsocks-install.sh remove   # удалить
#
#  Свой порт/шифр (стандартные AEAD-шифры libev):
#    sudo SS_PORT=8443 SS_METHOD=aes-256-gcm bash shadowsocks-install.sh
#
#  Пароль и конфиг: /etc/shadowsocks-libev/config.json — сделай бэкап.
# ============================================================
set -euo pipefail

SS_PORT="${SS_PORT:-443}"
SS_METHOD="${SS_METHOD:-chacha20-ietf-poly1305}"
CONF_DIR="/etc/shadowsocks-libev"
CONF="${CONF_DIR}/config.json"
SERVICE="shadowsocks-libev"

log()  { printf '\033[1;36m[ss-vpn]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[ss-vpn]\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m[ss-vpn error]\033[0m %s\n' "$*" >&2; exit 1; }

require_root() {
  [ "$(id -u)" -eq 0 ] || die "Запусти от root: sudo bash $0"
}

check_os() {
  [ -r /etc/os-release ] || die "Поддерживаются только Ubuntu/Debian"
  # shellcheck disable=SC1091
  . /etc/os-release
  case " ${ID:-} ${ID_LIKE:-} " in
    *" ubuntu "*|*" debian "*) : ;;
    *) die "Поддерживаются только Ubuntu/Debian (найдено: ${ID:-?})" ;;
  esac
}

detect_public_ip() {
  SERVER_HOST=""
  for api in "https://api.ipify.org" "https://ifconfig.me/ip"; do
    SERVER_HOST="$(curl -fsS --max-time 10 "$api" 2>/dev/null || true)"
    [ -n "$SERVER_HOST" ] && break
  done
  if [ -z "$SERVER_HOST" ]; then
    SERVER_HOST="$(hostname -I 2>/dev/null | awk '{print $1}')"
  fi
  [ -n "$SERVER_HOST" ] || die "Не удалось определить внешний IP сервера"
  case "$SERVER_HOST" in
    10.*|192.168.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*)
      warn "ВНИМАНИЕ: ${SERVER_HOST} похож на локальный IP. За NAT (Oracle Cloud и т.п.) важен публичный адрес." ;;
  esac
}

# base64url без padding — формат ссылок SIP002
b64url() {
  printf '%s' "$1" | base64 -w0 | tr '+/' '-_' | tr -d '='
}

do_install() {
  require_root
  check_os
  [ -f "$CONF" ] && die "Shadowsocks уже установлен (${CONF}). Удалить: sudo bash $0 remove"

  log "Ставлю shadowsocks-libev и qrencode…"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq || die "apt-get update не прошёл"
  apt-get install -y -qq shadowsocks-libev qrencode curl >/dev/null || die "Не удалось поставить пакеты"

  detect_public_ip

  mkdir -p "$CONF_DIR"
  chmod 700 "$CONF_DIR"
  local pass
  pass="$(openssl rand -base64 24 | tr -d '\n')"

  cat > "$CONF" <<CONF_EOF
{
    "server_port": ${SS_PORT},
    "password": "${pass}",
    "method": "${SS_METHOD}",
    "mode": "tcp_and_udp",
    "timeout": 300,
    "nameserver": "1.1.1.1"
}
CONF_EOF
  chmod 600 "$CONF"

  systemctl enable "$SERVICE" >/dev/null 2>&1 || warn "Не включился автозапуск: systemctl enable ${SERVICE}"
  systemctl restart "$SERVICE" || die "Сервис ${SERVICE} не поднялся — проверь порт ${SS_PORT}/tcp (возможно, занят)"

  if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
    ufw allow "${SS_PORT}/tcp" >/dev/null 2>&1 && log "Порт ${SS_PORT}/tcp открыт в ufw"
  fi

  local userinfo link
  userinfo="$(b64url "${SS_METHOD}:${pass}")"
  link="ss://${userinfo}@${SERVER_HOST}:${SS_PORT}#SS-VPN"

  echo
  log "Shadowsocks запущен на ${SERVER_HOST}:${SS_PORT}/tcp (${SS_METHOD})."
  log "Ссылка для импорта (также работает в приложении Outline):"
  echo "------------------------------------------------------------"
  echo "$link"
  echo "------------------------------------------------------------"
  if command -v qrencode >/dev/null 2>&1; then
    echo "QR-код — отсканируй приложением Shadowsocks или Outline на телефоне:"
    echo
    qrencode -t ANSIUTF8 "$link" || warn "Не удалось нарисовать QR-код"
  fi
  echo
  log "Готово! Пароль лежит в ${CONF} — сделай резервную копию."
  log "Не забудь открыть порт ${SS_PORT}/tcp в фаерволе облака (Security List), если он закрыт."
}

do_remove() {
  require_root
  [ -f "$CONF" ] || die "Shadowsocks не установлен"
  systemctl disable --now "$SERVICE" 2>/dev/null || true
  rm -rf "$CONF_DIR"
  log "Shadowsocks удалён. Пароль стёрт — установи заново при желании."
}

main() {
  case "${1:-install}" in
    install) do_install ;;
    remove)  do_remove ;;
    *) die "Использование: sudo bash $0 [install | remove]" ;;
  esac
}

main "$@"