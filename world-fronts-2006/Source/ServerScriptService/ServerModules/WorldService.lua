--!strict
-- World Fronts: 2006 — ServerModules/WorldService.lua
-- Состояния раунда, влияние, условия победы, мировые события, результаты.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local MapService = require(script.Parent.MapService)
local EventService = require(script.Parent.EventService)

local WorldService = {}

WorldService.state = "Preparing" -- Preparing | Playing | Paused | GameOver
WorldService.elapsed = 0
WorldService.advantageTicks = {} :: { [number]: number }
WorldService.winnerId = nil :: number?
WorldService.results = {} :: { any }
WorldService.tutorialShown = false
WorldService.timeScale = 1
local worldEventTimer = 0

function WorldService.startRound()
	WorldService.state = "Playing"
	WorldService.elapsed = 0
	WorldService.advantageTicks = {}
	WorldService.winnerId = nil
	WorldService.results = {}
	EventService.push("system", "Campaign started. World Fronts: 2006", nil)
end

function WorldService.setPaused(paused: boolean)
	if WorldService.state == "GameOver" then return end
	WorldService.state = paused and "Paused" or "Playing"
	EventService.push("system", paused and "Game paused" or "Game resumed", nil)
end

function WorldService.influenceScore(nation: any): number
	local score = #nation.territories * 100
	score += nation.stats.captures * 45
	score += nation.stats.battlesWon * 25
	score += (nation.reputation + 100) * 2
	score += (nation.resources.Gold or 0) * 0.1
	local armies = 0
	for _, a in ipairs(nation.armies) do armies += a.count end
	score += armies * 8
	return math.floor(score)
end

function WorldService.capitalsControlled(nation: any): number
	local n = 0
	for _, tid in ipairs(nation.territories) do
		local terr = MapService.getTerritory(tid)
		if terr ~= nil and terr.terrType == "Capital" then n += 1 end
	end
	return n
end

function WorldService.totalCapitals(): number
	local n = 0
	for _, terr in pairs(MapService.territories) do
		if terr.terrType == "Capital" then n += 1 end
	end
	return n
end

function WorldService.tick(dt: number)
	if WorldService.state ~= "Playing" then return end
	WorldService.elapsed += dt
	worldEventTimer += dt
	if worldEventTimer >= 120 then
		worldEventTimer = 0
		local events = {
			" Trade convoy arrived at a neutral port.",
			" Industrial output rises across the continents.",
			" Border tensions reported in the northern regions.",
			" Fuel prices fluctuate on world markets.",
		}
		EventService.push("world", events[math.random(1, #events)], nil)
	end
	-- Проверка условий победы: преимущество должно продержаться WIN_GRACE_TICKS тиков
	local DataService = require(script.Parent.DataService)
	local totalTerr = #Config.MAP
	local totalCap = WorldService.totalCapitals()
	for _, nation in pairs(DataService.nations) do
		local terrRatio = #nation.territories / totalTerr
		local capRatio = totalCap > 0 and (WorldService.capitalsControlled(nation) / totalCap) or 0
		local qualifies = (terrRatio >= Config.WIN_TERRITORY_RATIO)
			or (capRatio >= Config.WIN_CAPITAL_RATIO)
			or (nation.resources.Gold or 0) >= 30000
			or WorldService.influenceScore(nation) >= 60000
		if qualifies then
			WorldService.advantageTicks[nation.id] = (WorldService.advantageTicks[nation.id] or 0) + 1
			if WorldService.advantageTicks[nation.id] >= Config.WIN_GRACE_TICKS then
				WorldService.finish(nation.id)
				return
			end
		else
			WorldService.advantageTicks[nation.id] = 0
		end
	end
end

function WorldService.finish(winnerId: number?)
	WorldService.state = "GameOver"
	WorldService.winnerId = winnerId
	local DataService = require(script.Parent.DataService)
	WorldService.results = {}
	for _, n in pairs(DataService.nations) do
		table.insert(WorldService.results, {
			id = n.id, name = n.name, score = WorldService.influenceScore(n),
			territories = #n.territories,
		})
	end
	table.sort(WorldService.results, function(a, b) return a.score > b.score end)
	local winner = winnerId ~= nil and DataService.getNation(winnerId) or nil
	EventService.push("system", "Campaign over! Winner: " .. (winner and winner.name or "None"), nil)
end

function WorldService.snapshot(): any
	return {
		state = WorldService.state,
		elapsed = math.floor(WorldService.elapsed),
		winnerId = WorldService.winnerId,
		results = WorldService.results,
		scores = (function()
			local DataService = require(script.Parent.DataService)
			local out: { [number]: number } = {}
			for _, n in pairs(DataService.nations) do
				out[n.id] = WorldService.influenceScore(n)
			end
			return out
		end)(),
	}
end

return WorldService
