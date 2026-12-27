--!strict
--[[
	AnimationController — анимации игрока из ReplicatedStorage/Animations:
		Player_Crawl          — ползание (loop)
		Player_PistolHold     — удержание пистолета (loop)
		Player_PistolFire     — отдача (once)
		Player_FlashlightHold — удержание фонаря (loop)

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/AnimationController  (ModuleScript)

	Анимации необязательны: если у Animation пустой AnimationId, модуль пишет одно
	предупреждение в Output и продолжает работать (шаги, камера и оружие не зависят от них).
	Так этап 2 запускается сразу после builder.lua, а анимации можно подставить позже.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Modules = script.Parent
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))

local AnimationController = {}

local player = Players.LocalPlayer
local animationsFolder = ReplicatedStorage:WaitForChild("Animations", 20)
local animator: Animator? = nil
local tracks: { [string]: AnimationTrack } = {}
local warned: { [string]: boolean } = {}
local currentLoop: string? = nil

local function animationOf(name: string): Animation?
	local folder = animationsFolder
	if folder == nil then
		return nil
	end
	local candidate = folder:FindFirstChild(name)
	if candidate == nil or not candidate:IsA("Animation") then
		return nil
	end
	if candidate.AnimationId == "" then
		if not warned[name] then
			warned[name] = true
			warn("[AnimationController] у Animation «" .. name .. "» пустой AnimationId — анимация пропущена")
		end
		return nil
	end
	return candidate
end

local function getAnimator(): Animator?
	local character = player.Character
	if character == nil then
		return nil
	end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if humanoid == nil then
		return nil
	end
	local found = humanoid:FindFirstChildOfClass("Animator")
	if found == nil then
		found = Instance.new("Animator")
		found.Parent = humanoid
	end
	animator = found
	return found
end

local function stopAll(keep: string?): ()
	local toStop: { string } = {}
	for name in pairs(tracks) do
		if name ~= keep then
			table.insert(toStop, name)
		end
	end
	for _, name in ipairs(toStop) do
		local track = tracks[name]
		if track ~= nil then
			track:Stop(0.2)
		end
		tracks[name] = nil
	end
end

function AnimationController.playLoop(name: string, fadeTime: number?): ()
	if currentLoop == name then
		local existing = tracks[name]
		if existing ~= nil and existing.IsPlaying then
			return
		end
	end
	local anim = animationOf(name)
	if anim == nil then
		return
	end
	local target = getAnimator()
	if target == nil then
		return
	end
	stopAll(name)
	local track = tracks[name]
	if track == nil then
		track = target:LoadAnimation(anim)
		track.Looped = true
		track.Priority = Enum.AnimationPriority.Action
		tracks[name] = track
	end
	track:Play(fadeTime or 0.2)
	currentLoop = name
end

function AnimationController.playOnce(name: string): ()
	local anim = animationOf(name)
	if anim == nil then
		return
	end
	local target = getAnimator()
	if target == nil then
		return
	end
	local track = target:LoadAnimation(anim)
	track.Looped = false
	track.Priority = Enum.AnimationPriority.Action2
	track:Play(0.08)
	track.Stopped:Once(function()
		track:Destroy()
	end)
end

function AnimationController.stopAllLoops(): ()
	stopAll(nil)
	currentLoop = nil
end

local function equippedTool(): string?
	local character = player.Character
	if character == nil then
		return nil
	end
	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Tool") then
			return child.Name
		end
	end
	return nil
end

local function refresh(): ()
	local stats = LocalPlayerState.get()
	if not stats.inMatch then
		AnimationController.stopAllLoops()
		return
	end
	local tool = equippedTool()
	if tool == "Pistol" then
		AnimationController.playLoop("Player_PistolHold")
	elseif tool == "Flashlight" then
		AnimationController.playLoop("Player_FlashlightHold")
	elseif stats.stance == "Crawl" then
		AnimationController.playLoop("Player_Crawl", 0.3)
	else
		AnimationController.stopAllLoops() -- обычная ходьба: стандартные анимации Roblox
	end
end

function AnimationController.init(): ()
	LocalPlayerState.onChange(refresh)

	player.CharacterAdded:Connect(function(character: Model)
		animator = nil
		table.clear(tracks)
		currentLoop = nil
		local humanoid = character:WaitForChild("Humanoid", 10)
		if humanoid ~= nil and humanoid:IsA("Humanoid") then
			local existing = humanoid:FindFirstChildOfClass("Animator")
			if existing == nil then
				existing = Instance.new("Animator")
				existing.Parent = humanoid
			end
			animator = existing :: Animator
		end
		character.ChildAdded:Connect(function(child: Instance)
			if child:IsA("Tool") then
				task.defer(refresh)
			end
		end)
		character.ChildRemoved:Connect(function(child: Instance)
			if child:IsA("Tool") then
				task.defer(refresh)
			end
		end)
		task.defer(refresh)
	end)

	if player.Character ~= nil then
		task.defer(refresh)
	end
	print("[AnimationController] готов: ползание, удержание пистолета/фонаря, отдача")
end

return AnimationController
