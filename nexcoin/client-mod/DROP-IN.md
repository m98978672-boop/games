# NexCoin — клиентский мод (Fabric)

## Как собрать (на машине с JDK 17+ и интернетом)
```
cd client-mod
./gradlew build
```
Если нет Gradle-wrapper, сначала:
```
gradle wrapper --gradle-version 8.12
```

- Java 17+ (рекомендуется 21)
- Fabric Loom 1.7.0+ / Minecraft 1.21 (build.gradle)
- Fabric API 0.100.0+1.21 (или новее)

Результат: `build/libs/nexcoin-client-mod-*.jar`

## Как установить
1. Положить `.jar` в `.minecraft/mods/`
2. Запустить Minecraft с Fabric
3. Клавиша **B** — открыть меню NexCoin
   - I — кликнуть майнинг
   - J — перейти на сервер из задания (1 клик)
   - R — обновить данные
   - Esc — закрыть

## Конфигурация
Ядро по умолчанию: `http://127.0.0.1:8788` (см. NexCoinApi.java).
Для прод-окружения: заменить `findCoreUrl()` в NexCoinClient / NexCoinApi.
