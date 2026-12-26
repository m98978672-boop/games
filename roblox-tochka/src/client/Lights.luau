--[[
	Тени от ламп. Каждая лампа с тенями дорога для видеокарты, поэтому тени отбрасывают
	только ближайшие к камере, а остальные светят как раньше. Чем ниже качество графики
	в меню Roblox, тем меньше таких ламп.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Photometry = require(Shared.Photometry)
local Light = require(Shared.Light)
local Quality = require(script.Parent.Quality)
local State = require(script.Parent.State)

local Lights = {}

local REACH = 95
local lamps: { any } = {}
local cast: { [any]: boolean } = {}
local source: Instance? = nil
local at, again = 0, 0
local around = 0
local wasDay = -1
local lastYaw, lastPitch, lastAt, rateY, rateP = 0, 0, 0, 0, 0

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

local RAY = {}
for _, turn in { 0, 90, 180, 270 } do
	table.insert(RAY, CFrame.Angles(0, math.rad(turn), 0).VectorZAxis)
end
table.insert(RAY, Vector3.yAxis)
table.insert(RAY, -Vector3.yAxis)

local probe = RaycastParams.new()
probe.FilterType = Enum.RaycastFilterType.Exclude

--[[
	Смонтирован ли плафон. Источник, обложенный оправой, потолком или стеной
	вплотную, не даёт полезной тени: локальная тень от такой лампы рисует чёрное
	пятно ровно под ней, а свет сквозь корпус и так не проходит. Проверяем шестью
	лучами по 2.2 студа: больше половины упёрлись — лампа не тенит.
]]
local function fixture(housing: BasePart): Instance
	local root = housing:FindFirstAncestorOfClass("Model")
	-- вся карта — тоже Model: исключать её нельзя, иначе нечего проверять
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

--[[
	Сколько неба видно из точки лампы: четыре луча вверх с наклоном. Под
	навесом, в комнате и в тамбуре фактор ноль — там солнце с лампой не спорит.
	Под открытым небом днём лампа по Photometry.compete почти не видна, и мы её
	гасим: в жизни фонарь на солнечной улице не оставляет лужи света на асфальте.
--]]
local SKY = { Vector3.new(0.5, 0.74, 0.44), Vector3.new(-0.52, 0.7, -0.5), Vector3.yAxis, Vector3.new(0.6, 0.66, -0.44) }

local function skyView(housing: BasePart): number
	probe.FilterDescendantsInstances = { fixture(housing) }
	local open = 0
	for _, dir in SKY do
		if not workspace:Raycast(housing.Position, dir * 70, probe) then
			open += 1
		end
	end
	return open / #SKY
end

local day = 0 -- сколько люксов даёт небо под открытым небом

-- Насколько лампа видна при нынешнем небе. Считается раз в пересборке ламп и
-- при смене освещения, а не в кадр: Brightness — свойство дороги.
local function reconcile(list: { any })
	for _, lamp in list do
		local share = Photometry.compete(day * lamp.sky)
		local want = lamp.base * share
		-- на улице в полдень лампа гаснет до 4%: тени от неё всё равно никто
		-- не увидит, а движок их пересобирает дорого. Под навесом share остаётся
		-- близок к единице — там тень нужна и вечером, и днём.
		lamp.dim = day > Photometry.Lit and share < 0.12
		if math.abs((lamp.light.Brightness - want) :: number) > math.max(0.05, want * 0.02) then
			lamp.light.Brightness = want
		end
	end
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
	day = Light.sun()
	wasDay = day
	for _, item in model:GetDescendants() do
		if item:IsA("Light") and item.Parent and item.Parent:IsA("BasePart") then
				local housing = item.Parent :: BasePart
				local open = #lamps < 400
				table.insert(lamps, {
					light = item, pos = housing.Position, d = 0, base = item.Brightness,
					sky = open and skyView(housing) or 0,
					free = open and not mounted(housing),
				})
		end
	end
	reconcile(lamps) -- какие лампы горят при нынешнем небе — сразу
	wasDay = day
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
	--[[
		Куда камера повернётся через полсекунды. Тень лампы включается дорого
		(движок пересобирает каскад в этот кадр), поэтому лампу, в поле зрения
		которой камера заходит, готовим заранее: кто в предсказанном конусе, тот
		получает скидку к расстоянию и включается на пару кадров раньше, чем
		попадёт в кадр. Кто вышел из вида — гаснет с запозданием, иначе на каждом
		повороте мышка тени включались бы вспышкой.
	--]]
	local yaw = select(2, camera.CFrame:ToEulerAnglesYXZ())
	local pitch = select(1, camera.CFrame:ToEulerAnglesYXZ())
	if lastAt > 0 then
		local span = math.max(0.05, now - lastAt)
		rateY += ((yaw - lastYaw + math.pi * 2) % (math.pi * 2) - math.pi) / span * 0.5 - rateY * 0.5
		rateP += (pitch - lastPitch) / span * 0.5 - rateP * 0.5
	end
	lastYaw, lastPitch, lastAt = yaw, pitch, now
	local lead = CFrame.Angles(math.clamp(-rateP, -1.2, 1.2) * 0.5, math.clamp(-rateY, -1.6, 1.6) * 0.5, 0)
	local ahead = lead * look
	for _, lamp in lamps do
		local to = lamp.pos - eye
		-- далёкая лампа за спиной уступает той, что в кадре. Ближняя не уступает: её тень лежит перед глазами и при
		-- каждом повороте пропадала. Кто уже отбрасывает тень, держит её: иначе две равные лампы мигали по очереди
		local far = to.Magnitude
		lamp.gap = far -- настоящее расстояние: по нему считается освещённость
		-- скидка за то, что лампа вот-вот попадёт в кадр, и штраф, если она и сейчас
		-- за спиной, и туда камера не собирается
		local bias = if far > 34 and to:Dot(look) < 0 and to:Dot(ahead) < -0.2 then 1.5 elseif to:Dot(ahead) > 0.55 then 0.8 else 1
		lamp.d = if lamp.light.Enabled then far * bias * (if cast[lamp.light] then 0.86 else 1) else 1e9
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
	if math.abs(day - wasDay) > wasDay * 0.18 + 40 then -- небо переменилось
		wasDay = day
		reconcile(lamps)
	end
	local lux = Photometry.over(lamps, REACH)
	around = Photometry.factor(lux)
	local most = budget()
	for i, lamp in lamps do
		-- тень включаем только свободной лампе: у плафона в оправе она гасит свет
		local on = i <= most and lamp.d < REACH and lamp.free ~= false and lamp.dim ~= true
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
