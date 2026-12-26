--[[
	Тени от ламп. Каждая лампа с тенями дорога для видеокарты, поэтому тени отбрасывают
	только ближайшие к камере, а остальные светят как раньше. Чем ниже качество графики
	в меню Roblox, тем меньше таких ламп.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared", 15)
local Photometry = require(Shared:WaitForChild("Photometry", 10))
local Quality = require(script.Parent:WaitForChild("Quality", 10))
local State = require(script.Parent:WaitForChild("State", 10))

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

-- шесть лучей от плафона: четыре стороны, пол и потолок. Векторы берутся
-- готовые: у CFrame нет члена VectorZAxis (в Roblox это LookVector/XVector/
-- ZVector), а обращение к нему на верхнем уровне модуля роняло весь Lights —
-- без теней от ламп и без учёта света вокруг камеры
local RAY = { Vector3.xAxis, -Vector3.xAxis, Vector3.zAxis, -Vector3.zAxis, Vector3.yAxis, -Vector3.yAxis }

local probe = RaycastParams.new()
probe.FilterType = Enum.RaycastFilterType.Exclude

--[[
	Смонтирован ли плафон. Источник, обложенный оправой, потолком или стеной
	вплотную, не даёт полезной тени: локальная тень от такой лампы рисует чёрное
	пятно ровно под ней, а свет сквозь корпус и так не проходит. Проверяем шестью
	лучами по 2.2 студа: больше половины упёрлись — лампа не тенит.
]]
local function fixture(housing: BasePart): Instance
	-- вся карта — тоже одна Model: исключать её нельзя, иначе проверять нечего
	local root = housing:FindFirstAncestorOfClass("Model")
	if root == nil or root == source then
		return housing
	end
	return root
end

local function mounted(housing: BasePart): boolean
	local root = fixture(housing)
	probe.FilterDescendantsInstances = { root }
	local blocked = 0
	for _, dir in RAY do
		if workspace:Raycast(housing.Position, dir * 2.2, probe) then
			blocked += 1
		end
	end
	return blocked >= 3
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
			local housing = item.Parent :: BasePart
			local free = true
			if #lamps < 400 then
				-- проверка оправы — гость: луч не должен иметь возможности
				-- сорвать сбор ламп целиком
				local ok, res = pcall(mounted, housing)
				free = ok and not res
			end
			table.insert(lamps, {
				light = item, pos = housing.Position, d = 0, free = free,
			})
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
		-- тень включаем только свободной лампе: у плафона в оправе она гасит свет
		local on = i <= most and lamp.d < REACH and lamp.free ~= false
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
