--!strict
-- Сохранения (раздел 21, этап 8): сериализуемый снимок всего GameState
-- (только строки/числа/boolean/таблицы — deepCopy из GameStateModule).
-- Сам DataStore живёт в серверном Main (рантайм Roblox); здесь чистая
-- логика формата: serialize, проверка и восстановление.
-- При восстановлении все страны временно ведёт бот: вернувшийся игрок
-- снова берёт свою страну по UserId (GameStateModule.countryOfUser).

local Config = require("../Shared/Config")
local GameStateModule = require("./GameState")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type SavedGame = {
	version: number,
	turn: number,
	state: GameState,
}

local SaveService = {}

function SaveService.serialize(state: GameState): SavedGame
	return {
		version = Config.Save.Version,
		turn = state.turn,
		state = GameStateModule.deepCopy(state),
	}
end

local function stateVersion(): number
	local fresh = GameStateModule.create(nil)
	return fresh.version
end

local function isNumberTable(value: any): boolean
	return type(value) == "table"
end

-- Проверка формата перед загрузкой: чужие/битые данные не применяем.
function SaveService.isValid(saved: any): boolean
	if type(saved) ~= "table" then
		return false
	end
	local data = saved :: { [string]: any }
	if data.version ~= Config.Save.Version then
		return false
	end
	if type(data.turn) ~= "number" or type(data.state) ~= "table" then
		return false
	end
	local st = data.state :: { [string]: any }
	if st.version ~= stateVersion() then
		return false
	end
	if not isNumberTable(st.countries) or not isNumberTable(st.regions) or not isNumberTable(st.armies) then
		return false
	end
	if type(st.turn) ~= "number" or st.turn < 0 then
		return false
	end
	if type(st.settings) ~= "table" then
		return false
	end
	return true
end

-- Восстановить GameState из сохранения; nil, если формат не тот.
function SaveService.deserialize(saved: any): GameState?
	if not SaveService.isValid(saved) then
		return nil
	end
	local data = saved :: SavedGame
	local state = GameStateModule.deepCopy(data.state)
	if state.relations == nil then
		state.relations = {}
	end
	if state.roads == nil then
		state.roads = {}
	end
	if state.roadWorks == nil then
		state.roadWorks = {}
	end
	for _, army in pairs(state.armies) do
		if army.travel == nil then
			army.travel = 0 -- старые записи без realtime-поля
		end
	end
	for _, country in pairs(state.countries) do
		country.botControlled = true -- до возвращения владельцев ведёт бот
		country.ready = false
		if country.pendingDiploType == nil then
			country.pendingDiploType = ""
		end
	end
	if state.phase == "resolving" then
		state.phase = "orders" -- ход прервался на разрешении: повторяем приказы
	end
	if state.winner == 0 and state.phase ~= "finished" and next(state.countries) ~= nil then
		state.phase = "orders"
	end
	return state
end

return SaveService
