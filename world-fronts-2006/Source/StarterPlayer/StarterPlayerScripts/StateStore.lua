--!strict
-- World Fronts: 2006 — StarterPlayerScripts/StateStore.lua
-- Клиентское хранилище последнего серверного снапшота (только чтение, копии).
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local StateStore = {}

StateStore.state = nil :: any
StateStore.lastUpdate = 0
StateStore.listeners = {} :: { (any) -> () }

local function fire(snapshot: any)
	for _, fn in ipairs(StateStore.listeners) do
		task.spawn(function()
			local ok, err = pcall(fn, snapshot)
			if not ok then warn("[StateStore] listener error: " .. tostring(err)) end
		end)
	end
end

function StateStore.set(snapshot: any)
	if type(snapshot) ~= "table" then return end
	StateStore.state = snapshot
	StateStore.lastUpdate = os.clock()
	fire(snapshot)
end

function StateStore.get(): any
	return StateStore.state
end

function StateStore.subscribe(fn: (any) -> ()): () -> ()
	table.insert(StateStore.listeners, fn)
	if StateStore.state ~= nil then
		task.spawn(function()
			pcall(fn, StateStore.state)
		end)
	end
	return function()
		for i, other in ipairs(StateStore.listeners) do
			if other == fn then
				table.remove(StateStore.listeners, i)
				break
			end
		end
	end
end

function StateStore.me(): any
	local s = StateStore.state
	return s ~= nil and s.me or nil
end

function StateStore.territory(id: number): any
	local s = StateStore.state
	if s == nil or s.territories == nil then return nil end
	for _, t in ipairs(s.territories) do
		if t.id == id then return t end
	end
	return nil
end

function StateStore.nation(id: number): any
	local s = StateStore.state
	if s == nil or s.nations == nil then return nil end
	for _, n in ipairs(s.nations) do
		if n.id == id then return n end
	end
	return nil
end

function StateStore.ready(): RemoteEvent?
	local folder = ReplicatedStorage:FindFirstChild("Remotes")
	if folder == nil then return nil end
	local ev = folder:FindFirstChild("StateUpdate")
	if ev == nil or not ev:IsA("RemoteEvent") then return nil end
	return ev
end

function StateStore.init()
	local folder = ReplicatedStorage:WaitForChild("Remotes", 30)
	if folder == nil then
		warn("[StateStore] Remotes folder missing")
		return
	end
	local update = folder:WaitForChild("StateUpdate", 30)
	if update ~= nil and update:IsA("RemoteEvent") then
		update.OnClientEvent:Connect(function(snapshot: any)
			StateStore.set(snapshot)
		end)
	end
	local getState = folder:WaitForChild("GetState", 30)
	if getState ~= nil and getState:IsA("RemoteEvent") then
		getState:FireServer()
	end
end

return StateStore
