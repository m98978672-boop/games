#!/usr/bin/env bash
# Сборка Pogodka.apk без Gradle/AGP: aapt2 + javac + d8 + zipalign + apksigner.
# Требования: JDK 17 и Android SDK (platforms;android-35, build-tools;35.0.0).
# Результат: weather-meta/Pogodka.apk
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-${HOME}/Android/Sdk}}"
API_LEVEL="${API_LEVEL:-35}"
BUILD_TOOLS="${BUILD_TOOLS:-35.0.0}"
VERSION_CODE=6
VERSION_NAME=1.1.4
PLATFORM_JAR="${ANDROID_HOME}/platforms/android-${API_LEVEL}/android.jar"
AAPT2="${ANDROID_HOME}/build-tools/${BUILD_TOOLS}/aapt2"
D8="${ANDROID_HOME}/build-tools/${BUILD_TOOLS}/d8"
ZIPALIGN="${ANDROID_HOME}/build-tools/${BUILD_TOOLS}/zipalign"
APKSIGNER="${ANDROID_HOME}/build-tools/${BUILD_TOOLS}/apksigner"

for tool in "${PLATFORM_JAR}" "${AAPT2}" "${D8}" "${ZIPALIGN}" "${APKSIGNER}"; do
    if [[ ! -e "${tool}" ]]; then
        echo "Не найдено: ${tool}" >&2
        echo "Установи Android SDK: platform-tools, platforms;android-${API_LEVEL}, build-tools;${BUILD_TOOLS}" >&2
        echo "или запусти сборку через GitHub Actions (workflow weather-meta-apk)." >&2
        exit 1
    fi
done
command -v javac >/dev/null || { echo "Нужен JDK 17 (javac не найден)" >&2; exit 1; }
command -v jar >/dev/null || { echo "Нужен JDK (jar не найден)" >&2; exit 1; }
command -v keytool >/dev/null || { echo "Нужен JDK (keytool не найден)" >&2; exit 1; }
command -v zip >/dev/null || { echo "Нужен zip" >&2; exit 1; }

WORK="${ROOT}/android/build-work"
rm -rf "${WORK}"
mkdir -p "${WORK}/classes" "${WORK}/dex" "${WORK}/assets/www"

echo "==> Копирую веб-ассеты в APK (assets/www)"
cp -R "${ROOT}/www/." "${WORK}/assets/www/"
# Вшиваем версию в копию JS внутри APK (исходник в репозитории не трогаем)
sed -i "s/__APP_VERSION_CODE__/${VERSION_CODE}/g; s/__APP_VERSION_NAME__/${VERSION_NAME}/g" "${WORK}/assets/www/app.js" 2>/dev/null || true

echo "==> Компилирую ресурсы (aapt2)"
"${AAPT2}" compile --dir "${SCRIPT_DIR}/res" -o "${WORK}/res.zip"

echo "==> Собираю базовый APK (aapt2 link)"
"${AAPT2}" link \
    -o "${WORK}/app-unsigned.apk" \
    -I "${PLATFORM_JAR}" \
    --manifest "${SCRIPT_DIR}/AndroidManifest.xml" \
    --min-sdk-version 26 \
    --target-sdk-version "${API_LEVEL}" \
    --auto-add-overlay \
    "${WORK}/res.zip" \
    -A "${WORK}/assets" \
    --version-code ${VERSION_CODE} \
    --version-name ${VERSION_NAME}

echo "==> Компилирую Java-обёртку (javac)"
mapfile -t SOURCES < <(find "${SCRIPT_DIR}/java" -name '*.java' | sort)
if ! javac -encoding UTF-8 -source 17 -target 17 \
    -classpath "${PLATFORM_JAR}" \
    -d "${WORK}/classes" "${SOURCES[@]}" > "${WORK}/javac.log" 2>&1; then
    grep -E "error:|[.]java:" "${WORK}/javac.log" | head -20 | while IFS= read -r line; do echo "::error::${line}"; done
    cat "${WORK}/javac.log"
    exit 1
fi
( cd "${WORK}/classes" && jar cf "${WORK}/classes.jar" . )

echo "==> Конвертирую в dex (d8)"
"${D8}" --release --min-api 26 --output "${WORK}/dex" "${WORK}/classes.jar"
( cd "${WORK}/dex" && zip -q "${WORK}/app-unsigned.apk" classes.dex )

echo "==> Выравниваю APK (zipalign)"
"${ZIPALIGN}" -f -p 4 "${WORK}/app-unsigned.apk" "${WORK}/app-aligned.apk"

echo "==> Подписываю APK (apksigner)"
# Постоянный ключ (android/release.keystore) — без него автообновление не встанет поверх.
KEYSTORE_PATH="${KEYSTORE_PATH:-${SCRIPT_DIR}/release.keystore}"
KEYSTORE_PASSWORD="${KEYSTORE_PASSWORD:-metameteo}"
KEY_ALIAS="${KEY_ALIAS:-metameteo}"
if [[ ! -f "${KEYSTORE_PATH}" ]]; then
    echo "Генерирую временный keystore: ${KEYSTORE_PATH}"
    keytool -genkeypair -keystore "${KEYSTORE_PATH}" -alias "${KEY_ALIAS}" \
        -keyalg RSA -keysize 2048 -validity 10000 \
        -storepass "${KEYSTORE_PASSWORD}" -keypass "${KEYSTORE_PASSWORD}" \
        -dname "CN=Pogodka,O=Pogodka,C=NL" >/dev/null 2>&1
fi
OUT="${ROOT}/Pogodka.apk"
"${APKSIGNER}" sign \
    --ks "${KEYSTORE_PATH}" \
    --ks-pass "pass:${KEYSTORE_PASSWORD}" \
    --key-pass "pass:${KEYSTORE_PASSWORD}" \
    --ks-key-alias "${KEY_ALIAS}" \
    --out "${OUT}" \
    "${WORK}/app-aligned.apk"

echo "==> Проверяю подпись"
"${APKSIGNER}" verify --verbose "${OUT}" | head -20
ls -lh "${OUT}"

echo "==> Пишу version.json для автообновления"
if command -v sha256sum >/dev/null 2>&1; then
    SHA256=$(sha256sum "${OUT}" | awk '{print $1}')
else
    SHA256=$(shasum -a 256 "${OUT}" | awk '{print $1}')
fi
cat > "${ROOT}/version.json" <<EOF
{
  "version": "${VERSION_NAME}",
  "versionCode": ${VERSION_CODE},
  "sha256": "${SHA256}",
  "apk": "Pogodka.apk",
  "notes": "Исправлена загрузка прогноза; автообновление и резервные источники"
}
EOF
echo "Готово: ${OUT}"
