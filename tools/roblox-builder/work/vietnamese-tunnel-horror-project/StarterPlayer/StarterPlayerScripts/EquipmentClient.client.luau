-- StarterPlayer/StarterPlayerScripts/EquipmentClient (LocalScript)
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local ProximityPromptService = game:GetService("ProximityPromptService")
local Debris = game:GetService("Debris")

local GameConfig = require(ReplicatedStorage:WaitForChild("GameConfig"))
local AudioManager = require(ReplicatedStorage:WaitForChild("AudioManager"))
local CameraFX = require(ReplicatedStorage:WaitForChild("CameraFX"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local hud = playerGui:WaitForChild("HorrorHUD")
local stats = hud:WaitForChild("Stats")
local mapRoot = playerGui:WaitForChild("OldMapOverlay"):WaitForChild("Root")
local paper = mapRoot:WaitForChild("Paper")
local canvas = paper:WaitForChild("Canvas")
local wheelRoot = playerGui:WaitForChild("WallMarkWheel"):WaitForChild("Root")
local grain = playerGui:WaitForChild("FilmGrain"):WaitForChild("FilmGrain")

local function deployed()
	return player:GetAttribute("Deployed") == true
end

local function livingCharacter()
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if humanoid and humanoid.Health > 0 then return character, humanoid end
	return nil
end

---------------------------------------------------------------- СООБЩЕНИЯ И УРОН
local messageId = 0
local function showMessage(text)
	messageId += 1
	local id = messageId
	hud.Message.Text = text
	task.delay(4, function()
		if id == messageId then hud.Message.Text = "" end
	end)
end
Remotes.Notify.OnClientEvent:Connect(showMessage)

local function watchDamage(character)
	local humanoid = character:WaitForChild("Humanoid", 10)
	if not humanoid then return end
	local last = humanoid.Health
	humanoid.HealthChanged:Connect(function(health)
		if health < last and deployed() then
			hud.DamageFlash.BackgroundTransparency = 0.45
			TweenService:Create(hud.DamageFlash, TweenInfo.new(0.8), {BackgroundTransparency = 1}):Play()
			CameraFX.Shake(math.clamp((last - health) / 8, 1, 5), 0.4)
		end
		last = health
	end)
end
player.CharacterAdded:Connect(watchDamage)
if player.Character then task.spawn(watchDamage, player.Character) end

local hitmark = Instance.new("TextLabel")
hitmark.AnchorPoint = Vector2.new(0.5, 0.5)
hitmark.Position = UDim2.fromScale(0.5, 0.5)
hitmark.Size = UDim2.fromOffset(70, 70)
hitmark.BackgroundTransparency = 1
hitmark.Text = "✕"
hitmark.Font = Enum.Font.GothamBlack
hitmark.TextSize = 36
hitmark.TextColor3 = Color3.fromRGB(230, 60, 45)
hitmark.TextTransparency = 1
hitmark.ZIndex = 60
hitmark.Parent = playerGui
local hitmarkTween = nil
local function showHitmark()
	hitmark.TextTransparency = 0
	if hitmarkTween then hitmarkTween:Cancel() end
	hitmarkTween = TweenService:Create(hitmark, TweenInfo.new(0.35), {TextTransparency = 1})
	hitmarkTween:Play()
end

---------------------------------------------------------------- ПИСТОЛЕТ
local nextShot = 0
local function shoot()
	if not deployed() or mapRoot.Visible or wheelRoot.Visible or os.clock() < nextShot then return end
	nextShot = os.clock() + GameConfig.PistolCooldown
	if (player:GetAttribute("Ammo") or 0) <= 0 then
		player:SetAttribute("WeaponDryAt", os.clock()) -- кисть дёргается на пустом щелчке
		local dryRemote = Remotes:FindFirstChild("DryFire")
		if dryRemote then dryRemote:FireServer() end -- враги слышат пустой щелчок
		AudioManager.Play("PistolEmpty")
		showMessage("Щёлк. Патронов нет.")
		return
	end
	local camera = workspace.CurrentCamera
	player:SetAttribute("WeaponKickAt", os.clock()) -- отдача руки в FirstPersonController
	Remotes.PistolFire:FireServer(camera.CFrame.Position, camera.CFrame.LookVector)
	AudioManager.Play("PistolShot")
	CameraFX.Recoil(3.5)
	CameraFX.Shake(2, 0.18)
end

Remotes.PistolFX.OnClientEvent:Connect(function(shooter, muzzle, hitPosition, didHit)
	local function spot(position)
		local p = Instance.new("Part")
		p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery = true, false, false, false
		p.Transparency = 1
		p.Size = Vector3.one * 0.2
		p.Position = position
		p.Parent = workspace.CurrentCamera
		Debris:AddItem(p, 1.5)
		return p
	end
	local function smoke(parent, count, size)
		local emitter = Instance.new("ParticleEmitter")
		emitter.Color = ColorSequence.new(Color3.fromRGB(140, 135, 125))
		emitter.Size = NumberSequence.new(size, size * 3)
		emitter.Transparency = NumberSequence.new(0.6, 1)
		emitter.Lifetime = NumberRange.new(0.5, 1)
		emitter.Speed = NumberRange.new(0.5, 2)
		emitter.SpreadAngle = Vector2.new(40, 40)
		emitter.LightInfluence = 1
		emitter.Enabled = false
		emitter.Parent = parent
		emitter:Emit(count)
	end
	local flash = spot(muzzle)
	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(255, 190, 100)
	light.Range = 22
	light.Brightness = 5
	light.Parent = flash
	task.delay(0.07, function() light:Destroy() end)
	smoke(flash, 6, 0.25)
	if didHit then smoke(spot(hitPosition), 5, 0.3) end
	if didHit and typeof(hitPosition) == "Vector3" then
		local delta = hitPosition - muzzle
		local len = delta.Magnitude
		if len > 2 then
			local tracer = Instance.new("Part")
			tracer.Name = "Tracer"
			tracer.Anchored, tracer.CanCollide, tracer.CanTouch, tracer.CanQuery = true, false, false, false
			tracer.CastShadow = false
			tracer.Material = Enum.Material.Neon
			tracer.Color = Color3.fromRGB(255, 190, 100)
			tracer.Transparency = 0.35
			tracer.Size = Vector3.new(0.07, 0.07, len)
			tracer.CFrame = CFrame.lookAt((muzzle + hitPosition) / 2, hitPosition)
			tracer.Parent = workspace
			TweenService:Create(tracer, TweenInfo.new(0.08), {Transparency = 1}):Play()
			task.delay(0.1, function() if tracer.Parent then tracer:Destroy() end end)
		end
		if shooter == player then showHitmark() end
	end
	if shooter ~= player then AudioManager.Play("PistolShot", muzzle) end
end)

local function hookTool(tool)
	if not tool:IsA("Tool") or tool:GetAttribute("Hooked") then return end
	tool:SetAttribute("Hooked", true)
	tool.Activated:Connect(function()
		if tool.Name == "Pistol" then
			shoot()
		elseif tool.Name == "Flashlight" then
			player:SetAttribute("FlashDipAt", os.clock())
			Remotes.FlashlightToggle:FireServer()
		elseif tool.Name == "Chalk" and deployed() and not mapRoot.Visible then
			wheelRoot.Visible = true
		end
	end)
end
local function hookCharacter(character)
	-- свою кнопку "Перевязать" себе не показываем
	local function hideOwnPrompt(d)
		if d.Name == "HealPrompt" and d:IsA("ProximityPrompt") then d.Enabled = false end
	end
	character.DescendantAdded:Connect(hideOwnPrompt)
	for _, d in ipairs(character:GetDescendants()) do hideOwnPrompt(d) end
	character.ChildAdded:Connect(hookTool)
	for _, child in ipairs(character:GetChildren()) do hookTool(child) end
end
player.CharacterAdded:Connect(function(character)
	mapRoot.Visible = false
	wheelRoot.Visible = false
	hookCharacter(character)
end)
if player.Character then hookCharacter(player.Character) end

---------------------------------------------------------------- КОЛЕСО МЕТОК
for _, name in ipairs({"Arrow", "Danger", "Skull", "Checked"}) do
	wheelRoot:WaitForChild(name).Activated:Connect(function()
		wheelRoot.Visible = false
		local camera = workspace.CurrentCamera
		Remotes.PlaceMark:FireServer(name, camera.CFrame.Position, camera.CFrame.LookVector)
	end)
end

---------------------------------------------------------------- КАРТА
local mapData = nil
local tier = 1
local meMarker, markerTransform = nil, nil

local function ink(parent, size, position, color, transparency)
	local f = Instance.new("Frame")
	f.AnchorPoint = Vector2.new(0.5, 0.5)
	f.Size = size
	f.Position = position
	f.BackgroundColor3 = color
	f.BackgroundTransparency = transparency or 0
	f.BorderSizePixel = 0
	f.Parent = parent
	return f
end

local function inkText(text, position, color, size)
	local t = Instance.new("TextLabel")
	t.AnchorPoint = Vector2.new(0.5, 0.5)
	t.Position = position
	t.Size = UDim2.fromOffset(150, size + 4)
	t.BackgroundTransparency = 1
	t.Font = Enum.Font.PermanentMarker
	t.TextSize = size
	t.TextColor3 = color
	t.Text = text
	t.ZIndex = 3
	t.Parent = canvas
	return t
end

local ROOM_NAMES = {
	Room_HQ = "Штаб", Room_Warehouse = "Склад", Room_Medbay = "Медпункт", Room_Torture = "Допросная",
	Room_DeepSector = "Глубокий сектор", Gate = "Затвор", Shaft = "Спуск",
}

local function drawMap()
	canvas:ClearAllChildren()
	meMarker, markerTransform = nil, nil
	for i = 1, 3 do
		paper["Tier" .. i].BackgroundColor3 = i == tier and Color3.fromRGB(125, 40, 28) or Color3.fromRGB(52, 46, 32)
	end
	if not mapData then return end
	local list = {}
	local minX, maxX, minZ, maxZ = math.huge, -math.huge, math.huge, -math.huge
	for _, m in ipairs(mapData.modules) do
		if m.tier == tier then
			table.insert(list, m)
			minX, maxX = math.min(minX, m.x - m.w / 2), math.max(maxX, m.x + m.w / 2)
			minZ, maxZ = math.min(minZ, m.z - m.d / 2), math.max(maxZ, m.z + m.d / 2)
		end
	end
	if #list == 0 then
		inkText("Не разведано", UDim2.fromScale(0.5, 0.5), Color3.fromRGB(55, 36, 20), 24)
		return
	end
	local view = canvas.AbsoluteSize
	local scale = math.min(view.X / (maxX - minX + 12), view.Y / (maxZ - minZ + 12), 6)
	local cx, cz = (minX + maxX) / 2, (minZ + maxZ) / 2
	markerTransform = function(x, z)
		return UDim2.new(0.5, (x - cx) * scale, 0.5, (z - cz) * scale)
	end
	for _, m in ipairs(list) do
		local color = Color3.fromRGB(70, 48, 28)
		if m.kind == "Flooded" or m.kind == "Submerged" then
			color = Color3.fromRGB(56, 72, 80)
		elseif string.sub(m.kind, 1, 4) == "Room" or m.kind == "SecretAltarRoom" then
			color = Color3.fromRGB(100, 68, 36)
		end
		-- потайной алтарь на карте не отмечен
		if m.kind ~= "SecretAltarRoom" then
			local rect = ink(canvas, UDim2.fromOffset(math.max(3, m.w * scale - 1), math.max(3, m.d * scale - 1)), markerTransform(m.x, m.z), color, 0.15)
			local stroke = Instance.new("UIStroke")
			stroke.Color = Color3.fromRGB(45, 28, 14)
			stroke.Thickness = 1
			stroke.Parent = rect
			if ROOM_NAMES[m.kind] then
				inkText(ROOM_NAMES[m.kind], markerTransform(m.x, m.z), Color3.fromRGB(235, 220, 185), 13)
			end
			if m.kind == "Exit_True" then
				inkText("★ ВЫХОД", markerTransform(m.x, m.z), Color3.fromRGB(160, 25, 15), 22)
			end
		end
	end
	for _, o in ipairs(mapData.objectives or {}) do
		local dotPos = markerTransform(o.position.X, o.position.Z)
		local dot = ink(canvas, UDim2.fromOffset(9, 9), dotPos, Color3.fromRGB(190, 30, 20), 0)
		local corner = Instance.new("UICorner")
		corner.CornerRadius = UDim.new(0.5, 0)
		corner.Parent = dot
	end
	meMarker = inkText("✚", UDim2.fromScale(0.5, 0.5), Color3.fromRGB(170, 25, 15), 22)
end

Remotes.MapData.OnClientEvent:Connect(function(data)
	mapData = data
	task.wait() -- ждём расчёта AbsoluteSize
	if mapRoot.Visible then drawMap() end
end)

local function currentTier()
	local y = workspace.CurrentCamera.CFrame.Position.Y
	if y > -45 then return 1 elseif y > -85 then return 2 end
	return 3
end

local function toggleMap()
	if mapRoot.Visible then
		mapRoot.Visible = false
		return
	end
	if not player:GetAttribute("HasMap") then
		showMessage("Карты нет. Говорят, она в штабе...")
		return
	end
	wheelRoot.Visible = false
	tier = currentTier()
	mapRoot.Visible = true
	if player:GetAttribute("Role") == 3 then AudioManager.Play("RadioStatic") end
	AudioManager.Play("MapPaper")
	drawMap()
	Remotes.MapData:FireServer()
end

paper:WaitForChild("Close").Activated:Connect(function() mapRoot.Visible = false end)
for i = 1, 3 do
	paper:WaitForChild("Tier" .. i).Activated:Connect(function()
		tier = i
		drawMap()
	end)
end

---------------------------------------------------------------- КЛАВИШИ
UserInputService.InputBegan:Connect(function(input, processed)
	if processed or not deployed() or not livingCharacter() then return end
	local key = input.KeyCode
	if key == Enum.KeyCode.F then
		player:SetAttribute("FlashDipAt", os.clock())
		Remotes.FlashlightToggle:FireServer()
	elseif key == Enum.KeyCode.G then
		if not mapRoot.Visible then wheelRoot.Visible = not wheelRoot.Visible end
	elseif key == Enum.KeyCode.M then
		toggleMap()
	elseif key == Enum.KeyCode.H then
		Remotes.Heal:FireServer()
	end
end)

-- медик держит кнопку перевязки меньше
ProximityPromptService.PromptShown:Connect(function(prompt)
	if prompt:GetAttribute("ItemId") == "HealAlly" then
		prompt.HoldDuration = player:GetAttribute("Role") == 2 and GameConfig.MedicAllyHealTime or GameConfig.AllyHealTime
		if not prompt:GetAttribute("AnimHooked") then
			prompt:SetAttribute("AnimHooked", true)
			prompt.PromptButtonHoldBegan:Connect(function() player:SetAttribute("HealingAlly", true) end)
			local function stopHealAnim()
				player:SetAttribute("HealingAlly", false)
			end
			prompt.PromptButtonHoldEnded:Connect(stopHealAnim)
			prompt.PromptHidden:Connect(stopHealAnim)
		end
	end
end)

---------------------------------------------------------------- ЛУЧ ФОНАРЯ (у себя светит из камеры)
local beamPart, beam, spill
local function ensureBeam()
	if beamPart and beamPart.Parent then return end
	beamPart = Instance.new("Part")
	beamPart.Name = "FlashBeam"
	beamPart.Anchored, beamPart.CanCollide, beamPart.CanTouch, beamPart.CanQuery = true, false, false, false
	beamPart.Transparency = 1
	beamPart.CastShadow = false
	beamPart.Size = Vector3.one * 0.2
	beamPart.Parent = workspace.CurrentCamera
	beam = Instance.new("SpotLight")
	beam.Face = Enum.NormalId.Front
	beam.Angle = 68
	beam.Range = 72
	beam.Color = Color3.fromRGB(255, 236, 190)
	beam.Shadows = true
	beam.Parent = beamPart
	spill = Instance.new("PointLight")
	spill.Range = 16
	spill.Color = Color3.fromRGB(255, 225, 170)
	spill.Parent = beamPart
end

local grainTimer = 0
local grainParts = grain:GetChildren()

---------------------------------------------------------------- ТРЕКЕР ЦЕЛЕЙ И КОМПАС
local objectiveGui = Instance.new("ScreenGui")
objectiveGui.Name = "ObjectiveHUD"
objectiveGui.DisplayOrder = 105 -- поверх HorrorHUD: виньетка не накрывает текст цели и компас
objectiveGui.ResetOnSpawn = false
objectiveGui.Parent = playerGui

local objectiveLabel = Instance.new("TextLabel")
objectiveLabel.AnchorPoint = Vector2.new(0.5, 0)
objectiveLabel.Position = UDim2.new(0.5, 0, 0, 48) -- по центру под компасом: вне тёмных краёв виньетки
objectiveLabel.Size = UDim2.fromOffset(620, 62)
objectiveLabel.BackgroundColor3 = Color3.fromRGB(8, 8, 6)
objectiveLabel.BackgroundTransparency = 0.45
objectiveLabel.BorderSizePixel = 0
objectiveLabel.Font = Enum.Font.SpecialElite
objectiveLabel.TextSize = 15
objectiveLabel.TextColor3 = Color3.fromRGB(225, 215, 180)
objectiveLabel.TextWrapped = true
objectiveLabel.TextXAlignment = Enum.TextXAlignment.Center
objectiveLabel.TextYAlignment = Enum.TextYAlignment.Top
objectiveLabel.Parent = objectiveGui

local compassLabel = Instance.new("TextLabel")
compassLabel.AnchorPoint = Vector2.new(0.5, 0)
compassLabel.Position = UDim2.new(0.5, 0, 0, 10)
compassLabel.Size = UDim2.fromOffset(150, 30)
compassLabel.BackgroundTransparency = 1
compassLabel.Font = Enum.Font.GothamBold
compassLabel.TextSize = 20
compassLabel.TextColor3 = Color3.fromRGB(230, 225, 200)
compassLabel.TextStrokeTransparency = 0.3
compassLabel.Parent = objectiveGui

local CARDINALS = {"С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"}
local function updateObjective(camera)
	local camY = camera.CFrame.Position.Y
	local look = camera.CFrame.LookVector
	local deg = math.deg(math.atan2(look.X, -look.Z)) % 360
	compassLabel.Text = CARDINALS[math.floor((deg + 22.5) / 45) % 8 + 1] .. " " .. math.floor(deg) .. "°"
	compassLabel.Visible = deployed()
	local text
	local blastEndsAt = workspace:GetAttribute("BlastEndsAt") or 0
	if not deployed() then
		text = "ЛАГЕРЬ: создай отряд или позови людей из списка справа → командир жмёт «Начать высадку»"
	elseif workspace:GetAttribute("RadioCalled") == true then
		text = "ВЕРТОЛЁТ В ПУТИ — все бегите в зону посадки на поляне у лагеря!"
	elseif blastEndsAt > 0 and workspace:GetServerTimeNow() < blastEndsAt then
		text = "ОБВАЛ ЧЕРЕЗ " .. math.ceil(blastEndsAt - workspace:GetServerTimeNow()) .. " СЕК — БЕГИТЕ К ВЫХОДУ!"
	elseif camY > -8 then
		text = "СЕКТОР 0 · ПОВЕРХНОСТЬ: иди к люку у лагеря и спускайся вниз [E]"
	elseif camY > -45 then
		text = player:GetAttribute("HasRustKey") == true
			and "СЕКТОР 1: ключ есть → иди к затвору с решёткой и открой его ключом — проход в Сектор 2"
			or "СЕКТОР 1: ржавый ключ-монтировка лежит в тупиковых комнатах → подбери его и найди затвор в Сектор 2. Мелки [G] помогут не плутать"
	elseif camY > -85 then
		local parts = {"СЕКТОР 2"}
		if player:GetAttribute("HasIntel") ~= true then
			table.insert(parts, "в Штабе забери карту [M] и разведданные")
		end
		local valves = workspace:GetAttribute("ValvesTurned") or 0
		if valves < 3 then
			table.insert(parts, "поверни вентили в тупиках: " .. valves .. "/3 (откроют гермодверь в Сектор 3)")
		end
		if player:GetAttribute("HasC4") == true then
			table.insert(parts, "C4 есть: можно заложить в опору Глубокого сектора (концовка 2, по желанию)")
		end
		if #parts == 1 then parts[1] = "СЕКТОР 2: гермодверь открыта → путь в Сектор 3" end
		text = table.concat(parts, " · ")
	else
		local notes = player:GetAttribute("RitualNotes") or 0
		local parts = {"Следи за кислородом: под водой прячься в воздушные карманы"}
		if notes < 3 then
			table.insert(parts, "Ритуальные записки: " .. notes .. "/3")
		else
			table.insert(parts, "Потайной проход в алтарь: расстреляй проклятое сердце")
		end
		table.insert(parts, "Финальная развилка: Exit_True — выход, Exit_False — засада")
		text = "СЕКТОР 3: " .. table.concat(parts, " · ")
	end
	objectiveLabel.Text = text
	objectiveGui.Enabled = true
end

---------------------------------------------------------------- МАРКЕРЫ ПРЕДМЕТОВ ЦЕЛИ
-- ромбы с расстоянием над тем, что нужно сейчас: ключ, разведданные, карта, вентили, записки, выход.
-- в темноте туннелей иначе предметы не найти (предметы лежат в тупиках).
local markerCache = {} -- {{model, part, objective}}
local markerGuis = {} -- [part] = {gui, label}
local markerScanAt = 0
local MARKER_COLOR = Color3.fromRGB(255, 199, 92)
local EXIT_COLOR = Color3.fromRGB(140, 255, 160)

local function refreshMarkerCache()
	local runtime = workspace:FindFirstChild("Map_Runtime")
	if not runtime then return end
	local found = {}
	for _, d in ipairs(runtime:GetDescendants()) do
		if d:IsA("Model") and d:GetAttribute("Objective") then
			local part = d.PrimaryPart or d:FindFirstChildWhichIsA("BasePart", true)
			if part then
				table.insert(found, {model = d, part = part, objective = d:GetAttribute("Objective")})
			end
		end
	end
	if #found > 0 then markerCache = found end
end

local function markerFor(entry, text, color)
	local rec = markerGuis[entry.part]
	if not rec then
		local gui = Instance.new("BillboardGui")
		gui.Name = "ObjectiveMarker"
		gui.Size = UDim2.fromOffset(160, 42)
		gui.StudsOffset = Vector3.new(0, 2.6, 0)
		gui.AlwaysOnTop = true
		gui.MaxDistance = 110
		gui.Adornee = entry.part
		local lbl = Instance.new("TextLabel")
		lbl.Size = UDim2.new(1, 0, 1, 0)
		lbl.BackgroundColor3 = Color3.fromRGB(10, 10, 8)
		lbl.BackgroundTransparency = 0.35
		lbl.Font = Enum.Font.GothamBold
		lbl.TextSize = 16
		lbl.TextStrokeTransparency = 0.15
		lbl.Parent = gui
		local corner = Instance.new("UICorner")
		corner.CornerRadius = UDim.new(0, 9)
		corner.Parent = lbl
		local stroke = Instance.new("UIStroke")
		stroke.Thickness = 1.5
		stroke.Transparency = 0.35
		stroke.Parent = lbl
		gui.Parent = entry.part
		rec = {gui = gui, label = lbl, stroke = stroke}
		markerGuis[entry.part] = rec
	end
	rec.label.Text = text
	rec.label.TextColor3 = color
	if rec.stroke then rec.stroke.Color = color end
	if rec.gui.Parent then rec.gui.Enabled = true end
end

-- стрелка у компаса: показывает направление на ближайшую нужную цель
local arrowLabel = Instance.new("TextLabel")
arrowLabel.AnchorPoint = Vector2.new(0.5, 0)
arrowLabel.Position = UDim2.new(0.5, -108, 0, 4)
arrowLabel.Size = UDim2.fromOffset(34, 34)
arrowLabel.BackgroundTransparency = 1
arrowLabel.Font = Enum.Font.GothamBold
arrowLabel.TextSize = 24
arrowLabel.Text = "▲"
arrowLabel.TextColor3 = Color3.fromRGB(255, 199, 92)
arrowLabel.TextStrokeTransparency = 0.2
arrowLabel.Visible = false
arrowLabel.Parent = objectiveGui

local function updateMarkers(rootPos, camera)
	for _, rec in pairs(markerGuis) do
		if rec.gui.Parent then rec.gui.Enabled = false end
	end
	arrowLabel.Visible = false
	if not deployed() or not rootPos then return end
	local nearestOverall = nil
	local function nearest(objective, unturnedOnly)
		local best, bestDist = nil, math.huge
		for _, e in ipairs(markerCache) do
			if e.objective == objective and e.part.Parent
				and not (unturnedOnly and e.model:GetAttribute("Turned"))
				and math.abs(e.part.Position.Y - rootPos.Y) <= 26 then -- тот же уровень: с поверхности не показываем подземные предметы
				local d = (e.part.Position - rootPos).Magnitude
				if d < bestDist and d <= 110 then best, bestDist = e, d end
			end
		end
		return best, bestDist
	end
	local function show(objective, label, color, unturnedOnly)
		local e, d = nearest(objective, unturnedOnly)
		if e then
			markerFor(e, "◆ " .. label .. " · " .. math.floor(d) .. "м", color or MARKER_COLOR)
			if not nearestOverall or d < nearestOverall.d then
				nearestOverall = {pos = e.part.Position, d = d}
			end
		end
	end
	if player:GetAttribute("HasRustKey") ~= true then show("Ключ", "ключ") end
	if player:GetAttribute("HasIntel") ~= true then show("Разведданные", "разведданные") end
	if not player:GetAttribute("HasMap") then show("Карта", "карта") end
	if (player:GetAttribute("RitualNotes") or 0) < 3 then show("Записка", "записка") end
	if player:GetAttribute("HasC4") == true then show("Точка подрыва", "точка подрыва") end
	if (workspace:GetAttribute("ValvesTurned") or 0) < 3 then show("Вентиль", "вентиль", nil, true) end
	if workspace:GetAttribute("RadioCalled") == true then show("Выход", "ВЫХОД", EXIT_COLOR) end
	if nearestOverall and camera then
		local localDir = camera.CFrame:VectorToObjectSpace(nearestOverall.pos - rootPos)
		arrowLabel.Rotation = math.deg(math.atan2(localDir.X, -localDir.Z))
		arrowLabel.Visible = true
	end
end

local objTimer = 0

RunService:BindToRenderStep("HorrorEquipment", Enum.RenderPriority.Camera.Value + 2, function(dt)
	ensureBeam()
	local camera = workspace.CurrentCamera
	local character, humanoid = livingCharacter()
	local active = deployed() and character ~= nil

	grainTimer += dt
	if grainTimer > 1 / 18 then
		grainTimer = 0
		for _ = 1, 70 do
			local speck = grainParts[math.random(#grainParts)]
			speck.Position = UDim2.fromScale(math.random(), math.random())
		end
	end

	local on = active and player:GetAttribute("FlashOn") == true
	local battery = player:GetAttribute("Battery") or 0
	local power = 1
	if on then
		local flickerUntil = workspace:GetAttribute("FlickerUntil") -- приближение монстра (Часть 2)
		if flickerUntil and workspace:GetServerTimeNow() < flickerUntil then
			power = math.noise(os.clock() * 18, 0) > 0 and 1 or 0.15
		elseif battery < GameConfig.BatteryLowPercent then
			local weak = 0.5 + 0.5 * battery / GameConfig.BatteryLowPercent
			power = math.noise(os.clock() * 9, 3) > -0.3 and weak or 0.12
		end
	end
	-- источник света ближе к центру камеры и вынесен вперёд: у стены луч не режется геометрией
	beamPart.CFrame = camera.CFrame * CFrame.new(0.35, -0.35, -0.9)
	beam.Enabled = on
	spill.Enabled = on
	beam.Brightness = 5.2 * power
	spill.Brightness = 0.7 * power

	-- свой нагрудный свет гасим локально, чтобы не было двойного пятна
	if character then
		local torso = character:FindFirstChild("UpperTorso") or character:FindFirstChild("Torso")
		local attachment = torso and torso:FindFirstChild("FlashAttachment")
		local chest = attachment and attachment:FindFirstChild("ChestLight")
		if chest then chest.Enabled = false end
	end

	stats.Visible = active
	if active and humanoid.Health < 35 then
		hud.DamageFlash.BackgroundTransparency = 0.6 + math.sin(os.clock() * 5) * 0.2
	end

	objTimer += dt
	if objTimer > 0.25 then
		objTimer = 0
		updateObjective(camera)
		if os.clock() - markerScanAt > 3 then
			markerScanAt = os.clock()
			refreshMarkerCache()
		end
		local rootPart = character and character:FindFirstChild("HumanoidRootPart")
		updateMarkers(rootPart and rootPart.Position or nil, camera)
	end
	if not active then
		mapRoot.Visible = false
		wheelRoot.Visible = false
		return
	end

	local role = GameConfig.Roles[player:GetAttribute("Role") or 1]
	stats.RoleLabel.Text = role.Title
	local status = ""
	if player:GetAttribute("Bleeding") then status ..= "  КРОВОТЕЧЕНИЕ" end
	if player:GetAttribute("Poisoned") then status ..= "  ЯД" end
	stats.HealthLabel.Text = "Здоровье: " .. math.ceil(humanoid.Health) .. status
	stats.AmmoLabel.Text = "M1911: " .. (player:GetAttribute("Ammo") or 0)
	stats.BatteryLabel.Text = "Фонарь: " .. math.ceil(battery) .. "%" .. (on and " ●" or " ○")


	if mapRoot.Visible then
		local position = camera.CFrame.Position
		if meMarker and markerTransform then
			meMarker.Visible = tier == currentTier()
			meMarker.Position = markerTransform(position.X, position.Z)
		end
		-- радист ловит пеленг на ближайшую цель
		local text = ""
		if player:GetAttribute("Role") == 3 and mapData then
			local nearest, best = nil, math.huge
			for _, o in ipairs(mapData.objectives) do
				local distance = (o.position - position).Magnitude
				if distance < best then nearest, best = o, distance end
			end
			if nearest then
				local offset = nearest.position - position
				local arrows = {"↑", "↗", "→", "↘", "↓", "↙", "←", "↖"}
				local bearing = math.atan2(offset.X, -offset.Z) -- 0 = север карты
				local index = math.floor((bearing / (math.pi / 4)) + 0.5) % 8 + 1
				local level = offset.Y < -15 and ", ниже" or (offset.Y > 15 and ", выше" or "")
				text = "PRC-25: " .. nearest.name .. " " .. arrows[index] .. " ~" .. math.floor(best) .. level
			end
		end
		paper.Radio.Text = text
	end
end)
