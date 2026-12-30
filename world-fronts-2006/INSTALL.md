# INSTALL — World Fronts: 2006

## 1. Импорт `.rbxlx`

1. Запустите Roblox Studio.
2. **File → Open from File…** (или двойной щелчок по файлу).
3. Выберите `deliverables/WorldFronts2006.rbxlx`.
4. Studio откроет место; в Explorer появятся:
   - `Workspace` (World/Continents, Territories, Infrastructure, Roads, Decor; Units; Effects; BaseSpawn; Terrain)
   - `ReplicatedStorage` (Shared: 6 ModuleScript; Remotes: 18 RemoteEvent; Packages)
   - `ServerScriptService` (ServerModules: 19 ModuleScript; ServerScripts: 7 Script)
   - `ServerStorage` (Maps/WorldMap, Assets/GeneratedModels, Assets/UIAssets)
   - `StarterGui` (ScreenGui `WorldFrontsUI` с панелями)
   - `StarterPlayer` (StarterPlayerScripts: 10 LocalScript + 3 ModuleScript; StarterCharacterScripts)
   - `Lighting` (Atmosphere, Clouds, Sky)

Если Studio предложит «Upgrade place» — согласитесь, структура скриптов не меняется.

## 2. Проверка скриптов

1. Откройте `ServerScriptService/ServerModules/Config` (ReplicatedStorage/Shared/Config) — код должен отображаться.
2. Нажмите **Test → Start**. В Output должно появиться:
   ```
   [WorldFronts2006] Server ready. Nations: 6
   [WorldFronts2006] TestCommands enabled (Studio + DEV_MODE). Try /help
   [WorldFronts2006] Client ready for <имя>
   ```
3. Красных ошибок в Output быть не должно.

## 3. Настройка API Services (для DataStore)

1. **Home → Game Settings → Security**.
2. Включите **Enable Studio Access to API Services**.
3. **Game Settings → Permissions**: для теста достаточно `None` (внешние HTTP не нужны).

Без этого шага игра работает, но сохранение идёт в память сервера
(см. `README.md → DataStore`).

## 4. Запуск тестов

- **Test → Start** — одиночная игра.
- **Test → Clients and Servers → 2 Players → Start** — два клиента и сервер.
- В чате (только Studio + `Config.DEV_MODE = true`):
  - `/help` — список команд;
  - `/selfcheck` — 14 автоматических проверок (`InternalChecks`);
  - `/givegold 5000`, `/spawnarmy Tank 3`, `/simulateeconomy 5`,
    `/resave`, `/reloadstate`, `/dumpworld`, `/forcecapture 17`,
    `/setai Hard`, `/spawnenemy Legendary`, `/disableai`, `/enableai`,
    `/speedtime 4`, `/resetproposals`, `/tp 12`, `/showdebug`, `/giveterritory`.
- Альтернативно из **Command Bar**:
  ```lua
  local b = game.ServerStorage.TestCommandBridge
  print(b:Invoke("selfcheck"))
  ```

## 5. Публикация в Roblox

1. **File → Publish to Roblox As…** → создайте новый place.
2. После публикации включите **Studio Access to API Services** для сохранения.
3. Проверьте `MaxPlayers` (по умолчанию 8) в Game Settings.

## 6. Roblox Studio CLI (если доступен)

В этой среде Roblox Studio CLI отсутствует, поэтому:

- `.rbxl` не создавался (не выдаём несуществующий файл);
- публикация не выполнялась (нет publish-credentials).

При наличии Studio CLI команды такие:

```
# macOS/Linux-подобные обёртки
RobloxStudio --task EditFile --file WorldFronts2006.rbxlx
RobloxStudio --task Publish --file WorldFronts2006.rbxlx --placeId <id>

# Windows
RobloxStudioBeta.exe -task EditFile -file WorldFronts2006.rbxlx
RobloxStudioBeta.exe -task Publish -file WorldFronts2006.rbxlx -placeId <id>
```

Перед публикацией всегда выполняйте `/selfcheck` и проверку двух игроков.

## 7. Типичные проблемы

| Симптом | Причина | Решение |
|---|---|---|
| «HTTP 403 / DataStore не доступен» | нет API-доступа | включить Studio Access to API Services |
| Персонаж падает сквозь карту | карта ещё строится | подождите 1–2 секунды после Start; карта создаётся в `Main` |
| Нет панелей | `ScreenGui` отключён | `StarterGui.WorldFrontsUI.Enabled = true` |
| Пустой чат-команды | `Config.DEV_MODE = false` или не Studio | включить DEV_MODE, запустить в Studio |
| «Remotes folder is missing» | кто-то удалил `ReplicatedStorage.Remotes` | перезапустить сервер — `RemoteService.ensureRemotes()` пересоздаст |
