#!/usr/bin/env bash
# ============================================================
#  СВОЙ VPN НА WIREGUARD — один скрипт для Ubuntu 22.04+/Debian 12.
#  ------------------------------------------------------------
#  Запуск от root на СВЕЖЕМ сервере (сначала скачай, потом выполни):
#
#    curl -fsSL https://m98978672-boop.github.io/games/vpn/wireguard-install.sh -o wireguard-install.sh
#    sudo bash wireguard-install.sh
#
#  Что делает скрипт:
#    1. Ставит wireguard-tools, qrencode, iptables.
#    2. Поднимает сервер wg0 (10.66.66.1/24) с NAT через WAN-интерфейс.
#    3. Включает IP-форвардинг и автозапуск (wg-quick@wg0).
#    4. Создаёт первого клиента и печатает его конфиг + QR-код.
#
#  Режимы:
#    sudo bash wireguard-install.sh              # установка + первый клиент
#    sudo bash wireguard-install.sh add <имя>    # добавить клиента
#    sudo bash wireguard-install.sh remove       # полностью удалить VPN
#
#  Порт меняется переменной окружения:
#    sudo WG_PORT=12345 bash wireguard-install.sh
#
#  Все конфиги и реестр клиентов лежат в /etc/wireguard/ —
#  сделай резервную копию этой папки, это ключи твоего VPN.
# ============================================================
set -euo pipefail

WG_IF="wg0"
WG_NET="10.66.66"
SERVER_ADDR="${WG_NET}.1"
WG_PORT="${WG_PORT:-51820}"
CONF_DIR="/etc/wireguard"
CONF="${CONF_DIR}/${WG_IF}.conf"
REGISTRY="${CONF_DIR}/clients.txt"
DNS_SERVERS="${WG_DNS:-1.1.1.1, 8.8.8.8}"

log()  { printf '\033[1;36m[vpn]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[vpn]\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m[vpn error]\033[0m %s\n' "$*" >&2; exit 1; }

require_root() {
  [ "$(id -u)" -eq 0 ] || die "Запусти от root: sudo bash $0 ${1:-}"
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

install_packages() {
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq || die "apt-get update не прошёл"
  apt-get install -y -qq wireguard-tools qrencode iptables >/dev/null || die "Не удалось поставить пакеты"
  modprobe wg 2>/dev/null || true
}

# Определяем WAN-интерфейс и внешний IP сервера (без интерактива —
# скрипт может работать из конвейера).
detect_network() {
  WAN_IF="$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="dev"){print $(i+1); exit}}')"
  [ -n "${WAN_IF:-}" ] || die "Не удалось определить сетевой интерфейс (ip route)"
  SERVER_HOST=""
  for api in "https://api.ipify.org" "https://ifconfig.me/ip"; do
    SERVER_HOST="$(curl -fsS --max-time 10 "$api" 2>/dev/null || true)"
    [ -n "$SERVER_HOST" ] && break
  done
  if [ -z "$SERVER_HOST" ]; then
    SERVER_HOST="$(hostname -I 2>/dev/null | awk '{print $1}')"
  fi
  [ -n "$SERVER_HOST" ] || die "Не удалось определить внешний IP сервера — проверь интернет и повтори"
  case "$SERVER_HOST" in
    10.*|192.168.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*)
      warn "ВНИМАНИЕ: ${SERVER_HOST} похож на локальный IP. За NAT (Oracle Cloud и т.п.) важен публичный адрес — проверь, что определён верный endpoint." ;;
  esac
}

gen_keys() {
  local priv pub
  priv="$(wg genkey)"
  pub="$(printf '%s' "$priv" | wg pubkey)"
  printf '%s %s\n' "$priv" "$pub"
}

load_server_info() {
  [ -f "$CONF" ] || die "VPN не установлен на этом сервере (${CONF} нет)"
  local s_priv
  s_priv="$(awk -F' = ' '/^PrivateKey/ {print $2; exit}' "$CONF")"
  [ -n "$s_priv" ] || die "Не удалось прочитать ключ сервера из $CONF"
  S_PUB="$(printf '%s' "$s_priv" | wg pubkey)"
  WG_PORT="$(awk -F' = ' '/^ListenPort/ {print $2; exit}' "$CONF")"
  [ -n "${WG_PORT:-}" ] || WG_PORT=51820
  detect_network
}

next_client_ip() {
  local used=1
  if [ -f "$REGISTRY" ]; then
    used="$(wc -l < "$REGISTRY")"
  fi
  printf '%s.%s\n' "$WG_NET" "$((used + 2))"
}

# Печатает конфиг клиента и QR-код в терминал.
show_client() {
  local name="$1" conf_file="${CONF_DIR}/${1}.conf"
  [ -f "$conf_file" ] || die "Конфиг клиента ${conf_file} не найден"
  echo
  log "Клиент «${name}» готов. Конфиг ниже — сохрани его надёжно: внутри приватный ключ."
  echo "------------------------------------------------------------"
  cat "$conf_file"
  echo "------------------------------------------------------------"
  if command -v qrencode >/dev/null 2>&1; then
    echo "QR-код — отсканируй приложением WireGuard на телефоне (бесплатно, iOS/Android):"
    echo
    qrencode -t ANSIUTF8 < "$conf_file" || warn "Не удалось нарисовать QR-код"
  fi
  echo
  log "На компьютере: клиент с https://www.wireguard.com/ → «Import tunnel(s) from file»."
}

add_client() {
  local name="$1"
  [ -f "$CONF" ] || die "VPN не установлен"
  command -v qrencode >/dev/null 2>&1 || install_packages
  local priv pub client_ip peer_file
  read -r priv pub <<<"$(gen_keys)"
  client_ip="$(next_client_ip)"
  peer_file="$(mktemp)"
  printf '[Peer]\n# %s\nPublicKey = %s\nAllowedIPs = %s/32\n' "$name" "$pub" "$client_ip" > "$peer_file"
  cat "$peer_file" >> "$CONF"
  if wg addconf "$WG_IF" "$peer_file" 2>/dev/null; then
    log "Клиент добавлен на лету, текущие подключения не оборвутся"
  else
    warn "Конфиг обновлён, но клиент применится после перезапуска: sudo wg-quick up ${WG_IF} (или перезагрузка)"
  fi
  rm -f "$peer_file"
  printf '%s:%s:%s\n' "$name" "$client_ip" "$pub" >> "$REGISTRY"
  chmod 600 "$CONF" 2>/dev/null || true
  chmod 600 "$REGISTRY" 2>/dev/null || true

  cat > "${CONF_DIR}/${name}.conf" <<CLIENT_EOF
[Interface]
PrivateKey = ${priv}
Address = ${client_ip}/24
DNS = ${DNS_SERVERS}

[Peer]
PublicKey = ${S_PUB}
Endpoint = ${SERVER_HOST}:${WG_PORT}
AllowedIPs = 0.0.0.0/0, ::/0
PersistentKeepalive = 25
CLIENT_EOF
  chmod 600 "${CONF_DIR}/${name}.conf"
  show_client "$name"
}

do_install() {
  require_root "install"
  check_os
  [ -f "$CONF" ] && die "VPN уже установлен (${CONF}). Добавить клиента: sudo bash $0 add <имя>"
  install_packages
  detect_network

  mkdir -p "$CONF_DIR"
  chmod 700 "$CONF_DIR"
  : > "$REGISTRY"
  chmod 600 "$REGISTRY"

  local s_priv s_pub
  read -r s_priv s_pub <<<"$(gen_keys)"

  cat > "$CONF" <<CONF_EOF
[Interface]
Address = ${SERVER_ADDR}/24
ListenPort = ${WG_PORT}
PrivateKey = ${s_priv}
PostUp = iptables -t nat -A POSTROUTING -o ${WAN_IF} -j MASQUERADE; iptables -A FORWARD -i %i -o ${WAN_IF} -j ACCEPT; iptables -A FORWARD -i ${WAN_IF} -o %i -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT
PostDown = iptables -t nat -D POSTROUTING -o ${WAN_IF} -j MASQUERADE; iptables -D FORWARD -i %i -o ${WAN_IF} -j ACCEPT; iptables -D FORWARD -i ${WAN_IF} -o %i -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT
CONF_EOF
  chmod 600 "$CONF"

  # IP-форвардинг — без него VPN не пустит трафик в интернет.
  cat > /etc/sysctl.d/99-wireguard.conf <<'SYSCTL_EOF'
net.ipv4.ip_forward = 1
net.ipv6.conf.all.forwarding = 1
SYSCTL_EOF
  sysctl --system >/dev/null 2>&1 || sysctl -w net.ipv4.ip_forward=1 >/dev/null 2>&1 || warn "Не удалось включить IP-форвардинг автоматически"

  # Если активен ufw — открыть порт VPN.
  if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
    ufw allow "${WG_PORT}/udp" >/dev/null 2>&1 && log "Порт ${WG_PORT}/udp открыт в ufw"
  fi

  S_PUB="$s_pub"
  wg-quick up "$WG_IF" || die "Не удалось поднять ${WG_IF} — проверь, что модуль ядра wg доступен (возможно, понадобится перезагрузка)"
  systemctl enable "wg-quick@${WG_IF}" >/dev/null 2>&1 || warn "Не включился автозапуск: systemctl enable wg-quick@${WG_IF}"

  log "Сервер поднялся: ${SERVER_HOST}:${WG_PORT} (интерфейс ${WAN_IF}, сеть ${WG_NET}.0/24)"
  add_client "client"

  echo
  log "Готово! Новый клиент: sudo bash $0 add <имя>. Удаление всего VPN: sudo bash $0 remove"
  log "Сделай резервную копию /etc/wireguard — это ключи твоего VPN."
}

do_remove() {
  require_root "remove"
  [ -f "$CONF" ] || die "VPN не установлен"
  wg-quick down "$WG_IF" 2>/dev/null || true
  systemctl disable "wg-quick@${WG_IF}" 2>/dev/null || true
  rm -rf "$CONF_DIR"
  rm -f /etc/sysctl.d/99-wireguard.conf
  sysctl --system >/dev/null 2>&1 || true
  log "VPN полностью удалён. Конфиги стёрты — установи заново при желании."
}

main() {
  case "${1:-install}" in
    install)
      do_install
      ;;
    add)
      require_root "add"
      check_os
      command -v wg >/dev/null 2>&1 || install_packages
      load_server_info
      local name="${2:-}"
      if [ -z "$name" ]; then
        local n=1
        [ -f "$REGISTRY" ] && n="$(( $(wc -l < "$REGISTRY") + 1 ))"
        name="client${n}"
      fi
      name="$(printf '%s' "$name" | tr -cd '[:alnum:]_-')"
      [ -n "$name" ] || name="client"
      if [ -e "${CONF_DIR}/${name}.conf" ]; then
        die "Клиент «${name}» уже существует"
      fi
      add_client "$name"
      ;;
    remove)
      do_remove
      ;;
    *)
      die "Использование: sudo bash $0 [install | add <имя> | remove]"
      ;;
  esac
}

main "$@"