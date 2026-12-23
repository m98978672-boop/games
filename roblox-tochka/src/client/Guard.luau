--[[
	Клиентская половина античита. Отвечает серверу на «пульс» и заодно проверяет себя:
	не разогнан ли боец, не изменена ли гравитация, нет ли подсветки врагов и раздутых хитбоксов.
	Решение всегда принимает сервер, здесь только сигнал.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Rig = require(Shared.Rig)
local Config = require(Shared.Config)
local answer = require(Shared.Pulse)
local State = require(script.Parent.State)

local Guard = {}

local gravity = workspace.Gravity
local GLOW = { Highlight = true, BoxHandleAdornment = true, BillboardGui = true, SelectionBox = true, SphereHandleAdornment = true }

local function scan(): number
	local mask = 0
	local hum = State.hum
	if State.alive and hum and hum.WalkSpeed > Config.Move.Sprint * 1.2 then
		mask += 1
	end
	if math.abs(workspace.Gravity - gravity) > 1 then
		mask += 2
	end
	local folder = workspace:FindFirstChild("Characters")
	if folder then
		for _, d in folder:GetDescendants() do
			if GLOW[d.ClassName] then
				mask = bit32.bor(mask, 4)
			elseif d:IsA("BasePart") and d.Parent and d.Parent.Parent == folder then
				local size = Rig.Sizes[d.Name]
				if size and (d.Size - size).Magnitude > 0.25 then
					mask = bit32.bor(mask, 8)
				end
			end
		end
	end
	return mask
end

function Guard.start()
	Net.on("Pulse", function(nonce: number)
		Net.send("Pulse", answer(nonce, State.player.UserId), scan())
	end)
end

return Guard
