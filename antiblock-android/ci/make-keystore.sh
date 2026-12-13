#!/usr/bin/env bash
# Как был сделан ключ подписи.
#
# Заново его запускать не нужно: новый ключ не подойдёт к уже установленному
# приложению, и обновление поверх старой версии не встанет. Скрипт оставлен,
# чтобы было понятно, откуда взялся файл antiblock-release.p12.
set -euo pipefail
cd "$(dirname "$0")/keystore"

keytool -genkeypair -v \
  -keystore antiblock-release.p12 \
  -storetype PKCS12 -keyalg RSA -keysize 2048 -validity 10950 \
  -alias antiblock -storepass antiblock -keypass antiblock \
  -dname "CN=Antiblock, OU=Antiblock, O=Antiblock, C=NL"

keytool -list -v -keystore antiblock-release.p12 -storepass antiblock \
  | grep -m1 'SHA256:' | sed 's/.*SHA256: //' | tr -d ':' | tr 'A-F' 'a-f' > SHA256.txt

echo "ключ готов, отпечаток в SHA256.txt"
