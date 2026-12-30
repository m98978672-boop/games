--!strict
-- World Fronts: 2006 — Shared/Types.lua
-- Типы состояния (серверные таблицы). Клиенту отправляются только копии-снапшоты.

export type ResourceBag = { [string]: number }

export type TerritoryState = {
	id: number,
	name: string,
	region: number,
	continent: number,
	terrType: string,
	position: Vector3,
	size: Vector3,
	ownerId: number?, -- nationId или nil = нейтральная
	status: string,
	garrison: { [string]: number }, -- unitType -> count
	defenseLevel: number,
	devLevel: number, -- 1..5
	buildings: { [string]: number }, -- buildingId -> level
	neighbors: { number },
	supplyRoutes: { number },
	income: ResourceBag,
	upkeep: number,
	damage: number, -- 0..100
	siegeArmyId: number?,
	lastChanged: number,
}

export type UnitStack = {
	id: number,
	unitType: string,
	count: number,
	level: number,
	health: number, -- 0..100
	morale: number, -- 0..100
	experience: number,
	supply: number, -- 0..100
	locationId: number, -- territoryId или 0 = в пути
	targetId: number?,
	order: string,
	progress: number, -- 0..1 движение
	path: { number },
	pathIndex: number,
	cooldown: number,
	ownerId: number,
	allianceContribution: number,
}

export type NationState = {
	id: number,
	name: string,
	color: Color3,
	userId: number?, -- nil = AI
	isAI: boolean,
	difficulty: string,
	resources: ResourceBag,
	territories: { number },
	armies: { UnitStack },
	relations: { [number]: string },
	alliances: { number },
	reputation: number, -- -100..100
	proposals: { Proposal },
	resolvedProposals: { [string]: number }, -- proposalId -> choiceIndex
	stats: { battlesWon: number, battlesLost: number, captures: number, built: number, recruited: number },
	taxRate: number, -- 0.5..1.5
	createdAt: number,
	aiControlled: boolean,
	priority: string,
}

export type Proposal = {
	id: string,
	category: string,
	title: string,
	description: string,
	deadline: number,
	choices: { ProposalChoice },
	resolved: boolean,
	sourceState: string,
	aiRecommendation: number?,
	urgency: number, -- 1..5
}

export type ProposalChoice = {
	text: string,
	cost: ResourceBag?,
	effects: { [string]: any },
	consequences: string,
}

export type AllianceState = {
	id: number,
	name: string,
	members: { number },
	createdAt: number,
}

export type Snapshot = {
	nations: { any },
	territories: { any },
	alliances: { any },
	gameState: string,
	tick: number,
}

return {}
