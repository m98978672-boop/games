--[[
══════════════════════════════════════════════════════════════════════════════════
  TUNNEL RATS: CỦ CHI '67  —  кооперативный хоррор до 4 игроков
  BuildTunnelHorrorTemplate  v1.0   (Roblox Studio → Command Bar / Run Script)

  Что делает скрипт:
    • процедурно строит ВСЮ заготовку: лобби, ночные джунгли, сеть туннелей,
      4 комнаты, глубокий сектор, затопленный сектор (Terrain Water), алтарь,
      финальную развилку с 2 выходами, поляну эвакуации и засаду;
    • создаёт ловушки, триггеры скримеров, вейпоинты, инструменты, подборы,
      врагов, звуковые группы, Remotes, GameConfig, анимации и весь UI;
    • безопасен для повторного запуска (сначала удаляет прошлую сборку).

  Правила, которые соблюдены:
    • весь код внутри do ... end, в конце ChangeHistoryService:SetWaypoint;
    • НИГДЕ не присваивается MeshPart.MeshId — только Part / WedgePart /
      CornerWedgePart / TrussPart / Cylinder / Ball / SpecialMesh;
    • составные модели: WeldConstraint или Motor6D + PrimaryPart + Anchored;
    • ключевые объекты: CollectionService:AddTag + SetAttribute.

  Система координат: Y вверх, пол туннелей Y = -30, поверхность Y = 0,
  дно затопленного сектора Y = -46, уровень воды Y = -38.
══════════════════════════════════════════════════════════════════════════════════
]]
do
	---------------------------------------------------------------------------
	-- 0. СЕРВИСЫ
	---------------------------------------------------------------------------
	local ChangeHistoryService = game:GetService("ChangeHistoryService")
	local CollectionService = game:GetService("CollectionService")
	local Lighting = game:GetService("Lighting")
	local SoundService = game:GetService("SoundService")
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	local ServerStorage = game:GetService("ServerStorage")
	local StarterGui = game:GetService("StarterGui")
	local Workspace = game:GetService("Workspace")
	local Terrain = Workspace.Terrain

	local BUILD_NAME = "BuildTunnelHorrorTemplate"
	ChangeHistoryService:SetWaypoint("Before_" .. BUILD_NAME)
	local STATS = { instances = 0, parts = 0, welds = 0, tags = 0 }

	---------------------------------------------------------------------------
	-- 0.1 ОЧИСТКА ПРЕДЫДУЩЕЙ СБОРКИ (скрипт можно запускать повторно)
	---------------------------------------------------------------------------
	local function wipe(parent, names)
		for _, n in ipairs(names) do
			local old = parent:FindFirstChild(n)
			while old do
				old:Destroy()
				old = parent:FindFirstChild(n)
			end
		end
	end
	wipe(Workspace, { "Map_Lobby", "Map_Surface", "Map_Tunnels", "Map_Underwater", "Map_Extraction", "Traps", "ScareTriggers", "Waypoints" })
	wipe(ReplicatedStorage, { "Remotes", "GameConfig", "Animations", "Assets" })
	wipe(ServerStorage, { "Enemies" })
	wipe(StarterGui, { "HorrorHUD", "LobbyUI", "EndingScreenUI" })
	wipe(SoundService, { "Ambience", "SFX", "Player", "Enemies", "Jumpscares", "Underwater" })
	wipe(Lighting, { "HorrorAtmosphere", "NightSky", "HorrorColorCorrection", "HorrorBloom", "HorrorBlur", "HorrorDepthOfField", "UnderwaterColorCorrection" })
	for _, child in ipairs(Lighting:GetChildren()) do
		if child:IsA("Atmosphere") or child:IsA("Sky") then
			child:Destroy()
		end
	end
	-- старая вода Terrain в зоне затопленного сектора
	Terrain:FillBlock(CFrame.new(256, -40, 104), Vector3.new(112, 24, 88), Enum.Material.Air)

	---------------------------------------------------------------------------
	-- 0.2 КОНСТАНТЫ, ПАЛИТРА, МАТЕРИАЛЫ
	---------------------------------------------------------------------------
	local M = Enum.Material
	local WALL_T = 2 -- толщина стен / пола / потолка
	local TUNNEL_Y = -30 -- уровень пола основной сети туннелей
	local FLOOD_Y = -46 -- дно затопленного сектора
	local WATER_Y = -38 -- поверхность воды
	local WALK_W, WALK_H = 6, 6 -- обычный коридор
	local CRAWL_W, CRAWL_H = 3.5, 3.2 -- узкий лаз (только ползком)

	local function rgb(r, g, b)
		return Color3.fromRGB(r, g, b)
	end
	local C = {
		DirtFloor = rgb(84, 64, 44), DirtWall = rgb(98, 74, 50), DirtCeil = rgb(70, 54, 38), Clay = rgb(124, 86, 56),
		Mud = rgb(58, 46, 34), Wood = rgb(110, 82, 52), WoodDark = rgb(72, 54, 36), WoodPale = rgb(150, 122, 82),
		Bamboo = rgb(156, 146, 84), Leaf = rgb(44, 82, 42), LeafDark = rgb(28, 58, 32), Grass = rgb(52, 74, 40),
		Metal = rgb(92, 94, 90), MetalDark = rgb(48, 50, 50), Rust = rgb(112, 68, 42), Olive = rgb(86, 90, 54),
		OliveDark = rgb(58, 62, 40), Khaki = rgb(152, 140, 98), Paper = rgb(216, 198, 152), PaperOld = rgb(196, 170, 112),
		Blood = rgb(96, 20, 18), Cloth = rgb(142, 132, 112), Concrete = rgb(112, 110, 102), ConcreteDark = rgb(78, 78, 74),
		Black = rgb(22, 22, 22), White = rgb(228, 226, 216), Red = rgb(170, 36, 30), Yellow = rgb(216, 176, 60),
		Lamp = rgb(255, 196, 120), Skin = rgb(190, 150, 112), Rope = rgb(150, 126, 84), Stone = rgb(96, 94, 88),
		Sand = rgb(170, 150, 110), Green = rgb(70, 150, 70), Purple = rgb(150, 70, 170), Bone = rgb(206, 196, 170),
	}

	---------------------------------------------------------------------------
	-- 0.3 БАЗОВЫЕ ХЕЛПЕРЫ
	---------------------------------------------------------------------------
	local function V(x, y, z)
		return Vector3.new(x, y, z)
	end
	local function at(x, y, z)
		return CFrame.new(x, y, z)
	end
	local function yaw(deg)
		return CFrame.Angles(0, math.rad(deg), 0)
	end
	-- детерминированный «рандом» (одинаковый результат при каждом запуске)
	local function rnd(i)
		return (math.sin(i * 12.9898 + 4.1414) * 43758.5453) % 1
	end

	local function make(className, props, parent)
		local inst = Instance.new(className)
		if props then
			for key, value in pairs(props) do
				inst[key] = value
			end
		end
		if parent then
			inst.Parent = parent
		end
		STATS.instances = STATS.instances + 1
		return inst
	end

	local function tag(inst, ...)
		for _, name in ipairs({ ... }) do
			CollectionService:AddTag(inst, name)
			STATS.tags = STATS.tags + 1
		end
		return inst
	end

	local function attrs(inst, values)
		for key, value in pairs(values) do
			inst:SetAttribute(key, value)
		end
		return inst
	end

	-- универсальный конструктор детали (Class по умолчанию "Part")
	local function rawPart(class, parent, name, size, cf, color, material, extra)
		local p = Instance.new(class)
		p.Name = name
		p.Anchored = true
		p.TopSurface = Enum.SurfaceType.Smooth
		p.BottomSurface = Enum.SurfaceType.Smooth
		p.Size = size
		p.CFrame = cf
		p.Color = color or C.Stone
		p.Material = material or M.SmoothPlastic
		if extra then
			-- CanCollide выставляем первым: CanQuery = false действует только при CanCollide = false,
			-- а порядок обхода pairs() не гарантирован
			if extra.CanCollide ~= nil then
				p.CanCollide = extra.CanCollide
			end
			for key, value in pairs(extra) do
				p[key] = value
			end
		end
		p.Parent = parent
		STATS.instances = STATS.instances + 1
		STATS.parts = STATS.parts + 1
		return p
	end

	local function block(parent, name, size, cf, color, material, extra)
		return rawPart("Part", parent, name, size, cf, color, material, extra)
	end
	local function wedge(parent, name, size, cf, color, material, extra)
		return rawPart("WedgePart", parent, name, size, cf, color, material, extra)
	end
	local function cornerWedge(parent, name, size, cf, color, material, extra)
		return rawPart("CornerWedgePart", parent, name, size, cf, color, material, extra)
	end
	-- цилиндр: ось Roblox-цилиндра идёт вдоль локальной X
	local function cylX(parent, name, length, diameter, cf, color, material, extra)
		local p = rawPart("Part", parent, name, V(length, diameter, diameter), cf, color, material, extra)
		p.Shape = Enum.PartType.Cylinder
		return p
	end
	local function cylY(parent, name, height, diameter, cf, color, material, extra)
		return cylX(parent, name, height, diameter, cf * CFrame.Angles(0, 0, math.rad(90)), color, material, extra)
	end
	local function cylZ(parent, name, length, diameter, cf, color, material, extra)
		return cylX(parent, name, length, diameter, cf * CFrame.Angles(0, math.rad(90), 0), color, material, extra)
	end
	local function ball(parent, name, diameter, cf, color, material, extra)
		local p = rawPart("Part", parent, name, V(diameter, diameter, diameter), cf, color, material, extra)
		p.Shape = Enum.PartType.Ball
		return p
	end
	-- невидимый объём-триггер (не мешает движению и лучам)
	local function zone(parent, name, size, cf, extra)
		local p = rawPart("Part", parent, name, size, cf, C.White, M.SmoothPlastic, { Transparency = 1, CanCollide = false, CastShadow = false })
		p.CanQuery = false
		if extra then
			for key, value in pairs(extra) do
				p[key] = value
			end
		end
		return p
	end

	local function light(parent, class, color, range, brightness, extra)
		local l = make(class, { Name = class, Color = color, Range = range, Brightness = brightness, Shadows = false }, parent)
		if extra then
			for key, value in pairs(extra) do
				l[key] = value
			end
		end
		return l
	end

	local function prompt(parent, actionText, objectText, hold, dist)
		return make("ProximityPrompt", {
			Name = "Prompt",
			ActionText = actionText,
			ObjectText = objectText or "",
			HoldDuration = hold or 0.4,
			MaxActivationDistance = dist or 8,
			RequiresLineOfSight = false,
			KeyboardKeyCode = Enum.KeyCode.E,
			GamepadKeyCode = Enum.KeyCode.ButtonX,
		}, parent)
	end

	-- SurfaceGui с одной надписью на грани детали
	local function surfaceText(target, face, text, opts)
		opts = opts or {}
		local gui = make("SurfaceGui", {
			Name = opts.Name or "SurfaceGui",
			Face = face,
			SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud,
			PixelsPerStud = opts.PixelsPerStud or 30,
			LightInfluence = opts.LightInfluence or 0.3,
		}, target)
		local label = make("TextLabel", {
			Name = "Label",
			Size = UDim2.fromScale(1, 1),
			BackgroundTransparency = opts.BackgroundTransparency or 1,
			BackgroundColor3 = opts.BackgroundColor3 or C.Black,
			BorderSizePixel = 0,
			Text = text,
			TextColor3 = opts.TextColor3 or C.Paper,
			TextScaled = true,
			TextWrapped = true,
			Font = opts.Font or Enum.Font.SpecialElite,
		}, gui)
		return gui, label
	end

	-- weldModel: скрепляет все BasePart модели с primary через WeldConstraint,
	-- задаёт PrimaryPart и корректный Anchored.
	--   mode "Static"  — всё заякорено (архитектура карты)
	--   mode "Prop"    — заякорен только PrimaryPart, остальное держат сварки
	--   mode "Dynamic" — ничего не заякорено (инструменты, враги)
	--   skip           — набор деталей, которые weldModel не трогает:
	--                    их держит Motor6D либо они подвижные (люки) и остаются Anchored
	local function weldModel(model, primary, mode, skip)
		mode = mode or "Prop"
		model.PrimaryPart = primary
		for _, d in ipairs(model:GetDescendants()) do
			if d:IsA("BasePart") and not (skip and skip[d]) then
				if d ~= primary then
					local wc = Instance.new("WeldConstraint")
					wc.Name = "Weld_" .. d.Name
					wc.Part0 = primary
					wc.Part1 = d
					wc.Parent = primary
					STATS.welds = STATS.welds + 1
					STATS.instances = STATS.instances + 1
				end
				if mode == "Static" then
					d.Anchored = true
				elseif mode == "Prop" then
					d.Anchored = (d == primary)
				else
					d.Anchored = false
				end
			end
		end
		model:SetAttribute("AnchorMode", mode)
		return model
	end

	local function folder(name, parent)
		return make("Folder", { Name = name }, parent)
	end
