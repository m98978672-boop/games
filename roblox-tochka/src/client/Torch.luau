--[[
	Фонарики. Свой светит из глаз камеры, чужие — от груди, туда же, куда смотрит боец.
	Каждый прожектор дорог для видеокарты, поэтому чужих горит не больше torch из Quality ближайших и без теней,
	а тень даёт только свой, и то не на слабой графике.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Net = require(Shared:WaitForChild("Net", 10))
local Sounds = require(Shared:WaitForChild("Sounds", 10))
local State = require(script.Parent:WaitForChild("State", 10))
local Audio = require(script.Parent:WaitForChild("Audio", 10))
local Quality = require(script.Parent:WaitForChild("Quality", 10))
local Glow = require(script.Parent:WaitForChild("Glow", 10))
local Photometry = require(Shared:WaitForChild("Photometry", 10))

local Torch = {}
local FAR = 150
local WARM = Color3.fromRGB(255, 240, 214)
local lamp: Part, beam: SpotLight
local others: { [Model]: { light: SpotLight, lens: Part } } = {}
local nextAt = 0
-- яркость луча и рассеянного света считается из люменов того же прибора,
-- который вешается на лампу ниже: отдельных чисел для них нет
local OWN = Photometry.at(Photometry.Torch, 25, 82)
local SPILL = Photometry.at(Photometry.Spill, 78, 36)
--[[
	Настоящий тактический фонарь: узкое яркое пятно (отражатель), вокруг слабая засветка, и всё это висит
	на оружии — поворот головы луч догоняет с опозданием, на бегу пятно качается, в руках раненого дрожит.
	Состояние держит сам клиент (want): атрибут на теле только для чужих, поэтому выключатель не залипает.
]]
local ViewModel = require(script.Parent:WaitForChild("ViewModel", 10))
local Anims = require(Shared:WaitForChild("Anims", 10))
local flood: SpotLight
local want, lit, power = false, false, 0 -- чего хотел игрок, что щёлкнул тумблер, как разгорелась лампа
local flipAt, litAt, askAt = 0, 0, 0
local body: Model? = nil
local aim = CFrame.identity
local near = 1 -- у самой стены луч слабее: пятно света не должно выжигать её добела
local softAt = 0
local wall = RaycastParams.new()
wall.FilterType = Enum.RaycastFilterType.Exclude

local function soften(at: CFrame, far: number): (number, number)
	wall.FilterDescendantsInstances = { State.at("Characters"), workspace:FindFirstChild("Effects") :: Instance, workspace.CurrentCamera }
	-- ищем не короче луча: нужен не только блик на стене, но и сама стена
	local hit = workspace:Raycast(at.Position, at.LookVector * math.max(26, far or 26), wall)
	local soft = if hit then 0.2 + 0.8 * math.clamp((hit.Distance - 1.5) / 22, 0, 1) ^ 0.8 else 1
	return soft, hit and hit.Distance or (far or 26)
end

--[[
	Луч фонаря. Указываем люмены и угол — как в паспорте прибора, — а яркость и
	дальность берёт Photometry: пятно кончается там, где свет упал до порога, и
	тускнеет по обратному квадрату, а не линейно до границы Range.
]]
local function spot(parent: Instance, lm: number, deg: number, ceil: number, tail: number): SpotLight
	local light = Instance.new("SpotLight")
	light.Name = "TorchBeam"
	light.Face, light.Angle = Enum.NormalId.Front, deg
	light.Color, light.Shadows, light.Enabled = WARM, false, false
	local bright, far = Photometry.at(lm, deg, ceil, tail)
	light.Range = far
	light:SetAttribute("Want", bright)
	light:SetAttribute("Far", far)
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
	-- луч 25° и 90 лм — как у ручного фонаря с отражателем: в 6 м около 80 лк
	beam = spot(lamp, Photometry.Torch, 25, 82)
	beam.Color = Color3.fromRGB(255, 249, 236)
	-- и то, что уходит в стороны от рукоятки: широко, слабо, близко
	flood = spot(lamp, Photometry.Spill, 78, 36)
	flood.Name, flood.Color = "TorchSpill", Color3.fromRGB(236, 238, 255)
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
		-- Тень включаем обоим лучам: без неё SpotLight не знает про геометрию
		-- и свой фонарь просвечивает стену насквозь — боковой засвет особенно
		-- заметен, потому что широкий. На слабой графике остаются оба выключены.
		local cast = Quality.level() >= 3
		beam.Shadows, flood.Shadows = cast, cast
		-- бетон — пятно на стене за перекрытием появлялось из ниоткуда. Держим
		-- дальность по первой поверхности: конус обрывается там, где кончается
		-- воздух перед преградой, и за стеной остаётся так же темно, как в жизни.
		local soft, stop = soften(lamp.CFrame, beam:GetAttribute("Far") or 60)
		stop = stop or 60
		near += (soft - near) * (1 - math.exp(-dt * 12)) -- одинаково при любой частоте кадров
		-- упор по стене — гость в чужом цикле: сорвать шаг фонаря он не вправе
		pcall(function()
			local keep = math.min(beam:GetAttribute("Far") or 60, stop + 1.2)
			if math.abs((beam.Range - keep) :: number) > 0.4 then
				beam.Range, flood.Range = keep, math.min(flood:GetAttribute("Far") or 24, keep)
			end
		end)
		-- свой луч идёт мимо общего предела вспышек: рядом горящая бочка или
		-- собственная очередь не имели права гасить то, чем игрок светит себе под ноги
		Glow.hold(beam, OWN * near * power)
		Glow.hold(flood, SPILL * (0.45 + near * 0.55) * power)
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
	for i = 1, math.min(#list, Quality.get("torch")) do
		local char = list[i].char
		keep[char] = true
		if not others[char] then
			local lens = point(Vector3.new(0.16, 0.16, 0.08), "TorchLens")
			lens.Transparency, lens.Material, lens.Color = 0, Enum.Material.Neon, WARM
			-- чужой фонарь не должен светить сквозь дома на весь двор: запас дальности ему не дают
			-- чужой фонарь тот же прибор, но вполнакала: луч через весь двор мешал бы видеть своё
			local light = spot(lens, Photometry.Torch * 0.5, 25, 42, 1)
			-- чужой фонарь тоже упирается в геометрию: без тени он освещал комнату
			-- через две стены. Теневой луч дороже, поэтому порог выше — один
			-- источник на экране, а не десять
			light.Enabled, light.Shadows = true, Quality.level() >= 4
			Glow.set(light, light:GetAttribute("Want") :: number)
		end
	end
	for char in others do
		if not keep[char] then
			clear(char)
		end
	end
end

return Torch
