--[[
	Оружие на земле. Выпадает из рук убитого, при замене и по клавише G. Лежит с теми же
	патронами и прицелом, что были у хозяина. Подбор на E, пистолет меняет пистолет.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local GunModels = require(Shared.GunModels)
local Weapons = require(Shared.Weapons)
local Arsenal = require(script.Parent.Arsenal)

local Drops = {}
Drops.list = {} :: { any }
local REACH = 7
local MAX = 24

local folder = workspace:FindFirstChild("Drops") or Instance.new("Folder")
folder.Name = "Drops"
folder.Parent = workspace

local function remove(d)
	local i = table.find(Drops.list, d)
	if i then
		table.remove(Drops.list, i)
	end
	d.model:Destroy()
end

function Drops.spawn(w, at: CFrame, push: Vector3)
	local def = Weapons.get(w.id)
	if not def or def.Class == "Bomb" then
		return
	end
	local model = GunModels.world(w.id, if w.optic and def.Optic then def.Optic.Kind else nil, w.skin)
	model.Name = "Drop"
	model:SetAttribute("Name", def.Name)
	model:SetAttribute("Mag", w.mag)
	model:SetAttribute("Reserve", w.reserve)
	local handle = model.PrimaryPart :: BasePart
	-- одна простая коробка вместо десятков деталей: физика почти бесплатна
	local pts = GunModels.points(w.id)
	local len = if def.Class == "Grenade" then 0.4 else math.max(0.9, -pts.muzzle.Z + 0.8)
	local box = Instance.new("Part")
	box.Name = "Box"
	box.Size = Vector3.new(0.24, 0.55, len)
	box.Transparency = 1
	box.CanTouch = false
	box.CanQuery = false
	box.CollisionGroup = "Debris"
	box.CustomPhysicalProperties = PhysicalProperties.new(2, 0.8, 0.1)
	box.CFrame = handle.CFrame * CFrame.new(0, 0, pts.muzzle.Z / 2 + 0.2)
	local weld = Instance.new("Weld")
	weld.Part0, weld.Part1 = handle, box
	weld.C0 = CFrame.new(0, 0, pts.muzzle.Z / 2 + 0.2)
	weld.Parent = box
	box.Parent = model
	for _, p in model:GetDescendants() do
		if p:IsA("BasePart") and p ~= box then
			p.CollisionGroup = "Debris"
		end
	end
	model:PivotTo(at)
	model.Parent = folder
	handle.AssemblyLinearVelocity = push
	handle.AssemblyAngularVelocity = Vector3.new(math.random(-6, 6), math.random(-6, 6), math.random(-6, 6))
	local d = { model = model, handle = handle, item = w, at = os.clock() }
	table.insert(Drops.list, d)
	if #Drops.list > MAX then
		remove(Drops.list[1])
	end
	-- улеглось — закрепляем
	task.delay(3.5, function()
		if model.Parent then
			for _, p in model:GetDescendants() do
				if p:IsA("BasePart") then
					p.Anchored = true
				end
			end
		end
	end)
end

local function hands(ent): CFrame
	return ent.root.CFrame * CFrame.new(0.3, 0.2, -1.2) * CFrame.Angles(0, math.rad(20), math.rad(70))
end

-- Убит: на землю падает лучшее, что было. true — если выпало то, что он держал
function Drops.fromBody(ent): boolean
	local slot = if ent.inv[1] then 1 else 2
	local w = ent.inv[slot]
	if not w or not ent.root then
		return false
	end
	ent.inv[slot] = nil
	Drops.spawn(w, hands(ent), ent.root.AssemblyLinearVelocity * 0.5 + Vector3.new(math.random(-3, 3), 5, math.random(-3, 3)))
	return ent.slot == slot
end

-- G: бросить то, что в руках, — оружие, пистолет, гранату по одной. Заряд бросает Objective
function Drops.throw(ent)
	local w, def = Arsenal.current(ent)
	if not ent.alive or not ent.root or not w or def.Class == "Bomb" or ent.using then
		return
	end
	local slot = ent.slot
	if def.Class == "Grenade" and w.mag > 1 then
		w.mag -= 1
		w = { id = w.id, mag = 1, reserve = 0, optic = false, fresh = false }
	else
		ent.inv[slot] = nil
	end
	Drops.spawn(w, hands(ent), ent.root.CFrame.LookVector * 17 + Vector3.new(0, 9, 0))
	if not ent.inv[slot] then
		Arsenal.best(ent)
	end
	Arsenal.sync(ent)
end

function Drops.near(pos: Vector3, reach: number, want: ((any) -> boolean)?)
	local best, bestDist = nil, reach
	for _, d in Drops.list do
		if d.handle.Parent then
			local dist = (d.handle.Position - pos).Magnitude
			if dist < bestDist and (not want or want(d)) then
				best, bestDist = d, dist
			end
		end
	end
	return best
end

function Drops.take(ent, chosen: any?): boolean
	if not ent.alive or ent.out or ent.drag or not ent.root or ent.using then
		return false
	end
	local d = chosen or Drops.near(ent.root.Position, REACH)
	if not d or not d.model.Parent or (d.handle.Position - ent.root.Position).Magnitude > REACH + 1 then
		return false
	end
	local def = Weapons.get(d.item.id)
	local slot = Weapons.slot(def)
	local old = ent.inv[slot]
	if old and def.Class == "Grenade" and old.id == d.item.id then
		if old.mag >= def.Carry then
			return false
		end
		remove(d)
		old.mag += 1
		Arsenal.sync(ent)
		return true
	end
	remove(d)
	if old then
		Drops.spawn(old, hands(ent), ent.root.CFrame.LookVector * 5 + Vector3.new(0, 4, 0))
	end
	d.item.fresh = false
	ent.inv[slot] = d.item
	if def.Class == "Grenade" then
		Arsenal.sync(ent)
	else
		Arsenal.equip(ent, slot)
	end
	return true
end

-- Забрать с земли именно эту вещь (возврат покупки)
function Drops.reclaim(item): boolean
	for _, d in Drops.list do
		if d.item == item then
			remove(d)
			return true
		end
	end
	return false
end

function Drops.clear()
	for _, d in Drops.list do
		d.model:Destroy()
	end
	table.clear(Drops.list)
end

return Drops
