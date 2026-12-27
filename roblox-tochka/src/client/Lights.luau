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

--[[
	Свет конусом, а не во все стороны.

	Точечный источник в движке льёт свет на сферу: плафон под
	потолком освещает сам потолок, стену за собой и воздух выше
	крыши, а пятно на полу выглядит блином без падения к краю.
	В паспорте светильника стоит другое: поток Φ (люмены) собран в
	телесный угол Ω = 2π(1-cos γ₀), сила I = Φ/Ω (канделы), и по
	конусу она распределена как I(γ) = I·cosⁿγ с плавным сходом на
	границе (см. Photometry).

	Поэтому ближним направленным светильникам вместо PointLight
	подставляется SpotLight на оси вниз: тот же поток, та же сила
	под осью, но форма пятна совпадает с теми числами, которыми
	лампа уже посчитана. Свет перестаёт дырявить перекрытие, не
	жжёт глаза у плафона — пятно темнее к краю, и у корпуса
	наконец появляется собственная тень.

	Лампе на стене или на штанге конус не ставится: луч от плафона
	вверх не находит потолок, значит вниз конусом она светить не
	обязана. Углы шире CONE неотличимы от сферы — тоже не трогаем.
]]
local CONE = 150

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

-- висит ли плафон под перекрытием: тогда его свет идёт конусом вниз
local function pendant(housing: BasePart): (boolean, number, Vector3)
	probe.FilterDescendantsInstances = { fixture(housing) }
	local axis = -(housing.CFrame.UpVector :: Vector3)
	local roof = workspace:Raycast(housing.Position, axis * -5, probe)
	local floor = workspace:Raycast(housing.Position, axis * 46, probe)
	local beam = housing:GetAttribute("Beam")
	if typeof(beam) ~= "number" then
		local src = housing:FindFirstChildOfClass("PointLight")
		beam = src and src:GetAttribute("Beam")
	end
	local theta = if typeof(beam) == "number" then (beam :: number) else 90
	-- Конус ставим в двух случаях. Первый — классический подвесной
	-- светильник: потолок над плафоном, пол под ним. Второй — уличный
	-- фонарь или прожектор на штанге: потолка над ним нет, но сам
	-- корпус развёрнут раструбом вниз и висит выше человеческого роста.
	-- Верх раструба — это локальная -Y детали: если она смотрит вверх
	-- (лампа в керосинке, ночник), конус вниз был бы неправдой.
	local downish = (axis :: Vector3).Y > 0.6
	local drop = if floor then math.abs((housing.Position :: Vector3).Y - (floor.Position :: Vector3).Y) else nil
	local high = drop ~= nil and drop > 3
	--[[
		Перекрытия над плафоном нет — фонарь стоит под открытым небом, и
		светить ему надо пятном на земле, а не ровным блином на всю улицу.
		Конус вниз правдив и для раструба, повёрнутого вниз, и для лампы на
		штанге выше человеческого роста: уличный светильник светит туда, где
		стоит человек, а не в небо.
	]]
	return floor ~= nil and (roof ~= nil or downish or high), theta, axis, drop, roof == nil
end

-- конус создаётся один раз на лампу и живёт до смены карты
local function shape(lamp): any
	if lamp.spot then
		return lamp.spot
	end
	local housing = lamp.housing
	if not housing or not housing.Parent then
		return nil
	end
	local mount = Instance.new("Attachment")
	mount.Name = "Beam"
	--[[
		CFrame attachment'а, родителя которого играет, — ЛОКАЛЬНЫЙ: движок сам
		домножает его на CFrame детали. Если записать сюда мировую матрицу
		(housing.CFrame * ...), координата плафона применится дважды и конус
		загорится в двухсот стадах от лампы — ровно тот «свет не там, где
		источник», который было видно на карте. Нужен только наклон.
		SpotLight на Attachment светит вдоль его -Z (передняя грань):
		поворот на -90° вокруг X ставит эту ось ровно вниз по плафону.
	]]
	mount.CFrame = CFrame.Angles(math.rad(-90), 0, 0)
	mount.Parent = housing
	local spot = Instance.new("SpotLight")
	spot.Face = Enum.NormalId.Front
	spot.Enabled = false
	spot.Shadows = false
	spot.Color = lamp.light.Color
	spot.Angle = 90
	spot.Range = lamp.light.Range
	spot.Parent = mount
	--[[
		Юбка. Тот же плафон, та же ось, но дальше и втрое слабее: пятно
		гаснет на границе лужи, а вокруг остаётся тусклая обводка. Без неё
		фонарь рисовал бы светлый диск с чёрным краем — так же далеко от
		правды, как прежний ровный блин на всю улицу.
	]]
	local skirt = Instance.new("SpotLight")
	skirt.Name = "Skirt"
	skirt.Face = Enum.NormalId.Front
	skirt.Enabled = false
	skirt.Shadows = false
	skirt.Color = lamp.light.Color
	skirt.Angle = 110
	skirt.Range = lamp.light.Range
	skirt.Parent = mount
	lamp.mount, lamp.spot, lamp.skirt = mount, spot, skirt
	return spot
end

--[[
	Включить или снять конус. Точечный источник не гасится: он остаётся
	малым свечением самого плафона и отражённым светом под ним, иначе
	комната теряла бы ровно столько, сколько конус ей не долил (потолок
	и стены отражают 50-70% потока, движок этого не считает). Дальность
	свечения ужимается до GLOW, весь дальний свет несёт конус — иначе
	поток лампы сложился бы дважды, и сцена посветлела.
]]
local GLOW = Photometry.Glow -- ядро пятна не меньше столешницы; см. Photometry.patch
--[[
	Ослеплённость. Глаз слепит не яркость лампы вообще, а освещённость
	сетчатки: она растёт как I/d², и когда прямая освещённость на глазу
	переходит бытовую границу неудобства (в нормах освещения это UGR>19,
	примерно 800-1200 лк от точечного источника в поле зрения), детали
	вокруг плафона исчезают в белом. Поэтому конус ближней лампы
	добирается только до Glare: сама лампа остаётся яркой, но в метре от
	неё глаз уже не слепит, и пятно на стене читается.
]]
local Glare = 1000

local function cone(lamp, on: boolean)
	local spot = shape(lamp)
	if not spot or not lamp.housing or not lamp.housing.Parent then
		return
	end
	if not on then
		spot.Enabled = false
		if lamp.skirt then
			(lamp.skirt :: any).Enabled = false
		end
		if lamp.glow then
			lamp.light.Range, lamp.glow = lamp.glow, nil
		end
		return
	end
	-- яркость ведём за точечным источником каждый кадр: её правят сервер
	-- (World.calmLamps) и Glow, конус обязан показывать те же канделы
	spot.Enabled = true
	spot.Color = lamp.light.Color
	-- сила под осью, пересчитанная в освещённость на глазу: от неё и
	-- считаем запас против ослепления (см. Glare)
	local cd = Photometry.of(lamp.light)
	local at = Photometry.cone(cd, math.max(0.6, lamp.gap or lamp.d), lamp.gamma or 0, lamp.theta)
	local k = if at > Glare then Glare / at else 1
	spot.Angle = math.clamp(lamp.theta, 20, 160)
	spot.Shadows = cast[lamp.light] == true
	if not lamp.glow then
		lamp.glow = lamp.light.Range
	end
	--[[
		Дальность конуса. В режиме затухания по умолчанию движок держит
		яркость почти ровной до самой границы и обрывает её там: Range и
		есть размер пятна. Поставишь дальность карты — и по всей улице
		ляжет одинаково светлый блин, а под плафоном не станет светлее,
		чем в двадцати студах от него. Поэтому ядру остаётся гипотенуза
		лужи h/cos(γ/2): у её края свет в разы слабее, чем под осью, и у
		пятна наконец появляется край.
	]]
	-- ядро и юбку считает Photometry: та же арифметика, что проверяет phcheck
	local core, skirt, share = Photometry.patch(spot.Angle, lamp.drop, lamp.glow, lamp.sky ~= true)
	spot.Brightness = lamp.light.Brightness * math.max(0.25, k)
	spot.Range = core
	if lamp.skirt then
		local wide = (lamp.skirt :: any) :: SpotLight
		wide.Enabled = true
		wide.Color = lamp.light.Color
		-- юбка раскрывается шире ядра: настоящее пятно фонаря кончается
		-- там, где кончается раствор раструба, а «чуть светлее вокруг»
		-- несут именно края — узкий конус дал бы светлый диск с чёрным
		-- ободом вместо обводки
		wide.Angle = math.min(175, spot.Angle * 1.9)
		wide.Range = skirt
		-- юбка не имеет права перетянуть ядро: иначе «яркое пятно и чуть
		-- светлее вокруг» снова превращается в ровный блин на всю улицу
		wide.Brightness = spot.Brightness * share
		wide.Shadows = false
	end
	lamp.light.Range = math.min(lamp.glow * 0.45, GLOW)
end

local function collect(model: Instance?)
	for _, old in lamps do
		if old.mount and old.mount.Parent then
			old.mount:Destroy()
		end
	end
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
			local hanging, theta, axis, drop, sky = pendant(housing)
			table.insert(lamps, {
				light = item, pos = housing.Position, d = 0, free = free, housing = housing, axis = axis,
				theta = if hanging and theta < CONE then theta else nil, gamma = 0,
				drop = drop, sky = sky,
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
		-- плафон может уехать с места: лампы висят на тех же тягах,
		-- что и трубы, а тягу выбивают выстрелом. Точка, дальность и ось
		-- конуса обязаны следовать за корпусом, иначе пятно света
		-- останется висеть там, где лампа горела до падения.
		local housing = lamp.housing
		if housing ~= nil and (housing :: BasePart).Parent ~= nil
			and (housing :: BasePart).Position ~= (lamp.pos :: Vector3) then
			lamp.pos = (housing :: BasePart).Position :: Vector3
			lamp.axis = -((housing :: BasePart).CFrame.UpVector :: Vector3)
		end
		local to = (lamp.pos :: Vector3) - eye
		-- далёкая лампа за спиной уступает той, что в кадре. Ближняя не уступает: её тень лежит перед глазами и при
		-- каждом повороте пропадала. Кто уже отбрасывает тень, держит её: иначе две равные лампы мигали по очереди
		local far = to.Magnitude
		lamp.gap = far -- настоящее расстояние: по нему считается освещённость
		-- лампа считается горящей, даже когда её свет переведён в конус:
		-- иначе выключенный PointLight выбил бы её из бюджета, конус
		-- снялся бы, и на следующем шаге всё включилось бы заново
		local lit = lamp.light.Enabled or (lamp.spot ~= nil and (lamp.spot :: any).Enabled)
		lamp.d = if lit then far * (if far > 34 and to:Dot(look) < 0 then 1.5 else 1) * (if cast[lamp.light] then 0.86 else 1) else 1e9
		if lamp.theta then
			-- угол между осью плафона и направлением на глаз: по нему
			-- Photometry.offaxis решает, сколько света дошло до камеры
			lamp.gamma = if far > 0.1 then math.deg(math.acos(math.clamp((lamp.axis :: Vector3):Dot(to / far), -1, 1))) else 0
		end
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
		-- теням нужна свободная оправа, конусу — нет: уличный фонарь всегда
		-- сидит на штанге, и луч от плафона в сторону упирается в неё же,
		-- но от этого его лужа света на асфальте не исчезает
		local on = i <= most and lamp.d < REACH
		if cast[lamp.light] ~= on then
			cast[lamp.light] = on
			lamp.light.Shadows = on
		end
		-- конус держим только на ближних направленных лампах: дальше
		-- пятна сливаются, а цена — второй источник на каждую лампу
		if lamp.theta then
			cone(lamp, on and lamp.d < REACH * 0.7)
		end
	end
end

-- Сколько света вокруг камеры: 0 — хоть глаз коли, 1 — ярко. По этому глаз и
-- привыкает к темноте, см. Light
function Lights.around(): number
	return around
end

return Lights
