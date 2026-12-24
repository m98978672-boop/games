--[[
	Графика под устройство. На «авто» начинаем с догадки по устройству, дальше смотрим на настоящую
	частоту кадров: просела надолго — уровень ниже, держится с запасом — выше.
	Меняется количество мелочи: тени ламп, крошка, капли, волны, а на нижнем уровне пропадают тени и блики. Карта, оружие и бойцы одинаковы везде.
]]
local UserInputService = game:GetService("UserInputService")
local Light = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Light)
local State = require(script.Parent.State)

local Quality = {}
local FIXED = { low = 1, mid = 3, high = 4 }
local LEVELS = {
	{ lamps = 0, chips = 90, water = 16, weather = 0.25, torch = 1, awake = 1, lean = true }, -- совсем слабое устройство: без теней и бликов
	{ lamps = 2, chips = 180, water = 40, weather = 0.5, torch = 2, awake = 2 },
	{ lamps = 5, chips = 380, water = 80, weather = 0.8, torch = 4, awake = 4 },
	{ lamps = 9, chips = 700, water = 130, weather = 1, torch = 7, awake = 7 },
}

local phone = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
Quality.phone = phone
local auto = if phone then 2 else 4
local fall = 0 -- сколько раз уже пришлось снижать: после второго больше не поднимаем
local frames, span, bad, good = 0, 0, 0, 0

function Quality.level(): number
	return FIXED[State.settings.graphics] or auto
end

function Quality.get(name: string): any
	return (LEVELS[Quality.level()] :: any)[name]
end

function Quality.step(dt: number)
	Light.lean(Quality.get("lean") == true)
	if FIXED[State.settings.graphics] or dt > 0.5 then -- окно свернули или карта грузится
		return
	end
	frames, span = frames + 1, span + dt
	if span < 3 then
		return
	end
	local fps = frames / span
	frames, span = 0, 0
	if fps < 50 then -- целимся в 60: раньше при 45 кадрах всё оставалось как есть
		bad, good = bad + (if fps < 26 then 2 else 1), 0 -- совсем плохо: ждём вдвое меньше
	elseif State.menu then
		good = 0 -- в меню легко: по нему графику не поднимаем
	elseif fps > 56 then
		bad, good = math.max(0, bad - 1), good + 1
	else
		bad, good = 0, 0
	end
	if bad >= 3 and auto > 1 then
		auto -= 1
		fall += 1
		bad = 0
	elseif good >= 10 and auto < #LEVELS and fall < 2 then
		auto += 1
		good = 0
	end
end

return Quality
