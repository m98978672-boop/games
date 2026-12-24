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
local OWN, SPILL, THEIRS = 3.1, 0.75, 1.6
--[[
	Настоящий тактический фонарь: узкое яркое пятно (отражатель), вокруг слабая засветка, и всё это висит
	на оружии — поворот головы луч догоняет с опозданием, на бегу пятно качается, в руках раненого дрожит.
	Состояние держит сам клиент (want): атрибут на теле только для чужих, поэтому выключатель не залипает.
]]
local ViewModel = require(script.Parent.ViewModel)
local Anims = require(Shared.Anims)
local flood: SpotLight
local want, lit, power = false, false, 0 -- чего хотел игрок, что щёлкнул тумблер, как разгорелась лампа
local flipAt, litAt, askAt = 0, 0, 0
local body: Model? = nil
local aim = CFrame.identity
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
	beam = spot(lamp, 0, 82)
	beam.Angle, beam.Color = 25, Color3.fromRGB(255, 249, 236)
	flood = spot(lamp, 0, 36)
	flood.Name, flood.Angle, flood.Color = "TorchSpill", 78, Color3.fromRGB(236, 238, 255)
end

function Torch.toggle()
	if not State.alive or not State.char then
		return
	end
	want = not want
	flipAt = os.clock() + 0.17 -- рука тянется к тумблеру
	if not ViewModel.isBusy() and not State.blocked() then
		ViewModel.play(Anims.torch(want))
	end
end

local function flip(now: number)
	lit, litAt = want, now
	Audio.play(Sounds.Switch, 0.75, if want then 1.06 else 0.9)
	if State.char then
		State.char:SetAttribute("Torch", want)
	end
	Net.send("Torch", want)
	askAt = now + 1.2
end

-- Лампа не вспыхивает и не гаснет мгновенно: короткий провал при включении, остывание при выключении
local function warm(dt: number, now: number)
	if lit then
		local t = now - litAt
		power = if t < 0.03 then 0.55 elseif t < 0.07 then 0.12 elseif t < 0.2 then 0.5 + (t - 0.07) * 3 else math.min(1, power + dt * 3)
	else
		power *= math.exp(-dt * 17)
		if power < 0.015 then
			power = 0
		end
	end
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
	local now = os.clock()
	local dt = math.clamp(now - softAt, 0, 0.1)
	if State.char ~= body then -- новое тело: фонарик выключен
		body, want, lit, power = State.char, false, false, 0
	end
	if want ~= lit and now >= flipAt then
		flip(now)
	elseif body and State.alive and now > askAt then -- сервер не услышал щелчок — повторяем
		askAt = now + 1.2
		if (body:GetAttribute("Torch") == true) ~= lit then
			body:SetAttribute("Torch", lit)
			Net.send("Torch", lit)
		end
	end
	warm(dt, now)
	local own = State.alive and body ~= nil and not State.pilot and not State.menu and power > 0
	beam.Enabled, flood.Enabled = own, own
	if own then
		local cf = camera.CFrame
		local shake = 0.004 + math.min(State.speed / 14, 1.4) * 0.016 + State.attr("Stress") * 0.012 + (1 - State.stamina) * 0.008
		local sway = CFrame.Angles(math.noise(now * 1.7, 3) * shake * 2 + math.sin(now * 9) * shake * 0.4, math.noise(now * 1.5, 8) * shake * 2, 0)
		aim = aim:Lerp(cf.Rotation, 1 - math.exp(-dt * 17))
		lamp.CFrame = CFrame.new((cf * CFrame.new(0.35, -0.4, -0.6)).Position) * aim * sway
		beam.Shadows = Quality.level() >= 2
		near += (soften(lamp.CFrame) - near) * (1 - math.exp(-dt * 12)) -- одинаково при любой частоте кадров
		Glow.set(beam, OWN * near * power)
		Glow.set(flood, SPILL * (0.45 + near * 0.55) * power)
	else
		beam.Brightness, flood.Brightness = 0, 0
		aim = camera.CFrame.Rotation
	end
	softAt = now
	for char, t in others do -- стекло фонарика едет за грудью, свет закреплён на нём
		local torso = char:FindFirstChild("UpperTorso") :: BasePart?
		if torso and char.Parent then
			t.lens.CFrame = torso.CFrame * CFrame.new(0.62, 0.55, -0.72) * CFrame.Angles(math.clamp(char:GetAttribute("Pitch") or 0, -1, 1), 0, 0)
		else
			clear(char)
		end
	end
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
