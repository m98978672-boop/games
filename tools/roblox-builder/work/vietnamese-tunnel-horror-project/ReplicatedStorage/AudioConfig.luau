-- ReplicatedStorage/AudioConfig (ModuleScript)
-- Здесь только встроенные звуки Roblox (черновые, с изменённой высотой тона).
-- Для настоящей хоррор-атмосферы впиши в Id свои "rbxassetid://..." из Creator Store (Toolbox -> Audio).
-- Пустой или не загрузившийся Id даст warn("[AudioMissing]: ...") и не сломает игру.

local B = "rbxasset://sounds/"
local STEP, SWIM, SPLASH = B .. "action_footsteps_plastic.mp3", B .. "action_swim.mp3", B .. "impact_water.mp3"
local SNAP, SWITCH, CLICK = B .. "snap.mp3", B .. "switch.wav", B .. "clickfast.wav"
local BOOM, THUD, SWING = B .. "impact_explosion_03.mp3", B .. "action_jump_land.mp3", B .. "swordslash.wav"
local GROAN, PING, FALL = B .. "uuhhh.mp3", B .. "electronicpingshort.wav", B .. "action_falling.ogg"

local function s(id, volume, speed, looped, maxDistance)
	return {Id = id, Volume = volume or 0.6, Speed = speed or 1, Looped = looped or false, MaxDistance = maxDistance or 80}
end

return {
	-- движение
	StepMud = s(STEP, 0.35, 1.15, false, 48),
	StepWood = s(STEP, 0.5, 0.85, false, 48),
	Crawl = s(STEP, 0.3, 0.55, false, 40),
	Splash = s(SPLASH, 0.6, 1),
	Swim = s(SWIM, 0.5, 1),
	-- снаряжение
	PistolShot = s(BOOM, 0.9, 2.3, false, 220),
	PistolEmpty = s(CLICK, 0.8, 1.4),
	Flashlight = s(SWITCH, 0.6, 1),
	Chalk = s(STEP, 0.6, 2.4),
	MapPaper = s(B .. "action_get_up.mp3", 0.6, 1.7),
	Pickup = s(CLICK, 0.7, 0.8),
	Bandage = s(B .. "action_get_up.mp3", 0.7, 0.7),
	Valve = s(B .. "swordlunge.wav", 1, 0.25, false, 200),
	RadioStatic = s(PING, 0.45, 3.2, false, 60),
	-- ловушки
	Trap_PunjiPit = s(SNAP, 1, 0.6),
	Trap_BambooWhip = s(SWING, 1, 0.8),
	Trap_SpikedPendulum = s(SWING, 1, 0.45),
	Trap_TripwireGrenade = s(PING, 0.9, 1.8),
	GrenadeBlast = s(BOOM, 1, 0.9, false, 300),
	Trap_CartridgeSpike = s(BOOM, 0.8, 3, false, 120),
	Trap_SpiderHole = s(THUD, 1, 0.6),
	Trap_BambooViper = s(SNAP, 1, 1.8),
	Trap_FalseCollapse = s(BOOM, 1, 0.45, false, 200),
	-- враги и скримеры
	VietcongAlert = s(GROAN, 0.7, 1.5, false, 100),
	VietcongShot = s(BOOM, 0.8, 1.9, false, 200),
	VietcongDeath = s(GROAN, 0.8, 0.9),
	MonsterRumble = s(FALL, 1, 0.18, true, 250),
	MonsterRoar = s(GROAN, 1, 0.35, false, 250),
	MonsterStep = s(THUD, 0.85, 0.45, false, 170),
	MonsterBreath = s(GROAN, 0.55, 0.32, true, 70),
	ScoutSwing = s(SWING, 0.65, 1.35, false, 70),
	Jumpscare = s(GROAN, 1, 0.55),
	JumpscareSting = s(GROAN, 1, 2.4, false, 140),
	Whisper = s(FALL, 0.5, 0.4),
	Bubbles = s(SWIM, 0.4, 0.6, true),
	Heartbeat = s(THUD, 0.7, 0.5, true),
	-- окружение
	Crickets = s(PING, 0.1, 2.6),
	CricketsLoop = s(PING, 0.05, 2.6, true),
	WindLoop = s(FALL, 0.07, 0.5, true),
	HeliFar = s(FALL, 0.18, 0.3, true),
	TunnelDrone = s(FALL, 0.2, 0.16, true),
	TunnelDrone2 = s(GROAN, 0.1, 0.07, true), -- второй диссонирующий слой гула
	Drip = s(SPLASH, 0.3, 1.9),
}
