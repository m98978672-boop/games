--!strict
-- World Fronts: 2006 — ServerModules/SaveService.lua
-- DataStore с SessionLock (UpdateAsync), retries, timeout, fallback для Studio.
--_sessionLock: { owner = jobId, acquiredAt = os.time(), expiresAt = os.time()+120 }
local DataStoreService = game:GetService("DataStoreService")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local MigrationService = require(script.Parent.MigrationService)
local EventService = require(script.Parent.EventService)

local SaveService = {}

local STORE_NAME = "WorldFronts2006_v1"
local LOCK_KEY = "SessionLock_WorldFronts2006"
local LOCK_TTL = 120
local MAX_RETRIES = 3
local store: DataStore? = nil
local memoryFallback: { [string]: any } = {}
local memoryLock: any = nil
local locks: { [number]: boolean } = {}
local OWNER = game.JobId
if OWNER == "" then OWNER = "Studio_" .. tostring(os.time()) end

local function getStore(): DataStore?
	if store ~= nil then return store end
	local ok, s = pcall(function()
		return DataStoreService:GetDataStore(STORE_NAME)
	end)
	if ok then store = s end
	return store
end

function SaveService.isFallback(): boolean
	return getStore() == nil
end

-- SessionLock: захват глобальной блокировки сессии через UpdateAsync.
function SaveService.acquireSessionLock(): boolean
	local s = getStore()
	if s == nil then
		if memoryLock ~= nil and memoryLock.owner ~= OWNER and (memoryLock.expiresAt or 0) > os.time() then
			return false
		end
		memoryLock = { owner = OWNER, acquiredAt = os.time(), expiresAt = os.time() + LOCK_TTL }
		return true
	end
	local ok, result = pcall(function()
		return s:UpdateAsync(LOCK_KEY, function(old: any)
			if old ~= nil and type(old) == "table" then
				if old.owner ~= OWNER and (old.expiresAt or 0) > os.time() then
					return nil -- Abort update: занято другой сессией
				end
			end
			return { owner = OWNER, acquiredAt = os.time(), expiresAt = os.time() + LOCK_TTL }
		end)
	end)
	if ok and result ~= nil then return true end
	return false
end

function SaveService.releaseSessionLock()
	local s = getStore()
	if s == nil then
		if memoryLock ~= nil and memoryLock.owner == OWNER then memoryLock = nil end
		return
	end
	pcall(function()
		s:UpdateAsync(LOCK_KEY, function(old: any)
			if old ~= nil and type(old) == "table" and old.owner == OWNER then
				return nil
			end
			return old
		end)
	end)
end

-- Продление блокировки (вызывается из SaveHeartbeat).
function SaveService.heartbeatSessionLock(): boolean
	local s = getStore()
	if s == nil then
		if memoryLock == nil then memoryLock = { owner = OWNER, expiresAt = os.time() + LOCK_TTL } end
		memoryLock.expiresAt = os.time() + LOCK_TTL
		return true
	end
	local ok = pcall(function()
		s:UpdateAsync(LOCK_KEY, function(old: any)
			if old ~= nil and type(old) == "table" and old.owner == OWNER then
				old.expiresAt = os.time() + LOCK_TTL
				return old
			end
			if old == nil then
				return { owner = OWNER, acquiredAt = os.time(), expiresAt = os.time() + LOCK_TTL }
			end
			return nil
		end)
	end)
	return ok
end

function SaveService.load(userId: number): any
	local key = "nation_" .. tostring(userId)
	local s = getStore()
	if s == nil then
		local data = memoryFallback[key]
		if data == nil then return nil end
		return MigrationService.migrate(data)
	end
	local ok, data = pcall(function()
		return s:GetAsync(key)
	end)
	if not ok or data == nil then return nil end
	return MigrationService.migrate(data)
end

function SaveService.save(userId: number, data: any): boolean
	data.version = Config.SCHEMA_VERSION
	data.savedAt = os.time()
	local key = "nation_" .. tostring(userId)
	local s = getStore()
	if s == nil then
		memoryFallback[key] = MigrationService.migrate(data)
		return true
	end
	if locks[userId] then return false end
	locks[userId] = true
	local success = false
	for attempt = 1, MAX_RETRIES do
		local ok, err = pcall(function()
			s:UpdateAsync(key, function(old: any)
				-- SessionLock: не перезаписывать более свежую запись другой сессии
				if old ~= nil and type(old) == "table" and (old.savedAt or 0) > (data.savedAt or 0) then
					return old
				end
				return data
			end)
		end)
		if ok then
			success = true
			break
		else
			warn("[SaveService] retry " .. tostring(attempt) .. ": " .. tostring(err))
			task.wait(1 * attempt)
		end
	end
	locks[userId] = false
	return success
end

function SaveService.serializeNation(nation: any): any
	local armies: { any } = {}
	for _, a in ipairs(nation.armies) do
		table.insert(armies, {
			id = a.id, unitType = a.unitType, count = a.count, level = a.level,
			health = a.health, morale = a.morale, experience = a.experience,
			supply = a.supply, locationId = a.locationId, order = a.order,
			cooldown = a.cooldown,
		})
	end
	local territories: { any } = {}
	for _, tid in ipairs(nation.territories) do
		table.insert(territories, tid)
	end
	local proposals: { any } = {}
	for _, p in ipairs(nation.proposals) do
		if not p.resolved then
			table.insert(proposals, p)
		end
	end
	return {
		version = Config.SCHEMA_VERSION,
		userId = nation.userId,
		name = nation.name,
		color = nation.color,
		resources = nation.resources,
		territories = territories,
		armies = armies,
		relations = nation.relations,
		alliances = nation.alliances,
		reputation = nation.reputation,
		stats = nation.stats,
		taxRate = nation.taxRate,
		proposals = proposals,
		resolvedProposals = nation.resolvedProposals,
		equalization = nation.equalization or {},
		difficulty = nation.difficulty,
		aiControlled = nation.aiControlled,
		started = true,
		savedAt = os.time(),
	}
end

-- Восстановление состояния из данных (использует те же сервисы).
function SaveService.restoreNation(data: any): any
	local DataService = require(script.Parent.DataService)
	local MapService = require(script.Parent.MapService)
	local TerritoryService = require(script.Parent.TerritoryService)
	local ArmyService = require(script.Parent.ArmyService)
	local color = data.color
	if type(color) ~= "userdata" or typeof(color) ~= "Color3" then
		color = Config.NATION_COLORS[(data.userId or 1) % #Config.NATION_COLORS + 1]
	end
	local nation = DataService.createNation(
		data.name or ("Nation " .. tostring(data.userId)),
		color, data.userId, data.aiControlled == true, data.difficulty or Config.DEFAULT_DIFFICULTY
	)
	nation.started = true
	nation.resources = MigrationService.fillResources(data.resources)
	nation.relations = data.relations or {}
	nation.alliances = data.alliances or {}
	nation.reputation = data.reputation or 0
	nation.stats = data.stats or nation.stats
	nation.taxRate = data.taxRate or 1.0
	nation.resolvedProposals = data.resolvedProposals or {}
	nation.proposals = data.proposals or {}
	nation.equalization = data.equalization or {}
	for _, tid in ipairs(data.territories or {}) do
		local terr = MapService.getTerritory(tid)
		if terr ~= nil and terr.ownerId == nil then
			terr.ownerId = nation.id
			table.insert(nation.territories, tid)
			MapService.setOwnerVisual(tid, nation.color)
		end
	end
	-- Если все сохранённые территории уже заняты, государство получит новую стартовую зону
	if #nation.territories == 0 then
		local freeSlot = DataService.claimStartSlot()
		if freeSlot ~= nil then
			TerritoryService.assignStartTerritories(nation, freeSlot)
		end
	end
	for _, ad in ipairs(data.armies or {}) do
		if Config.UNITS[ad.unitType] ~= nil and (ad.count or 0) > 0 then
			local army = {
				id = DataService.newArmyId(), unitType = ad.unitType, count = ad.count,
				level = ad.level or 1, health = ad.health or 100, morale = ad.morale or 80,
				experience = ad.experience or 0, supply = ad.supply or 100,
				locationId = (function()
					local loc = ad.locationId
					local t = loc ~= nil and MapService.getTerritory(loc) or nil
					if t == nil or (t.ownerId ~= nil and t.ownerId ~= nation.id) then
						return nation.territories[1] or 0
					end
					return loc
				end)(),
				targetId = nil, order = "Idle", progress = 0, path = {}, pathIndex = 1,
				cooldown = 0, ownerId = nation.id, allianceContribution = 0,
			}
			table.insert(nation.armies, army)
			ArmyService.spawnModel(army, nation)
		end
	end
	TerritoryService.recalcAll()
	EventService.push("system", "Restored nation " .. nation.name, nation.id)
	return nation
end

function SaveService.clearMemory()
	memoryFallback = {}
	memoryLock = nil
end

return SaveService
