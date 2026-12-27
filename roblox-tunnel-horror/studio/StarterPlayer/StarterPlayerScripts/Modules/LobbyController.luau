--!strict
--[[
	LobbyController — клиентская логика лобби: запрашивает снимок состояния, рисует его,
	шлёт команды на сервер (с локальным троттлингом), крутит таймер 15 секунд,
	переключает режим кнопками на доске ModeBoard и управляет затемнением при телепорте.

	Куда положить: StarterPlayer/StarterPlayerScripts/Modules/LobbyController  (ModuleScript)
	Правило: клиент НИЧЕГО не решает сам — только отправляет намерение и рисует ответ сервера.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))
local Util = require(Shared:WaitForChild("Util"))

local Modules = script.Parent
local Ui = require(Modules:WaitForChild("Ui"))
local CameraFx = require(Modules:WaitForChild("CameraFx"))
local SoundManager = require(Modules:WaitForChild("SoundManager"))

local LobbyController = {}

local current: Config.Snapshot? = nil
local lastSent: { [string]: number } = {}
local modeBoardBound = false

local function send(action: string, value: any?): ()
	local now = os.clock()
	local previous = lastSent[action]
	if previous ~= nil and now - previous < Config.CLIENT_COMMAND_COOLDOWN then
		return
	end
	lastSent[action] = now
	Net.send(action, value)
end

local function applySnapshot(snapshot: Config.Snapshot): ()
	current = snapshot
	Ui.render(snapshot, Players.LocalPlayer.UserId)
	if typeof(snapshot.browser) == "table" then
		Ui.renderBrowser(snapshot.browser :: { Config.BrowserEntry })
	end
	-- Камера на клиенте управляется только FirstPersonController (из Stats.inMatch,
	-- который ставит сервер). LobbyController не трогает CameraMode — иначе
	-- фаза снимка и статс-пакет начинают бороться за режим камеры.
end

local function onStatePacket(packet: Net.Packet): ()
	local snapshot = packet.snapshot
	if typeof(snapshot) ~= "table" then
		return
	end
	applySnapshot(snapshot :: Config.Snapshot)
end

-- Кнопки на доске ModeBoard (SurfaceGui из builder.lua) работают как второй способ
-- сменить режим — рядом с кнопкой в панели. Сервер проверит, что игрок хост.
local function bindModeBoard(): ()
	if modeBoardBound then
		return
	end
	local board = Workspace:FindFirstChild(Config.NAMES.modeBoard, true)
	if board == nil then
		return
	end
	for mode, buttonName in pairs(Config.NAMES.modeButtons) do
		local button = board:FindFirstChild(buttonName, true)
		if button ~= nil and button:IsA("GuiButton") then
			button.Activated:Connect(function()
				send("setMode", mode)
			end)
		else
			warn("[LobbyController] на ModeBoard нет кнопки «" .. buttonName .. "»")
		end
	end
	modeBoardBound = true
end

local function startCountdownLoop(): ()
	RunService.Heartbeat:Connect(function()
		local snapshot = current
		if snapshot == nil then
			return
		end
		local endsAt = snapshot.countdownEndsAt
		if endsAt == nil then
			Ui.setCountdown("", false)
			return
		end
		local left = endsAt - Workspace:GetServerTimeNow()
		if left < 0 then
			left = 0
		end
		Ui.setCountdown(Util.formatClock(left), true)
	end)
end

local function requestInitialState(): ()
	task.spawn(function()
		for attempt = 1, 20 do
			local ok, result = pcall(function()
				return Net.getLobbyState():InvokeServer()
			end)
			if ok and typeof(result) == "table" then
				applySnapshot(result :: Config.Snapshot)
				return
			end
			if attempt % 5 == 0 then
				warn("[LobbyController] ждём сервер лобби, попытка " .. attempt)
			end
			task.wait(0.5)
		end
		Ui.notice("Сервер лобби не отвечает — перезайдите на сервер", "error")
	end)
end

function LobbyController.init(): ()
	Ui.bind(function(action: string, value: any?)
		-- value обязателен для createRoom/joinRoom/setRole/kick/setPassword.
		send(action, value)
	end)

	Net.lobbyAction().OnClientEvent:Connect(function(packet: Net.Packet)
		if typeof(packet) ~= "table" then
			return
		end
		local kind = packet.kind
		if kind == "state" then
			onStatePacket(packet)
		elseif kind == "browser" then
			if typeof(packet.rooms) == "table" then
				Ui.renderBrowser(packet.rooms :: { Config.BrowserEntry })
			end
		elseif kind == "notice" then
			local text = packet.text
			if typeof(text) == "string" then
				local key = packet.key
				Ui.notice(text, packet.tone, if typeof(key) == "string" then key else nil)
			end
		end
	end)

	Net.startGame().OnClientEvent:Connect(function(packet: Net.Packet)
		if typeof(packet) ~= "table" then
			return
		end
		local kind = packet.kind
		if kind == "fadeOut" then
			local text = packet.text
			CameraFx.fade(1, Config.TELEPORT.fadeOut, if typeof(text) == "string" then text else "…")
		elseif kind == "fadeIn" then
			CameraFx.fade(0, Config.TELEPORT.fadeIn)
		end
	end)

	Net.zoneChanged().OnClientEvent:Connect(function(zone: any)
		if typeof(zone) == "string" then
			SoundManager.setZone(zone :: Config.WorldZone)
		end
	end)

	Players.LocalPlayer.CharacterAdded:Connect(function()
		-- после респавна вызываем сервер за актуальным снимком (панель не должна «залипнуть»)
		task.wait(0.5)
		requestInitialState()
	end)

	bindModeBoard()
	startCountdownLoop()
	requestInitialState()
	print("[LobbyController] клиент лобби готов")
end

return LobbyController
