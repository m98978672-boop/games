--!strict
-- Победа и счёт (разделы 19, этап 9):
--   * страна удерживает >= 60% регионов мира;
--   * все соперники выбыли (осталась одна живая страна);
--   * на ходу MaxTurn (150) побеждает лучший по счёту.
-- Счёт прозрачный: земли x15 + отряды + деньги/20 + довольство/2
-- минус усталость от войны/2. Проверка — в конце разрешения хода.

local Config = require("../Shared/Config")
local MapData = require("../Shared/MapData")
local GameStateModule = require("./GameState")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState

local WinService = {}

function WinService.squadCount(state: GameState, countryId: number): number
	local total = 0
	for _, army in pairs(state.armies) do
		if army.countryId == countryId then
			total += army.count
		end
	end
	return total
end

function WinService.scoreCountry(state: GameState, country: CountryState): number
	local cfg = Config.Victory
	local regions = #GameStateModule.regionsOfCountry(state, country.id)
	return regions * cfg.ScoreRegion
		+ WinService.squadCount(state, country.id) * cfg.ScoreSquad
		+ math.floor(country.resources.money / cfg.ScoreMoneyDivisor)
		+ math.floor(country.happiness / cfg.ScoreHappinessDivisor)
		- math.floor(country.warFatigue / 2)
end

-- Проверка победы в конце хода. Возвращает строки отчёта (пусто — игра идёт).
function WinService.checkVictory(state: GameState): { string }
	if state.winner ~= 0 then
		return {}
	end
	local alive: { CountryState } = {}
	for _, country in pairs(state.countries) do
		if country.alive then
			table.insert(alive, country)
		end
	end
	if #alive == 0 then
		return {}
	end
	local totalRegions = #MapData.Regions
	local needed = math.ceil(totalRegions * Config.Victory.RegionShare)
	local winner: CountryState? = nil
	local reason = ""
	if #alive == 1 then
		winner = alive[1]
		reason = "все соперники выбыли"
	else
		for _, country in ipairs(alive) do
			if #GameStateModule.regionsOfCountry(state, country.id) >= needed then
				winner = country
				reason = string.format("удержала %d из %d регионов (60%% мира)", #GameStateModule.regionsOfCountry(state, country.id), totalRegions)
				break
			end
		end
		if winner == nil and state.turn >= Config.Victory.MaxTurn then
			local bestScore = -math.huge
			for _, country in ipairs(alive) do
				local score = WinService.scoreCountry(state, country)
				if score > bestScore then
					bestScore = score
					winner = country
				end
			end
			reason = string.format("лучший счёт на ходу %d: %d очков", Config.Victory.MaxTurn, bestScore)
		end
	end
	if winner == nil then
		return {}
	end
	state.winner = winner.id
	state.phase = "finished"
	return { string.format("ПОБЕДА: %s — %s! Счёт победителя: %d.", winner.name, reason, WinService.scoreCountry(state, winner)) }
end

return WinService
