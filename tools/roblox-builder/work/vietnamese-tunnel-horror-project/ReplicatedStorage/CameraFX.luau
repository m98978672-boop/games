-- ReplicatedStorage/CameraFX (ModuleScript): общее состояние тряски и отдачи для клиентских скриптов
local CameraFX = {}
local shakeUntil, shakeDuration, shakeIntensity = 0, 1, 0
local recoil = 0

function CameraFX.Shake(intensity, duration)
	shakeIntensity = intensity
	shakeDuration = math.max(duration, 0.05)
	shakeUntil = os.clock() + shakeDuration
end

function CameraFX.Recoil(degrees)
	recoil += math.rad(degrees)
end

-- возвращает CFrame случайной тряски на этот кадр
function CameraFX.GetShake()
	local left = shakeUntil - os.clock()
	if left <= 0 then return CFrame.identity end
	local power = shakeIntensity * (left / shakeDuration) * 0.02
	return CFrame.Angles((math.random() - 0.5) * power, (math.random() - 0.5) * power, (math.random() - 0.5) * power)
end

-- порция отдачи на этот кадр (плавный подброс ствола)
function CameraFX.ConsumeRecoil(dt)
	local step = recoil * math.min(1, dt * 18)
	recoil -= step
	return step
end

return CameraFX
