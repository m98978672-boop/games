--!strict
-- World Fronts: 2006 — ServerModules/WarService.lua
-- Войны, мир, перемирия. Атака разрешена только при AtWar/Hostile.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local EventService = require(script.Parent.EventService)

local WarService = {}

WarService.truces = {} :: { [string]: number } -- "a_b" -> expiry time

local function key(a: number, b: number): string
	return tostring(math.min(a, b)) .. "_" .. tostring(math.max(a, b))
end

function WarService.isAtWar(a: number, b: number): boolean
	local DataService = require(script.Parent.DataService)
	local na = DataService.getNation(a)
	local nb = DataService.getNation(b)
	if na == nil or nb == nil then return false end
	return (na.relations[b] == "AtWar") or (nb.relations[a] == "AtWar")
end

function WarService.isNationAtWar(nationId: number): boolean
	local DataService = require(script.Parent.DataService)
	local n = DataService.getNation(nationId)
	if n == nil then return false end
	for otherId, rel in pairs(n.relations) do
		if rel == "AtWar" then return true end
	end
	return false
end

function WarService.declareWar(a: any, b: any): boolean
	if WarService.isTruceActive(a.id, b.id) then return false end
	a.relations[b.id] = "AtWar"
	b.relations[a.id] = "AtWar"
	EventService.push("war", a.name .. " declared war on " .. b.name, a.id)
	return true
end

function WarService.makePeace(a: any, b: any): boolean
	a.relations[b.id] = "Neutral"
	b.relations[a.id] = "Neutral"
	WarService.truces[key(a.id, b.id)] = os.time() + 300 -- перемирие 5 мин
	EventService.push("diplomacy", a.name .. " signed peace with " .. b.name, a.id)
	return true
end

function WarService.setTruce(aId: number, bId: number, seconds: number)
	WarService.truces[key(aId, bId)] = os.time() + seconds
end

function WarService.isTruceActive(aId: number, bId: number): boolean
	local exp = WarService.truces[key(aId, bId)]
	return exp ~= nil and exp > os.time()
end

function WarService.canAttack(attacker: any, defender: any): boolean
	if attacker.id == defender.id then return false end
	if WarService.isTruceActive(attacker.id, defender.id) then return false end
	local rel = attacker.relations[defender.id] or "Neutral"
	if rel == "Allied" or rel == "Friendly" then return false end
	return rel == "AtWar" or rel == "Hostile"
end

return WarService
