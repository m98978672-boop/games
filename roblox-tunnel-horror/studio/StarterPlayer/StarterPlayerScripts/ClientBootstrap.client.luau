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

local Modules = script:WaitForChild("Modules")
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

local player = Players.LocalPlayer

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

-- Пока идёт загрузка, экран чёрный: игрок не должен видеть, как реплицируется карта.
CameraFx.fade(1, 0)
task.delay(0.6, function()
	CameraFx.fade(0, 1.2)
end)

print("[ClientBootstrap] клиент этапа 5 запущен: HUD + 5 скримеров + экран концовок; пистолет "
	.. Config.STAGE2.magazine .. " патронов, фонарь " .. Config.STAGE2.batterySeconds
	.. " c, кислород " .. Config.STAGE3.oxygenMax .. " c, жизней " .. Config.STAGE5.endings.lives)
