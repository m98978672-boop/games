--!strict
-- Процедурные модели восьми ловушек. Никаких Toolbox-мешей не требуется:
-- все модели собираются из BasePart и реплицируются после клонирования в Workspace.
local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")

local TrapModels = {}

local DEFINITIONS = {
	punji = { name = "Trap_PunjiPit", tag = "Trap_PunjiPit", trapType = "PunjiPit", damage = 35, rearm = 18 },
	bambooWhip = { name = "Trap_BambooWhip", tag = "Trap_BambooWhip", trapType = "BambooWhip", damage = 40, rearm = 20 },
	pendulum = { name = "Trap_SpikedPendulum", tag = "Trap_SpikedPendulum", trapType = "SpikedPendulum", damage = 50, rearm = 16 },
	tripwireGrenade = { name = "Trap_TripwireGrenade", tag = "Trap_TripwireGrenade", trapType = "TripwireGrenade", damage = 75, rearm = 24 },
	cartridgeSpike = { name = "Trap_CartridgeSpike", tag = "Trap_CartridgeSpike", trapType = "CartridgeSpike", damage = 30, rearm = 0 },
	spiderHole = { name = "Trap_SpiderHole", tag = "Trap_SpiderHole", trapType = "SpiderHole", damage = 25, rearm = 35 },
	bambooViper = { name = "Trap_BambooViper", tag = "Trap_BambooViper", trapType = "BambooViper", damage = 8, rearm = 25 },
	falseCollapse = { name = "Trap_FalseCollapse", tag = "Trap_FalseCollapse", trapType = "FalseCollapse", damage = 20, rearm = 30 },
}

local ORDER = { "punji", "bambooWhip", "pendulum", "tripwireGrenade", "cartridgeSpike", "spiderHole", "bambooViper", "falseCollapse" }

local function part(parent: Instance, name: string, size: Vector3, position: Vector3, color: Color3, material: Enum.Material, options: { [string]: any }?): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Position = position
	p.Color = color
	p.Material = material
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if options ~= nil then
		for key, value in pairs(options) do
			(p :: any)[key] = value
		end
	end
	p.Parent = parent
	return p
end

local function block(parent: Instance, name: string, size: Vector3, position: Vector3, color: Color3, material: Enum.Material?): Part
	return part(parent, name, size, position, color, material or Enum.Material.Wood, { CanCollide = false })
end

local function cylinder(parent: Instance, name: string, size: Vector3, position: Vector3, color: Color3, horizontal: boolean?): Part
	local p = part(parent, name, size, position, color, Enum.Material.Wood, {
		Shape = Enum.PartType.Cylinder,
		CanCollide = false,
	})
	if horizontal == true then
		p.Orientation = Vector3.new(90, 0, 0)
	end
	return p
end

local function tag(model: Instance, name: string): ()
	if not CollectionService:HasTag(model, name) then
		CollectionService:AddTag(model, name)
	end
end

local function attrs(instance: Instance, values: { [string]: any }): ()
	for key, value in pairs(values) do
		instance:SetAttribute(key, value)
	end
end

local function keyFromName(name: string): string?
	for key, def in pairs(DEFINITIONS) do
		if name == def.name or string.find(name, "^" .. def.name .. "_") ~= nil then
			return key
		end
	end
	if name == "Trap_Tripwire" or string.find(name, "^Trap_Tripwire_") ~= nil then
		return "legacyTripwire"
	end
	return nil
end

local function existingTraps(folder: Folder): { [string]: Model }
	local result: { [string]: Model } = {}
	for _, child in ipairs(folder:GetChildren()) do
		if child:IsA("Model") then
			local key = keyFromName(child.Name)
			if key == nil then
				local raw = child:GetAttribute("TrapType")
				if typeof(raw) == "string" then
					for candidate, def in pairs(DEFINITIONS) do
						if raw == def.trapType then key = candidate end
					end
				end
			end
			if key ~= nil and result[key] == nil then
				result[key] = child :: Model
			end
		end
	end
	return result
end

local function ensureTrigger(model: Model, ground: Vector3): BasePart
	local trigger = model:FindFirstChild("TouchTrigger", true)
	if trigger ~= nil and trigger:IsA("BasePart") then
		return trigger
	end
	local damageZone = model:FindFirstChild("DamageZone", true)
	if damageZone ~= nil and damageZone:IsA("BasePart") then
		damageZone.Name = "TouchTrigger"
		return damageZone
	end
	return part(model, "TouchTrigger", Vector3.new(6, 1, 6), ground + Vector3.new(0, 0.5, 0), Color3.fromRGB(255, 255, 255), Enum.Material.SmoothPlastic, {
		Transparency = 1,
		CanCollide = false,
		CanQuery = false,
		CanTouch = true,
		CastShadow = false,
	})
end

local function ensureAnchor(model: Model, name: string, ground: Vector3): BasePart
	local found = model:FindFirstChild(name, true)
	if found ~= nil and found:IsA("BasePart") then
		return found
	end
	return part(model, name, Vector3.new(0.5, 0.5, 0.5), ground + Vector3.new(0, 1, 0), Color3.fromRGB(255, 255, 255), Enum.Material.SmoothPlastic, {
		Transparency = 1,
		CanCollide = false,
		CanQuery = false,
		CanTouch = false,
		CastShadow = false,
	})
end

local function configureExisting(model: Model, key: string, ground: Vector3): ()
	local def = DEFINITIONS[key]
	if def == nil then return end
	model:SetAttribute("TrapType", def.trapType)
	model:SetAttribute("Damage", def.damage)
	model:SetAttribute("RearmSeconds", def.rearm)
	model:SetAttribute("Armed", true)
	model:SetAttribute("Defused", false)
	model:SetAttribute("Blocked", false)
	tag(model, def.tag)
	tag(model, "Trap")
	ensureTrigger(model, ground)
	ensureAnchor(model, "DefusePoint", ground)
	if key == "punji" then ensureAnchor(model, "RescueAnchor", ground) end
	if key == "tripwireGrenade" or key == "legacyTripwire" then
		ensureAnchor(model, "Grenade_Body", ground)
		ensureAnchor(model, "BlastZone", ground)
	end
	if key == "bambooViper" then ensureAnchor(model, "VenomAnchor", ground) end
	if key == "spiderHole" then
		local spawn = model:FindFirstChild("AmbushSpawn", true)
		if spawn == nil then
			local s = Instance.new("SpawnLocation")
			s.Name = "AmbushSpawn"
			s.Size = Vector3.new(2, 0.2, 2)
			s.Position = ground + Vector3.new(0, 0.2, 0)
			s.Anchored = true
			s.Enabled = false
			s.Neutral = true
			s.Transparency = 1
			s.CanCollide = false
			s.Parent = model
		end
	end
end

local function buildPunji(model: Model, ground: Vector3): ()
	local mud = Color3.fromRGB( 40,  30,  20)
	block(model, "Pit", Vector3.new(6, 0.3, 6), ground + Vector3.new(0, -0.1, 0), mud, Enum.Material.Mud)
	for x = -2, 2, 1 do
		for z = -2, 2, 1 do
			cylinder(model, "PunjiSpike", Vector3.new(0.22, 1.4, 0.22), ground + Vector3.new(x, 0.65, z), Color3.fromRGB(126, 112,  60), false)
		end
	end
	local lid = block(model, "Lid", Vector3.new(6, 0.25, 6), ground + Vector3.new(0, 0.2, 0), Color3.fromRGB( 60, 48, 32), Enum.Material.Wood)
	lid.CanCollide = true
	ensureAnchor(model, "RescueAnchor", ground)
end


local function buildBambooWhip(model: Model, ground: Vector3): ()
	for i = -2, 2, 1 do
		cylinder(model, "Bamboo_" .. tostring(i + 3), Vector3.new(0.22, 4, 0.22), ground + Vector3.new(i, 2, 0), Color3.fromRGB(142, 132,  70), false)
	end
	block(model, "Wire", Vector3.new(5.5, 0.08, 0.08), ground + Vector3.new(0, 1.1, 0), Color3.fromRGB( 40, 38, 25), Enum.Material.Metal)
	ensureAnchor(model, "DefusePoint", ground + Vector3.new(0, 0.5, 0))
end


local function buildPendulum(model: Model, ground: Vector3): ()
	block(model, "FrameLeft", Vector3.new(0.4, 6, 0.4), ground + Vector3.new(-3, 3, 0), Color3.fromRGB( 50, 42, 30), Enum.Material.Metal)
	block(model, "FrameRight", Vector3.new(0.4, 6, 0.4), ground + Vector3.new(3, 3, 0), Color3.fromRGB( 50, 42, 30), Enum.Material.Metal)
	block(model, "FrameTop", Vector3.new(6.4, 0.4, 0.4), ground + Vector3.new(0, 6, 0), Color3.fromRGB( 50, 42, 30), Enum.Material.Metal)
	local pendulum = block(model, "Pendulum", Vector3.new(0.35, 4.5, 0.35), ground + Vector3.new(0, 3.8, 0), Color3.fromRGB( 40, 35, 25), Enum.Material.Metal)
	for i = -2, 2, 1 do
		cylinder(model, "PendulumSpike", Vector3.new(0.18, 1.1, 0.18), pendulum.Position + Vector3.new(i * 0.55, -2, 0), Color3.fromRGB(120, 120, 110), false)
	end
end


local function buildTripwire(model: Model, ground: Vector3): ()
	for i = -2, 2, 1 do
		cylinder(model, "WirePost", Vector3.new(0.18, 2.2, 0.18), ground + Vector3.new(i * 1.4, 1.1, 0), Color3.fromRGB( 60, 50,  30), false)
	end
	block(model, "Wire", Vector3.new(6, 0.07, 0.07), ground + Vector3.new(0, 1.1, 0), Color3.fromRGB( 30, 28, 20), Enum.Material.Metal)
	local grenade = block(model, "Grenade_Body", Vector3.new(0.65, 0.9, 0.65), ground + Vector3.new(0, 0.45, 1.5), Color3.fromRGB( 50,  60,  40), Enum.Material.Metal)
	grenade.CanCollide = false
	part(model, "BlastZone", Vector3.new(24, 8, 24), ground + Vector3.new(0, 4, 0), Color3.fromRGB(255, 255, 255), Enum.Material.SmoothPlastic, {
		Transparency = 1, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false,
	})
	ensureAnchor(model, "DefusePoint", ground + Vector3.new(0, 0.5, 1.5))
end

local function buildCartridge(model: Model, ground: Vector3): ()
	cylinder(model, "Cartridge", Vector3.new(0.35, 1.2, 0.35), ground + Vector3.new(0, 0.6, 0), Color3.fromRGB(180, 145,  60), false)
	cylinder(model, "Spike", Vector3.new(0.16, 1.8, 0.16), ground + Vector3.new(0, 1.4, 0), Color3.fromRGB(100, 100, 95), false)
	ensureAnchor(model, "DefusePoint", ground)
end

local function buildSpider(model: Model, ground: Vector3): ()
	local hole = cylinder(model, "Hole", Vector3.new(5, 0.25, 5), ground + Vector3.new(0, 0, 0), Color3.fromRGB( 15, 12, 10), false)
	hole.Shape = Enum.PartType.Cylinder
	local lid = block(model, "HatchLid", Vector3.new(5, 0.25, 5), ground + Vector3.new(0, 0.25, 0), Color3.fromRGB( 50, 42,  30), Enum.Material.Wood)
	lid.CanCollide = true
	for i = 1, 6 do
		local angle = i * math.pi / 3
		cylinder(model, "SpiderLeg_" .. i, Vector3.new(0.12, 1.8, 0.12), ground + Vector3.new(math.cos(angle) * 1.2, 0.8, math.sin(angle) * 1.2), Color3.fromRGB( 20, 18, 16), true)
	end
	local spawn = Instance.new("SpawnLocation")
	spawn.Name = "AmbushSpawn"
	spawn.Size = Vector3.new(2, 0.2, 2)
	spawn.Position = ground + Vector3.new(0, 0.2, 0)
	spawn.Anchored = true
	spawn.Enabled = false
	spawn.Neutral = true
	spawn.Transparency = 1
	spawn.CanCollide = false
	spawn.Parent = model
end


local function buildViper(model: Model, ground: Vector3): ()
	for i = 1, 7 do
		local p = block(model, "ViperSegment_" .. i, Vector3.new(0.65, 0.35, 0.65), ground + Vector3.new((i - 4) * 0.65, 0.25, math.sin(i) * 0.35), Color3.fromRGB( 50,  90, 40), Enum.Material.Fabric)
		p.CanCollide = false
	end
	ensureAnchor(model, "VenomAnchor", ground)
	ensureAnchor(model, "DefusePoint", ground)
end


local function buildCollapse(model: Model, ground: Vector3): ()
	block(model, "CollapseDoor", Vector3.new(5, 5, 0.5), ground + Vector3.new(0, 2.5, 0), Color3.fromRGB( 60, 48, 32), Enum.Material.Wood)
	local blockPart = block(model, "CollapseBlock", Vector3.new(5, 5, 1), ground + Vector3.new(0, 2.5, 0), Color3.fromRGB( 50, 42,  30), Enum.Material.Ground)
	blockPart.Transparency = 1
	blockPart.CanCollide = false
	ensureAnchor(model, "DefusePoint", ground)
end

local BUILDERS = {
	punji = buildPunji,
	bambooWhip = buildBambooWhip,
	pendulum = buildPendulum,
	tripwireGrenade = buildTripwire,
	cartridgeSpike = buildCartridge,
	spiderHole = buildSpider,
	bambooViper = buildViper,
	falseCollapse = buildCollapse,
}

function TrapModels.ensureModels(): Folder
	local folder = Workspace:FindFirstChild("Traps")
	if folder == nil then
		folder = Instance.new("Folder")
		folder.Name = "Traps"
		folder.Parent = Workspace
	elseif not folder:IsA("Folder") then
		folder = Instance.new("Folder")
		folder.Name = "Traps_Procedural"
		folder.Parent = Workspace
	end
	local existing = existingTraps(folder :: Folder)
	local floorY = -30
	local tunnels = Workspace:FindFirstChild("Map_Tunnels")
	if tunnels ~= nil then
		local raw = tunnels:GetAttribute("FloorY")
		if typeof(raw) == "number" then floorY = raw :: number end
	end
	local positions = { -18, -6, 6, 18, 42, 54, 102, 114 }
	for index, key in ipairs(ORDER) do
		local def = DEFINITIONS[key]
		local ground = Vector3.new(positions[index], floorY + 0.15, 0)
		local model = existing[key]
		if model == nil then
			model = Instance.new("Model")
			model.Name = def.name
			model.Parent = folder
			local builder = BUILDERS[key]
			if builder ~= nil then builder(model, ground) end
			ensureTrigger(model, ground)
			ensureAnchor(model, "DefusePoint", ground)
			model.PrimaryPart = ensureTrigger(model, ground)
		else
			configureExisting(model, key, ground)
			if model.PrimaryPart == nil then model.PrimaryPart = ensureTrigger(model, ground) end
		end
		model:SetAttribute("TrapType", def.trapType)
		model:SetAttribute("Damage", def.damage)
		model:SetAttribute("RearmSeconds", def.rearm)
		model:SetAttribute("Armed", true)
		model:SetAttribute("Defused", false)
		model:SetAttribute("Blocked", false)
		tag(model, def.tag)
		tag(model, "Trap")
	end
	attrs(folder, { Procedural = true, TrapCount = #ORDER })
	return folder :: Folder
end

return TrapModels
