--!strict
--[[
	CameraFx — затемнение и тряска камеры. Затемнение нужно уже на этапе 1 (телепорт),
	тряска понадобится этапам 2–5 (выстрел, взрыв, близость монстра), поэтому API
	готов сразу и не требует переписывания.

	Куда положить: StarterPlayer/StarterPlayerScripts/Modules/CameraFx  (ModuleScript)

	Использование:
		CameraFx.fade(1, 0.4)          -- в чёрное за 0.4 c
		CameraFx.fade(0, 0.7)          -- из чёрного
		CameraFx.shake(1.2, 0.35)      -- сила (studs), длительность
		CameraFx.setShakeEnabled(false) -- на время катсцен/скримеров этапа 5
]]

local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Modules = script.Parent
local Ui = require(Modules:WaitForChild("Ui"))

local CameraFx = {}

local shakeIntensity: number = 0
local shakeEndsAt: number = 0
local shakeEnabled: boolean = true
local connection: RBXScriptConnection? = nil

-- Детерминированный шум: две синусоиды с разной частотой — камера дрожит, а не «телепортируется».
local function noise(t: number, seed: number): number
	return (math.sin(t * 31.7 + seed) + math.sin(t * 17.3 + seed * 2.1) * 0.6) / 1.6
end

function CameraFx.init(): ()
	if connection ~= nil then
		return
	end
	connection = RunService.RenderStepped:Connect(function()
		local camera = workspace.CurrentCamera
		if camera == nil then
			return
		end
		if not shakeEnabled or shakeIntensity <= 0 then
			return
		end
		local now = os.clock()
		if now >= shakeEndsAt then
			shakeIntensity = 0
			return
		end
		local fadeOut = math.clamp((shakeEndsAt - now) / 0.35, 0, 1)
		local amount = shakeIntensity * fadeOut
		local offset = Vector3.new(
			noise(now, 1.7) * amount,
			noise(now, 4.1) * amount,
			noise(now, 8.3) * amount * 0.5
		)
		local roll = noise(now, 12.9) * math.rad(amount * 1.4)
		camera.CFrame = camera.CFrame * CFrame.new(offset) * CFrame.Angles(0, 0, roll)
	end)
end

function CameraFx.fade(targetTransparency: number, duration: number, text: string?): ()
	if text ~= nil then
		Ui.setFadeText(text)
	end
	Ui.fade(math.clamp(targetTransparency, 0, 1), duration)
end

function CameraFx.shake(intensity: number, duration: number): ()
	if not shakeEnabled then
		return
	end
	shakeIntensity = math.max(shakeIntensity, math.max(0, intensity))
	shakeEndsAt = math.max(shakeEndsAt, os.clock() + math.max(0.05, duration))
end

function CameraFx.setShakeEnabled(enabled: boolean): ()
	shakeEnabled = enabled
	if not enabled then
		shakeIntensity = 0
	end
end

function CameraFx.stop(): ()
	if connection ~= nil then
		connection:Disconnect()
		connection = nil
	end
	shakeIntensity = 0
end

return CameraFx
