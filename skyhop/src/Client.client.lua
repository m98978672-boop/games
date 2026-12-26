-- Небопрыг: интерфейс, двойной прыжок, рывок, эффекты и звуки. 8+.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local SoundService = game:GetService("SoundService")
local Workspace = game:GetService("Workspace")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local shared = ReplicatedStorage:WaitForChild("Skyhop")
local Config = require(shared:WaitForChild("Config"))
local Rules = require(shared:WaitForChild("Rules"))
local World = require(shared:WaitForChild("WorldData"))
local remotes = shared:WaitForChild("Remotes")
local action = remotes:WaitForChild("Action")
local stateEvent = remotes:WaitForChild("State")
local fxEvent = remotes:WaitForChild("Fx")
local audio = shared:WaitForChild("Audio")
local world = Workspace:WaitForChild("Skyhop")
local palette = Config.Palette

local screen = playerGui:FindFirstChild("SkyhopHUD")
if not screen then
	screen = Instance.new("ScreenGui")
	screen.Name = "SkyhopHUD"
	screen.ResetOnSpawn = false
	screen.IgnoreGuiInset = false
	screen.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets
	screen.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	screen.DisplayOrder = 20
	screen.Parent = playerGui
end
screen:ClearAllChildren()

local root = Instance.new("Frame")
root.Name = "Root"
root.Size = UDim2.fromScale(1, 1)
root.BackgroundTransparency = 1
root.BorderSizePixel = 0
root.Parent = screen

local function corner(parent, radius)
	local item = Instance.new("UICorner")
	item.CornerRadius = UDim.new(0, radius or 14)
	item.Parent = parent
	return item
end

local function stroke(parent, color, thickness)
	local item = Instance.new("UIStroke")
	item.Color = color or palette.Stroke
	item.Thickness = thickness or 1
	item.Transparency = 0.12
	item.Parent = parent
	return item
end

local function frame(parent, name, size, position, color, transparency, radius)
	local item = Instance.new("Frame")
	item.Name = name
	item.Size = size
	item.Position = position
	item.BackgroundColor3 = color or palette.Panel
	item.BackgroundTransparency = transparency or 0
	item.BorderSizePixel = 0
	item.Parent = parent
	if radius then
		corner(item, radius)
	end
	return item
end

local function text(parent, name, value, size, position, color, textSize, bold, align)
	local item = Instance.new("TextLabel")
	item.Name = name
	item.Size = size
	item.Position = position
	item.BackgroundTransparency = 1
	item.BorderSizePixel = 0
	item.Text = value
	item.TextColor3 = color or palette.Text
	item.TextSize = textSize or 16
	item.Font = if bold then Enum.Font.ArialBold else Enum.Font.Arial
	item.TextXAlignment = align or Enum.TextXAlignment.Left
	item.TextYAlignment = Enum.TextYAlignment.Center
	item.TextWrapped = false
	item.TextScaled = false
	item.RichText = false
	item.Parent = parent
	return item
end

local function button(parent, name, value, size, position, color, textColor, textSize)
	local item = Instance.new("TextButton")
	item.Name = name
	item.Size = size
	item.Position = position
	item.BackgroundColor3 = color or palette.PanelLight
	item.BorderSizePixel = 0
	item.Text = value
	item.TextColor3 = textColor or palette.Text
	item.TextSize = textSize or 15
	item.Font = Enum.Font.ArialBold
	item.AutoButtonColor = true
	item.Parent = parent
	corner(item, 12)
	stroke(item, palette.Stroke, 1)
	return item
end

local brand = frame(root, "Brand", UDim2.fromOffset(220, 72), UDim2.fromOffset(16, 12), palette.Background, 0.08, 16)
stroke(brand, palette.Stroke, 1)
local brandStripe = frame(brand, "Stripe", UDim2.fromOffset(5, 42), UDim2.fromOffset(12, 15), palette.Mint, 0, 3)
local brandTitle = text(brand, "Title", "НЕБОПРЫГ", UDim2.fromOffset(180, 30), UDim2.fromOffset(28, 8), palette.Text, 24, true)
local brandSub = text(brand, "Subtitle", "САДЫ ВЕТРА • СЛОЖНЫЙ • 8+", UDim2.fromOffset(180, 20), UDim2.fromOffset(28, 41), palette.Muted, 11, false)

local progress = frame(root, "Progress", UDim2.fromOffset(250, 72), UDim2.new(0.5, -125, 0, 12), palette.Background, 0.08, 16)
stroke(progress, palette.Stroke, 1)
local checkpointText = text(progress, "Checkpoint", "0 / 5", UDim2.fromOffset(90, 30), UDim2.fromOffset(14, 8), palette.Mint, 23, true)
local timerText = text(progress, "Timer", "00:00", UDim2.fromOffset(105, 30), UDim2.fromOffset(125, 8), palette.Text, 21, true, Enum.TextXAlignment.Right)
local zoneText = text(progress, "Zone", "МЯТНЫЕ САДЫ", UDim2.fromOffset(220, 18), UDim2.fromOffset(14, 40), palette.Muted, 11, false)
local windText = text(progress, "Wind", "ВЕТЕР 0/30", UDim2.fromOffset(220, 14), UDim2.fromOffset(14, 55), palette.Gold, 10, true)

local coins = frame(root, "Coins", UDim2.fromOffset(155, 60), UDim2.new(1, -171, 0, 12), palette.Background, 0.08, 16)
stroke(coins, palette.Stroke, 1)
local coinIcon = text(coins, "Icon", "★", UDim2.fromOffset(30, 36), UDim2.fromOffset(10, 10), palette.Gold, 27, true, Enum.TextXAlignment.Center)
local coinValue = text(coins, "Value", "0", UDim2.fromOffset(95, 30), UDim2.fromOffset(45, 8), palette.Text, 24, true)
local coinCaption = text(coins, "Caption", "МОНЕТЫ", UDim2.fromOffset(95, 16), UDim2.fromOffset(45, 37), palette.Muted, 10, true)
local coinFlash = text(coins, "Flash", "", UDim2.fromOffset(75, 24), UDim2.fromOffset(70, 0), palette.Mint, 16, true, Enum.TextXAlignment.Right)

local shopButton = button(root, "Shop", "МАГАЗИН", UDim2.fromOffset(75, 34), UDim2.new(1, -171, 0, 80), palette.PanelLight, palette.Text, 11)
local recordsButton = button(root, "Records", "РЕКОРДЫ", UDim2.fromOffset(75, 34), UDim2.new(1, -91, 0, 80), palette.PanelLight, palette.Text, 10)
local dailyButton = button(root, "Daily", "ПОДАРОК +25", UDim2.fromOffset(155, 34), UDim2.new(1, -171, 0, 120), palette.PanelLight, palette.Gold, 12)
local soundButton = button(root, "Sound", "ЗВУК: ВКЛ", UDim2.fromOffset(155, 32), UDim2.new(1, -171, 0, 160), palette.PanelLight, palette.Mint, 11)

local mission = frame(root, "Mission", UDim2.fromOffset(220, 98), UDim2.fromOffset(16, 94), palette.Background, 0.06, 16)
stroke(mission, palette.Stroke, 1)
local missionTitle = text(mission, "Title", "ПЕЧАТИ ВЕТРА  0/3", UDim2.fromOffset(196, 24), UDim2.fromOffset(12, 8), palette.Gold, 16, true)
local missionStatus = text(mission, "Status", "Испытания: острова 1, 2 и 4", UDim2.fromOffset(196, 24), UDim2.fromOffset(12, 33), palette.Muted, 11, false)
missionStatus.TextWrapped = true
local mapButton = button(mission, "Map", "КАРТА", UDim2.fromOffset(94, 28), UDim2.fromOffset(12, 62), palette.PanelLight, palette.Text, 11)
local questButton = button(mission, "Quest", "ЗАДАНИЕ", UDim2.fromOffset(94, 28), UDim2.fromOffset(114, 62), palette.PanelLight, palette.Gold, 11)

local windBanner = frame(root, "WindBanner", UDim2.fromOffset(320, 34), UDim2.new(0.5, -160, 0, 100), palette.Background, 0.05, 14)
windBanner.Visible = false
stroke(windBanner, palette.Gold, 1)
local windBannerText = text(windBanner, "Text", "ВЕТЕР УДАЧИ • ×2 МОНЕТЫ", UDim2.fromOffset(300, 28), UDim2.fromOffset(10, 3), palette.Gold, 14, true, Enum.TextXAlignment.Center)

local toastFrame = frame(root, "Toast", UDim2.fromOffset(380, 48), UDim2.new(0.5, -190, 0, 145), palette.Background, 0.05, 14)
toastFrame.Visible = false
stroke(toastFrame, palette.Mint, 1)
local toastText = text(toastFrame, "Text", "", UDim2.fromOffset(356, 40), UDim2.fromOffset(12, 4), palette.Text, 14, true, Enum.TextXAlignment.Center)
toastText.TextWrapped = true

local hint = frame(root, "Hint", UDim2.fromOffset(490, 50), UDim2.new(0.5, -245, 1, -75), palette.Background, 0.1, 14)
stroke(hint, palette.Stroke, 1)
local hintText = text(hint, "Text", "Пробел ×2 — двойной прыжок  •  Q — рывок  •  R — к точке", UDim2.fromOffset(466, 40), UDim2.fromOffset(12, 5), palette.Muted, 13, true, Enum.TextXAlignment.Center)
hintText.TextWrapped = true

local dashButton = button(root, "Dash", "РЫВОК  •  Q", UDim2.fromOffset(140, 56), UDim2.new(1, -156, 1, -90), palette.Mint, palette.Background, 15)
local dashBar = frame(dashButton, "Cooldown", UDim2.fromScale(1, 0.12), UDim2.fromScale(0, 0.88), palette.Background, 0.65, 5)
dashBar.Size = UDim2.new(0, 0, 0.12, 0)
local checkpointButton = button(root, "Checkpoint", "К ТОЧКЕ  •  R", UDim2.fromOffset(140, 38), UDim2.new(1, -156, 1, -136), palette.PanelLight, palette.Text, 12)
local restartButton = button(root, "Restart", "ЗАНОВО", UDim2.fromOffset(140, 32), UDim2.new(1, -156, 1, -176), palette.PanelLight, palette.Muted, 11)

local scrim = frame(root, "Modal", UDim2.fromScale(1, 1), UDim2.fromScale(0, 0), palette.Background, 0.45)
scrim.Visible = false
scrim.Active = true
scrim.ZIndex = 10
local modal

local function panel(name, width, height)
	local item = frame(scrim, name, UDim2.fromOffset(width, height), UDim2.new(0.5, -width / 2, 0.5, -height / 2), palette.Panel, 0, 20)
	item.ZIndex = 11
	stroke(item, palette.Stroke, 2)
	return item
end

local shopPanel = panel("ShopPanel", 440, 340)
shopPanel.Visible = false
text(shopPanel, "Title", "СЛЕДЫ ВЕТРА", UDim2.fromOffset(300, 32), UDim2.fromOffset(20, 16), palette.Text, 23, true)
text(shopPanel, "Subtitle", "Только стиль. Никаких платных преимуществ.", UDim2.fromOffset(390, 20), UDim2.fromOffset(20, 52), palette.Muted, 12)
local closeShop = button(shopPanel, "Close", "×", UDim2.fromOffset(34, 30), UDim2.fromOffset(386, 14), palette.PanelLight, palette.Text, 20)
local shopCards = {}
for index, trail in ipairs(Config.Trails) do
	local column = (index - 1) % 2
	local row = math.floor((index - 1) / 2)
	local card = frame(shopPanel, trail.Id, UDim2.fromOffset(190, 88), UDim2.fromOffset(20 + column * 205, 84 + row * 100), palette.Background, 0.04, 14)
	stroke(card, palette.Stroke, 1)
	local swatch = frame(card, "Swatch", UDim2.fromOffset(28, 28), UDim2.fromOffset(12, 12), trail.Color, 0, 9)
	stroke(swatch, palette.Text, 1)
	text(card, "Name", trail.Name, UDim2.fromOffset(125, 24), UDim2.fromOffset(50, 10), palette.Text, 15, true)
	local buy = button(card, "Buy", tostring(trail.Price), UDim2.fromOffset(164, 28), UDim2.fromOffset(12, 48), palette.PanelLight, palette.Gold, 12)
	shopCards[trail.Id] = { card = card, buy = buy }
	buy.Activated:Connect(function()
		action:FireServer("Cosmetic", { id = trail.Id })
	end)
end
local shopRestart = button(shopPanel, "Restart", "НОВЫЙ ЗАБЕГ", UDim2.fromOffset(180, 32), UDim2.fromOffset(130, 294), palette.Mint, palette.Background, 12)

local recordsPanel = panel("RecordsPanel", 400, 330)
recordsPanel.Visible = false
text(recordsPanel, "Title", "РЕКОРДЫ СЕРВЕРА", UDim2.fromOffset(300, 32), UDim2.fromOffset(20, 16), palette.Text, 22, true)
text(recordsPanel, "Subtitle", "Лучшее время среди игроков на этом сервере.", UDim2.fromOffset(350, 20), UDim2.fromOffset(20, 52), palette.Muted, 12)
local closeRecords = button(recordsPanel, "Close", "×", UDim2.fromOffset(34, 30), UDim2.fromOffset(346, 14), palette.PanelLight, palette.Text, 20)
local recordRows = {}
for index = 1, 5 do
	local row = frame(recordsPanel, "Row" .. index, UDim2.fromOffset(360, 38), UDim2.fromOffset(20, 82 + (index - 1) * 43), palette.Background, 0.04, 10)
	local name = text(row, "Name", "—", UDim2.fromOffset(245, 30), UDim2.fromOffset(12, 4), palette.Text, 13, true)
	local value = text(row, "Time", "—", UDim2.fromOffset(80, 30), UDim2.fromOffset(268, 4), palette.Mint, 13, true, Enum.TextXAlignment.Right)
	recordRows[index] = { name = name, value = value }
end

local finishPanel = panel("FinishPanel", 420, 260)
finishPanel.Visible = false
text(finishPanel, "Title", "ТЫ НА ВЕРШИНЕ!", UDim2.fromOffset(350, 36), UDim2.fromOffset(20, 18), palette.Mint, 27, true, Enum.TextXAlignment.Center)
local finishTime = text(finishPanel, "Time", "00:00", UDim2.fromOffset(350, 42), UDim2.fromOffset(20, 65), palette.Text, 31, true, Enum.TextXAlignment.Center)
local finishReward = text(finishPanel, "Reward", "+60 монет", UDim2.fromOffset(350, 28), UDim2.fromOffset(20, 112), palette.Gold, 17, true, Enum.TextXAlignment.Center)
local finishAgain = button(finishPanel, "Again", "ЕЩЁ РАЗ", UDim2.fromOffset(180, 42), UDim2.fromOffset(120, 168), palette.Mint, palette.Background, 15)
local closeFinish = button(finishPanel, "Close", "×", UDim2.fromOffset(34, 30), UDim2.fromOffset(366, 14), palette.PanelLight, palette.Text, 20)

local mapPanel = panel("MapPanel", 420, 320)
mapPanel.Visible = false
text(mapPanel, "Title", "МАРШРУТ", UDim2.fromOffset(300, 32), UDim2.fromOffset(20, 16), palette.Text, 23, true)
text(mapPanel, "Subtitle", "Открытые острова доступны для повторного посещения.", UDim2.fromOffset(370, 20), UDim2.fromOffset(20, 52), palette.Muted, 12)
local closeMap = button(mapPanel, "Close", "×", UDim2.fromOffset(34, 30), UDim2.fromOffset(366, 14), palette.PanelLight, palette.Text, 20)
local mapButtons = {}
for index, checkpoint in ipairs(World.checkpoints) do
	local col = (index - 1) % 2
	local row = math.floor((index - 1) / 2)
	local item = button(mapPanel, "Island" .. checkpoint.id, tostring(checkpoint.id) .. "  " .. checkpoint.name, UDim2.fromOffset(180, 54), UDim2.fromOffset(20 + col * 195, 84 + row * 70), palette.PanelLight, palette.Text, 12)
	mapButtons[checkpoint.id] = item
	item.Activated:Connect(function()
		action:FireServer("Travel", { index = checkpoint.id })
		modal(nil)
	end)
end

local questPanel = panel("QuestPanel", 360, 260)
questPanel.Visible = false
text(questPanel, "Title", "ЕЖЕДНЕВНОЕ ЗАДАНИЕ", UDim2.fromOffset(280, 32), UDim2.fromOffset(20, 16), palette.Text, 21, true)
text(questPanel, "Subtitle", "Обновляется в 00:00 UTC. Награда: 60 монет.", UDim2.fromOffset(320, 20), UDim2.fromOffset(20, 52), palette.Muted, 12)
local closeQuest = button(questPanel, "Close", "×", UDim2.fromOffset(34, 30), UDim2.fromOffset(306, 14), palette.PanelLight, palette.Text, 20)
local questStarsText = text(questPanel, "Stars", "Звёзды: 0/12", UDim2.fromOffset(300, 28), UDim2.fromOffset(20, 88), palette.Text, 16, true)
local questTrialsText = text(questPanel, "Trials", "Испытания: 0/1", UDim2.fromOffset(300, 28), UDim2.fromOffset(20, 120), palette.Text, 16, true)
local questClaim = button(questPanel, "Claim", "ЗАБРАТЬ +60", UDim2.fromOffset(180, 42), UDim2.fromOffset(90, 180), palette.PanelLight, palette.Muted, 14)

local state = { ready = false, checkpoint = 0, coins = 0, stars = 0, finishes = 0, best = 0, bestCombo = 0, seals = {}, trialBest = {}, sealCount = 0, trialId = nil, trialName = "", trialRunes = 0, trialEnds = 0, trialTime = 0, questStars = 0, questTrials = 0, questClaimed = false, combo = 0, comboEnds = 0, runStars = 0, started = 0, finished = false, elapsed = 0, equipped = "mint", owned = { mint = true }, dailyClaimed = false, windActive = false, windEnds = 0, windCharge = 0, windGoal = Config.WindGoal, leaderboard = {} }
local soundOn = true
local activeSounds = {}
local ambientSound = nil
local ambientToken = 0
local hiddenStars = {}
local hiddenRunes = {}
local lastDash = -100
local lastJump = -100
local jumps = 0
local toastToken = 0
local lastFinished = false
local lastWind = false
local compact = false
local stars = {}
local runeVisuals = {}
local moverByPad = {}

modal = function(which)
	scrim.Visible = which ~= nil
	shopPanel.Visible = which == "shop"
	recordsPanel.Visible = which == "records"
	finishPanel.Visible = which == "finish"
	mapPanel.Visible = which == "map"
	questPanel.Visible = which == "quest"
end

local function toast(message, kind)
	toastToken += 1
	local token = toastToken
	toastText.Text = message
	toastText.TextColor3 = if kind == "warning" then palette.Danger elseif kind == "success" then palette.Mint else palette.Text
	toastFrame.Visible = true
	task.delay(3.2, function()
		if token == toastToken then
			toastFrame.Visible = false
		end
	end)
end

local function playSound(name, pitch, volume)
	if not soundOn then
		return
	end
	local template = audio:FindFirstChild(name)
	if not template or not template:IsA("Sound") or template.SoundId == "" then
		return
	end
	local sound = template:Clone()
	sound.Name = "Skyhop_" .. name
	sound.Looped = false
	sound.PlaybackSpeed = (pitch or 1) * template.PlaybackSpeed
	sound.Volume = template.Volume * (volume or 1)
	sound.Parent = SoundService
	table.insert(activeSounds, sound)
	sound.Ended:Connect(function()
		if sound.Parent then
			sound:Destroy()
		end
	end)
	sound:Play()
	Debris:AddItem(sound, 4)
end

local function soundPattern(name)
	local template = audio:FindFirstChild(name)
	if not template then
		return
	end
	local custom = string.sub(template.SoundId, 1, 13) == "rbxassetid://"
	if custom then
		playSound(name, 1, 1)
		return
	end
	if name == "Star" then
		playSound(name, 1, 1)
		task.delay(0.065, function() playSound(name, 1.25, 0.65) end)
	elseif name == "Checkpoint" then
		for index, pitch in ipairs({ 0.95, 1.18, 1.45 }) do
			task.delay((index - 1) * 0.085, function() playSound(name, pitch, 0.8) end)
		end
	elseif name == "Finish" then
		for index, pitch in ipairs({ 0.85, 1.05, 1.28, 1.55, 1.9 }) do
			task.delay((index - 1) * 0.10, function() playSound(name, pitch, 0.75) end)
		end
	else
		playSound(name, 1, 1)
	end
end

local function updateAmbient()
	local template = audio:FindFirstChild("Ambient")
	ambientToken += 1
	local token = ambientToken
	if ambientSound then
		ambientSound:Destroy()
		ambientSound = nil
	end
	if not soundOn or not template or template.SoundId == "" then
		return
	end
	if string.sub(template.SoundId, 1, 13) == "rbxassetid://" then
		ambientSound = template:Clone()
		ambientSound.Name = "Skyhop_Ambient"
		ambientSound.Looped = true
		ambientSound.Parent = SoundService
		ambientSound:Play()
		return
	end
	task.spawn(function()
		while soundOn and token == ambientToken do
			playSound("Ambient", 0.8, 0.5)
			task.delay(0.42, function() if soundOn and token == ambientToken then playSound("Ambient", 1.08, 0.32) end end)
			task.delay(0.88, function() if soundOn and token == ambientToken then playSound("Ambient", 1.35, 0.22) end end)
			task.wait(8)
		end
	end)
end

local function burst(position, color, count)
	local part = Instance.new("Part")
	part.Name = "SkyhopBurst"
	part.Anchored = true
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	part.Transparency = 1
	part.Size = Vector3.new(0.2, 0.2, 0.2)
	part.Position = position
	part.Parent = Workspace
	local emitter = Instance.new("ParticleEmitter")
	emitter.Texture = "rbxasset://textures/particles/sparkles_main.dds"
	emitter.Color = ColorSequence.new(color, Color3.new(1, 1, 1))
	emitter.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.45), NumberSequenceKeypoint.new(1, 0) })
	emitter.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(1, 1) })
	emitter.Lifetime = NumberRange.new(0.4, 0.9)
	emitter.Speed = NumberRange.new(4, 10)
	emitter.SpreadAngle = Vector2.new(180, 180)
	emitter.LightEmission = 0.85
	emitter.LightInfluence = 0
	emitter.Rate = 0
	emitter.Parent = part
	emitter:Emit(count or 18)
	Debris:AddItem(part, 2)
end

local function confetti(position)
	for index = 1, 24 do
		local piece = Instance.new("Part")
		piece.Name = "SkyhopConfetti"
		piece.Size = Vector3.new(0.28, 0.65, 0.12)
		piece.Material = Enum.Material.Neon
		piece.Color = ({ palette.Mint, palette.Gold, palette.Pink, palette.Blue })[(index - 1) % 4 + 1]
		piece.Anchored = false
		piece.CanCollide = false
		piece.CanTouch = false
		piece.CanQuery = false
		piece.CFrame = CFrame.new(position + Vector3.new(math.random(-4, 4), 5, math.random(-4, 4))) * CFrame.Angles(math.random(), math.random(), math.random())
		piece.AssemblyLinearVelocity = Vector3.new(math.random(-14, 14), math.random(12, 25), math.random(-14, 14))
		piece.AssemblyAngularVelocity = Vector3.new(math.random(-8, 8), math.random(-8, 8), math.random(-8, 8))
		piece.Parent = Workspace
		Debris:AddItem(piece, 3)
	end
end

local function hideStar(id, hidden)
	local model = world.Stars:FindFirstChild("Star" .. string.sub(id, 2))
	if not model then
		return
	end
	for _, item in ipairs(model:GetDescendants()) do
		if item:IsA("BasePart") and item.Name ~= "Trigger" then
			item.LocalTransparencyModifier = if hidden then 1 else 0
		elseif item:IsA("PointLight") then
			item.Enabled = not hidden
		end
	end
	if hidden then
		hiddenStars[id] = true
	else
		hiddenStars[id] = nil
	end
end

local function resetStars()
	for id in pairs(hiddenStars) do
		hideStar(id, false)
	end
end

local function hideRune(id, hidden)
	for _, trial in ipairs(World.trials) do
		local model = world.Trials:FindFirstChild(trial.id)
		local folder = model and model:FindFirstChild("Runes")
		local rune = folder and folder:FindFirstChild(id)
		if rune then
			for _, item in ipairs(rune:GetDescendants()) do
				if item:IsA("BasePart") and item.Name ~= "Trigger" then item.LocalTransparencyModifier = if hidden then 1 else 0
				elseif item:IsA("PointLight") or item:IsA("BillboardGui") then item.Enabled = not hidden end
			end
			if hidden then hiddenRunes[id] = true else hiddenRunes[id] = nil end
			return
		end
	end
end

local function resetRunes()
	for id in pairs(hiddenRunes) do hideRune(id, false) end
end

local function updateGate()
	local portal = world.Decor:FindFirstChild("Portal")
	local gate = portal and portal:FindFirstChild("Gate")
	local open = state.sealCount >= 3
	if gate then
		for _, item in ipairs(gate:GetChildren()) do
			if item:IsA("BasePart") and string.sub(item.Name, 1, 7) == "GateBar" then item.LocalTransparencyModifier = if open then 1 else 0 end
		end
	end
	local emitter = portal and portal:FindFirstChild("PortalEmitter")
	local label = emitter and emitter:FindFirstChild("Label")
	local panel = label and label:FindFirstChild("Panel")
	local textLabel = panel and panel:FindFirstChild("Text")
	if textLabel then textLabel.Text = if open then "ПОРТАЛ ОТКРЫТ • ФИНИШ" else "ФИНИШ • 3 ПЕЧАТИ ВЕТРА" end
end

local function trailFor(target)
	local character = target.Character
	if not character then
		return
	end
	local rootPart = character:FindFirstChild("HumanoidRootPart")
	if not rootPart then
		return
	end
	local trailId = target:GetAttribute("SkyhopTrail") or "mint"
	local trailColor = Config.getTrail(trailId).Color
	local trail = rootPart:FindFirstChild("SkyhopTrail")
	if not trail then
		local a = Instance.new("Attachment")
		a.Name = "SkyhopTrailA"
		a.Position = Vector3.new(0, 0.7, 0.45)
		a.Parent = rootPart
		local b = Instance.new("Attachment")
		b.Name = "SkyhopTrailB"
		b.Position = Vector3.new(0, -0.7, 0.45)
		b.Parent = rootPart
		trail = Instance.new("Trail")
		trail.Name = "SkyhopTrail"
		trail.Attachment0 = a
		trail.Attachment1 = b
		trail.Lifetime = 0.38
		trail.MinLength = 0.08
		trail.LightEmission = 0.75
		trail.LightInfluence = 0
		trail.FaceCamera = true
		trail.WidthScale = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.8), NumberSequenceKeypoint.new(1, 0) })
		trail.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.1), NumberSequenceKeypoint.new(1, 1) })
		trail.Parent = rootPart
	end
	trail.Color = ColorSequence.new(trailColor, Color3.new(1, 1, 1))
end

local function bindTrail(target)
	target.CharacterAdded:Connect(function(character)
		character:WaitForChild("HumanoidRootPart", 10)
		trailFor(target)
	end)
	target:GetAttributeChangedSignal("SkyhopTrail"):Connect(function()
		trailFor(target)
	end)
	if target.Character then
		trailFor(target)
	end
end

local function refreshUI()
	checkpointText.Text = tostring(state.checkpoint) .. " / 5"
	checkpointButton.Text = if state.finished then "ЕЩЁ РАЗ" elseif compact then "К ТОЧКЕ" else "К ТОЧКЕ  •  R"
	coinValue.Text = tostring(state.coins)
	local nextPoint = World.checkpoints[state.checkpoint + 2]
	zoneText.Text = if state.finished then "ФИНИШ!" elseif nextPoint then string.upper(nextPoint.name) else "ВЕРШИНА ВЕТРА"
	windText.Text = if state.windActive then "ВЕТЕР: ×2 МОНЕТЫ" else "ВЕТЕР " .. tostring(state.windCharge) .. "/" .. tostring(state.windGoal)
	missionTitle.Text = "ПЕЧАТИ ВЕТРА  " .. tostring(state.sealCount) .. "/3"
	if state.trialId then
		local left = math.max(0, math.ceil(state.trialEnds - Workspace:GetServerTimeNow()))
		missionStatus.Text = state.trialName .. " • " .. tostring(state.trialRunes) .. "/3 • " .. tostring(left) .. "с"
	elseif state.sealCount >= 3 then
		missionStatus.Text = "Портал открыт • доберись до вершины"
	else
		missionStatus.Text = "Испытания: острова 1, 2 и 4"
	end
	for id, item in pairs(mapButtons) do
		local unlocked = id <= state.checkpoint
		local checkpoint = World.checkpoints[id + 1]
		item.Text = tostring(id) .. "  " .. checkpoint.name
		for _, trial in ipairs(World.trials) do
			if trial.island == id then
				local best = (state.trialBest or {})[trial.id] or 0
				item.Text ..= "\n" .. (if state.seals[trial.id] then "ПЕЧАТЬ • " .. Rules.formatTime(best) else "ИСПЫТАНИЕ • " .. tostring(trial.time) .. "с")
			end
		end
		item.BackgroundColor3 = if unlocked then palette.PanelLight else palette.Background
		item.TextColor3 = if unlocked then palette.Text else palette.Muted
		item.AutoButtonColor = unlocked
	end
	questStarsText.Text = "Звёзды: " .. tostring(math.min(state.questStars, Config.QuestStars)) .. "/" .. tostring(Config.QuestStars)
	questTrialsText.Text = "Испытания: " .. tostring(math.min(state.questTrials, Config.QuestTrials)) .. "/" .. tostring(Config.QuestTrials)
	local ready = state.questStars >= Config.QuestStars and state.questTrials >= Config.QuestTrials and not state.questClaimed
	questClaim.Text = if state.questClaimed then "ПОЛУЧЕНО" elseif ready then "ЗАБРАТЬ +" .. tostring(Config.QuestReward) else "ЕЩЁ НЕ ГОТОВО"
	questClaim.BackgroundColor3 = if ready then palette.Gold else palette.PanelLight
	questClaim.TextColor3 = if ready then palette.Background else palette.Muted
	questClaim.AutoButtonColor = ready
	updateGate()
	dailyButton.Text = if state.dailyClaimed then "ПОЛУЧЕНО" else "ПОДАРОК +25"
	if compact then
		dailyButton.Text = if state.dailyClaimed then "ПОЛУЧЕНО" else "ПОДАРОК"
	end
	for _, trail in ipairs(Config.Trails) do
		local card = shopCards[trail.Id]
		if card then
			if state.equipped == trail.Id then
				card.buy.Text = "ВЫБРАН"
				card.buy.BackgroundColor3 = palette.Mint
				card.buy.TextColor3 = palette.Background
			elseif state.owned[trail.Id] then
				card.buy.Text = "ВЫБРАТЬ"
				card.buy.BackgroundColor3 = palette.PanelLight
				card.buy.TextColor3 = palette.Text
			else
				card.buy.Text = tostring(trail.Price) .. " МОНЕТ"
				card.buy.BackgroundColor3 = palette.PanelLight
				card.buy.TextColor3 = palette.Gold
			end
		end
	end
	for index, row in ipairs(recordRows) do
		local entry = state.leaderboard[index]
		if entry then
			row.name.Text = tostring(index) .. "  " .. entry.name
			row.value.Text = if entry.best > 0 then Rules.formatTime(entry.best) else "—"
		else
			row.name.Text = "—"
			row.value.Text = "—"
		end
	end
	if state.finished and not lastFinished then
		finishTime.Text = Rules.formatTime(state.elapsed)
		local reward = Rules.finishReward(Config.FinishValue, Config.StarBonusAt, Config.StarBonusValue, state.runStars, state.elapsed, Config.SpeedBonusAt, Config.SpeedBonusValue)
		finishReward.Text = "+" .. tostring(reward) .. " монет • " .. tostring(state.runStars) .. " звёзд"
		modal("finish")
	end
	lastFinished = state.finished
	if state.windActive and not lastWind then
		windBanner.Visible = not compact
	end
	if not state.windActive then
		windBanner.Visible = false
	end
	lastWind = state.windActive
end

local function layout()
	local camera = Workspace.CurrentCamera
	local viewport = if camera then camera.ViewportSize else Vector2.new(1280, 720)
	compact = viewport.X < 720 or (UserInputService.TouchEnabled and viewport.X < 1000)
	if compact then
		local small = viewport.X < 360
		brand.Size = UDim2.fromOffset(if small then 112 else 130, 54)
		brand.Position = UDim2.fromOffset(8, 8)
		brandStripe.Size = UDim2.fromOffset(4, 30)
		brandStripe.Position = UDim2.fromOffset(8, 12)
		brandTitle.Size = UDim2.fromOffset(if small then 92 else 108, 25)
		brandTitle.Position = UDim2.fromOffset(18, 5)
		brandTitle.TextSize = if small then 15 else 17
		brandSub.Size = UDim2.fromOffset(if small then 92 else 108, 16)
		brandSub.Position = UDim2.fromOffset(18, 32)
		brandSub.TextSize = 8
		brandSub.Text = "СЛОЖНЫЙ • 8+"
		coins.Size = UDim2.fromOffset(if small then 62 else 70, 54)
		coins.Position = UDim2.fromOffset(if small then 126 else 144, 8)
		coinIcon.Visible = false
		coinValue.Position = UDim2.fromOffset(6, 5)
		coinValue.Size = UDim2.fromOffset(if small then 50 else 58, 27)
		coinValue.TextSize = 20
		coinCaption.Position = UDim2.fromOffset(6, 34)
		coinCaption.Size = UDim2.fromOffset(if small then 50 else 58, 13)
		coinCaption.TextSize = 8
		coinFlash.Position = UDim2.fromOffset(6, 0)
		coinFlash.Size = UDim2.fromOffset(50, 18)
		coinFlash.TextSize = 12
		progress.Size = UDim2.fromOffset(if small then 110 else 120, 54)
		progress.Position = UDim2.new(1, if small then -118 else -128, 0, 8)
		checkpointText.Size = UDim2.fromOffset(46, 24)
		checkpointText.Position = UDim2.fromOffset(8, 4)
		checkpointText.TextSize = 17
		timerText.Size = UDim2.fromOffset(56, 24)
		timerText.Position = UDim2.fromOffset(if small then 46 else 56, 4)
		timerText.TextSize = 14
		zoneText.Size = UDim2.fromOffset(if small then 94 else 104, 14)
		zoneText.Position = UDim2.fromOffset(8, 28)
		zoneText.TextSize = 8
		windText.Size = UDim2.fromOffset(if small then 94 else 104, 12)
		windText.Position = UDim2.fromOffset(8, 41)
		windText.TextSize = 8
		shopButton.Size = UDim2.fromOffset(if small then 78 else 92, 30)
		shopButton.Position = UDim2.fromOffset(8, 70)
		shopButton.TextSize = 10
		recordsButton.Size = UDim2.fromOffset(if small then 78 else 92, 30)
		recordsButton.Position = UDim2.fromOffset(if small then 92 else 106, 70)
		recordsButton.TextSize = 9
		dailyButton.Size = UDim2.fromOffset(if small then 78 else 92, 30)
		dailyButton.Position = UDim2.fromOffset(if small then 176 else 204, 70)
		dailyButton.TextSize = 9
		soundButton.Size = UDim2.fromOffset(if small then 48 else 48, 30)
		soundButton.Position = UDim2.new(1, -56, 0, 70)
		soundButton.Text = "ЗВУК"
		soundButton.TextSize = 9
		mission.Size = UDim2.fromOffset(140, 72)
		mission.Position = UDim2.fromOffset(8, 108)
		missionTitle.Size = UDim2.fromOffset(124, 20)
		missionTitle.Position = UDim2.fromOffset(8, 5)
		missionTitle.TextSize = 12
		missionStatus.Size = UDim2.fromOffset(124, 18)
		missionStatus.Position = UDim2.fromOffset(8, 25)
		missionStatus.TextSize = 9
		mapButton.Size = UDim2.fromOffset(60, 22)
		mapButton.Position = UDim2.fromOffset(8, 46)
		mapButton.TextSize = 9
		questButton.Size = UDim2.fromOffset(60, 22)
		questButton.Position = UDim2.fromOffset(72, 46)
		questButton.TextSize = 9
		windBanner.Size = UDim2.fromOffset(280, 30)
		windBanner.Position = UDim2.new(0.5, -140, 0, 188)
		windBannerText.Size = UDim2.fromOffset(264, 24)
		windBannerText.Position = UDim2.fromOffset(8, 3)
		windBannerText.TextSize = 11
		toastFrame.Size = UDim2.fromOffset(290, 46)
		toastFrame.Position = UDim2.new(0.5, -145, 0, 220)
		toastText.Size = UDim2.fromOffset(270, 38)
		toastText.Position = UDim2.fromOffset(10, 4)
		toastText.TextSize = 12
		hint.Size = UDim2.fromOffset(290, 44)
		hint.Position = UDim2.new(0.5, -145, 0, 110)
		hintText.Size = UDim2.fromOffset(270, 36)
		hintText.Position = UDim2.fromOffset(10, 4)
		hintText.TextSize = 10
		hintText.Text = "Прыжок ×2  •  РЫВОК  •  К ТОЧКЕ"
		hint.Visible = false
		dashButton.Size = UDim2.fromOffset(118, 48)
		dashButton.Position = UDim2.new(0.5, -59, 1, -78)
		dashButton.TextSize = 13
		checkpointButton.Size = UDim2.fromOffset(118, 34)
		checkpointButton.Position = UDim2.new(0.5, -59, 1, -120)
		checkpointButton.TextSize = 11
		restartButton.Visible = false
		shopPanel.Size = UDim2.fromOffset(320, 340)
		shopPanel.Position = UDim2.new(0.5, -160, 0.5, -170)
		closeShop.Position = UDim2.fromOffset(274, 14)
		shopPanel.Title.Size = UDim2.fromOffset(240, 32)
		shopPanel.Subtitle.Size = UDim2.fromOffset(280, 20)
		shopPanel.Subtitle.TextSize = 10
		for index, trail in ipairs(Config.Trails) do
			local card = shopCards[trail.Id].card
			local col = (index - 1) % 2
			local row = math.floor((index - 1) / 2)
			card.Size = UDim2.fromOffset(132, 88)
			card.Position = UDim2.fromOffset(18 + col * 150, 84 + row * 100)
			card.Swatch.Size = UDim2.fromOffset(22, 22)
			card.Swatch.Position = UDim2.fromOffset(8, 10)
			card:FindFirstChild("Name").Size = UDim2.fromOffset(88, 24)
			card:FindFirstChild("Name").Position = UDim2.fromOffset(36, 8)
			card:FindFirstChild("Name").TextSize = 12
			shopCards[trail.Id].buy.Size = UDim2.fromOffset(112, 28)
			shopCards[trail.Id].buy.Position = UDim2.fromOffset(10, 48)
			shopCards[trail.Id].buy.TextSize = 10
		end
		shopRestart.Position = UDim2.fromOffset(70, 294)
		recordsPanel.Size = UDim2.fromOffset(320, 330)
		recordsPanel.Position = UDim2.new(0.5, -160, 0.5, -165)
		closeRecords.Position = UDim2.fromOffset(274, 14)
		recordsPanel.Title.Size = UDim2.fromOffset(240, 32)
		recordsPanel.Subtitle.Size = UDim2.fromOffset(280, 20)
		recordsPanel.Subtitle.TextSize = 10
		for _, row in ipairs(recordRows) do
			row.name.Parent.Size = UDim2.fromOffset(280, 38)
			row.name.Size = UDim2.fromOffset(180, 30)
			row.value.Position = UDim2.fromOffset(196, 4)
			row.value.Size = UDim2.fromOffset(70, 30)
		end
		finishPanel.Size = UDim2.fromOffset(320, 260)
		finishPanel.Position = UDim2.new(0.5, -160, 0.5, -130)
		finishPanel.Title.Size = UDim2.fromOffset(280, 36)
		finishTime.Size = UDim2.fromOffset(280, 42)
		finishReward.Size = UDim2.fromOffset(280, 28)
		finishAgain.Position = UDim2.fromOffset(70, 168)
		closeFinish.Position = UDim2.fromOffset(274, 14)
		mapPanel.Size = UDim2.fromOffset(320, 320)
		mapPanel.Position = UDim2.new(0.5, -160, 0.5, -160)
		mapPanel.Title.Size = UDim2.fromOffset(240, 32)
		mapPanel.Subtitle.Size = UDim2.fromOffset(280, 20)
		mapPanel.Subtitle.TextSize = 10
		closeMap.Position = UDim2.fromOffset(274, 14)
		for index, checkpoint in ipairs(World.checkpoints) do
			local col = (index - 1) % 2
			local row = math.floor((index - 1) / 2)
			local item = mapButtons[checkpoint.id]
			item.Size = UDim2.fromOffset(132, 54)
			item.Position = UDim2.fromOffset(18 + col * 150, 84 + row * 70)
			item.TextSize = 10
		end
		questPanel.Size = UDim2.fromOffset(320, 260)
		questPanel.Position = UDim2.new(0.5, -160, 0.5, -130)
		questPanel.Title.Size = UDim2.fromOffset(240, 32)
		questPanel.Subtitle.Size = UDim2.fromOffset(280, 20)
		questPanel.Subtitle.TextSize = 10
		closeQuest.Position = UDim2.fromOffset(274, 14)
		questClaim.Position = UDim2.fromOffset(70, 180)
	else
		brand.Size = UDim2.fromOffset(220, 72)
		brand.Position = UDim2.fromOffset(16, 12)
		brandStripe.Size = UDim2.fromOffset(5, 42)
		brandStripe.Position = UDim2.fromOffset(12, 15)
		brandTitle.Size = UDim2.fromOffset(180, 30)
		brandTitle.Position = UDim2.fromOffset(28, 8)
		brandTitle.TextSize = 24
		brandSub.Size = UDim2.fromOffset(180, 20)
		brandSub.Position = UDim2.fromOffset(28, 41)
		brandSub.TextSize = 11
		brandSub.Text = "САДЫ ВЕТРА • СЛОЖНЫЙ • 8+"
		coins.Size = UDim2.fromOffset(155, 60)
		coins.Position = UDim2.new(1, -171, 0, 12)
		coinIcon.Visible = true
		coinValue.Position = UDim2.fromOffset(45, 8)
		coinValue.Size = UDim2.fromOffset(95, 30)
		coinValue.TextSize = 24
		coinCaption.Position = UDim2.fromOffset(45, 37)
		coinCaption.Size = UDim2.fromOffset(95, 16)
		coinCaption.TextSize = 10
		coinFlash.Position = UDim2.fromOffset(70, 0)
		coinFlash.Size = UDim2.fromOffset(75, 24)
		coinFlash.TextSize = 16
		progress.Size = UDim2.fromOffset(250, 72)
		progress.Position = UDim2.new(0.5, -125, 0, 12)
		checkpointText.Size = UDim2.fromOffset(90, 30)
		checkpointText.Position = UDim2.fromOffset(14, 8)
		checkpointText.TextSize = 23
		timerText.Size = UDim2.fromOffset(105, 30)
		timerText.Position = UDim2.fromOffset(125, 8)
		timerText.TextSize = 21
		zoneText.Size = UDim2.fromOffset(220, 18)
		zoneText.Position = UDim2.fromOffset(14, 40)
		zoneText.TextSize = 11
		windText.Size = UDim2.fromOffset(220, 14)
		windText.Position = UDim2.fromOffset(14, 55)
		windText.TextSize = 10
		shopButton.Size = UDim2.fromOffset(75, 34)
		shopButton.Position = UDim2.new(1, -171, 0, 80)
		shopButton.TextSize = 11
		recordsButton.Size = UDim2.fromOffset(75, 34)
		recordsButton.Position = UDim2.new(1, -91, 0, 80)
		recordsButton.TextSize = 10
		dailyButton.Size = UDim2.fromOffset(155, 34)
		dailyButton.Position = UDim2.new(1, -171, 0, 120)
		dailyButton.TextSize = 12
		soundButton.Size = UDim2.fromOffset(155, 32)
		soundButton.Position = UDim2.new(1, -171, 0, 160)
		soundButton.Text = if soundOn then "ЗВУК: ВКЛ" else "ЗВУК: ВЫКЛ"
		soundButton.TextSize = 11
		mission.Size = UDim2.fromOffset(220, 98)
		mission.Position = UDim2.fromOffset(16, 94)
		missionTitle.Size = UDim2.fromOffset(196, 24)
		missionTitle.Position = UDim2.fromOffset(12, 8)
		missionTitle.TextSize = 16
		missionStatus.Size = UDim2.fromOffset(196, 24)
		missionStatus.Position = UDim2.fromOffset(12, 33)
		missionStatus.TextSize = 11
		mapButton.Size = UDim2.fromOffset(94, 28)
		mapButton.Position = UDim2.fromOffset(12, 62)
		mapButton.TextSize = 11
		questButton.Size = UDim2.fromOffset(94, 28)
		questButton.Position = UDim2.fromOffset(114, 62)
		questButton.TextSize = 11
		windBanner.Size = UDim2.fromOffset(320, 34)
		windBanner.Position = UDim2.new(0.5, -160, 0, 100)
		windBannerText.Size = UDim2.fromOffset(300, 28)
		windBannerText.Position = UDim2.fromOffset(10, 3)
		windBannerText.TextSize = 14
		toastFrame.Size = UDim2.fromOffset(380, 48)
		toastFrame.Position = UDim2.new(0.5, -190, 0, 145)
		toastText.Size = UDim2.fromOffset(356, 40)
		toastText.Position = UDim2.fromOffset(12, 4)
		toastText.TextSize = 14
		hint.Size = UDim2.fromOffset(490, 50)
		hint.Position = UDim2.new(0.5, -245, 1, -75)
		hintText.Size = UDim2.fromOffset(466, 40)
		hintText.Position = UDim2.fromOffset(12, 5)
		hintText.TextSize = 13
		hintText.Text = "Пробел ×2 — двойной прыжок  •  Q — рывок  •  R — к точке"
		dashButton.Size = UDim2.fromOffset(140, 56)
		dashButton.Position = UDim2.new(1, -156, 1, -90)
		dashButton.TextSize = 15
		checkpointButton.Size = UDim2.fromOffset(140, 38)
		checkpointButton.Position = UDim2.new(1, -156, 1, -136)
		checkpointButton.TextSize = 12
		restartButton.Visible = true
		shopPanel.Size = UDim2.fromOffset(440, 340)
		shopPanel.Position = UDim2.new(0.5, -220, 0.5, -170)
		closeShop.Position = UDim2.fromOffset(386, 14)
		shopPanel.Title.Size = UDim2.fromOffset(300, 32)
		shopPanel.Subtitle.Size = UDim2.fromOffset(390, 20)
		shopPanel.Subtitle.TextSize = 12
		for index, trail in ipairs(Config.Trails) do
			local card = shopCards[trail.Id].card
			local col = (index - 1) % 2
			local row = math.floor((index - 1) / 2)
			card.Size = UDim2.fromOffset(190, 88)
			card.Position = UDim2.fromOffset(20 + col * 205, 84 + row * 100)
			card.Swatch.Size = UDim2.fromOffset(28, 28)
			card.Swatch.Position = UDim2.fromOffset(12, 12)
			card:FindFirstChild("Name").Size = UDim2.fromOffset(125, 24)
			card:FindFirstChild("Name").Position = UDim2.fromOffset(50, 10)
			card:FindFirstChild("Name").TextSize = 15
			shopCards[trail.Id].buy.Size = UDim2.fromOffset(164, 28)
			shopCards[trail.Id].buy.Position = UDim2.fromOffset(12, 48)
			shopCards[trail.Id].buy.TextSize = 12
		end
		shopRestart.Position = UDim2.fromOffset(130, 294)
		recordsPanel.Size = UDim2.fromOffset(400, 330)
		recordsPanel.Position = UDim2.new(0.5, -200, 0.5, -165)
		closeRecords.Position = UDim2.fromOffset(346, 14)
		recordsPanel.Title.Size = UDim2.fromOffset(300, 32)
		recordsPanel.Subtitle.Size = UDim2.fromOffset(350, 20)
		recordsPanel.Subtitle.TextSize = 12
		for _, row in ipairs(recordRows) do
			row.name.Parent.Size = UDim2.fromOffset(360, 38)
			row.name.Size = UDim2.fromOffset(245, 30)
			row.value.Position = UDim2.fromOffset(268, 4)
			row.value.Size = UDim2.fromOffset(80, 30)
		end
		finishPanel.Size = UDim2.fromOffset(420, 260)
		finishPanel.Position = UDim2.new(0.5, -210, 0.5, -130)
		finishPanel.Title.Size = UDim2.fromOffset(350, 36)
		finishTime.Size = UDim2.fromOffset(350, 42)
		finishReward.Size = UDim2.fromOffset(350, 28)
		finishAgain.Position = UDim2.fromOffset(120, 168)
		closeFinish.Position = UDim2.fromOffset(366, 14)
		mapPanel.Size = UDim2.fromOffset(420, 320)
		mapPanel.Position = UDim2.new(0.5, -210, 0.5, -160)
		mapPanel.Title.Size = UDim2.fromOffset(300, 32)
		mapPanel.Subtitle.Size = UDim2.fromOffset(370, 20)
		mapPanel.Subtitle.TextSize = 12
		closeMap.Position = UDim2.fromOffset(366, 14)
		for index, checkpoint in ipairs(World.checkpoints) do
			local col = (index - 1) % 2
			local row = math.floor((index - 1) / 2)
			local item = mapButtons[checkpoint.id]
			item.Size = UDim2.fromOffset(180, 54)
			item.Position = UDim2.fromOffset(20 + col * 195, 84 + row * 70)
			item.TextSize = 12
		end
		questPanel.Size = UDim2.fromOffset(360, 260)
		questPanel.Position = UDim2.new(0.5, -180, 0.5, -130)
		questPanel.Title.Size = UDim2.fromOffset(280, 32)
		questPanel.Subtitle.Size = UDim2.fromOffset(320, 20)
		questPanel.Subtitle.TextSize = 12
		closeQuest.Position = UDim2.fromOffset(306, 14)
		questClaim.Position = UDim2.fromOffset(90, 180)
	end
	soundButton.TextColor3 = if soundOn then palette.Mint else palette.Muted
	refreshUI()
end

local function dash()
	if os.clock() - lastDash < Config.DashCooldown then
		return
	end
	local character = player.Character
	local rootPart = character and character:FindFirstChild("HumanoidRootPart")
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if not rootPart or not humanoid or humanoid.Health <= 0 then
		return
	end
	local direction = humanoid.MoveDirection
	if direction.Magnitude < 0.05 then
		local camera = Workspace.CurrentCamera
		direction = if camera then camera.CFrame.LookVector else rootPart.CFrame.LookVector
	end
	direction = Vector3.new(direction.X, 0, direction.Z)
	if direction.Magnitude < 0.05 then
		direction = Vector3.new(0, 0, -1)
	end
	direction = direction.Unit
	lastDash = os.clock()
	rootPart.AssemblyLinearVelocity = direction * Config.DashSpeed + Vector3.new(0, math.max(rootPart.AssemblyLinearVelocity.Y, Config.DashLift), 0)
	action:FireServer("Dash", { direction = direction })
	burst(rootPart.Position, Config.getTrail(state.equipped).Color, 12)
	playSound("Dash", 1, 0.8)
end

local function jump()
	local character = player.Character
	local rootPart = character and character:FindFirstChild("HumanoidRootPart")
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if not rootPart or not humanoid or humanoid.Health <= 0 then
		return
	end
	local stateNow = humanoid:GetState()
	local grounded = (humanoid.FloorMaterial ~= Enum.Material.Air or stateNow == Enum.HumanoidStateType.Landed) and stateNow ~= Enum.HumanoidStateType.Jumping and stateNow ~= Enum.HumanoidStateType.Freefall
	if grounded then
		jumps = 0
	end
	if os.clock() - lastJump < 0.18 then
		return
	end
	if grounded and jumps == 0 then
		jumps = 1
		lastJump = os.clock()
		return
	end
	if jumps < 2 then
		jumps = 2
		lastJump = os.clock()
		rootPart.AssemblyLinearVelocity = Vector3.new(rootPart.AssemblyLinearVelocity.X, Config.DoubleJumpPower, rootPart.AssemblyLinearVelocity.Z)
		burst(rootPart.Position, palette.Mint, 14)
		playSound("Jump", 1.25, 0.8)
	end
end

local function bindCharacter(character)
	local humanoid = character:WaitForChild("Humanoid", 10)
	if not humanoid then
		return
	end
	jumps = 0
	lastJump = -100
	humanoid.StateChanged:Connect(function(_, newState)
		if newState == Enum.HumanoidStateType.Landed or newState == Enum.HumanoidStateType.Running then
			jumps = 0
		elseif newState == Enum.HumanoidStateType.Jumping and jumps == 0 then
			jumps = 1
		end
	end)
	character:WaitForChild("HumanoidRootPart", 10)
	trailFor(player)
end

shopButton.Activated:Connect(function() modal("shop"); soundPattern("Click") end)
recordsButton.Activated:Connect(function() modal("records"); soundPattern("Click") end)
mapButton.Activated:Connect(function() modal("map"); soundPattern("Click") end)
questButton.Activated:Connect(function() modal("quest"); soundPattern("Click") end)
questClaim.Activated:Connect(function() action:FireServer("Quest", {}); soundPattern("Click") end)
dailyButton.Activated:Connect(function() action:FireServer("Daily", {}); soundPattern("Click") end)
soundButton.Activated:Connect(function()
	soundOn = not soundOn
	if not soundOn then
		for _, sound in ipairs(activeSounds) do
			if sound.Parent then sound:Stop() end
		end
	end
	updateAmbient()
	layout()
end)
dashButton.Activated:Connect(dash)
checkpointButton.Activated:Connect(function() action:FireServer(if state.finished then "Restart" else "Respawn", {}); soundPattern("Click") end)
restartButton.Activated:Connect(function() action:FireServer("Restart", {}); soundPattern("Click") end)
shopRestart.Activated:Connect(function() modal(nil); action:FireServer("Restart", {}); soundPattern("Click") end)
finishAgain.Activated:Connect(function() modal(nil); action:FireServer("Restart", {}); soundPattern("Click") end)
closeShop.Activated:Connect(function() modal(nil); soundPattern("Click") end)
closeRecords.Activated:Connect(function() modal(nil); soundPattern("Click") end)
closeFinish.Activated:Connect(function() modal(nil); soundPattern("Click") end)
closeMap.Activated:Connect(function() modal(nil); soundPattern("Click") end)
closeQuest.Activated:Connect(function() modal(nil); soundPattern("Click") end)
UserInputService.JumpRequest:Connect(jump)
UserInputService.InputBegan:Connect(function(input, processed)
	if processed then return end
	if input.KeyCode == Enum.KeyCode.Q or input.KeyCode == Enum.KeyCode.ButtonX then
		dash()
	elseif input.KeyCode == Enum.KeyCode.R or input.KeyCode == Enum.KeyCode.ButtonY then
		action:FireServer(if state.finished then "Restart" else "Respawn", {})
	elseif input.KeyCode == Enum.KeyCode.N then
		action:FireServer("Restart", {})
	elseif input.KeyCode == Enum.KeyCode.M then
		modal("map")
	elseif input.KeyCode == Enum.KeyCode.J then
		modal("quest")
	elseif input.KeyCode == Enum.KeyCode.Escape then
		modal(nil)
	end
end)

stateEvent.OnClientEvent:Connect(function(data)
	if type(data) ~= "table" then return end
	for key, value in pairs(data) do state[key] = value end
	refreshUI()
end)

fxEvent.OnClientEvent:Connect(function(kind, data)
	data = if type(data) == "table" then data else {}
	if kind == "Star" then
		hideStar(data.id, true)
		burst(data.position, palette.Gold, 14)
		soundPattern("Star")
		coinFlash.Text = "+" .. tostring(data.amount or Config.StarValue) .. (if (data.combo or 0) >= 3 then " ×" .. tostring(Rules.comboMultiplier(data.combo)) else "")
		coinFlash.TextTransparency = 0
		TweenService:Create(coinFlash, TweenInfo.new(0.8, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { TextTransparency = 1 }):Play()
	elseif kind == "Checkpoint" then
		burst(data.position + Vector3.new(0, 3, 0), palette.Mint, 22)
		if data.playerId == player.UserId then
			toast("Точка " .. tostring(data.index) .. ": " .. tostring(data.name) .. "  •  +" .. tostring(Config.CheckpointValue), "success")
			soundPattern("Checkpoint")
		end
	elseif kind == "Finish" then
		burst(data.position + Vector3.new(0, 6, 0), palette.Pink, 36)
		confetti(data.position)
		if data.playerId == player.UserId then
			finishTime.Text = Rules.formatTime(data.elapsed)
			finishReward.Text = "+" .. tostring(data.reward) .. " монет • " .. tostring(data.stars) .. " звёзд"
			modal("finish")
			soundPattern("Finish")
		else
			toast(tostring(data.name) .. " достиг вершины!", "success")
		end
	elseif kind == "Fall" then
		toast(data.message or "Возврат к контрольной точке.", "info")
		playSound("Fall", 1, 0.8)
	elseif kind == "Fan" then
		burst(data.position + Vector3.new(0, 2, 0), palette.Blue, 18)
		playSound("Wind", 1, 0.75)
	elseif kind == "Crumble" then
		local character = player.Character
		local rootPart = character and character:FindFirstChild("HumanoidRootPart")
		if rootPart and (rootPart.Position - data.position).Magnitude < 24 then
			burst(data.position + Vector3.new(0, 0.6, 0), palette.Pink, if data.phase == "warning" then 8 else 14)
			if data.phase == "warning" then playSound("Click", 0.72, 0.35) end
		end
	elseif kind == "Spinner" then
		burst(data.position, palette.Gold, 16)
		toast("Балка! Прыгай или обходи её.", "warning")
		playSound("Fall", 1.1, 0.45)
	elseif kind == "Dash" then
		if data.playerId ~= player.UserId then
			burst(data.position, Config.getTrail(data.trail or "mint").Color, 10)
		end
	elseif kind == "TrialStart" then
		resetRunes()
		toast(tostring(data.name) .. " • " .. tostring(data.hint or "Собери 3 руны по порядку."), "info")
		soundPattern("Checkpoint")
	elseif kind == "Rune" then
		hideRune(data.id, true)
		burst(data.position, palette.Gold, 16)
		toast("Руна " .. tostring(data.order) .. "/3", "success")
		soundPattern("Star")
	elseif kind == "TrialComplete" then
		burst(data.position or Vector3.zero, palette.Gold, 24)
		toast(if data.first then "Печать получена! +" .. tostring(data.reward) .. " монет" else "Испытание пройдено! +" .. tostring(data.reward) .. " монет", "success")
		soundPattern("Finish")
		task.delay(1.4, resetRunes)
	elseif kind == "TrialReset" then
		resetRunes()
	elseif kind == "Quest" then
		toast("Ежедневное задание: +" .. tostring(data.amount) .. " монет!", "success")
		soundPattern("Checkpoint")
	elseif kind == "Daily" then
		toast("Ежедневный подарок: +" .. tostring(data.amount) .. " монет!", "success")
		soundPattern("Checkpoint")
	elseif kind == "Wind" then
		if data.active then
			toast("Ветер удачи! Звёзды дают ×2 монеты на 20 секунд.", "success")
			soundPattern("Wind")
		end
	elseif kind == "ResetStars" then
		resetStars()
		resetRunes()
		modal(nil)
	elseif kind == "OpenShop" then
		modal("shop")
	elseif kind == "Toast" then
		toast(data.text, data.kind)
	end
end)

for _, target in ipairs(Players:GetPlayers()) do bindTrail(target) end
Players.PlayerAdded:Connect(bindTrail)
player.CharacterAdded:Connect(bindCharacter)
if player.Character then task.spawn(bindCharacter, player.Character) end

for _, mover in ipairs(World.movers) do
	moverByPad[mover.pad] = mover
end
for _, entry in ipairs(World.stars) do
	local model = world.Stars:FindFirstChild("Star" .. string.sub(entry.id, 2))
	if model and model:FindFirstChild("Core") then
		table.insert(stars, { core = model.Core, base = Vector3.new(entry.position[1], entry.position[2], entry.position[3]), phase = #stars * 0.65, mover = moverByPad[entry.pad] })
	end
end
for _, trial in ipairs(World.trials) do
	local trialModel = world.Trials:FindFirstChild(trial.id)
	local folder = trialModel and trialModel:FindFirstChild("Runes")
	for _, rune in ipairs(trial.runes) do
		local model = folder and folder:FindFirstChild(rune.id)
		local core = model and model:FindFirstChild("Core")
		if core then table.insert(runeVisuals, { core = core, base = Vector3.new(rune.position[1], rune.position[2], rune.position[3]), phase = #runeVisuals * 0.65, mover = moverByPad[rune.pad] }) end
	end
end

local uiTimer = 0
RunService.RenderStepped:Connect(function(dt)
	local t = Workspace:GetServerTimeNow()
	for _, star in ipairs(stars) do
		if star.core.Parent then
			local position = star.base
			if star.mover then
				local offset = math.sin(t * star.mover.speed + star.mover.phase) * star.mover.amplitude
				position += Vector3.new(star.mover.axis[1], star.mover.axis[2], star.mover.axis[3]) * offset
			end
			star.core.CFrame = CFrame.new(position + Vector3.new(0, math.sin(t * 2 + star.phase) * 0.28, 0)) * CFrame.Angles(0, t * 1.2 + star.phase, 0)
		end
	end
	for _, rune in ipairs(runeVisuals) do
		if rune.core.Parent then
			local position = rune.base
			if rune.mover then
				local offset = math.sin(t * rune.mover.speed + rune.mover.phase) * rune.mover.amplitude
				position += Vector3.new(rune.mover.axis[1], rune.mover.axis[2], rune.mover.axis[3]) * offset
			end
			rune.core.CFrame = CFrame.new(position + Vector3.new(0, math.sin(t * 1.6 + rune.phase) * 0.14, 0))
		end
	end
	uiTimer += dt
	if uiTimer >= 0.1 then
		uiTimer = 0
		local elapsed = if state.finished then state.elapsed else if state.started > 0 then math.max(0, t - state.started) else 0
		timerText.Text = Rules.formatTime(elapsed)
		if state.trialId then
			local left = math.max(0, math.ceil(state.trialEnds - t))
			missionStatus.Text = state.trialName .. " • " .. tostring(state.trialRunes) .. "/3 • " .. tostring(left) .. "с"
		end
		if state.combo >= 3 and t <= state.comboEnds then
			coinCaption.Text = if compact then "×" .. tostring(Rules.comboMultiplier(state.combo)) else "КОМБО ×" .. tostring(Rules.comboMultiplier(state.combo))
			coinCaption.TextColor3 = palette.Gold
		else
			coinCaption.Text = "МОНЕТЫ"
			coinCaption.TextColor3 = palette.Muted
		end
		local cooldown = math.max(0, Config.DashCooldown - (os.clock() - lastDash))
		dashBar.Size = UDim2.new(cooldown / Config.DashCooldown, 0, 0.12, 0)
		dashButton.BackgroundColor3 = if cooldown <= 0 then palette.Mint else palette.PanelLight
		dashButton.TextColor3 = if cooldown <= 0 then palette.Background else palette.Muted
		dashButton.Text = if cooldown > 0 then string.format("%.1f", cooldown) elseif compact then "РЫВОК" else "РЫВОК  •  Q"
		if state.windActive then
			local left = math.max(0, math.ceil(state.windEnds - t))
			windBannerText.Text = "ВЕТЕР УДАЧИ • ×2 • " .. tostring(left) .. "с"
		end
		if compact or state.checkpoint > 0 or state.windActive or (state.started > 0 and t - state.started > 22) then
			hint.Visible = false
		else
			hint.Visible = true
		end
	end
end)

local camera = Workspace.CurrentCamera
if camera then camera:GetPropertyChangedSignal("ViewportSize"):Connect(layout) end
layout()
updateAmbient()
action:FireServer("Sync", {})
