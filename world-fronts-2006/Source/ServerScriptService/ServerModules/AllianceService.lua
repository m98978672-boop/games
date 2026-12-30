--!strict
-- World Fronts: 2006 — ServerModules/AllianceService.lua
-- Альянсы: серверные объекты, совместные кампании, исключение участников.
local EventService = require(script.Parent.EventService)

local AllianceService = {}

AllianceService.alliances = {} :: { [number]: any }
AllianceService.nextId = 1

function AllianceService.create(name: string, founder: any): any
	local id = AllianceService.nextId
	AllianceService.nextId += 1
	local alliance = { id = id, name = name, members = { founder.id }, createdAt = os.time() }
	AllianceService.alliances[id] = alliance
	table.insert(founder.alliances, id)
	EventService.push("diplomacy", founder.name .. " founded alliance " .. name, founder.id)
	return alliance
end

function AllianceService.join(alliance: any, nation: any): boolean
	for _, m in ipairs(alliance.members) do
		if m == nation.id then return false end
	end
	table.insert(alliance.members, nation.id)
	table.insert(nation.alliances, alliance.id)
	EventService.push("diplomacy", nation.name .. " joined " .. alliance.name, nation.id)
	return true
end

function AllianceService.leave(alliance: any, nation: any): boolean
	for i, m in ipairs(alliance.members) do
		if m == nation.id then
			table.remove(alliance.members, i)
			for j, aid in ipairs(nation.alliances) do
				if aid == alliance.id then table.remove(nation.alliances, j) break end
			end
			if #alliance.members == 0 then
				AllianceService.alliances[alliance.id] = nil
			end
			return true
		end
	end
	return false
end

function AllianceService.kick(alliance: any, kicker: any, targetId: number): boolean
	local isMember = false
	for _, m in ipairs(alliance.members) do
		if m == kicker.id then isMember = true break end
	end
	if not isMember then return false end
	local DataService = require(script.Parent.DataService)
	local target = DataService.getNation(targetId)
	if target == nil then return false end
	return AllianceService.leave(alliance, target)
end

function AllianceService.get(id: number): any
	return AllianceService.alliances[id]
end

function AllianceService.all(): { any }
	local out: { any } = {}
	for _, a in pairs(AllianceService.alliances) do table.insert(out, a) end
	return out
end

function AllianceService.areAllied(a: number, b: number): boolean
	for _, alliance in pairs(AllianceService.alliances) do
		local hasA, hasB = false, false
		for _, m in ipairs(alliance.members) do
			if m == a then hasA = true end
			if m == b then hasB = true end
		end
		if hasA and hasB then return true end
	end
	return false
end

return AllianceService
