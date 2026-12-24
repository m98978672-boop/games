--[[
	Все сетевые каналы игры. Сервер создаёт их при запуске, клиент ждёт появления.
	Снаружи нужны только Net.on / Net.send (клиент) и Net.on / Net.to / Net.all (сервер).
	На сервере Net.on вызывает не напрямую игра, а AntiCheat.bind: он проверяет частоту и типы.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")

local RELIABLE, FAST = "RemoteEvent", "UnreliableRemoteEvent"

local CHANNELS = {
	-- клиент → сервер
	Fire = RELIABLE,
	State = FAST,
	Reload = RELIABLE,
	Equip = RELIABLE,
	Optic = RELIABLE,
	Use = RELIABLE,
	Throw = RELIABLE,
	Drop = RELIABLE,
	Buy = RELIABLE,
	Search = RELIABLE,
	Join = RELIABLE,
	Leave = RELIABLE,
	Train = RELIABLE,
	Say = RELIABLE,
	Settings = RELIABLE,
	Refund = RELIABLE,
	Heal = RELIABLE,
	Drag = RELIABLE,
	Shield = RELIABLE,
	Plea = RELIABLE,
	Yield = RELIABLE,
	Torch = RELIABLE,
	Call = RELIABLE,
	Aid = RELIABLE,
	Tell = RELIABLE,
	Again = RELIABLE,
	DroneMove = FAST,
	-- в обе стороны
	Pulse = RELIABLE,
	Drone = RELIABLE,
	Shop = RELIABLE,
	Board = RELIABLE,
	-- сервер → клиент
	Shot = FAST,
	BodyHit = RELIABLE,
	Confirm = RELIABLE,
	Hurt = RELIABLE,
	Inventory = RELIABLE,
	Spawned = RELIABLE,
	Death = RELIABLE,
	Feed = RELIABLE,
	Announce = RELIABLE,
	Radio = RELIABLE,
	Blast = RELIABLE,
	Blaze = RELIABLE,
	Trail = RELIABLE,
	Nade = RELIABLE,
	NadeEnd = RELIABLE,
	Flash = RELIABLE,
	Smash = RELIABLE,
	Slab = RELIABLE,
	Mended = RELIABLE,
	Mine = RELIABLE,
	Mines = RELIABLE,
	Wreck = RELIABLE,
	Out = RELIABLE,
	Load = RELIABLE,
	Speech = RELIABLE,
	Blackout = RELIABLE,
	Wave = RELIABLE,
	Profile = RELIABLE,
	Setback = RELIABLE,
	Push = RELIABLE,
	Task = RELIABLE,
	-- приманки: честный клиент их никогда не вызывает, см. AntiCheat
	GiveMoney = RELIABLE,
	SetHealth = RELIABLE,
	AdminCommand = RELIABLE,
	UnlockAll = RELIABLE,
}

local Net = {}
Net.Honeypots = { "GiveMoney", "SetHealth", "AdminCommand", "UnlockAll" }

local isServer = RunService:IsServer()
local folder: Instance

if isServer then
	local found = ReplicatedStorage:FindFirstChild("Net")
	if found then
		folder = found
	else
		folder = Instance.new("Folder")
		folder.Name = "Net"
		for name, class in CHANNELS do
			local remote = Instance.new(class)
			remote.Name = name
			remote.Parent = folder
		end
		folder.Parent = ReplicatedStorage
	end
else
	folder = ReplicatedStorage:WaitForChild("Net")
end

local cache = {}
function Net.get(name: string): any
	local remote = cache[name]
	if not remote then
		assert(CHANNELS[name], "Нет такого канала: " .. name)
		remote = folder:WaitForChild(name)
		cache[name] = remote
	end
	return remote
end

function Net.on(name: string, fn: (...any) -> ())
	local remote = Net.get(name)
	if isServer then
		return remote.OnServerEvent:Connect(fn)
	end
	return remote.OnClientEvent:Connect(fn)
end

-- клиент
function Net.send(name: string, ...: any)
	Net.get(name):FireServer(...)
end

-- сервер
function Net.to(player: Player?, name: string, ...: any)
	if player and player.Parent then
		Net.get(name):FireClient(player, ...)
	end
end

function Net.all(name: string, ...: any)
	Net.get(name):FireAllClients(...)
end

function Net.except(skip: Player?, name: string, ...: any)
	local remote = Net.get(name)
	for _, player in Players:GetPlayers() do
		if player ~= skip then
			remote:FireClient(player, ...)
		end
	end
end

return Net
