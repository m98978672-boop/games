--[[
	Общий предел яркости. Вспышки выстрелов, взрывы, пожары и фонарики добавляют свет поверх ламп карты;
	несколько сразу выжигали картинку добела. Каждый такой источник записан здесь, и если рядом с камерой
	их сумма больше CAP, все тускнеют в одинаковое число раз.
]]
local Photometry = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Photometry)

local Glow = {}
-- Общий предел яркости: несколько вспышек не должны выбеливать кадр. Но гасить
-- источник «втрое» значит и сократить его пятно в √3 раза — Glow об этом помнит.
local CAP = 3.2
-- Потолок одного направленного источника. Фонарь по фотометрии просит ~7
-- (90 лм в луч 25°), а общий предел вспышек отрезал ему половину ещё на входе:
-- «фонарик тусклый» был не настройкой, а арифметикой. Вспышка широкая и краткая,
-- узкий луч в руках игрока — нет: у него свой потолок.
local TOP = 9
local lit: { [Light]: { want: number, from: number?, time: number? } } = {}
local held: { [Light]: number } = {} -- то, что игрок держит в руках: вспышки его не гасят

-- Направленный постоянный источник (фонарь). В общий предел он входит вдвое
-- легче вспышки и сам его держит, но не делит его с пожарищем: иначе одна горящая
-- бочка гасила фонарь до трети.
function Glow.hold(light: any, want: number)
	held[light] = want
	light.Brightness = math.min(want, TOP)
	Photometry.shape(light)
end

-- Постоянный источник: want — какую яркость он хочет
function Glow.set(light: any, want: number)
	local own = lit[light]
	if own then
		own.want = want
	else
		lit[light] = { want = want }
	end
	light.Brightness = math.min(want, CAP)
	Photometry.shape(light)
end

-- Вспышка: гаснет за time секунд
function Glow.flash(light: any, want: number, time: number)
	lit[light] = { want = want, from = os.clock(), time = time }
	light.Brightness = math.min(want, CAP)
	Photometry.shape(light)
end

function Glow.count(): number
	local n = 0
	for _ in lit do
		n += 1
	end
	return n
end

function Glow.step()
	if next(lit) == nil and next(held) == nil then
		return
	end
	local camera = workspace.CurrentCamera
	local eye = if camera then camera.CFrame.Position else Vector3.zero
	local now, sum = os.clock(), 0
	for light, want in held do -- фонарь в счёт входит, но сам не гаснет: он узкий и под контролем
		local host = light.Parent
		if not host or not host.Parent then
			held[light] = nil
		elseif light.Enabled then
			local gap = ((host :: BasePart).Position - eye).Magnitude
			sum += want * math.clamp(1.6 - gap / math.max(light.Range, 1), 0, 1) * 0.5
		end
	end
	for light, own in lit do
		local host = light.Parent
		if not host or not host.Parent or (own.from and now - own.from > (own.time :: number)) then
			lit[light] = nil
			light.Brightness = 0
			continue
		end
		if light.Enabled then
			local left = if own.from then (1 - (now - own.from) / (own.time :: number)) ^ 2 else 1
			own.now = own.want * left
			-- в счёт идёт и то, что освещает стены перед камерой, а не только её саму
			local gap = ((host :: BasePart).Position - eye).Magnitude
			sum += own.now * math.clamp(1.6 - gap / math.max(light.Range, 1), 0, 1)
		end
	end
	local k = math.min(1, CAP / math.max(sum, 0.01))
	for light, own in lit do
		if light.Enabled then
			light.Brightness = (own.now or own.want) * k
			Photometry.shape(light) -- вместе с яркостью сжимается и пятно
		end
	end
end

return Glow
