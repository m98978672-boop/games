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
	Version = 4,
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
	Combat = {
		MeleeRange = 5,
		MinDot = 0.25,
		AttackCooldown = 0.65,
		ToolDamage = {
			Sword = 25,
			Spear = 20,
			BattleAxe = 35,
			Club = 22,
			Dagger = 15,
			Hoe = 8,
			Sickle = 10,
		},
		Gate = {
			MaxHealth = 300,
			RepairRange = 6,
			RepairAmount = 25,
			RepairCooldown = 1,
		},
	},
	Bots = {
		Enabled = true,
		ThinkInterval = 0.5,
		RespawnDelay = 5,
		PathRecalculate = 2,
		Counts = { Worker = 1, Guard = 1, Barbarian = 2, King = 1, BarbarianKing = 1 },
		WorkInterval = 4,
		DepositInterval = 4,
		PatrolInterval = 4,
		KingDecreeInterval = 20,
	},
	QuickChat = {
		Cooldown = 1,
		Messages = {
			"Привет!",
			"Я иду на поле.",
			"Я иду в атаку.",
			"Помогите!",
			"Сдаю урожай.",
			"Оборона!",
		},
	},
	-- Server-approved sound recipes. The client reads these values but never
	-- accepts a SoundId from a remote payload. These are real Roblox audio
	-- assets; experience permissions and Studio playback still need testing.
	Audio = {
		Enabled = true,
		MasterVolume = 0.65,
		MaxConcurrent = 12,
		Events = {
			Equip = {
				SoundId = "rbxassetid://282906960",
				Source = "https://create.roblox.com/docs/tutorials/use-case-tutorials/scripting/intermediate-scripting/create-player-tools",
				Volume = 0.55, PlaybackSpeed = 1, RollOffMaxDistance = 45,
			},
			Swing = {
				SoundId = "rbxassetid://257091803",
				Source = "https://create.roblox.com/store/asset/257091803/Sword-Swing",
				Volume = 0.55, PlaybackSpeed = 1, RollOffMaxDistance = 55,
			},
			Hit = {
				SoundId = "rbxassetid://210946558",
				Source = "https://create.roblox.com/store/asset/210946558/Sword-Sound",
				Volume = 0.6, PlaybackSpeed = 1, RollOffMaxDistance = 55,
			},
			Work = {
				SoundId = "rbxassetid://4039521593",
				Source = "https://create.roblox.com/store/asset/4039521593/Hammer-Sound-Effect",
				Volume = 0.5, PlaybackSpeed = 0.9, RollOffMaxDistance = 45,
			},
			Deposit = {
				SoundId = "rbxassetid://168374943",
				Source = "https://create.roblox.com/store/asset/168374943/Coin-Collect",
				Volume = 0.5, PlaybackSpeed = 1, RollOffMaxDistance = 40,
			},
			Gate = {
				SoundId = "rbxassetid://2093015544",
				Source = "https://create.roblox.com/store/asset/2093015544/Door-Kick-Down-Sound-Effect",
				Volume = 0.65, PlaybackSpeed = 0.8, RollOffMaxDistance = 70,
			},
			Door = {
				SoundId = "rbxassetid://4416840411",
				Source = "https://create.roblox.com/store/asset/4416840411/door-open-metal",
				Volume = 0.55, PlaybackSpeed = 1, RollOffMaxDistance = 50,
			},
			Notice = {
				SoundId = "rbxassetid://7383525713",
				Source = "https://create.roblox.com/store/asset/7383525713/AudioNotification-Sound",
				Volume = 0.45, PlaybackSpeed = 1, RollOffMaxDistance = 35,
				Global = true,
			},
		},
	},
	MapName = "CastleBarbariansMap",
	AssetsName = "CastleBarbariansAssets",
	RuntimeFolderName = "CastleGameRuntime",
}
