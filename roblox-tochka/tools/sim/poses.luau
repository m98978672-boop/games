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
local Rig, Pose, GunModels, Weapons, Anims = shr("Rig"), shr("Pose"), shr("GunModels"), shr("Weapons"), shr("Anims")

-- Третье лицо: ряд поз ----------------------------------------------------------------
local cases = {
	{ "T", nil, "AKM", { ready = 0.42 } },
	{ "T", "V6B3", "AKM", { ready = 1, pitch = 0.1 } },
	{ "T", "V6B5", "PKM", { ready = 1, speed = 10, phase = 1.2 } },
	{ "T", "V6B2", "SVD", { ready = 1, crouch = 1 } },
	{ "T", nil, "PM", { ready = 1 } },
	{ "T", "V6B3", "PPSH", { ready = 0.42, sprint = 1, speed = 18, phase = 2.2 } },
	{ "G", "OTV", "M4", { ready = 1 } },
	{ "G", "IOTV", "MP5", { ready = 1, reload = 0.5 } },
	{ "G", "PASGT", "GLOCK", { ready = 1, crouch = 1 } },
	{ "G", "OTV", "G36", { ready = 0.6, speed = 8, phase = 3.4, legL = 0.9 } },
	{ "G", "IOTV", "M249", { ready = 1, down = 1 } },
	{ "G", nil, "C4", { ready = 0.6 } },
}
local scene = Engine.make("Folder")
scene.Parent = Engine.workspace
for i, c in cases do
	local char = Rig.build({ Name = "п", Team = c[1], Vest = c[2], Seed = i })
	local s = c[4]
	s.t, s.gun = 3, GunModels.points(c[3])
	local base = CFrame.new((i - 6.5) * 4.4, 3, 0) * CFrame.Angles(0, math.rad(180 + 28), 0)
	local pose = Pose.solve(s)
	-- проверка: кисти на рукоятях, стопы не под полом
	for _, foot in { "LeftFoot", "RightFoot" } do
		local y = pose[foot].Position.Y + 3 - 0.16
		if y < -0.12 or (y > 0.6 and not s.speed) then
			print("  стопа не на полу:", i, foot, y)
		end
	end
	for name, cf in pose do
		char:FindFirstChild(name).CFrame = base * cf
	end
	local gun = GunModels.world(c[3])
	gun.Parent = char
	local hand = char:FindFirstChild("RightHand")
	local handle = gun.PrimaryPart
	handle.CFrame = hand.CFrame * (CFrame.new(s.gun.right) * Pose.HandRight):Inverse()
	for _, d in char:GetDescendants() do
		if d.ClassName == "Weld" then
			d.Part1.CFrame = d.Part0.CFrame * d.C0
		end
	end
	char.Parent = scene
end
fs.writeFile(OUT .. "-poses.json", serde.encode("json", Dump.world(Engine)))
scene:Destroy()

-- Первое лицо: каждое оружие с бедра, в прицеле, в беге и в перезарядке ------------------
local State = run(client:FindFirstChild("State"))
local ViewModel = run(client:FindFirstChild("ViewModel"))
ViewModel.start()
local camera = Engine.workspace.CurrentCamera
camera.CFrame = CFrame.new()
local body = Rig.build({ Name = "я", Team = "T", Seed = 1 })
body.Parent = characters
body:PivotTo(CFrame.new(0, -500, 0))
State.char, State.root, State.hum, State.alive, State.menu = body, body.PrimaryPart, body:FindFirstChildOfClass("Humanoid"), true, false
ViewModel.dress()

local function parts()
	local list = Dump.world(Engine).parts
	local out = {}
	for _, p in list do
		if p[2][2] > -400 then
			table.insert(out, p)
		end
	end
	return out
end
local shots = {}
local function shoot(id, label, setup, frames)
	local def = Weapons.get(id)
	State.weapon, State.item = def, { mag = def.Mag, reserve = 10, id = id }
	State.optic = nil
	State.aimK, State.sprintK, State.crouchK, State.speed = 0, 0, 0, 0
	local kind = setup(def)
	ViewModel.equip(def, State.optic, false, true)
	if kind then
		kind()
	end
	for _ = 1, frames or 40 do
		Engine.time += 1 / 60
		ViewModel.step(1 / 60)
	end
	table.insert(shots, { id = id, label = label, fov = if label == "прицел" then 70 else 84, parts = parts() })
end
local ids = {}
for _, team in { "T", "G" } do
	for cat = 1, 4 do
		for _, id in Weapons.Order[team][cat] do
			table.insert(ids, id)
		end
	end
end
for _, id in ids do
	shoot(id, "бедро", function() end)
	shoot(id, "прицел", function(def)
		State.aimK = 1
		if def.Optic and def.Optic.Default and def.Optic.Kind == "Dot" then
			State.optic = def.Optic
		end
	end)
end
for _, id in { "AKM", "M4", "PM", "PKM", "MOSIN", "DP", "P90", "AWM" } do
	local def = Weapons.get(id)
	for _, t in { 0.12, 0.3, 0.55, 0.72, 0.84 } do
		shoot(id, ("перезарядка %d%%"):format(t * 100), function()
			return function()
				ViewModel.reload(true, false, def.Reload[2])
			end
		end, math.floor(def.Reload[2] * t * 60))
	end
end
shoot("AKM", "бег", function()
	State.sprintK, State.speed = 1, 18
end)
shoot("AKM", "оптика", function(def)
	State.optic, State.aimK = def.Optic, 1
end)
fs.writeFile(OUT .. "-views.json", serde.encode("json", shots))
-- АКМ в руках для прогулки по картам на сайте: с бедра и в прицеле, детали в одном порядке
do
	local site = {}
	for _, s in shots do
		if s.id == "AKM" and (s.label == "бедро" or s.label == "прицел") then
			local rows = {}
			for _, p in s.parts do
				local row = {}
				for _, v in p[1] do
					table.insert(row, math.round(v * 1000) / 1000)
				end
				for _, v in p[2] do
					table.insert(row, math.round(v * 1000) / 1000)
				end
				table.insert(row, p[3])
				table.insert(row, p[4])
				table.insert(rows, row)
			end
			site[if s.label == "бедро" then "hip" else "ads"] = rows
		end
	end
	assert(#site.hip == #site.ads, "разное число деталей")
	fs.writeFile("../src/data/view.json", serde.encode("json", site))
end
print("Готово:", #cases, "поз,", #shots, "видов; ошибок", Engine.errorCount)
