-- Звуковые эффекты на встроенных звуках клиента Roblox
-- (rbxasset://sounds/... — файлы из поставки Studio/клиента, работают
-- без загрузки своих ассетов). Если файл на конкретной версии клиента
-- отсутствует, звук просто не играет — игра от этого не ломается.
-- Наборы: snap (приказы), collide+swordslash (бой), victory (захват
-- своего региона), hit (потеря своего региона), electronicpingshort
-- (предложения), button (клики кнопок).

local SoundService = game:GetService("SoundService")

local SoundFX = {}
SoundFX.__index = SoundFX

local PATHS: { [string]: string } = {
	click = "rbxasset://sounds/button.mp3",
	order = "rbxasset://sounds/snap.mp3",
	battle = "rbxasset://sounds/collide.mp3",
	sword = "rbxasset://sounds/swordslash.mp3",
	capture = "rbxasset://sounds/victory.mp3",
	lose = "rbxasset://sounds/hit.mp3",
	ping = "rbxasset://sounds/electronicpingshort.mp3",
}

local VOLUMES: { [string]: number } = {
	click = 0.5,
	order = 0.6,
	battle = 0.9,
	sword = 0.5,
	capture = 0.8,
	lose = 0.7,
	ping = 0.6,
}

function SoundFX.new()
	local self = setmetatable({}, SoundFX)
	self.sounds = {} -- [name] = список Sound (пара на имя — для перекрытий)
	self.cursor = {} -- [name] = индекс следующего звука
	for name, path in pairs(PATHS) do
		local list: { Sound } = {}
		for i = 1, 2 do
			local sound = Instance.new("Sound")
			sound.Name = "Sfx_" .. name .. "_" .. tostring(i)
			sound.SoundId = path
			sound.Volume = VOLUMES[name] or 0.6
			sound.Parent = SoundService
			table.insert(list, sound)
		end
		self.sounds[name] = list
		self.cursor[name] = 1
	end
	return self
end

function SoundFX:play(name: string)
	local list = self.sounds[name]
	if not list then
		return
	end
	local index = self.cursor[name] or 1
	local sound = list[index]
	self.cursor[name] = index % #list + 1
	if sound.IsPlaying then
		sound:Stop()
	end
	sound.PlaybackSpeed = 0.94 + math.random() * 0.12
	sound:Play()
end

return SoundFX
