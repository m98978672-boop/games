--!strict
-- World Fronts: 2006 — ServerModules/ArmyService.lua
-- Найм, обучение, перемещение, приказы, визуал юнитов.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local MapService = require(script.Parent.MapService)
local EconomyService = require(script.Parent.EconomyService)
local EventService = require(script.Parent.EventService)

local ArmyService = {}

ArmyService.models = {} :: { [number]: Model }

local UNIT_COLORS = {
	Infantry = Color3.fromRGB(90, 120, 80),
	HeavyInfantry = Color3.fromRGB(70, 90, 70),
	Scout = Color3.fromRGB(150, 160, 90),
	Artillery = Color3.fromRGB(110, 100, 80),
	Tank = Color3.fromRGB(80, 85, 80),
	AssaultVehicle = Color3.fromRGB(120, 110, 90),
	Transport = Color3.fromRGB(140, 140, 130),
	Engineer = Color3.fromRGB(160, 140, 90),
	Support = Color3.fromRGB(130, 150, 130),
}

function ArmyService.armyLimit(nation: any): number
	local limit = 20
	for _, tid in ipairs(nation.territories) do
		local terr = MapService.getTerritory(tid)
		if terr ~= nil and (terr.buildings.MilitaryBase or 0) > 0 then
			limit += 10 * terr.buildings.MilitaryBase
		end
	end
	return limit
end

function ArmyService.totalUnits(nation: any): number
	local s = 0
	for _, a in ipairs(nation.armies) do s += a.count end
	return s
end

function ArmyService.canRecruit(nation: any, unitType: string, count: number): (boolean, string)
	local def = Config.UNITS[unitType]
	if def == nil then return false, "Unknown unit" end
	if count < 1 or count > 10 then return false, "Count must be 1..10" end
	if ArmyService.totalUnits(nation) + count > ArmyService.armyLimit(nation) then
		return false, "Army limit reached"
	end
	local cost = { Gold = def.price * count }
	if def.fuel > 0 then cost.Fuel = def.fuel * count end
	if not EconomyService.canAfford(nation, cost) then return false, "Not enough resources" end
	return true, "OK"
end

function ArmyService.recruit(nation: any, unitType: string, count: number, atTerritoryId: number): (boolean, string)
	local ok, reason = ArmyService.canRecruit(nation, unitType, count)
	if not ok then return false, reason end
	local terr = MapService.getTerritory(atTerritoryId)
	if terr == nil or terr.ownerId ~= nation.id then return false, "Must recruit on your territory" end
	local def = Config.UNITS[unitType]
	local cost = { Gold = def.price * count }
	if def.fuel > 0 then cost.Fuel = def.fuel * count end
	EconomyService.pay(nation, cost)
	local DataService = require(script.Parent.DataService)
	local army: any = {
		id = DataService.newArmyId(),
		unitType = unitType,
		count = count,
		level = 1,
		health = 100,
		morale = 80,
		experience = 0,
		supply = 100,
		locationId = atTerritoryId,
		targetId = nil,
		order = "Idle",
		progress = 0,
		path = {},
		pathIndex = 1,
		cooldown = 0,
		ownerId = nation.id,
		allianceContribution = 0,
	}
	table.insert(nation.armies, army)
	nation.stats.recruited += count
	ArmyService.spawnModel(army, nation)
	EventService.push("army", nation.name .. " recruited " .. tostring(count) .. "x " .. def.display, nation.id)
	return true, "OK"
end

-- Стартовая армия выдаётся бесплатно (равные условия для всех государств,
-- стартовые ресурсы при этом не расходуются). Только серверный вызов.
function ArmyService.recruitStartArmy(nation: any, unitType: string, count: number, atTerritoryId: number): (boolean, string)
	local def = Config.UNITS[unitType]
	if def == nil then return false, "Unknown unit" end
	local terr = MapService.getTerritory(atTerritoryId)
	if terr == nil or terr.ownerId ~= nation.id then return false, "Must be your territory" end
	local DataService = require(script.Parent.DataService)
	local army: any = {
		id = DataService.newArmyId(),
		unitType = unitType,
		count = count,
		level = 1,
		health = 100,
		morale = 80,
		experience = 0,
		supply = 100,
		locationId = atTerritoryId,
		targetId = nil,
		order = "Idle",
		progress = 0,
		path = {},
		pathIndex = 1,
		cooldown = 0,
		ownerId = nation.id,
		allianceContribution = 0,
	}
	table.insert(nation.armies, army)
	ArmyService.spawnModel(army, nation)
	return true, "OK"
end

function ArmyService.train(nation: any, armyId: number): (boolean, string)
	for _, a in ipairs(nation.armies) do
		if a.id == armyId then
			local cost = { Gold = 40 * a.level, Food = 20 * a.level }
			if not EconomyService.canAfford(nation, cost) then return false, "Not enough resources" end
			EconomyService.pay(nation, cost)
			a.level += 1
			a.experience += 20
			a.health = 100
			a.morale = Utilities.clamp(a.morale + 10, 0, 100)
			EventService.push("army", nation.name .. " trained " .. Config.UNITS[a.unitType].display .. " to level " .. tostring(a.level), nation.id)
			return true, "OK"
		end
	end
	return false, "Army not found"
end

-- Приказ на перемещение/атаку. Валидация: сосед или путь через союзные территории.
function ArmyService.orderMove(nation: any, armyId: number, targetId: number, order: string): (boolean, string)
	local army: any = nil
	for _, a in ipairs(nation.armies) do
		if a.id == armyId then army = a break end
	end
	if army == nil then return false, "Army not found" end
	if army.cooldown > 0 then return false, "Army on cooldown" end
	local target = MapService.getTerritory(targetId)
	if target == nil then return false, "Unknown target" end
	if army.locationId == 0 then return false, "Army already moving" end
	local path = MapService.findPath(army.locationId, targetId)
	if #path == 0 then return false, "No route" end
	-- Водные разрывы требуют Bridge на стартовой территории
	if #path >= 2 and MapService.needsBridge(path[1], path[2]) then
		local from = MapService.getTerritory(path[1])
		if from == nil or (from.buildings.Bridge or 0) == 0 then
			return false, "Bridge required"
		end
	end
	army.path = path
	army.pathIndex = 2
	army.targetId = targetId
	army.order = order or "Move"
	army.progress = 0
	-- Скорость зависит от дорог/баз
	local from = MapService.getTerritory(army.locationId)
	local speedMult = 1
	if from ~= nil then
		if (from.buildings.Road or 0) > 0 then speedMult += Config.BATTLE.roadSpeedBonus * from.buildings.Road end
		if (from.buildings.MilitaryBase or 0) > 0 then speedMult += Config.BATTLE.baseSpeedBonus end
	end
	army.speedMult = speedMult
	return true, "OK"
end

function ArmyService.cancelOrder(nation: any, armyId: number): (boolean, string)
	for _, a in ipairs(nation.armies) do
		if a.id == armyId then
			a.order = "Idle"
			a.path = {}
			a.targetId = nil
			a.locationId = a.locationId -- остаётся где есть
			return true, "OK"
		end
	end
	return false, "Army not found"
end

function ArmyService.spawnModel(army: any, nation: any)
	local unitsFolder = Workspace:FindFirstChild("Units")
	if unitsFolder == nil then
		unitsFolder = Instance.new("Folder")
		unitsFolder.Name = "Units"
		unitsFolder.Parent = Workspace
	end
	local model = Instance.new("Model")
	model.Name = "Army_" .. tostring(army.id)
	local terr = MapService.getTerritory(army.locationId)
	local basePos = terr ~= nil and terr.position or Vector3.new(0, 3, 0)
	local color = UNIT_COLORS[army.unitType] or nation.color
	for i = 1, math.min(army.count, 5) do
		local part = Instance.new("Part")
		part.Name = "Soldier"
		part.Size = Vector3.new(1.5, 2, 1.5)
		part.Color = color
		part.Material = Enum.Material.SmoothPlastic
		part.Anchored = true
		part.CanCollide = false
		part.CFrame = CFrame.new(basePos.X + (i - 3) * 2, 3, basePos.Z + 5)
		part.Parent = model
	end
	-- Флаг цвета государства
	local flag = Instance.new("Part")
	flag.Name = "Flag"
	flag.Size = Vector3.new(0.3, 4, 0.3)
	flag.Color = nation.color
	flag.Anchored = true
	flag.CanCollide = false
	flag.CFrame = CFrame.new(basePos.X, 5, basePos.Z + 5)
	flag.Parent = model
	model.Parent = unitsFolder
	ArmyService.models[army.id] = model
end

function ArmyService.updateModel(army: any, pos: Vector3)
	local model = ArmyService.models[army.id]
	if model == nil then return end
	local offset = 0
	for _, part in ipairs(model:GetChildren()) do
		if part:IsA("BasePart") then
			part.CFrame = CFrame.new(pos.X + offset, part.Position.Y, pos.Z + 5)
			offset += 2
		end
	end
end

function ArmyService.removeModel(armyId: number)
	local model = ArmyService.models[armyId]
	if model ~= nil then
		model:Destroy()
		ArmyService.models[armyId] = nil
	end
end

function ArmyService.armySnapshot(army: any): any
	return {
		id = army.id, unitType = army.unitType, count = army.count, level = army.level,
		health = army.health, morale = army.morale, experience = army.experience,
		supply = army.supply, locationId = army.locationId, targetId = army.targetId,
		order = army.order, cooldown = army.cooldown, ownerId = army.ownerId,
	}
end

return ArmyService
