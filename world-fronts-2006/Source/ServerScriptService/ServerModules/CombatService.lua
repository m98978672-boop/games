--!strict
-- World Fronts: 2006 — ServerModules/CombatService.lua
-- Серверный бой: сила сторон, прогноз, фазы, потери, осада, захват.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local MapService = require(script.Parent.MapService)
local TerritoryService = require(script.Parent.TerritoryService)
local EventService = require(script.Parent.EventService)
local ArmyService = require(script.Parent.ArmyService)

local CombatService = {}

-- Сила стека (армии + гарнизон) с учётом уровня, морали, снабжения, местности.
function CombatService.stackPower(armies: { any }, terr: any, isDefender: boolean): number
	local power = 0
	for _, a in ipairs(armies) do
		local def = Config.UNITS[a.unitType]
		if def ~= nil and a.count > 0 then
			local p = def.dmg * a.count * (1 + (a.level - 1) * 0.15)
			p *= (0.5 + a.morale / 200) -- мораль 0..100 -> 0.5..1.0
			p *= (0.6 + a.supply / 250) -- снабжение
			p *= (a.health / 100)
			power += p
		end
	end
	if terr ~= nil then
		local tdef = Config.TERRITORY_TYPES[terr.terrType]
		local defBonus = tdef.defense
		if (terr.buildings.Fortification or 0) > 0 then
			defBonus += 0.08 * terr.buildings.Fortification
		end
		defBonus += 0.05 * terr.defenseLevel
		if isDefender then
			power *= (1 + defBonus)
		end
	end
	return power
end

-- Прогноз боя для UI: без раскрытия точного результата.
function CombatService.forecast(attacker: any, defender: any, terr: any): any
	local atkPower = CombatService.stackPower(attacker.armies, terr, false)
	local defPower = CombatService.stackPower(defender.armies, terr, true)
	local total = atkPower + defPower
	local chance = 50
	if total > 0 then chance = math.floor(atkPower / total * 100) end
	local estLosses = math.floor((100 - chance) * 0.4)
	return {
		attackerPower = math.floor(atkPower),
		defenderPower = math.floor(defPower),
		winChance = Utilities.clamp(chance, 1, 99),
		estAttackerLosses = estLosses,
		estDefenderLosses = math.floor(chance * 0.4),
		mods = { fort = (terr.buildings.Fortification or 0) > 0, road = (terr.buildings.Road or 0) > 0 },
	}
end

-- Разрешение боя. Возвращает "attacker" | "defender" | "siege".
function CombatService.resolveBattle(attacker: any, defender: any, terr: any, attackingArmies: { any }): string
	local atkPower = CombatService.stackPower(attackingArmies, terr, false)
	local defArmies: { any } = {}
	for _, a in ipairs(defender.armies) do
		if a.locationId == terr.id then table.insert(defArmies, a) end
	end
	-- Гарнизон как pseudo-армия
	local garrisonPower = 0
	for utype, cnt in pairs(terr.garrison) do
		local def = Config.UNITS[utype]
		if def then garrisonPower += def.dmg * cnt end
	end
	local defPower = CombatService.stackPower(defArmies, terr, true) + garrisonPower

	-- Случайность ±variance
	local variance = Config.BATTLE.baseVariance
	local atkRoll = atkPower * (1 + (math.random() * 2 - 1) * variance)
	local defRoll = defPower * (1 + (math.random() * 2 - 1) * variance)

	-- Потери пропорциональны проигравшей стороне
	local function applyLosses(armies: { any }, ratio: number)
		for _, a in ipairs(armies) do
			local lost = math.floor(a.count * ratio)
			a.count -= lost
			a.health = Utilities.clamp(a.health - ratio * 60, 10, 100)
			a.morale = Utilities.clamp(a.morale - ratio * 40, 0, 100)
			a.experience += Config.BATTLE.expPerVictory
		end
	end

	if atkRoll > defRoll then
		-- Победа атакующего
		local defLossRatio = Utilities.clamp(1 - defRoll / math.max(atkRoll, 1), 0.3, 1)
		applyLosses(defArmies, defLossRatio)
		-- Гарнизон уничтожается
		terr.garrison = {}
		local atkLossRatio = Utilities.clamp(defRoll / math.max(atkRoll, 1) * 0.5, 0.05, 0.5)
		applyLosses(attackingArmies, atkLossRatio)
		-- Убираем уничтоженные армии защитника
		for i = #defender.armies, 1, -1 do
			if defender.armies[i].count <= 0 then
				table.remove(defender.armies, i)
			end
		end
		attacker.stats.battlesWon += 1
		defender.stats.battlesLost += 1
		TerritoryService.capture(terr, attacker, defender)
		-- Выжившие атакующие остаются на территории
		for _, a in ipairs(attackingArmies) do
			a.locationId = terr.id
			a.order = "Idle"
			a.path = {}
			a.cooldown = 3
		end
		EventService.push("war", attacker.name .. " won battle at " .. terr.name, attacker.id)
		return "attacker"
	else
		-- Победа защитника или осада
		local atkLossRatio = Utilities.clamp(1 - atkRoll / math.max(defRoll, 1), 0.3, 1)
		applyLosses(attackingArmies, atkLossRatio)
		attacker.stats.battlesLost += 1
		defender.stats.battlesWon += 1
		local survivors: { any } = {}
		for _, a in ipairs(attackingArmies) do
			if a.count > 0 then table.insert(survivors, a) end
		end
		if #survivors == 0 then
			-- Полное поражение: армии уничтожены
			for _, a in ipairs(attackingArmies) do
				for i = #attacker.armies, 1, -1 do
					if attacker.armies[i].id == a.id then table.remove(attacker.armies, i) break end
				end
			end
			EventService.push("war", attacker.name .. " army destroyed at " .. terr.name, attacker.id)
			return "defender"
		end
		-- Осада: территория получает урон, доход снижается
		TerritoryService.setBesieged(terr, survivors[1].id)
		TerritoryService.applySiegeDamage(terr, Config.BATTLE.siegeDamagePerTick)
		for _, a in ipairs(survivors) do
			a.locationId = terr.id -- осаждающая армия на территории
			a.order = "Attack"
			a.cooldown = 5
		end
		EventService.push("war", attacker.name .. " besieges " .. terr.name, attacker.id)
		return "siege"
	end
end

-- Тик движения армий (вызывается из CombatHeartbeat).
function CombatService.tickMovement(dataMod: any, armyMod: any, warMod: any)
	for _, nation in pairs(dataMod.nations) do
		for _, army in ipairs(nation.armies) do
			if army.cooldown > 0 then army.cooldown -= Config.COMBAT_TICK_INTERVAL end
			if #army.path >= 2 and army.pathIndex <= #army.path then
				local def = Config.UNITS[army.unitType]
				local speed = (def.speed or 12) * (army.speedMult or 1)
				local fromId = army.path[army.pathIndex - 1]
				local toId = army.path[army.pathIndex]
				local from = MapService.getTerritory(fromId)
				local to = MapService.getTerritory(toId)
				if from ~= nil and to ~= nil then
					local dist = Utilities.distance2D(from.position, to.position)
					local step = speed * Config.COMBAT_TICK_INTERVAL
					army.progress += step / math.max(dist, 1)
					-- Позиция модели
					local pos = from.position:Lerp(to.position, Utilities.clamp(army.progress, 0, 1))
					armyMod.updateModel(army, pos)
					if army.progress >= 1 then
						army.progress = 0
						army.pathIndex += 1
						army.locationId = toId
						if army.pathIndex > #army.path then
							-- Прибытие
							army.path = {}
							CombatService.onArrival(nation, army, to, warMod)
						end
					end
				end
			end
		end
	end
end

function CombatService.onArrival(nation: any, army: any, terr: any, WarService: any)
	army.order = "Idle"
	army.targetId = nil
	if terr.ownerId == nation.id then
		-- Своя территория: восстановление
		army.health = Utilities.clamp(army.health + 10, 0, 100)
		army.supply = 100
		return
	end
	if terr.ownerId == nil then
		-- Нейтральная: захват без боя, если нет гарнизона
		if Utilities.sumCounts(terr.garrison) == 0 then
			TerritoryService.capture(terr, nation, nil)
			army.locationId = terr.id
			ArmyService.updateModel(army, terr.position)
		else
			-- Бой с нейтральным гарнизоном
			local neutral: any = {
				id = 0, name = "Neutral Garrison", color = Color3.fromRGB(120, 120, 120),
				armies = {}, relations = {}, stats = { battlesWon = 0, battlesLost = 0 },
				reputation = 0, isAI = true,
			}
			for utype, cnt in pairs(terr.garrison) do
				if Config.UNITS[utype] ~= nil and cnt > 0 then
					table.insert(neutral.armies, {
						id = -1, unitType = utype, count = cnt, level = 1, health = 100,
						morale = 70, experience = 0, supply = 100, locationId = terr.id,
						order = "Defend", path = {}, cooldown = 0,
					})
				end
			end
			CombatService.resolveBattle(nation, neutral, terr, { army })
			ArmyService.updateModel(army, terr.position)
		end
		return
	end
	-- Чужая территория
	local DataService = require(script.Parent.DataService)
	local defender = DataService.getNation(terr.ownerId)
	if defender == nil then return end
	local relation = nation.relations[defender.id] or "Neutral"
	local atWar = WarService ~= nil and WarService.isAtWar(nation.id, defender.id)
	if relation == "Allied" or relation == "Friendly" then
		-- Союзник: подкрепление без боя
		army.locationId = terr.id
		army.allianceContribution += 1
		EventService.push("diplomacy", nation.name .. " sent reinforcements to " .. terr.name, nation.id)
		return
	end
	if atWar or army.order == "Attack" or relation == "Hostile" then
		CombatService.resolveBattle(nation, defender, terr, { army })
	else
		-- Нет войны: армия останавливается на границе (остаётся в пути-ожидании)
		army.locationId = terr.id
		army.order = "Idle"
	end
end

return CombatService
