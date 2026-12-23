--[[
	Звонок «Камикадзе»: пищат кнопки, играет мелодия, по телу бежит дрожь — и взрыв.
	Мелодия берётся из Sounds.Phone. Песню «Мобильник» игра сама вставить не может: права у её
	авторов. Есть запись, на которую у вас есть права, — загрузите её и впишите номер в Sounds.Phone.Song.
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
		local song = Audio.attach(torso, Sounds.Phone.Song, 170, 12)
		song.PlaybackSpeed = Sounds.Phone.Song[2]
		local lamp = Instance.new("PointLight")
		lamp.Color, lamp.Range, lamp.Shadows = Color3.fromRGB(150, 230, 120), 7, false
		lamp.Parent = torso
		local stop = os.clock() + fuse - 0.7
		while os.clock() < stop and torso.Parent and (char:GetAttribute("HP") or 0) > 0 do
			local left = math.clamp((stop - os.clock()) / fuse, 0, 1)
			lamp.Brightness = if math.sin(os.clock() * (10 + 26 * (1 - left))) > 0 then 2.4 else 0.2
			if char == State.char then
				Cam.shake(0.05 + 0.3 * (1 - left))
			end
			task.wait(0.05)
		end
		song:Destroy()
		lamp:Destroy()
	end)
end

return Caller
