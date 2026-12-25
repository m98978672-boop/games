# NexCoin — клиентский мод (Fabric 1.21.1)

## Как собрать (на машине с JDK 25+ и интернетом)
```
cd client-mod
./gradlew build
```
- Java 25+ (JDK 25 для build-toolchain, compile target — 21)
- Fabric Loom 1.20-SNAPSHOT / Minecraft 1.21.1 (gradle.properties)
- Fabric Loader 0.20.1 + Fabric API 0.116.19+1.21.1

Результат: `build/libs/nexcoin-client-mod-*.jar`

## Как установить
1. Положить .jar в .minecraft/mods/
2. Запустить Minecraft с Fabric
3. Клавиша **B** — открыть меню NexCoin
   - ⛏️/Обновить — майнинг (10 осколков = 1 NXC)
   - ➡️ Перейти на сервер из задания (1 клик)
   - Esc — закрыть

## Конфигурация
Ядро по умолчанию: `http://127.0.0.1:8788` (см. NexCoinApi.java).
Для прод-окружения: заменить `findCoreUrl()` в NexCoinClient / NexCoinApi.

## CI
Сборка и загрузка .jar — в GitHub Actions (nexcoin-mod-build.yml).
Скачай артефакт `nexcoin-client-mod` с CI-запуска.
