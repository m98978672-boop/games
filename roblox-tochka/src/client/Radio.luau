--[[
	Музыка на картах по мотивам кино. Играет не «из воздуха», а из мест на карте: магнитола в машине,
	ларёк с кассетами, колонки в клубе. Детали называются Stereo; звучат две ближайшие, по очереди
	перебирая песни карты. Все записи — из бесплатной библиотеки APM, лицензия Roblox.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Maps = require(Shared.Maps)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)

local Radio = {}
local shown: Instance? = nil
local spots: { any } = {}
local nextAt = 0

local function play(s)
	s.n = s.n % #s.songs + 1
	local song = s.songs[s.n]
	s.sound.SoundId = "rbxassetid://" .. song[1]
	s.sound:SetAttribute("Loud", song[2])
	s.sound:Play()
	s.at = os.clock()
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
		if map and songs then
			for _, d in map:GetDescendants() do
				if d.Name == "Stereo" and d:IsA("BasePart") then
					local sound = Instance.new("Sound")
					sound.Name = "Radio"
					sound.RollOffMode = Enum.RollOffMode.InverseTapered
					sound.RollOffMinDistance, sound.RollOffMaxDistance = 11, 120
					sound.SoundGroup = game:GetService("SoundService"):FindFirstChild("World") :: SoundGroup?
					sound.Parent = d
					table.insert(spots, { part = d, sound = sound, songs = songs, n = #spots * 2, at = 0 })
				end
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
		local on = i <= 2 and not State.menu and (s.part.Position - ear).Magnitude < 130
		s.sound.Volume = if on then (s.sound:GetAttribute("Loud") or 0.4) else 0
		if on and not s.sound.IsPlaying and now - s.at > 1.5 then
			play(s)
		elseif not on and s.sound.IsPlaying then
			s.sound:Pause()
			s.at = 0
		end
	end
end

return Radio
