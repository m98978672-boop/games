-- Shared, data-only configuration for the Castle & Barbarians prototype.
-- This ModuleScript is required by both the server and the client.
-- No Instances, RemoteEvents, or player-specific state belong here.

local classes = {
	Worker = {
		Label = "Worker — рабочий",
		Side = "Kingdom",
		Template = "Worker",
		Spawn = "WorkerSpawn",
		Health = 75,
		WalkSpeed = 16,
		JumpPower = 50,
		Tools = { "Hoe", "Sickle" },
	},
	Guard = {
		Label = "Guard — стражник",
		Side = "Kingdom",
		Template = "Guard",
		Spawn = "GuardSpawn",
		Health = 150,
		WalkSpeed = 14,
		JumpPower = 45,
		Tools = { "Sword", "Spear" },
	},
	King = {
		Label = "King — король королевства",
		Side = "Kingdom",
		Template = "King",
		Spawn = "KingSpawn",
		Health = 200,
		WalkSpeed = 15,
		JumpPower = 50,
		Tools = { "BattleAxe", "Dagger" },
		KingRole = "Kingdom",
	},
	Barbarian = {
		Label = "Barbarian — варвар",
		Side = "Barbarians",
		Template = "Barbarian",
		Spawn = "BarbarianSpawn",
		Health = 100,
		WalkSpeed = 18,
		JumpPower = 50,
		Tools = { "Club", "Dagger" },
	},
	BarbarianKing = {
		Label = "BarbarianKing — король варваров",
		Side = "Barbarians",
		Template = "BarbarianKing",
		Spawn = "BarbarianKingSpawn",
		Health = 225,
		WalkSpeed = 16,
		JumpPower = 50,
		Tools = { "BattleAxe", "Club" },
		KingRole = "Barbarians",
	},
}

local toolNames = {}
for _, class in pairs(classes) do
	for _, toolName in ipairs(class.Tools) do
		toolNames[toolName] = true
	end
end

return {
	Version = 2,
	DefaultClass = "Worker",
	ClassOrder = { "Worker", "Guard", "King", "Barbarian", "BarbarianKing" },
	Classes = classes,
	ToolNames = toolNames,
	ClassChangeCooldown = 2,
	Sides = {
		Kingdom = {
			Label = "Королевство",
			TeamName = "CastleKingdom",
			TeamColor = "Blue",
		},
		Barbarians = {
			Label = "Варвары",
			TeamName = "BarbarianCamp",
			TeamColor = "Red",
		},
	},
	-- These values are prototype defaults, kept here so balance changes do not
	-- require edits to gameplay scripts. The original prompt did not specify
	-- numerical economy/decree/dungeon values.
	Economy = {
		WorkRange = 6,
		DepositRange = 6,
		WorkCooldown = 1,
		DepositCooldown = 1,
		GrowthDuration = 15,
		HarvestPerWork = 1,
		CarryCapacity = 5,
	},
	Decrees = {
		Range = 7,
		Cooldown = 5,
		Types = {
			Defense = { Label = "Оборона замка", Side = "Kingdom", Duration = 30 },
			Harvest = { Label = "Сбор урожая", Side = "Kingdom", Duration = 30 },
			Release = { Label = "Освободить заключённых", Side = "Kingdom", Duration = 0, Effect = "Release" },
			Rally = { Label = "Сбор варваров", Side = "Barbarians", Duration = 30 },
			Gather = { Label = "Сбор в лагере", Side = "Barbarians", Duration = 30 },
		},
	},
	Dungeon = {
		ArrestRange = 7,
		TargetRange = 7,
		ReleaseRange = 7,
		SentenceDuration = 30,
	},
	MapName = "CastleBarbariansMap",
	AssetsName = "CastleBarbariansAssets",
	RuntimeFolderName = "CastleGameRuntime",
}
