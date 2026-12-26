--[[
	Тени от ламп. Каждая лампа с тенями дорога для видеокарты, поэтому тени отбрасывают
	только ближайшие к камере, а остальные светят как раньше. Чем ниже качество графики
	в меню Roblox, тем меньше таких ламп.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Photometry = require(Shared.Photometry)
local Quality = require(script.Parent.Quality)
local State = require(script.Parent.State)

local Lights = {}

local REACH = 95
local lamps: { any } = {}
local cast: { [any]: boolean } = {}
local source: Instance? = nil
local at, again = 0, 0
local around = 0

local function budget(): number
	local ok, level = pcall(function()
		return UserSettings():GetService("UserGameSettings").SavedQualityLevel.Value
	end)
	local own = if State.menu then math.min(2, Quality.get("lamps")) else Quality.get("lamps") -- на сцене меню двух теней хватает
	if not ok or level == 0 then
		return own
	end
	return math.min(own, if level <= 3 then 1 elseif level <= 6 then 4 else 9)
end

local function collect(model: Instance?)
	table.clear(lamps)
	if model ~= source then
		table.clear(cast) -- лампы прошлой карты больше не держим
	end
	source = model
	if not model then
		return
	end
	for _, item in model:GetDescendants() do
		if item:IsA("Light") and item.Parent and item.Parent:IsA("BasePart") then
			table.insert(lamps, { light = item, pos = item.Parent.Position, d = 0 })
		end
	end
end

-- model — карта, на которой стоит игрок, или сцена меню
function Lights.step(model: Instance?)
	local now = os.clock()
	if now < at then
		return
	end
	at = now + 0.35
	if model ~= source or now > again then -- карта приходит не вся сразу, лампы пересчитываем
		again = now + 12
		collect(model)
	end
	local camera = workspace.CurrentCamera
	if not camera or #lamps == 0 then
		return
	end
	local eye, look = camera.CFrame.Position, camera.CFrame.LookVector
	for _, lamp in lamps do
		local to = lamp.pos - eye
		-- далёкая лампа за спиной уступает той, что в кадре. Ближняя не уступает: её тень лежит перед глазами и при
		-- каждом повороте пропадала. Кто уже отбрасывает тень, держит её: иначе две равные лампы мигали по очереди
		local far = to.Magnitude
		lamp.gap = far -- настоящее расстояние: по нему считается освещённость
		lamp.d = if lamp.light.Enabled then far * (if far > 34 and to:Dot(look) < 0 then 1.5 else 1) * (if cast[lamp.light] then 0.86 else 1) else 1e9
	end
	table.sort(lamps, function(a, b)
		return a.d < b.d
	end)
	--[[
		Сколько света дошло до глаз. Освещённости складываются честно: два плафона по
		90 лк дают 180 лк, а не «самый яркий». Падение — обратный квадрат E = I/r², так
		что лампа на другом конце коридора больше не выглядит лампой у лица. Сила
		берётся из теперешней яркости: сервер при загрузке карты делит свет между
		соседями, и часть ламп после этого горит слабее.
	]]
	local lux = Photometry.over(lamps, REACH)
	around = Photometry.factor(lux)
	local most = budget()
	for i, lamp in lamps do
		local on = i <= most and lamp.d < REACH
		if cast[lamp.light] ~= on then
			cast[lamp.light] = on
			lamp.light.Shadows = on
		end
	end
end

-- Сколько света вокруг камеры: 0 — хоть глаз коли, 1 — ярко. По этому глаз и
-- привыкает к темноте, см. Light
function Lights.around(): number
	return around
end

return Lights
