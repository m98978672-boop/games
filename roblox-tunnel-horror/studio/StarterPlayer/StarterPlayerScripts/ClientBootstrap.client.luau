--!strict
--[[
	ClientBootstrap — единственный LocalScript на клиенте. Собирает UI, включает эффекты
	камеры, звук и подключает лобби-контроллер.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap  (LocalScript)
	Дочерняя папка: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules
		Ui, CameraFx, SoundController, LobbyController  (все ModuleScript)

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
local LobbyController = require(Modules:WaitForChild("LobbyController"))

local player = Players.LocalPlayer

Ui.init(player)
CameraFx.init()
SoundController.init("Lobby")
LobbyController.init()

-- Пока идёт загрузка, экран чёрный: игрок не должен видеть, как реплицируется карта.
CameraFx.fade(1, 0)
task.delay(0.6, function()
	CameraFx.fade(0, 1.2)
end)

print("[ClientBootstrap] клиент этапа 1 запущен, таймер готовности " .. Config.READY_COUNTDOWN .. " c")
