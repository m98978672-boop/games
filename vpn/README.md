# Свой VPN — бесплатная установка WireGuard + руководство

Раздел витрины Games. Честный ответ на запрос «сделай бесплатный VPN»:
статичная страница не может быть VPN-сервером (VPN — машина в интернете,
через которую идёт трафик), поэтому раздел даёт два реальных бесплатных пути:

1. **Свой сервер на WireGuard** — `wireguard-install.sh` поднимает личный VPN
   на free-tier VPS (Oracle Cloud Always Free / Google Cloud e2-micro):
   установка пакетов, NAT, IP-форвардинг, автозапуск, клиенты с QR-кодами.
2. **Бесплатные приложения** без своего сервера — Cloudflare 1.1.1.1 (WARP),
   ProtonVPN Free, Windscribe Free + MTProto-прокси для Telegram (со ссылкой
   на раздел «Антиблок», куда прокси можно добавить).

Чего в разделе **нет намеренно**: Supabase Edge Functions не годятся как VPN —
рантайм без raw-сокетов, HTTP(S)-ретрансляция вместо туннеля, и это нарушило бы
ToS. Развёрнутый там ретранслятор описан в `antiblock/README.md` — и это не VPN:
только веб-страницы, без cookie/UDP.

## Файлы

| Файл | Роль |
|---|---|
| `index.html` | руководство + генератор конфига; движок подключён по правилу репозитория |
| `app.js` | генератор `.conf` и кнопки «копировать» — всё в браузере пользователя, ключи никуда не уходят |
| `style.css` | своя вёрстка на токенах `shared/tokens.css` (первая строка `@import`) |
| `wireguard-install.sh` | установщик VPN для сервера (режимы: `install`, `add <имя>`, `remove`) |
| `shadowsocks-install.sh` | альтернативный протокол Shadowsocks AEAD по TCP 443 (`install`/`remove`), ссылка `ss://` + QR |

На странице также есть таблица сравнения протоколов (WireGuard / Shadowsocks / Tor /
WARP): что быстрее, что живучее при DPI и где брать клиент. Первая панель отвечает на
самый частый вопрос — «YouTube открывается, но медленно»: это плановое замедление
провайдером (ТСПУ), и там же — что реально возвращает скорость (1.1.1.1/WARP, свой
WireGuard/Shadowsocks на VPS), а что нет (браузерные ретрансляторы).

## Скрипт `wireguard-install.sh`

```bash
# на свежем Ubuntu 22.04+/Debian 12 от root:
curl -fsSL https://m98978672-boop.github.io/games/vpn/wireguard-install.sh -o wireguard-install.sh
sudo bash wireguard-install.sh            # установка + первый клиент (конфиг + QR в терминал)
sudo bash wireguard-install.sh add phone2 # ещё один клиент
sudo WG_PORT=12345 bash wireguard-install.sh  # свой порт
sudo bash wireguard-install.sh remove     # полный снос
```

Что делает: ставит `wireguard-tools`/`qrencode`/`iptables`, создаёт `wg0`
(10.66.66.0/24) с MASQUERADE через WAN-интерфейс, включает форвардинг
(`/etc/sysctl.d/99-wireguard.conf`), открывает порт в ufw (если активен),
поднимает `wg-quick@wg0` с автозапуском, ведёт реестр клиентов
`/etc/wireguard/clients.txt`, для каждого клиента печатает `.conf` и QR.
Внешний IP определяется через api.ipify.org/ifconfig.me (с предупреждением,
если получился локальный адрес за NAT). Скрипт неинтерактивен — годится для
конвейеров. Проверка синтаксиса: `bash -n vpn/wireguard-install.sh`.

Скрипт `shadowsocks-install.sh` — тот же принцип для второго протокола:
`apt`-пакет `shadowsocks-libev`, AEAD-шифр `chacha20-ietf-poly1305`
(или `aes-256-gcm` через `SS_METHOD`), TCP-порт 443 (через `SS_PORT`),
пароль генерирует `openssl rand`, на выходе — SIP002-ссылка `ss://…`
(base64url) и QR через `qrencode`; ссылка импортируется в Outline/Shadowsocks
-клиенты. Режимы: `install`, `remove`. Проверка синтаксиса:
`bash -n vpn/shadowsocks-install.sh`.

## Генератор конфига

Поля (endpoint, порт, ключи, DNS, AllowedIPs) → живой предпросмотр `.conf` →
скачивание Blob'ом или копирование. Ключи вводятся вручную из вывода скрипта:
curve25519-ключи в браузере не генерируем — у WireGuard есть `wg genkey`,
а установочный скрипт создаёт ключи сам. Ключи никуда не отправляются.

## Правила репозитория

Раздел зарегистрирован в `shared/engine-registry.json` (id `vpn`, kind
`department`), движок подключён до скриптов раздела, плашка — в шапке
(`[data-engine-badge]`), версия — в подвале (`[data-engine-version]`).
Проверки: `node game-base/tests/engine.mjs`, `node tools/tests/hidden-attribute.mjs`.

## Ограничения (честно)

- Oracle может перевыбрать простаивающий Always Free-инстанс (нагрузка < 20%
  неделю) — в руководстве это предупреждение есть; резервную копию
  `/etc/wireguard` стоит сохранять.
- Бесплатные приложения (1.1.1.1, Proton, Windscribe) — чужие сервисы со
  своими лимитами; страница только даёт официальные ссылки.