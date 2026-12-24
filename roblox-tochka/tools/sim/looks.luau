--[[
	Снимки для глаз: персонажи в разных позах и руки с оружием от первого лица.
	lune run tools/sim/poses.luau <куда>  (из папки roblox)
]]
local process = require("@lune/process")
local fs = require("@lune/fs")
local serde = require("@lune/serde")
local roblox = require("@lune/roblox")
local Engine = require("./engine")
local Dump = require("./dump")
local OUT = process.args[1] or "/tmp/view"
Engine.mainThreads = { [coroutine.running()] = true }

local Vector3, CFrame = roblox.Vector3, roblox.CFrame
local RS = Engine.service("ReplicatedStorage")
local shared = Engine.make("Folder")
shared._name = "Shared"
shared.Parent = RS
for _, name in { "Match", "Roster", "Net", "Lobby" } do
	local f = Engine.make("Folder")
	f._name = name
	f.Parent = RS
end
local characters = Engine.make("Folder")
characters._name = "Characters"
characters.Parent = Engine.workspace
local Players = Engine.service("Players")
local player = Engine.make("Player")
player.UserId = 1
local gui = Engine.make("PlayerGui")
gui._name = "PlayerGui"
gui.Parent = player
Engine.player = player
Players._props.LocalPlayer = player
local RunService = Engine.service("RunService")
local mt = getmetatable(RunService)
local old = mt.__index
mt.__index = function(self, key)
	if self == RunService and key == "IsServer" then
		return function()
			return false
		end
	end
	return old(self, key)
end

local client = Engine.make("Folder")
client._name = "Client"
local run = Engine.loader("client")
Engine.addModules(shared, "src/shared")
Engine.addModules(client, "src/client")
local function shr(name)
	return run(shared:FindFirstChild(name))
end
local Rig, Pose, GunModels, Weapons, Anims, Falls = shr("Rig"), shr("Pose"), shr("GunModels"), shr("Weapons"), shr("Anims"), shr("Falls")


local function dummy(scene, i, code, since, x, z, down, gunId, turn, bipod)
	local char = Rig.build({ Name = "п", Team = if i % 2 == 0 then "T" else "G", Vest = if i%2==0 then "V6B3" else "OTV", Seed = i })
	local s = { ready = 0.6, down = down, t = 3, gun = GunModels.points(gunId or "AKM"), fall = code and Falls.state(code, since) }
	local base = CFrame.new(x, 3, z) * CFrame.Angles(0, turn or math.rad(205), 0)
	local pose = Pose.solve(s)
	for _, d in char:GetDescendants() do if d.ClassName == "Motor6D" then d:Destroy() end end
	for name, cf in pose do char:FindFirstChild(name).CFrame = base * cf end
	if gunId then
		local gun = GunModels.world(gunId); gun.Parent = char
		local hand = char:FindFirstChild("RightHand")
		gun.PrimaryPart.CFrame = hand.CFrame * (CFrame.new(s.gun.right) * Pose.HandRight):Inverse()
	end
	for _ = 1, 2 do for _, d in char:GetDescendants() do if d.ClassName == "Weld" and d.Part0 and d.Part1 then d.Part1.CFrame = d.Part0.CFrame * d.C0 end end end
	char.Parent = scene
	return char
end
local function save(scene, name, eye, at)
	for _, d in scene:GetDescendants() do if d.ClassName == "Weld" and d.Part0 and d.Part1 then d.Part1.CFrame = d.Part0.CFrame * d.C0 end end
	local w = Dump.world(Engine); local c = CFrame.lookAt(eye, at)
	w.cam = { c:GetComponents() }
	fs.writeFile("/tmp/t/r/" .. name .. ".json", serde.encode("json", w)); scene:Destroy()
end
local V = Vector3.new
local floor
local function new() local f = Engine.make("Folder"); f.Parent = Engine.workspace return f end
local f = new()
for row = 0, 3 do for i = 0, 9 do -- по строкам — время падения
	dummy(f, i, 1000 + i * 8 + (i * 3) % 8, ({0.15,0.35,0.6,2})[row + 1], (i - 4.5) * 5, row * 7, if row == 0 then 0.35 elseif row == 1 then 0.7 else 1, "AKM")
end end
save(f, "f1", V(0, 14, 32), V(0, 1, 9))
f = new()
for row = 0, 3 do for i = 0, 7 do
	dummy(f, i, (if row < 2 then 2000 else 3000) + i * 8 + (i * 3) % 8, if row % 2 == 0 then 0.5 else 3, (i - 3.5) * 6.5, row * 8, if row % 2 == 0 then 1 else 2)
end end
save(f, "f2", V(0, 16, 36), V(0, 0, 11))
-- раны
local Wounds = run(client:FindFirstChild("Wounds"))
f = new()
for i = 0, 5 do
	local c = dummy(f, 2, nil, 0, (i - 2.5) * 3.6, 0, 0, nil, if i % 2 == 0 then math.pi else 0)
	c.Parent = characters
	local function hit(n, off, amt, d) local p = c:FindFirstChild(n); Wounds.crater(c, n, p.CFrame * off, p.CFrame:VectorToWorldSpace(d or V(0, 0, 1)), amt, false) end
	if i < 2 then hit("UpperTorso", V(0.2, 0.2, -0.5), 34); hit("RightUpperLeg", V(0, 0, -0.4), 45); hit("LeftLowerArm", V(0, 0, -0.3), 30); hit("Head", V(0.1, 0.1, -0.5), 40) end
	if i == 2 or i == 3 then hit("UpperTorso", V(-0.3, 0, -0.5), 90); hit("LeftUpperLeg", V(0, 0, -0.4), 90); hit("RightLowerLeg", V(0,0,-.3), 20) end
	if i > 3 then local body = c; Wounds.guts(body, V(0, 0, 1)) ; Wounds.pulp(body, "LeftUpperLeg", V(0, 0, 1)) end
end
local w = Dump.world(Engine); w.cam = { CFrame.lookAt(V(0, 4, 11), V(0, 3, 0)):GetComponents() }; fs.writeFile("/tmp/t/r/w1.json", serde.encode("json", w))
w.cam = { CFrame.lookAt(V(-7.5, 4.2, 5), V(-7.6, 3.4, 0)):GetComponents() }; fs.writeFile("/tmp/t/r/w2.json", serde.encode("json", w))
w.cam = { CFrame.lookAt(V(-1, 3.6, 5), V(-1, 3.2, 0)):GetComponents() }; fs.writeFile("/tmp/t/r/w3.json", serde.encode("json", w))
w.cam = { CFrame.lookAt(V(7, 3.6, 5.6), V(7, 3, 0)):GetComponents() }; fs.writeFile("/tmp/t/r/w4.json", serde.encode("json", w))
for _, c in characters:GetChildren() do c:Destroy() end
-- набор и сошки
local function lay(id, k, x, y, z, scale, pitch, turn)
	local pts = GunModels.points(id)
	for _, p in GunModels.parts(id) do
		local q = Engine.make("Part"); q._name = "p"
		local cf = p.cf
		if k and (p.name == "K" or p.group == "K" or p.kind == "K" or p.tag == "K") then cf = GunModels.unfold(pts, cf, k, 0, 0) end
		q.Size, q.Color, q.Material, q.Transparency = p.size * scale, p.color, p.material, p.transparency or 0
		if p.shape == "Cylinder" then q.Shape = Enum and Enum.PartType.Cylinder or q.Shape end
		q.CFrame = CFrame.new(x, y, z) * CFrame.Angles(pitch or 0, turn or 0, 0) * CFrame.new(cf.Position * scale) * cf.Rotation
		if id ~= "KIT" then q.CFrame = q.CFrame end q.Parent = f
	end
end
f:Destroy(); f = new()
lay("KIT", nil, 0, 2, 0, 4, 0, math.pi + 0.5)
save(f, "k1", V(0, 4.2, 5), V(0, 2, 0))
f = new()
lay("PKM", 0, -4, 5, 0, 2, 0, 1.2); lay("PKM", 1, 4, 5, 0, 2, 0, 1.2); lay("AWM", 0, -4, 1.5, 0, 2, 0, 1.2); lay("AWM", 1, 4, 1.5, 0, 2, 0, 1.2)
save(f, "k2", V(0, 3, 7), V(0, 3, 0))
print("ошибок", Engine.errorCount)
