--[[
	Телефон «Камикадзе». Звонок слышат все вокруг, и до взрыва есть время отбежать. Набрал — назад
	дороги нет: убьют звонящего — снаряд рванёт там, где он упал. Своих взрыв щадит, как и гранаты.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Room = require(script.Parent.Room)
local Entities = require(script.Parent.Entities)
local Damage = require(script.Parent.Damage)
local Arsenal = require(script.Parent.Arsenal)

local Caller = {}
local K = Config.Kamikaze
local calls: { any } = {}
Caller.calls = calls

function Caller.dial(ent): boolean
	local w = Arsenal.current(ent)
	if not Damage.Active or not ent.alive or ent.out or ent.reel or ent.using or ent.drag or ent.callAt or not w or w.id ~= "PHONE" then
		return false
	end
	ent.callAt = os.clock() + K.Fuse
	-- звонок живёт отдельно от бойца: гибель, выход из игры и чужие руки его не отменят
	table.insert(calls, { ent = ent, char = ent.char, at = ent.callAt, pos = ent.root.Position })
	Room.all("Call", ent.char, K.Fuse)
	for _, near in Entities.living() do
		if near ~= ent and near.root and (near.root.Position - ent.root.Position).Magnitude < K.Radius * 1.6 then
			Damage.scare(near, 0.35)
		end
	end
	return true
end

-- Телефон ещё звонит: раунд не кончается, пока не рванёт
function Caller.pending(): boolean
	return #calls > 0
end

function Caller.clear()
	for _, call in calls do
		call.ent.callAt = nil
	end
	table.clear(calls)
end

function Caller.step()
	local now = os.clock()
	for i = #calls, 1, -1 do
		local call = calls[i]
		local ent = call.ent
		local same = ent.char == call.char and ent.char ~= nil and ent.root ~= nil
		if same then
			call.pos = ent.root.Position
		end
		if now >= call.at then
			table.remove(calls, i)
			ent.callAt = nil
			local pos = call.pos + Vector3.new(0, 0.3, 0)
			if same then
				ent.inv[7] = nil
			end
			Damage.blast(pos, K.Radius, K.Damage, ent, nil, "Shell")
			if same and ent.alive then -- снаряд висел на нём самом: шансов нет
				Damage.apply(ent, { amount = 2000, cause = "Blast", from = pos + ent.root.CFrame.LookVector * 0.9, reach = 9, zone = "Chest", part = "UpperTorso", dir = Vector3.new(0, 1, 0), pos = pos })
			end
		end
	end
end

return Caller
