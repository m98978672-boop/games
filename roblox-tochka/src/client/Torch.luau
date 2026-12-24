--[[
	Фонарики. Свой светит из глаз камеры, чужие — от груди, туда же, куда смотрит боец.
	Каждый прожектор дорог для видеокарты, поэтому чужих горит не больше SEEN ближайших и без теней,
	а тень даёт только свой, и то не на слабой графике.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Net = require(Shared.Net)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local Quality = require(script.Parent.Quality)
local Glow = require(script.Parent.Glow)

local Torch = {}
local SEEN, FAR = { 2, 4, 7 }, 150
local WARM = Color3.fromRGB(255, 240, 214)
local lamp: Part, beam: SpotLight
local others: { [Model]: { light: SpotLight, lens: Part } } = {}
local nextAt = 0
local OWN, THEIRS = 2.6, 1.6
local near = 1 -- у самой стены луч слабее: пятно света не должно выжигать её добела
local softAt = 0
local wall = RaycastParams.new()
wall.FilterType = Enum.RaycastFilterType.Exclude

local function soften(at: CFrame): number
	wall.FilterDescendantsInstances = { State.at("Characters"), workspace:FindFirstChild("Effects") :: Instance, workspace.CurrentCamera }
	local hit = workspace:Raycast(at.Position, at.LookVector * 26, wall)
	return if hit then 0.2 + 0.8 * math.clamp((hit.Distance - 1.5) / 22, 0, 1) ^ 0.8 else 1
end

local function spot(parent: Instance, power: number, range: number): SpotLight
	local light = Instance.new("SpotLight")
	light.Name = "TorchBeam"
	light.Face, light.Angle, light.Range, light.Brightness = Enum.NormalId.Front, 52, range, power
	light.Color, light.Shadows, light.Enabled = WARM, false, false
	light.Parent = parent
	return light
end

local function point(size: Vector3, name: string): Part
	local p = Instance.new("Part")
	p.Name, p.Size, p.Anchored = name, size, true
	p.CanCollide, p.CanTouch, p.CanQuery, p.CastShadow = false, false, false, false
	p.Transparency = 1
	p.Parent = workspace
	return p
end

function Torch.start()
	lamp = point(Vector3.one * 0.1, "OwnTorch")
	beam = spot(lamp, OWN, 58)
end

function Torch.toggle()
	if not State.alive or not State.char then
		return
	end
	local on = not State.char:GetAttribute("Torch")
	State.char:SetAttribute("Torch", on) -- сразу у себя, сервер подтвердит
	Net.send("Torch", on)
	Audio.play(Sounds.UI.tick, 1.4, if on then 1.1 else 0.85)
end

local function clear(char: Model)
	local t = others[char]
	others[char] = nil
	if t then
		t.light:Destroy()
		t.lens:Destroy()
	end
end

function Torch.step()
	local camera = workspace.CurrentCamera
	local own = State.alive and State.char ~= nil and State.char:GetAttribute("Torch") == true and not State.pilot and not State.menu
	beam.Enabled = own
	if own then
		lamp.CFrame = camera.CFrame * CFrame.new(0.35, -0.4, -0.6)
		beam.Shadows = Quality.level() >= 2
		near += (soften(lamp.CFrame) - near) * (1 - math.exp(-(os.clock() - softAt) * 12)) -- одинаково при любой частоте кадров
		softAt = os.clock()
		Glow.set(beam, OWN * near)
	end
	for char, t in others do -- стекло фонарика едет за грудью, свет закреплён на нём
		local torso = char:FindFirstChild("UpperTorso") :: BasePart?
		if torso and char.Parent then
			t.lens.CFrame = torso.CFrame * CFrame.new(0.62, 0.55, -0.72) * CFrame.Angles(math.clamp(char:GetAttribute("Pitch") or 0, -1, 1), 0, 0)
		else
			clear(char)
		end
	end
	local now = os.clock()
	if now < nextAt then
		return
	end
	nextAt = now + 0.3
	local list = {}
	for _, char in State.at("Characters"):GetChildren() do
		if char ~= State.char and char:GetAttribute("Torch") == true and (char:GetAttribute("HP") or 0) > 0 then
			local torso = char:FindFirstChild("UpperTorso") :: BasePart?
			local gap = if torso then (torso.Position - camera.CFrame.Position).Magnitude else 1e9
			if gap < FAR then
				table.insert(list, { char = char, gap = gap })
			end
		end
	end
	table.sort(list, function(a, b)
		return a.gap < b.gap
	end)
	local keep = {}
	for i = 1, math.min(#list, SEEN[Quality.level()]) do
		local char = list[i].char
		keep[char] = true
		if not others[char] then
			local lens = point(Vector3.new(0.16, 0.16, 0.08), "TorchLens")
			lens.Transparency, lens.Material, lens.Color = 0, Enum.Material.Neon, WARM
			local light = spot(lens, THEIRS, 42)
			light.Enabled = true
			Glow.set(light, THEIRS)
			others[char] = { light = light, lens = lens }
		end
	end
	for char in others do
		if not keep[char] then
			clear(char)
		end
	end
end

return Torch
