--!strict
--[[
	PlayerController — стойки и камера игрока на клиенте:
		• C          — ползти / встать (тоннели узкие: хитбокс и скорость меняет сервер);
		• LeftCtrl   — присесть / встать;
		• LeftShift  — бежать (удерживать, тратит стамину);
		• покачивание камеры (bobbing) для шага, приседа и ползания;
		• шаги, звук ползания и тяжёлое дыхание при низкой стамине.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/PlayerController  (ModuleScript)

	Клиент двигает только CameraOffset (визуал) и отправляет намерение в Remotes/CrouchState.
	Скорость, прыжок и хитбокс задаёт сервер (SurvivalService), поэтому рассинхрона нет.
]]

local Players = game:GetService("Players")
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local Modules = script.Parent
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))
local SoundController = require(Modules:WaitForChild("SoundController"))

local PlayerController = {}

local S = Config.STAGE2
local player = Players.LocalPlayer

local stance: string = "Stand"
local sprintHeld: boolean = false
local currentOffset: number = 0
local bobPhase: number = 0
local stepTimer: number = 0
local lastSent: number = 0
local crawlZones: { BasePart } = {}

-- множители покачивания по стойкам
local BOB = {
	Stand = { amplitude = 0.14, frequency = 9.2, stepInterval = 0.5 },
	Crouch = { amplitude = 0.08, frequency = 7.4, stepInterval = 0.72 },
	Crawl = { amplitude = 0.05, frequency = 4.6, stepInterval = 0.95 },
}

local function sendIntent(force: boolean?): ()
	local now = os.clock()
	if not force and now - lastSent < 0.12 then
		return
	end
	lastSent = now
	Net.crouchState():FireServer({ stance = stance, sprint = sprintHeld and stance == "Stand" })
end

local function setStance(next: string): ()
	if stance == next then
		return
	end
	stance = next
	sendIntent(true)
end

-- Низкие лазы (тег CrawlZone, атрибут ForceCrawl) — этап 3: в них сервер разрешает только
-- ползти, поэтому клиент сам переключает стойку, чтобы игрок не бился головой о потолок.
local function refreshCrawlZones(): ()
	table.clear(crawlZones)
	for _, instance in ipairs(CollectionService:GetTagged("CrawlZone")) do
		if instance:IsA("BasePart") and instance:GetAttribute("ForceCrawl") == true then
			table.insert(crawlZones, instance)
		end
	end
end

local function insideForcedCrawl(position: Vector3): boolean
	for _, zone in ipairs(crawlZones) do
		local localPoint = zone.CFrame:PointToObjectSpace(position)
		local half = zone.Size * 0.5
		if math.abs(localPoint.X) <= half.X and math.abs(localPoint.Y) <= half.Y and math.abs(localPoint.Z) <= half.Z then
			return true
		end
	end
	return false
end

local function humanoidOf(): Humanoid?
	local character = player.Character
	if character == nil then
		return nil
	end
	return character:FindFirstChildOfClass("Humanoid")
end

-- ---------------------------------------------------------------- ввод
local function onInput(input: InputObject, processed: boolean): ()
	if processed then
		return
	end
	local stats = LocalPlayerState.get()
	if not stats.inMatch and input.KeyCode ~= Enum.KeyCode.Unknown then
		-- в лобби стойки не нужны: там ходим обычным шагом
		return
	end
	if input.KeyCode == S.keys.crawl and input.UserInputType == Enum.UserInputType.Keyboard then
		setStance(if stance == "Crawl" then "Stand" else "Crawl")
	elseif input.KeyCode == S.keys.crouch then
		setStance(if stance == "Crouch" then "Stand" else "Crouch")
	elseif input.KeyCode == S.keys.sprint then
		sprintHeld = true
		sendIntent(true)
	end
end

local function onInputEnded(input: InputObject): ()
	if input.KeyCode == S.keys.sprint then
		sprintHeld = false
		sendIntent(true)
	end
end

-- ---------------------------------------------------------------- кадр: камера, шаги, дыхание
local function onRenderStepped(deltaTime: number): ()
	local humanoid = humanoidOf()
	if humanoid == nil then
		return
	end
	local stats = LocalPlayerState.get()

	-- сервер — источник правды по стойке: если он сбросил (старт матча, смерть) — синхронизируемся
	if stats.inMatch and stats.stance ~= stance then
		stance = stats.stance
	end

	-- низкий лаз: принудительное ползание (встать можно только выйдя из объёма)
	if stats.inMatch and stance ~= "Crawl" then
		local root = humanoid.RootPart
		if root ~= nil and insideForcedCrawl(root.Position) then
			setStance("Crawl")
		end
	end

	-- если Shift зажат, а сервер спринт не включил (кончилась стамина) — просим снова,
	-- когда она восстановилась: иначе игроку пришлось бы отпускать и жать Shift заново
	if sprintHeld and stance == "Stand" and not stats.sprinting and stats.stamina > S.sprintMinStamina + 5 then
		sendIntent(false)
	end

	local config = BOB[stance] or BOB.Stand
	local moving = humanoid.MoveDirection.Magnitude > 0.1 and humanoid.Health > 0
	local sprinting = stats.sprinting and stance == "Stand"

	local targetOffset = if stance == "Crawl" then -1.65 elseif stance == "Crouch" then -0.85 else 0
	currentOffset += (targetOffset - currentOffset) * math.min(1, deltaTime * 9)
	humanoid.CameraOffset = Vector3.new(0, currentOffset, 0)

	-- покачивание: только когда реально идём
	local amplitude = config.amplitude * (if sprinting then 1.45 else 1)
	if moving and humanoid.Health > 0 then
		bobPhase += deltaTime * config.frequency * (if sprinting then 1.35 else 1)
	else
		bobPhase += deltaTime * 1.2 -- медленное дыхание камеры в покое
		amplitude = amplitude * 0.25
	end
	local bobX = math.sin(bobPhase) * amplitude * 0.6
	local bobY = math.abs(math.cos(bobPhase)) * amplitude
	humanoid.CameraOffset = humanoid.CameraOffset + Vector3.new(bobX, bobY, 0)

	-- шаги и ползание
	if moving and stats.inMatch then
		stepTimer -= deltaTime
		if stepTimer <= 0 then
			stepTimer = if sprinting then config.stepInterval * 0.68 else config.stepInterval
			if stance ~= "Crawl" then
				SoundController.play("Footstep_Dirt", if sprinting then 0.45 else 0.28)
			end
		end
		if stance == "Crawl" then
			SoundController.setLoop("Crawl_Loop", 0.35, 0.3)
		else
			SoundController.setLoop("Crawl_Loop", 0, 0.3)
		end
	else
		SoundController.setLoop("Crawl_Loop", 0, 0.3)
		stepTimer = 0
	end

	-- дыхание при низкой стамине
	if stats.inMatch and stats.stamina <= S.stamina * 0.25 then
		local intensity = 1 - (stats.stamina / (S.stamina * 0.25))
		SoundController.setLoop("Breath_Heavy", 0.25 + intensity * 0.45, 0.4)
	else
		SoundController.setLoop("Breath_Heavy", 0, 0.6)
	end
end

function PlayerController.init(): ()
	UserInputService.InputBegan:Connect(onInput)
	UserInputService.InputEnded:Connect(onInputEnded)
	RunService.RenderStepped:Connect(onRenderStepped)

	player.CharacterAdded:Connect(function()
		stance = "Stand"
		currentOffset = 0
		bobPhase = 0
	end)

	LocalPlayerState.onChange(function(stats)
		if not stats.inMatch then
			stance = "Stand"
			sprintHeld = false
		end
	end)

	refreshCrawlZones()
	CollectionService:GetInstanceAddedSignal("CrawlZone"):Connect(refreshCrawlZones)
	CollectionService:GetInstanceRemovedSignal("CrawlZone"):Connect(refreshCrawlZones)

	print("[PlayerController] готов: C — ползти, Ctrl — присесть, Shift — бежать, лазы сами укладывают ползком")
end

return PlayerController
