--[[
	Звонок «Камикадзе»: пищат кнопки, играет мелодия, по телу бежит дрожь — и взрыв.
	Мелодия своя, играет по нотам из Sounds.Phone.Notes. Песню «Мобильник» игра сама вставить не может:
	права у её авторов. Есть запись, на которую у вас есть права, — впишите номер в Sounds.Phone.Song.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Net = require(Shared.Net)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local Cam = require(script.Parent.Cam)

local Caller = {}

function Caller.start()
	Net.on("Call", function(char: Model?, fuse: number)
		local torso = char and char:FindFirstChild("UpperTorso") :: BasePart?
		if not char or not torso then
			return
		end
		Audio.at(Sounds.Phone.Dial, torso.Position, { max = 70, min = 5 })
		task.wait(0.7)
		if not torso.Parent or (char:GetAttribute("HP") or 0) <= 0 then
			return
		end
		-- звук висит на теле: упадёт боец — смолкнет и мелодия
		local own, P = Sounds.Phone.Song, Sounds.Phone
		local song = Audio.attach(torso, own or P.Beep, 170, 12)
		song.PlaybackSpeed = if own then own[2] else 1
		local lamp = Instance.new("PointLight")
		lamp.Color, lamp.Range, lamp.Shadows = Color3.fromRGB(150, 230, 120), 7, false
		lamp.Parent = torso
		local stop = os.clock() + fuse - 0.7
		local note, noteAt = 0, 0
		while os.clock() < stop and torso.Parent and (char:GetAttribute("HP") or 0) > 0 do
			local left = math.clamp((stop - os.clock()) / fuse, 0, 1)
			lamp.Brightness = if math.sin(os.clock() * (10 + 26 * (1 - left))) > 0 then 2.4 else 0.2
			if char == State.char then
				Cam.shake(0.05 + 0.3 * (1 - left))
			end
			if not own and os.clock() >= noteAt then -- один писк на разной высоте складывается в мелодию
				noteAt = math.max(noteAt, os.clock() - 0.05)
				note = note % #P.Notes + 1
				noteAt += P.Notes[note][1] * P.Tempo
				song.PlaybackSpeed = 2 ^ (P.Notes[note][2] / 12)
				song.TimePosition = 0
				song:Play()
			end
			task.wait()
		end
		song:Destroy()
		lamp:Destroy()
	end)
end

return Caller
