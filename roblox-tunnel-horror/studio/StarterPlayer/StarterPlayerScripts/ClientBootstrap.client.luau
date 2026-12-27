--!strict
--[[
	ClientBootstrap — единственный LocalScript на клиенте. Собирает UI, включает эффекты
	камеры, звук и подключает лобби-контроллер.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap  (LocalScript)
	Дочерняя папка: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules
		Ui, CameraFx, SoundController, SoundManager, ScareFx, EndingScreen, LobbyController
		и остальные контроллеры этапов 2–4  (все ModuleScript)

	Порядок инициализации важен: Ui создаёт PlayerGui.GameUI, на который опираются
	CameraFx.fade и LobbyController.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Settings = require(Shared:WaitForChild("Settings"))
local Localization = require(Shared:WaitForChild("Localization"))
local Tags = require(Shared:WaitForChild("Tags"))
local Props = require(Shared:WaitForChild("Props"))

local Modules = script.Parent:WaitForChild("Modules")
local Ui = require(Modules:WaitForChild("Ui"))
local CameraFx = require(Modules:WaitForChild("CameraFx"))
local SoundController = require(Modules:WaitForChild("SoundController"))
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))
local PlayerHud = require(Modules:WaitForChild("PlayerHud"))
local PlayerController = require(Modules:WaitForChild("PlayerController"))
local AnimationController = require(Modules:WaitForChild("AnimationController"))
local FlashlightController = require(Modules:WaitForChild("FlashlightController"))
local WeaponController = require(Modules:WaitForChild("WeaponController"))
local FirstPersonController = require(Modules:WaitForChild("FirstPersonController"))
local UnderwaterController = require(Modules:WaitForChild("UnderwaterController"))
local TrapController = require(Modules:WaitForChild("TrapController"))
local EnemyController = require(Modules:WaitForChild("EnemyController"))
local SoundManager = require(Modules:WaitForChild("SoundManager"))
local ScareFx = require(Modules:WaitForChild("ScareFx"))
local EndingScreen = require(Modules:WaitForChild("EndingScreen"))
local LobbyController = require(Modules:WaitForChild("LobbyController"))
local QuickChat = require(Modules:WaitForChild("QuickChat"))
local SettingsPanel = require(Modules:WaitForChild("SettingsPanel"))

local player = Players.LocalPlayer

-- Локальные предпочтения: язык и тонкая настройка. Сервер их не читает.
Localization.init()
Settings.init()

-- Восстанавливаем проперти, которые Rojo не применил в .model.json
-- (UDim2 Position/Size, Color3uint8 Color, Font и т.д.) из R_* атрибутов.
-- Должно быть до Ui.init(), который работает с UI-элементами.
Props.restoreAll()

-- Восстанавливаем CollectionService-теги (CrawlZone и др.) из атрибута "Tags"
-- до инициализации PlayerController, который на старте делает GetTagged("CrawlZone").
Tags.restoreAll()

Ui.init(player)
CameraFx.init()
SoundController.init("Lobby")
SoundManager.init("Lobby")
LocalPlayerState.init()
PlayerHud.init()
FirstPersonController.init()
AnimationController.init()
PlayerController.init()
FlashlightController.init()
WeaponController.init()
UnderwaterController.init()
TrapController.init()
EnemyController.init()
ScareFx.init()
EndingScreen.init()
LobbyController.init()
QuickChat.init()
SettingsPanel.init()

-- Применяем тонкую настройку к живым системам сразу и при каждом изменении.
local function applySettings(settings: { [string]: any }): ()
	SoundManager.applySettings(settings)
	FirstPersonController.applySettings(settings)
	Ui.setHintsVisible(settings.hintsEnabled == true)
	Ui.setSubtitlesVisible(settings.subtitlesEnabled == true)
	Ui.setLobbyHighlights(settings.lobbyHighlightsEnabled == true)
	CameraFx.setShakeEnabled(settings.screenShakeEnabled == true)
end
applySettings(Settings.getAll())
Settings.onChange(function(_key: any, _value: any)
	applySettings(Settings.getAll())
end)

-- Выбор локализации при заходе в игру: выбор сохраняется навсегда (UserSettings).
SettingsPanel.showEntryOverlay()

-- Пока идёт загрузка, экран чёрный: игрок не должен видеть, как реплицируется карта.
CameraFx.fade(1, 0)
task.delay(0.6, function()
	CameraFx.fade(0, 1.2)
end)

print("[ClientBootstrap] клиент запущен: настройки, локализация ("
	.. Localization.getLanguage() .. "), быстрый чат, HUD + скримеры + концовки; пистолет "
	.. Config.STAGE2.magazine .. " патронов, фонарь " .. Config.STAGE2.batterySeconds
	.. " c, кислород " .. Config.STAGE3.oxygenMax .. " c, жизней " .. Config.STAGE5.endings.lives)
