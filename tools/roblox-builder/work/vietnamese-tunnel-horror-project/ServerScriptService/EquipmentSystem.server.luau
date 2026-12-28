-- ServerScriptService/EquipmentSystem (Script)
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local ProximityPromptService = game:GetService("ProximityPromptService")

local GameConfig = require(ReplicatedStorage:WaitForChild("GameConfig"))
local SoldierMorphSystem = require(ServerScriptService:WaitForChild("SoldierMorphSystem"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Bindables = ServerStorage:WaitForChild("Bindables")
local Tools = ServerStorage:WaitForChild("Tools")
local marksFolder = workspace:WaitForChild("Marks")

local lastShot, lastMark, lastHeal = {}, {}, {}
local squadHasMap = false

local function notify(player, text)
	Remotes.Notify:FireClient(player, text)
end

local function sound(name, position)
	Remotes.PlaySound:FireAllClients(name, position)
end

local function alive(player)
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	local root = character and character:FindFirstChild("HumanoidRootPart")
	if humanoid and root and humanoid.Health > 0 then
		return character, humanoid, root
	end
	return nil
end

local function deployed(player)
	return player:GetAttribute("Deployed") == true
end

---------------------------------------------------------------- ЛЕЧЕНИЕ
local function heal(healer, target)
	local _, _, healerRoot = alive(healer)
	local targetCharacter, targetHumanoid, targetRoot = alive(target)
	if not healerRoot or not targetCharacter then return end
	if (healerRoot.Position - targetRoot.Position).Magnitude > 10 then return end
	if os.clock() < (lastHeal[healer] or 0) then
		notify(healer, "Бинты ещё не готовы")
		return
	end
	lastHeal[healer] = os.clock() + GameConfig.HealCooldown
	targetHumanoid.Health = math.min(targetHumanoid.MaxHealth, targetHumanoid.Health + GameConfig.HealAmount)
	-- эти атрибуты выставляют ловушки (Часть 2)
	target:SetAttribute("Bleeding", false)
	target:SetAttribute("Poisoned", false)
	target:SetAttribute("SpeedMultiplier", 1)
	sound("Bandage", targetRoot.Position)
	healer:SetAttribute("HealingAlly", false)
	notify(target, "Перевязка сделана")
end

local function addHealPrompt(player, root)
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "HealPrompt"
	prompt.ActionText = "Перевязать"
	prompt.ObjectText = player.DisplayName
	prompt.HoldDuration = GameConfig.AllyHealTime -- клиент медика укорачивает локально
	prompt.MaxActivationDistance = 6
	prompt.RequiresLineOfSight = false
	prompt.KeyboardKeyCode = Enum.KeyCode.T
	prompt:SetAttribute("ItemId", "HealAlly")
	prompt.Parent = root
	local started = {}
	prompt.PromptButtonHoldBegan:Connect(function(healer)
		started[healer] = os.clock()
	end)
	prompt.Triggered:Connect(function(healer)
		if healer == player or not deployed(healer) then return end
		local need = healer:GetAttribute("Role") == 2 and GameConfig.MedicAllyHealTime or GameConfig.AllyHealTime
		if os.clock() - (started[healer] or os.clock()) < need - 0.4 then return end
		heal(healer, player)
	end)
end

---------------------------------------------------------------- ВЫСАДКА
local function giveTools(player)
	local backpack = player:FindFirstChildOfClass("Backpack")
	if not backpack then return end
	backpack:ClearAllChildren()
	for _, name in ipairs({"Pistol", "Flashlight", "Chalk"}) do
		local tool = Tools:FindFirstChild(name)
		if tool then tool:Clone().Parent = backpack end
	end
end

local function chestLight(character)
	local torso = character:FindFirstChild("UpperTorso") or character:FindFirstChild("Torso")
	if not torso then return end
	local attachment = Instance.new("Attachment")
	attachment.Name = "FlashAttachment"
	attachment.Position = Vector3.new(0.4, 0.2, -0.7)
	attachment.Parent = torso
	local light = Instance.new("SpotLight")
	light.Name = "ChestLight"
	light.Face = Enum.NormalId.Front
	light.Angle = 55
	light.Range = 45
	light.Brightness = 3
	light.Color = Color3.fromRGB(255, 236, 190)
	light.Shadows = true
	light.Enabled = false
	light.Parent = attachment
end

local function deploySquad(squad, spawns)
	local surface = workspace:FindFirstChild("Map_Surface")
	for index, player in ipairs(squad) do
		if index > GameConfig.MaxSquadSize then break end
		if deployed(player) then continue end
		task.spawn(function()
			local character, humanoid = alive(player)
			if not character then return end
			local waited = 0
			while not player:HasAppearanceLoaded() and waited < 5 do
				waited += task.wait(0.2)
			end
			if player.Character ~= character or humanoid.Health <= 0 then return end

			local role = GameConfig.Roles[index]
			player:SetAttribute("Role", index)
			player:SetAttribute("Ammo", GameConfig.PistolStartAmmo)
			player:SetAttribute("Battery", 100)
			player:SetAttribute("FlashOn", false)
			player:SetAttribute("HasMap", squadHasMap)
			player:SetAttribute("SpeedMultiplier", 1)
			player:SetAttribute("Bleeding", false)
			player:SetAttribute("Poisoned", false)

			humanoid:UnequipTools()
			SoldierMorphSystem.Apply(character, role.Id)
			local regen = character:FindFirstChild("Health")
			if regen and regen:IsA("Script") then regen:Destroy() end -- без авто-регенерации
			giveTools(player)
			chestLight(character)
			local root = character:FindFirstChild("HumanoidRootPart")
			addHealPrompt(player, root)

			local point = spawns and spawns[index]
			if not point then
				local marker = surface and surface:FindFirstChild("Spawn" .. index)
				point = marker and marker.CFrame or CFrame.new(0, 0, 18)
			end
			root.AssemblyLinearVelocity = Vector3.zero
			character:PivotTo(point + Vector3.new(0, 3.5, 0))
			player:SetAttribute("Deployed", true)
			notify(player, "Ты — " .. role.Title .. ". Люк впереди. Спускайся.")
		end)
	end
end
Bindables.DeploySquad.Event:Connect(deploySquad)

local function onPlayer(player)
	player.CharacterAdded:Connect(function(character)
		-- смерть или респаун возвращает в лагерь
		player:SetAttribute("Deployed", false)
		player:SetAttribute("FlashOn", false)
		player:SetAttribute("HealingSelf", false)
		-- МОДЕЛЬКА ИГРОКА: солдатский облик сразу при появлении (и в лагере, и после респауна),
		-- а не только после деплоя — иначе свой аватар не меняется никогда
		task.spawn(function()
			local waited = 0
			while not player:HasAppearanceLoaded() and waited < 6 and player.Character == character do
				waited += task.wait(0.2)
			end
			if player.Character ~= character then return end
			if not character:FindFirstChildOfClass("Humanoid") then return end
			local idx = player:GetAttribute("Role")
			local roleId = (idx and GameConfig.Roles[idx] and GameConfig.Roles[idx].Id) or "Assault"
			local ok, err = pcall(SoldierMorphSystem.Apply, character, roleId)
			if not ok then warn("[Equipment] не применил модельку при появлении:", err) end
		end)
	end)
end
Players.PlayerAdded:Connect(onPlayer)
for _, player in ipairs(Players:GetPlayers()) do onPlayer(player) end
Players.PlayerRemoving:Connect(function(player)
	lastShot[player], lastMark[player], lastHeal[player] = nil, nil, nil
end)

---------------------------------------------------------------- ПОЛЗАНИЕ
Remotes.CrawlState.OnServerEvent:Connect(function(player, state)
	local character = alive(player)
	if character and deployed(player) and type(state) == "boolean" then
		character:SetAttribute("Crawling", state)
	end
end)

---------------------------------------------------------------- ПИСТОЛЕТ
Remotes.PistolFire.OnServerEvent:Connect(function(player, origin, direction)
	if typeof(origin) ~= "Vector3" or typeof(direction) ~= "Vector3" then return end
	if direction.Magnitude ~= direction.Magnitude or direction.Magnitude < 0.5 then return end
	local character, _, root = alive(player)
	if not character or not deployed(player) then return end
	local tool = character:FindFirstChild("Pistol")
	if not tool or (origin - root.Position).Magnitude > 8 then return end
	if os.clock() - (lastShot[player] or 0) < GameConfig.PistolCooldown - 0.05 then return end
	local ammo = player:GetAttribute("Ammo") or 0
	if ammo <= 0 then return end
	lastShot[player] = os.clock()
	player:SetAttribute("Ammo", ammo - 1)

	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	local ignore = {character, marksFolder}
	if not GameConfig.FriendlyFire then
		for _, other in ipairs(Players:GetPlayers()) do
			if other.Character then table.insert(ignore, other.Character) end
		end
	end
	params.FilterDescendantsInstances = ignore

	-- защита от стрельбы сквозь стену: сначала луч от персонажа до камеры
	if workspace:Raycast(root.Position, origin - root.Position, params) then
		origin = root.Position
	end
	local unit = direction.Unit
	local result = workspace:Raycast(origin, unit * GameConfig.PistolRange, params)
	local hitPosition = result and result.Position or origin + unit * GameConfig.PistolRange

	if result then
		local hit = result.Instance
		if hit:GetAttribute("Shootable") then
			Bindables.ShootableHit:Fire(player, hit)
			if hit:GetAttribute("Shootable") == "CursedHeart" then
				notify(player, "Сердце содрогнулось...")
			end
		end
		local model = hit:FindFirstAncestorOfClass("Model")
		local humanoid = model and model:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 then
			humanoid:SetAttribute("LastHitBy", player.UserId)
			humanoid:TakeDamage(hit.Name == "Head" and GameConfig.HeadDamage or GameConfig.BodyDamage)
		end
	end

	local muzzle = tool.Handle:FindFirstChild("Muzzle")
	Remotes.PistolFX:FireAllClients(player, muzzle and muzzle.WorldPosition or origin, hitPosition, result ~= nil)
	Bindables.NoiseEvent:Fire(root.Position, 100)
end)

---------------------------------------------------------------- ФОНАРИК
local function setFlash(player, on)
	local character = player.Character
	player:SetAttribute("FlashOn", on)
	if not character then return end
	local torso = character:FindFirstChild("UpperTorso") or character:FindFirstChild("Torso")
	local attachment = torso and torso:FindFirstChild("FlashAttachment")
	local light = attachment and attachment:FindFirstChild("ChestLight")
	if light then light.Enabled = on end
end

Remotes.FlashlightToggle.OnServerEvent:Connect(function(player)
	local _, _, root = alive(player)
	if not root or not deployed(player) then return end
	local on = not player:GetAttribute("FlashOn")
	if on and (player:GetAttribute("Battery") or 0) <= 0 then
		notify(player, "Батарея села")
		sound("Flashlight", root.Position)
		return
	end
	setFlash(player, on)
	sound("Flashlight", root.Position)
end)

local tick = 0
local stepNoisePos, stepNoiseAt = {}, {}
RunService.Heartbeat:Connect(function(dt)
	tick += dt
	if tick < 0.25 then return end
	local elapsed = tick
	tick = 0
	for _, player in ipairs(Players:GetPlayers()) do
		-- враги слышат шаги: бег громче ходьбы, ползком — почти бесшумно
		if deployed(player) then
			local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
			if root then
				local lastPos = stepNoisePos[player]
				stepNoisePos[player] = root.Position
				if lastPos and os.clock() >= (stepNoiseAt[player] or 0) then
					local speed = (root.Position - lastPos).Magnitude / elapsed
					local radius = 0
					if player:GetAttribute("Sprinting") == true and speed > 13 then
						radius = 42
					elseif speed > 2 and player.Character:GetAttribute("Crawling") ~= true then
						radius = 16
					end
					if radius > 0 then
						stepNoiseAt[player] = os.clock() + 0.9
						Bindables.NoiseEvent:Fire(root.Position, radius)
					end
				end
			end
		end
		if deployed(player) and player:GetAttribute("FlashOn") then
			local battery = math.max(0, (player:GetAttribute("Battery") or 0) - elapsed * 100 / GameConfig.BatterySeconds)
			player:SetAttribute("Battery", battery)
			if battery <= 0 then setFlash(player, false) end
		end
	end
end)

---------------------------------------------------------------- МЕЛ
local VALID_MARKS = {Arrow = true, Danger = true, Skull = true, Checked = true}

Remotes.PlaceMark.OnServerEvent:Connect(function(player, markType, lookOrigin, lookDirection)
	if not VALID_MARKS[markType] then return end
	if typeof(lookOrigin) ~= "Vector3" or typeof(lookDirection) ~= "Vector3" then return end
	if lookDirection.Magnitude ~= lookDirection.Magnitude or lookDirection.Magnitude < 0.5 then return end
	local character, _, root = alive(player)
	if not character or not deployed(player) then return end
	if (lookOrigin - root.Position).Magnitude > 8 then return end
	if os.clock() - (lastMark[player] or 0) < 1 then return end

	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	local ignore = {marksFolder}
	for _, other in ipairs(Players:GetPlayers()) do
		if other.Character then table.insert(ignore, other.Character) end
	end
	params.FilterDescendantsInstances = ignore
	params.RespectCanCollide = true

	local look = lookDirection.Unit
	local result = workspace:Raycast(lookOrigin, look * GameConfig.MarkRange, params)
	if not result or not result.Instance.Anchored then
		notify(player, "Подойди ближе к стене")
		return
	end
	lastMark[player] = os.clock()

	local normal = result.Normal
	-- стрелка показывает, куда смотрел игрок вдоль стены; взгляд в упор = "вперёд" (вверх)
	local along = look - normal * look:Dot(normal)
	if along.Magnitude < 0.35 then
		local up = Vector3.yAxis - normal * normal.Y
		if up.Magnitude < 0.1 then up = look - normal * look:Dot(normal) end
		along = up
	end
	if along.Magnitude < 0.01 then along = Vector3.xAxis end
	along = along.Unit
	local right = markType == "Arrow" and -along or nil
	if not right then
		local flatUp = math.abs(normal.Y) > 0.9 and Vector3.new(look.X, 0, look.Z).Unit or Vector3.yAxis
		right = normal:Cross(flatUp).Unit
	end

	local mark = Instance.new("Part")
	mark.Name = "ChalkMark"
	mark.Anchored = true
	mark.CanCollide = false
	mark.CanTouch = false
	mark.CanQuery = false
	mark.CastShadow = false
	mark.Transparency = 1
	mark.Size = Vector3.new(2.2, 2.2, 0.05)
	mark.CFrame = CFrame.fromMatrix(result.Position + normal * 0.06, right, normal:Cross(-right), normal * -1)

	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Front
	gui.LightInfluence = 1
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 60
	gui.Parent = mark
	-- метку рисуем фигурами из Frame-ов: шрифтовые символы (☠ ➔) во многих шрифтах не рендерятся
	local chalk = markType == "Danger" and Color3.fromRGB(220, 95, 70) or Color3.fromRGB(235, 232, 215)
	local dark = Color3.fromRGB(25, 20, 16)
	local function bar(w, h, x, y, rot, color)
		local f = Instance.new("Frame")
		f.AnchorPoint = Vector2.new(0.5, 0.5)
		f.Size = UDim2.fromScale(w, h)
		f.Position = UDim2.fromScale(x, y)
		f.Rotation = rot or 0
		f.BackgroundColor3 = color or chalk
		f.BorderSizePixel = 0
		f.Parent = gui
		return f
	end
	if markType == "Arrow" then
		-- стрелка вправо в плоскости метки (мировая ориентация — через right/basis выше)
		bar(0.52, 0.13, 0.4, 0.5)
		bar(0.34, 0.13, 0.67, 0.37, -42)
		bar(0.34, 0.13, 0.67, 0.63, 42)
	elseif markType == "Danger" then
		bar(0.55, 0.14, 0.5, 0.5, 45)
		bar(0.55, 0.14, 0.5, 0.5, -45)
	elseif markType == "Checked" then
		bar(0.3, 0.13, 0.34, 0.59, 48)
		bar(0.56, 0.13, 0.62, 0.45, -48)
	else -- Skull
		local head = bar(0.44, 0.5, 0.5, 0.4)
		local corner = Instance.new("UICorner")
		corner.CornerRadius = UDim.new(0.5, 0)
		corner.Parent = head
		bar(0.26, 0.18, 0.5, 0.71)
		bar(0.09, 0.12, 0.41, 0.42, 0, dark)
		bar(0.09, 0.12, 0.59, 0.42, 0, dark)
		bar(0.08, 0.1, 0.5, 0.57, 45, dark)
	end
	mark.Parent = marksFolder

	local marks = marksFolder:GetChildren()
	if #marks > GameConfig.MaxMarks then marks[1]:Destroy() end
	sound("Chalk", result.Position)
end)

---------------------------------------------------------------- БИНТ НА СЕБЯ
local healing = {}
Remotes.Heal.OnServerEvent:Connect(function(player)
	local _, humanoid, root = alive(player)
	if not root or not deployed(player) or healing[player] then return end
	if humanoid.Health >= humanoid.MaxHealth and not player:GetAttribute("Bleeding") and not player:GetAttribute("Poisoned") then
		notify(player, "Ты не ранен")
		return
	end
	if os.clock() < (lastHeal[player] or 0) then
		notify(player, "Бинты ещё не готовы")
		return
	end
	healing[player] = true
	local duration = player:GetAttribute("Role") == 2 and GameConfig.MedicSelfHealTime or GameConfig.SelfHealTime
	player:SetAttribute("HealingSelf", true) -- клиент анимирует руку с бинтом
	notify(player, "Перевязываешься... не двигайся")
	local start = root.Position
	task.delay(duration, function()
		healing[player] = nil
		if player.Parent then player:SetAttribute("HealingSelf", false) end
		local _, _, now = alive(player)
		if now == root and (now.Position - start).Magnitude < 3 then
			heal(player, player)
		else
			notify(player, "Перевязка прервана")
		end
	end)
end)

---------------------------------------------------------------- ПОДБОР ПРЕДМЕТОВ
-- Здесь патроны, батареи, карта и тестовая высадка. Сюжетные предметы подключает Часть 2.
ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
	local itemId = prompt:GetAttribute("ItemId")
	if not itemId or not alive(player) then return end

	if itemId == "QuickDeploy" then
		if not (RunService:IsStudio() or GameConfig.AllowQuickDeploy) then return end
		local squad = {player}
		local position = prompt.Parent.Position
		for _, other in ipairs(Players:GetPlayers()) do
			local _, _, root = alive(other)
			if other ~= player and root and (root.Position - position).Magnitude < 40 and #squad < GameConfig.MaxSquadSize then
				table.insert(squad, other)
			end
		end
		deploySquad(squad)
		return
	end

	if not deployed(player) then return end
	local _, _, root = alive(player)
	local part = prompt.Parent
	if not part or (root.Position - part.Position).Magnitude > prompt.MaxActivationDistance + 4 then return end
	local model = part:FindFirstAncestorOfClass("Model")

	if itemId == "AmmoBox" then
		local add = math.random(GameConfig.AmmoBoxMin, GameConfig.AmmoBoxMax)
		player:SetAttribute("Ammo", (player:GetAttribute("Ammo") or 0) + add)
		notify(player, "Патроны: +" .. add)
	elseif itemId == "BatteryPickup" then
		if (player:GetAttribute("Battery") or 0) > 95 then
			notify(player, "Батарея почти полная")
			return
		end
		player:SetAttribute("Battery", math.min(100, player:GetAttribute("Battery") + GameConfig.BatteryPickupPercent))
		notify(player, "Батарея заменена")
	elseif itemId == "OldPaperMap" then
		squadHasMap = true
		for _, other in ipairs(Players:GetPlayers()) do
			if deployed(other) then
				other:SetAttribute("HasMap", true)
				notify(other, "Отряд нашёл старую карту. Нажми [M]")
			end
		end
	else
		return
	end
	prompt.Enabled = false
	sound("Pickup", part.Position)
	Bindables.ItemCollected:Fire(player, itemId)
	if model then model:Destroy() end
end)

---------------------------------------------------------------- ДАННЫЕ КАРТЫ
local function worldExtent(cf, size)
	local r, u, l = cf.RightVector, cf.UpVector, cf.LookVector
	return math.abs(r.X) * size.X + math.abs(u.X) * size.Y + math.abs(l.X) * size.Z,
		math.abs(r.Z) * size.X + math.abs(u.Z) * size.Y + math.abs(l.Z) * size.Z
end

local lastMapRequest = {}
Remotes.MapData.OnServerEvent:Connect(function(player)
	if not player:GetAttribute("HasMap") or os.clock() - (lastMapRequest[player] or 0) < 0.5 then return end
	lastMapRequest[player] = os.clock()
	local data = {modules = {}, objectives = {}}
	for _, folderName in ipairs({"Map_Runtime", "Map_TestTunnel"}) do
		local folder = workspace:FindFirstChild(folderName)
		if not folder then continue end
		for _, d in ipairs(folder:GetDescendants()) do
			if d:IsA("Model") and d:GetAttribute("ModuleName") and d:GetAttribute("Kind") ~= "Cap" then
				local cf, size = d:GetBoundingBox()
				local w, depth = worldExtent(cf, size)
				table.insert(data.modules, {
					x = cf.X, z = cf.Z, w = w, d = depth,
					tier = d:GetAttribute("Sector"), kind = d:GetAttribute("Kind"),
				})
			end
			local objective = d:GetAttribute("Objective")
			if objective then
				local position = d:IsA("Model") and d:GetPivot().Position or d.Position
				table.insert(data.objectives, {name = objective, position = position})
			end
		end
	end
	Remotes.MapData:FireClient(player, data)
end)
