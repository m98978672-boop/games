--!strict
-- World Fronts: 2006 — Shared/Remotes.lua
-- Единый список имён RemoteEvent (клиент → сервер и сервер → клиент).
-- ВАЖНО: таблица не замораживается до добавления CLIENT_EVENTS/SERVER_EVENTS
-- (иначе запись новых ключей вызовет ошибку "attempt to modify a readonly table").
local Remotes = {
	-- Клиент → сервер (разрешённые события)
	GetState = true,
	TerritorySelected = true,
	BuildRequest = true,
	RecruitRequest = true,
	TrainRequest = true,
	ArmyOrder = true,
	SelectProposal = true,
	DiplomacyRequest = true,
	SendResources = true,
	SendReinforcements = true,
	AdvisorRequest = true,
	CancelOrder = true,
	ToggleMap = true,
	RequestFocusTerritory = true,
	-- Сервер → клиент
	StateUpdate = true,
	LogEvent = true,
	AdvisorResponse = true,
	ForecastResponse = true,
}

Remotes.CLIENT_EVENTS = table.freeze({
	"GetState", "TerritorySelected", "BuildRequest", "RecruitRequest", "TrainRequest",
	"ArmyOrder", "SelectProposal", "DiplomacyRequest", "SendResources",
	"SendReinforcements", "AdvisorRequest", "CancelOrder", "ToggleMap", "RequestFocusTerritory",
})

Remotes.SERVER_EVENTS = table.freeze({
	"StateUpdate", "LogEvent", "AdvisorResponse", "ForecastResponse",
})

return table.freeze(Remotes)
