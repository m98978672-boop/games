--[[
	Справочник серверов. Каждые несколько секунд сервер кладёт в MemoryStore, кто у него ждёт и какие матчи
	идут, и читает то же самое про остальных. По этим записям игрока переводят туда, где его матч уже есть.
	После обновления старые серверы ещё живут, пока в них играют: с другой версией не водимся вовсе.
	Если хранилище недоступно (Studio, сбой), игра просто живёт одним сервером.
]]
local MemoryStoreService = game:GetService("MemoryStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TeleportService = game:GetService("TeleportService")

local Directory = {}
Directory.others = {} :: { [string]: any } -- JobId → запись
Directory.failed = function(_player: Player) end -- перевод сорвался. Подставляет Lobby

local LIFE = 45
local FRESH = 25 -- запись старше считаем закрывшимся сервером
local map: any = nil
pcall(function()
	map = MemoryStoreService:GetSortedMap("TochkaServers_v1")
end)

-- mine: { n, max, free, q = { ["режим|карта"] = ждут }, h = { { mode, map, free, t, g } } }
function Directory.sync(mine: any)
	if not map or game.JobId == "" then
		return
	end
	mine.at, mine.v = os.time(), game.PlaceVersion
	pcall(function()
		map:SetAsync(game.JobId, mine, LIFE)
	end)
	local ok, rows = pcall(function()
		return map:GetRangeAsync(Enum.SortDirection.Ascending, 100)
	end)
	if ok and type(rows) == "table" then
		local fresh = {}
		for _, row in rows do
			local v = row.value
			if row.key ~= game.JobId and type(v) == "table" and os.time() - (v.at or 0) < FRESH and v.v == game.PlaceVersion then
				fresh[row.key] = v
			end
		end
		Directory.others = fresh
	end
end

function Directory.leave()
	if map and game.JobId ~= "" then
		pcall(function()
			map:RemoveAsync(game.JobId)
		end)
	end
end

-- Перевести игроков на другой сервер вместе с их поиском
function Directory.move(players: { Player }, job: string, seek: any): boolean
	if RunService:IsStudio() or #players == 0 then
		return false
	end
	return (pcall(function()
		local options = Instance.new("TeleportOptions")
		options.ServerInstanceId = job
		options:SetTeleportData({ seek = seek })
		TeleportService:TeleportAsync(game.PlaceId, players, options)
	end))
end

function Directory.start()
	TeleportService.TeleportInitFailed:Connect(function(player)
		if player.Parent == Players then
			Directory.failed(player)
		end
	end)
end

return Directory
