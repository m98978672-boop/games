--[[
	Последний рубеж. Боец остался один против троих и больше, в руках пистолет, нажата U.
	Его трясёт, он бормочет, бросает оружие, экран гаснет — раунд уходит противнику.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Phrases = require(Shared.Phrases)
local Lang = require(Shared.Lang)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local Voice = require(script.Parent.Voice)
local Cam = require(script.Parent.Cam)
local Ragdoll = require(script.Parent.Ragdoll)

local Yield = {}
local black: any
local rng = Random.new()

-- Можно ли сейчас сдаться: то же условие проверяет сервер
function Yield.ready(): boolean
	local team = State.team()
	if not State.alive or not team or State.current() ~= "Live" or State.slot ~= 2 or not State.weapon or State.attr("Out") > 0 then
		return false
	end
	if (State.char:GetAttribute("Busy") or "") ~= "" or (State.char:GetAttribute("Drag") or "") ~= "" then
		return false
	end
	local foe = Config.Teams[team].Enemy
	return (State.match:GetAttribute("Alive" .. team) or 0) == 1 and (State.match:GetAttribute("Alive" .. foe) or 0) > 2
end

function Yield.press()
	if Yield.ready() then
		Net.send("Yield")
	end
end

function Yield.start()
	local root = UI.screen("Yield", 12, 760)
	black = UI.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = UI.C.black, BackgroundTransparency = 1, Parent = root })
	Net.on("Blackout", function(len: number)
		local char = State.char
		if not char then
			return
		end
		local lines = table.clone(Phrases.Yield)
		for i = 0, 2 do
			local line = table.remove(lines, rng:NextInteger(1, #lines))
			task.delay(0.1 + i * len * 0.32, function()
				if State.char == char and State.alive then
					Audio.voice(char, "moan", 0.7)
					Voice.of(char, line)
					Ragdoll.said(Lang.t(line))
				end
			end)
		end
		task.spawn(function() -- дрожь в руках и частое дыхание
			local stop = os.clock() + len
			while os.clock() < stop and State.char == char and State.alive and char:GetAttribute("Busy") == "Yield" do
				Cam.shake(0.12 + rng:NextNumber() * 0.12)
				task.wait(0.11)
			end
			if State.char == char and State.alive and os.clock() < stop - 0.2 then
				UI.tween(black, 0.3, { BackgroundTransparency = 1 }) -- передумал или сбили
			end
		end)
		task.delay(len * 0.55, function()
			if State.char == char and char:GetAttribute("Busy") == "Yield" then
				UI.tween(black, len * 0.4, { BackgroundTransparency = 0 })
				task.delay(len * 0.45 + 1.2, function()
					UI.tween(black, 0.8, { BackgroundTransparency = 1 })
				end)
			end
		end)
	end)
	State.Spawned:Connect(function()
		black.BackgroundTransparency = 1
	end)
end

return Yield
