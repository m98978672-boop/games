--[[
	Фонарики. Свет рисует клиент, сервер помнит, у кого он горит: с фонариком видно дальше,
	но и сам светишься в темноте — боты замечают такого раньше. У части ботов есть свои.
]]
local Entities = require(script.Parent.Entities)
local World = require(script.Parent.World)

local Torch = {}
local nextAt = 0

function Torch.set(ent, on: boolean)
	ent.torch = on
	if ent.char then
		ent.char:SetAttribute("Torch", on)
	end
end

function Torch.step()
	local now = os.clock()
	if now < nextAt then
		return
	end
	nextAt = now + 1.5
	for _, ent in Entities.list do
		if not ent.player and ent.alive and ent.root and (ent.seed or ent.id) % 5 < 2 then
			local want = not ent.out and World.gloom(ent.root.Position) > (if ent.torch then 0.25 else 0.4)
			if want ~= (ent.torch == true) then
				Torch.set(ent, want)
			end
		end
	end
end

return Torch
