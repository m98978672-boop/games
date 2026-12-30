--!strict
-- World Fronts: 2006 — ServerModules/EventService.lua
-- Журнал событий: серверный лог + рассылка клиентам (только текст, без состояния).
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local EventService = {}

EventService.log = {} :: { any }
EventService.MAX_LOG = 200

local function getRemote(): RemoteEvent?
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	if remotes == nil then return nil end
	return remotes:FindFirstChild("LogEvent") :: any
end

function EventService.push(category: string, text: string, nationId: number?)
	local entry = { category = category, text = text, nationId = nationId, time = os.time() }
	table.insert(EventService.log, entry)
	if #EventService.log > EventService.MAX_LOG then
		table.remove(EventService.log, 1)
	end
	local remote = getRemote()
	if remote ~= nil then
		remote:FireAllClients(entry)
	end
	return entry
end

function EventService.recent(n: number): { any }
	local out: { any } = {}
	local start = math.max(1, #EventService.log - n + 1)
	for i = start, #EventService.log do
		table.insert(out, EventService.log[i])
	end
	return out
end

return EventService
