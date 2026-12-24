--[[
	Музыка на картах по мотивам кино. Играет не «из воздуха», а из мест на карте: магнитола в машине,
	ларёк с кассетами, колонки в клубе. Детали называются Stereo; звучат две ближайшие, по очереди
	перебирая песни карты. Так же звучат музыкальные коробки у баз (MusicBox), только песню и её место
	задаёт сервер: все рядом слышат одно и то же. Записи — из бесплатной библиотеки Roblox.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Maps = require(Shared.Maps)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local FX = require(script.Parent.FX)
local Voice = require(script.Parent.Voice)

local Radio = {}
local shown: Instance? = nil
local spots: { any } = {}
local nextAt = 0
local dead = {} :: { [number]: boolean } -- песни, которые Roblox не отдал

local function play(s)
	s.n = s.n % #s.songs + 1
	local song = s.songs[s.n]
	s.sound.SoundId = "rbxassetid://" .. song[1]
	s.sound:SetAttribute("Loud", song[2])
	s.sound:Play()
	s.at = os.clock()
end

-- Песня коробки. Не загрузилась за десять секунд — играет следующая
local function tune(s, now: number)
	local n, t = Sounds.boxSong(s.part, State.now())
	for _ = 1, #Sounds.Box do
		if not dead[n] then
			break
		end
		n = n % #Sounds.Box + 1
	end
	-- запись кончилась на секунду раньше расчётной длины: ждём следующую, а не заводим эту заново
	local over = s.sound.IsLoaded and s.sound.TimeLength > 1 and t > s.sound.TimeLength - 4
	if s.n ~= n or s.since ~= s.part:GetAttribute("At") or not s.sound.IsPlaying and not over and now - s.at > 3 then
		s.n, s.since, s.at, s.seek = n, s.part:GetAttribute("At"), now, true
		s.count = (s.count or 0) + 1
		if s.count % 2 == 1 and Sounds.Host[1][1] == 0 then
			-- записей ведущего нет — говорит голос Roblox, песня на это время тише
			local line = Sounds.HostLines[(n + s.count) % #Sounds.HostLines + 1]
			if Voice.say(line, { who = "Ведущий", at = s.part.Position, loud = 1.1, radio = true }) then
				s.duck = now + 4 + #line * 0.035
			end
		end
		s.sound.SoundId = "rbxassetid://" .. Sounds.Box[n][1]
		s.sound:SetAttribute("Loud", Sounds.Box[n][2])
		s.sound:Play()
	end
	if s.seek and s.sound.IsLoaded then
		s.seek = nil
		if s.sound.TimeLength > t + 1 then
			s.sound.TimePosition = t
		end
	elseif s.seek and now - s.at > 10 then
		dead[n] = true
		s.seek = nil
	end
end

--[[
	Магнитола под огнём. Пока цела — вздрагивает, искрит, и песня «плывёт». Разбита — звук ещё
	секунду тянется, заикается и сползает вниз; залитая булькает и глохнет.
]]
local lost: { any } = {} -- только что разбитые: где стояли и что играли
function Radio.dying(pos: Vector3, how: string)
	local from = nil
	for _, list in { spots, lost } do
		for _, s in list do
			if (s.pos - pos).Magnitude < 2 and s.heard then
				from = s
			end
		end
	end
	if not from then
		return
	end
	local spot = Instance.new("Attachment")
	spot.WorldPosition = pos
	spot.Parent = workspace.Terrain
	local sound = Instance.new("Sound")
	sound.SoundId = from.sound.SoundId
	sound.Volume = from.volume
	sound.RollOffMaxDistance = 80
	sound.SoundGroup = game:GetService("SoundService"):FindFirstChild("World") :: SoundGroup?
	sound.Parent = spot
	sound.TimePosition = from.time
	sound:Play()
	from.heard = nil
	task.spawn(function()
		local len = if how == "wet" then 1.9 else 1.1
		local start = os.clock()
		while os.clock() - start < len do
			local k = (os.clock() - start) / len
			sound.PlaybackSpeed = math.max(0.12, (1 - k) ^ 1.4 * (1 + math.noise(os.clock() * 14, 3) * 0.5))
			sound.Volume = from.volume * (1 - k) * (if math.random() < 0.25 + k * 0.4 then 0.1 else 1) -- заикается
			task.wait()
		end
		spot:Destroy()
	end)
end

local function jolt(s, power: number)
	local part, home = s.part, s.part.CFrame
	local base = s.sound.PlaybackSpeed
	FX.sparks(home.Position + Vector3.new(0, part.Size.Y / 2, 0), Vector3.yAxis)
	for _ = 1, 3 do
		FX.chip(home.Position, (Vector3.yAxis + Vector3.new(math.random() - 0.5, 0, math.random() - 0.5)) * 9, Vector3.new(0.12, 0.03, 0.09), part.Color, Enum.Material.SmoothPlastic, { life = 2, bounce = 0.3, spin = 8 })
	end
	if s.shaking then
		return
	end
	s.shaking = true
	task.spawn(function()
		local start = os.clock()
		while part.Parent and os.clock() - start < 0.45 do
			local k = 1 - (os.clock() - start) / 0.45
			part.CFrame = home * CFrame.Angles(math.sin(os.clock() * 70) * 0.09 * k * power, 0, math.cos(os.clock() * 61) * 0.11 * k * power)
			s.sound.PlaybackSpeed = 1 - k * 0.35 * math.random()
			task.wait()
		end
		if part.Parent then
			part.CFrame = home
			s.sound.PlaybackSpeed = base
		end
		s.shaking = nil
	end)
end

-- Коробка под рукой: песня и исполнитель. Второе — молчит ли она
function Radio.near(pos: Vector3): (string?, boolean)
	for _, s in spots do
		if s.box and s.part.Parent and (s.part.Position - pos).Magnitude < 7 then
			local song = Sounds.Box[if s.n > 0 then s.n else 1]
			return `{song[4]} — {song[3]}`, not s.part:GetAttribute("On")
		end
	end
	return nil, false
end

function Radio.step()
	local now = os.clock()
	if now < nextAt then
		return
	end
	nextAt = now + 0.4
	local map = State.map()
	if map ~= shown then
		shown = map
		table.clear(spots) -- звуки ушли вместе с картой
		local def = Maps.get(State.match:GetAttribute("Map"))
		local songs = def and def.Music and Sounds.Film[def.Music]
		if map then
			for _, d in map:GetDescendants() do
				local box = d.Name == "MusicBox"
				if (box or d.Name == "Stereo" and songs) and d:IsA("BasePart") then
					local sound = Instance.new("Sound")
					sound.Name = "Radio"
					sound.RollOffMode = Enum.RollOffMode.InverseTapered
					sound.RollOffMinDistance, sound.RollOffMaxDistance = if box then 7 else 11, if box then 80 else 120
					sound.SoundGroup = game:GetService("SoundService"):FindFirstChild("World") :: SoundGroup?
					sound.Parent = d
					local s = { part = d, pos = d.Position, sound = sound, songs = songs, box = box, n = if box then 0 else #spots * 2, at = 0 } :: any
					table.insert(spots, s)
					for _, name in { "Hurt", "Wet" } do
						d:GetAttributeChangedSignal(name):Connect(function()
							jolt(s, 0.6 + (tonumber(d:GetAttribute(name)) or 0) * 0.5)
						end)
					end
				end
			end
		end
	end
	for i = #spots, 1, -1 do
		if not spots[i].part.Parent then -- разбили: звук ушёл вместе с деталью
			table.insert(lost, table.remove(spots, i))
			if #lost > 4 then
				table.remove(lost, 1)
			end
		end
	end
	if #spots == 0 then
		return
	end
	local ear = workspace.CurrentCamera.CFrame.Position
	table.sort(spots, function(a, b)
		return (a.part.Position - ear).Magnitude < (b.part.Position - ear).Magnitude
	end)
	for i, s in spots do
		local on = i <= 2 and not State.menu and (s.part.Position - ear).Magnitude < (if s.box then 85 else 130) and s.part:GetAttribute("On") ~= false
		s.sound.Volume = if on then (s.sound:GetAttribute("Loud") or 0.4) * (if s.box then 1 else 0.8) * (if now < (s.duck or 0) then 0.25 else 1) else 0
		s.heard = on and s.sound.IsPlaying or nil
		s.time, s.volume = s.sound.TimePosition, s.sound.Volume
		if on and s.box then
			tune(s, now)
		elseif on and not s.sound.IsPlaying and now - s.at > 1.5 then
			play(s)
		elseif not on and s.sound.IsPlaying then
			s.sound:Pause()
			s.at = 0
		end
	end
end

return Radio
