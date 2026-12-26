-- Небопрыг: все основные настройки в одном месте. 8+, без платных преимуществ.
local Config = {}

Config.Version = "1.0.0"
Config.Title = "НЕБОПРЫГ"
Config.Subtitle = "САДЫ ВЕТРА"
Config.MaxPlayers = 12
Config.WalkSpeed = 23
Config.JumpPower = 52
Config.DoubleJumpPower = 51
Config.Gravity = 150
Config.DashSpeed = 72
Config.DashCooldown = 2.6
Config.DashLift = 8
Config.FallHeight = -28
Config.StarValue = 3
Config.CheckpointValue = 10
Config.FinishValue = 60
Config.StarBonusAt = 30
Config.StarBonusValue = 20
Config.DailyReward = 25
Config.WindGoal = 30
Config.WindDuration = 20
Config.WindInterval = 90
Config.WindFirstDelay = 35
Config.WindFanBoost = 53
Config.NormalFanBoost = 43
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
	Background = Color3.fromRGB(16, 25, 48),
	Panel = Color3.fromRGB(24, 38, 68),
	PanelLight = Color3.fromRGB(34, 52, 88),
	Stroke = Color3.fromRGB(62, 90, 130),
	Text = Color3.fromRGB(244, 249, 255),
	Muted = Color3.fromRGB(167, 192, 224),
	Mint = Color3.fromRGB(101, 255, 211),
	Gold = Color3.fromRGB(255, 210, 111),
	Pink = Color3.fromRGB(255, 115, 168),
	Blue = Color3.fromRGB(115, 218, 255),
	Danger = Color3.fromRGB(255, 145, 153),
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
