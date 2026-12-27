--!strict
--!nocheck
--[[
	GameConfig — настройки переезда между плейсами для LobbyManager.
	Этот ModuleScript находится в ReplicatedStorage/Shared вместе с Config/Net.
	Значения по умолчанию безопасны для Studio: матч остаётся в текущем плейсе.
]]

local GameConfig = {
	MatchPlaceId = 0,
	UsePlaceTeleport = false,
	HubCapacity = 30,
	SquadSize = 4,
}

return GameConfig
