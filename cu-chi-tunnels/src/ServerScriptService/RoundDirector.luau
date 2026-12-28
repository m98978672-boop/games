--!nonstrict
--[[
	RoundDirector — режиссёр забега: карта, цели, кислород, C4, выходы.
	Путь в Explorer: ServerScriptService/RoundDirector (Script)

	Отвечает за:
	* приём BE_StartRound(roomId, members, seed) от LobbyManager и генерацию карты
	  через MapGenerator (Retry-Seed уже внутри генератора);
	* высадку отряда к люку на поверхности и атрибуты Deployed/SafeZone/Sector;
	* подбор предметов (лом, карта, разведданные, C4, записки, патроны/батареи/бинты);
	* вентили (3 шт) → гермодверь, засов на ломе, точка подрыва C4;
	* кислород в затопленном ярусе 3 и урон при нуле;
	* выходы: Exit_True (эвакуация), Exit_False (ложный выход), крысиная нора (ползком);
	* таймер забега и вызов концовок через BE_RequestEnding(endingId, player, note).

	Контракты:
	BE_StartRound     Fire(roomId: string, members: {Player}, seed: number)
	BE_RoundPhase     Fire(phase: string, data: table)
	BE_RequestEnding  Fire(endingId: string, player: Player?, note: string?)
	RE_Objective      FireClient(player, { text, valves, bulkhead, c4, done, total })
]]

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local ServerStorage = game:GetService("ServerStorage")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local MapGenerator = require(script.Parent:WaitForChild("MapGenerator"))

local ATTR = GameConfig.Attributes
local TAGS = GameConfig.Tags
local OBJ = GameConfig.Objectives
local T = GameConfig.Tunnel
local R = GameConfig.Round
local SESSION = GameConfig.Session

local round = {
	active = false,
	roomId = nil,
	members = {},
	seed = 0,
	graph = nil,
	phase = "idle",
	startedAt = 0,
	valves = 0,
	bulkheadOpen = false,
	crowbarGateOpen = false,
	c4Placed = false,
	c4Timer = 0,
	c4Blast = false,
	c4Shown = 0,
	timeoutFired = false,
	escapeDeadline = 0,
	escaped = {},
	downed = {},
	waterBoxes = {},
	lastSector = {},
	connected = {},
}

local objectiveText = "НАЙДИТЕ ЛЮК"
local ratHolePart = nil

-- ===========================================================================
-- СЛУЖЕБНОЕ
-- ===========================================================================
local function isMember(player)
	return round.active and table.find(round.members, player) ~= nil
end

local function aliveMembers()
	local list = {}
	for _, player in ipairs(round.members) do
		if player.Parent then
			local character = player.Character
			local humanoid = character and character:FindFirstChildOfClass("Humanoid")
			if humanoid and humanoid.Health > 0 and player:GetAttribute(ATTR.Escaped) ~= true then
				table.insert(list, player)
			end
		end
	end
	return list
end

local function broadcastObjective(text)
	if text then
		objectiveText = text
	end
	local payload = {
		text = objectiveText,
		valves = round.valves,
		valvesTotal = GameConfig.Objectives.ValvesRequired,
		bulkhead = round.bulkheadOpen,
		c4 = round.c4Placed,
		c4Timer = math.max(0, math.floor(round.c4Timer)),
		done = round.valves,
		total = GameConfig.Objectives.ValvesRequired,
	}
	for _, player in ipairs(round.members) do
		if player.Parent then
			Net.Event("Objective"):FireClient(player, payload)
		end
	end
end

local function notifyMembers(text, duration)
	for _, player in ipairs(round.members) do
		if player.Parent then
			Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, text, duration or 3)
		end
	end
end

local function reportNoise(position, radius)
	Workspace:SetAttribute("NoisePosition", position)
	Workspace:SetAttribute("NoiseRadius", radius)
	Workspace:SetAttribute("NoiseTime", os.clock())
end

local function memberRoot(player)
	local character = player.Character
	return character and character:FindFirstChild("HumanoidRootPart") or nil
end

local function playOnPlayer(soundName, player)
	local root = memberRoot(player)
	if root then
		AudioManager.Play3D(soundName, root)
	end
end

local function humanoidOf(player)
	local character = player.Character
	return character and character:FindFirstChildOfClass("Humanoid") or nil
end

local function setSquadAttribute(attribute, value)
	for _, player in ipairs(round.members) do
		if player.Parent then
			player:SetAttribute(attribute, value)
		end
	end
end

local function countValves()
	local total = 0
	for _, valve in ipairs(CollectionService:GetTagged(TAGS.Interactable)) do
		if valve.Name == "SectorValve" and valve:GetAttribute("Turned") == true then
			total += 1
		end
	end
	return total
end

-- ===========================================================================
-- ПРОМПТЫ (единая точка подключения)
-- ===========================================================================
local function ensurePrompt(instance, actionText, objectText, hold, distance)
	local host = instance:FindFirstChild("Wheel") or instance:FindFirstChild("Door") or instance
	local prompt = host:FindFirstChildOfClass("ProximityPrompt")
	if not prompt then
		prompt = Instance.new("ProximityPrompt")
		prompt.ActionText = actionText
		prompt.ObjectText = objectText
		prompt.HoldDuration = hold or 1
		prompt.MaxActivationDistance = distance or 9
		prompt.RequiresLineOfSight = false
		prompt.Parent = host
	end
	return prompt
end

local function connectPrompt(prompt, callback)
	if not prompt or round.connected[prompt] then
		return
	end
	round.connected[prompt] = true
	prompt.Triggered:Connect(function(player)
		if not isMember(player) then
			return
		end
		callback(player)
	end)
end

-- ===========================================================================
-- ЦЕЛИ
-- ===========================================================================
local function giveMapToSquad()
	for _, player in ipairs(round.members) do
		player:SetAttribute(ATTR.HasMap, true)
	end
	notifyMembers("Карта штаба у отряда. Клавиша M — схема туннелей.", 4)
end

local function onValveTurned(player, valve)
	if valve:GetAttribute("Turned") == true then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Этот вентиль уже открыт", 2)
		return
	end
	valve:SetAttribute("Turned", true)
	round.valves = countValves()
	AudioManager.Play3D("ValveTurn", valve)
	reportNoise(valve:GetPivot().Position, R.ValveNoiseRadius)

	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Shake, 0.8, 0.6)

	if round.valves >= GameConfig.Objectives.ValvesRequired then
		setSquadAttribute(ATTR.ValvesTurned, round.valves)
		notifyMembers("Все три вентиля открыты. Гермодверь на ярус 3 разблокирована!", 5)
		AudioManager.Play3D("ValveScream", valve)
		broadcastObjective("ГЕРМОДВЕРЬ ОТКРЫТА — ВНИЗ, НА ЯРУС 3")
	else
		setSquadAttribute(ATTR.ValvesTurned, round.valves)
		notifyMembers(string.format("Вентиль %d/%d", round.valves, GameConfig.Objectives.ValvesRequired), 3)
		broadcastObjective(string.format("ВЕНТИЛИ %d/%d", round.valves, GameConfig.Objectives.ValvesRequired))
	end
end

local function openBulkhead(player)
	if round.bulkheadOpen then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Дверь уже открыта", 2)
		return
	end
	if round.valves < GameConfig.Objectives.ValvesRequired then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message,
			string.format("Нужны 3 вентиля (сейчас %d)", round.valves), 3.5)
		playOnPlayer("DoorCreak", player)
		return
	end
	round.bulkheadOpen = true
	setSquadAttribute(ATTR.BulkheadOpen, true)
	playOnPlayer("BulkheadOpen", player)
	for _, gate in ipairs(CollectionService:GetTagged(TAGS.Interactable)) do
		if gate.Name == "BulkheadGate" then
			local door = gate:FindFirstChild("Door")
			if door and door:IsA("BasePart") then
				TweenService:Create(door, TweenInfo.new(1.8, Enum.EasingStyle.Quad), {
					CFrame = door.CFrame * CFrame.new(0, -6.6, 0),
				}):Play()
				task.delay(2, function()
					door.CanCollide = false
				end)
			end
			local prompt = gate:FindFirstChild("Door") and gate.Door:FindFirstChildOfClass("ProximityPrompt")
			if prompt then
				prompt.Enabled = false
			end
		end
	end
	notifyMembers("Гермодверь открыта. Ярус 3 — затопленные катакомбы.", 5)
	broadcastObjective("ГЕРМОДВЕРЬ ОТКРЫТА — ВНИЗ, НА ЯРУС 3")
end

local function openCrowbarGate(player)
	if round.crowbarGateOpen then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Засов уже снят", 2)
		return
	end
	if player:GetAttribute(ATTR.HasCrowbar) ~= true then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Нужен ржавый лом", 3)
		return
	end
	round.crowbarGateOpen = true
	local root = memberRoot(player)
	AudioManager.Play3D("DoorCreak", root)
	reportNoise(root and root.Position or Vector3.zero, 60)
	for _, gate in ipairs(CollectionService:GetTagged(TAGS.Interactable)) do
		if gate.Name == "CrowbarGate" then
			local door = gate:FindFirstChild("Door")
			if door and door:IsA("BasePart") then
				door.CanCollide = false
				door.Transparency = 1
			end
			local prompt = gate:FindFirstChild("Door") and gate.Door:FindFirstChildOfClass("ProximityPrompt")
			if prompt then
				prompt.Enabled = false
			end
		end
	end
	notifyMembers("Засов снят ломом. Дорога на второй ярус открыта.", 4)
	broadcastObjective("СПУСКАЙТЕСЬ НА ЯРУС 2 — ПОДЗЕМНЫЙ КОМПЛЕКС")
end

local function placeC4(player)
	if round.c4Placed then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "C4 уже заложен", 2)
		return
	end
	if player:GetAttribute(ATTR.HasC4) ~= true then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Нужна взрывчатка C4 из склада", 3)
		return
	end
	round.c4Placed = true
	round.c4Timer = R.C4EscapeSeconds
	round.c4Shown = R.C4EscapeSeconds
	round.c4Blast = false
	round.timeoutFired = false
	setSquadAttribute(ATTR.C4Placed, true)
	setSquadAttribute(ATTR.C4Timer, round.c4Timer)

	local anchor = nil
	for _, part in ipairs(Workspace:GetDescendants()) do
		if part.Name == "Blast_Anchor" then
			anchor = part
			break
		end
	end
	local root = memberRoot(player)
	AudioManager.Play3D("TrapTripwireBow", root)
	notifyMembers("C4 установлена! " .. R.C4EscapeSeconds .. " секунд до взрыва — уходите к выходу!", 6)
	broadcastObjective("C4: " .. R.C4EscapeSeconds .. " СЕК — БЕГИТЕ К ВЫХОДУ")
	Net.BindableEvent("RoundPhase"):Fire("c4", { timer = round.c4Timer, anchor = anchor })
end

local function detonateC4()
	round.c4Blast = true
	round.c4Timer = 0
	round.escapeDeadline = os.clock() + 60
	setSquadAttribute(ATTR.C4Timer, 0)

	local anchor = nil
	for _, part in ipairs(Workspace:GetDescendants()) do
		if part.Name == "Blast_Anchor" then
			anchor = part
			break
		end
	end
	local position = anchor and anchor.Position or Vector3.new(0, T.SectorY[3], 0)
	AudioManager.Play3D("TrapExplosion", anchor)
	reportNoise(position, R.C4NoiseRadius)
	Net.NotifyAll(GameConfig.Remotes.NotifyKinds.Shake, 3, 2.5)
	for _, player in ipairs(round.members) do
		if player.Parent then
			Net.Notify(player, GameConfig.Remotes.NotifyKinds.Flash, Color3.fromRGB(255, 210, 150), 0.35)
		end
	end
	task.delay(0.4, function()
		AudioManager.Play3D("CollapseRumble", anchor)
	end)
	notifyMembers("Взрыв! Туннели оседают — у вас минута, чтобы выйти.", 6)
	broadcastObjective("ВЗРЫВ! ВЫХОД ИЗ КАТАКОМБ — 60 СЕК")
	Net.BindableEvent("RoundPhase"):Fire("escape", { deadline = round.escapeDeadline })
end

local function escapeWithEnding(player, endingId)
	if player:GetAttribute(ATTR.Escaped) == true then
		return
	end
	player:SetAttribute(ATTR.Escaped, true)
	player:SetAttribute(ATTR.EndingId, endingId)
	round.escaped[player] = endingId
	Net.BindableEvent("RequestEnding"):Fire(endingId, player, "выход")
end

local function onExitTrue(player)
	local hasHeart = player:GetAttribute("HasCursedHeart") == true
	if hasHeart then
		escapeWithEnding(player, GameConfig.Endings.Curse.Id)
		return
	end
	if player:GetAttribute(ATTR.HasIntel) ~= true then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Без разведданных эвакуация бессмысленна. Штаб в ярусе 2.", 4)
		return
	end
	escapeWithEnding(player, GameConfig.Endings.Evacuation.Id)
end

local function onExitFalse(player)
	AudioManager.Play3D("WhisperGhost", memberRoot(player))
	escapeWithEnding(player, GameConfig.Endings.FalseExit.Id)
end

local function onRatHole(player)
	if player:GetAttribute(ATTR.Crawling) ~= true then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Слишком узко. Прижмись к земле (C) и попробуй снова.", 3.5)
		return
	end
	local character = player.Character
	if character then
		character:SetAttribute("RatHoleUsed", true)
	end
	escapeWithEnding(player, GameConfig.Endings.RatHole.Id)
end

-- ===========================================================================
-- ПОДБОР ПРЕДМЕТОВ
-- ===========================================================================
local NOTE_TEXTS = {
	"Записка 1: «Они не отступали — они заманивали. Ловушки в каждом лазе.»",
	"Записка 2: «В медпункте нашли наших. Всех. Никто не был ранен в спину.»",
	"Записка 3: «Не трогайте сердце в алтаре. Оно ещё стучит.»",
}

local function canPickup(player)
	return memberRoot(player) ~= nil
end

local function handlePickup(player, model)
	local name = model.Name
	local root = memberRoot(player)

	if name == OBJ.Crowbar then
		player:SetAttribute(ATTR.HasCrowbar, true)
		AudioManager.Play3D("PistolReload", model)
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Ржавый лом у тебя. Теперь засов на ярусе 1 сдвинется.", 4)
		broadcastObjective("ЛОМ НАЙДЕН — СНИМИТЕ ЗАСОВ НА ЯРУСЕ 1")
	elseif name == GameConfig.Map.PickupName then
		giveMapToSquad()
	elseif name == OBJ.Intel then
		player:SetAttribute(ATTR.HasIntel, true)
		AudioManager.Play3D("UiOpenPaper", root)
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Разведданные у отряда. Теперь эвакуация имеет смысл.", 4)
	elseif name == OBJ.C4 then
		player:SetAttribute(ATTR.HasC4, true)
		AudioManager.Play3D("PistolReload", model)
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "C4 в рюкзаке. Заложи её на точке подрыва в глубоком секторе.", 4)
		broadcastObjective("C4 НАЙДЕНА — ТОЧКА ПОДРЫВА В ГЛУБОКОМ СЕКТОРЕ")
	elseif name:find("RitualNote_") then
		local index = tonumber(name:match("%d+")) or 1
		local found = (player:GetAttribute(ATTR.NotesFound) or 0) + 1
		player:SetAttribute(ATTR.NotesFound, found)
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, NOTE_TEXTS[index] or NOTE_TEXTS[1], 6)
		AudioManager.Play3D("UiOpenPaper", root)
	elseif name == OBJ.CursedHeart then
		player:SetAttribute("HasCursedHeart", true)
		AudioManager.Play3D("SecretWhisper", model)
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message,
			"Проклятое сердце в твоих руках. Оно стучит в такт твоему пульсу.", 5)
		broadcastObjective("СЕРДЦЕ ВЗЯТО — ЧТО-ТО ИЗМЕНИЛОСЬ В ТУННЕЛЯХ")
		Net.BindableEvent("RoundPhase"):Fire("altar", { player = player })
	elseif name:find("AmmoBox") then
		local fn = Net.Bindable("GiveAmmo")
		if fn then
			fn:Invoke(player, GameConfig.Pistol.AmmoPerBox)
		end
	elseif name:find("Battery") then
		local fn = Net.Bindable("GiveBattery")
		if fn then
			fn:Invoke(player, 0.5)
		end
	elseif name:find("Medkit") or name:find("Bandage") then
		local fn = Net.Bindable("HealPlayer")
		if fn then
			fn:Invoke(player, 35)
		end
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Перевязка сделана", 2)
	end

	if model.Parent then
		model:Destroy()
	end
end

local function addPickupPrompt(model)
	local primary = model.PrimaryPart
	if not primary then
		for _, descendant in ipairs(model:GetDescendants()) do
			if descendant:IsA("BasePart") then
				primary = descendant
				break
			end
		end
	end
	if not primary then
		return
	end
	local prompt = model:FindFirstChildOfClass("ProximityPrompt") or primary:FindFirstChildOfClass("ProximityPrompt")
	if not prompt then
		prompt = Instance.new("ProximityPrompt")
		prompt.ActionText = "Подобрать"
		prompt.ObjectText = model.Name
		prompt.HoldDuration = 0.2
		prompt.MaxActivationDistance = 8
		prompt.RequiresLineOfSight = false
	end
	if prompt.Parent ~= primary then
		-- ProximityPrompt обязан жить в BasePart: у шаблонов он может висеть в Model.
		prompt.Parent = primary
	end
	if not round.connected[prompt] then
		round.connected[prompt] = true
		prompt.Triggered:Connect(function(player)
			if not isMember(player) then
				return
			end
			if not canPickup(player) then
				return
			end
			handlePickup(player, model)
		end)
	end
end

-- ===========================================================================
-- РАЗМЕЩЕНИЕ ИНТЕРАКТИВА НА КАРТЕ
-- ===========================================================================
local function wireInteractables()
	local generated = Workspace:FindFirstChild("Map_Generated")
	if not generated then
		return
	end

	for _, descendant in ipairs(generated:GetDescendants()) do
		if descendant:IsA("ProximityPrompt") then
			local host = descendant.Parent
			local owner = host
			while owner and owner.Parent ~= generated and not owner:IsA("Model") do
				owner = owner.Parent
			end
			local name = owner and owner.Name or host.Name
			if name == "SectorValve" then
				connectPrompt(descendant, function(player)
					onValveTurned(player, owner)
				end)
			elseif name == "BulkheadGate" then
				connectPrompt(descendant, openBulkhead)
			elseif name == "CrowbarGate" then
				connectPrompt(descendant, openCrowbarGate)
			end
		end
	end

	-- Крысиная нора: прячем её в самом узком лазе яруса 3.
	local crawl = nil
	for _, instance in ipairs(generated:GetDescendants()) do
		if instance.Name:find("LowCrawl") and instance:IsA("Model") then
			local y = instance:GetPivot().Position.Y
			if y < T.SectorY[2] + 4 then
				crawl = instance
				break
			end
		end
	end
	if crawl then
		local base = crawl:GetPivot()
		local hole = Instance.new("Part")
		hole.Name = "RatHole"
		hole.Size = Vector3.new(2.4, 2.4, 1)
		hole.CFrame = base * CFrame.new(0, 1.2, 0)
		hole.Anchored = true
		hole.CanCollide = false
		hole.CanQuery = false
		hole.Transparency = 1
		hole.Parent = crawl
		local prompt = Instance.new("ProximityPrompt")
		prompt.ActionText = "Вжаться в нору"
		prompt.ObjectText = "Крысиная нора"
		prompt.HoldDuration = 2
		prompt.MaxActivationDistance = 7
		prompt.RequiresLineOfSight = false
		prompt.Parent = hole
		connectPrompt(prompt, onRatHole)
		ratHolePart = hole
	end
end

local function wireExits()
	local generated = Workspace:FindFirstChild("Map_Generated")
	if not generated then
		return
	end
	for _, instance in ipairs(generated:GetDescendants()) do
		if instance.Name == OBJ.ExitTrue and instance:IsA("BasePart") then
			instance.CanCollide = false
			instance.CanTouch = false
			local prompt = ensurePrompt(instance, "Эвакуироваться", "Выход на поверхность", 1.6, 10)
			connectPrompt(prompt, onExitTrue)
		elseif instance.Name == OBJ.ExitFalse and instance:IsA("BasePart") then
			instance.CanCollide = false
			instance.CanTouch = false
			local prompt = ensurePrompt(instance, "Пойти в проём", "Слишком ровный тоннель…", 0.6, 9)
			connectPrompt(prompt, onExitFalse)
		elseif instance.Name == "Blast_Anchor" and instance:IsA("BasePart") then
			local prompt = ensurePrompt(instance, "Заложить C4", "Точка подрыва", 2, 8)
			connectPrompt(prompt, placeC4)
		end
	end
end

-- ===========================================================================
-- КИСЛОРОД И ВОДА
-- ===========================================================================
local function buildWaterBoxes(graph)
	local boxes = {}
	for _, placement in ipairs(graph.sectors[3] and graph.sectors[3].rooms or {}) do
		if placement.n:find("Flooded") or placement.n:find("SecretAltar") then
			table.insert(boxes, {
				x = placement.x,
				z = placement.z,
				hx = math.max(placement.w - 6, 6) / 2,
				hz = math.max(placement.d - 6, 6) / 2,
				top = placement.y + 2.2 + 2.25,
			})
		end
	end
	return boxes
end

local function isInWater(position)
	for _, box in ipairs(round.waterBoxes) do
		if position.Y < box.top
			and math.abs(position.X - box.x) < box.hx
			and math.abs(position.Z - box.z) < box.hz then
			return true
		end
	end
	return false
end

local function updateOxygen(dt)
	for _, player in ipairs(round.members) do
		if player.Parent and player:GetAttribute(ATTR.Escaped) ~= true then
			local humanoid = humanoidOf(player)
			local root = memberRoot(player)
			if humanoid and humanoid.Health > 0 and root then
				local inWater = isInWater(root.Position)
				player:SetAttribute(ATTR.InWater, inWater)
				local oxygen = player:GetAttribute(ATTR.Oxygen) or 1
				if inWater then
					oxygen = math.max(0, oxygen - dt / R.OxygenDrainSeconds)
					if oxygen <= 0 then
						humanoid:TakeDamage(9 * dt)
					end
					if oxygen < R.LowOxygenThreshold and oxygen > 0 then
						if math.random() < 0.02 then
							AudioManager.Play3D("BubbleLoop", root)
						end
					end
				else
					oxygen = math.min(1, oxygen + dt * R.OxygenRefillPerSecond)
				end
				player:SetAttribute(ATTR.Oxygen, oxygen)
			end
		end
	end
end

-- ===========================================================================
-- ЯРУСЫ
-- ===========================================================================
local function sectorFromPosition(position)
	if position.Y > T.SectorY[2] + 12 then
		return 1
	elseif position.Y > T.SectorY[3] + 12 then
		return 2
	end
	return 3
end

local function trackSectors()
	for _, player in ipairs(round.members) do
		local root = memberRoot(player)
		if root and player:GetAttribute(ATTR.Escaped) ~= true then
			local sector = sectorFromPosition(root.Position)
			if player:GetAttribute(ATTR.Sector) ~= sector then
				player:SetAttribute(ATTR.Sector, sector)
				Net.Notify(player, GameConfig.Remotes.NotifyKinds.Sector, sector, GameConfig.GetSectorName(sector))
				Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "ЯРУС " .. sector .. " — " .. GameConfig.GetSectorName(sector), 4)
				if sector == 3 and round.lastSector ~= 3 then
					Net.BindableEvent("RoundPhase"):Fire("sector3", {})
				end
				round.lastSector = sector
			end
		end
	end
end

-- ===========================================================================
-- СТАРТ РАУНДА
-- ===========================================================================
local function deployMembers(members)
	local surface = Workspace:FindFirstChild("Map_Surface")
	for index, player in ipairs(members) do
		local character = player.Character
		local root = character and character:FindFirstChild("HumanoidRootPart")
		if root then
			local marker = surface and surface:FindFirstChild("Spawn_Surface_" .. index)
			local position = marker and marker.Position or Vector3.new(0, 3, 40)
			character:PivotTo(CFrame.new(position + Vector3.new(0, 4, 0)))
		end
		player:SetAttribute(ATTR.Sector, 1)
		player:SetAttribute(ATTR.Oxygen, 1)
		player:SetAttribute(ATTR.InWater, false)
		player:SetAttribute(ATTR.NotesFound, 0)
		player:SetAttribute(ATTR.HasCrowbar, false)
		player:SetAttribute(ATTR.HasIntel, false)
		player:SetAttribute(ATTR.HasC4, false)
		player:SetAttribute(ATTR.HasMap, false)
		player:SetAttribute("HasCursedHeart", false)
	end
end

local function startRound(roomId, members, seed)
	if round.active then
		warn("[RoundDirector] раунд уже идёт, новый старт проигнорирован")
		return
	end

	round.active = true
	round.roomId = roomId
	round.members = members
	round.seed = tonumber(seed) or os.time()
	round.phase = "deploy"
	round.startedAt = os.clock()
	round.valves = 0
	round.bulkheadOpen = false
	round.crowbarGateOpen = false
	round.c4Placed = false
	round.c4Timer = 0
	round.c4Blast = false
	round.timeoutFired = false
	round.escapeDeadline = 0
	round.escaped = {}
	round.connected = {}
	round.lastSector = nil
	objectiveText = "НАЙДИТЕ ЛЮК НА ПОЛЯНЕ И СПУСТИТЕСЬ В ТУННЕЛИ"

	local ok, graph = pcall(function()
		return MapGenerator.Generate(round.seed)
	end)
	if not ok or not graph then
		warn("[RoundDirector] генерация карты не удалась: " .. tostring(graph))
		for _, player in ipairs(members) do
			Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Карта не собралась. Пересоздайте отряд.", 5)
			player:SetAttribute(ATTR.Deployed, false)
		end
		round.active = false
		return
	end
	round.graph = graph
	round.waterBoxes = buildWaterBoxes(graph)

	deployMembers(members)
	wireInteractables()
	wireExits()

	local generated = Workspace:FindFirstChild("Map_Generated")
	if generated then
		for _, descendant in ipairs(generated:GetDescendants()) do
			if CollectionService:HasTag(descendant, TAGS.Pickup) then
				addPickupPrompt(descendant)
			end
		end
	end

	AudioManager.PlayLoop("TunnelDrone", Workspace:FindFirstChild("AudioSources") or Workspace)
	setSquadAttribute(ATTR.ValvesTurned, 0)
	setSquadAttribute(ATTR.BulkheadOpen, false)
	broadcastObjective(objectiveText)
	Net.BindableEvent("RoundPhase"):Fire("deploy", { roomId = roomId, seed = round.seed })
	notifyMembers("Высадка. Люк на поляне — вход в туннели Кути.", 5)
	warn(string.format("[RoundDirector] раунд %s стартовал: сид %d, бойцов %d", tostring(roomId), round.seed, #members))
end

Net.BindableEvent("StartRound").Event:Connect(function(roomId, members, seed)
	-- Генерация карты — тяжёлая операция: не держим обработчик LobbyManager.
	task.spawn(startRound, roomId, members, seed)
end)

-- ===========================================================================
-- ГЛАВНЫЙ ЦИКЛ
-- ===========================================================================
local sectorTimer = 0
local oxygenTimer = 0

RunService.Heartbeat:Connect(function(dt)
	if not round.active then
		return
	end

	sectorTimer += dt
	oxygenTimer += dt
	if sectorTimer >= 0.5 then
		sectorTimer = 0
		trackSectors()
		-- Отсев: если отряд полностью выбыл — концовка «Погребённые заживо».
		local alive = aliveMembers()
		if #alive == 0 then
			Net.BindableEvent("RequestEnding"):Fire(GameConfig.Endings.Buried.Id, nil, "отряд погиб")
			return
		end
	end

	if oxygenTimer >= 0.2 then
		updateOxygen(oxygenTimer)
		oxygenTimer = 0
	end

	if round.c4Placed and round.c4Timer > 0 and not round.c4Blast then
		round.c4Timer -= dt
		local whole = math.max(0, math.floor(round.c4Timer))
		if whole ~= round.c4Shown then
			round.c4Shown = whole
			setSquadAttribute(ATTR.C4Timer, whole)
		end
		if round.c4Timer <= 0 then
			detonateC4()
		end
	end

	if round.escapeDeadline > 0 and os.clock() > round.escapeDeadline then
		round.escapeDeadline = 0
		Net.BindableEvent("RequestEnding"):Fire(GameConfig.Endings.Buried.Id, nil, "не успели выйти")
	end

	if os.clock() - round.startedAt > SESSION.RoundTimeLimit and not round.timeoutFired then
		round.timeoutFired = true
		Net.BindableEvent("RequestEnding"):Fire(GameConfig.Endings.Buried.Id, nil, "лимит времени")
	end
end)

-- ===========================================================================
-- СБРОС ПОСЛЕ КОНЦОВКИ
-- ===========================================================================
Net.BindableEvent("RoundPhase").Event:Connect(function(phase, data)
	if phase == "over" then
		round.active = false
		round.members = {}
		round.graph = nil
		round.phase = "idle"
		round.connected = {}
		round.waterBoxes = {}
		ratHolePart = nil
	end
end)

Players.PlayerRemoving:Connect(function(player)
	if round.active then
		local index = table.find(round.members, player)
		if index then
			table.remove(round.members, index)
		end
	end
end)

warn("[RoundDirector] готов: карта, цели, кислород, C4, выходы")
