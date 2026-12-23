--[[
	Кто в каком зале. Канал связи у всех залов один, поэтому проверка частоты и типов стоит здесь один раз,
	а дальше просьба игрока уходит в тот зал, где он воюет.
]]
local AntiCheat = require(script.Parent.AntiCheat)

local Gate = {}
Gate.where = {} :: { [Player]: any } -- игрок → зал
Gate.halls = {} :: { any } -- { room, entities, match, state, on }

local bound: { [string]: boolean } = {}
function Gate.bind(hall: any, name: string, spec: any, fn: (Player, ...any) -> ())
	hall.on[name] = fn
	if bound[name] then
		return
	end
	bound[name] = true
	AntiCheat.bind(name, spec, function(player: Player, ...: any)
		local mine = Gate.where[player]
		if mine and mine.on[name] then
			mine.on[name](player, ...)
		end
	end)
end

-- Все бойцы сервера, из всех залов
function Gate.everyone(): { any }
	local out = {}
	for _, hall in Gate.halls do
		for _, ent in hall.entities.list do
			table.insert(out, ent)
		end
	end
	return out
end
AntiCheat.everyone = Gate.everyone

-- Пули и проверки античита проходят сквозь людей и брошенное оружие
function Gate.ignores()
	local list = {}
	for _, hall in Gate.halls do
		table.insert(list, hall.room.Characters)
		table.insert(list, hall.room.Drops)
	end
	AntiCheat.setIgnore(list)
end

function Gate.mates(a: Player, b: Player): boolean
	return Gate.where[a] == Gate.where[b]
end

return Gate
