--!strict
-- World Fronts: 2006 — ServerModules/AdvisorService.lua
-- AI Advisor: читает актуальное состояние, сравнивает варианты, объясняет.
-- Не выдаёт ресурсы и не принимает решение за игрока.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local MapService = require(script.Parent.MapService)
local TerritoryService = require(script.Parent.TerritoryService)
local WarService = require(script.Parent.WarService)

local AdvisorService = {}

-- Оценка государства (0..100) по экономике, армии, угрозам, союзам.
function AdvisorService.evaluate(nation: any): any
	local income = TerritoryService.totalIncome(nation)
	local econScore = Utilities.clamp((income.Gold or 0) / 2, 0, 40)
	local armyCount = 0
	for _, a in ipairs(nation.armies) do armyCount += a.count end
	local armyScore = Utilities.clamp(armyCount * 2, 0, 30)
	local terrScore = Utilities.clamp(#nation.territories * 4, 0, 20)
	local threat = 0
	for otherId, rel in pairs(nation.relations) do
		if rel == "AtWar" or rel == "Hostile" then threat += 1 end
	end
	local threatScore = Utilities.clamp(20 - threat * 8, 0, 20)
	local total = econScore + armyScore + terrScore + threatScore
	return {
		total = math.floor(total),
		econ = math.floor(econScore), army = math.floor(armyScore),
		territories = math.floor(terrScore), security = math.floor(threatScore),
		threats = threat, armyCount = armyCount, goldIncome = income.Gold or 0,
	}
end

-- Рекомендация по предложению: сравнивает минимум два варианта.
function AdvisorService.recommend(nation: any, proposal: any): any
	local eval = AdvisorService.evaluate(nation)
	local bestIdx = 1
	local bestScore = -math.huge
	local scores: { number } = {}
	local reasons: { string } = {}

	for i, choice in ipairs(proposal.choices) do
		local score = 0
		local reason = ""
		local fx = choice.effects or {}
		-- Экономика
		if fx.gold ~= nil then
			if fx.gold > 0 then score += fx.gold / 10 reason = "доход" else score += fx.gold / 20 reason = "расход оправдан" end
		end
		if fx.food ~= nil then score += fx.food / 15 end
		if fx.fuel ~= nil then score += fx.fuel / 15 end
		if fx.morale ~= nil then score += fx.morale / 5 end
		if fx.reputation ~= nil then score += fx.reputation / 4 end
		if fx.army ~= nil then score += fx.army * 3 end
		if fx.defense ~= nil then score += fx.defense * 4 end
		-- Контекст: слабая армия + война -> оборона/переговоры
		if eval.threats > 0 and eval.armyCount < 5 then
			local lowText = choice.text:lower()
			local defensive = string.find(lowText, "defen") or string.find(lowText, "negot") or string.find(lowText, "peace")
				or string.find(lowText, "оборон") or string.find(lowText, "переговор") or string.find(lowText, "мир")
			if defensive then
				score += 25
				reason = "слабая армия при внешней угрозе"
			end
		end
		-- Дефицит Gold -> избегать дорогих вариантов
		if (nation.resources.Gold or 0) < 200 and (fx.gold or 0) < -100 then
			score -= 20
			reason = "дефицит Gold"
		end
		-- Союзники: помощь при хорошей репутации
		if fx.reputation ~= nil and fx.reputation > 0 and nation.reputation > 20 then
			score += 10
		end
		scores[i] = math.floor(score)
		reasons[i] = reason
		if score > bestScore then bestScore = score; bestIdx = i end
	end

	local explanation = string.format(
		"Оценка государства: %d/100 (экономика %d, армия %d, территории %d, безопасность %d). Угроз: %d. Рекомендую вариант %d: %s.",
		eval.total, eval.econ, eval.army, eval.territories, eval.security, eval.threats,
		bestIdx, proposal.choices[bestIdx].text
	)
	if reasons[bestIdx] ~= "" then
		explanation ..= " Причина: " .. reasons[bestIdx] .. "."
	end
	return { choiceIndex = bestIdx, scores = scores, explanation = explanation, evaluation = eval }
end

-- Общая рекомендация по стратегии (без предложения).
function AdvisorService.strategicAdvice(nation: any): string
	local eval = AdvisorService.evaluate(nation)
	local lines: { string } = {}
	if eval.threats > 0 then
		table.insert(lines, "Внешняя угроза: " .. tostring(eval.threats) .. ". Усиливайте оборону и ищите союзников.")
	elseif eval.armyCount < 4 then
		table.insert(lines, "Армия слаба (" .. tostring(eval.armyCount) .. "). Наняйте Infantry и Heavy Infantry.")
	else
		table.insert(lines, "Армия в порядке (" .. tostring(eval.armyCount) .. "). Можно планировать наступление.")
	end
	if (nation.resources.Gold or 0) < 300 then
		table.insert(lines, "Gold на исходе. Снизьте налоги? Нет — повысьте taxRate или сократите содержание.")
	end
	if (nation.resources.Food or 0) < 200 then
		table.insert(lines, "Нехватка Food. Постройте Farm на Farming-территории.")
	end
	if (nation.resources.Fuel or 0) < 100 then
		table.insert(lines, "Нехватка Fuel. Постройте Refinery на Oil Field.")
	end
	if #nation.territories >= 6 then
		table.insert(lines, "Много территорий: следите за содержанием, стройте Military Base.")
	end
	return table.concat(lines, " ")
end

return AdvisorService
