--!strict
--[[
	OxygenService — этап 3: затопленные туннели, кислород, воздушные карманы, утопление.

	Куда положить: ServerScriptService/GameServer/Services/OxygenService  (ModuleScript)

	Геометрия уже есть в карте (builder.lua):
		Workspace.Map_Underwater.WaterVolumes.Water_FloodedHall / Water_SlopeDown /
		Water_SlopeUp / Water_SecretCrawl — тег WaterVolume, атрибуты SurfaceY / FloorY /
		DrainsOxygen; части невидимы, поэтому модуль делает их настоящей водой (Material = Water).
		Workspace.Map_Underwater.AirPocket — тег AirPocketModel: внутри кармана дышать можно.

	Что считает сервер (клиент ничего не присылает):
		• погружение определяется по позиции головы персонажа внутри объёма воды;
		• кислород тратится под водой, восстанавливается на поверхности и в кармане;
		• при нуле кислорода — урон и предупреждения (Remotes/OxygenUpdate);
		• под водой скорость ходьбы умножается на Config.STAGE3.envSpeedMultiplier
		  (через PlayerState.envSpeedMult → SurvivalService.applyStance).
]]

local Players = game:GetService("Players")
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = require(script.Parent:WaitForChild("PlayerState"))
local SurvivalService = require(script.Parent:WaitForChild("SurvivalService"))

local OxygenService = {}

local S3 = Config.STAGE3

local waterVolumes: { BasePart } = {}
local airPockets: { Model } = {}
local warnedShare: { [Player]: number } = {}
local drownNotifiedAt: { [Player]: number } = {}
local inPocket: { [Player]: boolean } = {}

-- ---------------------------------------------------------------- геометрия воды
local function refreshVolumes(): ()
	table.clear(waterVolumes)
	for _, instance in ipairs(CollectionService:GetTagged("WaterVolume")) do
		if instance:IsA("BasePart") then
			table.insert(waterVolumes, instance)
		end
	end
	table.clear(airPockets)
	for _, instance in ipairs(CollectionService:GetTagged("AirPocketModel")) do
		if instance:IsA("Model") then
			table.insert(airPockets, instance)
		end
	end
end

-- Невидимые части-объёмы превращаем в видимую воду. Делается один раз на сервере,
-- поэтому все игроки видят одно и то же и это не съедает клиентские кадры.
local function dressWater(): ()
	for _, part in ipairs(waterVolumes) do
		part.Anchored = true
		part.CanCollide = false
		part.CanTouch = false
		part.CanQuery = false
		part.CastShadow = false
		part.Material = S3.waterMaterial
		part.Color = S3.waterColor
		part.Transparency = S3.waterTransparency
	end
end

-- Точка внутри повёрнутой части: переводим в локальные координаты и сравниваем с полуразмерами.
local function pointInPart(part: BasePart, position: Vector3): boolean
	local localPoint = part.CFrame:PointToObjectSpace(position)
	local half = part.Size * 0.5
	return math.abs(localPoint.X) <= half.X
		and math.abs(localPoint.Y) <= half.Y
		and math.abs(localPoint.Z) <= half.Z
end

-- Возвращает (в воде?, глубина под поверхностью).
function OxygenService.wetAt(position: Vector3): (boolean, number)
	for _, part in ipairs(waterVolumes) do
		if part:GetAttribute("DrainsOxygen") ~= false and pointInPart(part, position) then
			local surfaceY = tonumber(part:GetAttribute("SurfaceY")) or (part.Position.Y + part.Size.Y * 0.5)
			return true, math.max(0, surfaceY - position.Y)
		end
	end
	return false, 0
end

local function inAirPocket(position: Vector3): boolean
	for _, model in ipairs(airPockets) do
		local ok, box, size = pcall(function()
			return model:GetBoundingBox()
		end)
		if ok and typeof(box) == "CFrame" and typeof(size) == "Vector3" then
			local localPoint = (box :: CFrame):PointToObjectSpace(position)
			if math.abs(localPoint.X) <= size.X * 0.5
				and math.abs(localPoint.Y) <= size.Y * 0.5
				and math.abs(localPoint.Z) <= size.Z * 0.5
			then
				return true
			end
		end
	end
	return false
end

-- ---------------------------------------------------------------- тик кислорода
local function headPosition(character: Model): Vector3?
	local head = character:FindFirstChild("Head")
	if head ~= nil and head:IsA("BasePart") then
		return head.Position
	end
	local primary = character.PrimaryPart
	if primary ~= nil then
		return primary.Position
	end
	return nil
end

local function resetFlags(player: Player, state: PlayerState.State): ()
	warnedShare[player] = nil
	drownNotifiedAt[player] = nil
	inPocket[player] = false
	if state.underwater then
		PlayerState.setUnderwater(state, false, 0)
		SurvivalService.applyStance(state)
		PlayerState.broadcast(state, true)
	end
	state.oxygen = math.min(S3.oxygenMax, state.oxygen)
end

local function updatePlayer(player: Player, deltaTime: number): ()
	local state = PlayerState.tryGet(player)
	if state == nil then
		return
	end

	if not state.inMatch then
		resetFlags(player, state)
		return
	end

	local character = PlayerState.character(state)
	local humanoid = PlayerState.humanoid(state)
	if character == nil or humanoid == nil or humanoid.Health <= 0 then
		resetFlags(player, state)
		return
	end

	local probe = headPosition(character)
	if probe == nil then
		return
	end

	local wet, depth = OxygenService.wetAt(probe)
	local pocket = wet and inAirPocket(probe)
	local underwater = wet and not pocket and depth > S3.submergedDepth

	-- ---------------------------------------------------------- кислород
	if underwater then
		state.oxygen = math.max(0, state.oxygen - deltaTime)
		local share = state.oxygen / math.max(1, S3.oxygenMax)

		if state.oxygen <= 0 then
			-- тонем: ровный урон вместо «пузыря» раз в секунду
			humanoid:TakeDamage(S3.drownDamagePerSecond * deltaTime)
			local now = os.clock()
			if now - (drownNotifiedAt[player] or 0) >= S3.drownWarnInterval then
				drownNotifiedAt[player] = now
				Net.oxygenUpdate():FireClient(player, { kind = "drown", oxygen = 0, oxygenMax = S3.oxygenMax })
			end
			if humanoid.Health <= 0 then
				Net.oxygenUpdate():FireClient(player, { kind = "death", label = "Вы утонули в затопленном туннеле" })
			end
		else
			local already = warnedShare[player] or 2
			for _, threshold in ipairs(S3.warnThresholds) do
				if share <= threshold and already > threshold then
					warnedShare[player] = threshold
					Net.oxygenUpdate():FireClient(player, {
						kind = "warn",
						oxygen = math.floor(state.oxygen),
						oxygenMax = S3.oxygenMax,
						label = "воздуха на " .. math.floor(share * 100) .. " %",
					})
					break
				end
			end
		end
	else
		if state.oxygen < S3.oxygenMax then
			state.oxygen = math.min(S3.oxygenMax, state.oxygen + S3.refillPerSecond * deltaTime)
		end
		warnedShare[player] = nil
		drownNotifiedAt[player] = nil

		if pocket and not inPocket[player] then
			Net.oxygenUpdate():FireClient(player, { kind = "airpocket", label = "Воздушный карман — можно дышать" })
		end
		inPocket[player] = pocket
	end

	-- ---------------------------------------------------------- переход «в воду / из воды»
	local changed = PlayerState.setUnderwater(state, underwater, depth)
	if changed then
		SurvivalService.applyStance(state)
		PlayerState.broadcast(state, true)
		Net.oxygenUpdate():FireClient(player, {
			kind = if underwater then "submerge" else "surface",
			oxygen = math.floor(state.oxygen),
			oxygenMax = S3.oxygenMax,
			depth = math.floor(depth * 10) / 10,
		})
	end
end

local function startTick(): ()
	task.spawn(function()
		local interval = 1 / math.max(1, S3.tickHz)
		while true do
			task.wait(interval)
			for _, player in ipairs(Players:GetPlayers()) do
				updatePlayer(player, interval)
			end
		end
	end)
end

function OxygenService.init(): ()
	refreshVolumes()
	dressWater()

	-- карта может доехать позже (StreamingEnabled) или дорасти в Studio — подхватываем
	CollectionService:GetInstanceAddedSignal("WaterVolume"):Connect(function()
		refreshVolumes()
		dressWater()
	end)
	CollectionService:GetInstanceAddedSignal("AirPocketModel"):Connect(refreshVolumes)

	Players.PlayerRemoving:Connect(function(player: Player)
		warnedShare[player] = nil
		drownNotifiedAt[player] = nil
		inPocket[player] = nil
	end)

	startTick()

	if #waterVolumes == 0 then
		warn("[OxygenService] в Workspace нет частей с тегом WaterVolume — этап 3 работает без воды")
	else
		print("[OxygenService] готов: " .. #waterVolumes .. " объёмов воды, " .. #airPockets .. " воздушных карманов, кислород "
			.. S3.oxygenMax .. " c, утопление " .. S3.drownDamagePerSecond .. " HP/с")
	end
end

return OxygenService
