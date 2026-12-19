local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")
local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
-- The prebuilt banner is visible even when this script never starts. Keep it
-- visible until both the server and the actual lobby UI are fully initialized.
local boot = playerGui:WaitForChild("CubicBoot", 5)
local bootStatus = boot and boot:FindFirstChild("Status")
local function failStartup(reason)
    if bootStatus then bootStatus.Text = "ИГРА НЕ ЗАПУСТИЛАСЬ: " .. reason .. " Откройте View → Output и пришлите красные ошибки." end
    warn("[Кубический рубеж] " .. reason)
end
local shared = ReplicatedStorage:WaitForChild("Shared", 15)
if not shared then failStartup("не найдены общие модули."); return end
local rulesModule = shared:WaitForChild("Rules", 10)
if not rulesModule then failStartup("не найден модуль правил."); return end
local rulesOK, Rules = pcall(require, rulesModule)
if not rulesOK then failStartup("ошибка модуля правил: " .. tostring(Rules)); return end
local voxelModule = shared:WaitForChild("VoxelGrid", 10)
if not voxelModule then failStartup("не найден модуль шахты."); return end
local voxelOK, VoxelGrid = pcall(require, voxelModule)
if not voxelOK then failStartup("ошибка модуля шахты: " .. tostring(VoxelGrid)); return end
local remote = ReplicatedStorage:WaitForChild("CubicAction", 15)
local state = ReplicatedStorage:WaitForChild("CubicState", 15)
if not remote or not state then failStartup("сервер не создал игровые объекты."); return end
local deadline = os.clock() + 15
while not state:GetAttribute("ServerReady") and os.clock() < deadline do task.wait(0.1) end
if not state:GetAttribute("ServerReady") then failStartup("сервер остановился при запуске."); return end

local gui = Instance.new("ScreenGui")
gui.Name = "CubicFrontierUI"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.Parent = playerGui
local palette = {
    background = Color3.fromRGB(43, 35, 27), panel = Color3.fromRGB(79, 66, 51),
    light = Color3.fromRGB(245, 237, 213), muted = Color3.fromRGB(190, 181, 155),
    green = Color3.fromRGB(142, 191, 90), teal = Color3.fromRGB(104, 205, 180),
    gold = Color3.fromRGB(239, 195, 112), red = Color3.fromRGB(239, 129, 112),
}
local function corner(parent, radius)
    local object = Instance.new("UICorner")
    object.CornerRadius = UDim.new(0, radius or 1)
    object.Parent = parent
end
local function stroke(parent, color, transparency)
    local object = Instance.new("UIStroke")
    object.Color = color
    object.Transparency = transparency or 0
    object.Thickness = 1
    object.Parent = parent
end
local function frame(parent, name, size, pos, color, transparency)
    local f = Instance.new("Frame")
    f.Name = name
    f.Size, f.Position = size, pos
    f.BackgroundColor3 = color or palette.panel
    f.BackgroundTransparency = transparency or 0
    f.BorderSizePixel = 0
    f.Parent = parent
    corner(f)
    return f
end
local function text(parent, value, size, pos, fontSize, color, alignment, font)
    local t = Instance.new("TextLabel")
    t.Size, t.Position = size, pos
    t.BackgroundTransparency = 1
    t.Text = value
    t.TextColor3 = color or palette.light
    t.Font = font or Enum.Font.Gotham
    t.TextSize = fontSize
    t.TextXAlignment = alignment or Enum.TextXAlignment.Left
    t.TextYAlignment = Enum.TextYAlignment.Center
    t.TextWrapped = true
    t.Parent = parent
    return t
end
local function button(parent, value, size, pos, color, radius)
    local b = Instance.new("TextButton")
    b.Size, b.Position = size, pos
    b.Text = value
    b.BackgroundColor3 = color or palette.green
    b.TextColor3 = palette.background
    b.Font = Enum.Font.GothamBold
    b.TextSize = 15
    b.AutoButtonColor = true
    b.BorderSizePixel = 0
    b.Parent = parent
    corner(b, radius)
    return b
end

-- The lobby is intentionally the first screen. A player joins a running match explicitly.
local lobbyOverlay = Instance.new("Frame")
lobbyOverlay.Name = "LobbyOverlay"
lobbyOverlay.Size = UDim2.fromScale(1, 1)
lobbyOverlay.BackgroundColor3 = palette.background
lobbyOverlay.BackgroundTransparency = 0.25
lobbyOverlay.BorderSizePixel = 0
lobbyOverlay.Parent = gui
local lobbyPanel = frame(lobbyOverlay, "LobbyPanel", UDim2.new(0.9, 0, 0, 470), UDim2.new(0.5, 0, 0.5, 0), palette.background, 0.04)
lobbyPanel.AnchorPoint = Vector2.new(0.5, 0.5)
local constraint = Instance.new("UISizeConstraint")
constraint.MaxSize = Vector2.new(570, 470)
constraint.Parent = lobbyPanel
local lobbyScale = Instance.new("UIScale")
lobbyScale.Parent = lobbyPanel
stroke(lobbyPanel, Color3.fromRGB(99, 126, 110), 0.4)
text(lobbyPanel, "К О О П Е Р А Т И В Н А Я   З А Щ И Т А", UDim2.new(1, -48, 0, 20), UDim2.fromOffset(24, 22), 11, palette.green, nil, Enum.Font.GothamBold)
text(lobbyPanel, "КУБИЧЕСКИЙ\nРУБЕЖ", UDim2.new(1, -48, 0, 94), UDim2.fromOffset(24, 50), 32, palette.light, nil, Enum.Font.GothamBlack)
text(lobbyPanel, "Строй крепость. Защищай кристалл.\nДержись вместе с командой.", UDim2.new(1, -48, 0, 48), UDim2.fromOffset(24, 149), 15, palette.muted)
local info = frame(lobbyPanel, "Info", UDim2.new(1, -48, 0, 82), UDim2.fromOffset(24, 211), palette.panel)
text(info, "01  ДОБЫВАЙ", UDim2.new(0.33, 0, 0, 22), UDim2.fromOffset(14, 13), 11, palette.gold, nil, Enum.Font.GothamBold)
text(info, "02  СТРОЙ", UDim2.new(0.33, 0, 0, 22), UDim2.new(0.34, 0, 0, 13), 11, palette.green, nil, Enum.Font.GothamBold)
text(info, "03  ЗАЩИЩАЙ", UDim2.new(0.33, -14, 0, 22), UDim2.new(0.68, 0, 0, 13), 11, palette.teal, nil, Enum.Font.GothamBold)
text(info, "Боты-союзники помогут, если игроков мало.", UDim2.new(1, -28, 0, 28), UDim2.fromOffset(14, 43), 12, palette.muted)
local lobbyStatus = text(lobbyPanel, "ЛОББИ  •  Ожидание игроков", UDim2.new(1, -48, 0, 32), UDim2.fromOffset(24, 298), 12, palette.muted, nil, Enum.Font.GothamBold)
local selectedMode = "Survival"
local modeButton = button(lobbyPanel, "РЕЖИМ: ВЫЖИВАНИЕ ∞", UDim2.new(1, -48, 0, 30), UDim2.fromOffset(24, 331), palette.panel)
modeButton.TextColor3 = palette.light
modeButton.TextSize = 12
local joinButton = button(lobbyPanel, "НАЧАТЬ ИГРУ  →", UDim2.new(1, -48, 0, 48), UDim2.fromOffset(24, 367), palette.green)
local shopButton = button(lobbyPanel, "МАГАЗИН ОБЛИКОВ  →", UDim2.new(1, -48, 0, 25), UDim2.fromOffset(24, 424), palette.panel)
shopButton.TextColor3 = palette.light
shopButton.TextSize = 11
local shopPanel = frame(lobbyOverlay, "CosmeticShop", UDim2.new(0.9, 0, 0, 330), UDim2.new(0.5, 0, 0.5, 0), palette.background, 0.02)
shopPanel.AnchorPoint = Vector2.new(0.5, 0.5)
shopPanel.Visible = false
local shopLimit = Instance.new("UISizeConstraint")
shopLimit.MaxSize = Vector2.new(510, 330)
shopLimit.Parent = shopPanel
local shopScale = Instance.new("UIScale")
shopScale.Parent = shopPanel
stroke(shopPanel, palette.teal, 0.5)
text(shopPanel, "МАГАЗИН ОБЛИКОВ", UDim2.new(1, -36, 0, 30), UDim2.fromOffset(18, 14), 21, palette.light, nil, Enum.Font.GothamBold)
text(shopPanel, "Только внешний вид. Не влияет на силу.", UDim2.new(1, -36, 0, 25), UDim2.fromOffset(18, 48), 12, palette.muted)
local shopBalance = text(shopPanel, "", UDim2.new(1, -36, 0, 22), UDim2.fromOffset(18, 77), 12, palette.gold, nil, Enum.Font.GothamBold)
local azureButton = button(shopPanel, "ЛАЗУРНЫЙ · 25 МОНЕТ", UDim2.new(1, -36, 0, 40), UDim2.fromOffset(18, 106), palette.teal)
local goldButton = button(shopPanel, "ЗОЛОТОЙ · 60 МОНЕТ", UDim2.new(1, -36, 0, 40), UDim2.fromOffset(18, 152), palette.gold)
local defaultButton = button(shopPanel, "ОБЫЧНЫЙ ОБЛИК", UDim2.new(1, -36, 0, 40), UDim2.fromOffset(18, 198), palette.panel)
defaultButton.TextColor3 = palette.light
local shopFeedback = text(shopPanel, "", UDim2.new(1, -36, 0, 23), UDim2.fromOffset(18, 241), 11, palette.muted, Enum.TextXAlignment.Center)
local shopClose = button(shopPanel, "НАЗАД В ЛОББИ", UDim2.new(1, -36, 0, 40), UDim2.fromOffset(18, 270), palette.green)
shopButton.Activated:Connect(function() lobbyPanel.Visible = false; shopPanel.Visible = true end)
shopClose.Activated:Connect(function() shopPanel.Visible = false; lobbyPanel.Visible = true end)
azureButton.Activated:Connect(function() remote:FireServer("Cosmetic", "Azure") end)
goldButton.Activated:Connect(function() remote:FireServer("Cosmetic", "Gold") end)
defaultButton.Activated:Connect(function() remote:FireServer("Cosmetic", "Default") end)

local hud = Instance.new("Frame")
hud.Name = "GameHUD"
hud.Size = UDim2.fromScale(1, 1)
hud.BackgroundTransparency = 1
hud.Visible = false
hud.Parent = gui
local top = frame(hud, "MatchInfo", UDim2.new(0, 330, 0, 94), UDim2.new(0.5, 0, 0, 24), palette.background, 0.1)
top.AnchorPoint = Vector2.new(0.5, 0)
stroke(top, palette.muted, 0.7)
local phaseText = text(top, "ПОДГОТОВКА", UDim2.new(1, -30, 0, 22), UDim2.fromOffset(15, 10), 13, palette.green, nil, Enum.Font.GothamBold)
local detailText = text(top, "", UDim2.new(1, -30, 0, 20), UDim2.fromOffset(15, 33), 13, palette.light)
local healthBack = frame(top, "HealthBack", UDim2.new(1, -30, 0, 9), UDim2.fromOffset(15, 62), Color3.fromRGB(71, 83, 78))
local healthFill = frame(healthBack, "HealthFill", UDim2.fromScale(1, 1), UDim2.fromScale(0, 0), palette.teal)
local healthText = text(top, "", UDim2.new(1, -30, 0, 15), UDim2.fromOffset(15, 75), 10, palette.muted)

local resources = frame(hud, "Resources", UDim2.fromOffset(190, 133), UDim2.fromOffset(16, 24), palette.background, 0.12)
local resourceText = text(resources, "", UDim2.new(1, -24, 1, -16), UDim2.fromOffset(12, 8), 12, palette.light, nil, Enum.Font.GothamBold)
local notice = text(hud, "", UDim2.new(0.8, 0, 0, 36), UDim2.new(0.5, 0, 0, 130), 15, palette.light, Enum.TextXAlignment.Center, Enum.Font.GothamBold)
notice.AnchorPoint = Vector2.new(0.5, 0)
notice.TextStrokeTransparency = 0.25

local effectQuality = 1
local qualityButton = button(hud, "FX: СРЕД", UDim2.fromOffset(82, 32), UDim2.new(1, -12, 0, 24), palette.panel)
qualityButton.AnchorPoint = Vector2.new(1, 0)
qualityButton.TextColor3 = palette.light
qualityButton.TextSize = 11
qualityButton.Activated:Connect(function()
    effectQuality = (effectQuality + 1) % 3
    qualityButton.Text = ({[0] = "FX: ВЫКЛ", [1] = "FX: СРЕД", [2] = "FX: ВЫС"})[effectQuality]
end)

local teamButton = button(hud, "КОМАНДА", UDim2.fromOffset(88, 32), UDim2.new(1, -100, 0, 24), palette.panel)
teamButton.AnchorPoint = Vector2.new(1, 0)
teamButton.TextColor3 = palette.light
teamButton.TextSize = 11
local teamPanel = frame(hud, "Team", UDim2.fromOffset(230, 250), UDim2.new(1, -12, 0, 66), palette.background, 0.05)
teamPanel.AnchorPoint = Vector2.new(1, 0)
teamPanel.Visible = false
text(teamPanel, "КОМАНДА", UDim2.new(1, -68, 0, 30), UDim2.fromOffset(12, 8), 14, palette.teal, nil, Enum.Font.GothamBold)
local teamClose = button(teamPanel, "×", UDim2.fromOffset(32, 30), UDim2.new(1, -40, 0, 8), palette.panel)
teamClose.TextColor3 = palette.light
teamClose.Activated:Connect(function() teamPanel.Visible = false end)
local rosterScroll = Instance.new("ScrollingFrame")
rosterScroll.Size = UDim2.new(1, -24, 1, -50)
rosterScroll.Position = UDim2.fromOffset(12, 42)
rosterScroll.BackgroundTransparency = 1
rosterScroll.BorderSizePixel = 0
rosterScroll.ScrollBarThickness = 4
rosterScroll.CanvasSize = UDim2.fromOffset(0, 0)
rosterScroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
rosterScroll.Parent = teamPanel
local rosterText = text(rosterScroll, "", UDim2.new(1, -8, 0, 0), UDim2.fromOffset(0, 0), 12, palette.light)
rosterText.AutomaticSize = Enum.AutomaticSize.Y
rosterText.TextYAlignment = Enum.TextYAlignment.Top
teamButton.Activated:Connect(function() teamPanel.Visible = not teamPanel.Visible end)

-- Eight-slot hotbar, inspired by the supplied sketch. Roblox retains its
-- native mobile jump/joystick; do not create a competing jump control.
local controls = frame(hud, "Controls", UDim2.new(0.58, 0, 0, 58), UDim2.new(0.5, 0, 1, -12), Color3.fromRGB(33,33,33), 0.02)
controls.AnchorPoint = Vector2.new(0.5, 1)
local controlsConstraint = Instance.new("UISizeConstraint")
controlsConstraint.MaxSize = Vector2.new(496, 58)
controlsConstraint.Parent = controls
local layout = Instance.new("UIGridLayout")
layout.CellSize = UDim2.new(0.125, -3, 1, -8)
layout.CellPadding = UDim2.fromOffset(3, 0)
layout.HorizontalAlignment = Enum.HorizontalAlignment.Center
layout.VerticalAlignment = Enum.VerticalAlignment.Center
layout.SortOrder = Enum.SortOrder.LayoutOrder
layout.Parent = controls
local slotColor = Color3.fromRGB(198,198,198)
local dirtButton = button(controls, "1\nЗЕМЛЯ", UDim2.new(), UDim2.new(), slotColor)
local stoneButton = button(controls, "2\nКАМЕНЬ", UDim2.new(), UDim2.new(), slotColor)
local reinforcedButton = button(controls, "3\nБРОНЯ", UDim2.new(), UDim2.new(), slotColor)
local customButton = button(controls, "4\nКРАФТ", UDim2.new(), UDim2.new(), slotColor)
local mineButton = button(controls, "E\nДОБЫТЬ", UDim2.new(), UDim2.new(), slotColor)
local repairButton = button(controls, "R\nРЕМОНТ", UDim2.new(), UDim2.new(), slotColor)
local buildButton = button(controls, "ПОСТАВИТЬ", UDim2.new(), UDim2.new(), slotColor)
local removeButton = button(controls, "G\nУБРАТЬ", UDim2.new(), UDim2.new(), slotColor)
for i, b in ipairs({dirtButton,stoneButton,reinforcedButton,customButton,mineButton,repairButton,buildButton,removeButton}) do
    b.LayoutOrder = i
    b.TextScaled = true
    b.TextColor3 = Color3.fromRGB(25,25,25)
    stroke(b, Color3.fromRGB(20,20,20))
    local limit = Instance.new("UITextSizeConstraint")
    limit.MaxTextSize = 13
    limit.MinTextSize = 7
    limit.Parent = b
end
local attackButton = button(hud, "⚔\nАТАКА", UDim2.fromOffset(70,70), UDim2.new(1,-24,1,-95), Color3.fromRGB(178,42,49), 36)
attackButton.AnchorPoint = Vector2.new(1,1)
attackButton.TextColor3 = palette.light
stroke(attackButton, Color3.fromRGB(25,25,25))
local inventoryButton = button(hud, "ИНВЕНТАРЬ", UDim2.fromOffset(82,48), UDim2.new(1,-104,1,-16), slotColor)
inventoryButton.AnchorPoint = Vector2.new(1,1)
inventoryButton.TextSize = 10
stroke(inventoryButton, Color3.fromRGB(20,20,20))
local utility = frame(hud,"Utility",UDim2.fromOffset(240,40),UDim2.new(0.5,0,1,-80),palette.background,0.08)
utility.AnchorPoint = Vector2.new(0.5,1)
utility.Visible = false
local workshopButton = button(utility, "МАСТЕРСКАЯ", UDim2.fromOffset(120,34), UDim2.fromOffset(3,3), palette.teal)
local caveButton = button(utility, "T · ШАХТА", UDim2.fromOffset(110,34), UDim2.fromOffset(127,3), slotColor)
caveButton.TextSize, workshopButton.TextSize = 11,11
local hint = text(hud, "ЛКМ: добыть · ПОСТАВИТЬ: строить · F: удар", UDim2.new(0.7, 0, 0, 20), UDim2.new(0.5, 0, 1, -75), 11, palette.light, Enum.TextXAlignment.Center)
hint.AnchorPoint = Vector2.new(0.5, 1)
hint.TextStrokeTransparency = 0.25
local nav = frame(hud,"Navigation",UDim2.fromOffset(352,36),UDim2.fromOffset(14,12),palette.background,1)
local settingsNav = button(nav,"⚙ НАСТРОЙКИ",UDim2.fromOffset(86,34),UDim2.fromOffset(0,0),slotColor)
local lobbyNav = button(nav,"ЛОББИ",UDim2.fromOffset(78,34),UDim2.fromOffset(90,0),slotColor)
local questsNav = button(nav,"КВЕСТЫ",UDim2.fromOffset(78,34),UDim2.fromOffset(172,0),slotColor)
local storeNav = button(nav,"МАГАЗИН",UDim2.fromOffset(96,34),UDim2.fromOffset(254,0),slotColor)
for _,b in ipairs({settingsNav,lobbyNav,questsNav,storeNav}) do b.TextSize=10; stroke(b,Color3.fromRGB(20,20,20)) end
qualityButton.Visible = false
settingsNav.Activated:Connect(function() qualityButton.Visible = not qualityButton.Visible end)
lobbyNav.Activated:Connect(function() remote:FireServer("Leave") end)
storeNav.Activated:Connect(function()
    remote:FireServer("Leave")
    lobbyPanel.Visible = false
    shopPanel.Visible = true
end)
local questsPanel = frame(hud,"Quests",UDim2.fromOffset(250,140),UDim2.fromOffset(180,53),palette.background,0.04)
questsPanel.Visible=false
text(questsPanel,"ЦЕЛИ МАТЧА",UDim2.new(1,-24,0,24),UDim2.fromOffset(12,6),14,palette.gold,nil,Enum.Font.GothamBold)
local questsText=text(questsPanel,"",UDim2.new(1,-24,1,-38),UDim2.fromOffset(12,32),12,palette.light)
questsNav.Activated:Connect(function() questsPanel.Visible=not questsPanel.Visible end)

local workshopPanel = frame(hud, "Workshop", UDim2.new(0.9, 0, 0, 390), UDim2.new(0.5, 0, 0.5, 0), palette.background, 0.03)
workshopPanel.AnchorPoint = Vector2.new(0.5, 0.5)
workshopPanel.Visible = false
local workshopLimit = Instance.new("UISizeConstraint")
workshopLimit.MaxSize = Vector2.new(430, 390)
workshopLimit.Parent = workshopPanel
local workshopScale = Instance.new("UIScale")
workshopScale.Parent = workshopPanel
stroke(workshopPanel, palette.teal, 0.5)
text(workshopPanel, "МАСТЕРСКАЯ", UDim2.new(1, -45, 0, 28), UDim2.fromOffset(18, 12), 19, palette.light, nil, Enum.Font.GothamBold)
text(workshopPanel, "Работает рядом с кристаллом · общие ресурсы", UDim2.new(1, -36, 0, 25), UDim2.fromOffset(18, 44), 12, palette.muted)
local upgradeButton = button(workshopPanel, "УСИЛИТЬ КРИСТАЛЛ", UDim2.new(1, -36, 0, 48), UDim2.fromOffset(18, 78), palette.teal)
local healerButton = button(workshopPanel, "ЛЕЧЕБНЫЙ МАЯК · 10 КАМНЯ + 3 РУДЫ", UDim2.new(1, -36, 0, 48), UDim2.fromOffset(18, 134), palette.green)
local toolButton = button(workshopPanel, "УЛУЧШИТЬ ИНСТРУМЕНТЫ", UDim2.new(1, -36, 0, 42), UDim2.fromOffset(18, 190), palette.gold)
local swordButton = button(workshopPanel, "МЕЧ · 8 КАМНЯ + 3 РУДЫ", UDim2.new(1, -36, 0, 38), UDim2.fromOffset(18, 238), palette.gold)
local armorButton = button(workshopPanel, "БРОНЯ · 10 КАМНЯ + 4 РУДЫ", UDim2.new(1, -36, 0, 38), UDim2.fromOffset(18, 282), palette.gold)
local workshopClose = button(workshopPanel, "ЗАКРЫТЬ", UDim2.new(1, -36, 0, 38), UDim2.fromOffset(18, 334), palette.panel)
workshopClose.TextColor3 = palette.light
for _, b in ipairs({upgradeButton, healerButton, toolButton, swordButton, armorButton}) do
    b.TextScaled = true
    local size = Instance.new("UITextSizeConstraint")
    size.MaxTextSize = 14
    size.Parent = b
end
workshopButton.Activated:Connect(function() workshopPanel.Visible = not workshopPanel.Visible end)
workshopClose.Activated:Connect(function() workshopPanel.Visible = false end)
upgradeButton.Activated:Connect(function() remote:FireServer("Workshop", "Crystal") end)
healerButton.Activated:Connect(function() remote:FireServer("Workshop", "Healer") end)
toolButton.Activated:Connect(function() remote:FireServer("Workshop", "Tools") end)
swordButton.Activated:Connect(function() remote:FireServer("Workshop", "Sword") end)
armorButton.Activated:Connect(function() remote:FireServer("Workshop", "Armor") end)
local function showMineHelp()
    notice.Text = "КОПАЙТЕ ЗЕМЛЮ ВОКРУГ БАЗЫ. Копайте ступеньками, чтобы выбраться!"
    task.delay(5, function() notice.Text = "" end)
end
caveButton.Activated:Connect(showMineHelp)

-- Shared inventory and recipe list. Crafted blocks are selected into slot 4;
-- all spending, limits and placement are checked on the server.
local inventoryPanel = frame(hud,"Inventory",UDim2.new(0.92,0,0.8,0),UDim2.fromScale(0.5,0.48),palette.background,0.02)
inventoryPanel.AnchorPoint=Vector2.new(0.5,0.5)
inventoryPanel.Visible=false
local inventoryLimit=Instance.new("UISizeConstraint"); inventoryLimit.MaxSize=Vector2.new(570,520); inventoryLimit.Parent=inventoryPanel
text(inventoryPanel,"ИНВЕНТАРЬ · РЕЦЕПТЫ И СНАРЯЖЕНИЕ",UDim2.new(1,-70,0,28),UDim2.fromOffset(12,8),15,palette.light,nil,Enum.Font.GothamBold)
text(inventoryPanel,"Создавайте у кристалла: снаряжение используйте, блоки ставьте через слот 4.",UDim2.new(1,-24,0,26),UDim2.fromOffset(12,37),11,palette.muted)
local inventoryClose=button(inventoryPanel,"×",UDim2.fromOffset(38,30),UDim2.new(1,-44,0,8),slotColor)
local recipeScroll=Instance.new("ScrollingFrame")
recipeScroll.Name="RecipeList"; recipeScroll.Size=UDim2.new(1,-24,1,-150); recipeScroll.Position=UDim2.fromOffset(12,104)
recipeScroll.BackgroundTransparency=1; recipeScroll.BorderSizePixel=0; recipeScroll.ScrollBarThickness=5
recipeScroll.CanvasSize=UDim2.fromOffset(0,0); recipeScroll.AutomaticCanvasSize=Enum.AutomaticSize.Y; recipeScroll.Parent=inventoryPanel
local recipeLayout=Instance.new("UIListLayout"); recipeLayout.Padding=UDim.new(0,4); recipeLayout.SortOrder=Enum.SortOrder.LayoutOrder; recipeLayout.Parent=recipeScroll
local recipeButtons={}
local recipeRows={}
local chosenRecipe
for index, recipe in ipairs(Rules.CraftRecipes) do
    local row=frame(recipeScroll,"Recipe"..recipe.id,UDim2.new(1,-8,0,52),UDim2.new(),palette.panel)
    row.LayoutOrder=recipe.effect and index-1000 or index
    recipeRows[#recipeRows+1]={row=row,effect=recipe.effect}
    local title=text(row,recipe.name,UDim2.new(1,-160,0,22),UDim2.fromOffset(8,3),12,palette.light,nil,Enum.Font.GothamBold)
    local cost=string.format("%s земля %d · камень %d · руда %d · дерево %d",recipe.description and (recipe.description .. " ·") or "",recipe.dirt,recipe.stone,recipe.ore,recipe.wood)
    text(row,cost,UDim2.new(1,-160,0,19),UDim2.fromOffset(8,27),10,palette.muted)
    local craft=button(row,"СОЗДАТЬ",UDim2.fromOffset(72,38),UDim2.new(1,-151,0,7),palette.green); craft.TextSize=10
    local choose=button(row,"ВЫБРАТЬ",UDim2.fromOffset(72,38),UDim2.new(1,-76,0,7),slotColor); choose.TextSize=10
    craft.Activated:Connect(function() remote:FireServer("Craft",recipe.id) end)
    choose.Activated:Connect(function()
        if recipe.effect then remote:FireServer("UseCraft",recipe.id)
        else chosenRecipe=recipe.id; customButton.Text="4\n"..recipe.name; inventoryPanel.Visible=false; utility.Visible=false end
    end)
    recipeButtons[recipe.id]={button=choose,effect=recipe.effect}
end
local function filterRecipes(mode)
    for _,entry in ipairs(recipeRows) do
        entry.row.Visible=mode=="all" or (mode=="gear" and entry.effect~=nil) or (mode=="blocks" and entry.effect==nil)
    end
end
local allRecipes=button(inventoryPanel,"ВСЕ",UDim2.new(0.32,0,0,30),UDim2.fromOffset(12,68),slotColor)
local gearRecipes=button(inventoryPanel,"СНАРЯЖЕНИЕ",UDim2.new(0.32,0,0,30),UDim2.new(0.34,0,0,68),slotColor)
local blockRecipes=button(inventoryPanel,"БЛОКИ",UDim2.new(0.3,-12,0,30),UDim2.new(0.68,0,0,68),slotColor)
for _,b in ipairs({allRecipes,gearRecipes,blockRecipes}) do b.TextSize=10 end
allRecipes.Activated:Connect(function() filterRecipes("all") end)
gearRecipes.Activated:Connect(function() filterRecipes("gear") end)
blockRecipes.Activated:Connect(function() filterRecipes("blocks") end)
local inventoryWorkshop=button(inventoryPanel,"МАСТЕРСКАЯ УЛУЧШЕНИЙ",UDim2.new(1,-24,0,34),UDim2.new(0,12,1,-40),palette.teal)
inventoryWorkshop.TextSize=11
inventoryButton.Activated:Connect(function() inventoryPanel.Visible=not inventoryPanel.Visible; utility.Visible=inventoryPanel.Visible end)
inventoryClose.Activated:Connect(function() inventoryPanel.Visible=false; utility.Visible=false end)
inventoryWorkshop.Activated:Connect(function() inventoryPanel.Visible=false; utility.Visible=false; workshopPanel.Visible=true end)

-- Keep the lobby and match information usable on small landscape screens.
local function resizeForViewport()
    local camera = Workspace.CurrentCamera
    if not camera then return end
    local viewport = camera.ViewportSize
    lobbyScale.Scale = math.min(1, math.max(0.55, (viewport.Y - 20) / 470))
    shopScale.Scale = math.min(1, math.max(0.55, (viewport.Y - 20) / 330))
    workshopScale.Scale = math.min(1, math.max(0.55, (viewport.Y - 20) / 390))
    if viewport.X < 760 then
        resources.Position = UDim2.fromOffset(10, 114)
        top.Position = UDim2.new(0.5, 0, 0, 52)
        qualityButton.Position = UDim2.new(1, -10, 0, 126)
        teamButton.Position = UDim2.new(1, -10, 0, 164)
        teamPanel.Position = UDim2.new(1, -10, 0.5, 0)
        teamPanel.AnchorPoint = Vector2.new(1, 0.5)
        teamPanel.Size = UDim2.fromOffset(math.min(230, viewport.X - 20), math.min(250, viewport.Y - 20))
        notice.Position = UDim2.new(0.5, 0, 0, 219)
    else
        resources.Position = UDim2.fromOffset(16, 60)
        top.Position = UDim2.new(0.5, 0, 0, 24)
        qualityButton.Position = UDim2.new(1, -12, 0, 24)
        teamButton.Position = UDim2.new(1, -100, 0, 24)
        teamPanel.Position = UDim2.new(1, -12, 0, 66)
        teamPanel.AnchorPoint = Vector2.new(1, 0)
        teamPanel.Size = UDim2.fromOffset(230, 250)
        notice.Position = UDim2.new(0.5, 0, 0, 130)
    end
    -- Leave space at both bottom corners for Roblox's touch joystick and jump button.
    controls.Size = UserInputService.TouchEnabled and UDim2.fromOffset(math.max(160, viewport.X - 390), 48) or UDim2.new(0.58, 0, 0, 58)
    if viewport.X >= 760 and viewport.X < 1100 then top.Position = UDim2.new(0.5, 0, 0, 56) end
end
local function watchCamera()
    local camera = Workspace.CurrentCamera
    if camera then
        camera:GetPropertyChangedSignal("ViewportSize"):Connect(resizeForViewport)
        resizeForViewport()
    end
end
Workspace:GetPropertyChangedSignal("CurrentCamera"):Connect(watchCamera)
watchCamera()

local selected = "Dirt"
local function selectBlock(kind)
    selected = kind
    dirtButton.BackgroundColor3 = kind == "Dirt" and palette.gold or slotColor
    dirtButton.TextColor3 = palette.background
    stoneButton.BackgroundColor3 = kind == "Stone" and palette.gold or slotColor
    stoneButton.TextColor3 = palette.background
    reinforcedButton.BackgroundColor3 = kind == "Reinforced" and palette.gold or slotColor
    reinforcedButton.TextColor3 = palette.background
    customButton.BackgroundColor3 = Rules.CraftById[kind] and palette.gold or slotColor
end
local lastHealthFraction
local function update()
    local inMatch = player:GetAttribute("InMatch") == true
    local phase = state:GetAttribute("Phase") or "Lobby"
    lobbyOverlay.Visible = not inMatch
    hud.Visible = inMatch
    if not inMatch then workshopPanel.Visible = false; teamPanel.Visible = false; inventoryPanel.Visible=false; utility.Visible=false; questsPanel.Visible=false end
    questsText.Text = "Добудь 20: " .. math.min(20, player:GetAttribute("QuestMined") or 0) .. "/20\nНанеси 100 урона: " .. math.min(100, player:GetAttribute("QuestDamage") or 0) .. "/100\nПочини 5 блоков: " .. math.min(5, player:GetAttribute("QuestRepair") or 0) .. "/5\nВклад учитывается в награде матча."
    for id, entry in pairs(recipeButtons) do entry.button.Text = (entry.effect and "ПРИМЕНИТЬ\n" or "ВЫБРАТЬ\n") .. (state:GetAttribute("Item"..id) or 0) end
    rosterText.Text = "ИГРОКИ\n" .. (state:GetAttribute("PlayerRoster") or "") .. "\n\nСОЮЗНИКИ\n" .. (state:GetAttribute("BotRoster") or "")
    local crystalLevel = state:GetAttribute("CrystalLevel") or 1
    local crystalStone, crystalOre = Rules.crystalUpgradeCost(crystalLevel)
    upgradeButton.Text = crystalLevel >= 3 and "КРИСТАЛЛ УЛУЧШЕН ДО МАКСИМУМА" or ("КРИСТАЛЛ УР. " .. crystalLevel .. "  →  " .. crystalStone .. " КАМНЯ + " .. crystalOre .. " РУДЫ")
    healerButton.Text = state:GetAttribute("Healer") and "ЛЕЧЕБНЫЙ МАЯК ПОСТРОЕН" or "ЛЕЧЕБНЫЙ МАЯК · 10 КАМНЯ + 3 РУДЫ"
    local toolLevel = state:GetAttribute("ToolLevel") or 1
    local toolStone, toolOre = Rules.toolUpgradeCost(toolLevel)
    toolButton.Text = toolLevel >= 3 and "ИНСТРУМЕНТЫ УЛУЧШЕНЫ ДО МАКСИМУМА" or ("ИНСТРУМЕНТЫ УР. " .. toolLevel .. "  →  " .. toolStone .. " КАМНЯ + " .. toolOre .. " РУДЫ")
    swordButton.Text = state:GetAttribute("Sword") and "РУДНЫЙ МЕЧ СОЗДАН" or "МЕЧ · 8 КАМНЯ + 3 РУДЫ"
    armorButton.Text = state:GetAttribute("Armor") and "РУДНАЯ БРОНЯ СОЗДАНА" or "БРОНЯ · 10 КАМНЯ + 4 РУДЫ"
    local active = phase ~= "Lobby" and phase ~= "Victory" and phase ~= "Defeat"
    local currentMode = state:GetAttribute("Mode") or "Classic"
    modeButton.Text = active and ("ИДЁТ: " .. (currentMode == "Survival" and "ВЫЖИВАНИЕ" or "КЛАССИКА"))
        or (selectedMode == "Survival" and "РЕЖИМ: ВЫЖИВАНИЕ ∞" or "РЕЖИМ: КЛАССИКА · 4 НОЧИ")
    lobbyStatus.Text = active and "ИДЁТ МАТЧ  •  МОЖНО ПРИСОЕДИНИТЬСЯ" or ((phase == "Victory" or phase == "Defeat") and "МАТЧ ЗАВЕРШАЕТСЯ  •  ПОДОЖДИТЕ" or "ЛОББИ  •  Ожидание игроков")
    local profileStatus = player:GetAttribute("ProfileStatus") or "Загрузка"
    local style = player:GetAttribute("Cosmetic") or "Default"
    shopBalance.Text = "МОНЕТЫ: " .. (player:GetAttribute("Coins") or 0) .. "  ·  " .. profileStatus
    azureButton.Text = style == "Azure" and "ЛАЗУРНЫЙ · ВЫБРАН" or (player:GetAttribute("OwnAzure") and "ЛАЗУРНЫЙ · НАДЕТЬ" or "ЛАЗУРНЫЙ · 25 МОНЕТ")
    goldButton.Text = style == "Gold" and "ЗОЛОТОЙ · ВЫБРАН" or (player:GetAttribute("OwnGold") and "ЗОЛОТОЙ · НАДЕТЬ" or "ЗОЛОТОЙ · 60 МОНЕТ")
    defaultButton.Text = style == "Default" and "ОБЫЧНЫЙ ОБЛИК · ВЫБРАН" or "ОБЫЧНЫЙ ОБЛИК · НАДЕТЬ"
    lobbyStatus.Text = lobbyStatus.Text .. "\nМОНЕТЫ: " .. (player:GetAttribute("Coins") or 0) .. "  ·  УР. " .. (player:GetAttribute("Level") or 1) .. "  ·  ПОБЕД: " .. (player:GetAttribute("Wins") or 0) .. "  ·  " .. profileStatus
    joinButton.Text = active and "ПРИСОЕДИНИТЬСЯ  →" or ((phase == "Victory" or phase == "Defeat") and "МАТЧ ЗАВЕРШАЕТСЯ…" or "НАЧАТЬ ИГРУ  →")
    local currentWave = state:GetAttribute("Wave") or 0
    local seconds = state:GetAttribute("Time") or 0
    local waveLabel = currentMode == "Survival" and tostring(currentWave) or (currentWave .. " / 4")
    local names = {Preparation = "ДЕНЬ · ПОДГОТОВКА", Wave = "НОЧЬ " .. waveLabel, Intermission = "ДЕНЬ · СБОР РЕСУРСОВ", Victory = "ПОБЕДА", Defeat = "ПОРАЖЕНИЕ", Lobby = "ЛОББИ"}
    phaseText.Text = names[phase] or phase
    phaseText.TextColor3 = (phase == "Wave" or phase == "Defeat") and palette.red or palette.green
    if phase == "Wave" then
        detailText.Text = "ЗАЩИТИ КРИСТАЛЛ · ВРАГОВ: " .. (state:GetAttribute("Enemies") or 0)
    else
        if phase == "Victory" or phase == "Defeat" then
            detailText.Text = "Вклад: " .. (player:GetAttribute("RoundScore") or 0) .. "  ·  Награда: +" .. (player:GetAttribute("RoundReward") or 0)
        else
            detailText.Text = "Время: " .. string.format("%02d:%02d", math.floor(seconds / 60), seconds % 60)
        end
    end
    local hp = state:GetAttribute("CrystalHealth") or 0
    local maxHp = state:GetAttribute("CrystalMax") or 600
    local fraction = math.clamp(hp / math.max(1, maxHp), 0, 1)
    if fraction ~= lastHealthFraction then
        lastHealthFraction = fraction
        TweenService:Create(healthFill, TweenInfo.new(0.3), {
            Size = UDim2.fromScale(fraction, 1),
            BackgroundColor3 = fraction < 0.3 and palette.red or (fraction < 0.6 and palette.gold or palette.teal),
        }):Play()
    end
    healthText.Text = "КРИСТАЛЛ УР. " .. crystalLevel .. "  " .. hp .. " / " .. maxHp
    resourceText.Text = "ЗЕМЛЯ   " .. (state:GetAttribute("Dirt") or 0) .. "\nКАМЕНЬ   " .. (state:GetAttribute("Stone") or 0) .. "\nРУДА   " .. (state:GetAttribute("Ore") or 0) .. "\nДЕРЕВО   " .. (state:GetAttribute("Wood") or 0) .. "\nБЛОКИ   " .. (state:GetAttribute("Blocks") or 0) .. " / " .. (state:GetAttribute("BlockLimit") or 0) .. "\nСОЮЗНИКИ-БОТЫ   " .. (state:GetAttribute("Bots") or 0) .. "\n" .. (state:GetAttribute("BotRoles") or "")
end
modeButton.Activated:Connect(function()
    if (state:GetAttribute("Phase") or "Lobby") ~= "Lobby" then return end
    selectedMode = selectedMode == "Survival" and "Classic" or "Survival"
    update()
end)
joinButton.Activated:Connect(function() remote:FireServer("Join", selectedMode) end)
dirtButton.Activated:Connect(function() selectBlock("Dirt") end)
stoneButton.Activated:Connect(function() selectBlock("Stone") end)
reinforcedButton.Activated:Connect(function() selectBlock("Reinforced") end)
customButton.Activated:Connect(function() if chosenRecipe then selectBlock(chosenRecipe) else inventoryPanel.Visible=true end end)
repairButton.Activated:Connect(function() remote:FireServer("Repair") end)
local mineSelected = function() remote:FireServer("Mine") end
mineButton.Activated:Connect(function() mineSelected() end)
attackButton.Activated:Connect(function() remote:FireServer("Attack") end)
state.AttributeChanged:Connect(update)
player:GetAttributeChangedSignal("InMatch"):Connect(update)
player:GetAttributeChangedSignal("RoundScore"):Connect(update)
player:GetAttributeChangedSignal("RoundReward"):Connect(update)
for _, attribute in ipairs({"Coins", "Wins", "Matches", "Level", "ProfileStatus", "PendingAwards", "Cosmetic", "OwnAzure", "OwnGold", "QuestMined", "QuestDamage", "QuestRepair"}) do
    player:GetAttributeChangedSignal(attribute):Connect(update)
end

local noticeId = 0
local visuals = require(script.Parent:WaitForChild("Visuals")).start(player, function() return effectQuality end)
remote.OnClientEvent:Connect(function(action, message, amount)
    if typeof(message) == "Vector3" then
        visuals.play(action, message, amount)
        return
    end
    if action ~= "Notice" or type(message) ~= "string" then return end
    noticeId = noticeId + 1
    local current = noticeId
    notice.Text = message
    shopFeedback.Text = message
    task.delay(3, function() if noticeId == current then notice.Text = ""; shopFeedback.Text = "" end end)
end)

-- Preview is client-only; the server remains authoritative on placement.
local ghost = Instance.new("Part")
ghost.Name = "LocalBuildPreview"
ghost.Anchored = true
ghost.CanCollide = false
ghost.CanTouch = false
ghost.CanQuery = false
ghost.Size = Vector3.new(3.9, 3.9, 3.9)
ghost.Transparency = 1
ghost.Material = Enum.Material.ForceField
ghost.Color = palette.teal
ghost.Parent = Workspace
local targetPosition
local targetBlockPosition
local targetNodePosition
local targetVoxel
local miningHeld = false
local nextHeldMine = 0
local touchPosition
local lastInputTouch = UserInputService.TouchEnabled and not UserInputService.MouseEnabled
local function aimAt(screenPosition)
    local camera = Workspace.CurrentCamera
    if not camera then return end
    local ray = camera:ScreenPointToRay(screenPosition.X, screenPosition.Y)
    local params = RaycastParams.new()
    params.FilterType = Enum.RaycastFilterType.Exclude
    params.FilterDescendantsInstances = player.Character and {player.Character, ghost} or {ghost}
    local hit = Workspace:Raycast(ray.Origin, ray.Direction * 300, params)
    if not hit then
        targetPosition = nil; targetBlockPosition = nil; targetNodePosition = nil; targetVoxel = nil; ghost.Transparency = 1
        hint.Text = "ЛКМ: добыть / строить · F: удар · G: убрать"
        return
    end
    local picked = hit.Instance
    hint.Text = "ЛКМ: добыть / строить · F: удар · G: убрать"
    if picked and picked:IsA("BasePart") and picked:GetAttribute("VoxelChunk") then
        local inside = hit.Position - hit.Normal * 0.05
        local x, depth, z = VoxelGrid.cellAt(inside.X, inside.Y, inside.Z)
        targetVoxel = x and {x, depth, z} or nil
        targetBlockPosition, targetNodePosition = nil, nil
        -- Mining and placement are separate actions: keep both targets when
        -- aiming at terrain so the build button can place on the surface.
        local p = hit.Position + hit.Normal * 2.01
        local function snap(n) return math.floor(n / 4 + 0.5) * 4 end
        targetPosition = Vector3.new(snap(p.X), snap(p.Y - 2) + 2, snap(p.Z))
        ghost.Position, ghost.Transparency = targetPosition, 0.45
        if targetVoxel then hint.Text = "МИР · СЛОЙ " .. (depth + 1) .. " / 45 · ЛКМ / E: ДОБЫТЬ · ПОСТАВИТЬ: СТРОИТЬ" end
        return
    end
    targetVoxel = nil
    local kind = picked and picked:GetAttribute("ResourceKind")
    if picked and picked:IsA("BasePart") and (kind == "Dirt" or kind == "Stone" or kind == "Ore" or kind == "Wood" or kind == "Leaf") then
        local names = {Dirt = "ЗЕМЛЯ", Stone = "КАМЕНЬ", Ore = "РУДА", Wood = "ДЕРЕВО", Leaf = "ЛИСТВА"}
        targetNodePosition = picked.Position
        targetPosition, targetBlockPosition = nil, nil
        ghost.Transparency = 1
        local remaining = picked:GetAttribute("Remaining") or 0
        local capacity = picked:GetAttribute("Capacity") or 0
        hint.Text = names[kind] .. ": " .. remaining .. " / " .. capacity .. " · УДЕРЖИВАЙ ЛКМ / НАЖМИ E"
        return
    end
    targetNodePosition = nil
    if picked and picked:IsA("BasePart") and (picked:GetAttribute("Constructed") or picked.Name == "DirtBlock" or picked.Name == "StoneBlock" or picked.Name == "ReinforcedBlock") then
        targetBlockPosition = picked.Position
        local health, maximum = picked:GetAttribute("Health"), picked:GetAttribute("MaxHealth")
        if type(health) == "number" and type(maximum) == "number" then
            local load, capacity = picked:GetAttribute("Load"), picked:GetAttribute("Capacity")
            hint.Text = "ПРОЧНОСТЬ " .. health .. "/" .. maximum .. (load and capacity and (" · НАГРУЗКА " .. load .. "/" .. capacity) or "") .. " · G / УБРАТЬ"
        end
    else
        targetBlockPosition = nil
    end
    local p = hit.Position + hit.Normal * 2.01
    local function snap(n) return math.floor(n / 4 + 0.5) * 4 end
    targetPosition = Vector3.new(snap(p.X), snap(p.Y - 2) + 2, snap(p.Z))
    ghost.Position = targetPosition
    ghost.Transparency = 0.45
end
mineSelected = function()
    if targetVoxel then
        remote:FireServer("MineVoxel", targetVoxel[1], targetVoxel[2], targetVoxel[3])
    elseif targetNodePosition then
        local p = targetNodePosition
        remote:FireServer("Mine", p.X, p.Y, p.Z)
    else
        remote:FireServer("Mine")
    end
end
local function placeAt(screenPosition)
    if screenPosition then aimAt(screenPosition) end
    if targetPosition then remote:FireServer("Place", selected, targetPosition.X, targetPosition.Y, targetPosition.Z) end
end
local function removeSelected()
    if targetBlockPosition then
        local position = targetBlockPosition
        targetBlockPosition = nil
        remote:FireServer("Remove", position.X, position.Y, position.Z)
    else
        noticeId = noticeId + 1
        local current = noticeId
        notice.Text = "Наведите прицел на блок, который хотите убрать."
        task.delay(3, function() if noticeId == current then notice.Text = "" end end)
    end
end
local function overButton(position)
    for _, object in ipairs(playerGui:GetGuiObjectsAtPosition(position.X, position.Y)) do
        if object:IsA("GuiButton") then return true end
    end
    return false
end
buildButton.Activated:Connect(function() placeAt(nil) end)
removeButton.Activated:Connect(removeSelected)
UserInputService.InputBegan:Connect(function(input, processed)
    if processed or not player:GetAttribute("InMatch") or workshopPanel.Visible or teamPanel.Visible or inventoryPanel.Visible then return end
    if input.KeyCode == Enum.KeyCode.One then selectBlock("Dirt")
    elseif input.KeyCode == Enum.KeyCode.Two then selectBlock("Stone")
    elseif input.KeyCode == Enum.KeyCode.Three then selectBlock("Reinforced")
    elseif input.KeyCode == Enum.KeyCode.Four and chosenRecipe then selectBlock(chosenRecipe)
    elseif input.KeyCode == Enum.KeyCode.E then mineSelected()
    elseif input.KeyCode == Enum.KeyCode.R then remote:FireServer("Repair")
    elseif input.KeyCode == Enum.KeyCode.F then remote:FireServer("Attack")
    elseif input.KeyCode == Enum.KeyCode.T then showMineHelp()
    elseif input.KeyCode == Enum.KeyCode.G then removeSelected()
    elseif input.UserInputType == Enum.UserInputType.MouseButton1 and not overButton(input.Position) then
        lastInputTouch = false
        aimAt(input.Position)
        if targetNodePosition or targetVoxel then
            miningHeld = true
            nextHeldMine = os.clock() + 0.75
            mineSelected()
        else
            placeAt(nil)
        end
    elseif input.UserInputType == Enum.UserInputType.Touch and not overButton(input.Position) then lastInputTouch = true; touchPosition = input.Position; aimAt(touchPosition)
    end
end)
UserInputService.InputEnded:Connect(function(input)
    if input.UserInputType == Enum.UserInputType.MouseButton1 then miningHeld = false end
end)
local previewClock = 0
RunService.RenderStepped:Connect(function(dt)
    previewClock = previewClock + dt
    if previewClock < 0.1 then return end
    previewClock = 0
    if not player:GetAttribute("InMatch") then
        targetPosition = nil
        targetBlockPosition = nil
        targetNodePosition = nil
        targetVoxel = nil
        miningHeld = false
        ghost.Transparency = 1
    elseif UserInputService.MouseEnabled and not lastInputTouch and not workshopPanel.Visible and not teamPanel.Visible and not inventoryPanel.Visible then
        local mousePosition = UserInputService:GetMouseLocation()
        if not overButton(mousePosition) then aimAt(mousePosition) else miningHeld = false end
        if miningHeld then
            if not targetNodePosition and not targetVoxel then miningHeld = false
            elseif os.clock() >= nextHeldMine then
                nextHeldMine = os.clock() + 0.75
                mineSelected()
            end
        end
    else
        miningHeld = false
    end
end)
update()
if boot then boot:Destroy() end
print("[Кубический рубеж] Клиент: лобби готово.")
