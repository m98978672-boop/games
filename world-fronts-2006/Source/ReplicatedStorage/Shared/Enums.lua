--!strict
-- World Fronts: 2006 — Shared/Enums.lua
local Enums = {}

Enums.Relation = {
	Allied = "Allied",
	Friendly = "Friendly",
	Neutral = "Neutral",
	Suspicious = "Suspicious",
	Hostile = "Hostile",
	AtWar = "AtWar",
}

Enums.GameState = {
	Preparing = "Preparing",
	Playing = "Playing",
	Paused = "Paused",
	GameOver = "GameOver",
}

Enums.OrderType = {
	Idle = "Idle",
	Move = "Move",
	Attack = "Attack",
	Defend = "Defend",
	Patrol = "Patrol",
	Retreat = "Retreat",
	Reinforce = "Reinforce",
	Scout = "Scout",
}

Enums.TerritoryStatus = {
	Normal = "Normal",
	Besieged = "Besieged",
	Damaged = "Damaged",
	Destroyed = "Destroyed",
}

Enums.ProposalCategory = {
	Economy = "Economy",
	Military = "Military",
	Diplomacy = "Diplomacy",
	Infrastructure = "Infrastructure",
	Alliance = "Alliance",
}

Enums.Difficulty = { Easy = "Easy", Normal = "Normal", Hard = "Hard", Legendary = "Legendary" }

Enums.DiplomacyAction = {
	ProposeAlliance = "ProposeAlliance",
	AcceptAlliance = "AcceptAlliance",
	DeclineAlliance = "DeclineAlliance",
	BreakAlliance = "BreakAlliance",
	DeclareWar = "DeclareWar",
	ProposePeace = "ProposePeace",
	AcceptPeace = "AcceptPeace",
	ProposeTruce = "ProposeTruce",
	SetRelation = "SetRelation",
}

return Enums
