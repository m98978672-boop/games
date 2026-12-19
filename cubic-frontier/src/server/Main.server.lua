-- Cubic Frontier: server owns the match, resources, combat and NPC simulation.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")
local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
local Rules = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Rules"))
local Tech = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("TechTree"))
local VoxelGrid = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("VoxelGrid"))
local Structure = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Structure"))
local ProgressService = require(script.Parent:WaitForChild("ProgressService"))
local GridNav = require(script.Parent:WaitForChild("GridNav"))
local VoxelRuntime = require(script.Parent:WaitForChild("VoxelRuntime"))
local storeOK, store = pcall(function()
    return game:GetService("DataStoreService"):GetDataStore("CubicFrontierProgress_v1")
end)
if not storeOK then
    warn("[Кубический рубеж] Сохранения недоступны, игра продолжится без них: " .. tostring(store))
    store = {
        GetAsync = function() error("DataStore недоступен") end,
        UpdateAsync = function() error("DataStore недоступен") end,
    }
end
local progress = ProgressService.new(store)
local serverId = game:GetService("HttpService"):GenerateGUID(false)

local remote = Instance.new("RemoteEvent")
remote.Name = "CubicAction"
remote.Parent = ReplicatedStorage
local state = Instance.new("Folder")
state.Name = "CubicState"
state.Parent = ReplicatedStorage

-- The built place includes editor-visible scenery; reuse it instead of duplicating it.
local world = Workspace:FindFirstChild("CubicFrontierWorld")
if not world then
    world = Instance.new("Folder")
    world.Name = "CubicFrontierWorld"
    world.Parent = Workspace
end
local permanent = world:FindFirstChild("Scenery")
if not permanent then
    permanent = Instance.new("Folder")
    permanent.Name = "Scenery"
    permanent.Parent = world
end
local dynamic = world:FindFirstChild("Round")
if dynamic then dynamic:ClearAllChildren()
else
    dynamic = Instance.new("Folder")
    dynamic.Name = "Round"
    dynamic.Parent = world
end

local function part(parent, name, size, position, color, material)
    local p = Instance.new("Part")
    p.Name = name
    p.Anchored = true
    p.Size = size
    p.Position = position
    p.Color = color
    p.Material = material or Enum.Material.SmoothPlastic
    p.TopSurface = Enum.SurfaceType.Smooth
    p.BottomSurface = Enum.SurfaceType.Smooth
    p.Parent = parent
    return p
end

local colors = {
    grass = Color3.fromRGB(90, 143, 72), dirt = Color3.fromRGB(120, 81, 55),
    stone = Color3.fromRGB(111, 120, 117), dark = Color3.fromRGB(43, 52, 57),
    cyan = Color3.fromRGB(97, 226, 218), gold = Color3.fromRGB(238, 196, 108),
}
local function label(adornee, text, color, width)
    local gui = Instance.new("BillboardGui")
    gui.Size = UDim2.fromOffset(width or 140, 36)
    gui.StudsOffset = Vector3.new(0, 4.5, 0)
    gui.AlwaysOnTop = true
    gui.Parent = adornee
    local t = Instance.new("TextLabel")
    t.Size = UDim2.fromScale(1, 1)
    t.BackgroundTransparency = 1
    t.Text = text
    t.Font = Enum.Font.GothamBold
    t.TextSize = 14
    t.TextColor3 = color or Color3.new(1, 1, 1)
    t.TextStrokeTransparency = 0.35
    t.Parent = gui
    return t
end

-- The fallback also lets source-only deployments build the scenery at runtime.
if not permanent:FindFirstChild("ArenaGround") then
-- Editor preview and an indestructible floor around the procedural world.
part(permanent, "ArenaGround", Vector3.new(288, 8, 288), Vector3.new(-2, -4, -2), colors.dirt, Enum.Material.Ground)
part(permanent, "GrassTop", Vector3.new(288, 1, 288), Vector3.new(-2, -0.5, -2), colors.grass, Enum.Material.Grass)
part(permanent, "VoxelBedrock", Vector3.new(288, 4, 288), Vector3.new(-2, -182, -2), colors.dark, Enum.Material.Slate)
for _, x in ipairs({-148, 144}) do part(permanent, "VoxelWall", Vector3.new(4, 180, 292), Vector3.new(x, -90, -2), colors.stone, Enum.Material.Slate) end
for _, z in ipairs({-148, 144}) do part(permanent, "VoxelWall", Vector3.new(288, 180, 4), Vector3.new(-2, -90, z), colors.stone, Enum.Material.Slate) end
part(permanent, "BaseFloor", Vector3.new(36, 0.3, 36), Vector3.new(0, 0.15, 0), colors.stone, Enum.Material.Slate)
for _, x in ipairs({-1, 1}) do
    for _, z in ipairs({-1, 1}) do
        part(permanent, "CornerStone", Vector3.new(4, 8, 4), Vector3.new(x * 18, 4, z * 18), colors.stone, Enum.Material.Slate)
    end
end
-- Three materials and a few merged corner hills; no voxel-sized terrain grid.
for _, x in ipairs({-88, 88}) do
    for _, z in ipairs({-88, 88}) do
        part(permanent, "HillBase", Vector3.new(28, 4, 28), Vector3.new(x, 2, z), colors.dirt, Enum.Material.Ground)
        part(permanent, "HillMiddle", Vector3.new(20, 4, 20), Vector3.new(x, 6, z), colors.stone, Enum.Material.Slate)
        part(permanent, "HillTop", Vector3.new(12, 2, 12), Vector3.new(x, 9, z), colors.grass, Enum.Material.Grass)
    end
end
local lobby = Config.LobbyPosition
part(permanent, "LobbyBase", Vector3.new(86, 4, 70), lobby - Vector3.new(0, 4, 0), colors.dirt, Enum.Material.Ground)
part(permanent, "LobbyGrass", Vector3.new(86, 1, 70), lobby - Vector3.new(0, 1.5, 0), colors.grass, Enum.Material.Grass)
part(permanent, "LobbyPath", Vector3.new(20, 0.3, 35), lobby + Vector3.new(0, -0.85, -4), colors.stone, Enum.Material.Slate)
for _, x in ipairs({-32, 32}) do
    for _, z in ipairs({-24, 24}) do
        local post = part(permanent, "LobbyPillar", Vector3.new(4, 13, 4), lobby + Vector3.new(x, 5, z), colors.stone, Enum.Material.Slate)
        part(permanent, "PillarLight", Vector3.new(3, 2, 3), post.Position + Vector3.new(0, 7.5, 0), colors.cyan, Enum.Material.Neon)
    end
end
end
-- Keep the prototype self-contained; no external asset IDs are required.
local lighting = game:GetService("Lighting")
lighting.ClockTime = 14
lighting.Brightness = 2
lighting.Ambient = Color3.fromRGB(125, 137, 133)
local lightTween
local function setNight(night)
    if lightTween then lightTween:Cancel() end
    local settings = night and {
        ClockTime = 21, Brightness = 1.2, OutdoorAmbient = Color3.fromRGB(75, 87, 112),
    } or {
        ClockTime = 14, Brightness = 2, OutdoorAmbient = Color3.fromRGB(135, 145, 133),
    }
    lightTween = TweenService:Create(lighting, TweenInfo.new(5, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), settings)
    lightTween:Play()
end

local joined = {}
local cooldowns = {}
local contributions = {}
local phase = "Lobby"
local roundNumber = 0
local wave = 0
local remaining = 0
local crystalHealth = Config.CrystalHealth
local crystalMax, crystalLevel = Config.CrystalHealth, 1
local healer, nextHeal = nil, 0
local toolLevel = 1
local swordCrafted, armorCrafted = false, false
local gearMining, gearAttack, gearArmor = 0, 0, 0
local research = {}
local surfaceStage, dustMatures = "Grass", nil
local surfaceOriginal = {}
local dirt = 0
local stone = 0
local ore = 0
local wood = 0
local craftedItems = {}
local inventoryDirty = true
local trees = {}
local blockCount = 0
local blocks = {}
local nodes = {}
local bots = {}
local siteClaims = {}
local enemies = {}
local crystal
local voxelWorld
local voxelTokens, voxelLast = 4, 0
local spawnQueued = 0
local matchRunning = false
local roundMode = "Classic"
local profileRevisions, pendingAwards, cosmeticBusy = {}, {}, {}
local closing = false
local function playerPresent(player) return player.Parent == Players end
local function applyCosmetic(player, style)
    local character = player.Character
    if not character then return end
    local old = character:FindFirstChild("CubicCosmetic")
    if old then old:Destroy() end
    if style ~= "Azure" and style ~= "Gold" then return end
    local glow = Instance.new("Highlight")
    glow.Name = "CubicCosmetic"
    glow.Adornee = character
    glow.DepthMode = Enum.HighlightDepthMode.Occluded
    glow.FillTransparency = 0.85
    glow.OutlineTransparency = 0
    glow.FillColor = style == "Azure" and Color3.fromRGB(90, 220, 230) or Color3.fromRGB(245, 195, 90)
    glow.OutlineColor = glow.FillColor
    glow.Parent = character
end
local function publishProfile(player, profile)
    if not playerPresent(player) then return end
    local previous = profileRevisions[player] or -1
    if profile.revision < previous then return end
    profileRevisions[player] = profile.revision
    player:SetAttribute("Coins", profile.coins)
    player:SetAttribute("Wins", profile.wins)
    player:SetAttribute("Matches", profile.matches)
    player:SetAttribute("Cosmetic", profile.selected)
    player:SetAttribute("OwnAzure", profile.owned.Azure == true)
    player:SetAttribute("OwnGold", profile.owned.Gold == true)
    applyCosmetic(player, profile.selected)
    player:SetAttribute("Level", math.floor(profile.matches / 5) + 1)
    player:SetAttribute("ProfileStatus", (player:GetAttribute("PendingAwards") or 0) > 0 and "Сохранение" or "Сохранено")
end
local function loadProfile(player)
    for attempt = 1, 3 do
        if not playerPresent(player) then return end
        local ok, profile = progress:load(player.UserId)
        if ok then publishProfile(player, profile); return end
        if attempt < 3 then task.wait(attempt * 2) end
    end
    if playerPresent(player) and profileRevisions[player] == nil then player:SetAttribute("ProfileStatus", "Сохранение недоступно") end
end
local function tryAward(job)
    if job.done then return end
    local ok, result = progress:award(job.userId, job.id, job.coins, job.won)
    if ok and not job.done then
        job.done = true
        pendingAwards[job.id] = nil
        if playerPresent(job.player) then
            local count = math.max(0, (job.player:GetAttribute("PendingAwards") or 1) - 1)
            job.player:SetAttribute("PendingAwards", count)
            job.player:SetAttribute("ProfileStatus", count > 0 and "Сохранение" or "Сохранено")
            publishProfile(job.player, result)
        end
    elseif not ok and playerPresent(job.player) then
        job.player:SetAttribute("ProfileStatus", "Ошибка сохранения — повтор")
    end
end
local function queueAward(player, amount, won)
    local id = serverId .. ":" .. roundNumber .. ":" .. player.UserId
    if pendingAwards[id] then return end
    local job = {id = id, player = player, userId = player.UserId, coins = amount, won = won, done = false}
    pendingAwards[id] = job
    player:SetAttribute("PendingAwards", (player:GetAttribute("PendingAwards") or 0) + 1)
    player:SetAttribute("ProfileStatus", "Сохранение")
    task.spawn(function()
        local waitTime = 2
        while not job.done and not closing do
            tryAward(job)
            if not job.done then task.wait(waitTime); waitTime = math.min(waitTime * 2, 30) end
        end
    end)
end
game:BindToClose(function()
    closing = true
    -- UpdateAsync + receipt makes this safe even if an earlier attempt is still in flight.
    for _, job in pairs(pendingAwards) do task.spawn(tryAward, job) end
    local deadline = os.clock() + 25
    while next(pendingAwards) and os.clock() < deadline do task.wait(0.25) end
end)

local function setState()
    state:SetAttribute("Phase", phase)
    state:SetAttribute("Mode", roundMode)
    state:SetAttribute("DayNight", phase == "Wave" and "Night" or "Day")
    state:SetAttribute("Wave", wave)
    state:SetAttribute("Time", math.max(0, math.ceil(remaining)))
    state:SetAttribute("CrystalHealth", math.max(0, crystalHealth))
    state:SetAttribute("CrystalMax", crystalMax)
    state:SetAttribute("CrystalLevel", crystalLevel)
    state:SetAttribute("Healer", healer ~= nil)
    state:SetAttribute("ToolLevel", toolLevel)
    state:SetAttribute("Sword", swordCrafted)
    state:SetAttribute("Armor", armorCrafted)
    state:SetAttribute("GearMining", gearMining)
    state:SetAttribute("GearAttack", gearAttack)
    state:SetAttribute("GearArmor", gearArmor)
    state:SetAttribute("Surface", surfaceStage)
    for _, node in ipairs(Tech.list) do state:SetAttribute("Research" .. node.id, research[node.id] == true) end
    state:SetAttribute("Dirt", dirt)
    state:SetAttribute("Stone", stone)
    state:SetAttribute("Ore", ore)
    state:SetAttribute("Wood", wood)
    if inventoryDirty then
        for _, recipe in ipairs(Rules.CraftRecipes) do state:SetAttribute("Item" .. recipe.id, craftedItems[recipe.id] or 0) end
        inventoryDirty = false
    end
    for member, stats in pairs(contributions) do
        if joined[member] then
            member:SetAttribute("QuestMined", stats.mined)
            member:SetAttribute("QuestDamage", math.floor(stats.damage))
            member:SetAttribute("QuestRepair", stats.repair)
        end
    end
    state:SetAttribute("Blocks", blockCount)
    state:SetAttribute("BlockLimit", Config.BuildLimit)
    state:SetAttribute("Enemies", #enemies + spawnQueued)
    state:SetAttribute("Bots", #bots)
    local roleCounts = { ["ДОБЫТЧИК"] = 0, ["СТРОИТЕЛЬ"] = 0, ["ЗАЩИТНИК"] = 0, ["РЕМОНТНИК"] = 0 }
    for _, bot in ipairs(bots) do roleCounts[bot.role] = roleCounts[bot.role] + 1 end
    state:SetAttribute("BotRoles", string.format("Д %d · С %d · З %d · Р %d", roleCounts["ДОБЫТЧИК"], roleCounts["СТРОИТЕЛЬ"], roleCounts["ЗАЩИТНИК"], roleCounts["РЕМОНТНИК"]))
    local playerNames, botNames = {}, {}
    for _, member in ipairs(Players:GetPlayers()) do
        if joined[member] then table.insert(playerNames, (member.DisplayName or member.Name) .. " · ИГРОК") end
    end
    for i, bot in ipairs(bots) do table.insert(botNames, bot.role .. " " .. i .. " · БОТ") end
    state:SetAttribute("PlayerRoster", table.concat(playerNames, "\n"))
    state:SetAttribute("BotRoster", table.concat(botNames, "\n"))
    state:SetAttribute("Round", roundNumber)
end

local function rootOf(player)
    local character = player.Character
    local humanoid = character and character:FindFirstChildOfClass("Humanoid")
    local root = character and character:FindFirstChild("HumanoidRootPart")
    if root and humanoid and humanoid.Health > 0 then return root end
    return nil
end
local function teleport(player, position)
    local character = player.Character
    if character then character:PivotTo(CFrame.new(position)) end
end
local function announce(text)
    remote:FireAllClients("Notice", text)
end
local function participants()
    local n = 0
    for _, player in ipairs(Players:GetPlayers()) do
        if joined[player] then n = n + 1 end
    end
    return n
end
local function key(x, y, z)
    return tostring(x) .. ":" .. tostring(y) .. ":" .. tostring(z)
end
local function grid(value)
    return Rules.snap(value, Config.Grid)
end
local function clearShot(from, to)
    local delta = to - from
    local count = math.ceil(delta.Magnitude / 3)
    for i = 1, count do
        local p = from + delta * (i / count)
        if blocks[key(grid(p.X), 2, grid(p.Z))] then return false end
    end
    return true
end
local function visibleToPlayer(player, origin, target, expected)
    local direction = target - origin
    if direction.Magnitude < 0.01 then return true end
    local params = RaycastParams.new()
    params.FilterType = Enum.RaycastFilterType.Exclude
    params.FilterDescendantsInstances = player.Character and {player.Character} or {}
    local hit = Workspace:Raycast(origin, direction, params)
    return not hit or (expected ~= nil and hit.Instance == expected) or (hit.Position - target).Magnitude <= 3.6
end
-- Rebuild a support graph after changes. A failed component is removed,
-- then the remaining graph is recalculated so alternative supports can work.
local blockSpecs = Rules.Blocks
local recalculateColumn
local function destroyBlock(block, collapse)
    if not block or not blocks[block.key] then return end
    local pos=block.part.Position
    blocks[block.key]=nil
    blockCount=math.max(0,blockCount-1)
    remote:FireAllClients("BlockDestroyed",pos)
    block.part:Destroy()
    if collapse then recalculateColumn() end
end
recalculateColumn = function()
    local function grounded(block)
        local p=block.part.Position
        if p.Y~=2 then return false end
        if not voxelWorld then return true end
        local x,_,z=VoxelGrid.cellAt(p.X,-0.01,p.Z)
        return x~=nil and voxelWorld.data:kind(x,0,z)~=nil
    end
    -- Each non-stable pass removes at least one block; at most BuildLimit
    -- passes are possible, with a maximum of 512 constructed blocks.
    for _=1,Config.BuildLimit+1 do
        local result=Structure.analyze(blocks,blockSpecs,grounded,Config.Grid)
        for k,weight in pairs(result.load) do
            local block=blocks[k]
            local capacity=Rules.blockCapacity(blockSpecs[block.kind],block.health)
            block.part:SetAttribute("Load",weight)
            block.part:SetAttribute("Capacity",math.floor(capacity*10)/10)
        end
        if #result.unsupported==0 and #result.overloaded==0 then return end
        for _,list in ipairs({result.unsupported,result.overloaded}) do
            for _,k in ipairs(list) do
                local block=blocks[k]
                if block then
                    block.health=0; block.part:SetAttribute("Health",0)
                    destroyBlock(block,false)
                end
            end
        end
    end
end
local function canPlace(kind, x, y, z)
    local spec = blockSpecs[kind]
    if not spec or math.abs(x) > Config.BuildHalfSize or math.abs(z) > Config.BuildHalfSize or y < 2 or y > 14 then return false end
    if blockCount >= Config.BuildLimit or (math.abs(x) < 10 and math.abs(z) < 10) then return false end
    -- Preserve the shared spawn and the four static pillars.
    if math.abs(x + 12) < 5 and math.abs(z) < 5 then return false end
    if math.abs(x - Config.ArenaSpawn.X) < 8 and math.abs(z - Config.ArenaSpawn.Z) < 8 then return false end
    if math.abs(math.abs(x) - 18) < 5 and math.abs(math.abs(z) - 18) < 5 then return false end
    if blocks[key(x,y,z)] then return false end
    local supported=blocks[key(x,y-4,z)] or blocks[key(x-4,y,z)] or blocks[key(x+4,y,z)]
        or blocks[key(x,y,z-4)] or blocks[key(x,y,z+4)]
    if y==2 then
        local vx,_,vz=VoxelGrid.cellAt(x,-0.01,z)
        if not voxelWorld or (vx and voxelWorld.data:kind(vx,0,vz)) then supported=true end
    end
    if not supported then return false end
    if spec.crafted and (craftedItems[kind] or 0) < 1 then return false end
    if dirt < spec.dirt or stone < spec.stone or ore < spec.ore then return false end
    for _, node in ipairs(nodes) do
        if node.amount > 0 and math.abs(node.part.Position.Y - y) < 8 and math.abs(node.part.Position.X - x) < 7 and math.abs(node.part.Position.Z - z) < 7 then return false end
    end
    local pos = Vector3.new(x, y, z)
    for _, other in ipairs(Players:GetPlayers()) do
        local root = rootOf(other)
        if root and (root.Position - pos).Magnitude < 5 then return false end
    end
    for _, bot in ipairs(bots) do
        if not bot.deadUntil and (bot.pos - Vector3.new(x, 0, z)).Magnitude < 4 then return false end
    end
    for _, enemy in ipairs(enemies) do
        if not enemy.dead and (enemy.pos - Vector3.new(x, 0, z)).Magnitude < 4 then return false end
    end
    return true
end
local function placeBlock(kind, x, y, z, owner)
    if not canPlace(kind, x, y, z) then return false end
    local spec = blockSpecs[kind]
    dirt, stone, ore = dirt - spec.dirt, stone - spec.stone, ore - spec.ore
    if spec.crafted then craftedItems[kind] = craftedItems[kind] - 1; inventoryDirty = true end
    local tint = spec.color and Color3.fromRGB(table.unpack(spec.color)) or (kind == "Dirt" and colors.dirt or (kind == "Stone" and colors.stone or Color3.fromRGB(78, 95, 101)))
    local blockPart = part(dynamic, kind .. "Block", Vector3.new(4, 4, 4), Vector3.new(x, y, z), tint, (kind == "Dirt" or spec.family == "Dirt") and Enum.Material.Ground or Enum.Material.Slate)
    blockPart:SetAttribute("Constructed", true)
    local multiplier = 1 + (research.Masonry1 and 0.25 or 0) + (research.Masonry2 and 0.25 or 0)
    local maximum = math.floor(spec.health * multiplier)
    blockPart:SetAttribute("Health", maximum)
    blockPart:SetAttribute("MaxHealth", maximum)
    local blockKey = key(x, y, z)
    blocks[blockKey] = {part = blockPart, key = blockKey, kind = kind, health = maximum, maxHealth = maximum, owner = owner}
    blockCount = blockCount + 1
    remote:FireAllClients("BuildFX", blockPart.Position, kind)
    recalculateColumn(x, z)
    return true
end
local function repairBlock(block)
    if not block or not blocks[block.key] or block.health >= block.maxHealth then return false end
    if block.kind == "Dirt" or blockSpecs[block.kind].family == "Dirt" then
        if dirt < 1 then return false end
        dirt = dirt - 1
    else
        if stone < 1 then return false end
        stone = stone - 1
    end
    block.health = math.min(block.maxHealth, block.health + 35)
    block.part:SetAttribute("Health", block.health)
    remote:FireAllClients("RepairFX", block.part.Position)
    recalculateColumn(block.part.Position.X, block.part.Position.Z)
    return true
end
local function addResource(kind, amount)
    if kind == "Dirt" then dirt = math.min(999, dirt + amount)
    elseif kind == "Stone" then stone = math.min(999, stone + amount)
    elseif kind == "Ore" then ore = math.min(999, ore + amount)
    elseif kind == "Wood" then wood = math.min(999, wood + amount) end
end
local function takeFromNode(node, amount)
    local taken = math.min(amount, node.amount)
    node.amount = node.amount - taken
    if taken > 0 and node.hiddenOre and node.hiddenOre > 0 then
        node.hits = (node.hits or 0) + 1
        if node.hits % 5 == 0 then
            node.hiddenOre = node.hiddenOre - 1
            addResource("Ore", 1)
            remote:FireAllClients("MineFX", node.part.Position, "Ore")
        end
    end
    node.part:SetAttribute("Remaining", node.amount)
    if node.amount <= 0 then
        node.part.Transparency = 1
        node.part.CanCollide = false
        node.part.CanQuery = false
        if node.mark then node.mark.Transparency = 1 end
        if node.tag and node.tag.Parent then node.tag.Parent.Enabled = false end
        if node.tree and (node.kind == "Wood" or node.collapseAbove) then
            -- Remove unsupported tree blocks above a broken trunk; no item drops for collapse.
            for _, other in ipairs(node.tree) do
                if other ~= node and other.amount > 0 and other.part.Position.Y > node.part.Position.Y then
                    other.amount = 0
                    other.part:SetAttribute("Remaining", 0)
                    other.part.Transparency = 1
                    other.part.CanCollide, other.part.CanQuery = false, false
                    remote:FireAllClients("BlockDestroyed", other.part.Position)
                end
            end
        end
    end
    return taken
end
local function humanFace(head)
    if head:FindFirstChild("CubicFace") then return end
    local face = Instance.new("SurfaceGui")
    face.Name = "CubicFace"
    face.Face = Enum.NormalId.Front
    face.CanvasSize = Vector2.new(16, 16)
    face.LightInfluence = 1
    face.Parent = head
    for _, x in ipairs({4, 10}) do
        local eye = Instance.new("Frame")
        eye.BackgroundColor3 = Color3.fromRGB(38, 35, 31)
        eye.BorderSizePixel = 0
        eye.Position = UDim2.fromScale(x / 16, 6 / 16)
        eye.Size = UDim2.fromScale(2 / 16, 2 / 16)
        eye.Parent = face
    end
end
local function humanoidModel(name, position, bodyColor, accent, tag)
    local model = Instance.new("Model")
    model.Name = name
    local root = part(model, "Body", Vector3.new(2, 2, 1), position + Vector3.new(0, 3, 0), bodyColor)
    root.CanCollide = false
    local head = part(model, "Head", Vector3.new(1.6, 1.6, 1.6), position + Vector3.new(0, 5, 0), accent)
    head.CanCollide = false
    if name == "AllyBot" then humanFace(head) end
    for _, x in ipairs({-1.5, 1.5}) do
        local arm = part(model, x < 0 and "LeftArm" or "RightArm", Vector3.new(1, 2, 1), position + Vector3.new(x, 3, 0), name == "AllyBot" and accent or bodyColor)
        arm.CanCollide = false
    end
    for _, x in ipairs({-0.5, 0.5}) do
        local leg = part(model, x < 0 and "LeftLeg" or "RightLeg", Vector3.new(1, 2, 1), position + Vector3.new(x, 1, 0), name == "AllyBot" and Color3.fromRGB(60, 77, 113) or colors.dark)
        leg.CanCollide = false
    end
    for _, child in ipairs(model:GetChildren()) do
        if child:IsA("BasePart") then child.CanTouch = false; child.CanQuery = false end
    end
    model.PrimaryPart = root
    model.Parent = dynamic
    local tagLabel = label(head, tag, nil, 130)
    return model, tagLabel
end
local previousPositions = setmetatable({}, {__mode = "k"})
local function moveModel(model, pos, target)
    local direction = Vector3.new(target.X - pos.X, 0, target.Z - pos.Z)
    if direction.Magnitude < 0.01 then direction = Vector3.new(0, 0, -1) end
    local previous = previousPositions[model]
    local bob = previous and (previous - pos).Magnitude > 0.05 and math.sin(os.clock() * 8) * 0.12 or 0
    previousPositions[model] = pos
    local body = pos + Vector3.new(0, 3 + bob, 0)
    model:PivotTo(CFrame.lookAt(body, body + direction))
end
local function swing(model)
    model:SetAttribute("Swing", (model:GetAttribute("Swing") or 0) + 1)
end
local function nearestEnemy(pos, radius)
    local found, best = nil, radius
    for _, enemy in ipairs(enemies) do
        local distance = (enemy.pos - pos).Magnitude
        if not enemy.dead and distance < best then found, best = enemy, distance end
    end
    return found
end
local function damageEnemy(enemy, amount, player)
    if not enemy or enemy.dead then return end
    local dealt = math.min(enemy.health, amount)
    if player and contributions[player] then
        contributions[player].damage = contributions[player].damage + dealt
    end
    enemy.health = enemy.health - amount
    if player then remote:FireAllClients("Hit", enemy.pos + Vector3.new(0, 3, 0), dealt) end
    if enemy.health <= 0 then
        enemy.dead = true
        remote:FireAllClients("EnemyDeath", enemy.pos + Vector3.new(0, 3, 0), enemy.kind)
        if enemy.model.Parent then enemy.model:Destroy() end
    end
end
local roles = {"ДОБЫТЧИК", "ДОБЫТЧИК", "СТРОИТЕЛЬ", "СТРОИТЕЛЬ", "ЗАЩИТНИК", "ЗАЩИТНИК", "РЕМОНТНИК"}
local function releaseBotSite(bot)
    if bot.site then
        local siteKey = key(bot.site.X, bot.site.Y, bot.site.Z)
        if siteClaims[siteKey] == bot then siteClaims[siteKey] = nil end
        bot.site = nil
    end
end
local function releaseBotTask(bot)
    bot.navSearch, bot.navRoute = nil, nil
    releaseBotSite(bot)
    if bot.node and bot.node.claim == bot then bot.node.claim = nil end
    bot.node, bot.targetBlock = nil, nil
    if bot.carriedAmount and bot.carriedAmount > 0 then
        addResource(bot.carriedKind, bot.carriedAmount)
        bot.carriedAmount = 0
    end
end
local function addBot(index)
    local angle = index * math.pi * 2 / Config.BotTargetTeamSize
    local pos = Vector3.new(math.cos(angle) * 8, 0, math.sin(angle) * 8)
    local role = roles[index] or "ЗАЩИТНИК"
    local model, tagLabel = humanoidModel("AllyBot", pos, Color3.fromRGB(64, 143, 130), Color3.fromRGB(216, 178, 139), role .. " · БОТ · 100")
    table.insert(bots, {model = model, tagLabel = tagLabel, pos = pos, angle = angle, role = role, nextAttack = 0, nextTask = 0, carriedAmount = 0, health = 100, nextRest = 0})
end
local function syncBots()
    local count = participants()
    local desired = 0
    if matchRunning then desired = Rules.desiredBots(count, Config.BotTargetTeamSize, Config.BotLimit) end
    while #bots < desired do addBot(#bots + 1) end
    -- Mark all surplus bots; never keep a full group for a minute after a join burst.
    local now = os.clock()
    for i, bot in ipairs(bots) do
        if i <= desired then
            bot.retireAt = nil
        elseif not bot.retireAt then
            bot.retireAt = now + 5 + (#bots - i) * 0.5
        end
    end
    while #bots > desired and bots[#bots].retireAt and now >= bots[#bots].retireAt do
        local bot = table.remove(bots)
        releaseBotTask(bot)
        bot.model:Destroy()
    end
end
local function addMobFace(model, kind)
    local head = model:FindFirstChild("Head")
    if not head then return end
    local face = Instance.new("SurfaceGui")
    face.Name = "VoxelFace"
    face.Face = Enum.NormalId.Front
    face.CanvasSize = Vector2.new(32, 32)
    face.LightInfluence = 1
    face.Parent = head
    local function mark(x, y, w, h, color)
        local square = Instance.new("Frame")
        square.BackgroundColor3 = color
        square.BorderSizePixel = 0
        square.Position = UDim2.fromScale(x / 32, y / 32)
        square.Size = UDim2.fromScale(w / 32, h / 32)
        square.Parent = face
    end
    local ink = Color3.fromRGB(35, 38, 35)
    mark(6, 9, 6, 6, ink); mark(20, 9, 6, 6, ink)
    if kind == "Creeper" then
        mark(12, 17, 8, 7, ink); mark(9, 22, 5, 5, ink); mark(18, 22, 5, 5, ink)
    elseif kind == "Skeleton" then
        mark(8, 22, 16, 3, ink)
    else
        mark(10, 21, 12, 4, ink)
    end
end
local function spawnEnemy(index, total)
    -- Four visible block-built exits; prefer the exit farthest from players.
    local exits = {Vector3.new(0,0,-116), Vector3.new(116,0,0), Vector3.new(0,0,116), Vector3.new(-116,0,0)}
    local pos, bestDistance = nil, -1
    for offset = 0, 3 do
        local candidate = exits[((index + wave + offset - 1) % #exits) + 1]
        local nearest = math.huge
        for _, player in ipairs(Players:GetPlayers()) do
            local root = joined[player] and rootOf(player)
            if root then nearest = math.min(nearest, (root.Position - candidate).Magnitude) end
        end
        if nearest > bestDistance then pos, bestDistance = candidate, nearest end
        if nearest >= 48 then break end
    end
    local kind = Rules.enemyKind(wave, index, total, Config.WaveCount, roundMode)
    local defs = {
        Zombie = {name = "ЗОМБИ", health = 50, speed = 7, damage = 10},
        Skeleton = {name = "СКЕЛЕТ", health = 40, speed = 6, damage = 8},
        Creeper = {name = "КРИПЕР", health = 65, speed = 6, damage = 20},
        Boss = {name = "СТРАЖ РАЗЛОМА", health = 350, speed = 4, damage = 30},
    }
    local def = defs[kind]
    local bodies = {
        Zombie = Color3.fromRGB(58, 132, 105), Skeleton = Color3.fromRGB(196, 196, 175),
        Creeper = Color3.fromRGB(77, 157, 62), Boss = Color3.fromRGB(88, 51, 91),
    }
    local heads = {
        Zombie = Color3.fromRGB(85, 157, 79), Skeleton = Color3.fromRGB(223, 220, 197),
        Creeper = Color3.fromRGB(95, 173, 72), Boss = Color3.fromRGB(185, 115, 96),
    }
    local model = humanoidModel("Enemy", pos, bodies[kind], heads[kind], def.name)
    model:SetAttribute("MobKind", kind)
    if kind == "Creeper" then
        local left, right = model:FindFirstChild("LeftArm"), model:FindFirstChild("RightArm")
        if left then left:Destroy() end
        if right then right:Destroy() end
        for _, x in ipairs({-0.5, 0.5}) do
            local rear = part(model, "RearLeg", Vector3.new(1, 2, 1), pos + Vector3.new(x, 1, 1), bodies[kind])
            rear.CanCollide = false; rear.CanTouch = false; rear.CanQuery = false
        end
    end
    addMobFace(model, kind)
    if kind == "Boss" then model:ScaleTo(1.5); model:SetAttribute("VisualScale", 1.5) end
    local toughness, awareness = Rules.enemyAdaptation(wave)
    table.insert(enemies, {model = model, pos = pos, health = math.floor(def.health * toughness), speed = def.speed, damage = def.damage,
        nextAttack = 0, dead = false, kind = kind, awareness = awareness, flank = index % 2 == 0 and 1 or -1})
end
local function updateSurface(stage)
    surfaceStage = stage
    for _, tile in ipairs(permanent:GetChildren()) do
        if tile.Name == "GrassTile" or tile.Name == "GrassTop" or tile.Name == "HillTop" then
            if not surfaceOriginal[tile] then surfaceOriginal[tile] = {tile.Color, tile.Material} end
            if stage == "Grass" then
                tile.Color, tile.Material = surfaceOriginal[tile][1], surfaceOriginal[tile][2]
            else
                tile.Color = stage == "Dust" and Color3.fromRGB(163, 150, 129) or colors.dirt
                tile.Material = stage == "Dust" and Enum.Material.SmoothPlastic or Enum.Material.Ground
            end
        end
    end
    if voxelWorld then voxelWorld:setStage() end
end
local arenaPreview = {}
local previewNames = {ArenaGround=true, GrassTop=true, GrassTile=true, BaseFloor=true, CourtyardTile=true,
    CornerStone=true, HillBase=true, HillMiddle=true, HillTop=true, TreeTrunk=true, TreeLeaves=true}
local function setVoxelPreview(hidden)
    for _, object in ipairs(permanent:GetChildren()) do
        if object:IsA("BasePart") and previewNames[object.Name] then
            if hidden then
                arenaPreview[object] = {object.Transparency, object.CanCollide, object.CanQuery}
                object.Transparency, object.CanCollide, object.CanQuery = 1, false, false
            elseif arenaPreview[object] then
                object.Transparency, object.CanCollide, object.CanQuery = table.unpack(arenaPreview[object])
                arenaPreview[object] = nil
            end
        end
    end
end
local function resetRound()
    dynamic:ClearAllChildren()
    blocks, nodes, bots, enemies, siteClaims, trees = {}, {}, {}, {}, {}, {}
    blockCount, spawnQueued = 0, 0
    dirt, stone, ore, wood = Config.StartingDirt, Config.StartingStone, Config.StartingOre, 0
    craftedItems = {}; inventoryDirty = true
    crystalHealth, crystalMax, crystalLevel = Config.CrystalHealth, Config.CrystalHealth, 1
    healer, nextHeal, toolLevel = nil, 0, 1
    swordCrafted, armorCrafted, dustMatures = false, false, nil
    gearMining, gearAttack, gearArmor = 0, 0, 0
    research = {}
    updateSurface("Grass")
    voxelTokens, voxelLast = 4, os.clock()
    voxelWorld = VoxelRuntime.new(dynamic, VoxelGrid, part, function() return surfaceStage end, Players, rootOf)
    voxelWorld:initialize()
    setVoxelPreview(true)
    local pedestal = part(dynamic, "CrystalPedestal", Vector3.new(10, 2, 10), Vector3.new(0, 1, 0), colors.dark, Enum.Material.Slate)
    crystal = part(dynamic, "Crystal", Vector3.new(4, 8, 4), Vector3.new(0, 6, 0), colors.cyan, Enum.Material.Neon)
    crystal.Orientation = Vector3.new(0, 45, 0)
    label(crystal, "КРИСТАЛЛ", colors.cyan)
    -- Archways mark the actual mob spawn points. Every block can be mined;
    -- removing a lower support collapses the upper part of that arch.
    for _, gate in ipairs({{0,-116,true},{116,0,false},{0,116,true},{-116,0,false}}) do
        local arch={}
        local function gateBlock(x,y,z,tint)
            local block=part(dynamic,"MobGateBlock",Vector3.new(4,4,4),Vector3.new(x,y,z),tint,Enum.Material.Slate)
            block:SetAttribute("ResourceKind","Stone"); block:SetAttribute("Capacity",3); block:SetAttribute("Remaining",3)
            local node={part=block,kind="Stone",amount=3,tree=arch,collapseAbove=true}
            table.insert(arch,node); table.insert(nodes,node)
        end
        for _, side in ipairs({-1,1}) do
            for _, y in ipairs({2,6,10}) do
                local x = gate[1] + (gate[3] and side * 8 or 0)
                local z = gate[2] + (gate[3] and 0 or side * 6)
                gateBlock(x,y,z,colors.stone)
                trees[key(x,0,z)]=arch
            end
        end
        for _, offset in ipairs({-4,0,4}) do
            local x = gate[1] + (gate[3] and offset or 0)
            local z = gate[2] + (gate[3] and 0 or offset)
            gateBlock(x,10,z,colors.dark)
        end
    end
    -- Trees are real mineable 4×4×4 blocks, rather than static scenery.
    for _, position in ipairs({{-76,-56}, {-76,0}, {-76,56}, {76,-56}, {76,56},
        {-52,-76}, {0,-80}, {52,-76}, {-52,76}, {0,80}, {52,76}}) do
        local tree = {}
        local tx, tz = position[1], position[2]
        trees[key(tx, 0, tz)] = tree
        local function addTreeBlock(x, y, z, kind)
            local color = kind == "Wood" and Color3.fromRGB(102,72,47) or Color3.fromRGB(62,120,56)
            local block = part(dynamic, kind == "Wood" and "TreeWood" or "TreeLeaf", Vector3.new(4,4,4), Vector3.new(x,y,z), color)
            local capacity = kind == "Wood" and 3 or 1
            block:SetAttribute("ResourceKind", kind)
            block:SetAttribute("Capacity", capacity)
            block:SetAttribute("Remaining", capacity)
            local entry = {part=block, kind=kind, amount=capacity, tree=tree}
            table.insert(tree, entry)
            table.insert(nodes, entry)
        end
        for _, y in ipairs({2,6,10}) do addTreeBlock(tx,y,tz,"Wood") end
        for _, dx in ipairs({-4,0,4}) do for _, dz in ipairs({-4,0,4}) do addTreeBlock(tx+dx,14,tz+dz,"Leaf") end end
        for _, offset in ipairs({{0,0},{-4,0},{4,0},{0,-4},{0,4}}) do addTreeBlock(tx+offset[1],18,tz+offset[2],"Leaf") end
    end
    local deposits = {
        {Vector3.new(-36, 0, -28), "Stone"}, {Vector3.new(36, 0, -28), "Stone"},
        {Vector3.new(-36, 0, 28), "Dirt"}, {Vector3.new(36, 0, 28), "Dirt"},
        {Vector3.new(0, 0, -60), "Ore"},
    }
    for _, item in ipairs(deposits) do
        local position, kind, caveStone = item[1], item[2], item[3]
        local node = part(dynamic, kind .. "Deposit", Vector3.new(8, 8, 8), position + Vector3.new(0, 4, 0), kind == "Dirt" and colors.dirt or colors.stone, kind == "Dirt" and Enum.Material.Ground or Enum.Material.Slate)
        local capacity = kind == "Ore" and 45 or 90
        node:SetAttribute("ResourceKind", kind)
        node:SetAttribute("Capacity", capacity)
        node:SetAttribute("Remaining", capacity)
        local mark
        if kind == "Ore" then
            mark = part(dynamic, "OreMark", Vector3.new(3, 0.3, 3), position + Vector3.new(0, 8.15, 0), colors.gold)
            mark.CanCollide = false
            mark.CanQuery = false
        end
        local names = {Stone = "КАМЕНЬ · ЛКМ / E", Dirt = "ЗЕМЛЯ · ЛКМ / E", Ore = "РУДА · ЛКМ / E"}
        local tag = label(node, names[kind], colors.gold)
        table.insert(nodes, {part = node, kind = kind, amount = capacity, mark = mark, tag = tag, hiddenOre = caveStone and 3 or nil})
    end
end
local function waitPhase(seconds)
    remaining = seconds
    while remaining > 0 and crystalHealth > 0 and participants() > 0 do
        setState()
        task.wait(1)
        remaining = remaining - 1
    end
end
local function finishMatch(won)
    phase = won and "Victory" or "Defeat"
    setNight(false)
    remaining = Config.ResultTime
    for _, player in ipairs(Players:GetPlayers()) do
        local stats = contributions[player]
        if joined[player] and stats then
            local score = math.floor(stats.damage / 25) + math.min(stats.mined, 50) + math.min(stats.repair, 25) + math.min(stats.defended, 25)
            local reward = math.min(150, (won and 30 or 10) + wave * 5 + math.floor(score / 3))
            if os.clock() - stats.joinedAt < 10 then reward = 0 end
            player:SetAttribute("RoundScore", score)
            player:SetAttribute("RoundReward", reward)
            if reward > 0 then queueAward(player, reward, won) end
        end
    end
    announce(won and "Кристалл выстоял! Победа!" or "Кристалл пал. Попробуйте ещё раз!")
    for _ = Config.ResultTime, 1, -1 do
        setState()
        task.wait(1)
        remaining = remaining - 1
    end
    matchRunning = false
    phase = "Lobby"
    wave, remaining = 0, 0
    for _, player in ipairs(Players:GetPlayers()) do
        joined[player] = nil
        player:SetAttribute("InMatch", false)
        teleport(player, Config.LobbyPosition + Vector3.new(0, 3, 10))
    end
    dynamic:ClearAllChildren()
    setVoxelPreview(false)
    voxelWorld = nil
    bots, enemies, blocks, nodes, siteClaims = {}, {}, {}, {}, {}
    blockCount, spawnQueued = 0, 0
    setState()
end
local function strikeShelters(expectedWave, expectedRound)
    task.wait(5)
    if not matchRunning or phase ~= "Wave" or wave ~= expectedWave or roundNumber ~= expectedRound then return end
    local targets = {}
    for _, block in pairs(blocks) do table.insert(targets, block) end
    table.sort(targets, function(a, b)
        return a.part.Position.Magnitude < b.part.Position.Magnitude
    end)
    if #targets == 0 then
        announce("Артиллерия не нашла построенных убежищ.")
        return
    end
    -- Three distinct strikes, each applying a single bounded radial hit to blocks.
    local points = {}
    for _, block in ipairs(targets) do
        local position = block.part.Position
        local separate = true
        for _, point in ipairs(points) do if (point - position).Magnitude < 12 then separate = false; break end end
        if separate then table.insert(points, position) end
        if #points == 3 then break end
    end
    for _, point in ipairs(points) do
        remote:FireAllClients("Artillery", point)
        local victims = {}
        for _, block in pairs(blocks) do
            if (block.part.Position - point).Magnitude <= 7 then table.insert(victims, block) end
        end
        for _, block in ipairs(victims) do
            if blocks[block.key] then
                block.health = block.health - 80
                block.part:SetAttribute("Health", math.max(0, block.health))
                if block.owner and not block.defenseCredited and contributions[block.owner] then
                    contributions[block.owner].defended = contributions[block.owner].defended + 1
                    block.defenseCredited = true
                end
                if block.health <= 0 then destroyBlock(block, true)
                else recalculateColumn(block.part.Position.X, block.part.Position.Z) end
            end
        end
    end
    setState()
end
local function runMatch()
    roundNumber = roundNumber + 1
    resetRound()
    syncBots()
    phase = "Preparation"
    setNight(false)
    announce("Подготовьте защиту кристалла!")
    waitPhase(Config.PreparationTime)
    local currentWave = 0
    while crystalHealth > 0 and participants() > 0 do
        currentWave = currentWave + 1
        wave = currentWave
        phase = "Wave"
        if dustMatures and wave >= dustMatures then
            updateSurface("Dirt")
            dustMatures = nil
            announce("Пыль превратилась в землю!")
        end
        if Rules.recoveryWave(wave) then
            if voxelWorld then voxelWorld:beginRestore() end
            updateSurface("Dust")
            dustMatures = Rules.dustMaturesAt(wave)
            announce("Поверхность покрылась одним слоем пыли на три волны!")
        end
        if Rules.artilleryWave(wave) then
            announce("Артиллерия атакует убежища через 5 секунд!")
            task.spawn(strikeShelters, wave, roundNumber)
        end
        setNight(true)
        local total = Rules.waveSize(wave, participants(), #bots)
        local spawnInterval = Rules.waveSpawnInterval(wave, total, Config.WaveSpawnInterval)
        spawnQueued = total
        remaining = 0
        if Rules.recoveryWave(wave) then
            announce("Волна " .. wave .. ": пыль и артиллерия! Обстрел через 5 секунд!")
        elseif Rules.artilleryWave(wave) then
            announce("Волна " .. wave .. ": артиллерия атакует убежища через 5 секунд!")
        elseif wave % Config.WaveCount == 0 then
            announce("Приближается страж разлома! Волна " .. wave)
        else
            announce("Волна " .. wave .. " начинается!" .. (surfaceStage == "Dirt" and wave % 20 == 3 and " Пыль стала землёй." or ""))
        end
        local index = 0
        while (spawnQueued > 0 or #enemies > 0) and crystalHealth > 0 and participants() > 0 do
            if spawnQueued > 0 and #enemies < Config.EnemyLimit then
                index = index + 1
                spawnEnemy(index, total)
                spawnQueued = spawnQueued - 1
            end
            setState()
            task.wait(spawnInterval)
        end
        if roundMode == "Classic" and currentWave >= Config.WaveCount then break end
        if crystalHealth > 0 and participants() > 0 then
            phase = "Intermission"
            setNight(false)
            announce("Волна отбита! Пополните ресурсы и укрепите базу.")
            waitPhase(Config.IntermissionTime)
        end
    end
    if participants() == 0 then
        matchRunning = false
        phase, wave, remaining = "Lobby", 0, 0
        setNight(false)
        dynamic:ClearAllChildren()
        setVoxelPreview(false)
        voxelWorld = nil
        bots, enemies, blocks, nodes, siteClaims = {}, {}, {}, {}, {}
        blockCount, spawnQueued = 0, 0
        setState()
        return
    end
    finishMatch(crystalHealth > 0)
end

local function canAct(player, name, delay)
    cooldowns[player] = cooldowns[player] or {}
    local now = os.clock()
    if now < (cooldowns[player][name] or 0) then return false end
    cooldowns[player][name] = now + delay
    return true
end
local function validNumber(n)
    return Rules.isFiniteCoordinate(n)
end
remote.OnServerEvent:Connect(function(player, action, a, b, c, d)
    if type(action) ~= "string" then return end
    if action == "Join" then
        if not canAct(player, "Join", 1) or joined[player] then return end
        if phase == "Victory" or phase == "Defeat" then return end
        if not matchRunning then
            roundMode = a == "Survival" and "Survival" or "Classic"
        end
        joined[player] = true
        player:SetAttribute("InMatch", true)
        player:SetAttribute("RoundScore", 0)
        player:SetAttribute("RoundReward", 0)
        contributions[player] = {damage = 0, mined = 0, repair = 0, defended = 0, joinedAt = os.clock()}
        teleport(player, Config.ArenaSpawn + Vector3.new(math.random(-8, 8), 0, math.random(-5, 5)))
        if not matchRunning then
            matchRunning = true
            task.spawn(runMatch)
        else
            syncBots()
        end
        setState()
        return
    end
    if action == "Leave" then
        if not joined[player] or not canAct(player, "Leave", 1) then return end
        joined[player] = nil
        contributions[player] = nil
        player:SetAttribute("InMatch", false)
        teleport(player, Config.LobbyPosition + Vector3.new(0, 3, 10))
        syncBots()
        setState()
        return
    end
    if action == "Cosmetic" then
        local prices = {Default = 0, Azure = 25, Gold = 60}
        if joined[player] or type(a) ~= "string" or prices[a] == nil or cosmeticBusy[player] then return end
        if not canAct(player, "Cosmetic", 5) then
            remote:FireClient(player, "Notice", "Подождите несколько секунд перед сменой облика.")
            return
        end
        cosmeticBusy[player] = true
        local operationId = game:GetService("HttpService"):GenerateGUID(false)
        local style, price = a, prices[a]
        player:SetAttribute("ProfileStatus", "Сохранение")
        task.spawn(function()
            local saved = false
            for attempt = 1, 3 do
                local ok, result = progress:cosmetic(player.UserId, operationId, style, price)
                if ok then
                    saved = true
                    if playerPresent(player) then
                        publishProfile(player, result)
                        remote:FireClient(player, "Notice", result.owned[style] and "Облик выбран!" or "Недостаточно монет.")
                    end
                    break
                end
                if attempt < 3 then task.wait(attempt * 2) end
            end
            if not saved and playerPresent(player) then
                player:SetAttribute("ProfileStatus", "Магазин недоступен")
                remote:FireClient(player, "Notice", "Не удалось сохранить облик. Попробуйте позже.")
            end
            cosmeticBusy[player] = nil
        end)
        return
    end
    if not joined[player] or (phase ~= "Preparation" and phase ~= "Wave" and phase ~= "Intermission") then return end
    local root = rootOf(player)
    if not root then return end
    if action == "MineVoxel" and canAct(player, "Mine", 0.7) then
        if not validNumber(a) or not validNumber(b) or not validNumber(c) or not VoxelGrid.valid(a, b, c) or not voxelWorld then return end
        local x, y, z = VoxelGrid.center(a, b, c)
        -- The crystal and respawn column are reserved, including underground.
        if (math.abs(x) < 10 and math.abs(z) < 10)
            or (math.abs(x - Config.ArenaSpawn.X) < 8 and math.abs(z - Config.ArenaSpawn.Z) < 8) then return end
        local target = Vector3.new(x, y, z)
        local direction = target - root.Position
        if direction.Magnitude > 16 or direction.Magnitude < 0.01 then return end
        local params = RaycastParams.new()
        params.FilterType = Enum.RaycastFilterType.Exclude
        params.FilterDescendantsInstances = player.Character and {player.Character} or {}
        local hit = Workspace:Raycast(root.Position, direction, params)
        local cx, cz = math.floor(a / VoxelGrid.CHUNK), math.floor(c / VoxelGrid.CHUNK)
        local chunk = voxelWorld.chunks[tostring(cx) .. ":" .. tostring(cz)]
        if not hit or not hit.Instance or hit.Instance.Parent ~= chunk then return end
        local entry = hit.Position + direction.Unit * 0.05
        local hx, hd, hz = VoxelGrid.cellAt(entry.X, entry.Y, entry.Z)
        if hx ~= a or hd ~= b or hz ~= c then return end
        local now = os.clock()
        voxelTokens = math.min(4, voxelTokens + math.max(0, now - voxelLast) * 4)
        voxelLast = now
        if voxelTokens < 1 then return end
        voxelTokens = voxelTokens - 1
        if not voxelWorld:makeRoom(cx, cz) then
            remote:FireClient(player, "Notice", "Слишком много активных участков. Попробуйте позже.")
            return
        end
        local kind = voxelWorld.data:mine(a, b, c)
        voxelWorld:render(cx, cz)
        if kind then
            if b == 0 then
                local supported = blocks[key(x, 2, z)]
                if supported then destroyBlock(supported, true) end
                local tree = trees[key(x, 0, z)]
                if tree then
                    for _, node in ipairs(tree) do
                        if node.amount > 0 then
                            node.amount = 0; node.part:SetAttribute("Remaining", 0)
                            node.part.Transparency = 1; node.part.CanCollide = false; node.part.CanQuery = false
                            remote:FireAllClients("BlockDestroyed", node.part.Position)
                        end
                    end
                end
            end
            local resourceKind = kind == "Top" and "Dirt" or kind
            local amount = 1 + gearMining
            addResource(resourceKind, amount)
            if contributions[player] then contributions[player].mined = contributions[player].mined + amount end
            remote:FireAllClients("MineFX", target, resourceKind)
        end
    elseif action == "Attack" and canAct(player, action, 0.5) then
        local attackerPos = Vector3.new(root.Position.X, 0, root.Position.Z)
        local enemy = nearestEnemy(attackerPos, 14)
        if enemy and (root.Position - (enemy.pos + Vector3.new(0, 3, 0))).Magnitude <= 14 and clearShot(attackerPos, enemy.pos) and visibleToPlayer(player, root.Position, enemy.pos + Vector3.new(0, 3, 0)) then
            local _, damage = Rules.toolPower(toolLevel)
            damageEnemy(enemy, damage + gearAttack + (swordCrafted and 12 or 0) + (research.Combat1 and 5 or 0) + (research.Combat2 and 10 or 0), player)
        elseif canAct(player, "AttackMiss", 1.5) then
            remote:FireClient(player, "Notice", "Нет доступного врага рядом.")
        end
    elseif action == "Mine" and canAct(player, action, 0.7) then
        local chosen, best = nil, 16
        if a ~= nil or b ~= nil or c ~= nil then
            if not validNumber(a) or not validNumber(b) or not validNumber(c) then return end
            local requested = Vector3.new(a, b, c)
            for _, node in ipairs(nodes) do
                local distance = (node.part.Position - root.Position).Magnitude
                if node.amount > 0 and (node.part.Position - requested).Magnitude < 0.1 and distance < best then
                    chosen, best = node, distance
                end
            end
        else
            for _, node in ipairs(nodes) do
                local distance = (node.part.Position - root.Position).Magnitude
                if node.amount > 0 and distance < best then chosen, best = node, distance end
            end
        end
        if chosen and visibleToPlayer(player, root.Position, chosen.part.Position, chosen.part) then
            local yieldPerHit = Rules.toolPower(toolLevel)
            yieldPerHit = yieldPerHit + gearMining + (research.Mining1 and 1 or 0) + (research.Mining2 and 2 or 0)
            local amount = takeFromNode(chosen, yieldPerHit)
            if amount > 0 then remote:FireAllClients("MineFX", chosen.part.Position, chosen.kind) end
            addResource(chosen.kind, amount)
            if contributions[player] then contributions[player].mined = contributions[player].mined + amount end
        else
            remote:FireClient(player, "Notice", "Подойдите ближе к месторождению.")
        end
    elseif action == "Research" and canAct(player, action, 1) then
        local node = type(a) == "string" and Tech.byId[a]
        if not node then return end
        if (root.Position - Vector3.new(0, 0, 0)).Magnitude > 22 then
            remote:FireClient(player, "Notice", "Подойдите к кристаллу для исследований.")
        elseif research[node.id] then
            remote:FireClient(player, "Notice", "Это исследование уже открыто.")
        elseif node.requires and not research[node.requires] then
            remote:FireClient(player, "Notice", "Сначала откройте предыдущее исследование ветки.")
        elseif stone < node.stone or ore < node.ore then
            remote:FireClient(player, "Notice", "Для исследования не хватает камня или руды.")
        else
            stone, ore = stone - node.stone, ore - node.ore
            research[node.id] = true
            announce("Команда открыла исследование: " .. node.name .. "!")
        end
    elseif action == "Craft" and canAct(player, action, 0.3) then
        local recipe = type(a) == "string" and Rules.CraftById[a] or nil
        if not recipe then return end
        if (root.Position - Vector3.new(0, 0, 0)).Magnitude > 22 then
            remote:FireClient(player, "Notice", "Подойдите к кристаллу для крафта.")
        elseif (craftedItems[a] or 0) >= 99 then
            remote:FireClient(player, "Notice", "В инвентаре уже 99 таких предметов.")
        elseif dirt < recipe.dirt or stone < recipe.stone or ore < recipe.ore or wood < recipe.wood then
            remote:FireClient(player, "Notice", "Не хватает ресурсов для крафта.")
        else
            dirt, stone, ore, wood = dirt-recipe.dirt, stone-recipe.stone, ore-recipe.ore, wood-recipe.wood
            craftedItems[a] = (craftedItems[a] or 0) + 1
            inventoryDirty = true
            remote:FireClient(player, "Notice", "Создан: " .. recipe.name)
        end
    elseif action == "UseCraft" and canAct(player, action, 0.6) then
        local recipe = type(a)=="string" and Rules.CraftById[a] or nil
        if not recipe or not recipe.effect or (craftedItems[a] or 0)<1 then return end
        local used=false
        if recipe.effect=="Mining" and recipe.value>gearMining then
            gearMining=recipe.value; used=true
        elseif recipe.effect=="Attack" and recipe.value>gearAttack then
            gearAttack=recipe.value; used=true
        elseif recipe.effect=="Armor" and recipe.value>gearArmor then
            gearArmor=recipe.value; used=true
        elseif recipe.effect=="Heal" then
            local humanoid=player.Character and player.Character:FindFirstChildOfClass("Humanoid")
            if humanoid and humanoid.Health>0 and humanoid.Health<humanoid.MaxHealth then
                humanoid.Health=math.min(humanoid.MaxHealth,humanoid.Health+recipe.value); used=true
            end
        elseif recipe.effect=="Crystal" and (root.Position-Vector3.new(0,0,0)).Magnitude<=22 and crystalHealth<crystalMax then
            crystalHealth=math.min(crystalMax,crystalHealth+recipe.value); used=true
        elseif recipe.effect=="Charge" then
            local origin=Vector3.new(root.Position.X,0,root.Position.Z)
            local enemy=nearestEnemy(origin,18)
            if enemy and clearShot(origin,enemy.pos) and visibleToPlayer(player,root.Position,enemy.pos+Vector3.new(0,3,0)) then
                damageEnemy(enemy,recipe.value,player); used=true
            end
        end
        if used then
            craftedItems[a]=craftedItems[a]-1; inventoryDirty=true
            remote:FireClient(player,"Notice","Использован предмет: "..recipe.name)
        else
            remote:FireClient(player,"Notice","Сейчас предмет неприменим: проверьте цель, здоровье или уровень экипировки.")
        end
    elseif action == "Workshop" and canAct(player, action, 1) then
        if (root.Position - Vector3.new(0, 0, 0)).Magnitude > 22 then
            remote:FireClient(player, "Notice", "Подойдите к кристаллу для работы мастерской.")
        elseif a == "Crystal" then
            local stoneCost, oreCost = Rules.crystalUpgradeCost(crystalLevel)
            if crystalLevel >= 3 then remote:FireClient(player, "Notice", "Кристалл уже улучшен до максимума.")
            elseif stone < stoneCost or ore < oreCost then remote:FireClient(player, "Notice", "Недостаточно камня или руды.")
            else
                stone, ore = stone - stoneCost, ore - oreCost
                crystalLevel = crystalLevel + 1
                crystalMax = crystalMax + 150
                crystalHealth = math.min(crystalMax, crystalHealth + 150)
                announce("Команда усилила кристалл!")
            end
        elseif a == "Tools" then
            local stoneCost, oreCost = Rules.toolUpgradeCost(toolLevel)
            if toolLevel >= 3 then remote:FireClient(player, "Notice", "Инструменты уже улучшены до максимума.")
            elseif stone < stoneCost or ore < oreCost then remote:FireClient(player, "Notice", "Недостаточно камня или руды.")
            else
                stone, ore = stone - stoneCost, ore - oreCost
                toolLevel = toolLevel + 1
                announce("Команда улучшила инструменты!")
            end
        elseif a == "Sword" or a == "Armor" then
            local recipe = Rules.Recipes[a]
            local owned = a == "Sword" and swordCrafted or a == "Armor" and armorCrafted
            if owned then remote:FireClient(player, "Notice", "Этот предмет уже создан для команды.")
            elseif stone < recipe.stone or ore < recipe.ore then remote:FireClient(player, "Notice", "Недостаточно камня или руды.")
            else
                stone, ore = stone - recipe.stone, ore - recipe.ore
                if a == "Sword" then swordCrafted = true else armorCrafted = true end
                announce(a == "Sword" and "Создан рудный меч: +12 урона команде!" or "Создана рудная броня: урон игрокам снижен на 25%!")
            end
        elseif a == "Healer" then
            if healer then remote:FireClient(player, "Notice", "Лечебный маяк уже построен.")
            elseif stone < 10 or ore < 3 then remote:FireClient(player, "Notice", "Для маяка нужно 10 камня и 3 руды.")
            else
                stone, ore = stone - 10, ore - 3
                healer = part(dynamic, "HealingBeacon", Vector3.new(4, 6, 4), Vector3.new(-12, 3, 0), colors.cyan, Enum.Material.Neon)
                healer.CanCollide = false
                label(healer, "ЛЕЧЕБНЫЙ МАЯК", colors.cyan, 160)
                announce("Лечебный маяк готов!")
            end
        end
    elseif action == "Repair" and canAct(player, action, 0.7) then
        local chosen, best = nil, 14
        for _, block in pairs(blocks) do
            local distance = (block.part.Position - root.Position).Magnitude
            if block.health < block.maxHealth and distance < best then chosen, best = block, distance end
        end
        if chosen and visibleToPlayer(player, root.Position, chosen.part.Position, chosen.part) and repairBlock(chosen) then
            if contributions[player] then contributions[player].repair = contributions[player].repair + 1 end
        else
            remote:FireClient(player, "Notice", "Рядом нет повреждённого блока или ресурсов для ремонта.")
        end
    elseif action == "Place" and canAct(player, action, 0.15) then
        if type(a) ~= "string" or not blockSpecs[a] or not validNumber(b) or not validNumber(c) or not validNumber(d) then return end
        local x, y, z = grid(b), grid(c - 2) + 2, grid(d)
        local position = Vector3.new(x, y, z)
        if (root.Position - position).Magnitude > Config.MaxActionDistance or not visibleToPlayer(player, root.Position, position) then return end
        if not placeBlock(a, x, y, z, player) then remote:FireClient(player, "Notice", "Здесь нельзя строить или не хватает ресурсов.") end
    elseif action == "Remove" and canAct(player, action, 0.3) then
        if not validNumber(a) or not validNumber(b) or not validNumber(c) then return end
        local x, y, z = grid(a), grid(b - 2) + 2, grid(c)
        local block = blocks[key(x, y, z)]
        if not block or (root.Position - block.part.Position).Magnitude > Config.MaxActionDistance then return end
        if not visibleToPlayer(player, root.Position, block.part.Position, block.part) then return end
        if block.owner and block.owner ~= player and playerPresent(block.owner) and joined[block.owner] then
            remote:FireClient(player, "Notice", "Этот блок может убрать его владелец.")
            return
        end
        if blocks[key(x, y + Config.Grid, z)] then
            remote:FireClient(player, "Notice", "Сначала уберите блок сверху.")
            return
        end
        local spec = blockSpecs[block.kind]
        if block.health == block.maxHealth and not block.defenseCredited then
            if spec.crafted then
                craftedItems[block.kind] = math.min(99, (craftedItems[block.kind] or 0) + 1)
                inventoryDirty = true
            else
                addResource("Dirt", spec.dirt)
                addResource("Stone", spec.stone)
                addResource("Ore", spec.ore)
            end
        end
        destroyBlock(block, true)
    end
    setState()
end)

local initializedPlayers = {}
local function setupPlayer(player)
    if initializedPlayers[player] then return end
    initializedPlayers[player] = true
    player:SetAttribute("InMatch", false)
    player:SetAttribute("ProfileStatus", "Загрузка")
    player:SetAttribute("PendingAwards", 0)
    task.spawn(loadProfile, player)
    task.spawn(function()
        while playerPresent(player) do
            task.wait(60)
            if playerPresent(player) then loadProfile(player) end
        end
    end)
    local function onCharacter(character)
        character:WaitForChild("HumanoidRootPart", 10)
        -- Use the game's own simple block palette, not the player's Roblox avatar.
        local head = character:FindFirstChild("Head")
        if head and head:IsA("BasePart") then
            for _, child in ipairs(head:GetChildren()) do
                if child:IsA("SpecialMesh") or (child:IsA("Decal") and child.Name == "face") then child:Destroy() end
            end
            head.Size = Vector3.new(1.6, 1.6, 1.6)
            humanFace(head)
        end
        local bodyColors = character:FindFirstChildOfClass("BodyColors") or Instance.new("BodyColors")
        bodyColors.HeadColor3 = Color3.fromRGB(216, 178, 139)
        bodyColors.LeftArmColor3 = bodyColors.HeadColor3
        bodyColors.RightArmColor3 = bodyColors.HeadColor3
        bodyColors.TorsoColor3 = Color3.fromRGB(64, 143, 130)
        bodyColors.LeftLegColor3 = Color3.fromRGB(60, 77, 113)
        bodyColors.RightLegColor3 = bodyColors.LeftLegColor3
        bodyColors.Parent = character
        applyCosmetic(player, player:GetAttribute("Cosmetic") or "Default")
        task.wait(0.1)
        if player.Character ~= character then return end
        if joined[player] and matchRunning then
            teleport(player, Config.ArenaSpawn)
        else
            teleport(player, Config.LobbyPosition + Vector3.new(0, 3, 10))
        end
    end
    player.CharacterAdded:Connect(onCharacter)
    if player.Character then task.spawn(onCharacter, player.Character) end
end
Players.PlayerAdded:Connect(setupPlayer)
for _, player in ipairs(Players:GetPlayers()) do task.spawn(setupPlayer, player) end
Players.PlayerRemoving:Connect(function(player)
    joined[player] = nil
    cooldowns[player] = nil
    contributions[player] = nil
    profileRevisions[player] = nil
    initializedPlayers[player] = nil
    task.defer(function() syncBots(); setState() end)
end)

-- Bounded, collision-aware local steering. No expensive global path searches.
local function hasSurface(pos)
    return GridNav.surfaceOpen(pos.X,pos.Z,voxelWorld and voxelWorld.data or nil,VoxelGrid)
end
local function openForBot(pos)
    if math.abs(pos.X) > Config.ArenaHalfSize - 4 or math.abs(pos.Z) > Config.ArenaHalfSize - 4 then return false end
    if not hasSurface(pos) then return false end
    if blocks[key(grid(pos.X), 2, grid(pos.Z))] then return false end
    for _, node in ipairs(nodes) do
        if node.amount > 0 and math.abs(node.part.Position.X - pos.X) < 5 and math.abs(node.part.Position.Z - pos.Z) < 5 then return false end
    end
    if math.abs(math.abs(pos.X) - 18) < 3.5 and math.abs(math.abs(pos.Z) - 18) < 3.5 then return false end
    return true
end
-- At most 80 grid expansions per simulation tick, shared by all bots.
local navQueue = {}
local function processNavigation()
    local request = table.remove(navQueue, 1)
    if not request or request.bot.navSearch ~= request or request.bot.model.Parent ~= dynamic then return end
    local status, path = request.search:step(80)
    if status == "searching" then
        table.insert(navQueue, request)
    else
        request.bot.navSearch = nil
        if status == "found" and #path > 0 then
            request.bot.navRoute = path
            request.bot.navIndex = 1
        else
            request.bot.navRetryAt = os.clock() + 3
        end
    end
end
local function moveBotToward(bot, target, stopDistance, step)
    local delta = target - bot.pos
    local distanceToGoal = delta.Magnitude
    local now = os.clock()
    if distanceToGoal <= stopDistance then
        bot.navRoute, bot.navSearch = nil, nil
        return true
    end
    if not bot.navTarget or (bot.navTarget - target).Magnitude > 8 or bot.navStop ~= stopDistance then
        bot.navTarget, bot.navStop = target, stopDistance
        bot.navSearch, bot.navRoute = nil, nil
        bot.navBest, bot.navProgressAt = distanceToGoal, now
    elseif distanceToGoal < (bot.navBest or math.huge) - 1 then
        bot.navBest, bot.navProgressAt = distanceToGoal, now
    end
    if bot.navRoute then
        local point = bot.navRoute[bot.navIndex]
        if not point then
            bot.navRoute = nil
            bot.navBest, bot.navProgressAt = distanceToGoal, now
        else
            local waypoint = Vector3.new(point.x * Config.Grid, 0, point.z * Config.Grid)
            local travel = waypoint - bot.pos
            if travel.Magnitude < 0.3 then
                bot.navIndex = bot.navIndex + 1
            else
                local candidate = bot.pos + travel.Unit * math.min(6 * step, travel.Magnitude)
                if openForBot(candidate) then bot.pos = candidate
                else bot.navRoute = nil; bot.navRetryAt = now + 0.5 end
            end
            return false
        end
    end
    if bot.navSearch then return false end
    if now - (bot.navProgressAt or now) > 2 and now >= (bot.navRetryAt or 0) and #navQueue < 16 then
        local request = {bot = bot}
        request.search = GridNav.new(
            math.floor(bot.pos.X / Config.Grid + 0.5), math.floor(bot.pos.Z / Config.Grid + 0.5),
            target.X / Config.Grid, target.Z / Config.Grid, stopDistance / Config.Grid,
            function(x, z) return openForBot(Vector3.new(x * Config.Grid, 0, z * Config.Grid)) end
        )
        bot.navSearch = request
        table.insert(navQueue, request)
        return false
    end
    local direction = delta.Unit
    local distance = math.min(6 * step, distanceToGoal - stopDistance)
    for _, angle in ipairs({0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1}) do
        local cs, sn = math.cos(angle), math.sin(angle)
        local candidate = bot.pos + Vector3.new(direction.X * cs - direction.Z * sn, 0, direction.X * sn + direction.Z * cs) * distance
        if openForBot(candidate) then bot.pos = candidate; break end
    end
    return false
end

local buildSites = {}
for _, n in ipairs({-12, -8, -4, 0, 4, 8, 12}) do
    table.insert(buildSites, Vector3.new(n, 2, -28))
    table.insert(buildSites, Vector3.new(-28, 2, n))
    table.insert(buildSites, Vector3.new(28, 2, n))
end
local function setBotVisible(bot, visible)
    for _, child in ipairs(bot.model:GetChildren()) do
        if child:IsA("BasePart") then
            child.Transparency = visible and 0 or 1
            for _, adornment in ipairs(child:GetChildren()) do
                if adornment:IsA("BillboardGui") or adornment:IsA("SurfaceGui") then adornment.Enabled = visible end
            end
        end
    end
end
local function refreshBotLabel(bot)
    bot.tagLabel.Text = bot.role .. " · БОТ · " .. math.ceil(bot.health)
end
local function hurtBot(bot, damage, now)
    if bot.deadUntil then return end
    bot.health = math.max(0, bot.health - damage)
    refreshBotLabel(bot)
    if bot.health <= 0 then
        releaseBotTask(bot)
        bot.deadUntil = now + 12
        bot.retreating = false
        setBotVisible(bot, false)
    end
end
local function doBotWork(bot, now, step)
    if bot.retireAt then return end
    if bot.taskUntil and now >= bot.taskUntil then
        if bot.node and bot.node.claim == bot then bot.node.claim = nil end
        releaseBotSite(bot)
        bot.node, bot.targetBlock, bot.taskUntil = nil, nil, nil
        bot.nextTask = now + 2
    end
    if bot.role == "ДОБЫТЧИК" then
        if bot.carriedAmount > 0 then
            local target = Vector3.new(0, 0, 0)
            if moveBotToward(bot, target, 10, step) then
                addResource(bot.carriedKind, bot.carriedAmount)
                bot.carriedAmount = 0
            end
        else
            if not bot.node and now >= bot.nextTask then
                for _, node in ipairs(nodes) do
                    if node.amount > 0 and node.kind ~= "Leaf" and node.part.Name ~= "MobGateBlock" and node.part.Position.Y > -10 and not node.claim then bot.node = node; node.claim = bot; bot.taskUntil = now + 30; break end
                end
                bot.nextTask = now + 2
            end
            if bot.node then
                local node = bot.node
                local p = node.part.Position
                if moveBotToward(bot, Vector3.new(p.X, 0, p.Z), 9, step) and now >= bot.nextTask then
                    bot.carriedKind = node.kind
                    bot.carriedAmount = takeFromNode(node, 6)
                    if bot.carriedAmount > 0 then
                        swing(bot.model)
                        remote:FireAllClients("MineFX", node.part.Position, node.kind)
                    end
                    node.claim, bot.node, bot.taskUntil = nil, nil, nil
                    bot.nextTask = now + 3
                end
            end
        end
    elseif bot.role == "СТРОИТЕЛЬ" then
        if not bot.site and now >= bot.nextTask then
            for _, site in ipairs(buildSites) do
                local siteKey = key(site.X, site.Y, site.Z)
                if not siteClaims[siteKey] and canPlace("Stone", site.X, site.Y, site.Z) then
                    bot.site, bot.taskUntil, siteClaims[siteKey] = site, now + 30, bot
                    break
                end
            end
            bot.nextTask = now + 2
        end
        if bot.site then
            local site = bot.site
            if blocks[key(site.X, site.Y, site.Z)] then releaseBotSite(bot); bot.taskUntil = nil
            elseif moveBotToward(bot, Vector3.new(site.X, 0, site.Z), 6, step) and now >= bot.nextTask then
                if placeBlock("Stone", site.X, site.Y, site.Z) then swing(bot.model) end
                releaseBotSite(bot)
                bot.taskUntil = nil
                bot.nextTask = now + 3
            end
        end
    elseif bot.role == "РЕМОНТНИК" then
        if not bot.targetBlock and now >= bot.nextTask then
            local best = math.huge
            for _, block in pairs(blocks) do
                local pos = block.part.Position
                local distanceFromCrystal = pos.X * pos.X + pos.Z * pos.Z
                if block.health < block.maxHealth and distanceFromCrystal < best then bot.targetBlock, best, bot.taskUntil = block, distanceFromCrystal, now + 30 end
            end
            bot.nextTask = now + 2
        end
        local block = bot.targetBlock
        if block then
            if not blocks[block.key] or block.health >= block.maxHealth then bot.targetBlock = nil
            else
                local pos = block.part.Position
                if moveBotToward(bot, Vector3.new(pos.X, 0, pos.Z), 7, step) and now >= bot.nextTask then
                    if repairBlock(block) then swing(bot.model) end
                    bot.targetBlock = nil
                    bot.nextTask = now + 2
                end
            end
        end
    end
end
-- Area damage is computed on the server; no Roblox Explosion physics or client damage.
local function damageStructure(block, damage)
    if not block or not blocks[block.key] then return end
    block.health = block.health - damage
    block.part:SetAttribute("Health", math.max(0, block.health))
    if block.owner and not block.defenseCredited and contributions[block.owner] then
        contributions[block.owner].defended = contributions[block.owner].defended + 1
        block.defenseCredited = true
    end
    if block.health <= 0 then destroyBlock(block, true)
    else recalculateColumn(block.part.Position.X, block.part.Position.Z) end
end
local function damageArea(position, radius, damage, now, hitCrystal)
    local victims = {}
    for _, block in pairs(blocks) do
        if (block.part.Position - position).Magnitude <= radius then table.insert(victims, block) end
    end
    for _, block in ipairs(victims) do damageStructure(block, damage) end
    for _, player in ipairs(Players:GetPlayers()) do
        local root = joined[player] and rootOf(player)
        if root and (root.Position - position).Magnitude <= radius and visibleToPlayer(player, position, root.Position) then
            local human = player.Character:FindFirstChildOfClass("Humanoid")
            if human then human:TakeDamage(Rules.playerDamage(damage,armorCrafted,gearArmor)) end
        end
    end
    for _, bot in ipairs(bots) do
        if not bot.deadUntil and (bot.pos + Vector3.new(0, 3, 0) - position).Magnitude <= radius then hurtBot(bot, damage, now) end
    end
    if hitCrystal and (Vector3.new(0, 4, 0) - position).Magnitude <= radius then
        crystalHealth = math.max(0, crystalHealth - damage)
    end
end
local function nearestTarget(origin, radius)
    local targetPlayer, targetBot, targetPosition, best = nil, nil, nil, radius
    for _, player in ipairs(Players:GetPlayers()) do
        local root = joined[player] and rootOf(player)
        if root then
            local distance = (root.Position - origin).Magnitude
            if distance < best and visibleToPlayer(player, origin, root.Position) then
                targetPlayer, targetBot, targetPosition, best = player, nil, root.Position, distance
            end
        end
    end
    for _, bot in ipairs(bots) do
        local position = bot.pos + Vector3.new(0, 3, 0)
        local distance = (position - origin).Magnitude
        if not bot.deadUntil and distance < best and clearShot(Vector3.new(origin.X, 0, origin.Z), bot.pos) then
            targetPlayer, targetBot, targetPosition, best = nil, bot, position, distance
        end
    end
    return targetPlayer, targetBot, targetPosition
end
-- One bounded simulation loop for all NPCs; no per-NPC scripts or pathfinding storms.
local accumulator = 0
local botSync = 0
local voxelSync = 0
local restoreSync = 0
RunService.Heartbeat:Connect(function(dt)
    if not matchRunning or (phase ~= "Preparation" and phase ~= "Wave" and phase ~= "Intermission") then return end
    accumulator = accumulator + math.min(dt, 0.5)
    botSync = botSync + dt
    voxelSync = voxelSync + dt
    restoreSync = restoreSync + dt
    if voxelSync >= 0.25 and voxelWorld then
        voxelSync = 0
        voxelWorld:prefetch()
    end
    if restoreSync >= 1 and voxelWorld then
        restoreSync = 0
        voxelWorld:stepRestore()
    end
    if botSync >= 3 then botSync = 0; syncBots() end
    if accumulator < 0.2 then return end
    local step = math.min(accumulator, 0.4)
    accumulator = 0
    local now = os.clock()
    processNavigation()
    if healer and now >= nextHeal then
        nextHeal = now + 3
        for _, player in ipairs(Players:GetPlayers()) do
            local root = joined[player] and rootOf(player)
            if root and (root.Position - healer.Position).Magnitude <= 24 then
                local human = player.Character:FindFirstChildOfClass("Humanoid")
                if human then human.Health = math.min(human.MaxHealth, human.Health + 8) end
            end
        end
        for _, bot in ipairs(bots) do
            if not bot.deadUntil and (bot.pos - Vector3.new(-12, 0, 0)).Magnitude <= 24 then
                bot.health = math.min(100, bot.health + 8)
                refreshBotLabel(bot)
            end
        end
    end
    for _, bot in ipairs(bots) do
        if bot.deadUntil and now >= bot.deadUntil then
            bot.deadUntil = nil
            bot.health = 100
            refreshBotLabel(bot)
            bot.pos = Vector3.new(math.cos(bot.angle) * 8, 0, math.sin(bot.angle) * 8)
            bot.navTarget, bot.navSearch, bot.navRoute = nil, nil, nil
            setBotVisible(bot, true)
        end
        if not bot.deadUntil then
            if bot.health <= 30 and not bot.retreating then
                releaseBotTask(bot)
                bot.retreating = true
            elseif bot.health >= 55 then
                bot.retreating = false
            end
            if bot.retreating then
                local home = Vector3.new(0, 0, 0)
                moveBotToward(bot, home, 11, step)
                moveModel(bot.model, bot.pos, home)
                if bot.pos.Magnitude <= 13 and now >= bot.nextRest then
                    bot.health = math.min(100, bot.health + 5)
                    refreshBotLabel(bot)
                    bot.nextRest = now + 3
                end
            else
                local enemy = nearestEnemy(bot.pos, 40)
                if enemy then
                    if bot.node and bot.node.claim == bot then bot.node.claim = nil; bot.node = nil; bot.taskUntil = nil end
                    local range = clearShot(bot.pos, enemy.pos) and 18 or 5
                    moveBotToward(bot, enemy.pos, range, step)
                    moveModel(bot.model, bot.pos, enemy.pos)
                    if (enemy.pos - bot.pos).Magnitude < 30 and now >= bot.nextAttack and clearShot(bot.pos, enemy.pos) then
                        swing(bot.model)
                        damageEnemy(enemy, 12)
                        bot.nextAttack = now + 1.5
                    end
                else
                    if phase ~= "Wave" or bot.role == "РЕМОНТНИК" then doBotWork(bot, now, step) end
                    moveModel(bot.model, bot.pos, Vector3.new(0, 0, 0))
                end
            end
        end
    end
    for i = #enemies, 1, -1 do
        local enemy = enemies[i]
        if enemy.dead then
            table.remove(enemies, i)
        else
            local toward = Vector3.new(-enemy.pos.X, 0, -enemy.pos.Z)
            local distance = toward.Magnitude
            local origin = enemy.pos + Vector3.new(0, 3, 0)
            local nextPos = enemy.pos
            if distance > 5 then nextPos = enemy.pos + toward.Unit * math.min(enemy.speed * step, distance - 5) end
            local obstruction = blocks[key(grid(nextPos.X), 2, grid(nextPos.Z))]
            local hole = not hasSurface(nextPos)
            if (hole or (obstruction and enemy.awareness > 0)) and distance > 5 then
                -- Later waves probe a short, fixed set of flank paths instead of
                -- always attacking the first obstacle. No unbounded pathfinding.
                local forward = toward.Unit
                local scout = enemy.awareness == 2 and 8 or 4
                for _, turn in ipairs({enemy.flank, -enemy.flank}) do
                    local side = Vector3.new(-forward.Z * turn, 0, forward.X * turn)
                    local probe = enemy.pos + side * scout
                    local candidate = enemy.pos + side * math.min(enemy.speed * step, scout)
                    if not blocks[key(grid(probe.X), 2, grid(probe.Z))]
                        and not blocks[key(grid(candidate.X), 2, grid(candidate.Z))]
                        and hasSurface(probe) and hasSurface(candidate) then
                        nextPos = candidate
                        obstruction = nil
                        hole = false
                        break
                    end
                end
                if hole then nextPos=enemy.pos end
            end
            local closePlayer, closeBot = nearestTarget(origin, 6)
            if enemy.kind == "Creeper" and not enemy.fuseUntil and (obstruction or distance < 8 or closePlayer or closeBot) then
                enemy.fuseUntil = now + 1.5
                enemy.model:SetAttribute("Fusing", true)
                remote:FireAllClients("CreeperFuse", origin)
            end
            if enemy.fuseUntil and now >= enemy.fuseUntil then
                remote:FireAllClients("CreeperBlast", origin)
                damageArea(origin, 9, 60, now, true)
                damageEnemy(enemy, enemy.health)
            else
                local rangedPlayer, rangedBot, rangedPosition
                if enemy.kind == "Skeleton" then rangedPlayer, rangedBot, rangedPosition = nearestTarget(origin, 30) end
                if not enemy.fuseUntil and not rangedPosition then
                    if obstruction then
                        if now >= enemy.nextAttack then
                            swing(enemy.model)
                            remote:FireAllClients("BlockHit", obstruction.part.Position)
                            damageStructure(obstruction, enemy.damage)
                            enemy.nextAttack = now + 1
                        end
                    elseif distance > 5 then
                        enemy.pos = nextPos
                    elseif now >= enemy.nextAttack then
                        swing(enemy.model)
                        crystalHealth = math.max(0, crystalHealth - enemy.damage)
                        remote:FireAllClients("CrystalHit", Vector3.new(0, 6, 0))
                        enemy.nextAttack = now + 1
                    end
                end
                local facing = rangedPosition or Vector3.new(0, enemy.pos.Y, 0)
                moveModel(enemy.model, enemy.pos, facing)
                if rangedPosition and now >= (enemy.nextRanged or 0) then
                    enemy.nextRanged = now + 2.2
                    swing(enemy.model)
                    remote:FireAllClients("Arrow", origin, rangedPosition)
                    if rangedPlayer then
                        local humanoid = rangedPlayer.Character:FindFirstChildOfClass("Humanoid")
                        if humanoid then humanoid:TakeDamage(Rules.playerDamage(enemy.damage,armorCrafted,gearArmor)) end
                    elseif rangedBot then hurtBot(rangedBot, enemy.damage, now) end
                end
                if enemy.kind == "Boss" and distance < 24 and now >= (enemy.nextPulse or 0) then
                    enemy.nextPulse = now + 8
                    remote:FireAllClients("BossPulse", enemy.pos)
                    damageArea(origin, 12, 20, now, false)
                end
                if enemy.kind ~= "Creeper" and enemy.kind ~= "Skeleton" and now >= (enemy.nextPlayerAttack or 0) then
                    local target, targetBot = nearestTarget(origin, 5)
                    if target then
                        swing(enemy.model)
                        local humanoid = target.Character:FindFirstChildOfClass("Humanoid")
                        if humanoid then humanoid:TakeDamage(Rules.playerDamage(enemy.damage,armorCrafted,gearArmor)) end
                        enemy.nextPlayerAttack = now + 1.5
                    elseif targetBot then
                        swing(enemy.model)
                        hurtBot(targetBot, enemy.damage, now)
                        enemy.nextPlayerAttack = now + 1.5
                    end
                end
            end
        end
    end
    setState()
end)
setState()
state:SetAttribute("ServerReady", true)
print("[Кубический рубеж] Сервер: лобби готово.")
