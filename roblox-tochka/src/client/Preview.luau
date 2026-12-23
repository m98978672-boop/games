-- Предпросмотр предметов: модель в ViewportFrame. Оружие и гранаты боком, бронежилет — на бойце.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Weapons = require(Shared.Weapons)
local GunModels = require(Shared.GunModels)
local Rig = require(Shared.Rig)
local UI = require(script.Parent.UI)

local Preview = {}

function Preview.new(parent, x: number, y: number, w: number, h: number)
	local frame = UI.new("ViewportFrame", {
		Position = UDim2.fromOffset(x, y), Size = UDim2.fromOffset(w, h), BackgroundTransparency = 1,
		Ambient = Color3.fromRGB(226, 228, 234), LightColor = Color3.fromRGB(255, 250, 240), LightDirection = Vector3.new(-0.7, -0.8, -0.6), Parent = parent,
	})
	local camera = Instance.new("Camera")
	camera.FieldOfView = 24
	camera.Parent = frame
	frame.CurrentCamera = camera
	return { frame = frame, camera = camera, aspect = w / h, model = nil :: Model?, mid = Vector3.zero, dist = 5, turn = 0 }
end

-- angle — поворот вокруг предмета от его лучшего ракурса, радианы
function Preview.look(p, angle: number)
	local rot = CFrame.Angles(0, p.turn + angle, 0) * CFrame.Angles(-0.12, 0, 0)
	p.camera.CFrame = CFrame.new(p.mid) * rot * CFrame.new(0, 0, p.dist)
end

local function place(p, id: string, skin: string?): (number, number, number)
	local def = Weapons.any(id)
	local model, parts = GunModels.view(id, if def.Optic and def.Optic.Default then def.Optic.Kind else nil, skin)
	local lo, hi = Vector3.one * 99, Vector3.one * -99
	for _, part in parts do
		part.part.CFrame = part.cf
		local c, s, half = part.cf.Position, part.size, part.cf
		local a, b, d = half.RightVector * s.X, half.UpVector * s.Y, half.LookVector * s.Z
		local r = Vector3.new(math.abs(a.X) + math.abs(b.X) + math.abs(d.X), math.abs(a.Y) + math.abs(b.Y) + math.abs(d.Y), math.abs(a.Z) + math.abs(b.Z) + math.abs(d.Z))
		local from, to = c - r / 2, c + r / 2
		lo = Vector3.new(math.min(lo.X, from.X), math.min(lo.Y, from.Y), math.min(lo.Z, from.Z))
		hi = Vector3.new(math.max(hi.X, to.X), math.max(hi.Y, to.Y), math.max(hi.Z, to.Z))
	end
	p.model, p.mid, p.turn = model, (lo + hi) / 2, math.pi / 2 - (if def.Class == "Grenade" or def.Class == "Medic" then 0 else 0.22)
	local width, height, depth = hi.Z - lo.Z, hi.Y - lo.Y, hi.X - lo.X
	return width, height, depth
end

local function aim(p, width: number, height: number, depth: number)
	p.dist = math.max(width / p.aspect, height) * 0.56 / math.tan(math.rad(12)) + depth / 2
	p.model.Parent = p.frame
	Preview.look(p, 0)
end

local function wipe(p)
	if p.model then
		p.model:Destroy()
		p.model = nil
	end
end

-- Оружие в облике
function Preview.gun(p, id: string, skin: string?)
	local key = id .. "/" .. (skin or "")
	if p.key == key and p.model then
		return
	end
	wipe(p)
	p.key = key
	aim(p, place(p, id, skin))
end

-- Боец в полный рост в купленной форме
function Preview.outfit(p, team: string, outfit: string?, class: string?, level: number?)
	wipe(p)
	p.key = nil
	local char = Rig.build({ Name = "Outfit", Team = team, Vest = if team == "T" then "V6B3" else "OTV", Seed = 3, Outfit = outfit, Class = class, Level = level })
	local hum = char:FindFirstChildOfClass("Humanoid")
	if hum then
		hum:Destroy()
	end
	p.model, p.mid, p.turn = char, (char.PrimaryPart :: BasePart).Position + Vector3.new(0, -0.1, 0), math.pi - 0.4
	aim(p, 4, 6.6, 1)
end

function Preview.show(p, id: string, team: string)
	wipe(p)
	p.key = nil
	local def = Weapons.any(id)
	local width, height, depth
	if def.IsVest then
		local char = Rig.build({ Name = "Vest", Team = team, Vest = id, Seed = 3 })
		local hum = char:FindFirstChildOfClass("Humanoid")
		if hum then
			hum:Destroy()
		end
		local torso = char:FindFirstChild("UpperTorso") :: BasePart
		p.model, p.mid, p.turn = char, torso.Position + Vector3.new(0, 0.35, 0), math.pi - 0.5
		width, height, depth = 3.4, 3.7, 1
	else
		width, height, depth = place(p, id, nil)
	end
	aim(p, width, height, depth)
end

return Preview
