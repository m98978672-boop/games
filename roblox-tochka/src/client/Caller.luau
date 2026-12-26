--[[
	Звонок «Камикадзе»: пищат кнопки, играет полифония, по телу бежит дрожь — и взрыв. Убьют звонящего —
	телефон на полу звонит дальше: взрыв уже не отменить.
	Мелодия своя, в духе звонков начала двухтысячных: голос, второй голос, бас и щётки, см. Sounds.Phone.
	Саму песню «Мобильник» вставить нельзя: права у автора. Есть запись, на которую у вас есть права, —
	впишите номер в Sounds.Phone.Song.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Net = require(Shared.Net)
local Photometry = require(Shared.Photometry)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local Cam = require(script.Parent.Cam)
local FX = require(script.Parent.FX)
local Ragdoll = require(script.Parent.Ragdoll)
local Phrases = require(Shared.Phrases)
local Lang = require(Shared.Lang)

local Caller = {}

-- Закладки подрывника: щелчок растяжки и звонок на тротил
local function mines(what: string, pos: Vector3, len: number)
	if what == "Click" then
		Audio.at(Sounds.Switch, pos, { volume = 2.2, max = 60, min = 6, pitch = 1.3 })
		return
	end
	Audio.at(Sounds.Phone.Dial, pos, { max = 80, min = 6 })
	local lampSpot = FX.part("Phone")
	lampSpot.Size, lampSpot.Transparency, lampSpot.CFrame = Vector3.one * 0.2, 1, CFrame.new(pos)
	local lamp = Instance.new("PointLight")
	lamp.Color, lamp.Shadows = Color3.fromRGB(255, 70, 50), false
	lamp.Parent = lampSpot
	-- свет от экрана: пятно живёт в метре от телефона, но гаснет по-настоящему,
	-- поэтому в такт миганию сжимается, а не остаётся тем же кругом
	Photometry.aim(lamp, 2, math.min(Photometry.reach(2 / Photometry.Fit), 11))
	local stop = os.clock() + len
	while os.clock() < stop do
		lamp.Brightness = if os.clock() * 7 % 1 < 0.5 then 2 else 0.1
		Photometry.shape(lamp)
		task.wait()
	end
	lampSpot:Destroy()
end

function Caller.start()
	Net.on("Mines", mines)
	Net.on("Call", function(char: Model?, fuse: number)
		local torso = char and char:FindFirstChild("UpperTorso") :: BasePart?
		if not char or not torso then
			return
		end
		Audio.at(Sounds.Phone.Dial, torso.Position, { max = 70, min = 5 })
		-- последние слова видит тот, кто рядом, а крик отчаяния слышат все кругом
		task.delay(0.45, function()
			if not char.Parent or (char:GetAttribute("HP") or 0) <= 0 then
				return
			end
			Audio.voice(char, "growl", 2)
			task.delay(1.5, function()
				if char.Parent and (char:GetAttribute("HP") or 0) > 0 then
					Audio.voice(char, "agony", 1.6)
				end
			end)
			if (torso.Position - workspace.CurrentCamera.CFrame.Position).Magnitude < 110 then
				local eid = tonumber((tostring(char:GetAttribute("Eid") or "x1"):gsub("%D", ""))) or 1
				local line = Phrases.last(State.match:GetAttribute("Map"), char:GetAttribute("Team"), eid * 3 + (State.match:GetAttribute("Round") or 1))
				Ragdoll.said(Lang.t(char:GetAttribute("Nick") or "Камикадзе") .. ": " .. Lang.t(line))
			end
		end)
		-- звук и огонёк едут за телом, а если его не стало — остаются на месте
		local spot = FX.part("Phone")
		spot.Size, spot.Transparency, spot.CFrame = Vector3.one * 0.2, 1, CFrame.new(torso.Position)
		task.wait(0.7)
		local own, P = Sounds.Phone.Song, Sounds.Phone
		local voices = {}
		if own then
			Audio.attach(spot, own, 170, 12).PlaybackSpeed = own[2]
		else
			for _, track in P.Tracks do
				local s = Audio.attach(spot, track.Tone, 170, 12)
				s.Looped = false
				s:Stop()
				table.insert(voices, { sound = s, track = track, base = track.Tone[2], loud = track.Tone[3], n = 0, at = 0 })
			end
		end
		local lamp = Instance.new("PointLight")
		lamp.Color, lamp.Shadows = Color3.fromRGB(150, 230, 120), false
		lamp.Parent = spot
		-- мигание бомбы: тот же принцип, пятно от силы света, а не из воздуха
		Photometry.aim(lamp, 1.6, math.min(Photometry.reach(1.6 / Photometry.Fit), 9))
		local start = os.clock()
		local stop = start + fuse - 0.7
		while os.clock() < stop do
			local now = os.clock()
			if torso.Parent then
				spot.CFrame = CFrame.new(torso.Position)
			end
			local left = math.clamp((stop - now) / fuse, 0, 1)
			lamp.Brightness = if math.sin(now * (10 + 26 * (1 - left))) > 0 then 1.6 else 0.2
			Photometry.shape(lamp)
			if char == State.char and State.alive then
				Cam.shake(0.05 + 0.3 * (1 - left))
			end
			for _, v in voices do -- каждая дорожка играет свои ноты по общим часам, поэтому голоса не разъезжаются
				while now - start >= v.at do
					v.n = v.n % #v.track.Notes + 1
					local note = v.track.Notes[v.n]
					v.at += note[1] * P.Tempo
					if note[2] and now - start < v.at then
						v.sound.PlaybackSpeed = v.base * 2 ^ (note[2] / 12)
						v.sound.Volume = v.loud * (note[3] or 1)
						v.sound.TimePosition = 0
						v.sound:Play()
					end
				end
			end
			task.wait()
		end
		spot:Destroy()
	end)
end

return Caller
