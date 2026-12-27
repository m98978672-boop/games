--!strict
--[[
	Util — мелкие утилиты, общие для сервера и клиента: твины, поиск объектов по имени,
	форматирование таймера, безопасное отключение соединений.

	Куда положить: ReplicatedStorage/Shared/Util  (ModuleScript)
]]

local TweenService = game:GetService("TweenService")

local Util = {}

export type TweenProps = { [string]: any }

function Util.clamp(value: number, minValue: number, maxValue: number): number
	return math.max(minValue, math.min(maxValue, value))
end

function Util.round(value: number, decimals: number?): number
	local factor = 10 ^ (decimals or 0)
	return math.floor(value * factor + 0.5) / factor
end

-- «15» → «15», «75» → «1:15»
function Util.formatClock(seconds: number): string
	local total = math.max(0, math.ceil(seconds))
	local minutes = math.floor(total / 60)
	local rest = total % 60
	if minutes > 0 then
		return string.format("%d:%02d", minutes, rest)
	end
	return string.format("%d", rest)
end

function Util.tween(instance: Instance, info: TweenInfo, props: TweenProps): Tween
	local tween = TweenService:Create(instance, info, props)
	tween:Play()
	return tween
end

-- Ждёт завершения твина; если твин отменён — выходит по таймауту.
function Util.tweenAsync(instance: Instance, info: TweenInfo, props: TweenProps): ()
	local tween = Util.tween(instance, info, props)
	local finished = false
	local connection = tween.Completed:Connect(function()
		finished = true
	end)
	local deadline = os.clock() + info.Time + 1
	while not finished and os.clock() < deadline do
		task.wait(0.05)
	end
	connection:Disconnect()
end

function Util.findDescendant(root: Instance?, name: string): Instance?
	if root == nil then
		return nil
	end
	local direct = root:FindFirstChild(name)
	if direct ~= nil then
		return direct
	end
	return root:FindFirstChild(name, true)
end

function Util.findPart(root: Instance?, name: string): BasePart?
	local instance = Util.findDescendant(root, name)
	if instance ~= nil and instance:IsA("BasePart") then
		return instance
	end
	return nil
end

-- Ищет первый BasePart из списка имён (LobbySpawn_3, SurfaceSpawn_2, ...).
function Util.findFirstPart(root: Instance?, names: { string }): BasePart?
	for _, name in ipairs(names) do
		local part = Util.findPart(root, name)
		if part ~= nil then
			return part
		end
	end
	return nil
end

function Util.disconnect(connection: RBXScriptConnection?): ()
	if connection ~= nil and connection.Connected then
		connection:Disconnect()
	end
end

-- Точка на окружности в плоскости XZ — раскидываем игроков у входа в туннель.
function Util.circleOffset(index: number, total: number, radius: number): Vector3
	if total <= 1 then
		return Vector3.zero
	end
	local angle = ((index - 1) / total) * math.pi * 2
	return Vector3.new(math.cos(angle) * radius, 0, math.sin(angle) * radius)
end

return Util
