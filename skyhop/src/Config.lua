-- Небопрыг: все основные настройки в одном месте. 8+, без платных преимуществ.
local Config = {}

Config.Version = "2.0.0"
Config.Title = "НЕБОПРЫГ"
Config.Subtitle = "САДЫ ВЕТРА"
Config.Difficulty = "Сложный"
Config.MaxPlayers = 12
Config.WalkSpeed = 21
Config.JumpPower = 49
Config.DoubleJumpPower = 48
Config.Gravity = 165
Config.DashSpeed = 68
Config.DashCooldown = 3.2
Config.DashLift = 7
Config.CrumbleWarning = 0.72
Config.CrumbleReset = 2.8
Config.SpinnerCooldown = 1.8
Config.SpinnerPush = 30
Config.SpinnerLift = 22
Config.FallHeight = -28
Config.StarValue = 3
Config.CheckpointValue = 10
Config.FinishValue = 60
Config.StarBonusAt = 30
Config.StarBonusValue = 20
Config.SpeedBonusAt = 150
Config.SpeedBonusValue = 25
Config.ComboWindow = 6
Config.TrialRepeatReward = 10
Config.QuestStars = 12
Config.QuestTrials = 1
Config.QuestReward = 60
Config.DailyReward = 25
Config.WindGoal = 30
Config.WindDuration = 20
Config.WindInterval = 90
Config.WindFirstDelay = 35
Config.WindFanBoost = 46
Config.NormalFanBoost = 46
Config.AllowStudioDataStore = false
Config.SaveInterval = 30
Config.DataStoreName = "Skyhop_Profile_v1"

Config.Trails = {
	{ Id = "mint", Name = "Мятный", Price = 0, Color = Color3.fromRGB(101, 255, 211) },
	{ Id = "cherry", Name = "Вишня", Price = 35, Color = Color3.fromRGB(255, 115, 168) },
	{ Id = "ice", Name = "Лёд", Price = 60, Color = Color3.fromRGB(115, 218, 255) },
	{ Id = "sun", Name = "Солнце", Price = 85, Color = Color3.fromRGB(255, 208, 100) },
}

Config.Palette = {
	Background = Color3.fromRGB(13, 24, 39),
	Panel = Color3.fromRGB(23, 37, 54),
	PanelLight = Color3.fromRGB(34, 53, 70),
	Stroke = Color3.fromRGB(72, 99, 112),
	Text = Color3.fromRGB(245, 241, 225),
	Muted = Color3.fromRGB(166, 190, 190),
	Mint = Color3.fromRGB(117, 232, 203),
	Gold = Color3.fromRGB(241, 199, 117),
	Pink = Color3.fromRGB(229, 168, 196),
	Blue = Color3.fromRGB(143, 213, 232),
	Danger = Color3.fromRGB(255, 119, 132),
}

function Config.getTrail(id: string)
	for _, trail in ipairs(Config.Trails) do
		if trail.Id == id then
			return trail
		end
	end
	return Config.Trails[1]
end

return Config
