--[[
	Графика под устройство. На «авто» начинаем с догадки по устройству, дальше смотрим на настоящую
	частоту кадров: просела надолго — уровень ниже, держится с запасом — выше.
	Меняется только количество мелочи: тени ламп, крошка, капли, волны. Карта, оружие и бойцы одинаковы везде.
]]
local UserInputService = game:GetService("UserInputService")
local State = require(script.Parent.State)

local Quality = {}
local FIXED = { low = 1, mid = 2, high = 3 }
local LEVELS = {
	{ lamps = 2, chips = 130, water = 40, weather = 0.5, awake = 2 },
	{ lamps = 5, chips = 260, water = 80, weather = 0.8, awake = 4 },
	{ lamps = 9, chips = 460, water = 130, weather = 1, awake = 7 },
}

local phone = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
Quality.phone = phone
local auto = if phone then 1 else 3
local fall = 0 -- сколько раз уже пришлось снижать: после второго больше не поднимаем
local frames, span, bad, good = 0, 0, 0, 0

function Quality.level(): number
	return FIXED[State.settings.graphics] or auto
end

function Quality.get(name: string): number
	return (LEVELS[Quality.level()] :: any)[name]
end

function Quality.step(dt: number)
	if FIXED[State.settings.graphics] or State.menu or dt > 0.5 then -- окно свернули или карта грузится
		return
	end
	frames, span = frames + 1, span + dt
	if span < 3 then
		return
	end
	local fps = frames / span
	frames, span = 0, 0
	if fps < 42 then
		bad, good = bad + 1, 0
	elseif fps > 56 then
		bad, good = math.max(0, bad - 1), good + 1
	else
		bad, good = 0, 0
	end
	if bad >= 3 and auto > 1 then
		auto -= 1
		fall += 1
		bad = 0
	elseif good >= 10 and auto < 3 and fall < 2 then
		auto += 1
		good = 0
	end
end

return Quality
