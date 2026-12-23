--[[
	Телефон «Камикадзе». Звонок слышат все вокруг, и до взрыва есть время: отбежать или застрелить
	звонящего — убитый уже никого не подорвёт. Своих взрыв щадит, как и гранаты.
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

function Caller.dial(ent): boolean
	local w = Arsenal.current(ent)
	if not Damage.Active or not ent.alive or ent.out or ent.reel or ent.using or ent.drag or ent.callAt or not w or w.id ~= "PHONE" then
		return false
	end
	ent.callAt = os.clock() + K.Fuse
	ent.callOf = ent.char
	Room.all("Call", ent.char, K.Fuse)
	for _, near in Entities.living() do
		if near ~= ent and near.root and (near.root.Position - ent.root.Position).Magnitude < K.Radius * 1.6 then
			Damage.scare(near, 0.35)
		end
	end
	return true
end

function Caller.step()
	local now = os.clock()
	for _, ent in table.clone(Entities.list) do
		if ent.callAt then
			if not ent.alive or ent.char ~= ent.callOf or not ent.root or not Damage.Active then
				ent.callAt, ent.callOf = nil, nil
			elseif now >= ent.callAt then
				ent.callAt, ent.callOf = nil, nil
				ent.inv[7] = nil
				local pos = ent.root.Position + Vector3.new(0, 0.3, 0)
				Damage.blast(pos, K.Radius, K.Damage, ent, nil, "Shell")
				if ent.alive then -- снаряд висел на нём самом: шансов нет
					Damage.apply(ent, { amount = 2000, cause = "Blast", from = pos + ent.root.CFrame.LookVector * 0.9, reach = 9, zone = "Chest", part = "UpperTorso", dir = Vector3.new(0, 1, 0), pos = pos })
				end
			end
		end
	end
end

return Caller
