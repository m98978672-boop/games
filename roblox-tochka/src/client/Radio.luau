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
	if s.n ~= n or s.since ~= s.part:GetAttribute("At") or not s.sound.IsPlaying and now - s.at > 3 then
		s.n, s.since, s.at, s.seek = n, s.part:GetAttribute("At"), now, true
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
					table.insert(spots, { part = d, sound = sound, songs = songs, box = box, n = if box then 0 else #spots * 2, at = 0 })
				end
			end
		end
	end
	for i = #spots, 1, -1 do
		if not spots[i].part.Parent then -- разбили: звук ушёл вместе с деталью
			table.remove(spots, i)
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
		s.sound.Volume = if on then (s.sound:GetAttribute("Loud") or 0.4) else 0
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
