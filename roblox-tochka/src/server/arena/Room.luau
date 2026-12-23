--[[
	Зал: место одного матча на сервере. Папка arena клонируется на каждый матч целиком, поэтому у зала
	свои бойцы, пули, боты и счёт, и залы не знают друг о друге. Карты разнесены по горизонтали.

	Модель зала в Workspace видят только его игроки: ModelStreamingMode = PersistentPerPlayer.
	Остальным сервер её не присылает, и чужой матч ничего не стоит ни их сети, ни видеокарте.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)

local Room = {}
Room.index = script.Parent:GetAttribute("Index") or 1
Room.origin = script.Parent:GetAttribute("Origin") or Vector3.zero
Room.players = {} :: { Player }

local function make(class: string, name: string, parent: Instance): any
	local it = Instance.new(class)
	it.Name = name
	it.Parent = parent
	return it
end

Room.model = make("Model", "Hall" .. Room.index, workspace) :: Model
pcall(function()
	Room.model.ModelStreamingMode = Enum.ModelStreamingMode.PersistentPerPlayer
end)
Room.Characters = make("Folder", "Characters", Room.model) :: Folder
Room.Drops = make("Folder", "Drops", Room.model) :: Folder
Room.Drones = make("Folder", "Drones", Room.model) :: Folder
Room.folder = make("Folder", "Hall" .. Room.index, ReplicatedStorage) :: Folder

function Room.join(player: Player)
	if table.find(Room.players, player) then
		return
	end
	table.insert(Room.players, player)
	pcall(function()
		Room.model:AddPersistentPlayer(player)
	end)
end

function Room.leave(player: Player)
	local i = table.find(Room.players, player)
	if i then
		table.remove(Room.players, i)
		pcall(function()
			Room.model:RemovePersistentPlayer(player)
		end)
	end
end

function Room.except(skip: Player?, name: string, ...: any)
	for _, player in Room.players do
		if player ~= skip then
			Net.to(player, name, ...)
		end
	end
end

function Room.all(name: string, ...: any)
	Room.except(nil, name, ...)
end

return Room
