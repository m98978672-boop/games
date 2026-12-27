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

	---------------------------------------------------------------------------
	-- 1. LIGHTING — мрачная ночь, плотный туман, пост-эффекты
	---------------------------------------------------------------------------
	do
		Lighting.ClockTime = 0.4
		Lighting.GeographicLatitude = 11
		Lighting.Brightness = 0.55
		Lighting.Ambient = rgb(7, 9, 11)
		Lighting.OutdoorAmbient = rgb(16, 22, 28)
		Lighting.ColorShift_Top = rgb(40, 52, 70)
		Lighting.ColorShift_Bottom = rgb(6, 8, 6)
		Lighting.EnvironmentDiffuseScale = 0.12
		Lighting.EnvironmentSpecularScale = 0.08
		Lighting.ExposureCompensation = -0.45
		Lighting.GlobalShadows = true
		Lighting.ShadowSoftness = 0.35
		Lighting.FogColor = rgb(10, 14, 12)
		Lighting.FogStart = 0
		Lighting.FogEnd = 140

		make("Atmosphere", { Name = "HorrorAtmosphere", Density = 0.52, Offset = 0.08, Color = rgb(24, 32, 30), Decay = rgb(8, 12, 10), Glare = 0, Haze = 2.6 }, Lighting)
		make("Sky", { Name = "NightSky", StarCount = 1800, MoonAngularSize = 9, SunAngularSize = 0, CelestialBodiesShown = true }, Lighting)
		make("ColorCorrectionEffect", { Name = "HorrorColorCorrection", Brightness = -0.04, Contrast = 0.22, Saturation = -0.38, TintColor = rgb(214, 226, 208) }, Lighting)
		make("ColorCorrectionEffect", { Name = "UnderwaterColorCorrection", Enabled = false, Brightness = -0.1, Contrast = 0.1, Saturation = -0.2, TintColor = rgb(96, 150, 140) }, Lighting)
		make("BloomEffect", { Name = "HorrorBloom", Intensity = 0.35, Size = 18, Threshold = 1.6 }, Lighting)
		make("BlurEffect", { Name = "HorrorBlur", Size = 0 }, Lighting)
		make("DepthOfFieldEffect", { Name = "HorrorDepthOfField", FarIntensity = 0.28, FocusDistance = 16, InFocusRadius = 22, NearIntensity = 0.08 }, Lighting)
		attrs(Lighting, { HorrorPreset = "NightJungle", TunnelAmbientR = 4, TunnelAmbientG = 4, TunnelAmbientB = 5 })
	end

	---------------------------------------------------------------------------
	-- 2. SOUNDSERVICE — группы, эффекты и именованные плейсхолдеры звуков
	---------------------------------------------------------------------------
	do
		-- { имя звука, зациклен?, громкость, описание для следующего агента }
		local SOUND_PLAN = {
			{ "Ambience", 0.7, {
				{ "Amb_JungleNight", true, 0.5, "Ночные джунгли: цикады, лягушки, ветер" },
				{ "Amb_TunnelDrone", true, 0.4, "Низкий гул земли в туннелях" },
				{ "Amb_WaterDrips", true, 0.35, "Капли воды, эхо" },
				{ "Amb_Whisper", true, 0.25, "Шёпот на вьетнамском (галлюцинации)" },
				{ "Amb_DistantArtillery", false, 0.5, "Далёкие разрывы артиллерии" },
				{ "Amb_LobbyRadioStatic", true, 0.3, "Радиопомехи в лобби" },
				{ "Amb_Heartbeat", true, 0.6, "Сердцебиение (страх / CursedHeart)" },
			} },
			{ "SFX", 0.9, {
				{ "Pistol_Fire", false, 1, "Выстрел старого пистолета" },
				{ "Pistol_EmptyClick", false, 0.8, "Щелчок без патронов" },
				{ "Flashlight_Click", false, 0.7, "Клик фонарика вкл/выкл" },
				{ "Flashlight_Flicker", false, 0.5, "Треск мерцающего фонаря перед разрядом" },
				{ "Chalk_Draw", false, 0.7, "Рисование мелом/углём по стене" },
				{ "Map_Unfold", false, 0.6, "Шорох старой бумажной карты" },
				{ "Item_Pickup", false, 0.7, "Подбор предмета" },
				{ "Hatch_Open", false, 0.8, "Скрип деревянного люка" },
				{ "Ladder_Climb", false, 0.5, "Лазание по лестнице" },
				{ "Trap_PunjiFall", false, 1, "Провал в яму Пунджи" },
				{ "Trap_TripwireSnap", false, 0.9, "Срыв растяжки" },
				{ "Trap_GrenadeExplosion", false, 1, "Взрыв гранаты" },
				{ "Trap_SpiderHoleOpen", false, 0.9, "Резко открывающийся люк-засада" },
				{ "C4_Plant", false, 0.8, "Установка C4" },
				{ "C4_Beep", true, 0.7, "Писк таймера C4" },
				{ "C4_Explosion", false, 1, "Взрыв C4" },
				{ "Tunnel_Collapse", false, 1, "Обрушение туннеля" },
				{ "Helicopter_Loop", true, 0.9, "Вертолёт UH-1 (петля)" },
				{ "Radio_Call", false, 0.8, "Вызов эвакуации по рации" },
				{ "Heart_Destroy", false, 1, "Разрушение проклятого сердца" },
			} },
			{ "Player", 0.8, {
				{ "Footstep_Dirt", false, 0.5, "Шаги по земле" },
				{ "Footstep_Wood", false, 0.5, "Шаги по дереву" },
				{ "Crawl_Loop", true, 0.5, "Ползание по лазу" },
				{ "Breath_Heavy", true, 0.4, "Тяжёлое дыхание (низкая стамина)" },
				{ "Player_Hurt", false, 0.8, "Получение урона" },
				{ "Player_Death", false, 0.9, "Смерть игрока" },
				{ "Heartbeat_Fast", true, 0.6, "Учащённый пульс при страхе" },
			} },
			{ "Enemies", 0.9, {
				{ "VC_Shout_1", false, 0.9, "Крик вьетнамца №1" },
				{ "VC_Shout_2", false, 0.9, "Крик вьетнамца №2" },
				{ "VC_Alert", false, 0.9, "Вьетнамец заметил игрока" },
				{ "VC_RifleShot", false, 1, "Выстрел винтовки" },
				{ "VC_Footsteps", true, 0.5, "Шаги патруля" },
				{ "VC_Death", false, 0.8, "Смерть вьетнамца" },
				{ "Monster_Growl", true, 0.7, "Рык монстра" },
				{ "Monster_Screech", false, 1, "Визг монстра при атаке" },
				{ "Monster_Crawl", true, 0.6, "Скрежет когтей по земле" },
			} },
			{ "Jumpscares", 1, {
				{ "Scare_1_MonsterJumpscare", false, 1, "Скример 1: атака монстра" },
				{ "Scare_2_Hallucination", false, 0.8, "Скример 2: силуэт + шёпот" },
				{ "Scare_3_VietcongAmbush", false, 1, "Скример 3: засада" },
				{ "Scare_4_UnderwaterGhost", false, 0.9, "Скример 4: призрак под водой" },
				{ "Scare_5_LightsFlicker", false, 0.8, "Скример 5: мерцание света" },
				{ "Scare_FalseFootsteps", false, 0.7, "Ложные шаги позади" },
				{ "Scare_Ending5Stinger", false, 1, "Стингер концовки 5 (ложный выход)" },
			} },
			{ "Underwater", 0.8, {
				{ "Water_Splash", false, 0.8, "Всплеск при входе в воду" },
				{ "Water_Bubbles", true, 0.6, "Бульканье воды / пузыри" },
				{ "Water_SwimLoop", true, 0.5, "Плавание" },
				{ "Water_Submerge", false, 0.7, "Погружение" },
				{ "Water_Emerge", false, 0.7, "Всплытие + вдох" },
				{ "Water_Drowning", false, 0.9, "Захлёбывание" },
			} },
		}
		for _, groupDef in ipairs(SOUND_PLAN) do
			local group = make("SoundGroup", { Name = groupDef[1], Volume = groupDef[2] }, SoundService)
			tag(group, "HorrorSoundGroup")
			-- эхо туннелей (включается скриптом, когда игрок под землёй)
			make("ReverbSoundEffect", { Name = "TunnelReverb", Enabled = groupDef[1] ~= "Underwater", DecayTime = 2.4, Density = 0.9, Diffusion = 0.7, DryLevel = -2, WetLevel = -6, Priority = 1 }, group)
			-- приглушение под водой (для группы Underwater включено всегда)
			make("EqualizerSoundEffect", { Name = "UnderwaterMuffle", Enabled = groupDef[1] == "Underwater", HighGain = -42, MidGain = -14, LowGain = 3, Priority = 2 }, group)
			for _, s in ipairs(groupDef[3]) do
				local sound = make("Sound", { Name = s[1], SoundId = "", Looped = s[2], Volume = s[3], SoundGroup = group, RollOffMaxDistance = 90 }, group)
				attrs(sound, { Description = s[4], Placeholder = true })
				tag(sound, "SoundPlaceholder")
			end
		end
	end

	---------------------------------------------------------------------------
	-- 3. REPLICATEDSTORAGE — Remotes, GameConfig, Animations
	---------------------------------------------------------------------------
	local Assets = folder("Assets", ReplicatedStorage)
	do
		local remotes = folder("Remotes", ReplicatedStorage)
		local REMOTE_EVENTS = {
			{ "LobbyAction", "Both", "Готов/не готов, выбор режима Друзья/Публичная" },
			{ "StartGame", "ServerToClient", "Старт матча: телепорт на поверхность, выдача снаряжения" },
			{ "FirePistol", "ClientToServer", "Выстрел: origin, direction; сервер валидирует Ammo" },
			{ "ToggleFlashlight", "ClientToServer", "Вкл/выкл фонаря, сервер считает Battery" },
			{ "CrouchState", "ClientToServer", "Состояние: Stand / Crawl" },
			{ "PlaceWallMark", "ClientToServer", "Метка на стене: position, normal, markType" },
			{ "ToggleMap", "Both", "Открыть/закрыть старую карту (если найдена)" },
			{ "PickupItem", "Both", "Подбор предмета / синхронизация инвентаря команды" },
			{ "TriggerJumpscare", "ServerToClient", "Запуск скримера: scareId, параметры" },
			{ "OxygenUpdate", "ServerToClient", "Кислород игрока под водой" },
			{ "TrapTriggered", "ServerToClient", "Сработала ловушка: тип, позиция" },
			{ "MonsterEvent", "ServerToClient", "События монстра: Spawn / Chase / Lost / Attack" },
			{ "TriggerEnding", "ServerToClient", "Показ концовки: endingId, статистика" },
			{ "QuickChat", "Both", "Быстрый чат: индекс фразы клиент→сервер, текст сервер→клиент" },
		}
		for _, def in ipairs(REMOTE_EVENTS) do
			local re = make("RemoteEvent", { Name = def[1] }, remotes)
			attrs(re, { Direction = def[2], Description = def[3] })
			tag(re, "HorrorRemote")
		end
		local REMOTE_FUNCTIONS = {
			{ "GetLobbyState", "Список игроков, готовность, режим" },
			{ "GetUnlockedEndings", "Открытые концовки игрока (DataStore) для доски X/5" },
			{ "RequestTeamInventory", "Квестовые предметы команды (карта, документы, C4, записки)" },
		}
		for _, def in ipairs(REMOTE_FUNCTIONS) do
			local rf = make("RemoteFunction", { Name = def[1] }, remotes)
			attrs(rf, { Direction = "ClientToServer", Description = def[2] })
			tag(rf, "HorrorRemote")
		end

		local config = make("ModuleScript", { Name = "GameConfig" }, ReplicatedStorage)
		config.Source = [==[
-- GameConfig — единый источник констант (сгенерирован BuildTunnelHorrorTemplate)
local GameConfig = {}

GameConfig.GameTitle = "Tunnel Rats: Cu Chi '67"
GameConfig.MaxPlayers = 4 -- размер отряда
GameConfig.HubCapacity = 30 -- физический хаб на 30 спавнов
GameConfig.SquadSize = 4 -- максимумplayers в одном отряде
GameConfig.MatchPlaceId = 0 -- 0 = текущий плейс; укажите ID плейса для production
GameConfig.UsePlaceTeleport = false -- true только после заполнения MatchPlaceId
GameConfig.MinPlayersToStart = 1
GameConfig.LobbyCountdown = 5 -- сек после того, как все нажали «Готов»

GameConfig.Pistol = {
	StartAmmo = 7, -- ровно 7 патронов на старте
	MaxAmmo = 7,
	Damage = 50,
	FireCooldown = 0.45,
	Range = 180,
	AmmoPerPickup = 2, -- патроны — редкость
}

GameConfig.Flashlight = {
	MaxBattery = 100,
	DrainPerSecond = 1.35, -- ~74 секунды непрерывного света
	FlickerBelow = 20, -- % заряда, с которого начинается мерцание
	FlickerMinInterval = 0.05,
	FlickerMaxInterval = 0.6,
	ChargePerPickup = 35,
	Range = 42,
	Angle = 58,
	Brightness = 2.2,
}

GameConfig.Movement = {
	WalkSpeed = 10,
	SprintSpeed = 15,
	CrawlSpeed = 5,
	SwimSpeed = 8,
	CrawlCameraOffsetY = -2.2,
	CrawlHeightLimit = 3.2, -- высота лаза в studs
	StaminaMax = 100,
	StaminaDrainPerSecond = 18,
	StaminaRegenPerSecond = 12,
}

GameConfig.Oxygen = {
	Max = 100,
	DrainPerSecond = 5, -- 20 секунд под водой
	RegenPerSecond = 30, -- на поверхности и в воздушном кармане
	GhostThreshold = 0.30, -- <30% — шанс скримера UnderwaterGhost
	DrownDamagePerSecond = 15,
}

GameConfig.WallMarks = {
	MaxPerPlayer = 12, -- лимит меток на игрока (старые стираются)
	Cooldown = 1.5,
	MaxDistance = 10, -- дальность луча Raycast до стены
	SurfaceOffset = 0.03,
	Types = { "Arrow", "Cross", "Skull", "Safe" },
	Symbols = { Arrow = "➔", Cross = "✖", Skull = "☠", Safe = "✔", Exit = "EXIT" },
}

GameConfig.C4 = {
	Timer = 45, -- секунд на побег после закладки (Концовка 2)
	BlastRadius = 60,
	PlantHoldTime = 4,
}

GameConfig.Vietcong = {
	Health = 100,
	WalkSpeed = 9,
	ChaseSpeed = 13,
	VisionRange = 45,
	HearingRange = 30,
	Damage = 25,
	FireCooldown = 1.6,
}

GameConfig.Monster = {
	Health = 100000, -- неуязвим для пистолета, отпугивается светом
	CrawlSpeed = 12,
	ChaseSpeed = 19,
	SpawnChancePerMinute = 0.18, -- «редкий»
	FlashlightStunTime = 2.5,
	KillDistance = 4,
	JumpscareCamDistance = 2.5,
}

GameConfig.Scares = {
	{ Id = 1, Name = "Scare_MonsterJumpscare", Cooldown = 120, OneShot = false },
	{ Id = 2, Name = "Scare_Hallucination", Cooldown = 90, OneShot = false },
	{ Id = 3, Name = "Scare_VietcongAmbush", Cooldown = 0, OneShot = true },
	{ Id = 4, Name = "Scare_UnderwaterGhost", Cooldown = 60, OneShot = false },
	{ Id = 5, Name = "Scare_LightsFlicker", Cooldown = 75, OneShot = false },
}

GameConfig.Endings = {
	{
		Id = 1, Key = "Extraction", BadgeId = 0,
		Title = "Эвакуация",
		Description = "Вы нашли документы, выбрались через настоящий выход и дождались вертолёта. Все выжившие улетают вместе.",
		Requires = { "Intel_Documents", "Exit_True", "Radio_Call" },
	},
	{
		Id = 2, Key = "BuryTheTunnels", BadgeId = 0,
		Title = "Похоронить туннели",
		Description = "C4 заложен на несущей опоре. 45 секунд — и туннели Кути перестали существовать.",
		Requires = { "Explosives_C4", "Blast_Anchor", "EscapeInTime" },
	},
	{
		Id = 3, Key = "BreakTheCurse", BadgeId = 0,
		Title = "Снять проклятие",
		Description = "Три записки ритуала привели к алтарю. Выстрел в проклятое сердце — и тварь из туннелей исчезла навсегда.",
		Requires = { "RitualNote_1", "RitualNote_2", "RitualNote_3", "CursedHeart_Shot" },
	},
	{
		Id = 4, Key = "Betrayal", BadgeId = 0,
		Title = "Предательство",
		Description = "Ты улетел немедленно. Напарники остались внизу, и рация ещё долго хрипела их голосами.",
		Requires = { "Exit_True", "LeaveNowButton", "TeammatesAliveBelow" },
	},
	{
		Id = 5, Key = "FalseExit", BadgeId = 0,
		Title = "Ложный выход",
		Description = "Свет в конце туннеля оказался приманкой. Наверху вас уже ждали.",
		Requires = { "Exit_False" },
	},
}

GameConfig.Tags = {
	Pickup = "Pickup", QuestItem = "QuestItem", RitualNote = "RitualNote", WallMark = "WallMark",
	CrawlZone = "CrawlZone", WaterVolume = "WaterVolume", AirPocket = "AirPocket",
	TrapTrigger = "TrapTrigger", ScareTrigger = "ScareTrigger", EnemySpawn = "EnemySpawn",
	PatrolWaypoint = "PatrolWaypoint", ExitTrigger = "ExitTrigger", BlastAnchor = "BlastAnchor",
	CursedHeart = "CursedHeart", TunnelLamp = "TunnelLamp",
}

return GameConfig
]==]
		attrs(config, { Version = "1.0", GeneratedBy = BUILD_NAME })

		local animations = folder("Animations", ReplicatedStorage)
		local ANIMS = {
			{ "Player_Crawl", "Movement", true, "Ползание по-пластунски" },
			{ "Player_PistolHold", "Action", true, "Удержание пистолета" },
			{ "Player_PistolFire", "Action2", false, "Отдача при выстреле" },
			{ "Player_FlashlightHold", "Action", true, "Удержание фонаря" },
			{ "Player_ReadMap", "Action", true, "Чтение бумажной карты двумя руками" },
			{ "Player_DrawMark", "Action2", false, "Рисование метки мелом на стене" },
			{ "Vietcong_Walk", "Movement", true, "Патруль вьетнамца" },
			{ "Vietcong_Shoot", "Action", false, "Выстрел из винтовки" },
			{ "Monster_Crawl", "Movement", true, "Ползущий монстр" },
			{ "Monster_Jumpscare", "Action4", false, "Атака в камеру (JumpscareCamAnchor)" },
		}
		for _, def in ipairs(ANIMS) do
			local anim = make("Animation", { Name = def[1], AnimationId = "" }, animations)
			attrs(anim, { Priority = def[2], Looped = def[3], Description = def[4], Placeholder = true })
			tag(anim, "AnimationPlaceholder")
		end
	end

	---------------------------------------------------------------------------
	-- 4. КОНСТРУКТОРЫ КАРТЫ
	--    Сеть туннелей описывается как граф: узлы (развилки / комнаты) и
	--    соединения. connect() сам вычисляет точки дверей и длину коридора,
	--    а buildRoom() вырезает проёмы ровно под примыкающие коридоры —
	--    поэтому щелей между секциями быть не может.
	---------------------------------------------------------------------------
	local NODES, NODE_ORDER, CORRIDORS = {}, {}, {}

	-- подвесной фонарь-керосинка с PointLight
	local function lantern(parent, name, pos, range, brightness, color)
		local model = make("Model", { Name = name }, parent)
		block(model, "Hook", V(0.12, 0.9, 0.12), at(pos.X, pos.Y + 0.85, pos.Z), C.MetalDark, M.Metal)
		local top = block(model, "Cap_Top", V(0.7, 0.15, 0.7), at(pos.X, pos.Y + 0.38, pos.Z), C.Rust, M.CorrodedMetal)
		block(model, "Cap_Bottom", V(0.7, 0.15, 0.7), at(pos.X, pos.Y - 0.38, pos.Z), C.Rust, M.CorrodedMetal)
		local glass = block(model, "Glass", V(0.5, 0.6, 0.5), CFrame.new(pos), color or C.Lamp, M.Neon)
		light(glass, "PointLight", color or C.Lamp, range or 16, brightness or 0.9)
		tag(glass, "TunnelLamp")
		attrs(glass, { Flicker = true, BaseBrightness = brightness or 0.9 })
		weldModel(model, top, "Prop")
		return model
	end

	-- buildCorridor: прямая секция между точками a и b (центры пола на торцах).
	-- Работает и для наклонных спусков (ориентация через CFrame.lookAt).
	--   opts.w / opts.h — внутренняя ширина / высота
	--   opts.gaps       — { {at = расстояние от a, len = длина} } проёмы в полу под ямы
	--   opts.lamp       — повесить фонарь в середине
	--   opts.noBeams    — без деревянных подпорок
	local function buildCorridor(parent, name, a, b, opts)
		opts = opts or {}
		local w, h = opts.w or WALK_W, opts.h or WALK_H
		local crawl = h < 4
		local len = (b - a).Magnitude
		local half = len / 2
		local cf = CFrame.lookAt((a + b) / 2, b)
		local model = make("Model", { Name = name }, parent)

		-- пол (с проёмами под ямы-ловушки)
		local segments, cursor = {}, 0
		for _, gap in ipairs(opts.gaps or {}) do
			table.insert(segments, { cursor, gap.at - gap.len / 2 })
			cursor = gap.at + gap.len / 2
		end
		table.insert(segments, { cursor, len })
		local primary
		for i, s in ipairs(segments) do
			local segLen = s[2] - s[1]
			if segLen > 0.05 then
				local f = block(model, "Floor_" .. i, V(w + WALL_T * 2, WALL_T, segLen), cf * at(0, -WALL_T / 2, half - (s[1] + s[2]) / 2), opts.floorColor or C.DirtFloor, M.Mud)
				f:SetAttribute("Surface", "Floor")
				primary = primary or f
			end
		end
		-- стены и потолок
		block(model, "Wall_L", V(WALL_T, h, len), cf * at(-(w / 2 + WALL_T / 2), h / 2, 0), C.DirtWall, M.Ground)
		block(model, "Wall_R", V(WALL_T, h, len), cf * at(w / 2 + WALL_T / 2, h / 2, 0), C.DirtWall, M.Ground)
		local ceil = block(model, "Ceiling", V(w + WALL_T * 2, WALL_T, len), cf * at(0, h + WALL_T / 2, 0), C.DirtCeil, M.Ground)
		ceil:SetAttribute("Surface", "Ceiling")

		-- деревянные балки-подпорки
		if not opts.noBeams then
			local count = math.max(1, math.floor(len / 8))
			local bt = crawl and 0.4 or 0.7
			for i = 1, count do
				local d = len * (i - 0.5) / count
				local overGap = false
				for _, gap in ipairs(opts.gaps or {}) do
					if math.abs(d - gap.at) < gap.len / 2 + 1 then
						overGap = true
					end
				end
				if not overGap then
					local z = half - d
					block(model, "Beam_Post_L", V(bt, h, bt), cf * at(-(w / 2 - bt / 2), h / 2, z), C.WoodDark, M.Wood)
					block(model, "Beam_Post_R", V(bt, h, bt), cf * at(w / 2 - bt / 2, h / 2, z), C.WoodDark, M.Wood)
					block(model, "Beam_Top", V(w, bt, bt), cf * at(0, h - bt / 2, z), C.Wood, M.Wood)
				end
			end
		end

		-- зона принудительного ползания для узких лазов
		if crawl then
			local cz = zone(model, "CrawlZone", V(w, h, len), cf * at(0, h / 2, 0))
			tag(cz, "CrawlZone")
			attrs(cz, { ForceCrawl = true, Height = h })
		end

		attrs(model, { Kind = crawl and "Crawl" or "Walk", Width = w, Height = h, Length = math.floor(len * 10 + 0.5) / 10 })
		tag(model, "TunnelSection")
		if crawl then
			tag(model, "CrawlSection")
		end
		weldModel(model, primary, "Static")

		if opts.lamp then
			lantern(parent, name .. "_Lantern", (cf * at(0, h - 1.3, 0)).Position, 15, 0.8)
		end
		table.insert(CORRIDORS, { name = name, a = a, b = b, w = w, h = h, crawl = crawl, flooded = opts.flooded == true, hidden = opts.hidden == true })
		return model, cf, len
	end

	-- объявление узла графа (развилка-ячейка или комната). center — центр пола.
	local function declareNode(name, kind, center, sx, sz, h, opts)
		local n = { name = name, kind = kind, c = center, sx = sx, sz = sz, h = h, opts = opts or {}, doors = {}, links = {} }
		NODES[name] = n
		table.insert(NODE_ORDER, n)
		return n
	end
	local function cell(name, x, z, opts)
		return declareNode(name, "Junction", V(x, TUNNEL_Y, z), 8, 8, 7, opts)
	end

	-- точка двери на ВНЕШНЕЙ грани стены узла (уровень пола)
	local function doorPoint(n, side, lateral)
		if side == "N" then
			return V(lateral, n.c.Y, n.c.Z - n.sz / 2 - WALL_T)
		elseif side == "S" then
			return V(lateral, n.c.Y, n.c.Z + n.sz / 2 + WALL_T)
		elseif side == "E" then
			return V(n.c.X + n.sx / 2 + WALL_T, n.c.Y, lateral)
		end
		return V(n.c.X - n.sx / 2 - WALL_T, n.c.Y, lateral)
	end

	-- connect: соединяет два узла коридором и регистрирует проёмы в обоих узлах.
	--   opts.crawl = true — узкий лаз 3.5 x 3.2; иначе коридор 6 x 6
	local function connect(parent, name, A, sideA, B, sideB, opts)
		opts = opts or {}
		local w = opts.w or (opts.crawl and CRAWL_W or WALK_W)
		local h = opts.h or (opts.crawl and CRAWL_H or WALK_H)
		local lateral = opts.lateral
		if not lateral then
			if sideA == "N" or sideA == "S" then
				lateral = (A.sx <= B.sx) and A.c.X or B.c.X
			else
				lateral = (A.sz <= B.sz) and A.c.Z or B.c.Z
			end
		end
		table.insert(A.doors, { side = sideA, at = lateral, w = w, h = h })
		table.insert(B.doors, { side = sideB, at = lateral, w = w, h = h })
		table.insert(A.links, B.name)
		table.insert(B.links, A.name)
		local pa, pb = doorPoint(A, sideA, lateral), doorPoint(B, sideB, lateral)
		if math.abs(pa.Y - pb.Y) > 0.01 then
			-- наклонный спуск: слегка заводим торцы в проёмы, чтобы не было клиновидных щелей
			local dir = (pb - pa).Unit
			pa = pa - dir * 0.75
			pb = pb + dir * 0.75
		end
		opts.w, opts.h = w, h
		local model = buildCorridor(parent, name, pa, pb, opts)
		attrs(model, { From = A.name, To = B.name })
		return model, pa, pb
	end

	-- стена с проёмами: alongX — стена тянется вдоль X при z = fixed, иначе вдоль Z при x = fixed
	local function wallRun(model, name, alongX, fixed, from, to, y0, h, doors, color, material)
		local function piece(pname, a, b, yb, yt)
			if b - a < 0.05 or yt - yb < 0.05 then
				return
			end
			if alongX then
				block(model, pname, V(b - a, yt - yb, WALL_T), at((a + b) / 2, (yb + yt) / 2, fixed), color, material)
			else
				block(model, pname, V(WALL_T, yt - yb, b - a), at(fixed, (yb + yt) / 2, (a + b) / 2), color, material)
			end
		end
		table.sort(doors, function(p, q)
			return p.at < q.at
		end)
		local cursor = from
		for i, d in ipairs(doors) do
			piece(name .. "_Seg" .. i, cursor, d.at - d.w / 2, y0, y0 + h)
			piece(name .. "_Lintel" .. i, d.at - d.w / 2, d.at + d.w / 2, y0 + d.h, y0 + h)
			cursor = d.at + d.w / 2
		end
		piece(name .. "_Seg" .. (#doors + 1), cursor, to, y0, y0 + h)
	end

	-- buildRoom: строит оболочку узла (пол, потолок, 4 стены с проёмами под все connect()).
	--   opts.noCeiling, opts.floorColor / wallColor / ceilColor, opts.floorMat / wallMat
	local function buildRoom(parent, n)
		local o = n.opts
		local c, sx, sz, h = n.c, n.sx, n.sz, n.h
		local model = make("Model", { Name = n.name }, parent)
		local wallColor, wallMat = o.wallColor or C.DirtWall, o.wallMat or M.Ground
		local floor = block(model, "Floor", V(sx + WALL_T * 2, WALL_T, sz + WALL_T * 2), at(c.X, c.Y - WALL_T / 2, c.Z), o.floorColor or C.DirtFloor, o.floorMat or M.Mud)
		floor:SetAttribute("Surface", "Floor")
		if not o.noCeiling then
			local ceil = block(model, "Ceiling", V(sx + WALL_T * 2, WALL_T, sz + WALL_T * 2), at(c.X, c.Y + h + WALL_T / 2, c.Z), o.ceilColor or C.DirtCeil, wallMat)
			ceil:SetAttribute("Surface", "Ceiling")
		end
		local bySide = { N = {}, S = {}, E = {}, W = {} }
		for _, d in ipairs(n.doors) do
			table.insert(bySide[d.side], d)
		end
		wallRun(model, "Wall_N", true, c.Z - sz / 2 - WALL_T / 2, c.X - sx / 2 - WALL_T, c.X + sx / 2 + WALL_T, c.Y, h, bySide.N, wallColor, wallMat)
		wallRun(model, "Wall_S", true, c.Z + sz / 2 + WALL_T / 2, c.X - sx / 2 - WALL_T, c.X + sx / 2 + WALL_T, c.Y, h, bySide.S, wallColor, wallMat)
		wallRun(model, "Wall_W", false, c.X - sx / 2 - WALL_T / 2, c.Z - sz / 2, c.Z + sz / 2, c.Y, h, bySide.W, wallColor, wallMat)
		wallRun(model, "Wall_E", false, c.X + sx / 2 + WALL_T / 2, c.Z - sz / 2, c.Z + sz / 2, c.Y, h, bySide.E, wallColor, wallMat)

		if n.kind == "Room" and not o.plain then
			-- угловые стойки и потолочные лаги (деревянный каркас комнаты)
			for i, s in ipairs({ { -1, -1 }, { 1, -1 }, { 1, 1 }, { -1, 1 } }) do
				block(model, "CornerPost_" .. i, V(0.9, h, 0.9), at(c.X + s[1] * (sx / 2 - 0.45), c.Y + h / 2, c.Z + s[2] * (sz / 2 - 0.45)), C.WoodDark, M.Wood)
			end
			if not o.noCeiling then
				local joists = math.floor(sx / 7)
				for i = 1, joists do
					block(model, "Joist_" .. i, V(0.7, 0.7, sz), at(c.X - sx / 2 + sx * i / (joists + 1), c.Y + h - 0.35, c.Z), C.Wood, M.Wood)
				end
			end
		end
		if n.kind == "Room" then
			local rz = zone(model, "RoomZone", V(sx, h, sz), at(c.X, c.Y + h / 2, c.Z))
			tag(rz, "RoomZone")
			attrs(rz, { RoomName = n.name })
		end
		attrs(model, { NodeKind = n.kind, InnerSizeX = sx, InnerSizeZ = sz, InnerHeight = h, Links = table.concat(n.links, ",") })
		tag(model, o.tag or (n.kind == "Room" and "TunnelRoom" or "TunnelJunction"))
		weldModel(model, floor, "Static")
		n.model = model
		return model
	end

	-- вертикальная шахта над узлом без потолка: 4 стены до поверхности + TrussPart-лестница
	local function buildShaft(parent, name, n, groundY, trussSide)
		local c = n.c
		local y0, y1 = c.Y + n.h, groundY - 4
		local hh, midY = y1 - y0, (y0 + y1) / 2
		local ox, oz = n.sx / 2 + WALL_T / 2, n.sz / 2 + WALL_T / 2
		local model = make("Model", { Name = name }, parent)
		local first = block(model, "Shaft_N", V(n.sx + WALL_T * 2, hh, WALL_T), at(c.X, midY, c.Z - oz), C.DirtWall, M.Ground)
		block(model, "Shaft_S", V(n.sx + WALL_T * 2, hh, WALL_T), at(c.X, midY, c.Z + oz), C.DirtWall, M.Ground)
		block(model, "Shaft_W", V(WALL_T, hh, n.sz), at(c.X - ox, midY, c.Z), C.DirtWall, M.Ground)
		block(model, "Shaft_E", V(WALL_T, hh, n.sz), at(c.X + ox, midY, c.Z), C.DirtWall, M.Ground)
		for i = 1, 3 do
			local y = y0 + hh * i / 4
			block(model, "Brace_N_" .. i, V(n.sx, 0.5, 0.5), at(c.X, y, c.Z - n.sz / 2 + 0.25), C.WoodDark, M.Wood)
			block(model, "Brace_S_" .. i, V(n.sx, 0.5, 0.5), at(c.X, y, c.Z + n.sz / 2 - 0.25), C.WoodDark, M.Wood)
		end
		local tx, tz = c.X, c.Z
		if trussSide == "W" then
			tx = c.X - n.sx / 2 + 1
		elseif trussSide == "E" then
			tx = c.X + n.sx / 2 - 1
		elseif trussSide == "N" then
			tz = c.Z - n.sz / 2 + 1
		else
			tz = c.Z + n.sz / 2 - 1
		end
		local trussH = (groundY + 2) - c.Y
		local truss = rawPart("TrussPart", model, "Ladder", V(2, trussH, 2), at(tx, c.Y + trussH / 2, tz), C.WoodDark, M.Wood)
		tag(truss, "Ladder")
		attrs(model, { ShaftHeight = trussH, Node = n.name })
		weldModel(model, first, "Static")
		return model
	end

	-- плита грунта с квадратным проёмом (под люк / шахту)
	local function buildGroundWithHole(parent, name, cx, cz, sx, sz, thickness, hx, hz, hs, color, material)
		local model = make("Model", { Name = name }, parent)
		local x0, x1, z0, z1 = cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2
		local hx0, hx1, hz0, hz1 = hx - hs / 2, hx + hs / 2, hz - hs / 2, hz + hs / 2
		local function slab(sname, ax, bx, az, bz)
			-- Вырожденную плиту не создаём: если проём прижат к краю плиты грунта,
			-- ширина/глубина выходит в 0, а Part нулевого размера Roblox зажимает
			-- до 0.05 и пишет предупреждение в Output (было на Map_Extraction: Ground_W).
			if bx - ax <= 0.05 or bz - az <= 0.05 then
				return nil
			end
			local p = block(model, sname, V(bx - ax, thickness, bz - az), at((ax + bx) / 2, -thickness / 2, (az + bz) / 2), color, material)
			p:SetAttribute("Surface", "Ground")
			return p
		end
		local slabs = {
			{ "Ground_W", x0, hx0, z0, z1 },
			{ "Ground_E", hx1, x1, z0, z1 },
			{ "Ground_N", hx0, hx1, z0, hz0 },
			{ "Ground_S", hx0, hx1, hz1, z1 },
		}
		local primary
		for _, s in ipairs(slabs) do
			local p = slab(s[1], s[2], s[3], s[4], s[5])
			if p and not primary then
				primary = p -- PrimaryPart — первая реально созданная плита
			end
		end
		tag(model, "SurfaceGround")
		if not primary then
			warn("[" .. BUILD_NAME .. "] " .. name .. ": все плиты грунта вырождены, проверьте проём")
			return model
		end
		weldModel(model, primary, "Static")
		return model
	end

	---------------------------------------------------------------------------
	-- 4.1 ПРОПСЫ (примитивы-заглушки под замену на ассеты)
	---------------------------------------------------------------------------
	local LEGS = { { -1, -1 }, { 1, -1 }, { 1, 1 }, { -1, 1 } }

	local function crate(parent, name, pos, size, yawDeg, color)
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local body = block(model, "Body", size, base * at(0, size.Y / 2, 0), color or C.Wood, M.WoodPlanks)
		block(model, "Band_Top", V(size.X + 0.14, 0.2, size.Z + 0.14), base * at(0, size.Y - 0.22, 0), C.WoodDark, M.Wood)
		block(model, "Band_Bottom", V(size.X + 0.14, 0.2, size.Z + 0.14), base * at(0, 0.22, 0), C.WoodDark, M.Wood)
		tag(model, "Prop")
		weldModel(model, body, "Prop")
		return model
	end

	local function barrel(parent, name, pos, color)
		local model = make("Model", { Name = name }, parent)
		local body = cylY(model, "Body", 3, 2, at(pos.X, pos.Y + 1.5, pos.Z), color or C.OliveDark, M.Metal)
		cylY(model, "Ring_1", 0.16, 2.14, at(pos.X, pos.Y + 0.9, pos.Z), C.Rust, M.CorrodedMetal)
		cylY(model, "Ring_2", 0.16, 2.14, at(pos.X, pos.Y + 2.1, pos.Z), C.Rust, M.CorrodedMetal)
		tag(model, "Prop")
		weldModel(model, body, "Prop")
		return model
	end

	-- возвращает модель и CFrame поверхности столешницы
	local function tableProp(parent, name, pos, sx, sz, yawDeg, height)
		local hgt = height or 2.6
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local top = block(model, "Top", V(sx, 0.3, sz), base * at(0, hgt, 0), C.Wood, M.WoodPlanks)
		for i, s in ipairs(LEGS) do
			block(model, "Leg_" .. i, V(0.35, hgt - 0.15, 0.35), base * at(s[1] * (sx / 2 - 0.3), (hgt - 0.15) / 2, s[2] * (sz / 2 - 0.3)), C.WoodDark, M.Wood)
		end
		tag(model, "Prop")
		weldModel(model, top, "Prop")
		return model, base * at(0, hgt + 0.15, 0)
	end

	local function chair(parent, name, pos, yawDeg)
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local seat = block(model, "Seat", V(1.5, 0.2, 1.5), base * at(0, 1.5, 0), C.Wood, M.WoodPlanks)
		block(model, "Back", V(1.5, 1.7, 0.2), base * at(0, 2.45, 0.65), C.Wood, M.WoodPlanks)
		for i, s in ipairs(LEGS) do
			block(model, "Leg_" .. i, V(0.2, 1.4, 0.2), base * at(s[1] * 0.6, 0.7, s[2] * 0.6), C.WoodDark, M.Wood)
		end
		tag(model, "Prop")
		weldModel(model, seat, "Prop")
		return model
	end

	local function shelf(parent, name, pos, yawDeg, width, height, seed)
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local side = block(model, "Side_L", V(0.3, height, 1.6), base * at(-width / 2, height / 2, 0), C.WoodDark, M.Wood)
		block(model, "Side_R", V(0.3, height, 1.6), base * at(width / 2, height / 2, 0), C.WoodDark, M.Wood)
		for i = 1, 3 do
			local y = height * i / 3 - 0.3
			block(model, "Board_" .. i, V(width, 0.25, 1.6), base * at(0, y, 0), C.Wood, M.WoodPlanks)
			for j = 1, 3 do
				local r = rnd(seed + i * 7 + j * 13)
				if r > 0.3 and i < 3 then
					local bs = 0.7 + r * 0.7
					block(model, "Box", V(bs * 1.3, bs, 1.1), base * at(-width / 2 + width * j / 4, y + 0.125 + bs / 2, 0), (j % 2 == 0) and C.Olive or C.Khaki, M.WoodPlanks)
				end
			end
		end
		tag(model, "Prop")
		weldModel(model, side, "Prop")
		return model
	end

	local function cot(parent, name, pos, yawDeg)
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local frame = block(model, "Frame", V(3, 0.3, 6.6), base * at(0, 1.2, 0), C.WoodDark, M.Wood)
		block(model, "Mattress", V(2.8, 0.35, 6.3), base * at(0, 1.52, 0), C.Cloth, M.Fabric)
		block(model, "Pillow", V(2, 0.3, 1.2), base * at(0, 1.82, -2.4), C.White, M.Fabric)
		block(model, "BloodStain", V(1.4, 0.04, 1.8), base * at(0.3, 1.72, 0.6), C.Blood, M.Fabric)
		for i, s in ipairs(LEGS) do
			block(model, "Leg_" .. i, V(0.3, 1.05, 0.3), base * at(s[1] * 1.3, 0.525, s[2] * 3.1), C.WoodDark, M.Wood)
		end
		tag(model, "Prop")
		weldModel(model, frame, "Prop")
		return model
	end

	local function tree(parent, name, pos, height, seed)
		local base = CFrame.new(pos) * CFrame.Angles((rnd(seed) - 0.5) * 0.14, rnd(seed + 1) * 6.28, (rnd(seed + 2) - 0.5) * 0.14)
		local model = make("Model", { Name = name }, parent)
		local trunk = cylY(model, "Trunk", height, 1.4 + rnd(seed + 3) * 0.8, base * at(0, height / 2, 0), C.WoodDark, M.Wood)
		block(model, "Root", V(3, 1.2, 3), base * at(0, 0.4, 0) * yaw(45), C.WoodDark, M.Wood)
		ball(model, "Crown_1", 10 + rnd(seed + 4) * 3, base * at(0, height + 1, 0), C.LeafDark, M.LeafyGrass, { CanCollide = false })
		ball(model, "Crown_2", 7 + rnd(seed + 5) * 2, base * at(3.2, height - 1.5, 1.4), C.Leaf, M.LeafyGrass, { CanCollide = false })
		ball(model, "Crown_3", 6 + rnd(seed + 6) * 2, base * at(-2.8, height - 0.5, -2.2), C.Leaf, M.LeafyGrass, { CanCollide = false })
		tag(model, "Foliage")
		weldModel(model, trunk, "Prop")
		return model
	end

	local function bamboo(parent, name, pos, seed)
		local model = make("Model", { Name = name }, parent)
		local first
		for i = 1, 5 do
			local hgt = 13 + rnd(seed + i) * 9
			local base = CFrame.new(pos + V((rnd(seed + i * 3) - 0.5) * 3, 0, (rnd(seed + i * 5) - 0.5) * 3)) * CFrame.Angles((rnd(seed + i * 7) - 0.5) * 0.16, 0, (rnd(seed + i * 9) - 0.5) * 0.16)
			local stalk = cylY(model, "Stalk_" .. i, hgt, 0.5, base * at(0, hgt / 2, 0), C.Bamboo, M.Wood)
			ball(model, "Tuft_" .. i, 2.6, base * at(0, hgt, 0), C.Leaf, M.LeafyGrass, { CanCollide = false })
			first = first or stalk
		end
		tag(model, "Foliage")
		weldModel(model, first, "Prop")
		return model
	end

	local function bush(parent, name, pos, seed)
		local model = make("Model", { Name = name }, parent)
		local first = ball(model, "Leaves_1", 4 + rnd(seed) * 2, at(pos.X, pos.Y + 1, pos.Z), C.LeafDark, M.LeafyGrass, { CanCollide = false })
		ball(model, "Leaves_2", 3 + rnd(seed + 1) * 2, at(pos.X + 1.8, pos.Y + 0.7, pos.Z + 0.8), C.Leaf, M.LeafyGrass, { CanCollide = false })
		ball(model, "Leaves_3", 3 + rnd(seed + 2) * 1.5, at(pos.X - 1.4, pos.Y + 0.6, pos.Z - 1.2), C.Grass, M.LeafyGrass, { CanCollide = false })
		tag(model, "Foliage")
		weldModel(model, first, "Prop")
		return model
	end

	local function rock(parent, name, pos, size, seed)
		return block(parent, name, size, CFrame.new(pos) * CFrame.Angles(rnd(seed) * 0.5, rnd(seed + 1) * 6.28, rnd(seed + 2) * 0.5), C.Stone, M.Slate)
	end

	-- кольцо джунглей по периметру поляны
	--   avoid = { x, z, radius } — не сажать деревья рядом с дырой выхода
	local function jungleRing(parent, cx, cz, radius, count, seed, avoid)
		for i = 1, count do
			local ang = (i / count) * math.pi * 2 + rnd(seed + i) * 0.2
			local r = radius + (rnd(seed + i * 2) - 0.5) * 12
			local pos = V(cx + math.cos(ang) * r, 0, cz + math.sin(ang) * r)
			if avoid and (pos - V(avoid[1], 0, avoid[2])).Magnitude < avoid[3] then
				-- пропуск: слишком близко к проёму
			elseif i % 4 == 0 then
				bamboo(parent, "Bamboo_" .. i, pos, seed + i * 17)
			else
				tree(parent, "Tree_" .. i, pos, 16 + rnd(seed + i * 3) * 12, seed + i * 31)
			end
		end
	end

	---------------------------------------------------------------------------
	-- 4.2 ЛОВУШКИ
	---------------------------------------------------------------------------
	-- яма под проёмом в полу коридора; cf — центр проёма на уровне верха пола,
	-- локальная ось Z направлена вдоль коридора
	local function buildPit(model, cf, w, len, depth)
		block(model, "Pit_Wall_L", V(WALL_T, depth, len), cf * at(-(w / 2 + WALL_T / 2), -depth / 2, 0), C.DirtWall, M.Ground)
		block(model, "Pit_Wall_R", V(WALL_T, depth, len), cf * at(w / 2 + WALL_T / 2, -depth / 2, 0), C.DirtWall, M.Ground)
		block(model, "Pit_Wall_Front", V(w + WALL_T * 2, depth - WALL_T, WALL_T), cf * at(0, -WALL_T - (depth - WALL_T) / 2, -(len / 2 + WALL_T / 2)), C.DirtWall, M.Ground)
		block(model, "Pit_Wall_Back", V(w + WALL_T * 2, depth - WALL_T, WALL_T), cf * at(0, -WALL_T - (depth - WALL_T) / 2, len / 2 + WALL_T / 2), C.DirtWall, M.Ground)
		return block(model, "Pit_Bottom", V(w + WALL_T * 2, WALL_T, len + WALL_T * 2), cf * at(0, -depth - WALL_T / 2, 0), C.Mud, M.Mud)
	end

	-- buildTrap(parent, kind, name, pos, axis)
	--   kind: "PunjiPit" | "Tripwire" | "SpiderHole";  pos — точка на оси коридора на уровне пола
	--   axis: "X" или "Z" — направление коридора
	local function buildTrap(parent, kind, name, pos, axis)
		local model = make("Model", { Name = name }, parent)
		local cf = CFrame.new(pos)
		if axis == "X" then
			cf = cf * yaw(90)
		end
		local w = WALK_W
		local primary
		local skip = {} -- подвижные детали (крышка люка) остаются Anchored и не привариваются

		if kind == "PunjiPit" then
			local len, depth = 6, 7
			primary = buildPit(model, cf, w, len, depth)
			local i = 0
			for ix = -2, 2 do
				for iz = -2, 2 do
					i = i + 1
					local hgt = 2 + rnd(i + pos.X) * 1.4
					local spike = wedge(model, "Spike", V(0.35, hgt, 0.5), cf * at(ix * 1.15 + (rnd(i * 3) - 0.5) * 0.4, -depth + hgt / 2, iz * 1.1 + (rnd(i * 7) - 0.5) * 0.4) * yaw(rnd(i * 11) * 360), C.Bamboo, M.Wood)
					tag(spike, "PunjiSpike")
				end
			end
			local lid = block(model, "Lid", V(w, 0.3, len), cf * at(0, -0.15, 0), C.DirtFloor, M.Mud)
			attrs(lid, { Fragile = true, BreakDelay = 0.15 })
			tag(lid, "TrapLid")
			for j = 1, 3 do
				block(model, "LeafCover_" .. j, V(1.8, 0.05, 1.1), cf * at((j - 2) * 1.7, 0.03, (rnd(j + pos.Z) - 0.5) * 3) * yaw(rnd(j) * 180), C.LeafDark, M.LeafyGrass, { CanCollide = false })
			end
			local trig = zone(model, "TouchTrigger", V(w, 2.5, len - 1), cf * at(0, 1.25, 0))
			tag(trig, "TrapTrigger")
			attrs(trig, { TrapType = "PunjiPit" })
			local dmg = zone(model, "DamageZone", V(w, 2.5, len), cf * at(0, -depth + 1.25, 0))
			tag(dmg, "DamageZone")
			attrs(dmg, { Damage = 60, Bleed = true })
			local rescue = zone(model, "RescueAnchor", V(1, 0.2, 1), cf * at(0, 0.1, -(len / 2 + 1.5)))
			local rp = prompt(rescue, "Вытащить напарника", "Яма Пунджи", 2, 9)
			rp.Enabled = false
			tag(rescue, "RescuePoint")
			attrs(model, { TrapType = "PunjiPit", Damage = 60, Armed = true, Depth = depth })
			tag(model, "Trap", "Trap_PunjiPit")
		elseif kind == "Tripwire" then
			local gx = w / 2 - 0.35
			primary = cylY(model, "Stake_L", 1.4, 0.3, cf * at(-gx, 0.7, 0), C.Bamboo, M.Wood)
			cylY(model, "Stake_R", 1.4, 0.3, cf * at(gx, 0.7, 0), C.Bamboo, M.Wood)
			local wire = block(model, "Wire", V(w - 0.7, 0.05, 0.05), cf * at(0, 0.7, 0), C.Rope, M.Fabric, { CanCollide = false })
			tag(wire, "Tripwire")
			local grenade = ball(model, "Grenade_Body", 0.7, cf * at(gx, 1.1, 0.35), C.OliveDark, M.Metal)
			cylY(model, "Grenade_Fuse", 0.35, 0.25, cf * at(gx, 1.55, 0.35), C.MetalDark, M.Metal)
			block(model, "Grenade_Lever", V(0.1, 0.5, 0.12), cf * at(gx - 0.22, 1.35, 0.35), C.Metal, M.Metal)
			prompt(grenade, "Обезвредить", "Растяжка с гранатой", 2.5, 6)
			tag(grenade, "DefusePoint")
			local trig = zone(model, "TouchTrigger", V(w, 1.2, 0.6), cf * at(0, 0.6, 0))
			tag(trig, "TrapTrigger")
			attrs(trig, { TrapType = "Tripwire" })
			local blast = ball(model, "BlastZone", 20, cf * at(0, 2, 0), C.Red, M.ForceField, { Transparency = 0.85, CanCollide = false, CanQuery = false, CastShadow = false })
			tag(blast, "BlastZone")
			attrs(blast, { Radius = 10, Damage = 80 })
			attrs(model, { TrapType = "Tripwire", Damage = 80, Armed = true, Defused = false, BlastRadius = 10 })
			tag(model, "Trap", "Trap_Tripwire")
		else
			local len, depth = 4, 5
			primary = buildPit(model, cf, w, len, depth)
			local lid = block(model, "HatchLid", V(w, 0.35, len), cf * at(0, -0.175, 0), C.DirtFloor, M.Mud)
			tag(lid, "SpiderHoleLid")
			local planks = block(model, "HatchPlanks", V(w - 0.4, 0.2, len - 0.4), cf * at(0, -0.45, 0), C.WoodDark, M.WoodPlanks)
			skip[lid], skip[planks] = true, true
			local hinge = zone(model, "HingeTarget", V(w, 0.3, 0.3), cf * at(0, -0.15, len / 2))
			attrs(hinge, { OpenAngle = 100, OpenTime = 0.12, HingeAxis = "X" })
			tag(hinge, "HingeTarget")
			make("Attachment", { Name = "HingePivot" }, hinge)
			local spawn = block(model, "AmbushSpawn", V(2, 0.4, 2), cf * at(0, -depth + 0.2, 0), C.Red, M.Neon, { Transparency = 0.6, CanCollide = false })
			tag(spawn, "EnemySpawn", "AmbushSpawn")
			attrs(spawn, { EnemyType = "NPC_Vietcong", Ambush = true })
			local trig = zone(model, "TouchTrigger", V(w, 4, len + 12), cf * at(0, 2, 0))
			tag(trig, "TrapTrigger")
			attrs(trig, { TrapType = "SpiderHole" })
			attrs(model, { TrapType = "SpiderHole", Damage = 25, Armed = true, Depth = depth })
			tag(model, "Trap", "Trap_SpiderHole")
		end
		weldModel(model, primary, "Prop", skip)
		return model
	end

	---------------------------------------------------------------------------
	-- 5. WORKSPACE / Map_Lobby — военный хаб на 30 игроков, отряд по-прежнему до 4
	---------------------------------------------------------------------------
	local function looseNode(name, kind, center, sx, sz, h, opts)
		return { name = name, kind = kind, c = center, sx = sx, sz = sz, h = h, opts = opts or {}, doors = {}, links = {} }
	end

	do
		local map = folder("Map_Lobby", Workspace)
		attrs(map, { MapRole = "Lobby", MaxPlayers = 30, SquadSize = 4, CameraMode = "Classic" })
		local LX, LZ = -150, 0
		buildRoom(map, looseNode("LobbyRoom", "Room", V(LX, 0, LZ), 64, 52, 12, {
			plain = true, tag = "LobbyShell",
			floorColor = C.ConcreteDark, floorMat = M.Concrete, wallColor = C.Concrete, wallMat = M.Concrete, ceilColor = C.ConcreteDark,
		}))

		-- 30 пронумерованных спавнов: сетка 5 × 6, правая сторона отдана под брифинг.
		local spawns = folder("LobbySpawns", map)
		for i = 1, 30 do
			local column = (i - 1) % 5
			local row = math.floor((i - 1) / 5)
			local sp = rawPart("SpawnLocation", spawns, "LobbySpawn_" .. i, V(5, 0.4, 5), at(LX - 24 + column * 8, 0.2, LZ - 20 + row * 8), C.OliveDark, M.Metal)
			sp.Neutral = true
			sp.Duration = 0
			sp.Enabled = false
			sp.CanCollide = false
			attrs(sp, { SlotIndex = i, HubIndex = i })
			tag(sp, "LobbySpawn")
			surfaceText(sp, Enum.NormalId.Top, tostring(i), { TextColor3 = C.Yellow, Font = Enum.Font.Oswald })
		end

		-- зона высадки отдельного отряда (не ограничивает число игроков в хабе)
		local startZone = block(map, "StartZone", V(10, 0.3, 10), at(LX + 20, 0.15, LZ + 10), C.Green, M.Neon, { Transparency = 0.45, CanCollide = false })
		tag(startZone, "StartZone")
		attrs(startZone, { RequiresAllReady = true, MinPlayers = 1, MaxPlayers = 4, TeleportTarget = "SurfaceSpawns" })
		prompt(startZone, "Начать высадку", "Отряд в туннели", 1.5, 12)
		local startVolume = zone(map, "StartZoneVolume", V(10, 8, 10), at(LX + 20, 4, LZ + 10))
		tag(startVolume, "StartZoneVolume")
		local door = block(map, "BunkerDoor", V(0.6, 9, 8), at(LX + 31.7, 4.5, LZ + 10), C.MetalDark, M.DiamondPlate)
		surfaceText(door, Enum.NormalId.Left, "ВЫЛАЗКА\nCU CHI — 1967", { TextColor3 = C.Yellow, Font = Enum.Font.Oswald, PixelsPerStud = 24 })

		-- доска выбора режима «Друзья / Публичная» (северная стена)
		local modeBoard = block(map, "ModeBoard", V(16, 7, 0.4), at(LX - 4, 6, LZ - 15.75), C.WoodDark, M.WoodPlanks)
		tag(modeBoard, "LobbyModeBoard")
		attrs(modeBoard, { SelectedMode = "Friends" })
		local modeGui = make("SurfaceGui", { Name = "ModeGui", Face = Enum.NormalId.Back, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, PixelsPerStud = 40, LightInfluence = 0.2 }, modeBoard)
		make("TextLabel", { Name = "Title", Size = UDim2.fromScale(1, 0.3), BackgroundTransparency = 1, Text = "РЕЖИМ ИГРЫ", TextColor3 = C.Paper, TextScaled = true, Font = Enum.Font.SpecialElite }, modeGui)
		make("TextButton", { Name = "FriendsButton", Position = UDim2.fromScale(0.05, 0.38), Size = UDim2.fromScale(0.42, 0.5), BackgroundColor3 = C.Olive, BorderSizePixel = 0, Text = "С ДРУЗЬЯМИ", TextColor3 = C.Paper, TextScaled = true, Font = Enum.Font.SpecialElite }, modeGui)
		make("TextButton", { Name = "PublicButton", Position = UDim2.fromScale(0.53, 0.38), Size = UDim2.fromScale(0.42, 0.5), BackgroundColor3 = C.OliveDark, BorderSizePixel = 0, Text = "ПУБЛИЧНАЯ", TextColor3 = C.Paper, TextScaled = true, Font = Enum.Font.SpecialElite }, modeGui)
		for i, def in ipairs({ { "Friends", "С друзьями", -4 }, { "Public", "Публичная", 4 } }) do
			local b = block(map, "ModeButton_" .. def[1], V(3, 1.2, 0.6), at(LX - 4 + def[3], 1.8, LZ - 15.6), i == 1 and C.Green or C.Yellow, M.Neon)
			prompt(b, "Выбрать: " .. def[2], "Режим игры", 0.2, 8)
			tag(b, "LobbyModeButton")
			attrs(b, { Mode = def[1] })
		end

		-- доска статистики «Открыто концовок: 0/5» (южная стена)
		local board = block(map, "EndingsBoard", V(16, 7, 0.4), at(LX - 4, 6, LZ + 15.75), C.WoodDark, M.WoodPlanks)
		tag(board, "EndingsBoard")
		attrs(board, { Unlocked = 0, Total = 5 })
		local statsGui = make("SurfaceGui", { Name = "StatsGui", Face = Enum.NormalId.Front, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, PixelsPerStud = 40, LightInfluence = 0.2 }, board)
		make("TextLabel", { Name = "Counter", Size = UDim2.fromScale(1, 0.28), BackgroundTransparency = 1, Text = "ОТКРЫТО КОНЦОВОК: 0/5", TextColor3 = C.Yellow, TextScaled = true, Font = Enum.Font.SpecialElite }, statsGui)
		for i = 1, 5 do
			make("TextLabel", { Name = "Ending_" .. i, Position = UDim2.fromScale(0.05, 0.3 + (i - 1) * 0.135), Size = UDim2.fromScale(0.9, 0.12), BackgroundTransparency = 1, Text = i .. ". ? ? ?", TextColor3 = C.Paper, TextScaled = true, TextXAlignment = Enum.TextXAlignment.Left, Font = Enum.Font.SpecialElite }, statsGui)
		end

		-- обстановка бункера
		local decor = folder("Decor", map)
		local _, tableTop = tableProp(decor, "BriefingTable", V(LX + 20, 0, LZ - 10), 9, 5, 0)
		local paper = block(decor, "BriefingMap", V(5.5, 0.05, 3.4), tableTop * at(0, 0.03, 0), C.Paper, M.Fabric, { CanCollide = false })
		surfaceText(paper, Enum.NormalId.Top, "РАЙОН КУТИ — СЕКТОР 4", { TextColor3 = C.Black, PixelsPerStud = 30 })
		for i, z in ipairs({ -22, 22 }) do
			local bench = make("Model", { Name = "Bench_" .. i }, decor)
			local seat = block(bench, "Seat", V(9, 0.4, 1.8), at(LX + 20, 1.6, z), C.Wood, M.WoodPlanks)
			block(bench, "Leg_1", V(0.4, 1.4, 1.6), at(LX + 16, 0.7, z), C.WoodDark, M.Wood)
			block(bench, "Leg_2", V(0.4, 1.4, 1.6), at(LX + 24, 0.7, z), C.WoodDark, M.Wood)
			weldModel(bench, seat, "Prop")
		end
		for i = 1, 4 do
			local x = LX - 24 + (i - 1) * 8
			local locker = block(decor, "Locker_" .. i, V(1.8, 7, 2.4), at(x, 3.5, LZ - 24), C.Olive, M.Metal)
			surfaceText(locker, Enum.NormalId.Right, tostring(i), { TextColor3 = C.Paper, PixelsPerStud = 14 })
		end
		for i = 1, 3 do
			local lamp = block(decor, "CeilingLamp_" .. i, V(3, 0.3, 1), at(LX - 14 + (i - 1) * 14, 11.8, LZ), C.Lamp, M.Neon)
			light(lamp, "PointLight", C.Lamp, 28, 1.1)
			tag(lamp, "LobbyLamp")
		end
		crate(decor, "AmmoCrate_1", V(LX + 27, 0, LZ - 20), V(4, 2.5, 3), 8, C.Olive)
		crate(decor, "AmmoCrate_2", V(LX + 27, 0, LZ - 15.5), V(3, 2, 3), -12, C.Olive)
		crate(decor, "AmmoCrate_3", V(LX + 27, 2.5, LZ - 20), V(2.5, 1.8, 2.5), 20, C.Khaki)
		barrel(decor, "Barrel_1", V(LX + 28, 0, LZ + 20))
		barrel(decor, "Barrel_2", V(LX + 24.5, 0, LZ + 21), C.Rust)
		local radio = block(decor, "LobbyRadio", V(2.4, 1.4, 1.2), tableTop * at(-3, 0.7, -1.2), C.OliveDark, M.Metal)
		cylY(decor, "LobbyRadio_Antenna", 2.6, 0.12, tableTop * at(-3.9, 2.6, -1.2), C.Metal, M.Metal, { CanCollide = false })
		tag(radio, "LobbyRadio")
	end

	---------------------------------------------------------------------------
	-- 6. WORKSPACE / Map_Surface — ночная поляна джунглей и вход в туннель
	---------------------------------------------------------------------------
	local HOLE = V(30, 0, 0) -- центр дыры-входа
	do
		local map = folder("Map_Surface", Workspace)
		attrs(map, { MapRole = "Surface" })
		buildGroundWithHole(map, "Ground", 10, 0, 150, 150, 4, HOLE.X, HOLE.Z, 8, C.Grass, M.Grass)
		block(map, "DirtPath", V(22, 0.08, 7), at(14, 0.04, 0), C.Mud, M.Mud, { CanCollide = false })

		-- вход: рама, деревянный люк с ProximityPrompt, точка петли
		local entrance = make("Model", { Name = "TunnelEntrance" }, map)
		local frameN = block(entrance, "Frame_N", V(10, 0.6, 1), at(HOLE.X, 0.3, HOLE.Z - 4.5), C.WoodDark, M.Wood)
		block(entrance, "Frame_S", V(10, 0.6, 1), at(HOLE.X, 0.3, HOLE.Z + 4.5), C.WoodDark, M.Wood)
		block(entrance, "Frame_W", V(1, 0.6, 8), at(HOLE.X - 4.5, 0.3, HOLE.Z), C.WoodDark, M.Wood)
		block(entrance, "Frame_E", V(1, 0.6, 8), at(HOLE.X + 4.5, 0.3, HOLE.Z), C.WoodDark, M.Wood)
		local lid = block(entrance, "HatchLid", V(6.2, 0.4, 9), at(HOLE.X + 1.4, 0.8, HOLE.Z), C.Wood, M.WoodPlanks)
		local lidBrace1 = block(entrance, "HatchBrace_1", V(6.2, 0.15, 0.6), at(HOLE.X + 1.4, 1.05, HOLE.Z - 2.5), C.WoodDark, M.Wood, { CanCollide = false })
		local lidBrace2 = block(entrance, "HatchBrace_2", V(6.2, 0.15, 0.6), at(HOLE.X + 1.4, 1.05, HOLE.Z + 2.5), C.WoodDark, M.Wood, { CanCollide = false })
		prompt(lid, "Открыть люк", "Вход в туннель", 1.2, 10)
		tag(lid, "TunnelHatch")
		attrs(lid, { IsOpen = false, OpenAngle = 105 })
		local hinge = zone(entrance, "HingeTarget", V(0.3, 0.3, 9), at(HOLE.X + 4.5, 0.8, HOLE.Z))
		tag(hinge, "HingeTarget")
		attrs(hinge, { OpenAngle = 105, OpenTime = 0.9, HingeAxis = "Z" })
		make("Attachment", { Name = "HingePivot" }, hinge)
		tag(entrance, "TunnelEntrance")
		attrs(entrance, { LeadsTo = "Map_Tunnels/N_Entry", Depth = 30 })
		weldModel(entrance, frameN, "Prop", { [lid] = true, [lidBrace1] = true, [lidBrace2] = true, [hinge] = true })

		-- 4 стартовых спавна матча у дыры
		local spawns = folder("SurfaceSpawns", map)
		for i, p in ipairs({ { 18, -7 }, { 18, 7 }, { 11, -3.5 }, { 11, 3.5 } }) do
			local sp = rawPart("SpawnLocation", spawns, "SurfaceSpawn_" .. i, V(4, 0.3, 4), at(p[1], 0.15, p[2]), C.Mud, M.Mud)
			sp.Neutral = true
			sp.Duration = 0
			sp.Enabled = false
			tag(sp, "SurfaceSpawn")
			attrs(sp, { SlotIndex = i })
		end

		-- мешки с песком полукольцом вокруг дыры
		local sandbags = folder("Sandbags", map)
		for i = 0, 8 do
			local a = math.rad(-100 + i * 25)
			local px, pz = HOLE.X + math.cos(a) * 8.6, HOLE.Z + math.sin(a) * 8.6
			block(sandbags, "Sandbag_" .. i, V(1.3, 0.8, 2.9), at(px, 0.4, pz) * CFrame.Angles(0, -a, 0), C.Sand, M.Fabric)
			if i % 2 == 0 then
				block(sandbags, "Sandbag_Top_" .. i, V(1.2, 0.75, 2.6), at(px, 1.15, pz) * CFrame.Angles(0, -a + 0.2, 0), C.Khaki, M.Fabric)
			end
		end

		-- ящики, бочки, палатка, костёр, указатель
		local props = folder("Props", map)
		crate(props, "Crate_1", V(4, 0, -15), V(4, 3, 4), 12)
		crate(props, "Crate_2", V(8.5, 0, -16.5), V(3, 2.4, 3), -20, C.Olive)
		crate(props, "Crate_3", V(4.5, 3, -15.2), V(2.6, 2, 2.6), 35, C.Khaki)
		crate(props, "Crate_4", V(40, 0, 13), V(3.5, 2.6, 3.5), 5, C.Olive)
		crate(props, "Crate_5", V(-6, 0, -4), V(3, 2, 5), 80)
		barrel(props, "Barrel_1", V(12, 0, -18))
		barrel(props, "Barrel_2", V(43.5, 0, 9.5), C.Rust)

		local tent = make("Model", { Name = "Tent" }, props)
		local tentBase = at(-14, 0, 20) * yaw(25)
		local tentA = wedge(tent, "Canvas_A", V(11, 5, 4.5), tentBase * at(0, 2.5, -2.25), C.Olive, M.Fabric)
		wedge(tent, "Canvas_B", V(11, 5, 4.5), tentBase * at(0, 2.5, 2.25) * yaw(180), C.Olive, M.Fabric)
		cylY(tent, "Pole_1", 5.2, 0.25, tentBase * at(-5.4, 2.6, 0), C.WoodDark, M.Wood)
		cylY(tent, "Pole_2", 5.2, 0.25, tentBase * at(5.4, 2.6, 0), C.WoodDark, M.Wood)
		weldModel(tent, tentA, "Prop")

		local fire = make("Model", { Name = "Campfire" }, props)
		local firePos = V(0, 0, 11)
		local log1 = cylZ(fire, "Log_1", 3, 0.6, CFrame.new(firePos + V(0, 0.3, 0)) * yaw(20), C.WoodDark, M.Wood)
		cylZ(fire, "Log_2", 3, 0.6, CFrame.new(firePos + V(0, 0.3, 0)) * yaw(100), C.WoodDark, M.Wood)
		cylZ(fire, "Log_3", 2.6, 0.5, CFrame.new(firePos + V(0, 0.75, 0)) * yaw(60), C.Black, M.Wood)
		for i = 1, 7 do
			local a = i / 7 * math.pi * 2
			rock(fire, "Stone_" .. i, firePos + V(math.cos(a) * 2.2, 0.3, math.sin(a) * 2.2), V(0.9, 0.7, 0.9), i * 5)
		end
		local ember = ball(fire, "Embers", 1.1, CFrame.new(firePos + V(0, 0.9, 0)), rgb(255, 120, 40), M.Neon, { Transparency = 0.25, CanCollide = false })
		light(ember, "PointLight", rgb(255, 140, 60), 22, 1.4)
		make("ParticleEmitter", { Name = "Flames", Rate = 18, Lifetime = NumberRange.new(0.5, 1.1), Speed = NumberRange.new(2, 4), Size = NumberSequence.new(1.2, 0.1), Color = ColorSequence.new(rgb(255, 190, 80), rgb(200, 50, 20)), LightEmission = 1, SpreadAngle = Vector2.new(12, 12) }, ember)
		tag(ember, "Campfire", "TunnelLamp")
		attrs(ember, { Flicker = true, BaseBrightness = 1.4 })
		weldModel(fire, log1, "Prop")

		local sign = make("Model", { Name = "EntranceSign" }, props)
		local post = block(sign, "Post", V(0.4, 5, 0.4), at(22, 2.5, -10.5), C.WoodDark, M.Wood)
		local plank = block(sign, "Board", V(5, 1.8, 0.25), at(22, 4.3, -10.75) * yaw(180), C.WoodPale, M.WoodPlanks)
		surfaceText(plank, Enum.NormalId.Back, "ДИА ДАО КУТИ\nВХОД ↓", { TextColor3 = C.Black, PixelsPerStud = 30 })
		weldModel(sign, post, "Prop")

		-- прожектор на треноге, направлен на вход
		local sl = make("Model", { Name = "Searchlight" }, props)
		local slPos = V(46, 0, -14)
		local pole = cylY(sl, "Pole", 7, 0.4, CFrame.new(slPos + V(0, 3.5, 0)), C.MetalDark, M.Metal)
		for i = 1, 3 do
			local a = i / 3 * math.pi * 2
			cylY(sl, "Leg_" .. i, 4.4, 0.25, CFrame.new(slPos + V(math.cos(a) * 1.3, 2, math.sin(a) * 1.3)) * CFrame.Angles(math.sin(a) * 0.6, 0, -math.cos(a) * 0.6), C.MetalDark, M.Metal)
		end
		local headCf = CFrame.lookAt(slPos + V(0, 7.6, 0), HOLE + V(0, 1, 0))
		block(sl, "Head", V(2.2, 2.2, 2.6), headCf, C.OliveDark, M.Metal)
		local lens = block(sl, "Lens", V(1.8, 1.8, 0.2), headCf * at(0, 0, -1.4), rgb(255, 244, 214), M.Neon)
		light(lens, "SpotLight", rgb(255, 240, 210), 60, 3, { Face = Enum.NormalId.Front, Angle = 38, Shadows = true })
		tag(lens, "Searchlight")
		attrs(lens, { SweepAngle = 0, Flicker = false })
		weldModel(sl, pole, "Prop")

		-- джунгли по периметру, кусты и камни
		local foliage = folder("Jungle", map)
		jungleRing(foliage, 10, 0, 62, 34, 100)
		for i = 1, 18 do
			local ang = i / 18 * math.pi * 2 + rnd(i + 400)
			local r = 30 + rnd(i + 500) * 22
			bush(foliage, "Bush_" .. i, V(10 + math.cos(ang) * r, 0, math.sin(ang) * r), 600 + i * 9)
		end
		for i = 1, 6 do
			local ang = i / 6 * math.pi * 2 + 0.4
			rock(foliage, "Rock_" .. i, V(10 + math.cos(ang) * (24 + rnd(i) * 20), 0.6, math.sin(ang) * (24 + rnd(i + 9) * 20)), V(3 + rnd(i) * 2, 2, 2.5 + rnd(i + 3) * 2), 700 + i)
		end

		-- невидимые границы поляны
		local bounds = folder("Boundaries", map)
		for _, def in ipairs({ { "N", 10, -75, 150, 2 }, { "S", 10, 75, 150, 2 }, { "W", -65, 0, 2, 150 }, { "E", 85, 0, 2, 150 } }) do
			local wall = block(bounds, "Boundary_" .. def[1], V(def[4], 40, def[5]), at(def[2], 20, def[3]), C.White, M.SmoothPlastic, { Transparency = 1, CastShadow = false })
			tag(wall, "MapBoundary")
		end

		-- светлячки (мягкая атмосферная анимация)
		local flies = zone(map, "Fireflies", V(70, 10, 70), at(10, 6, 0))
		make("ParticleEmitter", { Name = "FireflyEmitter", Rate = 6, Lifetime = NumberRange.new(4, 8), Speed = NumberRange.new(0.3, 1), Size = NumberSequence.new(0.18), Color = ColorSequence.new(rgb(190, 255, 120)), LightEmission = 1, SpreadAngle = Vector2.new(180, 180) }, flies)
		tag(flies, "AmbientFX")
	end

	---------------------------------------------------------------------------
	-- 7. КОНСТРУКТОРЫ ПОДБОРОВ (используются и на карте, и как шаблоны в Assets)
	---------------------------------------------------------------------------
	local function beamBetween(parent, name, p, q, thickness, color, material, extra)
		return block(parent, name, V(thickness, thickness, (q - p).Magnitude), CFrame.lookAt((p + q) / 2, q), color, material, extra)
	end

	local function buildAmmoBox(parent, cf, name)
		local model = make("Model", { Name = name or "AmmoBox" }, parent)
		local box = block(model, "Box", V(1.2, 0.6, 0.8), cf * at(0, 0.3, 0), C.Olive, M.Metal)
		block(model, "Label", V(0.8, 0.02, 0.5), cf * at(0, 0.61, 0), C.Yellow, M.SmoothPlastic, { CanCollide = false })
		for i = 1, 3 do
			cylY(model, "Bullet_" .. i, 0.45, 0.16, cf * at(0.85, 0.225, -0.4 + i * 0.2), C.Yellow, M.Metal, { CanCollide = false })
		end
		prompt(box, "Подобрать патроны", "Патроны .45 ACP", 0.3, 7)
		tag(model, "Pickup", "AmmoPickup")
		attrs(model, { ItemId = "Ammo", Amount = 2, Respawns = false })
		weldModel(model, box, "Prop")
		return model
	end

	local function buildBattery(parent, cf, name)
		local model = make("Model", { Name = name or "BatteryPickup" }, parent)
		local cellA = cylX(model, "Cell_A", 1, 0.42, cf * at(0, 0.21, -0.25), C.Rust, M.Metal)
		cylX(model, "Cell_B", 1, 0.42, cf * at(0, 0.21, 0.25), C.Rust, M.Metal)
		cylX(model, "Cap_A", 0.12, 0.2, cf * at(0.56, 0.21, -0.25), C.Metal, M.Metal, { CanCollide = false })
		cylX(model, "Cap_B", 0.12, 0.2, cf * at(0.56, 0.21, 0.25), C.Metal, M.Metal, { CanCollide = false })
		prompt(cellA, "Подобрать батарейки", "Батарейки для фонаря", 0.3, 7)
		tag(model, "Pickup", "BatteryPickup")
		attrs(model, { ItemId = "Battery", Charge = 35, Respawns = false })
		weldModel(model, cellA, "Prop")
		return model
	end

	local function buildOldMapPickup(parent, cf, name)
		local model = make("Model", { Name = name or "OldPaperMap_Pickup" }, parent)
		local sheet = block(model, "Sheet", V(2.3, 0.04, 1.7), cf * at(0, 0.02, 0), C.PaperOld, M.Fabric)
		cylZ(model, "RolledEdge", 1.7, 0.3, cf * at(-1.2, 0.15, 0), C.Paper, M.Fabric, { CanCollide = false })
		block(model, "Crease", V(0.03, 0.045, 1.7), cf * at(0.3, 0.022, 0), rgb(120, 96, 60), M.Fabric, { CanCollide = false })
		block(model, "Stain", V(0.6, 0.045, 0.5), cf * at(0.7, 0.022, 0.4), rgb(140, 104, 62), M.Fabric, { CanCollide = false })
		surfaceText(sheet, Enum.NormalId.Top, "SO DO DIA DAO", { TextColor3 = rgb(70, 40, 24), PixelsPerStud = 40, Font = Enum.Font.PermanentMarker })
		prompt(sheet, "Взять старую карту", "Потрёпанная карта туннелей", 0.8, 8)
		tag(model, "Pickup", "MapPickup", "QuestItem")
		attrs(model, { ItemId = "OldPaperMap", GivesTool = "OldPaperMap", TeamItem = true, RevealsTrueExit = true })
		weldModel(model, sheet, "Prop")
		return model
	end

	local function buildRitualNote(parent, cf, index, text)
		local model = make("Model", { Name = "RitualNote_" .. index }, parent)
		local sheet = block(model, "Sheet", V(1.1, 0.03, 1.5), cf * at(0, 0.015, 0), C.Paper, M.Fabric)
		block(model, "BloodSigil", V(0.5, 0.035, 0.5), cf * at(0, 0.017, 0.3) * yaw(45), C.Blood, M.Fabric, { CanCollide = false })
		surfaceText(sheet, Enum.NormalId.Top, "☠ " .. index .. "/3", { TextColor3 = C.Blood, PixelsPerStud = 40, Font = Enum.Font.PermanentMarker })
		prompt(sheet, "Прочитать записку", "Записка ритуала " .. index .. "/3", 0.6, 7)
		tag(model, "Pickup", "RitualNote", "QuestItem")
		attrs(model, { ItemId = "RitualNote_" .. index, NoteIndex = index, NoteText = text, EndingLink = 3, TeamItem = true })
		weldModel(model, sheet, "Prop")
		return model
	end

	local function buildMedkit(parent, cf)
		local model = make("Model", { Name = "MedkitPickup" }, parent)
		local box = block(model, "Box", V(1.4, 0.7, 1), cf * at(0, 0.35, 0), C.White, M.Metal)
		block(model, "Cross_A", V(0.8, 0.02, 0.24), cf * at(0, 0.71, 0), C.Red, M.SmoothPlastic, { CanCollide = false })
		block(model, "Cross_B", V(0.24, 0.02, 0.8), cf * at(0, 0.71, 0), C.Red, M.SmoothPlastic, { CanCollide = false })
		prompt(box, "Взять аптечку", "Полевая аптечка", 0.5, 7)
		tag(model, "Pickup", "MedkitPickup")
		attrs(model, { ItemId = "Medkit", Heal = 50 })
		weldModel(model, box, "Prop")
		return model
	end

	local function lootSpawn(parent, name, pos, lootType, chance)
		local p = block(parent, name, V(0.8, 0.2, 0.8), CFrame.new(pos), lootType == "Ammo" and C.Yellow or C.Green, M.Neon, { Transparency = 0.7, CanCollide = false, CanQuery = false })
		tag(p, "LootSpawn")
		attrs(p, { LootType = lootType, Chance = chance })
		return p
	end

	---------------------------------------------------------------------------
	-- 8. WORKSPACE / Map_Tunnels (+ узлы Map_Underwater)
	---------------------------------------------------------------------------
	local MapTunnels = folder("Map_Tunnels", Workspace)
	local MapUnderwater = folder("Map_Underwater", Workspace)
	local TRAP_PLAN = {} -- { kind, name, pos, axis } — заполняется при прокладке коридоров
	do
		attrs(MapTunnels, { MapRole = "Tunnels", FloorY = TUNNEL_Y })
		attrs(MapUnderwater, { MapRole = "Underwater", FloorY = FLOOD_Y, WaterSurfaceY = WATER_Y })
		local junctions = folder("Junctions", MapTunnels)
		local corridors = folder("Corridors", MapTunnels)
		local rooms = folder("Rooms", MapTunnels)
		local exits = folder("Exits", MapTunnels)
		local passages = folder("Passages", MapUnderwater)

		-- 8.1 УЗЛЫ ГРАФА -------------------------------------------------------
		local E0 = cell("N_Entry", 30, 0, { noCeiling = true })
		local J1 = cell("J1_Crossroad", 70, 0)
		local J2 = cell("J2_NorthCorner", 70, -40)
		local J3 = cell("J3_MedJunction", 160, -40)
		local J4 = cell("J4_Crossroad", 160, 0)
		local J5 = cell("J5_HQJunction", 114, 0)
		local J6 = cell("J6_SouthJunction", 70, 44)
		local J7 = cell("J7_DeepJunction", 212, 0)
		local J9 = cell("J9_SouthCorner", 160, 44)
		local J10 = cell("J10_WaterGate", 212, 44)
		local J11 = cell("J11_FinalFork", 330, 100)
		local J12 = cell("J12_EscapeCorner", 330, 0)
		local XT = cell("N_ExitTrue", 378, 100, { noCeiling = true })
		local XF = cell("N_ExitFalse", 330, 148, { noCeiling = true })
		local HQ = declareNode("Room_HQ", "Room", V(114, TUNNEL_Y, 44), 30, 26, 9)
		local STO = declareNode("Room_Storage", "Room", V(118, TUNNEL_Y, -40), 28, 24, 9)
		local MED = declareNode("Room_Medbay", "Room", V(160, TUNNEL_Y, -84), 24, 22, 8)
		local TOR = declareNode("Room_Torture", "Room", V(70, TUNNEL_Y, 90), 24, 24, 8)
		local DEEP = declareNode("Room_DeepSector", "Room", V(262, TUNNEL_Y, 0), 32, 32, 12)
		local FLOOD = declareNode("FloodedHall", "Room", V(244, FLOOD_Y, 100), 72, 8, 8, { noCeiling = true, plain = true, floorColor = C.Mud })
		local ALTAR = declareNode("SecretAltarRoom", "Room", V(268, -36, 140), 20, 20, 8, { wallColor = C.Stone, wallMat = M.Slate, floorColor = C.ConcreteDark, floorMat = M.Slate, ceilColor = C.ConcreteDark })

		-- 8.2 СОЕДИНЕНИЯ: 6x6 — обычный коридор, crawl — лаз 3.5 x 3.2 ---------
		local function planTrap(kind, name, pa, pb, dist, axis)
			table.insert(TRAP_PLAN, { kind = kind, name = name, pos = pa + (pb - pa).Unit * dist, axis = axis })
		end
		local _, pa, pb
		connect(corridors, "C01_Entry_J1", E0, "E", J1, "W", { lamp = true })
		_, pa, pb = connect(corridors, "C02_J1_J5", J1, "E", J5, "W")
		planTrap("Tripwire", "Trap_Tripwire_1", pa, pb, 16, "X")
		connect(corridors, "C03_J5_J4", J5, "E", J4, "W", { lamp = true })
		connect(corridors, "C04_J1_J2_Crawl", J1, "N", J2, "S", { crawl = true })
		connect(corridors, "C05_J2_Storage", J2, "E", STO, "W")
		_, pa, pb = connect(corridors, "C06_Storage_J3", STO, "E", J3, "W")
		planTrap("Tripwire", "Trap_Tripwire_2", pa, pb, 10, "X")
		connect(corridors, "C07_J3_J4", J3, "S", J4, "N", { lamp = true })
		connect(corridors, "C08_J3_Medbay_Crawl", J3, "N", MED, "S", { crawl = true })
		_, pa, pb = connect(corridors, "C09_J1_J6", J1, "S", J6, "N", { gaps = { { at = 16, len = 6 } } })
		planTrap("PunjiPit", "Trap_PunjiPit_1", pa, pb, 16, "Z")
		connect(corridors, "C10_J6_HQ_Crawl", J6, "E", HQ, "W", { crawl = true })
		connect(corridors, "C11_J5_HQ", J5, "S", HQ, "N")
		_, pa, pb = connect(corridors, "C12_J6_Torture", J6, "S", TOR, "N", { gaps = { { at = 13, len = 4 } } })
		planTrap("SpiderHole", "Trap_SpiderHole_1", pa, pb, 13, "Z")
		connect(corridors, "C13_J4_J7_LongDark", J4, "E", J7, "W")
		connect(corridors, "C14_J4_J9_Crawl", J4, "S", J9, "N", { crawl = true })
		_, pa, pb = connect(corridors, "C15_J9_J10", J9, "E", J10, "W", { gaps = { { at = 20, len = 4 } } })
		planTrap("SpiderHole", "Trap_SpiderHole_2", pa, pb, 20, "X")
		_, pa, pb = connect(corridors, "C16_J7_J10", J7, "S", J10, "N", { gaps = { { at = 16, len = 6 } } })
		planTrap("PunjiPit", "Trap_PunjiPit_2", pa, pb, 16, "Z")
		connect(corridors, "C17_J7_Deep", J7, "E", DEEP, "W", { lamp = true })
		connect(corridors, "C18_Deep_J12_EscapeCrawl", DEEP, "E", J12, "W", { crawl = true, hidden = true })
		connect(corridors, "C19_J12_J11_EscapeRun", J12, "S", J11, "N", { hidden = true })
		connect(exits, "C20_J11_ExitTrue", J11, "E", XT, "W")
		connect(exits, "C21_J11_ExitFalse", J11, "S", XF, "N", { lamp = true }) -- свет-приманка у ложного выхода
		connect(passages, "U01_SlopeDown", J10, "S", FLOOD, "N", { flooded = true, noBeams = true })
		connect(passages, "U02_SlopeUp", FLOOD, "E", J11, "W", { flooded = true, noBeams = true })
		connect(passages, "U03_SecretCrawl", FLOOD, "S", ALTAR, "N", { crawl = true, lateral = 268, flooded = true, hidden = true })

		-- 8.3 ОБОЛОЧКИ УЗЛОВ (проёмы вырезаются по зарегистрированным дверям) ---
		for _, n in ipairs(NODE_ORDER) do
			local parent = junctions
			if n == FLOOD or n == ALTAR then
				parent = MapUnderwater
			elseif n == XT or n == XF then
				parent = exits
			elseif n.kind == "Room" then
				parent = rooms
			end
			buildRoom(parent, n)
		end
		buildShaft(junctions, "EntryShaft", E0, 0, "W")
		buildShaft(exits, "ExitShaft_True", XT, 0, "E")
		buildShaft(exits, "ExitShaft_False", XF, 0, "S")
		lantern(junctions, "Lantern_J1", V(70, TUNNEL_Y + 5.6, 0), 15, 0.8)
		lantern(junctions, "Lantern_J4", V(160, TUNNEL_Y + 5.6, 0), 15, 0.8)
		lantern(junctions, "Lantern_J10", V(212, TUNNEL_Y + 5.6, 44), 14, 0.6, rgb(160, 210, 200))

		local y = TUNNEL_Y

		-- 8.4 ШТАБ ВЬЕТНАМЦЕВ ---------------------------------------------------
		do
			local f = folder("Room_HQ_Props", rooms)
			local _, top = tableProp(f, "CommandTable", V(116, y, 46), 10, 5, 0)
			local docs = make("Model", { Name = "Intel_Documents" }, f)
			local docFolder = block(docs, "Folder", V(1.6, 0.12, 2.1), top * at(-2.5, 0.06, 0.2) * yaw(12), C.PaperOld, M.Fabric)
			block(docs, "Sheet", V(1.4, 0.03, 1.9), top * at(-2.4, 0.14, 0.25) * yaw(4), C.Paper, M.Fabric, { CanCollide = false })
			block(docs, "Stamp", V(0.5, 0.02, 0.3), top * at(-2.3, 0.165, 0.6) * yaw(4), C.Red, M.Fabric, { CanCollide = false })
			prompt(docFolder, "Забрать документы", "Разведданные", 1, 8)
			tag(docs, "QuestItem", "Pickup")
			attrs(docs, { ItemId = "Intel_Documents", EndingLink = 1, TeamItem = true })
			weldModel(docs, docFolder, "Prop")
			buildRitualNote(f, top * at(3, 0, -0.8) * yaw(-20), 1, "Они выкопали его из-под корней. Сердце всё ещё бьётся. Оно спит там, где кончается воздух.")
			chair(f, "Chair_1", V(113, y, 50.2), 0)
			chair(f, "Chair_2", V(119, y, 50.2), 0)
			chair(f, "Chair_3", V(116, y, 41.8), 180)

			local _, rtop = tableProp(f, "RadioTable", V(126, y, 38), 4, 3, 0)
			local radio = make("Model", { Name = "Radio_HQ" }, f)
			local rbody = block(radio, "Body", V(2.6, 1.6, 1.3), rtop * at(0, 0.8, 0), C.OliveDark, M.Metal)
			local dial = block(radio, "Dial", V(0.9, 0.5, 0.06), rtop * at(-0.5, 0.95, -0.68), C.Lamp, M.Neon, { CanCollide = false })
			light(dial, "PointLight", C.Lamp, 6, 0.6)
			block(radio, "Speaker", V(0.9, 0.9, 0.06), rtop * at(0.6, 0.85, -0.68), C.Black, M.Metal, { CanCollide = false })
			cylY(radio, "Antenna", 3, 0.1, rtop * at(1.1, 3.1, 0.3), C.Metal, M.Metal, { CanCollide = false })
			prompt(rbody, "Слушать эфир", "Трофейная рация", 0.5, 7)
			tag(radio, "Radio", "Interactable")
			attrs(radio, { RadioId = "HQ", PlaysSound = "Amb_Whisper" })
			weldModel(radio, rbody, "Prop")

			block(f, "WallMapBoard", V(11, 6, 0.3), at(114, y + 5, 56.8), C.WoodDark, M.WoodPlanks)
			local wallMap = block(f, "WallMapPaper", V(10, 5.2, 0.05), at(114, y + 5, 56.62), C.PaperOld, M.Fabric, { CanCollide = false })
			surfaceText(wallMap, Enum.NormalId.Front, "КАРТА ТУННЕЛЕЙ\n(фрагмент, восточная часть оторвана)", { TextColor3 = C.Black, PixelsPerStud = 24 })
			tag(wallMap, "WallMapBoard")
			attrs(wallMap, { HintExit = "East" })

			crate(f, "MapCrate", V(103, y, 53), V(3, 2.2, 3), 10)
			buildOldMapPickup(f, at(103, y + 2.2, 53) * yaw(30))
			cot(f, "Bunk", V(126.5, y, 52), 0)
			block(f, "Flag", V(6, 3.6, 0.1), at(105, y + 5.6, 31.15), C.Red, M.Fabric, { CanCollide = false })
			block(f, "Flag_Star", V(1.3, 1.3, 0.05), at(105, y + 5.6, 31.23) * CFrame.Angles(0, 0, math.rad(45)), C.Yellow, M.Fabric, { CanCollide = false })
			shelf(f, "Shelf", V(123, y, 32), 0, 6, 6, 11)
			lantern(f, "Lantern_HQ", V(114, y + 7.4, 44), 26, 1.1)
			lootSpawn(f, "LootSpawn_HQ_Battery", V(123, y + 2, 32), "Battery", 0.5)
			tag(HQ.model, "Room_HQ")
			attrs(HQ.model, { RoomTitle = "Штаб вьетнамцев", QuestItems = "Intel_Documents,OldPaperMap_Pickup,RitualNote_1" })
		end

		-- 8.5 СКЛАД --------------------------------------------------------------
		do
			local f = folder("Room_Storage_Props", rooms)
			shelf(f, "Shelf_1", V(110, y, -51), 0, 7, 7, 21)
			shelf(f, "Shelf_2", V(118, y, -51), 0, 7, 7, 37)
			shelf(f, "Shelf_3", V(126, y, -51), 0, 7, 7, 53)
			crate(f, "Crate_1", V(108, y, -31), V(4, 3, 4), 6)
			crate(f, "Crate_2", V(113, y, -30.5), V(3, 2.4, 3), -14, C.Olive)
			crate(f, "Crate_3", V(108.5, y + 3, -31), V(2.6, 2, 2.6), 30, C.Khaki)
			crate(f, "Crate_4", V(127, y, -31), V(4.5, 3, 4), -5, C.Olive)
			crate(f, "Crate_C4", V(121, y, -31.5), V(3.4, 2.4, 3), 4, C.OliveDark)
			barrel(f, "Barrel_1", V(130, y, -46))
			barrel(f, "Barrel_2", V(130, y, -49), C.Rust)

			local c4 = make("Model", { Name = "Explosives_C4" }, f)
			local cb = at(121, y + 2.4, -31.5) * yaw(15)
			local charge = block(c4, "Charge_1", V(1.6, 0.5, 0.9), cb * at(0, 0.25, 0), C.Khaki, M.SmoothPlastic)
			block(c4, "Charge_2", V(1.6, 0.5, 0.9), cb * at(0, 0.75, 0), C.Khaki, M.SmoothPlastic)
			block(c4, "Tape", V(0.4, 1.06, 0.95), cb * at(0, 0.5, 0), C.Black, M.Fabric, { CanCollide = false })
			block(c4, "Timer", V(0.7, 0.2, 0.5), cb * at(0.3, 1.1, 0), C.MetalDark, M.Metal, { CanCollide = false })
			local led = block(c4, "TimerLED", V(0.3, 0.06, 0.2), cb * at(0.3, 1.22, 0), C.Red, M.Neon, { CanCollide = false })
			light(led, "PointLight", C.Red, 6, 0.9)
			prompt(charge, "Взять C4", "Взрывчатка C4", 1, 8)
			tag(c4, "QuestItem", "Pickup")
			attrs(c4, { ItemId = "Explosives_C4", EndingLink = 2, TeamItem = true })
			weldModel(c4, charge, "Prop")

			buildAmmoBox(f, at(113, y + 2.4, -30.5) * yaw(20), "AmmoBox_Storage")
			buildBattery(f, at(127, y + 3, -31) * yaw(-30), "BatteryPickup_Storage")
			lootSpawn(f, "LootSpawn_Ammo_1", V(110, y + 2.2, -51), "Ammo", 0.35)
			lootSpawn(f, "LootSpawn_Ammo_2", V(126, y + 2.2, -51), "Ammo", 0.35)
			lootSpawn(f, "LootSpawn_Battery_1", V(118, y + 2.2, -51), "Battery", 0.5)
			lootSpawn(f, "LootSpawn_Battery_2", V(108.5, y + 5.1, -31), "Battery", 0.5)
			lantern(f, "Lantern_Storage", V(118, y + 7.4, -40), 24, 0.9)
			tag(STO.model, "Room_Storage")
			attrs(STO.model, { RoomTitle = "Склад", QuestItems = "Explosives_C4" })
		end

		-- 8.6 МЕДПУНКТ -----------------------------------------------------------
		do
			local f = folder("Room_Medbay_Props", rooms)
			for i, x in ipairs({ 151, 156, 164, 169 }) do
				cot(f, "Cot_" .. i, V(x, y, -90), 0)
			end
			local _, top = tableProp(f, "SurgeryTable", V(160, y, -81), 3.4, 7, 90)
			block(f, "SurgerySheet", V(3.2, 0.06, 6.6), top * at(0, 0.03, 0), C.Cloth, M.Fabric, { CanCollide = false })
			block(f, "SurgeryBlood", V(1.6, 0.03, 2.4), top * at(0.2, 0.08, 0.5), C.Blood, M.Fabric, { CanCollide = false })
			for i, p in ipairs({ { 150, -76 }, { 153.5, -75.5 }, { 170, -76 } }) do
				crate(f, "MedCrate_" .. i, V(p[1], y, p[2]), V(2.6, 2, 2.6), 0, C.White)
				block(f, "MedCross_A_" .. i, V(1.4, 0.04, 0.4), at(p[1], y + 2.02, p[2]), C.Red, M.SmoothPlastic, { CanCollide = false })
				block(f, "MedCross_B_" .. i, V(0.4, 0.04, 1.4), at(p[1], y + 2.02, p[2]), C.Red, M.SmoothPlastic, { CanCollide = false })
			end
			cylY(f, "IV_Stand", 6, 0.15, at(166.5, y + 3, -86), C.Metal, M.Metal)
			block(f, "IV_Bag", V(0.6, 1, 0.3), at(166.5, y + 5.6, -85.7), rgb(190, 200, 190), M.Glass, { Transparency = 0.4, CanCollide = false })
			cylY(f, "Bucket", 1.2, 1.3, at(171, y + 0.6, -79), C.Rust, M.CorrodedMetal)
			buildRitualNote(f, top * at(-0.6, 0.1, -2.4) * yaw(10), 2, "Три записки — три удара сердца. Не стреляй в него, пока не прочтёшь все три.")
			buildMedkit(f, at(153.5, y + 2, -75.5) * yaw(15))
			lootSpawn(f, "LootSpawn_Med_Battery", V(170, y + 2.2, -76), "Battery", 0.6)
			lantern(f, "Lantern_Medbay", V(160, y + 6.5, -86), 22, 0.85, rgb(210, 230, 200))
			tag(MED.model, "Room_Medbay")
			attrs(MED.model, { RoomTitle = "Медпункт", QuestItems = "RitualNote_2" })
		end

		-- 8.7 КОМНАТА ПЫТОК / ТУПИК ---------------------------------------------
		do
			local f = folder("Room_Torture_Props", rooms)
			local function cage(name, cx, cz, size, height)
				local model = make("Model", { Name = name }, f)
				local base = block(model, "Base", V(size, 0.3, size), at(cx, y + 0.15, cz), C.MetalDark, M.CorrodedMetal)
				block(model, "Top", V(size, 0.3, size), at(cx, y + height, cz), C.MetalDark, M.CorrodedMetal)
				local count, e = 0, size / 2 - 0.2
				for i = 0, 4 do
					local o = -e + i * (e * 2) / 4
					for _, p in ipairs({ { o, -e }, { o, e }, { -e, o }, { e, o } }) do
						count = count + 1
						cylY(model, "Bar_" .. count, height, 0.2, at(cx + p[1], y + height / 2, cz + p[2]), C.Rust, M.CorrodedMetal)
					end
				end
				tag(model, "Prop", "Cage")
				weldModel(model, base, "Prop")
			end
			cage("Cage_1", 62.5, 97, 5, 6)
			cage("Cage_2", 77.5, 97, 5, 6)
			for i, p in ipairs({ { 64, 84 }, { 67, 95 }, { 73, 95 }, { 76, 86 } }) do
				local chain = make("Model", { Name = "Chain_" .. i }, f)
				local first
				for l = 1, 6 do
					local link = block(chain, "Link_" .. l, V(0.28, 0.6, 0.1), at(p[1], y + 8 - 0.3 - (l - 1) * 0.5, p[2]) * yaw(l % 2 == 0 and 90 or 0), C.MetalDark, M.CorrodedMetal, { CanCollide = false })
					first = first or link
				end
				block(chain, "Shackle", V(0.7, 0.5, 0.25), at(p[1], y + 8 - 3.5, p[2]), C.Rust, M.CorrodedMetal, { CanCollide = false })
				tag(chain, "ChainPlaceholder")
				weldModel(chain, first, "Prop")
			end
			chair(f, "TortureChair", V(70, y, 92), 0)
			block(f, "ChairStrap_1", V(1.7, 0.2, 0.3), at(70, y + 1.75, 91.6), C.Black, M.Fabric, { CanCollide = false })
			block(f, "ChairStrap_2", V(1.7, 0.2, 0.3), at(70, y + 2.6, 92.55), C.Black, M.Fabric, { CanCollide = false })
			local _, top = tableProp(f, "ToolTable", V(80, y, 84), 3, 6, 0)
			for i = 1, 4 do
				block(f, "Tool_" .. i, V(0.2, 0.08, 1 + rnd(i) * 0.8), top * at(-0.9 + i * 0.4, 0.04, -1.5 + i * 0.7) * yaw(rnd(i + 5) * 40 - 20), C.Metal, M.Metal, { CanCollide = false })
			end
			for i, p in ipairs({ { 70, 93, 4.5 }, { 63, 88, 3 }, { 76, 99, 2.5 } }) do
				cylY(f, "BloodPool_" .. i, 0.05, p[3], at(p[1], y + 0.03, p[2]), C.Blood, M.SmoothPlastic, { CanCollide = false })
			end
			buildRitualNote(f, at(70, y + 4, 101.9) * CFrame.Angles(math.rad(-90), 0, 0), 3, "Сердце на алтаре за затопленным залом. Ищи лаз под водой, у южной стены, за гнилыми досками.")
			lantern(f, "Lantern_Torture", V(70, y + 6.5, 88), 20, 0.7, rgb(255, 80, 60))
			tag(TOR.model, "Room_Torture", "DeadEnd")
			attrs(TOR.model, { RoomTitle = "Комната пыток", QuestItems = "RitualNote_3", ScareZone = "Scare_MonsterJumpscare" })
		end

		-- 8.8 ГЛУБОКИЙ СЕКТОР: несущая опора и Blast_Anchor ---------------------
		do
			local f = folder("Room_DeepSector_Props", rooms)
			local pillar = make("Model", { Name = "SupportPillar" }, f)
			local core = block(pillar, "Core", V(4, 12, 4), at(262, y + 6, 0), C.WoodDark, M.Wood)
			block(pillar, "Footing", V(6.5, 1, 6.5), at(262, y + 0.5, 0), C.Stone, M.Slate)
			block(pillar, "Cap", V(7.5, 0.8, 7.5), at(262, y + 11.6, 0), C.Wood, M.Wood)
			for i, d in ipairs({ { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }) do
				beamBetween(pillar, "Strut_" .. i, V(262 + d[1] * 7, y + 5, d[2] * 7), V(262 + d[1] * 2.6, y + 11, d[2] * 2.6), 0.8, C.Wood, M.Wood)
			end
			local anchor = block(pillar, "Blast_Anchor", V(2.4, 2.4, 0.4), at(262, y + 3.4, -2.25), C.Yellow, M.Neon, { Transparency = 0.5, CanCollide = false })
			prompt(anchor, "Заложить C4", "Несущая опора", 4, 8)
			tag(anchor, "BlastAnchor", "QuestTarget")
			attrs(anchor, { RequiresItem = "Explosives_C4", EndingLink = 2, Timer = 45, Planted = false })
			make("Attachment", { Name = "C4_AttachPoint" }, anchor)
			surfaceText(anchor, Enum.NormalId.Front, "C4", { TextColor3 = C.Black, Font = Enum.Font.Oswald, PixelsPerStud = 30 })
			tag(pillar, "SupportPillar")
			weldModel(pillar, core, "Prop")

			for i, s in ipairs(LEGS) do
				block(f, "SidePost_" .. i, V(1, 12, 1), at(262 + s[1] * 11, y + 6, s[2] * 11), C.WoodDark, M.Wood)
			end
			for i = 1, 7 do
				rock(f, "Rubble_" .. i, V(250 + rnd(i * 3) * 24, y + 0.5, -13 + rnd(i * 5) * 26), V(1.5 + rnd(i) * 2, 1 + rnd(i + 1), 1.5 + rnd(i + 2) * 2), 900 + i)
			end
			for i = 1, 5 do
				cylX(f, "Bone_" .. i, 1.6 + rnd(i) * 1.2, 0.25, at(272 + rnd(i * 7) * 4, y + 0.15, 10 + rnd(i * 9) * 4) * yaw(rnd(i) * 180), C.Bone, M.SmoothPlastic, { CanCollide = false })
			end
			-- завал в аварийном лазе: открывается только после закладки C4
			local plug = block(f, "C4EscapeDoor", V(1.2, CRAWL_H + 0.2, CRAWL_W + 0.4), at(278.7, y + CRAWL_H / 2, 0), C.WoodDark, M.WoodPlanks)
			tag(plug, "C4EscapeDoor")
			attrs(plug, { OpensOnC4 = true, LeadsTo = "J12_EscapeCorner" })
			beamBetween(f, "C4EscapeDoor_Plank_1", V(277.9, y + 0.3, -2), V(277.9, y + 3.3, 2), 0.3, C.Wood, M.WoodPlanks)
			beamBetween(f, "C4EscapeDoor_Plank_2", V(277.9, y + 3.3, -2), V(277.9, y + 0.3, 2), 0.3, C.Wood, M.WoodPlanks)
			local warnSign = block(f, "WarningSign", V(0.2, 2, 3.4), at(246.2, y + 5, 6), C.WoodPale, M.WoodPlanks)
			surfaceText(warnSign, Enum.NormalId.Right, "NGUY HIEM!\nопора держит весь сектор", { TextColor3 = C.Blood, PixelsPerStud = 24, Font = Enum.Font.PermanentMarker })
			lantern(f, "Lantern_Deep", V(254, y + 9.5, -8), 24, 0.6)
			tag(DEEP.model, "Room_DeepSector")
			attrs(DEEP.model, { RoomTitle = "Глубокий сектор", QuestItems = "Blast_Anchor" })
		end
	end

	---------------------------------------------------------------------------
	-- 9. WORKSPACE / Map_Underwater — затопленный зал, воздушный карман, алтарь
	---------------------------------------------------------------------------
	local function enemySpawn(parent, name, pos, enemyType, extra)
		local p = block(parent, name, V(2.4, 0.3, 2.4), CFrame.new(pos), enemyType == "Monster_TunnelHorror" and C.Purple or C.Red, M.Neon, { Transparency = 0.55, CanCollide = false, CanQuery = false })
		tag(p, "EnemySpawn")
		attrs(p, { EnemyType = enemyType, Ambush = false, Active = true })
		if extra then
			attrs(p, extra)
		end
		return p
	end

	do
		local uw = MapUnderwater
		local FY, WY = FLOOD_Y, WATER_Y

		-- потолок затопленного зала с вырезом под воздушный карман (x 240..252)
		local ceilModel = make("Model", { Name = "FloodedHall_Ceiling" }, uw)
		local cw = block(ceilModel, "Ceiling_West", V(32, WALL_T, 12), at(222, WY + 1, 100), C.DirtCeil, M.Ground)
		local ce = block(ceilModel, "Ceiling_East", V(28, WALL_T, 12), at(268, WY + 1, 100), C.DirtCeil, M.Ground)
		cw:SetAttribute("Surface", "Ceiling")
		ce:SetAttribute("Surface", "Ceiling")
		weldModel(ceilModel, cw, "Static")

		local pocket = make("Model", { Name = "AirPocket" }, uw)
		local pw = block(pocket, "Pocket_Wall_W", V(WALL_T, 6, 8), at(239, WY + 3, 100), C.DirtWall, M.Ground)
		block(pocket, "Pocket_Wall_E", V(WALL_T, 6, 8), at(253, WY + 3, 100), C.DirtWall, M.Ground)
		block(pocket, "Pocket_Wall_N", V(16, 6, WALL_T), at(246, WY + 3, 95), C.DirtWall, M.Ground)
		block(pocket, "Pocket_Wall_S", V(16, 6, WALL_T), at(246, WY + 3, 105), C.DirtWall, M.Ground)
		local ptop = block(pocket, "Pocket_Top", V(16, WALL_T, 12), at(246, WY + 7, 100), C.DirtCeil, M.Ground)
		ptop:SetAttribute("Surface", "Ceiling")
		for i = 1, 5 do
			block(pocket, "Root_" .. i, V(0.2, 1.5 + rnd(i) * 2, 0.2), at(241 + i * 1.8, WY + 6 - (0.75 + rnd(i)), 97 + rnd(i * 3) * 6), C.WoodDark, M.Wood, { CanCollide = false })
		end
		local airZone = zone(pocket, "AirPocketZone", V(12, 6, 8), at(246, WY + 3, 100))
		tag(airZone, "AirPocket")
		attrs(airZone, { OxygenRefill = true, RefillPerSecond = 30 })
		tag(pocket, "AirPocketModel")
		weldModel(pocket, pw, "Static")
		lantern(uw, "Lantern_AirPocket", V(246, WY + 4.6, 100), 13, 0.5, rgb(170, 220, 200))

		-- реальная вода Terrain + объёмы-маркеры для скриптов кислорода
		local waterFolder = folder("WaterVolumes", uw)
		local function fillWater(name, cx, cz, sx, sz)
			local cf = at(cx, (FY + WY) / 2, cz)
			local size = V(sx, WY - FY, sz)
			Terrain:FillBlock(cf, size, Enum.Material.Water)
			local vol = zone(waterFolder, name, size, cf)
			tag(vol, "WaterVolume")
			attrs(vol, { SurfaceY = WY, FloorY = FY, DrainsOxygen = true })
		end
		fillWater("Water_FloodedHall", 244, 100, 72, 8)
		fillWater("Water_SlopeDown", 212, 84, 8, 24)
		fillWater("Water_SlopeUp", 292, 100, 24, 8)
		fillWater("Water_SecretCrawl", 268, 114, 8, 20)

		-- подводные препятствия
		local obstacles = folder("Obstacles", uw)
		crate(obstacles, "SunkenCrate_1", V(222, FY, 98.2), V(3, 2.4, 3), 20, C.WoodDark)
		crate(obstacles, "SunkenCrate_2", V(264.5, FY, 102.2), V(3, 2.6, 3), -8, C.WoodDark)
		beamBetween(obstacles, "CollapsedBeam_1", V(229, FY, 96.8), V(233, WY - 0.4, 103.4), 0.8, C.WoodDark, M.Wood)
		beamBetween(obstacles, "CollapsedBeam_2", V(256, FY, 103.2), V(259, WY - 0.4, 96.6), 0.8, C.WoodDark, M.Wood)
		beamBetween(obstacles, "CollapsedBeam_3", V(274, FY + 3.5, 96.4), V(277, FY + 3.5, 103.6), 0.8, C.Wood, M.Wood)
		for i = 1, 5 do
			rock(obstacles, "Boulder_" .. i, V(214 + i * 11.5, FY + 0.8, 97.5 + rnd(i * 4) * 5), V(2 + rnd(i) * 1.5, 1.6 + rnd(i + 1), 2 + rnd(i + 2) * 1.5), 1200 + i)
		end
		for i = 1, 8 do
			block(obstacles, "HangingRoot_" .. i, V(0.2, 1.5 + rnd(i * 2) * 2.5, 0.2), at(212 + i * 8 + rnd(i) * 3, WY - 1.2 - rnd(i * 2), 97 + rnd(i * 6) * 6), C.WoodDark, M.Wood, { CanCollide = false })
		end
		local ghost = block(obstacles, "GhostSpawnPoint", V(1, 1, 1), at(236, FY + 4, 100), C.White, M.Neon, { Transparency = 0.7, CanCollide = false, CanQuery = false })
		tag(ghost, "GhostSpawn")
		attrs(ghost, { ScareLink = "Scare_UnderwaterGhost" })

		-- потайной проход: гнилые доски закрывают лаз в южной стене под водой
		local secret = block(uw, "SecretDoor_RottenPlanks", V(CRAWL_W + 0.5, CRAWL_H + 0.3, 0.5), at(268, FY + CRAWL_H / 2, 104.3), rgb(54, 44, 32), M.WoodPlanks)
		tag(secret, "SecretDoor", "Shootable")
		attrs(secret, { Breakable = true, HitsToBreak = 1, LeadsTo = "SecretAltarRoom", HintNote = 3 })

		-- SecretAltarRoom: алтарь и CursedHeart (Концовка 3)
		local ay = -36
		local altar = folder("SecretAltarRoom_Props", uw)
		local altarModel = make("Model", { Name = "Altar" }, altar)
		local base = block(altarModel, "Base", V(6, 2.2, 3.6), at(268, ay + 1.1, 146), C.Stone, M.Slate)
		block(altarModel, "Slab", V(7.2, 0.4, 4.2), at(268, ay + 2.4, 146), C.ConcreteDark, M.Slate)
		block(altarModel, "Idol_L", V(1.4, 5, 1.4), at(262.5, ay + 2.5, 148), C.Stone, M.Slate)
		block(altarModel, "Idol_R", V(1.4, 5, 1.4), at(273.5, ay + 2.5, 148), C.Stone, M.Slate)
		tag(altarModel, "Altar")
		weldModel(altarModel, base, "Prop")

		local heart = make("Model", { Name = "CursedHeart" }, altar)
		local hp = V(268, ay + 4.3, 146)
		local core = block(heart, "HeartCore", V(1.7, 2, 1.4), CFrame.new(hp) * CFrame.Angles(0, 0, math.rad(12)), C.Blood, M.Neon)
		make("SpecialMesh", { Name = "Mesh", MeshType = Enum.MeshType.Sphere, Scale = V(1, 1, 1) }, core)
		cylY(heart, "Artery_1", 0.9, 0.3, CFrame.new(hp + V(-0.3, 1.1, 0)) * CFrame.Angles(0, 0, math.rad(20)), rgb(70, 12, 12), M.SmoothPlastic, { CanCollide = false })
		cylY(heart, "Artery_2", 0.7, 0.25, CFrame.new(hp + V(0.4, 1.05, 0.1)) * CFrame.Angles(0, 0, math.rad(-25)), rgb(70, 12, 12), M.SmoothPlastic, { CanCollide = false })
		local hitbox = block(heart, "Hitbox", V(2.6, 3, 2.4), CFrame.new(hp), C.Red, M.ForceField, { Transparency = 1, CanCollide = false })
		light(core, "PointLight", rgb(255, 40, 30), 16, 1.2)
		make("ParticleEmitter", { Name = "BloodMist", Rate = 8, Lifetime = NumberRange.new(1.5, 3), Speed = NumberRange.new(0.2, 0.8), Size = NumberSequence.new(0.6, 1.6), Transparency = NumberSequence.new(0.4, 1), Color = ColorSequence.new(rgb(120, 10, 10), rgb(20, 0, 0)), SpreadAngle = Vector2.new(180, 180) }, core)
		tag(heart, "CursedHeart", "QuestTarget", "Shootable")
		tag(hitbox, "ShootableHitbox")
		attrs(heart, { RequiresNotes = 3, Destroyed = false, EndingLink = 3, PulsePeriod = 1.1, InvulnerableWithoutNotes = true })
		weldModel(heart, core, "Prop")
		for i, c in ipairs({ { 259, 131 }, { 277, 131 }, { 277, 149 }, { 259, 149 } }) do
			beamBetween(altar, "HeartChain_" .. i, hp + V(0, 0.4, 0), V(c[1], ay + 7.8, c[2]), 0.14, C.MetalDark, M.CorrodedMetal, { CanCollide = false })
		end
		cylY(altar, "RitualCircle_Outer", 0.05, 13, at(268, ay + 0.03, 140), C.Blood, M.SmoothPlastic, { CanCollide = false })
		cylY(altar, "RitualCircle_Inner", 0.06, 10.5, at(268, ay + 0.035, 140), C.ConcreteDark, M.Slate, { CanCollide = false })
		for i = 1, 6 do
			local a = i / 6 * math.pi * 2
			local cx, cz = 268 + math.cos(a) * 6, 140 + math.sin(a) * 6
			cylY(altar, "Candle_" .. i, 0.9, 0.3, at(cx, ay + 0.45, cz), C.Bone, M.SmoothPlastic, { CanCollide = false })
			local flame = ball(altar, "CandleFlame_" .. i, 0.3, at(cx, ay + 1.05, cz), rgb(255, 170, 70), M.Neon, { CanCollide = false })
			light(flame, "PointLight", rgb(255, 150, 70), 7, 0.7)
			tag(flame, "TunnelLamp")
			attrs(flame, { Flicker = true, BaseBrightness = 0.7 })
		end
		for i = 1, 5 do
			ball(altar, "Skull_" .. i, 1, at(263 + i * 1.7, ay + 3.1, 147.3), C.Bone, M.SmoothPlastic, { CanCollide = false })
		end
		local inscription = block(altar, "Inscription", V(12, 2.4, 0.2), at(268, ay + 6, 149.85), C.ConcreteDark, M.Slate, { CanCollide = false })
		surfaceText(inscription, Enum.NormalId.Front, "ТРИ ЗАПИСКИ — ТРИ УДАРА. ЗАТЕМ СТРЕЛЯЙ.", { TextColor3 = C.Blood, PixelsPerStud = 24, Font = Enum.Font.PermanentMarker })
		tag(NODES.FloodedHall.model, "FloodedHall")
		attrs(NODES.FloodedHall.model, { RoomTitle = "Затопленный зал", WaterSurfaceY = WY, HasAirPocket = true })
		local altarNode = NODES.SecretAltarRoom
		tag(altarNode.model, "SecretAltarRoom")
		attrs(altarNode.model, { RoomTitle = "Тайный алтарь", QuestItems = "CursedHeart", Hidden = true })
	end

	---------------------------------------------------------------------------
	-- 10. ФИНАЛЬНАЯ РАЗВИЛКА, Exit_True / Exit_False, Map_Extraction, засада
	---------------------------------------------------------------------------
	do
		local exits = MapTunnels.Exits
		local y = TUNNEL_Y

		-- обманные указатели на развилке (правду показывает только старая карта)
		local signFalse = block(exits, "ForkSign_Bait", V(3.2, 1.6, 0.2), at(326.4, y + 4.6, 103.9), C.WoodPale, M.WoodPlanks, { CanCollide = false })
		surfaceText(signFalse, Enum.NormalId.Front, "LOI RA ↓\nВЫХОД", { TextColor3 = C.Black, PixelsPerStud = 30 })
		local signTrue = block(exits, "ForkSign_Warning", V(0.2, 1.6, 3.2), at(333.9, y + 4.6, 96.2), C.WoodDark, M.WoodPlanks, { CanCollide = false })
		surfaceText(signTrue, Enum.NormalId.Left, "✖ CAM VAO\nНЕ ВХОДИТЬ", { TextColor3 = C.Blood, PixelsPerStud = 30, Font = Enum.Font.PermanentMarker })
		tag(signFalse, "ForkSign")
		tag(signTrue, "ForkSign")
		attrs(NODES.J11_FinalFork.model, { RoomTitle = "Финальная развилка", TrueExit = "East", FalseExit = "South" })
		tag(NODES.J11_FinalFork.model, "FinalFork")

		local exitTrue = zone(exits, "Exit_True", V(8, 6, 8), at(378, 3, 100))
		tag(exitTrue, "ExitTrigger")
		attrs(exitTrue, { ExitType = "True", EndingIds = "1,4", LeadsTo = "Map_Extraction", ShownOnOldMap = true })
		local exitFalse = zone(exits, "Exit_False", V(8, 6, 8), at(330, 3, 148))
		tag(exitFalse, "ExitTrigger")
		attrs(exitFalse, { ExitType = "False", EndingIds = "5", LeadsTo = "AmbushClearing", ScareSound = "Scare_Ending5Stinger" })
		lantern(exits, "BaitLantern", V(330, -9, 145.6), 20, 1.1)
		block(exits, "Exit_True_LeafCover", V(8.6, 0.2, 8.6), at(378, 0.1, 100), C.LeafDark, M.LeafyGrass, { CanCollide = false, Transparency = 0.15 })

		-- Map_Extraction: поляна эвакуации ---------------------------------------
		local map = folder("Map_Extraction", Workspace)
		attrs(map, { MapRole = "Extraction" })
		buildGroundWithHole(map, "Ground", 424, 100, 100, 100, 4, 378, 100, 8, C.Grass, M.Grass)
		jungleRing(folder("Jungle", map), 428, 100, 45, 24, 2000, { 378, 100, 12 })
		local zoneAll = zone(map, "ExtractionZone", V(100, 30, 100), at(424, 15, 100))
		tag(zoneAll, "ExtractionZone")

		local lz = cylY(map, "LandingZone", 0.1, 30, at(438, 0.05, 100), C.Sand, M.Sand, { CanCollide = false })
		tag(lz, "LandingZone")

		-- рация для вызова вертолёта (Концовка 1)
		crate(map, "RadioCrate", V(392, 0, 86), V(3.4, 2.4, 3), 12, C.Olive)
		local radio = make("Model", { Name = "ExtractionRadio" }, map)
		local rcf = at(392, 2.4, 86) * yaw(12)
		local rbody = block(radio, "Body", V(2.4, 1.8, 1.2), rcf * at(0, 0.9, 0), C.OliveDark, M.Metal)
		block(radio, "Handset", V(0.4, 0.4, 1.4), rcf * at(0.6, 1.95, 0), C.Black, M.SmoothPlastic, { CanCollide = false })
		cylY(radio, "Antenna", 5, 0.1, rcf * at(-0.9, 4.3, 0), C.Metal, M.Metal, { CanCollide = false })
		local rled = block(radio, "SignalLED", V(0.2, 0.2, 0.06), rcf * at(-0.6, 1.3, -0.62), C.Green, M.Neon, { CanCollide = false })
		light(rled, "PointLight", C.Green, 5, 0.8)
		prompt(rbody, "Вызвать эвакуацию", "Рация PRC-25", 3, 9)
		tag(radio, "ExtractionRadio", "QuestTarget")
		attrs(radio, { RequiresItem = "Intel_Documents", EndingLink = 1, HelicopterETA = 30, Called = false })
		weldModel(radio, rbody, "Prop")

		-- дымовая зона
		local smoke = cylY(map, "SmokeZone", 0.2, 9, at(412, 0.1, 118), C.Purple, M.Neon, { Transparency = 0.6, CanCollide = false })
		make("ParticleEmitter", { Name = "SignalSmoke", Enabled = false, Rate = 30, Lifetime = NumberRange.new(4, 7), Speed = NumberRange.new(3, 6), Size = NumberSequence.new(2, 9), Transparency = NumberSequence.new(0.3, 1), Color = ColorSequence.new(rgb(170, 80, 200), rgb(90, 60, 110)), SpreadAngle = Vector2.new(14, 14) }, smoke)
		cylY(map, "SmokeGrenade", 0.8, 0.4, at(412, 0.4, 118), C.OliveDark, M.Metal, { CanCollide = false })
		tag(smoke, "SmokeZone")
		attrs(smoke, { Active = false, Color = "Purple" })

		-- вертолёт-плейсхолдер (UH-1). Локальная ось -Z — нос.
		local heli = make("Model", { Name = "Helicopter_UH1" }, map)
		local hc = at(438, 0, 100) * yaw(-90)
		local cabinFloor = block(heli, "CabinFloor", V(6, 0.5, 12), hc * at(0, 2.5, 0), C.OliveDark, M.Metal)
		block(heli, "CabinRoof", V(6, 0.5, 12), hc * at(0, 7.4, 0), C.Olive, M.Metal)
		block(heli, "CabinBack", V(6, 4.4, 0.5), hc * at(0, 4.95, 5.75), C.Olive, M.Metal)
		for i, s in ipairs(LEGS) do
			block(heli, "CabinPost_" .. i, V(0.5, 4.4, 0.5), hc * at(s[1] * 2.75, 4.95, s[2] * 2.2 - 1.6), C.Olive, M.Metal)
		end
		block(heli, "Nose", V(5.4, 2.6, 4), hc * at(0, 3.5, -7.6), C.Olive, M.Metal)
		block(heli, "Cockpit_Glass", V(5.2, 2.6, 3.4), hc * at(0, 6, -7.3), rgb(120, 150, 150), M.Glass, { Transparency = 0.5 })
		wedge(heli, "Nose_Tip", V(5.4, 2.6, 2.4), hc * at(0, 3.5, -10.8), C.OliveDark, M.Metal)
		block(heli, "TailBoom", V(1.6, 1.6, 15), hc * at(0, 6.2, 13.4), C.Olive, M.Metal)
		block(heli, "TailFin", V(0.4, 5, 3), hc * at(0, 8.6, 19.6), C.OliveDark, M.Metal)
		local tailRotor = block(heli, "TailRotor", V(0.2, 5.4, 0.6), hc * at(0.5, 9.4, 20), C.Black, M.Metal, { CanCollide = false })
		cylY(heli, "Mast", 2, 0.7, hc * at(0, 8.6, 0), C.MetalDark, M.Metal)
		local rotor = block(heli, "MainRotor", V(42, 0.2, 1.6), hc * at(0, 9.7, 0), C.Black, M.Metal, { CanCollide = false })
		for _, sx in ipairs({ -1, 1 }) do
			block(heli, "Skid", V(0.4, 0.4, 13), hc * at(sx * 3.1, 0.3, 0), C.MetalDark, M.Metal)
			block(heli, "SkidStrut", V(0.3, 2, 0.3), hc * at(sx * 3.1, 1.3, -3.2), C.MetalDark, M.Metal)
			block(heli, "SkidStrut", V(0.3, 2, 0.3), hc * at(sx * 3.1, 1.3, 3.2), C.MetalDark, M.Metal)
			block(heli, "DoorGunMount", V(0.3, 1.6, 0.3), hc * at(sx * 3.1, 3.5, 0.6), C.MetalDark, M.Metal)
		end
		for i, p in ipairs({ { -1.5, -4.6 }, { 1.5, -4.6 }, { -1.6, 0 }, { 1.6, 0 }, { -1.6, 3.2 }, { 1.6, 3.2 } }) do
			local seat = rawPart("Seat", heli, "Seat_" .. i, V(2, 0.6, 2), hc * at(p[1], 3.05, p[2]), C.Cloth, M.Fabric)
			tag(seat, "HeliSeat")
			attrs(seat, { IsPilotSeat = i <= 2 })
		end
		local leave = block(heli, "LeaveNowButton", V(0.9, 0.9, 0.4), hc * at(0, 4.9, -5.4), C.Red, M.Neon)
		prompt(leave, "Улететь немедленно", "Бросить напарников", 3, 7)
		tag(leave, "BetrayalButton", "QuestTarget")
		attrs(leave, { EndingLink = 4, RequiresTeammatesBelow = true })
		local board = zone(heli, "BoardZone", V(12, 7, 16), hc * at(0, 4.5, 0))
		tag(board, "HeliBoardZone")
		attrs(board, { Capacity = 4, EndingLink = 1 })
		local landing = block(heli, "LandingLight", V(0.8, 0.3, 0.8), hc * at(0, 2.1, -7), rgb(255, 244, 214), M.Neon, { CanCollide = false })
		light(landing, "SpotLight", rgb(255, 240, 210), 40, 2, { Face = Enum.NormalId.Bottom, Angle = 70 })
		tag(rotor, "MainRotor")
		tag(tailRotor, "TailRotor")
		attrs(rotor, { SpinSpeed = 14 })
		tag(heli, "Helicopter")
		attrs(heli, { State = "Hidden", ArrivalTime = 30, Capacity = 4 })
		weldModel(heli, cabinFloor, "Prop", { [rotor] = true, [tailRotor] = true })

		crate(map, "SupplyCrate_1", V(404, 0, 80), V(4, 3, 4), -15)
		crate(map, "SupplyCrate_2", V(409, 0, 78), V(3, 2.2, 3), 25, C.Olive)
		barrel(map, "FuelBarrel", V(400, 0, 122), C.Rust)
		local flare = ball(map, "SignalFlare", 0.6, at(424, 0.4, 84), rgb(255, 60, 40), M.Neon, { CanCollide = false })
		light(flare, "PointLight", rgb(255, 70, 50), 20, 1.3)
		tag(flare, "TunnelLamp")
		attrs(flare, { Flicker = true, BaseBrightness = 1.3 })

		-- засада у ложного выхода (Концовка 5) ------------------------------------
		local surface = Workspace:FindFirstChild("Map_Surface")
		local amb = folder("AmbushClearing", surface)
		buildGroundWithHole(amb, "Ground", 330, 160, 46, 46, 4, 330, 148, 8, C.Grass, M.Grass)
		for i = 1, 14 do
			local a = i / 14 * math.pi * 2
			local px, pz = 330 + math.cos(a) * 20, 161 + math.sin(a) * 20
			bamboo(amb, "BambooWall_" .. i, V(px, 0, pz), 3000 + i * 13)
		end
		enemySpawn(amb, "AmbushSpawn_1", V(318, 0.15, 166), "NPC_Vietcong", { Ambush = true, EndingLink = 5 })
		enemySpawn(amb, "AmbushSpawn_2", V(342, 0.15, 166), "NPC_Vietcong", { Ambush = true, EndingLink = 5 })
		enemySpawn(amb, "AmbushSpawn_3", V(330, 0.15, 174), "NPC_Vietcong", { Ambush = true, EndingLink = 5 })
		enemySpawn(amb, "AmbushSpawn_4", V(322, 0.15, 156), "NPC_Vietcong", { Ambush = true, EndingLink = 5 })
		local ambushZone = zone(amb, "Ending5_AmbushZone", V(44, 14, 44), at(330, 7, 160))
		tag(ambushZone, "AmbushZone")
		attrs(ambushZone, { EndingLink = 5, ScareSound = "Scare_Ending5Stinger" })
		local flood = block(amb, "AmbushFloodlight", V(1.6, 1.6, 0.6), CFrame.lookAt(V(330, 9, 178), V(330, 1, 150)), rgb(255, 244, 214), M.Neon)
		light(flood, "SpotLight", rgb(255, 244, 220), 50, 4, { Face = Enum.NormalId.Front, Angle = 50, Enabled = false })
		block(amb, "AmbushFloodlight_Pole", V(0.5, 9, 0.5), at(330, 4.5, 178.6), C.WoodDark, M.Wood)
		tag(flood, "AmbushLight")
		tag(amb, "AmbushClearing")
	end

	---------------------------------------------------------------------------
	-- 11. WORKSPACE / Traps — 2 ямы Пунджи, 2 растяжки, 2 люка-засады
	---------------------------------------------------------------------------
	do
		local traps = folder("Traps", Workspace)
		for _, t in ipairs(TRAP_PLAN) do
			buildTrap(traps, t.kind, t.name, t.pos, t.axis)
		end
		attrs(traps, { Count = #TRAP_PLAN })
	end

	---------------------------------------------------------------------------
	-- 12. WORKSPACE / ScareTriggers — 5 видов пугалок
	---------------------------------------------------------------------------
	do
		local scares = folder("ScareTriggers", Workspace)
		local y = TUNNEL_Y
		local function scareBox(id, name, size, cf, color, values)
			local p = block(scares, name, size, cf, color, M.ForceField, { Transparency = 0.7, CanCollide = false, CanQuery = false, CastShadow = false })
			tag(p, "ScareTrigger")
			attrs(p, { ScareId = id, ScareType = name, Enabled = true })
			attrs(p, values)
			return p
		end

		-- 1. Атака / появление монстра (вход в комнату пыток)
		scareBox(1, "Scare_MonsterJumpscare", V(22, 6, 8), at(70, y + 3, 83), rgb(200, 40, 40), {
			Cooldown = 120, OneShot = false, Chance = 0.6, Sound = "Scare_1_MonsterJumpscare", Animation = "Monster_Jumpscare",
			CamAnchor = "JumpscareCamAnchor", SpawnPoint = "Monster_Spawn_Torture",
			Description = "Монстр бросается в камеру: камера игрока привязывается к JumpscareCamAnchor",
		})

		-- 2. Галлюцинация: силуэт в конце длинного тёмного коридора + шёпот
		scareBox(2, "Scare_Hallucination", V(6, 6, 6), at(172, y + 3, 0), rgb(150, 80, 200), {
			Cooldown = 90, OneShot = false, Sound = "Scare_2_Hallucination", Whisper = "Amb_Whisper", VanishOnFlashlight = true, Figure = "HallucinationFigure",
			Description = "Силуэт стоит в конце коридора и исчезает, когда на него попадает луч фонаря",
		})
		local figure = make("Model", { Name = "HallucinationFigure" }, scares)
		local fb = block(figure, "Body", V(1.7, 4.2, 0.8), at(203, y + 2.1, 0), C.Black, M.SmoothPlastic, { Transparency = 0.3, CanCollide = false })
		ball(figure, "Head", 1.3, at(203, y + 4.9, 0), C.Black, M.SmoothPlastic, { Transparency = 0.3, CanCollide = false })
		block(figure, "Arm_L", V(0.5, 3.4, 0.5), at(203, y + 2.6, -1.15), C.Black, M.SmoothPlastic, { Transparency = 0.3, CanCollide = false })
		block(figure, "Arm_R", V(0.5, 3.4, 0.5), at(203, y + 2.6, 1.15), C.Black, M.SmoothPlastic, { Transparency = 0.3, CanCollide = false })
		tag(figure, "HallucinationFigure")
		attrs(figure, { VanishOnFlashlight = true, VisibleByDefault = false })
		weldModel(figure, fb, "Prop")

		-- 3. Резкая засада вьетнамца у угла
		scareBox(3, "Scare_VietcongAmbush", V(8, 6, 8), at(160, y + 3, -40), rgb(220, 140, 40), {
			Cooldown = 0, OneShot = true, Sound = "Scare_3_VietcongAmbush", Shout = "VC_Shout_1", SpawnPoint = "Scare3_AmbushSpawn",
			Description = "Вьетнамец выскакивает из-за угла южного коридора с криком",
		})
		enemySpawn(scares, "Scare3_AmbushSpawn", V(160, y + 0.15, -30), "NPC_Vietcong", { Ambush = true, Active = false })

		-- 4. Призрак под водой (только при кислороде < 30%)
		scareBox(4, "Scare_UnderwaterGhost", V(20, 7, 7), at(232, FLOOD_Y + 4, 100), rgb(60, 160, 200), {
			Cooldown = 60, OneShot = false, OxygenThreshold = 0.3, Sound = "Scare_4_UnderwaterGhost", GhostSpawn = "GhostSpawnPoint",
			Description = "Бледное лицо всплывает из мути перед игроком, когда кислорода меньше 30%",
		})

		-- 5. Мерцание фонариков и ложные шаги позади
		scareBox(5, "Scare_LightsFlicker", V(6, 6, 10), at(114, y + 3, 17), rgb(230, 220, 90), {
			Cooldown = 75, OneShot = false, Sound = "Scare_5_LightsFlicker", FlickerDuration = 3.5, FalseFootsteps = "Scare_FalseFootsteps", Emitter = "FalseFootstepsEmitter",
			Description = "Фонари всей команды мерцают 3.5 сек, позади слышны шаги",
		})
		local emitter = zone(scares, "FalseFootstepsEmitter", V(2, 2, 2), at(114, y + 1, 1))
		tag(emitter, "ScareSoundEmitter")
		attrs(emitter, { Sound = "Scare_FalseFootsteps" })
	end

	---------------------------------------------------------------------------
	-- 13. WORKSPACE / Waypoints — граф патруля и точки появления врагов
	---------------------------------------------------------------------------
	do
		local wps = folder("Waypoints", Workspace)
		local patrol = folder("Patrol", wps)
		local spawnsFolder = folder("EnemySpawns", wps)
		local y = TUNNEL_Y
		for index, n in ipairs(NODE_ORDER) do
			local underwater = n.name == "FloodedHall"
			local wp = ball(patrol, "WP_" .. n.name, 1.2, at(n.c.X, n.c.Y + 1.5, n.c.Z), underwater and rgb(60, 160, 220) or C.Yellow, M.Neon, { Transparency = 0.5, CanCollide = false, CanQuery = false, CastShadow = false })
			tag(wp, "PatrolWaypoint")
			attrs(wp, { Index = index, Node = n.name, Links = table.concat(n.links, ","), Underwater = underwater, IsRoom = n.kind == "Room" })
		end
		enemySpawn(spawnsFolder, "VC_Spawn_HQ", V(108, y + 0.15, 39), "NPC_Vietcong", { PatrolStart = "Room_HQ" })
		enemySpawn(spawnsFolder, "VC_Spawn_Storage", V(124, y + 0.15, -44), "NPC_Vietcong", { PatrolStart = "Room_Storage" })
		enemySpawn(spawnsFolder, "VC_Spawn_J9", V(160, y + 0.15, 44), "NPC_Vietcong", { PatrolStart = "J9_SouthCorner" })
		enemySpawn(spawnsFolder, "VC_Spawn_J7", V(212, y + 0.15, -1), "NPC_Vietcong", { PatrolStart = "J7_DeepJunction" })
		enemySpawn(spawnsFolder, "Monster_Spawn_DeepLair", V(273, y + 0.15, 11), "Monster_TunnelHorror", { Rare = true, SpawnChance = 0.18 })
		enemySpawn(spawnsFolder, "Monster_Spawn_Torture", V(70, y + 0.15, 99), "Monster_TunnelHorror", { Rare = true, ScareLink = "Scare_MonsterJumpscare" })
		enemySpawn(spawnsFolder, "Monster_Spawn_EscapeRun", V(330, y + 0.15, 40), "Monster_TunnelHorror", { Rare = true, OnlyAfterC4 = true })
	end

	---------------------------------------------------------------------------
	-- 14. REPLICATEDSTORAGE / Assets — метки на стенах, инструменты, подборы
	--     (шаблоны стоят в ряд у точки STAGE — позиция в хранилище не важна)
	---------------------------------------------------------------------------
	local STAGE = V(-178, 0, -62)
	local INK = rgb(62, 40, 24)
	local MAP_BOUNDS = { X0 = 14, X1 = 396, Z0 = -106, Z1 = 162 }

	-- drawTunnelMap: рисует схему туннелей из Frame'ов по реальным координатам графа.
	-- Используется и в SurfaceGui инструмента OldPaperMap, и в HUD (OldMapOverlay).
	local function drawTunnelMap(parent)
		local W, H = MAP_BOUNDS.X1 - MAP_BOUNDS.X0, MAP_BOUNDS.Z1 - MAP_BOUNDS.Z0
		local function u(x)
			return (x - MAP_BOUNDS.X0) / W
		end
		local function v(z)
			return (z - MAP_BOUNDS.Z0) / H
		end
		local root = make("Frame", { Name = "TunnelScheme", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, BorderSizePixel = 0 }, parent)

		for _, c in ipairs(CORRIDORS) do
			local x0, x1 = math.min(c.a.X, c.b.X), math.max(c.a.X, c.b.X)
			local z0, z1 = math.min(c.a.Z, c.b.Z), math.max(c.a.Z, c.b.Z)
			local th = c.crawl and 2.4 or 4.6
			local pos, size
			if (x1 - x0) > (z1 - z0) then
				pos, size = UDim2.fromScale(u(x0), v(c.a.Z - th / 2)), UDim2.fromScale((x1 - x0) / W, th / H)
			else
				pos, size = UDim2.fromScale(u(c.a.X - th / 2), v(z0)), UDim2.fromScale(th / W, (z1 - z0) / H)
			end
			local line = make("Frame", {
				Name = "Line_" .. c.name, Position = pos, Size = size, BorderSizePixel = 0,
				BackgroundColor3 = c.flooded and rgb(58, 86, 100) or INK,
				BackgroundTransparency = c.crawl and 0.4 or 0.15,
				Visible = not (c.hidden and c.flooded), -- потайной лаз к алтарю на карте не показан
			}, root)
			attrs(line, { Crawl = c.crawl, Flooded = c.flooded, Hidden = c.hidden })
		end

		for _, n in ipairs(NODE_ORDER) do
			local isRoom = n.kind == "Room"
			local box = make("Frame", {
				Name = "Node_" .. n.name,
				Position = UDim2.fromScale(u(n.c.X - n.sx / 2 - 1), v(n.c.Z - n.sz / 2 - 1)),
				Size = UDim2.fromScale((n.sx + 2) / W, (n.sz + 2) / H),
				BackgroundColor3 = isRoom and C.PaperOld or INK,
				BackgroundTransparency = isRoom and 0.25 or 0.1,
				BorderSizePixel = 0,
				Visible = n.name ~= "SecretAltarRoom",
			}, root)
			if isRoom then
				make("UIStroke", { Color = INK, Thickness = 2 }, box)
			end
		end

		local function mark(name, x, z, text, size, color)
			return make("TextLabel", {
				Name = name, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(u(x), v(z)), Size = UDim2.fromScale(size, size * 0.5),
				BackgroundTransparency = 1, Text = text, TextColor3 = color or INK, TextScaled = true, Font = Enum.Font.PermanentMarker,
			}, root)
		end
		mark("Label_HQ", 114, 44, "ШТАБ", 0.07)
		mark("Label_Storage", 118, -40, "СКЛАД", 0.07)
		mark("Label_Medbay", 160, -84, "ЛАЗАРЕТ", 0.06)
		mark("Label_Torture", 70, 90, "? ? ?", 0.05, C.Blood)
		mark("Label_Deep", 262, 0, "ОПОРА", 0.07)
		mark("Label_Water", 244, 114, "~ ВОДА ~", 0.11, rgb(50, 80, 96))
		for i, t in ipairs(TRAP_PLAN) do
			local s = mark("Danger_" .. i, t.pos.X + 7, t.pos.Z - 6, t.kind == "Tripwire" and "✖" or "☠", 0.075, C.Blood)
			attrs(s, { TrapName = t.name })
		end
		local here = mark("YouAreHere", 58, -20, "● ВЫ ЗДЕСЬ", 0.13, C.Red)
		attrs(here, { TracksPlayer = true, EnglishText = "YOU ARE HERE" })
		tag(here, "MapYouAreHere")
		local ring = make("Frame", { Name = "ExitTrue_Ring", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(u(378), v(100)), Size = UDim2.fromScale(0.07, 0.1), BackgroundTransparency = 1, BorderSizePixel = 0 }, root)
		make("UICorner", { CornerRadius = UDim.new(1, 0) }, ring)
		make("UIStroke", { Color = rgb(30, 96, 44), Thickness = 3 }, ring)
		mark("ExitTrue_Mark", 372, 82, "ВЫХОД ✔", 0.11, rgb(30, 96, 44))
		mark("ExitFalse_Mark", 356, 150, "✖ ЛОВУШКА", 0.1, C.Blood)
		mark("Compass", 40, 140, "С ↑", 0.08)
		mark("Title", 290, -90, "SO DO DIA DAO — CU CHI", 0.36)
		for i, s in ipairs({ { 0.22, 0.7, 0.16 }, { 0.72, 0.18, 0.12 }, { 0.55, 0.82, 0.09 } }) do
			local stain = make("Frame", { Name = "Stain_" .. i, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(s[1], s[2]), Size = UDim2.fromScale(s[3], s[3] * 1.3), BackgroundColor3 = rgb(110, 76, 40), BackgroundTransparency = 0.82, BorderSizePixel = 0 }, root)
			make("UICorner", { CornerRadius = UDim.new(1, 0) }, stain)
		end
		make("Frame", { Name = "Fold_V", Position = UDim2.fromScale(0.5, 0), Size = UDim2.new(0, 2, 1, 0), BackgroundColor3 = rgb(96, 70, 40), BackgroundTransparency = 0.6, BorderSizePixel = 0 }, root)
		make("Frame", { Name = "Fold_H", Position = UDim2.fromScale(0, 0.5), Size = UDim2.new(1, 0, 0, 2), BackgroundColor3 = rgb(96, 70, 40), BackgroundTransparency = 0.6, BorderSizePixel = 0 }, root)
		return root
	end

	do
		-- 14.1 WallMarks -----------------------------------------------------------
		local wallMarks = folder("WallMarks", Assets)
		local function buildMark(name, markType, symbol, color, pos)
			local p = block(wallMarks, name, V(2.4, 2.4, 0.05), CFrame.new(pos), C.White, M.SmoothPlastic, { Transparency = 1, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false })
			local gui = make("SurfaceGui", { Name = "MarkGui", Face = Enum.NormalId.Front, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, PixelsPerStud = 50, LightInfluence = 1 }, p)
			make("TextLabel", { Name = "Symbol", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Text = symbol, TextColor3 = color, TextTransparency = 0.1, TextScaled = true, Font = Enum.Font.PermanentMarker }, gui)
			make("ImageLabel", { Name = "Icon", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Image = "", ImageColor3 = color, Visible = false }, gui)
			tag(p, "WallMark")
			attrs(p, { MarkType = markType, OwnerUserId = 0, IsTemplate = true })
			return p
		end
		buildMark("WallMarkTemplate", "Arrow", "➔", C.White, STAGE + V(15, 3.5, 0))
		buildMark("WallMark_Cross", "Cross", "✖", C.Red, STAGE + V(18, 3.5, 0))
		buildMark("WallMark_Skull", "Skull", "☠", C.White, STAGE + V(21, 3.5, 0))
		buildMark("WallMark_Safe", "Safe", "✔", C.Green, STAGE + V(24, 3.5, 0))
		buildMark("WallMark_Exit", "Exit", "EXIT", C.Yellow, STAGE + V(27, 3.5, 0))

		local util = make("ModuleScript", { Name = "WallMarkUtil" }, wallMarks)
		util.Source = [==[
-- WallMarkUtil — постановка метки ровно по нормали поверхности (после Raycast).
local WallMarkUtil = {}

-- CFrame плашки: грань Front (-Z) смотрит ОТ стены, плашка отодвинута на offset.
function WallMarkUtil.GetMarkCFrame(hitPosition, hitNormal, offset)
	offset = offset or 0.03
	local pos = hitPosition + hitNormal * offset
	local up = Vector3.new(0, 1, 0)
	if math.abs(hitNormal.Y) > 0.95 then
		up = Vector3.new(0, 0, -1) -- пол / потолок
	end
	return CFrame.lookAt(pos, pos + hitNormal, up)
end

-- Сервер: клонирует шаблон, ставит по результату Raycast и возвращает метку.
function WallMarkUtil.PlaceMark(template, raycastResult, markType, symbol, parent, ownerUserId)
	local mark = template:Clone()
	mark.Name = "WallMark_" .. markType
	mark.CFrame = WallMarkUtil.GetMarkCFrame(raycastResult.Position, raycastResult.Normal)
	mark:SetAttribute("MarkType", markType)
	mark:SetAttribute("OwnerUserId", ownerUserId or 0)
	mark:SetAttribute("IsTemplate", false)
	mark.MarkGui.Symbol.Text = symbol
	mark.Parent = parent
	return mark
end

return WallMarkUtil
]==]

		-- 14.2 Tools ---------------------------------------------------------------
		local tools = folder("Tools", Assets)
		local function toolPart(tool, name, size, cf, color, material)
			return block(tool, name, size, cf, color, material, { CanCollide = false, Massless = true })
		end

		-- Pistol: старый M1911, ровно 7 патронов
		do
			local tool = make("Tool", { Name = "Pistol", RequiresHandle = true, CanBeDropped = false, ToolTip = "Старый пистолет — 7 патронов", Grip = CFrame.new(0, -0.1, 0.1) }, tools)
			local cf = CFrame.new(STAGE + V(0, 3.5, 0))
			local handle = block(tool, "Handle", V(0.32, 1, 0.48), cf * at(0, -0.4, 0.3) * CFrame.Angles(math.rad(-10), 0, 0), C.MetalDark, M.Metal)
			toolPart(tool, "GripPanel_L", V(0.05, 0.8, 0.4), handle.CFrame * at(-0.18, 0, 0), C.WoodDark, M.Wood)
			toolPart(tool, "GripPanel_R", V(0.05, 0.8, 0.4), handle.CFrame * at(0.18, 0, 0), C.WoodDark, M.Wood)
			toolPart(tool, "Frame", V(0.3, 0.3, 1.5), cf * at(0, 0.2, -0.2), C.MetalDark, M.Metal)
			toolPart(tool, "Slide", V(0.34, 0.34, 1.7), cf * at(0, 0.5, -0.2), C.Metal, M.Metal)
			cylZ(tool, "Barrel", 0.5, 0.2, cf * at(0, 0.48, -1.2), C.Black, M.Metal, { CanCollide = false, Massless = true })
			toolPart(tool, "FrontSight", V(0.06, 0.1, 0.12), cf * at(0, 0.72, -0.95), C.Black, M.Metal)
			toolPart(tool, "RearSight", V(0.22, 0.1, 0.1), cf * at(0, 0.72, 0.55), C.Black, M.Metal)
			toolPart(tool, "Hammer", V(0.1, 0.22, 0.14), cf * at(0, 0.62, 0.72), C.MetalDark, M.Metal)
			toolPart(tool, "Trigger", V(0.06, 0.22, 0.08), cf * at(0, -0.02, -0.2), C.Black, M.Metal)
			toolPart(tool, "TriggerGuard", V(0.08, 0.06, 0.5), cf * at(0, -0.16, -0.28), C.MetalDark, M.Metal)
			toolPart(tool, "TriggerGuard_Front", V(0.08, 0.22, 0.06), cf * at(0, -0.05, -0.5), C.MetalDark, M.Metal)
			toolPart(tool, "MagazineBase", V(0.3, 0.08, 0.52), handle.CFrame * at(0, -0.54, 0), C.Black, M.Metal)
			local muzzle = make("Attachment", { Name = "MuzzleAttachment", CFrame = handle.CFrame:Inverse() * (cf * at(0, 0.48, -1.5)) }, handle)
			make("PointLight", { Name = "MuzzleFlashLight", Enabled = false, Color = rgb(255, 200, 120), Range = 12, Brightness = 6 }, muzzle)
			make("ParticleEmitter", { Name = "MuzzleFlash", Enabled = false, Rate = 0, Lifetime = NumberRange.new(0.04, 0.09), Speed = NumberRange.new(8, 14), Size = NumberSequence.new(0.7, 0.1), Color = ColorSequence.new(rgb(255, 230, 150), rgb(255, 120, 40)), LightEmission = 1, SpreadAngle = Vector2.new(18, 18) }, muzzle)
			make("ParticleEmitter", { Name = "MuzzleSmoke", Enabled = false, Rate = 0, Lifetime = NumberRange.new(0.6, 1.2), Speed = NumberRange.new(1, 3), Size = NumberSequence.new(0.3, 1.4), Transparency = NumberSequence.new(0.5, 1), Color = ColorSequence.new(rgb(160, 160, 160)), SpreadAngle = Vector2.new(25, 25) }, muzzle)
			attrs(tool, { Ammo = 7, MaxAmmo = 7, Damage = 50, FireCooldown = 0.45, Range = 180, FireSound = "Pistol_Fire", EmptySound = "Pistol_EmptyClick" })
			tag(tool, "Tool_Pistol", "StarterGear")
			weldModel(tool, handle, "Dynamic")
		end

		-- Flashlight: быстро садится, мерцает перед разрядом
		do
			local tool = make("Tool", { Name = "Flashlight", RequiresHandle = true, CanBeDropped = false, ToolTip = "Фонарик — батарея садится быстро" }, tools)
			local cf = CFrame.new(STAGE + V(3.5, 3.5, 0))
			local handle = block(tool, "Handle", V(0.3, 0.3, 1.4), cf, C.Black, M.Metal)
			cylZ(tool, "Body", 1.6, 0.5, cf, C.OliveDark, M.Metal, { CanCollide = false, Massless = true })
			cylZ(tool, "Head", 0.5, 0.8, cf * at(0, 0, -1), C.Olive, M.Metal, { CanCollide = false, Massless = true })
			cylZ(tool, "Lens", 0.06, 0.66, cf * at(0, 0, -1.27), rgb(240, 236, 200), M.Glass, { CanCollide = false, Massless = true, Transparency = 0.2 })
			cylZ(tool, "TailCap", 0.15, 0.54, cf * at(0, 0, 0.86), C.MetalDark, M.Metal, { CanCollide = false, Massless = true })
			toolPart(tool, "Button", V(0.14, 0.08, 0.26), cf * at(0, 0.27, -0.3), C.Red, M.SmoothPlastic)
			local emitter = block(tool, "LightEmitter", V(0.2, 0.2, 0.2), cf * at(0, 0, -1.3), C.White, M.SmoothPlastic, { Transparency = 1, CanCollide = false, Massless = true })
			make("SpotLight", { Name = "Beam", Enabled = false, Face = Enum.NormalId.Front, Color = rgb(255, 236, 190), Range = 42, Angle = 58, Brightness = 2.2, Shadows = true }, emitter)
			make("PointLight", { Name = "Spill", Enabled = false, Color = rgb(255, 236, 190), Range = 6, Brightness = 0.5 }, emitter)
			attrs(tool, { Battery = 100, MaxBattery = 100, IsOn = false, DrainPerSecond = 1.35, FlickerBelow = 20, ClickSound = "Flashlight_Click" })
			tag(tool, "Tool_Flashlight", "StarterGear")
			weldModel(tool, handle, "Dynamic")
		end

		-- ChalkMarker: уголь/мел для меток на стенах
		do
			local tool = make("Tool", { Name = "ChalkMarker", RequiresHandle = true, CanBeDropped = false, ToolTip = "Уголь — [G] оставить метку на стене" }, tools)
			local cf = CFrame.new(STAGE + V(6.5, 3.5, 0))
			local handle = block(tool, "Handle", V(0.28, 0.28, 1), cf, C.White, M.Sand)
			toolPart(tool, "PaperWrap", V(0.31, 0.31, 0.4), cf * at(0, 0, 0.25), C.PaperOld, M.Fabric)
			toolPart(tool, "CharcoalTip", V(0.24, 0.24, 0.2), cf * at(0, 0, -0.58), C.Black, M.Slate)
			make("Attachment", { Name = "TipAttachment", CFrame = CFrame.new(0, 0, -0.7) }, handle)
			attrs(tool, { MarkTypes = "Arrow,Cross,Skull,Safe", SelectedMark = "Arrow", UsesLeft = 12, MaxUses = 12, Cooldown = 1.5, MaxDistance = 10, DrawSound = "Chalk_Draw" })
			tag(tool, "Tool_ChalkMarker", "StarterGear")
			weldModel(tool, handle, "Dynamic")
		end

		-- OldPaperMap: выдаётся после подбора OldPaperMap_Pickup
		do
			local tool = make("Tool", { Name = "OldPaperMap", RequiresHandle = true, CanBeDropped = false, ToolTip = "Старая карта туннелей — [M]" }, tools)
			local cf = CFrame.new(STAGE + V(10.5, 3.5, 0))
			local handle = block(tool, "Handle", V(2.6, 1.9, 0.05), cf, C.PaperOld, M.Fabric)
			cylY(tool, "RolledEdge_L", 1.9, 0.16, cf * at(-1.32, 0, 0), C.Paper, M.Fabric, { CanCollide = false, Massless = true })
			cylY(tool, "RolledEdge_R", 1.9, 0.16, cf * at(1.32, 0, 0), C.Paper, M.Fabric, { CanCollide = false, Massless = true })
			toolPart(tool, "TornCorner", V(0.5, 0.4, 0.06), cf * at(1.05, 0.75, 0) * CFrame.Angles(0, 0, math.rad(40)), rgb(150, 124, 76), M.Fabric)
			local gui = make("SurfaceGui", { Name = "MapGui", Face = Enum.NormalId.Front, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, PixelsPerStud = 200, LightInfluence = 0.6 }, handle)
			local paper = make("Frame", { Name = "Paper", Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.PaperOld, BorderSizePixel = 0 }, gui)
			drawTunnelMap(paper)
			attrs(tool, { RequiresPickup = "OldPaperMap_Pickup", ShowsTrueExit = true, UnfoldSound = "Map_Unfold" })
			tag(tool, "Tool_OldPaperMap")
			weldModel(tool, handle, "Dynamic")
		end

		-- 14.3 Pickups (шаблоны) -----------------------------------------------------
		local pickups = folder("Pickups", Assets)
		local templates = {
			buildAmmoBox(pickups, CFrame.new(STAGE + V(31, 3, 0)), "AmmoBox"),
			buildBattery(pickups, CFrame.new(STAGE + V(34, 3, 0)), "BatteryPickup"),
			buildOldMapPickup(pickups, CFrame.new(STAGE + V(37.5, 3, 0)), "OldPaperMap_Pickup"),
			buildMedkit(pickups, CFrame.new(STAGE + V(40.5, 3, 0))),
		}
		for _, t in ipairs(templates) do
			t:SetAttribute("IsTemplate", true)
		end
	end

	---------------------------------------------------------------------------
	-- 15. SERVERSTORAGE / Enemies — гуманоидные риги на Motor6D (схема R6)
	---------------------------------------------------------------------------
	do
		local enemies = folder("Enemies", ServerStorage)
		-- стандартные повороты суставов R6 (совместимы со стандартными R6-анимациями)
		local ROT_ROOT = { -1, 0, 0, 0, 0, 1, 0, 1, 0 }
		local ROT_RIGHT = { 0, 0, 1, 0, 1, 0, -1, 0, 0 }
		local ROT_LEFT = { 0, 0, -1, 0, 1, 0, 1, 0, 0 }
		local function jointCF(x, y, z, r)
			return CFrame.new(x, y, z, r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9])
		end
		local function motor(name, p0, p1, c0, c1)
			p1.CFrame = p0.CFrame * c0 * c1:Inverse()
			return make("Motor6D", { Name = name, Part0 = p0, Part1 = p1, C0 = c0, C1 = c1 }, p0)
		end
		-- приварить аксессуар к части тела
		local function attach(bodyPart, accessory)
			accessory.Anchored = false
			accessory.CanCollide = false
			accessory.Massless = true
			local wc = make("WeldConstraint", { Name = "Weld_" .. accessory.Name, Part0 = bodyPart, Part1 = accessory }, bodyPart)
			STATS.welds = STATS.welds + 1
			return wc
		end

		-- buildRig: HumanoidRootPart + Torso + Head + 4 конечности, 6 Motor6D, Humanoid
		local function buildRig(name, rootCf, s)
			local model = make("Model", { Name = name }, enemies)
			local hrp = block(model, "HumanoidRootPart", V(2, 2, 1), rootCf, C.White, M.SmoothPlastic, { Transparency = 1, CanCollide = false })
			local torso = block(model, "Torso", V(s.tw, s.th, s.td), rootCf, s.bodyColor, s.material)
			local head = block(model, "Head", V(s.hw, s.hh, s.hd), rootCf, s.skinColor, s.material)
			make("SpecialMesh", { Name = "Mesh", MeshType = s.headMesh, Scale = s.headScale }, head)
			local ra = block(model, "Right Arm", V(s.aw, s.ah, s.aw), rootCf, s.armColor, s.material, { CanCollide = false })
			local la = block(model, "Left Arm", V(s.aw, s.ah, s.aw), rootCf, s.armColor, s.material, { CanCollide = false })
			local rl = block(model, "Right Leg", V(s.lw, s.lh, s.lw), rootCf, s.legColor, s.material, { CanCollide = false })
			local ll = block(model, "Left Leg", V(s.lw, s.lh, s.lw), rootCf, s.legColor, s.material, { CanCollide = false })
			motor("RootJoint", hrp, torso, jointCF(0, 0, 0, ROT_ROOT), jointCF(0, 0, 0, ROT_ROOT))
			motor("Neck", torso, head, jointCF(0, s.th / 2, 0, ROT_ROOT), jointCF(0, -s.hh / 2, 0, ROT_ROOT))
			motor("Right Shoulder", torso, ra, jointCF(s.tw / 2, s.th / 2 - 0.5, 0, ROT_RIGHT), jointCF(-s.aw / 2, s.ah / 2 - 0.5, 0, ROT_RIGHT))
			motor("Left Shoulder", torso, la, jointCF(-s.tw / 2, s.th / 2 - 0.5, 0, ROT_LEFT), jointCF(s.aw / 2, s.ah / 2 - 0.5, 0, ROT_LEFT))
			motor("Right Hip", torso, rl, jointCF(s.tw / 2, -s.th / 2, 0, ROT_RIGHT), jointCF(s.lw / 2, s.lh / 2, 0, ROT_RIGHT))
			motor("Left Hip", torso, ll, jointCF(-s.tw / 2, -s.th / 2, 0, ROT_LEFT), jointCF(-s.lw / 2, s.lh / 2, 0, ROT_LEFT))
			local hum = make("Humanoid", { Name = "Humanoid" }, model)
			hum.RigType = Enum.HumanoidRigType.R6
			hum.MaxHealth = s.health
			hum.Health = s.health
			hum.WalkSpeed = s.walkSpeed
			hum.HipHeight = 0
			hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
			hum.BreakJointsOnDeath = false
			model.PrimaryPart = hrp
			local parts = { hrp = hrp, torso = torso, head = head, ra = ra, la = la, rl = rl, ll = ll }
			for _, p in pairs(parts) do
				p.Anchored = false
			end
			return model, parts
		end

		-- 15.1 NPC_Vietcong ---------------------------------------------------------
		do
			local root = CFrame.new(STAGE + V(46, 3, 0))
			local model, p = buildRig("NPC_Vietcong", root, {
				tw = 2, th = 2, td = 1, hw = 2, hh = 1, hd = 1, aw = 1, ah = 2, lw = 1, lh = 2,
				bodyColor = C.Olive, armColor = C.OliveDark, legColor = rgb(74, 62, 44), skinColor = C.Skin,
				material = M.Fabric, headMesh = Enum.MeshType.Head, headScale = V(1.25, 1.25, 1.25), health = 100, walkSpeed = 9,
			})
			-- коническая шляпа Nón lá: ступенчатый конус из цилиндров (надёжно без MeshId)
			for i, d in ipairs({ 3.4, 2.6, 1.8, 1, 0.3 }) do
				local tier = cylY(model, "Hat_Tier_" .. i, 0.24, d, p.head.CFrame * at(0, 0.5 + i * 0.22, 0), rgb(196, 176, 120), M.Fabric)
				attach(p.head, tier)
				tag(tier, "NonLaHat")
			end
			attach(p.torso, block(model, "Scarf", V(2.1, 0.4, 1.1), p.torso.CFrame * at(0, 0.95, 0), rgb(200, 196, 180), M.Fabric))
			attach(p.torso, block(model, "AmmoBelt", V(2.1, 0.35, 1.1), p.torso.CFrame * at(0, -0.75, 0), rgb(58, 46, 30), M.Fabric))
			attach(p.torso, block(model, "ChestPouch", V(0.8, 0.7, 0.3), p.torso.CFrame * at(-0.4, 0.1, -0.62), rgb(70, 60, 40), M.Fabric))
			-- макет винтовки в правой руке
			local gun = p.torso.CFrame * at(1.25, -0.35, -1)
			attach(p.ra, block(model, "Rifle_Receiver", V(0.3, 0.45, 1.7), gun, C.MetalDark, M.Metal))
			attach(p.ra, block(model, "Rifle_Stock", V(0.3, 0.55, 1.3), gun * at(0, -0.12, 1.45), C.WoodDark, M.Wood))
			attach(p.ra, cylZ(model, "Rifle_Barrel", 2.1, 0.14, gun * at(0, 0.08, -1.9), C.Black, M.Metal))
			attach(p.ra, block(model, "Rifle_Magazine", V(0.2, 0.75, 0.42), gun * at(0, -0.55, -0.3) * CFrame.Angles(math.rad(15), 0, 0), C.MetalDark, M.Metal))
			attach(p.ra, block(model, "Rifle_Handguard", V(0.32, 0.3, 1), gun * at(0, 0, -1.2), C.WoodDark, M.Wood))
			local muzzle = make("Attachment", { Name = "RifleMuzzle", CFrame = p.ra.CFrame:Inverse() * (gun * at(0, 0.08, -3)) }, p.ra)
			make("PointLight", { Name = "MuzzleFlashLight", Enabled = false, Color = rgb(255, 200, 120), Range = 14, Brightness = 6 }, muzzle)
			tag(model, "Enemy", "Vietcong")
			attrs(model, { EnemyType = "NPC_Vietcong", Damage = 25, VisionRange = 45, HearingRange = 30, PatrolSpeed = 9, ChaseSpeed = 13, WalkAnimation = "Vietcong_Walk", ShootAnimation = "Vietcong_Shoot" })
		end

		-- 15.2 Monster_TunnelHorror ---------------------------------------------------
		do
			local dark, dark2 = rgb(20, 17, 17), rgb(34, 26, 26)
			local root = CFrame.new(STAGE + V(52, 5.6, 0))
			local model, p = buildRig("Monster_TunnelHorror", root, {
				tw = 1.8, th = 3.2, td = 0.9, hw = 1.3, hh = 1.9, hd = 1.3, aw = 0.6, ah = 5, lw = 0.7, lh = 4,
				bodyColor = dark, armColor = dark2, legColor = dark, skinColor = dark2,
				material = M.Slate, headMesh = Enum.MeshType.Sphere, headScale = V(1, 1, 1), health = 100000, walkSpeed = 12,
			})
			-- светящиеся красные глаза
			for _, sx in ipairs({ -0.3, 0.3 }) do
				local eye = ball(model, "Eye", 0.28, p.head.CFrame * at(sx, 0.25, -0.6), rgb(255, 30, 20), M.Neon)
				attach(p.head, eye)
				light(eye, "PointLight", rgb(255, 30, 20), 7, 2)
				tag(eye, "MonsterEye")
			end
			attach(p.head, block(model, "Jaw", V(0.9, 0.5, 0.8), p.head.CFrame * at(0, -1.05, -0.25), dark, M.Slate))
			for i = 1, 5 do
				attach(p.head, wedge(model, "Tooth_" .. i, V(0.1, 0.35, 0.12), p.head.CFrame * at(-0.36 + (i - 1) * 0.18, -0.72, -0.62) * CFrame.Angles(0, 0, math.rad(180)), C.Bone, M.SmoothPlastic))
			end
			-- длинные руки-когти
			for _, arm in ipairs({ p.ra, p.la }) do
				for i = 1, 3 do
					attach(arm, wedge(model, "Claw_" .. i, V(0.12, 1.3, 0.3), arm.CFrame * at(-0.2 + (i - 1) * 0.2, -3.1, -0.1) * CFrame.Angles(math.rad(180), 0, 0), C.Bone, M.SmoothPlastic))
				end
			end
			-- шипы вдоль позвоночника и наросты на плечах
			for i = 1, 5 do
				attach(p.torso, wedge(model, "SpineSpike_" .. i, V(0.2, 0.7, 0.6), p.torso.CFrame * at(0, 1.5 - i * 0.55, 0.7) * CFrame.Angles(math.rad(-70), 0, 0), dark2, M.Slate))
			end
			attach(p.torso, cornerWedge(model, "ShoulderGrowth_R", V(0.9, 0.8, 0.9), p.torso.CFrame * at(0.9, 1.9, 0), dark2, M.Slate))
			attach(p.torso, cornerWedge(model, "ShoulderGrowth_L", V(0.9, 0.8, 0.9), p.torso.CFrame * at(-0.9, 1.9, 0) * yaw(180), dark2, M.Slate))
			for i = 1, 4 do
				attach(p.torso, block(model, "Rib_" .. i, V(1.5, 0.12, 0.2), p.torso.CFrame * at(0, 1 - i * 0.45, -0.5), C.Bone, M.SmoothPlastic))
			end
			-- тёмный дым
			make("ParticleEmitter", { Name = "DarkSmoke", Rate = 14, Lifetime = NumberRange.new(1.2, 2.4), Speed = NumberRange.new(0.5, 1.6), Size = NumberSequence.new(1.2, 3.4), Transparency = NumberSequence.new(0.35, 1), Color = ColorSequence.new(rgb(12, 10, 10), rgb(40, 8, 8)), SpreadAngle = Vector2.new(180, 180) }, p.torso)
			-- невидимая точка для камеры скримера: 2.5 studs перед лицом, смотрит на лицо
			local anchorPos = (p.head.CFrame * at(0, 0.1, -2.5)).Position
			local camAnchor = block(model, "JumpscareCamAnchor", V(0.2, 0.2, 0.2), CFrame.lookAt(anchorPos, (p.head.CFrame * at(0, 0.1, 0)).Position), C.White, M.SmoothPlastic, { Transparency = 1, CanCollide = false, CanQuery = false, CanTouch = false })
			attach(p.head, camAnchor)
			make("Attachment", { Name = "CamAttachment" }, camAnchor)
			tag(camAnchor, "JumpscareCamAnchor")
			attrs(camAnchor, { Distance = 2.5, FieldOfView = 50, ShakeIntensity = 0.6 })
			tag(model, "Enemy", "Monster")
			attrs(model, { EnemyType = "Monster_TunnelHorror", Rare = true, KillDistance = 4, CrawlSpeed = 12, ChaseSpeed = 19, FlashlightStunTime = 2.5, CrawlAnimation = "Monster_Crawl", JumpscareAnimation = "Monster_Jumpscare" })
		end
	end

	---------------------------------------------------------------------------
	-- 16. STARTERGUI — HorrorHUD, LobbyUI, EndingScreenUI
	---------------------------------------------------------------------------
	do
		local UI_DARK, UI_LINE = rgb(18, 19, 15), rgb(126, 118, 86)
		local function corner(inst, px)
			return make("UICorner", { CornerRadius = UDim.new(0, px) }, inst)
		end
		local function stroke(inst, color, thickness, transparency)
			return make("UIStroke", { Color = color, Thickness = thickness or 1, Transparency = transparency or 0, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }, inst)
		end
		local function panel(parent, name, pos, size, color, transparency)
			return make("Frame", { Name = name, Position = pos, Size = size, BackgroundColor3 = color or UI_DARK, BackgroundTransparency = transparency or 0, BorderSizePixel = 0 }, parent)
		end
		local function text(parent, name, str, pos, size, textSize, color, font, extra)
			local t = make("TextLabel", {
				Name = name, Position = pos, Size = size, BackgroundTransparency = 1, BorderSizePixel = 0,
				Text = str, TextColor3 = color or C.Paper, TextSize = textSize, Font = font or Enum.Font.SpecialElite,
				TextXAlignment = Enum.TextXAlignment.Left, TextWrapped = true,
			}, parent)
			if extra then
				for key, value in pairs(extra) do
					t[key] = value
				end
			end
			return t
		end
		local function button(parent, name, str, pos, size, color, textSize)
			local b = make("TextButton", {
				Name = name, Position = pos, Size = size, BackgroundColor3 = color, BorderSizePixel = 0, AutoButtonColor = true,
				Text = str, TextColor3 = C.Paper, TextSize = textSize or 18, Font = Enum.Font.SpecialElite,
			}, parent)
			stroke(b, UI_LINE, 1)
			return b
		end
		local function bar(parent, name, pos, size, fillColor, caption)
			local back = panel(parent, name, pos, size, rgb(12, 12, 10), 0.3)
			stroke(back, UI_LINE, 1)
			make("Frame", { Name = "Fill", Size = UDim2.fromScale(1, 1), BackgroundColor3 = fillColor, BorderSizePixel = 0 }, back)
			text(back, "Caption", caption, UDim2.new(0, 6, 0, 0), UDim2.new(1, -12, 1, 0), 12, C.White, Enum.Font.RobotoMono, { ZIndex = 2 })
			return back
		end
		local CENTER = Enum.TextXAlignment.Center

		-- 16.1 HorrorHUD ------------------------------------------------------------
		do
			local hud = make("ScreenGui", { Name = "HorrorHUD", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 10, ZIndexBehavior = Enum.ZIndexBehavior.Sibling }, StarterGui)
			tag(hud, "HorrorGui")

			-- виньетка страха по краям экрана
			local vignette = panel(hud, "FearVignette", UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), C.Black, 1)
			attrs(vignette, { Intensity = 0.35, MaxIntensity = 1 })
			for _, e in ipairs({
				{ "Top", UDim2.fromScale(0, 0), UDim2.fromScale(1, 0.28), 90 },
				{ "Bottom", UDim2.fromScale(0, 0.72), UDim2.fromScale(1, 0.28), 270 },
				{ "Left", UDim2.fromScale(0, 0), UDim2.fromScale(0.2, 1), 0 },
				{ "Right", UDim2.fromScale(0.8, 0), UDim2.fromScale(0.2, 1), 180 },
			}) do
				local edge = panel(vignette, "Edge_" .. e[1], e[2], e[3], C.Black, 0)
				make("UIGradient", { Rotation = e[4], Transparency = NumberSequence.new(0.2, 1) }, edge)
			end
			local hurt = panel(hud, "HealthVignette", UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), C.Red, 1)
			attrs(hurt, { FlashTransparency = 0.6 })
			local water = panel(hud, "UnderwaterOverlay", UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), rgb(30, 90, 90), 0.55)
			water.Visible = false

			-- статус: HP, стамина, кислород (скрыт на суше)
			local status = panel(hud, "StatusPanel", UDim2.new(0, 24, 1, -112), UDim2.new(0, 260, 0, 88), UI_DARK, 1)
			bar(status, "HealthBar", UDim2.new(0, 0, 0, 0), UDim2.new(1, 0, 0, 20), rgb(150, 40, 34), "HP 100")
			bar(status, "StaminaBar", UDim2.new(0, 0, 0, 28), UDim2.new(1, 0, 0, 16), rgb(170, 156, 96), "СТАМИНА")
			local oxygen = bar(status, "OxygenBar", UDim2.new(0, 0, 0, 52), UDim2.new(1, 0, 0, 16), rgb(70, 150, 190), "КИСЛОРОД")
			oxygen.Visible = false
			attrs(oxygen, { HiddenOnLand = true })

			-- патроны и фонарь
			local ammo = panel(hud, "AmmoPanel", UDim2.new(1, -244, 1, -124), UDim2.new(0, 220, 0, 100), UI_DARK, 0.35)
			stroke(ammo, UI_LINE, 1)
			text(ammo, "AmmoCaption", "ПИСТОЛЕТ .45", UDim2.new(0, 10, 0, 6), UDim2.new(0, 120, 0, 14), 12, C.Khaki, Enum.Font.RobotoMono)
			text(ammo, "AmmoLabel", "7 / 7", UDim2.new(0, 10, 0, 24), UDim2.new(0, 120, 0, 42), 36, C.Paper, Enum.Font.Oswald)
			text(ammo, "FlashlightCaption", "ФОНАРЬ", UDim2.new(0, 132, 0, 6), UDim2.new(0, 80, 0, 14), 12, C.Khaki, Enum.Font.RobotoMono)
			text(ammo, "BatteryLabel", "100%", UDim2.new(0, 132, 0, 24), UDim2.new(0, 80, 0, 42), 28, C.Yellow, Enum.Font.Oswald)
			local battery = bar(ammo, "BatteryBar", UDim2.new(0, 10, 0, 72), UDim2.new(1, -20, 0, 14), C.Yellow, "")
			attrs(battery, { FlickerBelow = 20 })

			-- подсказки клавиш
			local hints = panel(hud, "KeyHints", UDim2.new(1, -304, 0.5, -64), UDim2.new(0, 280, 0, 112), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Vertical, Padding = UDim.new(0, 4), SortOrder = Enum.SortOrder.LayoutOrder }, hints)
			for i, h in ipairs({ "[C] Ползти", "[F] Фонарь", "[M] Старая карта", "[G] Оставить метку на стене" }) do
				local lbl = text(hints, "Hint_" .. i, h, UDim2.new(0, 0, 0, 0), UDim2.new(1, 0, 0, 24), 14, C.Paper, Enum.Font.RobotoMono, { LayoutOrder = i, BackgroundTransparency = 0.45, BackgroundColor3 = UI_DARK, TextWrapped = false })
				make("UIPadding", { PaddingLeft = UDim.new(0, 8) }, lbl)
			end

			-- цель и квестовые предметы команды
			text(hud, "ObjectiveLabel", "ЦЕЛЬ: откройте люк и спуститесь в туннель", UDim2.new(0, 24, 0, 20), UDim2.new(0, 460, 0, 22), 17, C.Paper)
			local quest = panel(hud, "QuestRow", UDim2.new(0, 24, 0, 48), UDim2.new(0, 460, 0, 24), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }, quest)
			for i, q in ipairs({ { "Slot_Map", "КАРТА —" }, { "Slot_Documents", "ДОКУМЕНТЫ —" }, { "Slot_C4", "C4 —" }, { "Slot_Notes", "ЗАПИСКИ 0/3" } }) do
				local slot = text(quest, q[1], q[2], UDim2.new(0, 0, 0, 0), UDim2.new(0, 108, 1, 0), 12, C.Khaki, Enum.Font.RobotoMono, { LayoutOrder = i, BackgroundTransparency = 0.4, BackgroundColor3 = UI_DARK, TextXAlignment = CENTER })
				attrs(slot, { Owned = false })
			end

			local cross = panel(hud, "Crosshair", UDim2.new(0.5, -2, 0.5, -2), UDim2.new(0, 4, 0, 4), C.Paper, 0.2)
			corner(cross, 2)
			local interact = text(hud, "InteractHint", "[E] Взаимодействовать", UDim2.new(0.5, -160, 0.62, 0), UDim2.new(0, 320, 0, 24), 16, C.Paper, Enum.Font.RobotoMono, { TextXAlignment = CENTER })
			interact.Visible = false
			text(hud, "SubtitleLabel", "", UDim2.new(0.5, -320, 1, -64), UDim2.new(0, 640, 0, 40), 18, C.Paper, Enum.Font.SpecialElite, { TextXAlignment = CENTER })

			-- красный обратный отсчёт C4 (Концовка 2)
			local timer = text(hud, "EscapeTimerLabel", "45.0", UDim2.new(0.5, -110, 0, 26), UDim2.new(0, 220, 0, 64), 58, rgb(230, 40, 30), Enum.Font.Oswald, { TextXAlignment = CENTER })
			timer.Visible = false
			attrs(timer, { Duration = 45, Format = "%.1f" })
			stroke(timer, C.Black, 2).ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual

			-- старая бумажная карта (открывается только если команда нашла карту)
			local mapOverlay = make("Frame", { Name = "OldMapOverlay", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(0.72, 0.84), BackgroundColor3 = C.PaperOld, BorderSizePixel = 0, Rotation = -1.5, Visible = false, ZIndex = 20 }, hud)
			make("UIAspectRatioConstraint", { AspectRatio = 1.42 }, mapOverlay)
			stroke(mapOverlay, rgb(96, 70, 40), 3)
			attrs(mapOverlay, { RequiresMap = true, ToggleKey = "M", TeamHasMap = false })
			tag(mapOverlay, "OldMapOverlay")
			make("UIGradient", { Rotation = 35, Color = ColorSequence.new(rgb(255, 255, 255), rgb(206, 186, 150)) }, mapOverlay)
			for i, e in ipairs({ { 0, 0, 1, 0.05 }, { 0, 0.95, 1, 0.05 }, { 0, 0, 0.035, 1 }, { 0.965, 0, 0.035, 1 } }) do
				panel(mapOverlay, "EdgeBurn_" .. i, UDim2.fromScale(e[1], e[2]), UDim2.fromScale(e[3], e[4]), rgb(90, 62, 34), 0.72)
			end
			local sheet = panel(mapOverlay, "Sheet", UDim2.fromScale(0.04, 0.06), UDim2.fromScale(0.92, 0.86), C.PaperOld, 1)
			drawTunnelMap(sheet)
			text(mapOverlay, "CloseHint", "[M] закрыть карту", UDim2.fromScale(0.36, 0.93), UDim2.fromScale(0.28, 0.05), 14, INK, Enum.Font.SpecialElite, { TextXAlignment = CENTER })

			-- выбор значка метки
			local wheel = make("Frame", { Name = "WallMarkWheel", AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -132), Size = UDim2.new(0, 352, 0, 118), BackgroundColor3 = UI_DARK, BackgroundTransparency = 0.25, BorderSizePixel = 0, Visible = false, ZIndex = 15 }, hud)
			stroke(wheel, UI_LINE, 1)
			attrs(wheel, { ToggleKey = "G", Selected = "Arrow" })
			text(wheel, "Title", "МЕТКА НА СТЕНЕ", UDim2.new(0, 10, 0, 4), UDim2.new(0, 180, 0, 16), 12, C.Khaki, Enum.Font.RobotoMono)
			text(wheel, "Counter", "МЕТОК: 12/12", UDim2.new(1, -130, 0, 4), UDim2.new(0, 120, 0, 16), 12, C.Khaki, Enum.Font.RobotoMono, { TextXAlignment = Enum.TextXAlignment.Right })
			local buttons = panel(wheel, "Buttons", UDim2.new(0, 10, 0, 26), UDim2.new(1, -20, 0, 84), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 8), SortOrder = Enum.SortOrder.LayoutOrder }, buttons)
			for i, m in ipairs({ { "Arrow", "➔", "Стрелка" }, { "Cross", "✖", "Опасность" }, { "Skull", "☠", "Череп" }, { "Safe", "✔", "Проверено" } }) do
				local b = make("TextButton", { Name = "Mark_" .. m[1], Size = UDim2.new(0, 77, 1, 0), LayoutOrder = i, BackgroundColor3 = i == 1 and C.Olive or rgb(40, 42, 32), BorderSizePixel = 0, Text = m[2], TextColor3 = C.Paper, TextSize = 34, Font = Enum.Font.PermanentMarker }, buttons)
				stroke(b, UI_LINE, 1)
				attrs(b, { MarkType = m[1], Hotkey = i })
				text(b, "Caption", m[3], UDim2.new(0, 0, 1, -17), UDim2.new(1, 0, 0, 14), 10, C.Khaki, Enum.Font.RobotoMono, { TextXAlignment = CENTER, TextWrapped = false })
				text(b, "HotkeyLabel", tostring(i), UDim2.new(0, 5, 0, 2), UDim2.new(0, 14, 0, 14), 11, C.Khaki, Enum.Font.RobotoMono)
			end

			-- экран скримеров и вспышек
			local scare = make("Frame", { Name = "JumpscareOverlay", Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.Black, BackgroundTransparency = 0, BorderSizePixel = 0, Visible = false, ZIndex = 50 }, hud)
			attrs(scare, { ScareCount = 5, DefaultDuration = 1.2 })
			tag(scare, "JumpscareOverlay")
			make("ImageLabel", { Name = "ScareImage", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Image = "", ScaleType = Enum.ScaleType.Crop, ZIndex = 51 }, scare)
			make("ImageLabel", { Name = "StaticNoise", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Image = "", ImageTransparency = 0.7, ScaleType = Enum.ScaleType.Tile, ZIndex = 52 }, scare)
			make("Frame", { Name = "FlashWhite", Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.White, BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 53 }, scare)
			make("Frame", { Name = "FlashRed", Size = UDim2.fromScale(1, 1), BackgroundColor3 = rgb(200, 20, 16), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 54 }, scare)
			text(scare, "Placeholder", "[ SCARE IMAGE 1–5 ]", UDim2.fromScale(0.3, 0.44), UDim2.fromScale(0.4, 0.12), 34, rgb(200, 30, 24), Enum.Font.Creepster, { TextXAlignment = CENTER, ZIndex = 55 })
		end

		-- 16.2 LobbyUI ----------------------------------------------------------------
		do
			local lobby = make("ScreenGui", { Name = "LobbyUI", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 20, ZIndexBehavior = Enum.ZIndexBehavior.Sibling }, StarterGui)
			tag(lobby, "HorrorGui")
			attrs(lobby, { MaxPlayers = 4, Mode = "Friends" })
			local main = make("Frame", { Name = "MainPanel", AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 32, 0.5, 0), Size = UDim2.new(0, 380, 0, 486), BackgroundColor3 = UI_DARK, BackgroundTransparency = 0.12, BorderSizePixel = 0 }, lobby)
			stroke(main, UI_LINE, 1)
			text(main, "Title", "TUNNEL RATS", UDim2.new(0, 20, 0, 14), UDim2.new(1, -40, 0, 38), 34, C.Paper, Enum.Font.SpecialElite)
			text(main, "Subtitle", "КУТИ, 1967 — КООПЕРАТИВ ДО 4 ИГРОКОВ", UDim2.new(0, 20, 0, 54), UDim2.new(1, -40, 0, 16), 12, C.Khaki, Enum.Font.RobotoMono)
			panel(main, "Divider", UDim2.new(0, 20, 0, 78), UDim2.new(1, -40, 0, 1), UI_LINE, 0.3)

			local list = panel(main, "PlayerList", UDim2.new(0, 20, 0, 90), UDim2.new(1, -40, 0, 196), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Vertical, Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }, list)
			for i = 1, 4 do
				local slot = make("Frame", { Name = "PlayerSlot_" .. i, Size = UDim2.new(1, 0, 0, 44), LayoutOrder = i, BackgroundColor3 = rgb(34, 36, 28), BackgroundTransparency = 0.2, BorderSizePixel = 0 }, list)
				attrs(slot, { SlotIndex = i, UserId = 0, Ready = false })
				text(slot, "Index", tostring(i), UDim2.new(0, 10, 0, 0), UDim2.new(0, 24, 1, 0), 24, C.Yellow, Enum.Font.Oswald)
				text(slot, "NameLabel", i == 1 and "Вы" or "Ожидание игрока…", UDim2.new(0, 42, 0, 0), UDim2.new(1, -150, 1, 0), 16, i == 1 and C.Paper or C.Khaki)
				text(slot, "ReadyLabel", "НЕ ГОТОВ", UDim2.new(1, -104, 0, 0), UDim2.new(0, 96, 1, 0), 12, rgb(190, 80, 60), Enum.Font.RobotoMono, { TextXAlignment = Enum.TextXAlignment.Right })
			end

			text(main, "ModeCaption", "РЕЖИМ ИГРЫ", UDim2.new(0, 20, 0, 296), UDim2.new(1, -40, 0, 14), 12, C.Khaki, Enum.Font.RobotoMono)
			local mode = panel(main, "ModeToggle", UDim2.new(0, 20, 0, 314), UDim2.new(1, -40, 0, 38), UI_DARK, 1)
			attrs(mode, { Selected = "Friends" })
			button(mode, "FriendsButton", "ДРУЗЬЯ", UDim2.fromScale(0, 0), UDim2.new(0.5, -4, 1, 0), C.Olive, 16)
			button(mode, "PublicButton", "ПУБЛИЧНЫЙ", UDim2.new(0.5, 4, 0, 0), UDim2.new(0.5, -4, 1, 0), rgb(40, 42, 32), 16)
			local ready = button(main, "ReadyButton", "ГОТОВ", UDim2.new(0, 20, 0, 366), UDim2.new(1, -40, 0, 52), rgb(64, 110, 54), 26)
			attrs(ready, { Ready = false })
			text(main, "StatusLabel", "Игроков: 1/4 — ждём готовности", UDim2.new(0, 20, 0, 428), UDim2.new(1, -40, 0, 18), 14, C.Paper)
			text(main, "EndingsLabel", "Открыто концовок: 0/5", UDim2.new(0, 20, 0, 452), UDim2.new(1, -40, 0, 18), 14, C.Yellow)
		end

		-- 16.3 EndingScreenUI -----------------------------------------------------------
		do
			local ending = make("ScreenGui", { Name = "EndingScreenUI", Enabled = false, ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 100, ZIndexBehavior = Enum.ZIndexBehavior.Sibling }, StarterGui)
			tag(ending, "HorrorGui")
			local bg = panel(ending, "Background", UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), rgb(6, 6, 5), 0.04)
			text(bg, "EndingIndexLabel", "КОНЦОВКА 1 / 5", UDim2.fromScale(0.2, 0.2), UDim2.fromScale(0.6, 0.04), 18, C.Khaki, Enum.Font.RobotoMono, { TextXAlignment = CENTER })
			text(bg, "EndingTitle", "ЭВАКУАЦИЯ", UDim2.fromScale(0.1, 0.25), UDim2.fromScale(0.8, 0.13), 68, C.Paper, Enum.Font.SpecialElite, { TextXAlignment = CENTER })
			panel(bg, "Divider", UDim2.fromScale(0.35, 0.4), UDim2.new(0.3, 0, 0, 1), UI_LINE, 0.2)
			text(bg, "EndingDescription", "Вы нашли документы, выбрались через настоящий выход и дождались вертолёта. Все выжившие улетают вместе.", UDim2.fromScale(0.25, 0.43), UDim2.fromScale(0.5, 0.14), 20, C.Paper, Enum.Font.SpecialElite, { TextXAlignment = CENTER })
			local stats = panel(bg, "StatsFrame", UDim2.fromScale(0.3, 0.59), UDim2.fromScale(0.4, 0.05), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 18), SortOrder = Enum.SortOrder.LayoutOrder, HorizontalAlignment = Enum.HorizontalAlignment.Center }, stats)
			for i, s in ipairs({ { "Survivors", "Выжило: 0/4" }, { "Time", "Время: 00:00" }, { "Marks", "Меток: 0" } }) do
				text(stats, "Stat_" .. s[1], s[2], UDim2.new(0, 0, 0, 0), UDim2.new(0, 150, 1, 0), 15, C.Khaki, Enum.Font.RobotoMono, { LayoutOrder = i, TextXAlignment = CENTER })
			end
			local badge = panel(bg, "BadgeNotice", UDim2.new(0.5, -150, 0.67, 0), UDim2.new(0, 300, 0, 52), rgb(34, 36, 28), 0.2)
			stroke(badge, C.Yellow, 1)
			badge.Visible = false
			attrs(badge, { BadgeId = 0, AwardOnShow = true })
			tag(badge, "BadgePlaceholder")
			make("ImageLabel", { Name = "BadgeIcon", Position = UDim2.new(0, 6, 0, 6), Size = UDim2.new(0, 40, 0, 40), BackgroundColor3 = C.Yellow, BackgroundTransparency = 0.6, BorderSizePixel = 0, Image = "" }, badge)
			text(badge, "BadgeLabel", "Значок получен: Эвакуация", UDim2.new(0, 56, 0, 0), UDim2.new(1, -62, 1, 0), 15, C.Yellow)
			local back = button(bg, "ReturnToLobbyButton", "ВЕРНУТЬСЯ В ЛОББИ", UDim2.new(0.5, -150, 0.77, 0), UDim2.new(0, 300, 0, 50), C.Olive, 20)
			attrs(back, { Action = "ReturnToLobby" })
			text(bg, "ProgressLabel", "Открыто концовок: 1/5", UDim2.fromScale(0.3, 0.86), UDim2.fromScale(0.4, 0.04), 15, C.Yellow, Enum.Font.RobotoMono, { TextXAlignment = CENTER })

			-- данные 5 концовок для клиентского скрипта экрана
			local data = folder("EndingsData", ending)
			local ENDINGS = {
				{ "Extraction", "Эвакуация", "Вы нашли документы, выбрались через настоящий выход и дождались вертолёта. Все выжившие улетают вместе." },
				{ "BuryTheTunnels", "Похоронить туннели", "C4 заложен на несущей опоре. 45 секунд — и туннели Кути перестали существовать." },
				{ "BreakTheCurse", "Снять проклятие", "Три записки ритуала привели к алтарю. Выстрел в проклятое сердце — и тварь исчезла навсегда." },
				{ "Betrayal", "Предательство", "Ты улетел немедленно. Напарники остались внизу, и рация ещё долго хрипела их голосами." },
				{ "FalseExit", "Ложный выход", "Свет в конце туннеля оказался приманкой. Наверху вас уже ждали." },
			}
			for i, e in ipairs(ENDINGS) do
				local cfg = make("Configuration", { Name = "Ending_" .. i }, data)
				attrs(cfg, { EndingId = i, Key = e[1], Title = e[2], Description = e[3], BadgeId = 0 })
				tag(cfg, "EndingData")
			end
		end
	end

	---------------------------------------------------------------------------
	-- 17. ФИНАЛ: метка сборки, точка отмены, отчёт
	---------------------------------------------------------------------------
	attrs(Workspace, { HorrorTemplateVersion = "1.0", HorrorTemplateBuilt = true })
	ChangeHistoryService:SetWaypoint("BuildTunnelHorrorTemplate")
	print(string.format("[%s] готово: %d instances, %d parts, %d welds, %d tags", BUILD_NAME, STATS.instances, STATS.parts, STATS.welds, STATS.tags))
	print("[" .. BUILD_NAME .. "] Ctrl+Z отменяет сборку целиком. Дальше — см. манифест передачи.")
end
