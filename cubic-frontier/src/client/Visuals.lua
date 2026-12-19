-- Client-only presentation. Neither poses nor particles affect server simulation.
local Workspace = game:GetService("Workspace")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local VisualMath = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("VisualMath"))
local PixelTiles = require(script.Parent:WaitForChild("PixelTiles"))

local Visuals = {}
local effects = {
    Hit = {color = Color3.fromRGB(255, 210, 110), count = 5, life = 0.55},
    BlockHit = {color = Color3.fromRGB(199, 185, 160), count = 4, life = 0.55},
    BlockDestroyed = {color = Color3.fromRGB(166, 143, 113), count = 9, life = 0.8},
    BuildFX = {color = Color3.fromRGB(112, 232, 205), count = 5, life = 0.55},
    MineFX = {color = Color3.fromRGB(210, 188, 141), count = 6, life = 0.65},
    RepairFX = {color = Color3.fromRGB(139, 235, 154), count = 6, life = 0.65},
    CrystalHit = {color = Color3.fromRGB(255, 115, 118), count = 7, life = 0.65},
    EnemyDeath = {color = Color3.fromRGB(200, 121, 104), count = 10, life = 0.8},
    CreeperFuse = {color = Color3.fromRGB(158, 225, 85), count = 6, life = 0.7},
    CreeperBlast = {color = Color3.fromRGB(243, 180, 83), count = 14, life = 1},
    Artillery = {color = Color3.fromRGB(245, 144, 76), count = 14, life = 1},
    Arrow = {color = Color3.fromRGB(225, 220, 202), count = 4, life = 0.4},
    BossPulse = {color = Color3.fromRGB(205, 124, 245), count = 14, life = 1},
}
local resourceColors = {
    Dirt = Color3.fromRGB(161, 113, 72), Stone = Color3.fromRGB(179, 190, 188),
    Ore = Color3.fromRGB(104, 226, 219), Reinforced = Color3.fromRGB(125, 162, 177),
}

function Visuals.start(player, quality)
    local controller = {}
    local pixelTiles = PixelTiles.new()
    local tracked, round, added, removed = {}, nil, nil, nil
    local fxFolder = Instance.new("Folder")
    fxFolder.Name = "CubicLocalEffects"
    fxFolder.Parent = Workspace
    local light, lightCrystal
    local tokens, lastBudget = 12, os.clock()

    local function watchModel(model)
        if model:IsA("Model") and (model.Name == "AllyBot" or model.Name == "Enemy") then
            tracked[model] = {lastSwing = model:GetAttribute("Swing") or 0, move = 0, lastMove = 0}
        end
    end
    local function bindRound(nextRound)
        if added then added:Disconnect() end
        if removed then removed:Disconnect() end
        if light then light:Destroy(); light = nil; lightCrystal = nil end
        tracked = {}
        round = nextRound
        if not round then return end
        added = round.ChildAdded:Connect(watchModel)
        removed = round.ChildRemoved:Connect(function(child) tracked[child] = nil end)
        for _, child in ipairs(round:GetChildren()) do watchModel(child) end
    end
    local function limb(body, part, x, pivotY, length, scale, angle)
        if not part then return end
        part.CFrame = body.CFrame * CFrame.new(x * scale, pivotY * scale, 0)
            * CFrame.Angles(angle, 0, 0) * CFrame.new(0, -length * scale / 2, 0)
    end
    local function animate(model, record, now, dt, camera)
        local body = model:FindFirstChild("Body")
        if not body or not body:IsA("BasePart") then return end
        if not camera or (body.Position - camera.CFrame.Position).Magnitude > 150 then
            record.previous = nil
            return
        end
        local position = body.Position
        if record.previous then
            local dx, dz = position.X - record.previous.X, position.Z - record.previous.Z
            if dx * dx + dz * dz > 0.0025 then record.lastMove = now end
        end
        record.previous = position
        record.phaseOffset = record.phaseOffset or (position.X * 0.09 + position.Z * 0.03)
        local moving = now - record.lastMove < 0.32 and 1 or 0
        record.move = record.move + (moving - record.move) * (1 - math.exp(-dt * 10))
        local swing = model:GetAttribute("Swing") or 0
        if swing ~= record.lastSwing then record.lastSwing, record.swingStart = swing, now end
        local progress = record.swingStart and (now - record.swingStart) / 0.45 or -1
        local leftLeg, rightLeg, leftArm, rightArm = VisualMath.pose(now * 8 + record.phaseOffset, record.move, progress)
        local scale = model:GetAttribute("VisualScale") or 1
        limb(body, model:FindFirstChild("LeftLeg"), -0.5, -1, 2, scale, leftLeg)
        limb(body, model:FindFirstChild("RightLeg"), 0.5, -1, 2, scale, rightLeg)
        limb(body, model:FindFirstChild("LeftArm"), -1.5, 1, 2, scale, leftArm)
        limb(body, model:FindFirstChild("RightArm"), 1.5, 1, 2, scale, rightArm)
        local head = model:FindFirstChild("Head")
        if head then
            head.CFrame = body.CFrame * CFrame.new(0, 2 * scale, 0)
                * CFrame.Angles(0, 0, math.sin(now * 1.6 + record.phaseOffset) * 0.025)
        end
    end
    local clock, discover = 0, 0
    RunService.RenderStepped:Connect(function(dt)
        discover = discover + dt
        if discover >= 0.5 then
            discover = 0
            local world = Workspace:FindFirstChild("CubicFrontierWorld")
            local current = world and world:FindFirstChild("Round")
            if current ~= round then bindRound(current) end
            if pixelTiles.available then
                local characters = {}
                local camera = Workspace.CurrentCamera
                for _, other in ipairs(Players:GetPlayers()) do
                    local character = other.Character
                    if character then
                        local head = other == player and character:FindFirstChild("Head")
                        -- Don't draw the local rig around the camera in first person.
                        if other ~= player or (camera and head and head:IsA("BasePart")
                            and (camera.CFrame.Position - head.Position).Magnitude > 4) then
                            characters[#characters + 1] = character
                        end
                    end
                end
                pixelTiles:update(round, Workspace.CurrentCamera, world and world:FindFirstChild("Scenery"), characters)
            end
            local crystal = round and round:FindFirstChild("Crystal")
            if crystal ~= lightCrystal then
                if light then light:Destroy(); light = nil end
                lightCrystal = crystal
                if crystal and crystal:IsA("BasePart") then
                    light = Instance.new("PointLight")
                    light.Color = Color3.fromRGB(100, 231, 220)
                    light.Range = 20
                    light.Parent = crystal
                end
            end
        end
        clock = clock + dt
        if clock < 1 / 20 then return end
        local elapsed = math.min(clock, 0.2)
        clock = 0
        local now = os.clock()
        if light then
            light.Enabled = quality() > 0 and player:GetAttribute("InMatch") == true
            light.Brightness = 1.2 + 0.4 * math.sin(now * 2)
        end
        if not player:GetAttribute("InMatch") then return end
        local camera = Workspace.CurrentCamera
        for model, record in pairs(tracked) do
            if model.Parent == round then animate(model, record, now, elapsed, camera) else tracked[model] = nil end
        end
    end)

    function controller.play(action, position, detail)
        local spec, level = effects[action], quality()
        if not spec or level == 0 or not player:GetAttribute("InMatch") then return end
        local camera = Workspace.CurrentCamera
        if not camera or (camera.CFrame.Position - position).Magnitude > 150 then return end
        local now = os.clock()
        local rate = level == 2 and 16 or 8
        tokens = math.min(rate, tokens + (now - lastBudget) * rate)
        lastBudget = now
        if tokens < 1 then return end
        tokens = tokens - 1
        local color = resourceColors[detail] or spec.color
        local anchor = Instance.new("Part")
        anchor.Name = "EffectAnchor"
        anchor.Anchored, anchor.CanCollide, anchor.CanTouch, anchor.CanQuery = true, false, false, false
        anchor.Transparency = 1
        anchor.Size = Vector3.new(0.2, 0.2, 0.2)
        anchor.Position = position
        anchor.Parent = fxFolder
        local particles = Instance.new("ParticleEmitter")
        particles.Rate = 0
        particles.Color = ColorSequence.new(color)
        particles.Lifetime = NumberRange.new(0.25, spec.life)
        particles.Speed = NumberRange.new(3, action == "BossPulse" and 12 or 7)
        particles.SpreadAngle = Vector2.new(180, 180)
        particles.Size = NumberSequence.new(0.35)
        particles.Parent = anchor
        particles:Emit(spec.count * level)
        if action == "Hit" and type(detail) == "number" then
            local tag = Instance.new("BillboardGui")
            tag.Size = UDim2.fromOffset(90, 36)
            tag.StudsOffset = Vector3.new(0, 1, 0)
            tag.AlwaysOnTop = true
            tag.Parent = anchor
            local number = Instance.new("TextLabel")
            number.Size = UDim2.fromScale(1, 1)
            number.BackgroundTransparency = 1
            number.Text = "−" .. math.floor(math.clamp(detail, 0, 999))
            number.Font = Enum.Font.GothamBold
            number.TextSize = 20
            number.TextColor3 = color
            number.TextStrokeTransparency = 0.2
            number.Parent = tag
            TweenService:Create(tag, TweenInfo.new(0.7), {StudsOffset = Vector3.new(0, 3, 0)}):Play()
            TweenService:Create(number, TweenInfo.new(0.7), {TextTransparency = 1, TextStrokeTransparency = 1}):Play()
        end
        if action == "BossPulse" or action == "CrystalHit" or action == "CreeperBlast" or action == "Artillery" then
            local pulse = Instance.new("Part")
            pulse.Name = "Pulse"
            pulse.Shape = Enum.PartType.Cylinder
            pulse.Anchored, pulse.CanCollide, pulse.CanTouch, pulse.CanQuery = true, false, false, false
            pulse.Material = Enum.Material.Neon
            pulse.Color = color
            pulse.Transparency = 0.55
            pulse.Size = Vector3.new(0.2, 2, 2)
            pulse.CFrame = CFrame.new(position + Vector3.new(0, 0.2, 0)) * CFrame.Angles(0, 0, math.pi / 2)
            pulse.Parent = fxFolder
            local diameter = action == "BossPulse" and 24 or action == "CreeperBlast" and 18 or action == "Artillery" and 14 or 9
            TweenService:Create(pulse, TweenInfo.new(0.5, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {Size = Vector3.new(0.2, diameter, diameter), Transparency = 1}):Play()
            Debris:AddItem(pulse, 0.6)
        end
        Debris:AddItem(anchor, spec.life + 0.2)
    end
    return controller
end
return Visuals
