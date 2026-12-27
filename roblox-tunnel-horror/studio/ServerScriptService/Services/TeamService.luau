--!strict
--[[
	TeamService — этап 5: командные задачи, из которых складываются концовки.

	Куда положить: ServerScriptService/GameServer/Services/TeamService  (ModuleScript)

	Что берётся из готовой карты (ничего не дорисовываем):
		• QuestItem: OldPaperMap_Pickup (карта), Intel_Documents (документы),
		  Explosives_C4 (взрывчатка), RitualNote_1..3 (три записки ритуала);
		• BlastAnchor + QuestTarget «Blast_Anchor» (Planted, Timer) — сюда ставится C4;
		• C4EscapeDoor (OpensOnC4) — открывается после взрыва;
		• CursedHeart (Shootable, InvulnerableWithoutNotes, RequiresNotes = 3) —
		  сердце становится уязвимым только когда собраны все три записки.

	Правила:
		• предмет забирает любой игрок, но он становится КОМАНДНЫМ (флаг на матч);
		• записки показывают текст в субтитрах у всех (Remotes/PickupItem);
		• C4 взрывается через Timer секунд, калечит всех в радиусе и открывает дверь;
		• сердце: пока записок < 3 — выстрелы не проходят, с 3 записками — 120 HP.
	Состояние команды уходит клиентам в обычном пакете PlayerStats (notes/map/docs/c4/objective).
]]

local Players = game:GetService("Players")
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = require(script.Parent:WaitForChild("PlayerState"))
local NpcFactory = require(script.Parent:WaitForChild("NpcFactory"))

local TeamService = {}

local S5 = Config.STAGE5
local T = S5.team

export type TeamFlags = {
	notes: number,
	hasMap: boolean,
	hasDocs: boolean,
	hasC4: boolean,
	objective: string,
	c4Timer: number,
}

export type TeamEvent = {
	kind: string, -- "notes" | "map" | "docs" | "c4" | "blast" | "heart"
	endingId: number?,
	text: string?,
}

local flags: TeamFlags = {
	notes = 0,
	hasMap = false,
	hasDocs = false,
	hasC4 = false,
	objective = T.objectiveDefault,
	c4Timer = 0,
}

local noteTexts: { [number]: string } = {}
local listeners: { (event: TeamEvent) -> () } = {}
local consumed: { [Instance]: boolean } = {}
local c4Planted: boolean = false
local blastDone: boolean = false
local c4Thread: number = 0
local matchActive: boolean = false

-- ---------------------------------------------------------------- события
function TeamService.onEvent(listener: (event: TeamEvent) -> ()): ()
	table.insert(listeners, listener)
end

local function fire(event: TeamEvent): ()
	for _, listener in ipairs(listeners) do
		task.spawn(listener, event)
	end
end

function TeamService.flags(): TeamFlags
	return flags
end

function TeamService.isBlastDone(): boolean
	return blastDone
end

-- forward declaration: сердце описано ниже, но взводить его нужно уже при сборе записок
local refreshHeart: () -> () = function() end

local function refreshObjective(): ()
	if blastDone then
		flags.objective = T.objectiveC4Planted
	elseif c4Planted then
		flags.objective = T.objectiveC4Planted
	elseif flags.notes >= T.notesRequired then
		flags.objective = T.objectiveHeart
	elseif flags.hasC4 then
		flags.objective = T.objectiveC4
	elseif flags.hasMap then
		flags.objective = T.objectiveExitTrue
	else
		flags.objective = T.objectiveDefault
	end
end

local function broadcastObjective(): ()
	refreshObjective()
	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil and state.inMatch then
			PlayerState.broadcast(state, true)
		end
	end
end

-- ---------------------------------------------------------------- квестовые предметы
local function partOf(instance: Instance): BasePart?
	if instance:IsA("BasePart") then
		return instance
	end
	local primary = (instance :: any).PrimaryPart
	if primary ~= nil and primary:IsA("BasePart") then
		return primary
	end
	return instance:FindFirstChildWhichIsA("BasePart", true)
end

local function ensurePrompt(model: Instance, actionText: string): ProximityPrompt?
	local existing = model:FindFirstChild("QuestPrompt", true)
	if existing ~= nil and existing:IsA("ProximityPrompt") then
		return existing
	end
	local host = partOf(model)
	if host == nil then
		return nil
	end
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "QuestPrompt"
	prompt.ActionText = actionText
	prompt.ObjectText = model.Name
	prompt.HoldDuration = 0.35
	prompt.MaxActivationDistance = 9
	prompt.RequiresLineOfSight = false
	prompt.Parent = host
	return prompt
end

local function hideModel(model: Instance): ()
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("BasePart") then
			descendant.Transparency = 1
			descendant.CanCollide = false
			descendant.CanTouch = false
		elseif descendant:IsA("ProximityPrompt") then
			descendant.Enabled = false
		end
	end
end

local function restoreModel(model: Instance): ()
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("BasePart") then
			descendant.Transparency = 0
			descendant.CanCollide = true
			descendant.CanTouch = true
		elseif descendant:IsA("ProximityPrompt") then
			descendant.Enabled = true
		end
	end
end

local function takeItem(player: Player, model: Instance): boolean
	local state = PlayerState.tryGet(player)
	if state == nil or not state.inMatch then
		return false
	end
	if consumed[model] then
		return false
	end

	local itemId = model:GetAttribute("ItemId")
	local noteIndex = tonumber(model:GetAttribute("NoteIndex"))
	if noteIndex ~= nil and noteIndex > 0 then
		flags.notes = math.min(T.notesRequired, flags.notes + 1)
		local text = tostring(model:GetAttribute("NoteText") or "")
		noteTexts[noteIndex] = text
		fire({ kind = "notes", text = text, endingId = if flags.notes >= T.notesRequired then 3 else nil })
		Net.pickupItem():FireAllClients({ kind = "note", index = noteIndex, text = text, notes = flags.notes })
		Net.notifyAll("Записка " .. flags.notes .. "/" .. T.notesRequired .. " найдена", "info")
	elseif itemId == "OldPaperMap" then
		flags.hasMap = true
		Net.pickupItem():FireAllClients({ kind = "map", text = "Старая карта туннелей" })
		Net.notifyAll("Найдена старая карта — настоящий выход отмечен", "info")
	elseif itemId == "Intel_Documents" then
		flags.hasDocs = true
		Net.pickupItem():FireAllClients({ kind = "docs", text = "Документы командира" })
		Net.notifyAll("Документы у команды — эвакуация будет не напрасной", "info")
	elseif itemId == "Explosives_C4" then
		flags.hasC4 = true
		Net.pickupItem():FireAllClients({ kind = "c4", text = "Заряд C4" })
		Net.notifyAll("C4 у команды — можно заложить заряд на опоре", "info")
	else
		Net.notifyAll("Найден предмет: " .. model.Name, "info")
	end

	consumed[model] = true
	hideModel(model)
	broadcastObjective()
	-- после третьей записки сердце становится уязвимым (атрибут Health)
	refreshHeart()
	return true
end

local function bindQuestItem(instance: Instance): ()
	if instance:GetAttribute("QuestBound") == true then
		return
	end
	local itemId = instance:GetAttribute("ItemId")
	if typeof(itemId) ~= "string" then
		return
	end
	local actionText = if instance:GetAttribute("NoteIndex") ~= nil then "Прочитать записку" else "Забрать"
	local prompt = ensurePrompt(instance, actionText)
	if prompt == nil then
		warn("[TeamService] у «" .. instance.Name .. "» нет BasePart — промпт не повесить")
		return
	end
	instance:SetAttribute("QuestBound", true)
	prompt.Triggered:Connect(function(player: Player)
		takeItem(player, instance)
	end)
end

-- ---------------------------------------------------------------- C4
local function blast(): ()
	blastDone = true
	c4Planted = false
	flags.c4Timer = 0
	refreshObjective()

	local anchor = Workspace:FindFirstChild("Blast_Anchor", true)
	local center = Vector3.zero
	if anchor ~= nil and anchor:IsA("BasePart") then
		center = anchor.Position
	end

	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil and state.inMatch and PlayerState.isAlive(state) then
			local character = PlayerState.character(state)
			local root = if character ~= nil then character:FindFirstChild("HumanoidRootPart") else nil
			local humanoid = PlayerState.humanoid(state)
			if root ~= nil and root:IsA("BasePart") and humanoid ~= nil then
				local distance = (root.Position - center).Magnitude
				if distance <= T.c4DamageRadius then
					local scale = 1 - 0.5 * (distance / math.max(1, T.c4DamageRadius))
					humanoid:TakeDamage(T.c4Damage * scale)
				end
			end
		end
	end

	NpcFactory.playSoundAt("C4_Explosion", center, 1, 200)
	Net.trapTriggered():FireAllClients({ trap = "C4Blast", position = center, radius = T.c4DamageRadius })
	Net.notifyAll("Взрыв! Несущая опора разрушена — туннели складываются", "error")
	fire({ kind = "blast", text = "C4 взорван" })

	-- открываем дверь побега
	for _, door in ipairs(CollectionService:GetTagged("C4EscapeDoor")) do
		if door:IsA("BasePart") then
			door.CanCollide = false
			TweenService:Create(door, TweenInfo.new(0.6), { Transparency = 1 }):Play()
		elseif door:IsA("Model") then
			for _, part in ipairs(door:GetDescendants()) do
				if part:IsA("BasePart") then
					part.CanCollide = false
					TweenService:Create(part, TweenInfo.new(0.6), { Transparency = 1 }):Play()
				end
			end
		end
	end
	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil then
			PlayerState.broadcast(state, true)
		end
	end
end

local function plantC4(player: Player): ()
	local state = PlayerState.tryGet(player)
	if state == nil or not state.inMatch then
		return
	end
	if not flags.hasC4 then
		Net.notify(player, "Нужен заряд C4 (лежит в комнате хранения)", "warn")
		return
	end
	if c4Planted or blastDone then
		return
	end

	local anchor = Workspace:FindFirstChild("Blast_Anchor", true)
	local timer = T.c4TimerFallback
	if anchor ~= nil then
		anchor:SetAttribute("Planted", true)
		timer = tonumber(anchor:GetAttribute("Timer")) or timer
	end
	c4Planted = true
	flags.c4Timer = timer
	c4Thread += 1
	local thread = c4Thread
	refreshObjective()
	Net.notifyAll("C4 заложен: " .. math.floor(timer) .. " c до взрыва — уходите!", "error")
	fire({ kind = "c4", text = "C4 planted" })
	for _, other in ipairs(Players:GetPlayers()) do
		local otherState = PlayerState.tryGet(other)
		if otherState ~= nil then
			PlayerState.broadcast(otherState, true)
		end
	end

	task.spawn(function()
		local remaining = timer
		while remaining > 0 and thread == c4Thread and matchActive do
			task.wait(1)
			remaining -= 1
			flags.c4Timer = math.max(0, remaining)
			for _, other in ipairs(Players:GetPlayers()) do
				local otherState = PlayerState.tryGet(other)
				if otherState ~= nil and otherState.inMatch then
					PlayerState.broadcast(otherState, true)
				end
			end
		end
		if thread == c4Thread and matchActive and not blastDone then
			blast()
		end
	end)
end

-- ---------------------------------------------------------------- сердце
local function heartInstance(): Instance?
	return Workspace:FindFirstChild("CursedHeart", true)
end

refreshHeart = function(): ()
	local heart = heartInstance()
	if heart == nil then
		return
	end
	if heart:GetAttribute("Destroyed") == true then
		return
	end
	if flags.notes >= T.notesRequired then
		if heart:GetAttribute("Health") == nil then
			heart:SetAttribute("Health", 120)
		end
	else
		-- без трёх записок сердце неуязвимо: убираем Health, чтобы выстрелы не проходили
		if heart:GetAttribute("Health") ~= nil then
			heart:SetAttribute("Health", nil)
		end
	end
end

local heartWatched: boolean = false

local function watchHeart(): ()
	local heart = heartInstance()
	if heart == nil then
		warn("[TeamService] CursedHeart не найден — концовка 3 недоступна")
		return
	end
	if not heartWatched then
		heartWatched = true
		heart:GetAttributeChangedSignal("Destroyed"):Connect(function()
			if heart:GetAttribute("Destroyed") == true then
				Net.notifyAll("Проклятое сердце уничтожено — проклятие снято", "info")
				fire({ kind = "heart", endingId = 3, text = "Сердце уничтожено" })
			end
		end)
	end
	refreshHeart()
end

-- ---------------------------------------------------------------- матч
local function resetForMatch(): ()
	flags = {
		notes = 0,
		hasMap = false,
		hasDocs = false,
		hasC4 = false,
		objective = T.objectiveDefault,
		c4Timer = 0,
	}
	noteTexts = {}
	c4Planted = false
	blastDone = false
	c4Thread += 1

	for instance in pairs(consumed) do
		if instance.Parent ~= nil then
			restoreModel(instance)
			instance:SetAttribute("QuestBound", true)
		end
	end
	table.clear(consumed)

	local anchor = Workspace:FindFirstChild("Blast_Anchor", true)
	if anchor ~= nil then
		anchor:SetAttribute("Planted", false)
	end
	for _, door in ipairs(CollectionService:GetTagged("C4EscapeDoor")) do
		if door:IsA("BasePart") then
			door.CanCollide = true
			door.Transparency = 0
		elseif door:IsA("Model") then
			for _, part in ipairs(door:GetDescendants()) do
				if part:IsA("BasePart") then
					part.CanCollide = true
					part.Transparency = 0
				end
			end
		end
	end

	if not heartWatched then
		watchHeart()
	else
		local heart = heartInstance()
		if heart ~= nil then
			heart:SetAttribute("Destroyed", false)
			heart:SetAttribute("Health", nil)
		end
		refreshHeart()
	end
	refreshObjective()
end

function TeamService.init(matchApi: {
	onMatchStart: (callback: (roster: { any }, mode: Config.LobbyMode) -> ()) -> (),
	onMatchEnd: (callback: () -> ()) -> (),
}): ()
	for _, instance in ipairs(CollectionService:GetTagged("QuestItem")) do
		bindQuestItem(instance)
	end
	CollectionService:GetInstanceAddedSignal("QuestItem"):Connect(bindQuestItem)

	-- промпт «Заложить C4» на опоре
	local anchor = Workspace:FindFirstChild("Blast_Anchor", true)
	if anchor ~= nil then
		local host = partOf(anchor)
		if host ~= nil then
			local prompt = Instance.new("ProximityPrompt")
			prompt.Name = "C4Prompt"
			prompt.ActionText = "Заложить C4"
			prompt.ObjectText = "Несущая опора"
			prompt.HoldDuration = 2.2
			prompt.MaxActivationDistance = 9
			prompt.RequiresLineOfSight = false
			prompt.Parent = host
			prompt.Triggered:Connect(plantC4)
		end
	end

	PlayerState.setTeamProvider(function()
		return {
			notes = flags.notes,
			hasMap = flags.hasMap,
			hasDocs = flags.hasDocs,
			hasC4 = flags.hasC4,
			objective = flags.objective,
			c4Timer = flags.c4Timer,
		}
	end)

	matchApi.onMatchStart(function()
		matchActive = true
		resetForMatch()
		print("[TeamService] матч: предметы сброшены, цель — «" .. flags.objective .. "»")
	end)

	matchApi.onMatchEnd(function()
		matchActive = false
		c4Thread += 1
		flags.c4Timer = 0
	end)

	print("[TeamService] готов: записки 0/" .. T.notesRequired .. ", C4 " .. T.c4TimerFallback
		.. " c, радиус взрыва " .. T.c4DamageRadius .. " studs")
end

return TeamService
