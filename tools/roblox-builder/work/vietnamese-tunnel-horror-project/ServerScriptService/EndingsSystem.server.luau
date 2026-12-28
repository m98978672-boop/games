-- ServerScriptService/EndingsSystem (Script)
-- Сюжетные предметы и цели, ворота, C4 с 45-секундным побегом, рация/вертолёт и все 5 концовок.
-- Сюжетные ProximityPrompt (ItemId на деталях из билдера) обрабатывает только этот скрипт;
-- патроны/батареи/карту по-прежнему выдаёт EquipmentSystem. Прогресс концовок хранится атрибутами
-- на ServerStorage/EndingsProgress и дублируется в DataStore (в Studio тихо откатывается к памяти).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local TweenService = game:GetService("TweenService")
local ProximityPromptService = game:GetService("ProximityPromptService")
local DataStoreService = game:GetService("DataStoreService")

local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Bindables = ServerStorage:WaitForChild("Bindables")
local Notify = Remotes:WaitForChild("Notify")
local PlaySoundRemote = Remotes:WaitForChild("PlaySound")
local CameraShakeRemote = Remotes:WaitForChild("CameraShake")
local ShowEndingRemote = Remotes:WaitForChild("ShowEnding")
local NoiseEvent = Bindables:WaitForChild("NoiseEvent")
local DeploySquad = Bindables:WaitForChild("DeploySquad")
local ShootableHit = Bindables:WaitForChild("ShootableHit")
local ItemCollected = Bindables:WaitForChild("ItemCollected")

local TITLES = {
	[1] = "Эвакуация на рассвете",
	[2] = "Погребённые заживо",
	[3] = "Тайна проклятия",
	[4] = "Крысиная нора",
	[5] = "Ложный выход",
}
local TEXTS = {
	[1] = "Вертолёт уносит отряд над джунглями. Разведданные у командира, туннели остаются позади — в темноте, которая теперь навсегда останется там.",
	[2] = "Земля содрогается. Ты вырываешься на поверхность за миг до обвала — и туннели Кути глотают свой секрет.",
	[3] = "Проклятое сердце раскалывается от выстрела. Шёпот смолкает... но что-то прямо перед тобой всё ещё дышит.",
	[4] = "Винт вертолёта — и земля уходит вниз. Ты спасся. А внизу, в темноте, ещё горят фонари твоих друзей.",
	[5] = "Фонарь гаснет последним. Туннели Кути не отпускают тех, кто не вышел к рассвету.",
}

---------------------------------------------------------------- ПРОГРЕСС КОНЦОВОК
local progress = ServerStorage:FindFirstChild("EndingsProgress")
if not progress then
	progress = Instance.new("Folder")
	progress.Name = "EndingsProgress"
	progress.Parent = ServerStorage
end
local unlocked = {}
for i = 1, 5 do unlocked[i] = progress:GetAttribute("Ending" .. i) == true end

local endingsStore
pcall(function() endingsStore = DataStoreService:GetDataStore("VietTunnelsEndings_v1") end)

local function countUnlocked()
	local n = 0
	for i = 1, 5 do if unlocked[i] then n += 1 end end
	return n
end

local function updateBoard()
	local lobby = workspace:FindFirstChild("Map_Lobby")
	local board = lobby and lobby:FindFirstChild("EndingsBoard", true)
	local gui = board and (board:FindFirstChildWhichIsA("SurfaceGui", true))
	local label = gui and gui:FindFirstChildWhichIsA("TextLabel", true)
	if label then
		label.Text = "Открыто концовок: " .. countUnlocked() .. " / 5"
	end
end

local function loadPlayerProgress(player)
	if not endingsStore then return end
	local ok, data = pcall(function() return endingsStore:GetAsync("u_" .. player.UserId) end)
	if ok and typeof(data) == "table" then
		for i = 1, 5 do
			if data[i] then unlocked[i] = true end
		end
		updateBoard()
	end
end

Players.PlayerAdded:Connect(loadPlayerProgress)
for _, p in ipairs(Players:GetPlayers()) do task.spawn(loadPlayerProgress, p) end

local function unlockEnding(id)
	if unlocked[id] then return end
	unlocked[id] = true
	progress:SetAttribute("Ending" .. id, true)
	updateBoard()
	if endingsStore then
		for _, p in ipairs(Players:GetPlayers()) do
			task.spawn(function()
				pcall(function()
					endingsStore:SetAsync("u_" .. p.UserId, unlocked)
				end)
			end)
		end
	end
end
updateBoard()

---------------------------------------------------------------- СОСТОЯНИЕ ЗАБЕГА
local valvesTurned = 0
local radioCalled = false
local blastActive = false
local ended = {} -- Player -> true (концовка уже показана)
local lastSquad = {}
local runWasAlive = false
local exitCooldown = {}

local function aliveChar(player)
	local ch = player and player.Character
	if not ch then return nil, nil end
	local hum = ch:FindFirstChildOfClass("Humanoid")
	local root = ch:FindFirstChild("HumanoidRootPart")
	if not hum or not root or hum.Health <= 0 then return nil, nil end
	return hum, root
end

local function deployedPlayers()
	local list = {}
	for _, p in ipairs(Players:GetPlayers()) do
		if p:GetAttribute("Deployed") then table.insert(list, p) end
	end
	return list
end

local function notify(p, text) Notify:FireClient(p, text) end
local function notifySquad(text)
	for _, p in ipairs(deployedPlayers()) do notify(p, text) end
end
local function sound(name, position) PlaySoundRemote:FireAllClients(name, position) end

local function burstFX(position, color, count, size)
	local part = Instance.new("Part")
	part.Name = "FXBurst"
	part.Anchored = true
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	part.Transparency = 1
	part.Size = Vector3.one * 0.2
	part.Position = position
	part.Parent = workspace
	local emitter = Instance.new("ParticleEmitter")
	emitter.Color = ColorSequence.new(color)
	emitter.Size = NumberSequence.new(size or 0.8, (size or 0.8) * 3)
	emitter.Transparency = NumberSequence.new(0.5, 1)
	emitter.Lifetime = NumberRange.new(0.6, 1.4)
	emitter.Speed = NumberRange.new(1, 5)
	emitter.SpreadAngle = Vector2.new(180, 180)
	emitter.LightInfluence = 0
	emitter.Parent = part
	emitter:Emit(count or 12)
	task.delay(2.5, function() if part.Parent then part:Destroy() end end)
end

local function blastFX(position)
	burstFX(position, Color3.fromRGB(210, 160, 100), 22, 1.2)
	burstFX(position, Color3.fromRGB(70, 65, 60), 18, 1.8)
	local ball = Instance.new("Part")
	ball.Shape = Enum.PartType.Ball
	ball.Name = "BlastBall"
	ball.Anchored = true
	ball.CanCollide = false
	ball.CanTouch = false
	ball.CanQuery = false
	ball.CastShadow = false
	ball.Material = Enum.Material.Neon
	ball.Color = Color3.fromRGB(255, 170, 80)
	ball.Transparency = 0.35
	ball.Size = Vector3.one * 2
	ball.Position = position
	ball.Parent = workspace
	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(255, 175, 90)
	light.Range = 34
	light.Brightness = 6
	light.Parent = ball
	TweenService:Create(ball, TweenInfo.new(0.4, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
		{Size = Vector3.one * 13, Transparency = 1}):Play()
	task.delay(0.5, function() if ball.Parent then ball:Destroy() end end)
end


local function fireEnding(player, id)
	if not player or ended[player] then return end
	ended[player] = true
	local rootPart = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	local rootPos = rootPart and rootPart.Position or nil
	if id == 3 or id == 5 then
		PlaySoundRemote:FireClient(player, "JumpscareSting", rootPos)
	elseif id == 1 then
		PlaySoundRemote:FireClient(player, "HeliFar", rootPos)
	end
	unlockEnding(id)
	ShowEndingRemote:FireClient(player, id, TITLES[id], TEXTS[id])
	if id == 5 then
		local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
		if hum and hum.Health > 0 then hum.Health = 0 end
	end
end

local function resetRunState()
	valvesTurned = 0
	radioCalled = false
	blastActive = false
	workspace:SetAttribute("ValvesTurned", 0)
	workspace:SetAttribute("RadioCalled", false)
	workspace:SetAttribute("BlastEndsAt", 0)
	ended = {}
	exitCooldown = {}
	runWasAlive = false
end

DeploySquad.Event:Connect(function(squad)
	resetRunState()
	lastSquad = squad or {}
	for _, p in ipairs(lastSquad) do
		p:SetAttribute("HasRustKey", false)
		p:SetAttribute("HasIntel", false)
		p:SetAttribute("HasC4", false)
		p:SetAttribute("RitualNotes", 0)
	end
end)

---------------------------------------------------------------- ВОРОТА
local function findRuntimeModel(name)
	local root = workspace:FindFirstChild("Map_Runtime")
	if not root then return nil end
	for _, d in ipairs(root:GetDescendants()) do
		if d:IsA("Model") and d.Name == name then return d end
	end
	return nil
end

local function openGate(name)
	local gate = findRuntimeModel(name)
	if not gate then return end
	local door = gate.PrimaryPart or gate:FindFirstChild("Door", true)
	if not door then return end
	door.CanCollide = false
	sound("Valve", door.Position)
	local target = door.CFrame * CFrame.new(0, 6, 0)
	TweenService:Create(door, TweenInfo.new(1.4, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {CFrame = target}):Play()
end

---------------------------------------------------------------- ВЗРЫВ C4 (концовка 2)
local function startBlast(anchorPos)
	blastActive = true
	workspace:SetAttribute("BlastEndsAt", workspace:GetServerTimeNow() + 45)
	notifySquad("C4 заложена! 45 секунд — БЕГИТЕ К ВЫХОДУ!")
	sound("Trap_FalseCollapse", anchorPos)
	NoiseEvent:Fire(anchorPos, 140, "Big")
	task.spawn(function()
		local warned = {[30] = true, [15] = true, [5] = true}
		while blastActive do
			task.wait(1)
			if not blastActive then return end
			local left = 45 - (os.clock() - (startBlast.at or os.clock()))
			for mark in pairs(warned) do
				if left <= mark and left > mark - 1.2 then
					notifySquad("Обвал через " .. mark .. " сек!")
					for _, p in ipairs(deployedPlayers()) do
						CameraShakeRemote:FireClient(p, 0.5, 0.5)
					end
				end
			end
		end
	end)
	task.delay(45, function()
		if not blastActive then return end
		blastActive = false
		workspace:SetAttribute("BlastEndsAt", 0)
		sound("GrenadeBlast", anchorPos)
		blastFX(anchorPos)
		NoiseEvent:Fire(anchorPos, 160, "Big")
		for _, p in ipairs(deployedPlayers()) do
			if not ended[p] then
				local _, root = aliveChar(p)
				if root and root.Position.Y < -60 then
					fireEnding(p, 5)
				else
					notify(p, "Обвал позади. Туннели обрушились.")
				end
			end
		end
	end)
end

---------------------------------------------------------------- СЮЖЕТНЫЕ ПРЕДМЕТЫ
local STORY_ITEMS = {
	RustKey_Crowbar = true, Intel_Documents = true, Explosives_C4 = true,
	RitualNote_1 = true, RitualNote_2 = true, RitualNote_3 = true,
	SectorValve = true, Blast_Anchor = true, ExtractionRadio = true,
	Gate_RustKey = true, BulkheadGate = true, HatchDown = true,
}

local function consumeModel(prompt)
	prompt.Enabled = false
	local model = prompt.Parent and prompt.Parent:FindFirstAncestorOfClass("Model")
	if model then task.delay(0.1, function() if model.Parent then model:Destroy() end end) end
end

ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
	local itemId = prompt:GetAttribute("ItemId")
	if not itemId or not STORY_ITEMS[itemId] then return end
	local hum, root = aliveChar(player)
	if not hum then return end
	if not player:GetAttribute("Deployed") and itemId ~= "ExtractionRadio" then return end
	local part = prompt.Parent
	if not part or (root.Position - part.Position).Magnitude > prompt.MaxActivationDistance + 4 then return end

	if itemId == "HatchDown" then
		-- спуск по шахте: переносим к выходу S1_Shaft на дне (лестница рядом — можно и по ней)
		local runtime = workspace:FindFirstChild("Map_Runtime")
		local s1 = runtime and runtime:FindFirstChild("Sector1")
		local shaft = s1 and s1:FindFirstChild("S1_Shaft")
		local exitPart = shaft and shaft:FindFirstChild("ExitPoint", true)
		if exitPart then
			local cf = exitPart.CFrame
			root.AssemblyLinearVelocity = Vector3.zero
			root.CFrame = CFrame.lookAt(cf.Position + Vector3.new(0, 4, 0), cf.Position + cf.LookVector + Vector3.new(0, 4, 0))
			sound("Valve", part.Position)
			notify(player, "Ты на дне шахты. Вперёд по туннелю")
		end

	elseif itemId == "RustKey_Crowbar" then
		player:SetAttribute("HasRustKey", true)
		consumeModel(prompt)
		sound("Pickup", part.Position)
		notify(player, "Ржавый ключ-монтировка. Им можно открыть засов в Сектор 2")
		ItemCollected:Fire(player, itemId)

	elseif itemId == "Intel_Documents" then
		player:SetAttribute("HasIntel", true)
		consumeModel(prompt)
		sound("Pickup", part.Position)
		notifySquad("Разведданные у отряда! Теперь — к выходу и рации на поляне")
		ItemCollected:Fire(player, itemId)

	elseif string.sub(itemId, 1, 11) == "RitualNote_" then
		local idx = tonumber(string.sub(itemId, 12)) or 0
		local got = player:GetAttribute("RitualNotes") or 0
		player:SetAttribute("RitualNotes", got + 1)
		consumeModel(prompt)
		sound("Whisper", part.Position)
		notify(player, "Ритуальная записка " .. idx .. "/3 прочитана (" .. (got + 1) .. "/3)")
		ItemCollected:Fire(player, itemId)

	elseif itemId == "Explosives_C4" then
		player:SetAttribute("HasC4", true)
		consumeModel(prompt)
		sound("Pickup", part.Position)
		notify(player, "Взрывчатка C4. Точка закладки — несущая опора в Глубоком секторе")
		ItemCollected:Fire(player, itemId)

	elseif itemId == "SectorValve" then
		local model = part:FindFirstAncestorOfClass("Model")
		if model and model:GetAttribute("Turned") then return end
		if model then model:SetAttribute("Turned", true) end
		prompt.Enabled = false
		valvesTurned += 1
		workspace:SetAttribute("ValvesTurned", valvesTurned)
		-- крутим колесо вентиля, если оно найдено в модели
		local wheel = model and model:FindFirstChild("Wheel", true)
		if wheel and wheel:IsA("BasePart") then
			TweenService:Create(wheel, TweenInfo.new(2, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
				{CFrame = wheel.CFrame * CFrame.Angles(0, 0, math.rad(360))}):Play()
		end
		sound("Valve", part.Position)
		NoiseEvent:Fire(part.Position, 110, "Big")
		notifySquad("Вентиль повёрнут: " .. valvesTurned .. "/3. Скрип слышат все...")
		ItemCollected:Fire(player, itemId)
		if valvesTurned >= 3 then
			openGate("BulkheadGate")
			notifySquad("Гермодверь ОТКРЫТА! Путь в Сектор 3 свободен")
		end

	elseif itemId == "Gate_RustKey" then
		local hasKey = player:GetAttribute("HasRustKey") == true
		if not hasKey then
			for _, p in ipairs(deployedPlayers()) do
				if p:GetAttribute("HasRustKey") then hasKey = true break end
			end
		end
		if hasKey then
			prompt.Enabled = false
			openGate("Gate_RustKey")
			notifySquad("Засов открыт ключом! Вперёд, в Сектор 2")
		else
			notify(player, "Заперто. Нужен ржавый ключ-монтировка из веток Сектора 1")
			sound("Valve", part.Position)
		end

	elseif itemId == "BulkheadGate" then
		notify(player, "Гермодверь. Повёрнуто вентилей: " .. valvesTurned .. "/3 — ищи вентили в ветках Сектора 2")
		sound("Valve", part.Position)

	elseif itemId == "Blast_Anchor" then
		if blastActive then return end
		if player:GetAttribute("HasC4") then
			player:SetAttribute("HasC4", false)
			startBlast.at = os.clock()
			startBlast(part.Position)
			ItemCollected:Fire(player, itemId)
		else
			notify(player, "Нужна взрывчатка C4 (Склад в Секторе 2)")
		end

	elseif itemId == "ExtractionRadio" then
		if radioCalled then
			notify(player, "Вертолёт уже в пути — все в зону посадки!")
			return
		end
		if player:GetAttribute("HasIntel") == true then
			radioCalled = true
			workspace:SetAttribute("RadioCalled", true)
			sound("HeliFar", part.Position)
			notifySquad("Рация: вертолёт вылетел! ВСЕ — в зону посадки на поляне!")
		else
			local anyIntel = false
			for _, p in ipairs(deployedPlayers()) do
				if p:GetAttribute("HasIntel") then anyIntel = true break end
			end
			if anyIntel then
				radioCalled = true
			workspace:SetAttribute("RadioCalled", true)
				sound("HeliFar", part.Position)
				notifySquad("Рация: вертолёт вылетел! ВСЕ — в зону посадки на поляне!")
			else
				notify(player, "Без разведданных вертолёт не прилетит. Intel — в Штабе (Сектор 2)")
				sound("PistolEmpty", part.Position)
			end
		end
	end
end)

---------------------------------------------------------------- СЕРДЦЕ (концовка 3)
ShootableHit.Event:Connect(function(player, hit)
	if not hit or hit:GetAttribute("Shootable") ~= "CursedHeart" then return end
	local notes = player:GetAttribute("RitualNotes") or 0
	if notes >= 3 then
		sound("MonsterRoar", hit.Position)
		for _, p in ipairs(deployedPlayers()) do
			CameraShakeRemote:FireClient(p, 0.9, 0.8)
			fireEnding(p, 3)
		end
	else
		notify(player, "Сердце не поддаётся... Нужны все 3 ритуальные записки (у тебя " .. notes .. "/3)")
	end
end)

---------------------------------------------------------------- ВЫХОДЫ И ЭВАКУАЦИЯ
local function teleportToExtraction(player)
	local extraction = workspace:FindFirstChild("Map_Extraction")
	local idx = player:GetAttribute("Role") or 1
	local marker = extraction and extraction:FindFirstChild("Spawn" .. idx, true)
	local _, root = aliveChar(player)
	if not root then return end
	if marker and marker:IsA("BasePart") then
		local cf = marker.CFrame
		root.CFrame = CFrame.new(cf.Position + Vector3.new(0, 3, 0), cf.Position + cf.LookVector)
	else
		root.CFrame = CFrame.new(0, 5, 40)
	end
end

local processedExitParts = setmetatable({}, {__mode = "k"})
local function watchExitPart(part)
	if processedExitParts[part] then return end
	processedExitParts[part] = true
	part.CanTouch = true
	part.Touched:Connect(function(hit)
		if hit.Name ~= "HumanoidRootPart" then return end
		local character = hit:FindFirstAncestorOfClass("Model")
		local player = character and Players:GetPlayerFromCharacter(character)
		if not player or not player:GetAttribute("Deployed") or ended[player] then return end
		if os.clock() < (exitCooldown[player] or 0) then return end
		exitCooldown[player] = os.clock() + 3

		local exitType = part:GetAttribute("ExitType")
		if exitType == "Exit_True" then
			if blastActive then
				teleportToExtraction(player)
				fireEnding(player, 2)
			else
				teleportToExtraction(player)
				notify(player, "Поляна эвакуации. Рация у вертолёта — вызывай, если разведданные у отряда")
			end
		elseif exitType == "Exit_False" then
			notify(player, "ЗАПАДНЯ!")
			sound("VietcongAlert", part.Position)
			NoiseEvent:Fire(part.Position, 80, "Big")
			local enemies = ServerStorage:FindFirstChild("Enemies")
			local template = enemies and enemies:FindFirstChild("NPC_Vietcong_Scout")
			local runtime = workspace:FindFirstChild("Map_Runtime")
			if template and runtime then
				for i = 1, 2 do
					local clone = template:Clone()
					local pos = part.Position - part.CFrame.LookVector * (8 + i * 4) + Vector3.new(0, 2, 0)
					clone:PivotTo(CFrame.new(pos, part.Position))
					clone:SetAttribute("EnemyKind", "Scout")
					clone.Parent = runtime
				end
			end
		end
	end)
end

local function watchRuntime()
	local runtime = workspace:WaitForChild("Map_Runtime", 30)
	if not runtime then return end
	for _, d in ipairs(runtime:GetDescendants()) do
		if d:IsA("BasePart") and d.Name == "ExitTrigger" then watchExitPart(d) end
	end
	runtime.DescendantAdded:Connect(function(d)
		if d:IsA("BasePart") and d.Name == "ExitTrigger" then watchExitPart(d) end
	end)
end
task.spawn(watchRuntime)

-- посадка в вертолёт: концовки 1 и 4
task.spawn(function()
	while true do
		task.wait(0.5)
		if radioCalled then
			local extraction = workspace:FindFirstChild("Map_Extraction")
			local zone = extraction and extraction:FindFirstChild("BoardingZone", true)
			if zone and zone:IsA("BasePart") then
				local aliveDeployed, inZone = {}, {}
				for _, p in ipairs(deployedPlayers()) do
					local hum, root = aliveChar(p)
					if hum and root then
						table.insert(aliveDeployed, p)
						local localPos = zone.CFrame:PointToObjectSpace(root.Position)
						local half = zone.Size / 2
						if math.abs(localPos.X) <= half.X and math.abs(localPos.Y) <= half.Y and math.abs(localPos.Z) <= half.Z then
							table.insert(inZone, p)
						end
					end
				end
				if #inZone > 0 then
					if #inZone >= #aliveDeployed then
						for _, p in ipairs(inZone) do fireEnding(p, 1) end
					else
						for _, p in ipairs(inZone) do fireEnding(p, 4) end
					end
				end
			end
		end
	end
end)

-- гибель всего отряда — концовка 5
-- (смотрим по lastSquad: после смерти и респауна атрибут Deployed уже false)
task.spawn(function()
	while true do
		task.wait(1)
		local anyAliveDeployed = false
		for _, p in ipairs(lastSquad) do
			if p.Parent and p:GetAttribute("Deployed") and aliveChar(p) then
				anyAliveDeployed = true
				break
			end
		end
		if anyAliveDeployed then
			runWasAlive = true
		elseif runWasAlive then
			runWasAlive = false
			for _, p in ipairs(lastSquad) do
				if p.Parent then fireEnding(p, 5) end
			end
			blastActive = false
		end
	end
end)

print("[EndingsSystem] Готов: сюжетные предметы, ворота, C4 и 5 концовок активны")
