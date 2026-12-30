--!strict
-- World Fronts: 2006 — ServerModules/DiplomacyService.lua
-- Отношения, союзы, передача ресурсов и подкреплений. Вся валидация на сервере.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local EconomyService = require(script.Parent.EconomyService)
local EventService = require(script.Parent.EventService)
local WarService = require(script.Parent.WarService)

local DiplomacyService = {}

function DiplomacyService.getRelation(a: any, bId: number): string
	return a.relations[bId] or "Neutral"
end

function DiplomacyService.setRelation(a: any, b: any, rel: string)
	a.relations[b.id] = rel
	b.relations[a.id] = rel
end

-- Обработка действия дипломатии. Возвращает (ok, reason).
function DiplomacyService.handleAction(actor: any, action: string, targetId: number, payload: any): (boolean, string)
	local DataService = require(script.Parent.DataService)
	local target = DataService.getNation(targetId)
	if target == nil then return false, "Unknown nation" end
	if actor.id == target.id then return false, "Cannot target yourself" end

	if action == "ProposeAlliance" then
		if WarService.isAtWar(actor.id, target.id) then
			return false, "Cannot ally while at war"
		end
		-- AI оценивает выгоду; игрок получает предложение (ответ через Accept/Decline)
		if target.isAI then
			local score = DiplomacyService.evaluateAlliance(actor, target)
			if score >= 40 then
				DiplomacyService.setRelation(actor, target, "Allied")
				EventService.push("diplomacy", target.name .. " accepted alliance with " .. actor.name, actor.id)
				return true, "Alliance accepted"
			else
				EventService.push("diplomacy", target.name .. " declined alliance with " .. actor.name, actor.id)
				return false, "Alliance declined"
			end
		else
			-- Игрок-игрок: помечаем как Suspicious до ответа (ответ придёт отдельным вызовом)
			actor.relations[target.id] = "Suspicious"
			EventService.push("diplomacy", actor.name .. " proposed alliance to " .. target.name, actor.id)
			return true, "Proposal sent"
		end
	elseif action == "AcceptAlliance" then
		if WarService.isAtWar(actor.id, target.id) then
			return false, "Cannot ally while at war"
		end
		DiplomacyService.setRelation(actor, target, "Allied")
		EventService.push("diplomacy", actor.name .. " accepted alliance with " .. target.name, actor.id)
		return true, "OK"
	elseif action == "DeclineAlliance" then
		actor.relations[target.id] = "Neutral"
		EventService.push("diplomacy", actor.name .. " declined alliance with " .. target.name, actor.id)
		return true, "OK"
	elseif action == "BreakAlliance" then
		if DiplomacyService.getRelation(actor, target.id) ~= "Allied" then return false, "Not allied" end
		DiplomacyService.setRelation(actor, target, "Neutral")
		actor.reputation -= 10
		EventService.push("diplomacy", actor.name .. " broke alliance with " .. target.name, actor.id)
		return true, "OK"
	elseif action == "DeclareWar" then
		if WarService.isTruceActive(actor.id, target.id) then return false, "Truce active" end
		WarService.declareWar(actor, target)
		return true, "OK"
	elseif action == "ProposePeace" then
		if not WarService.isAtWar(actor.id, target.id) then return false, "Not at war" end
		if target.isAI then
			-- AI принимает мир, если проигрывает или равен
			local myPower = #actor.territories
			local theirPower = #target.territories
			if myPower >= theirPower - 1 then
				WarService.makePeace(actor, target)
				return true, "Peace accepted"
			end
			return false, "Peace rejected"
		else
			EventService.push("diplomacy", actor.name .. " proposed peace to " .. target.name, actor.id)
			return true, "Proposal sent"
		end
	elseif action == "AcceptPeace" then
		WarService.makePeace(actor, target)
		return true, "OK"
	elseif action == "ProposeTruce" then
		WarService.setTruce(actor.id, target.id, 300)
		EventService.push("diplomacy", actor.name .. " proposed truce with " .. target.name, actor.id)
		return true, "OK"
	elseif action == "SetRelation" then
		local rel = payload and payload.relation
		if rel == nil then return false, "Missing relation" end
		if rel == "AtWar" then
			WarService.declareWar(actor, target)
		else
			DiplomacyService.setRelation(actor, target, rel)
		end
		return true, "OK"
	end
	return false, "Unknown action"
end

-- Оценка выгоды союза для AI.
function DiplomacyService.evaluateAlliance(a: any, b: any): number
	local score = 50
	score += (#b.territories - #a.territories) * 5 -- сильный партнёр выгоден
	score += b.reputation * 0.3
	if WarService.isNationAtWar(b.id) then score += 15 end -- нужен союзник
	if WarService.isNationAtWar(a.id) then score -= 10 end -- не втягиваться в чужую войну
	if #b.territories < 2 then score -= 20 end -- слишком слаб
	return math.max(0, math.min(100, score))
end

-- Передача ресурсов союзнику.
function DiplomacyService.sendResources(actor: any, targetId: number, bag: { [string]: number }): (boolean, string)
	local DataService = require(script.Parent.DataService)
	local target = DataService.getNation(targetId)
	if target == nil then return false, "Unknown nation" end
	local rel = DiplomacyService.getRelation(actor, target.id)
	if rel ~= "Allied" and rel ~= "Friendly" then return false, "Must be allied or friendly" end
	if not EconomyService.canAfford(actor, bag) then return false, "Not enough resources" end
	EconomyService.pay(actor, bag)
	EconomyService.grant(target, bag)
	actor.reputation = math.max(-100, math.min(100, actor.reputation + 3))
	EventService.push("diplomacy", actor.name .. " sent resources to " .. target.name, actor.id)
	return true, "OK"
end

-- Отправка подкреплений: армия союзника перемещается к территории цели.
function DiplomacyService.sendReinforcements(actor: any, targetId: number, armyId: number, territoryId: number): (boolean, string)
	local DataService = require(script.Parent.DataService)
	local target = DataService.getNation(targetId)
	if target == nil then return false, "Unknown nation" end
	local rel = DiplomacyService.getRelation(actor, target.id)
	if rel ~= "Allied" and rel ~= "Friendly" then return false, "Must be allied or friendly" end
	local ArmyService = require(script.Parent.ArmyService)
	return ArmyService.orderMove(actor, armyId, territoryId, "Reinforce")
end

return DiplomacyService
