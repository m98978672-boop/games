-- StarterPlayer/StarterPlayerScripts/JumpscareClient (LocalScript)
-- Клиентские скримеры по RemoteEvent Jumpscare (сервер): захват Монстра, галлюцинация-силуэт,
-- подводная тьма, ловушечный скример. Тряска — через общий CameraFX (FirstPersonController его читает),
-- звук шлёт сервер через PlaySound. Всё локально: призрак не реплицируется.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")

local player = Players.LocalPlayer
local CameraFX = require(ReplicatedStorage:WaitForChild("CameraFX"))
local AudioManager = require(ReplicatedStorage:WaitForChild("AudioManager"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local JumpscareRemote = Remotes:WaitForChild("Jumpscare")

-- вспышка на весь экран
local playerGui = player:WaitForChild("PlayerGui")
local flashGui = Instance.new("ScreenGui")
flashGui.Name = "JumpscareFlashFX"
flashGui.DisplayOrder = 200
flashGui.IgnoreGuiInset = true
flashGui.ResetOnSpawn = false
flashGui.Parent = playerGui

local flashFrame = Instance.new("Frame")
flashFrame.Name = "Flash"
flashFrame.Size = UDim2.fromScale(1, 1)
flashFrame.BackgroundTransparency = 1
flashFrame.BorderSizePixel = 0
flashFrame.Active = false
flashFrame.Parent = flashGui

local flashTween = nil
local function flash(color, alpha, duration)
	if flashTween then flashTween:Cancel() end
	flashFrame.BackgroundColor3 = color
	flashFrame.BackgroundTransparency = 1 - alpha
	flashTween = TweenService:Create(flashFrame, TweenInfo.new(duration or 0.55), {BackgroundTransparency = 1})
	flashTween:Play()
end

-- локальный силуэт (галлюцинация): тёмная фигура в точке cf, смотрит на камеру
local function ghostAt(cf)
	local camera = workspace.CurrentCamera
	if not camera then return end
	local pos = cf.Position + Vector3.new(0, 2.4, 0)
	local model = Instance.new("Model")
	model.Name = "HallucinationGhost"

	local function part(name, size, offset)
		local p = Instance.new("Part")
		p.Name = name
		p.Size = size
		p.Anchored = true
		p.CanCollide = false
		p.CanTouch = false
		p.CanQuery = false
		p.CastShadow = false
		p.Material = Enum.Material.Slate
		p.Color = Color3.fromRGB(5, 5, 8)
		p.Transparency = 0.35
		p.CFrame = CFrame.new(pos) * CFrame.new(offset)
		p.Parent = model
		return p
	end
	part("Torso", Vector3.new(2, 3.2, 1), Vector3.new(0, 0, 0))
	part("Head", Vector3.new(1.2, 1.2, 1.2), Vector3.new(0, 2.2, 0))
	part("ArmL", Vector3.new(0.5, 2.8, 0.5), Vector3.new(-1.4, -0.3, 0))
	part("ArmR", Vector3.new(0.5, 2.8, 0.5), Vector3.new(1.4, -0.3, 0))

	model:PivotTo(CFrame.new(pos, camera.CFrame.Position))
	model.Parent = workspace
	Debris:AddItem(model, 2.2)

	task.spawn(function()
		task.wait(0.7)
		for _, d in ipairs(model:GetDescendants()) do
			if d:IsA("BasePart") then
				TweenService:Create(d, TweenInfo.new(1.1), {Transparency = 1}):Play()
			end
		end
	end)
end

JumpscareRemote.OnClientEvent:Connect(function(mode, arg)
	if mode == "MonsterCapture" then
		-- Монстр уже перед камерой (сервер прислал JumpscareCamAnchor): удар тряской и тьмой
		flash(Color3.fromRGB(0, 0, 0), 0.55, 0.7)
		CameraFX.Shake(1.8, 1.2)
		AudioManager.Play("JumpscareSting")
	elseif mode == "Hallucination" then
		if typeof(arg) == "CFrame" then
			ghostAt(arg)
		end
		flash(Color3.fromRGB(0, 0, 0), 0.25, 0.5)
		CameraFX.Shake(0.5, 0.5)
	elseif mode == "Underwater" then
		-- силуэт прямо перед игроком под водой (спека)
		local cam = workspace.CurrentCamera
		if cam then ghostAt(CFrame.new(cam.CFrame.Position + cam.CFrame.LookVector * 9)) end
		flash(Color3.fromRGB(8, 14, 22), 0.45, 1.1)
		CameraFX.Shake(0.3, 0.4)
	elseif mode == "Trap" then
		flash(Color3.fromRGB(120, 10, 10), 0.5, 0.55)
		CameraFX.Shake(0.9, 0.5)
		AudioManager.Play("JumpscareSting")
	end
end)

print("[JumpscareClient] Готов: локальные скримеры активны")
