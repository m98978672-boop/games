--[[
	Разработчик: владелец игры, владелец группы или тот, чей номер вписан в Config.Developers.
	Ему открыто всё: классы, облики, форма, редкие карты. Плейс, открытый файлом в Studio и ещё
	не опубликованный, считает разработчиком любого.
]]
local GroupService = game:GetService("GroupService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Skins = require(Shared.Skins)
local Classes = require(Shared.Classes)

local Owner = {}
local known: { [number]: boolean } = {}

function Owner.is(player: Player): boolean
	local id = player.UserId
	if known[id] ~= nil then
		return known[id]
	end
	local yes, sure = false, true
	if table.find(Config.Developers, id) then
		yes = true
	elseif game.CreatorId == 0 then
		yes = RunService:IsStudio()
	elseif game.CreatorType == Enum.CreatorType.User then
		yes = id == game.CreatorId
	else
		sure = pcall(function()
			yes = GroupService:GetGroupInfoAsync(game.CreatorId).Owner.Id == id
		end)
	end
	if sure then -- не ответил Roblox — спросим в следующий раз
		known[id] = yes
	end
	return yes
end

-- Выдать всё, чего ещё нет. Новое в обновлении придёт само при следующем входе
function Owner.grant(data)
	data.dev = true
	data.coins = math.max(data.coins, 1000000)
	data.jammer = 2
	for _, class in Classes.List do
		if class.Price > 0 then
			data.classes[class.Id] = true
		end
	end
	for _, o in Skins.Outfits do
		data.outfits[o.Id] = true
	end
	for _, list in Skins.Of do
		for _, skin in list do
			data.skins[skin] = math.max(1, data.skins[skin] or 0)
		end
	end
end

return Owner
