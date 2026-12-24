--[[
	Анимации рук и оружия от первого лица. Всё задано ключами, без загрузки ассетов.

	Клип = { len, gun, mag, bolt, cover, lh, rh, prop, ev }
	  gun   — {t, x, y, z, rx, ry, rz}: смещение оружия, стады и градусы
	  mag   — {t, x, y, z, rx, видимость}: магазин, сантиметры и градусы
	  bolt  — {t, 0…1}: затвор, cover — {t, 0…1}: крышка ствольной коробки
	  lh/rh — {t, якорь, dx, dy, dz}: куда тянется рука
	  prop  — {t, видимость}: обойма или патрон в пальцах
	  ev    — {t, "звук"}
	Время — доля от длины клипа.

	У каждого действия две манеры. Спокойный боец двигается плавно. Напуганный или раненый
	дёргается, промахивается магазином мимо горловины и торопится.
]]
local Anims = {}

local function clip(len, nervous)
	return { len = len, nervous = nervous, gun = {}, mag = {}, bolt = {}, cover = {}, lh = {}, rh = {}, prop = {}, ev = {} }
end

local function put(list, ...)
	for _, key in { ... } do
		table.insert(list, key)
	end
end

local function jit(rng, k)
	return (rng:NextNumber() - 0.5) * 2 * k
end

-- Сменный магазин: автоматы, ПП, пистолеты, диск ДП сверху
local function magReload(def, empty, n, rng, len)
	local c = clip(len, n)
	local p = def.Path or { 0, -15, 0, 0 }
	local T = if empty then 0.66 else 0.9
	local function at(x)
		return x * T
	end
	local pistol = def.Class == "Pistol"
	local lift = if pistol then 0.16 else 0.1
	local wild = if n then 1.35 else 1

	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 })
	put(c.gun, { at(0.13), 0.02, lift, 0.08, 13 * wild, 9, -16 * wild })
	put(c.gun, { at(0.3), 0.04 + jit(rng, n and 0.03 or 0), lift - 0.03, 0.1, 17, 13, -20 * wild })
	put(c.gun, { at(0.52), 0.02, lift + jit(rng, n and 0.04 or 0), 0.07, 14, 11 + jit(rng, n and 5 or 0), -17 * wild })

	put(c.mag, { 0, 0, 0, 0, 0, 1 }, { at(0.18), 0, 0, 0, 0, 1 }, { at(0.27), p[1], p[2], p[3], p[4], 1 })
	put(c.mag, { at(0.36), p[1] - 10, -36, 14, p[4], 1 }, { at(0.365), p[1] - 10, -36, 14, p[4], 0 })
	put(c.mag, { at(0.43), p[1] - 10, -36, 14, p[4], 0 }, { at(0.435), p[1] - 10, -36, 14, p[4], 1 })
	put(c.lh, { 0, "fore" }, { at(0.12), "mag" }, { at(0.355), "mag" }, { at(0.39), "pouch" }, { at(0.43), "pouch" }, { at(0.46), "mag" })
	put(c.ev, { at(0.05), "grab" }, { at(0.2), "magOut" }, { at(0.38), "cloth" })

	if n then
		-- Первый раз не попал в горловину
		put(c.mag, { at(0.55), p[1] * 0.6 + 1.6, p[2] * 0.42, p[3] * 0.5 - 1.5, p[4] * 0.4 + 9, 1 })
		put(c.mag, { at(0.6), p[1] + 1, p[2] * 0.85, p[3], p[4] + 4, 1 })
		put(c.mag, { at(0.67), p[1] * 0.4, p[2] * 0.4, p[3] * 0.4, p[4] * 0.4, 1 })
		put(c.ev, { at(0.55), "magMiss" })
	else
		put(c.mag, { at(0.58), p[1] * 0.8, p[2] * 0.8, p[3] * 0.8, p[4] * 0.8, 1 })
	end
	put(c.mag, { at(0.73), 0, 0, 0, 0, 1 }, { 1, 0, 0, 0, 0, 1 })
	put(c.gun, { at(0.71), 0.02, lift + 0.08, 0.05, 11, 9, -14 }, { at(0.77), 0.02, lift - 0.02, 0.06, 13, 8, -12 })
	put(c.ev, { at(0.72), "magIn" })
	put(c.lh, { at(0.74), "mag" }, { at(0.79), "mag", 0, -7, 0 }, { at(0.83), "mag", 0, -1, 0 })
	put(c.ev, { at(0.83), "tap" })
	if n then -- второй хлопок по магазину: «точно встал?»
		put(c.lh, { at(0.87), "mag", 0, -6, 0 }, { at(0.9), "mag", 0, -1, 0 })
		put(c.ev, { at(0.9), "tap" })
	end

	if empty then
		if def.Slide then
			put(c.bolt, { 0, 1 }, { 0.82, 1 }, { 0.85, 0 }, { 1, 0 })
			put(c.lh, { 0.74, "bolt", 0, 2, -1 }, { 0.81, "bolt", 0, 2, 2 }, { 0.86, "bolt", 0, 4, 4 }, { 0.97, "fore" })
			put(c.gun, { 0.74, -0.03, 0.12, 0.08, 6, 10, -10 }, { 0.83, -0.02, 0.1, 0.12, 9, 9, -8 }, { 0.87, 0, 0.05, -0.02, 1, 3, -3 })
			put(c.ev, { 0.8, "slideBack" }, { 0.84, "slide" })
		else
			put(c.bolt, { 0, 0 }, { 0.78, 0 }, { 0.84, 1 }, { 0.86, 1 }, { 0.885, 0 }, { 1, 0 })
			if def.BoltHand == "R" then
				put(c.lh, { 0.7, "fore" }, { 1, "fore" })
				put(c.rh, { 0, "grip" }, { 0.69, "grip" }, { 0.77, "bolt" }, { 0.84, "bolt" }, { 0.89, "bolt", 1, 2, 3 }, { 0.97, "grip" })
				put(c.gun, { 0.76, -0.05, 0.09, 0.05, 7, 7, 14 * wild }, { 0.84, -0.04, 0.08, 0.14, 9, 6, 13 }, { 0.89, -0.03, 0.06, -0.02, 4, 4, 8 })
			else
				put(c.lh, { 0.76, "bolt" }, { 0.84, "bolt" }, { 0.89, "bolt", -2, 2, 3 }, { 0.97, "fore" })
				put(c.gun, { 0.76, 0.02, 0.08, 0.05, 5, 6, -13 * wild }, { 0.84, 0.03, 0.06, 0.14, 7, 5, -12 }, { 0.89, 0.02, 0.05, -0.02, 2, 3, -6 })
			end
			put(c.ev, { 0.82, "boltBack" }, { 0.88, "boltFwd" })
		end
	else
		put(c.lh, { 0.97, "fore" })
	end
	put(c.gun, { 1, 0, 0, 0, 0, 0, 0 })
	return c
end

-- Лента в коробе: крышка вверх, короб долой, новая лента, крышка, затвор
local function beltReload(def, empty, n, rng, len)
	local c = clip(len, n)
	local w = if n then 1.4 else 1
	-- пулемёт уходит вниз и вперёд, чтобы крышка и руки не закрывали обзор
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.07, -0.05, -0.1, -0.24, 10, 14, 7 * w }, { 0.2, -0.05, -0.15, -0.28, 13, 17, 3 })
	put(c.gun, { 0.34, -0.03, -0.12, -0.26, 14, 18, -8 * w }, { 0.55, -0.03, -0.08 + jit(rng, n and 0.04 or 0), -0.24, 12, 17, -7 }, { 0.68, -0.05, -0.14, -0.27, 11, 14, 6 }, { 0.77, -0.05, -0.17, -0.24, 8, 12, 6 })
	put(c.cover, { 0, 0 }, { 0.1, 0 }, { 0.17, 1 }, { 0.71, 1 }, { 0.765, 0 }, { 1, 0 })
	put(c.lh, { 0, "fore" }, { 0.09, "cover" }, { 0.17, "cover" }, { 0.23, "mag" }, { 0.34, "mag" }, { 0.38, "pouch" }, { 0.44, "pouch" }, { 0.48, "mag" }, { 0.58, "mag" })
	put(c.lh, { 0.63, "cover", -3, -2, 2 }, { 0.69, "cover", 0, -2, 0 }, { 0.72, "cover" }, { 0.78, "cover" }, { 0.86, "fore" }, { 1, "fore" })
	put(c.mag, { 0, 0, 0, 0, 0, 1 }, { 0.24, 0, 0, 0, 0, 1 }, { 0.3, -8, -14, 2, 8, 1 }, { 0.36, -18, -40, 10, 14, 1 }, { 0.365, -18, -40, 10, 14, 0 }, { 0.44, -18, -40, 10, 14, 0 }, { 0.445, -18, -40, 10, 14, 1 })
	if n then
		put(c.mag, { 0.52, -4, -6, 1, -9, 1 }, { 0.55, -7, -11, 2, 6, 1 })
		put(c.ev, { 0.52, "magMiss" })
	end
	put(c.mag, { 0.59, 0, 0, 0, 0, 1 }, { 1, 0, 0, 0, 0, 1 })
	put(c.prop, { 0, 0 }, { 0.6, 1 }, { 0.695, 0 })
	put(c.rh, { 0, "grip" }, { 0.79, "grip" }, { 0.85, "bolt" }, { 0.89, "bolt" }, { 0.93, "bolt", 1, 1, 3 }, { 0.98, "grip" })
	put(c.bolt, { 0, 0 }, { 0.855, 0 }, { 0.89, 1 }, { 0.905, 1 }, { 0.925, 0 }, { 1, 0 })
	put(c.gun, { 0.86, -0.04, 0.06, 0.06, 6, 8, 12 * w }, { 0.9, -0.03, 0.04, 0.16, 8, 7, 11 }, { 0.94, -0.02, 0.03, 0, 3, 4, 6 }, { 1, 0, 0, 0, 0, 0, 0 })
	put(c.ev, { 0.05, "grab" }, { 0.13, "coverOpen" }, { 0.25, "magOut" }, { 0.4, "cloth" }, { 0.585, "magIn" }, { 0.65, "belt" }, { 0.755, "coverClose" }, { 0.885, "boltBack" }, { 0.922, "boltFwd" })
	return c
end

-- Обойма или патроны поштучно: Мосин, СКС, M24
local function clipReload(def, empty, n, rng, len)
	local c = clip(len, n)
	local w = if n then 1.4 else 1
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.08, -0.06, 0.08, 0.06, 8, 9, 14 * w }, { 0.17, -0.05, 0.05, 0.14, 11, 9, 12 }, { 0.26, -0.04, 0.04, 0.1, 8, 14, -4 })
	put(c.rh, { 0, "grip" }, { 0.08, "bolt" }, { 0.16, "bolt" }, { 0.23, "grip" }, { 0.76, "grip" }, { 0.83, "bolt" }, { 0.89, "bolt" }, { 0.96, "grip" })
	put(c.bolt, { 0, 0 }, { 0.09, 0 }, { 0.16, 1 }, { 0.84, 1 }, { 0.885, 0 }, { 1, 0 })
	put(c.lh, { 0, "fore" }, { 0.2, "fore" }, { 0.28, "pouch" }, { 0.32, "pouch" })
	put(c.prop, { 0, 0 }, { 0.31, 1 })
	put(c.ev, { 0.05, "grab" }, { 0.14, "boltBack" }, { 0.3, "cloth" })
	if n then -- обойма соскочила с направляющих
		put(c.lh, { 0.4, "mag", 1.5, 3, 1 }, { 0.44, "mag", 3, 7, 2 }, { 0.48, "mag", 0, 3, 0 })
		put(c.ev, { 0.4, "magMiss" })
	else
		put(c.lh, { 0.42, "mag", 0, 5, 0 })
	end
	put(c.lh, { 0.52, "mag", 0, 0, 0 }, { 0.56, "mag", 0, 4, 0 }, { 0.62, "mag", 0, -1, 0 }, { 0.66, "mag", 0, 3, 0 }, { 0.71, "mag", 0, -1.5, 0 }, { 0.82, "fore" }, { 1, "fore" })
	put(c.prop, { 0.71, 0 })
	put(c.ev, { 0.52, "round" }, { 0.62, "round" }, { 0.71, "round" }, { 0.88, "boltFwd" })
	put(c.gun, { 0.52, -0.03, 0.01, 0.09, 7, 13, -5 }, { 0.62, -0.03, 0, 0.09, 7, 13, -5 }, { 0.74, -0.04, 0.03, 0.08, 7, 11, 2 }, { 0.83, -0.05, 0.05, 0.12, 9, 8, 13 * w }, { 0.9, -0.03, 0.04, -0.02, 4, 5, 8 }, { 1, 0, 0, 0, 0, 0, 0 })
	return c
end

-- Дробовик: рука ходит к подсумку за каждым патроном. Пустой досылает первый в конце.
-- Клип можно оборвать на любом патроне — см. Gun.step
local function shellReload(def, empty, n, rng, len, shells)
	local c = clip(len, n)
	c.shells = true
	local total = def.Load[1] + def.Load[2] * shells + def.Load[3] * (if empty then 1.4 else 1)
	local a, each = def.Load[1] / total, def.Load[2] / total
	local w = if n then 1.35 else 1
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { a * 0.8, -0.03, 0.12, 0.08, 14, 12, -30 * w })
	put(c.lh, { 0, "fore" }, { a * 0.55, "pouch" }, { a, "pouch" })
	put(c.prop, { 0, 0 }, { a * 0.9, 1 })
	put(c.ev, { 0.01, "grab" }, { a * 0.6, "cloth" })
	for i = 1, shells do
		local t = a + each * (i - 1)
		local function at(x)
			return t + each * x
		end
		if n and rng:NextNumber() < 0.4 then -- патрон ткнулся мимо окна
			put(c.lh, { at(0.3), "mag", 3, -2, -3 }, { at(0.42), "mag", 4, -5, 1 }, { at(0.52), "mag", 0, -2, 3 })
			put(c.ev, { at(0.3), "magMiss" })
		else
			put(c.lh, { at(0.42), "mag", 0, -3, 4 })
		end
		put(c.lh, { at(0.62), "mag", 0, 2, -3 }, { at(0.72), "mag", 0, 1, -4 })
		put(c.gun, { at(0.4), -0.03, 0.11, 0.08, 13, 12, -29 * w }, { at(0.64), -0.03, 0.15 + jit(rng, n and 0.02 or 0), 0.06, 15, 12, -31 * w }, { at(0.95), -0.03, 0.12, 0.08, 14, 12, -30 * w })
		put(c.ev, { at(0.6), "shellIn" })
		put(c.prop, { at(0.66), 0 })
		if i < shells then
			put(c.lh, { at(0.98), "pouch" })
			put(c.prop, { at(0.97), 1 })
		end
	end
	local z = a + each * shells
	local e = 1 - z
	if empty then
		local hand, home = c.lh, "fore"
		if def.BoltHand == "R" then
			hand, home = c.rh, "grip"
			put(c.rh, { 0, "grip" }, { z, "grip" })
			put(c.lh, { z + e * 0.4, "fore" }, { 1, "fore" })
		end
		put(hand, { z + e * 0.3, "bolt" }, { z + e * 0.7, "bolt" }, { 0.99, home })
		put(c.bolt, { 0, if def.Pump then 0 else 1 }, { z + e * 0.3, if def.Pump then 0 else 1 }, { z + e * 0.48, 1 }, { z + e * 0.7, 0 }, { 1, 0 })
		put(c.gun, { z + e * 0.3, -0.03, 0.08, 0.05, 8, 7, -10 }, { z + e * 0.5, -0.02, 0.06, 0.15, 10, 5, -5 }, { z + e * 0.7, 0, 0.03, -0.03, 1, 2, -2 })
		put(c.ev, { z + e * 0.42, "pumpBack" }, { z + e * 0.64, "pumpFwd" })
	else
		put(c.lh, { z + e * 0.6, "fore" }, { 1, "fore" })
		put(c.ev, { z + e * 0.6, "grab" })
	end
	put(c.gun, { 1, 0, 0, 0, 0, 0, 0 })
	return c
end

function Anims.reload(def, empty: boolean, nervous: boolean, seed: number, len: number, shells: number?)
	local rng = Random.new(seed)
	if def.Style == "shell" then
		return shellReload(def, empty, nervous, rng, len, math.max(1, shells or 1))
	end
	if def.Style == "belt" then
		return beltReload(def, empty, nervous, rng, len)
	elseif def.Style == "clip" then
		return clipReload(def, empty, nervous, rng, len)
	end
	return magReload(def, empty, nervous, rng, len)
end

-- Ручной затвор после выстрела
function Anims.cycle(def, nervous: boolean, len: number)
	local c = clip(len, nervous)
	local w = if nervous then 1.5 else 1
	if def.Pump then -- цевьё рывком на себя и обратно, ствол клюёт вслед за рукой
		put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.3, 0, 0.03, 0.02, 4, 1, -2 * w }, { 0.5, 0.01, -0.02, 0.13, 7 * w, 2, -6 * w }, { 0.74, 0, 0.02, -0.05, -2, 0, 1 }, { 1, 0, 0, 0, 0, 0, 0 })
		put(c.lh, { 0, "bolt" }, { 0.8, "bolt" }, { 1, "fore" })
		put(c.bolt, { 0, 0 }, { 0.3, 0 }, { 0.5, 1 }, { 0.55, 1 }, { 0.74, 0 }, { 1, 0 })
		put(c.ev, { 0.36, "pumpBack" }, { 0.48, "eject" }, { 0.68, "pumpFwd" })
		return c
	end
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.2, -0.05, 0.05, 0.04, 5, 5, 11 * w }, { 0.48, -0.04, 0.03, 0.15, 9, 6, 13 * w }, { 0.7, -0.04, 0.05, -0.02, 3, 4, 9 }, { 1, 0, 0, 0, 0, 0, 0 })
	put(c.rh, { 0, "grip" }, { 0.2, "bolt" }, { 0.3, "bolt", 0, 2, 0 }, { 0.48, "bolt", 0, 2, 0 }, { 0.7, "bolt", 0, 2, 0 }, { 0.78, "bolt" }, { 0.97, "grip" })
	put(c.bolt, { 0, 0 }, { 0.3, 0 }, { 0.48, 1 }, { 0.54, 1 }, { 0.7, 0 }, { 1, 0 })
	put(c.lh, { 0, "fore" }, { 1, "fore" })
	put(c.ev, { 0.4, "boltBack" }, { 0.46, "eject" }, { 0.68, "boltFwd" })
	return c
end

function Anims.draw(def, first: boolean, nervous: boolean)
	local heavy = 1 + (1 - def.Weight) * 1.6
	local len = (if first then 1.15 else 0.55) * heavy * (if nervous then 0.82 else 1)
	local c = clip(len, nervous)
	local k = if first then 0.45 else 1
	put(c.gun, { 0, 0.12, -1.25, 0.3, -48, 14, 24 }, { 0.6 * k, 0, 0.05, 0.02, 5, -2, -3 }, { 0.82 * k, 0, -0.02, 0, -1, 0, 1 })
	put(c.lh, { 0, "pouch" }, { 0.3 * k, "pouch" }, { 0.75 * k, "fore" })
	put(c.rh, { 0, "grip" })
	put(c.ev, { 0.05, "cloth" }, { 0.5 * k, "grab" })
	if first then -- досылает патрон
		if def.BoltHand == "R" then
			put(c.rh, { 0.45, "grip" }, { 0.58, "bolt" }, { 0.8, "bolt" }, { 0.96, "grip" })
			put(c.gun, { 0.58, -0.05, 0.06, 0.05, 6, 6, 12 }, { 0.7, -0.04, 0.05, 0.13, 9, 6, 11 }, { 0.77, -0.02, 0.03, -0.02, 2, 3, 6 })
		else
			put(c.lh, { 0.45, "fore" }, { 0.58, "bolt" }, { 0.78, "bolt" }, { 0.95, "fore" })
			put(c.gun, { 0.58, 0.02, 0.06, 0.05, 5, 5, -10 }, { 0.7, 0.02, 0.05, 0.12, 8, 5, -9 }, { 0.77, 0.01, 0.03, -0.02, 2, 3, -5 })
		end
		put(c.bolt, { 0, 0 }, { 0.6, 0 }, { 0.7, 1 }, { 0.73, 1 }, { 0.77, 0 }, { 1, 0 })
		put(c.ev, { 0.67, if def.Slide then "slideBack" else "boltBack" }, { 0.76, if def.Slide then "slide" else "boltFwd" })
	end
	put(c.gun, { 1, 0, 0, 0, 0, 0, 0 })
	return c
end

function Anims.holster(def)
	local c = clip(0.22 * (1 + (1 - def.Weight) * 1.2), false)
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 1, 0.1, -1.25, 0.25, -44, 12, 20 })
	put(c.ev, { 0.1, "cloth" })
	return c
end

-- Осмотр оружия (F): два варианта
function Anims.inspect(def, variant: number, nervous: boolean)
	if variant == 1 or nervous then
		local c = clip(if nervous then 1.7 else 3.6, nervous)
		put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.16, -0.3, 0.12, 0.06, 7, 46, 16 }, { 0.36, -0.32, 0.14, 0.05, 5, 52, 22 }, { 0.46, -0.24, 0.13, 0.08, 7, 26, -6 })
		put(c.gun, { 0.62, -0.12, 0.13, 0.14, 11, -24, -34 }, { 0.8, -0.13, 0.14, 0.13, 10, -28, -38 }, { 1, 0, 0, 0, 0, 0, 0 })
		put(c.lh, { 0, "fore" }, { 0.5, "fore" }, { 0.58, "fore", -1, -2, 3 }, { 0.84, "fore", -1, -2, 3 }, { 0.96, "fore" })
		put(c.ev, { 0.05, "cloth" }, { 0.45, "grab" }, { 0.86, "grab" })
		return c
	end
	-- Приоткрыть магазин и посмотреть, сколько осталось
	local c = clip(2.8, false)
	local p = def.Path or { 0, -8, 0, 0 }
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.18, -0.12, 0.16, 0.12, 20, 18, -24 }, { 0.7, -0.13, 0.17, 0.11, 21, 20, -27 }, { 0.82, -0.05, 0.12, 0.06, 10, 8, -12 }, { 1, 0, 0, 0, 0, 0, 0 })
	put(c.lh, { 0, "fore" }, { 0.2, "mag" }, { 0.78, "mag" }, { 0.95, "fore" })
	put(c.mag, { 0, 0, 0, 0, 0, 1 }, { 0.28, 0, 0, 0, 0, 1 }, { 0.38, p[1] * 0.45, p[2] * 0.45, p[3] * 0.45, p[4] * 0.45, 1 }, { 0.62, p[1] * 0.45, p[2] * 0.45, p[3] * 0.45, p[4] * 0.45, 1 }, { 0.72, 0, 0, 0, 0, 1 })
	if def.Style ~= "mag" then
		c.mag = {}
		put(c.bolt, { 0, 0 }, { 0.3, 0 }, { 0.42, 0.5 }, { 0.6, 0.5 }, { 0.7, 0 }, { 1, 0 })
		put(c.rh, { 0, "grip" }, { 0.26, "bolt" }, { 0.72, "bolt" }, { 0.86, "grip" })
	end
	put(c.ev, { 0.06, "cloth" }, { 0.33, "magOut" }, { 0.71, "magIn" }, { 0.85, "grab" })
	return c
end

-- Крепление прицела. Рука достаёт его из подсумка, ставит на планку, надвигает и зажимает.
-- opt — {t, x, y, z, поворот, видимость}: прицел относительно своего места, сантиметры и градусы
function Anims.optic(_def, on: boolean, nervous: boolean)
	local c = clip(if on then 0.95 else 0.75, nervous)
	c.opt = {}
	local w = if nervous then 1.3 else 1
	if on then
		put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.22, -0.14, 0.03, 0.05, 4, 13, -9 * w }, { 0.55, -0.16, 0.05, 0.04, 5, 16, -11 * w }, { 0.66, -0.16, 0.03, 0.02, 2, 15, -10 }, { 0.8, -0.13, 0.06, 0.05, 6, 12, -8 }, { 1, 0, 0, 0, 0, 0, 0 })
		put(c.lh, { 0, "fore" }, { 0.16, "pouch" }, { 0.24, "pouch" }, { 0.5, "optic", -2, 8, 7 }, { 0.6, "optic", -2, 1, 5 }, { 0.7, "optic", -2, 0, 0 }, { 0.78, "optic", -4, -1, 0 }, { 0.84, "optic", -3, 0, 1 }, { 0.98, "fore" })
		put(c.opt, { 0, -14, -30, 12, 30, 0 }, { 0.24, -14, -30, 12, 30, 0 }, { 0.245, -14, -30, 12, 30, 1 }, { 0.5, 0, 8, 7, 8 * w, 1 }, { 0.6, 0, 0.6, 5, 0, 1 }, { 0.7, 0, 0, 0, 0, 1 }, { 1, 0, 0, 0, 0, 1 })
		put(c.ev, { 0.12, "cloth" }, { 0.58, "tap" }, { 0.69, "magMiss" }, { 0.8, "switch" })
	else
		put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.25, -0.15, 0.04, 0.05, 5, 15, -10 * w }, { 0.55, -0.15, 0.05, 0.04, 4, 14, -9 }, { 1, 0, 0, 0, 0, 0, 0 })
		put(c.lh, { 0, "fore" }, { 0.24, "optic", -3, 0, 1 }, { 0.34, "optic", -4, -1, 0 }, { 0.42, "optic", -2, 0, 0 }, { 0.5, "optic", -2, 0, 5 }, { 0.72, "pouch" }, { 0.78, "pouch" }, { 0.98, "fore" })
		put(c.opt, { 0, 0, 0, 0, 0, 1 }, { 0.42, 0, 0, 0, 0, 1 }, { 0.5, 0, 0.6, 5, 0, 1 }, { 0.72, -14, -30, 12, 30, 1 }, { 0.725, -14, -30, 12, 30, 0 }, { 1, -14, -30, 12, 30, 0 })
		put(c.ev, { 0.32, "switch" }, { 0.48, "magMiss" }, { 0.74, "cloth" })
	end
	return c
end

-- Задержка: завалить ствол, увидеть перекошенный патрон, рвануть затвор и дослать новый.
-- Спокойный делает это одним движением, напуганный дёргает затвор трижды и срывается.
function Anims.unjam(def, nervous: boolean, len: number)
	local c = clip(len, nervous)
	local w = if nervous then 1.4 else 1
	local right = def.BoltHand == "R"
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.14, -0.16, 0.12, 0.08, 9, 26, 24 * w }, { 0.3, -0.17, 0.13, 0.07, 8, 29, 27 * w })
	put(c.ev, { 0.03, "cloth" }, { 0.16, "grab" })
	local pulls = if nervous then { 0.36, 0.5, 0.64 } else { 0.46 }
	put(c.bolt, { 0, 0.35 }, { pulls[1] - 0.04, 0.35 })
	local hand = if right then c.rh else c.lh
	put(hand, { 0, if right then "grip" else "fore" }, { 0.16, if right then "grip" else "fore" }, { pulls[1] - 0.06, "bolt" })
	for i, at in pulls do
		local last = i == #pulls
		put(c.bolt, { at + 0.05, 1 }, { at + 0.08, if last then 1 else 0.4 })
		put(hand, { at + 0.05, "bolt" }, { at + 0.09, "bolt", if last then 0 else 3, if last then 1 else 3, 2 })
		put(c.gun, { at + 0.05, -0.14, 0.1, 0.16, 11, 22, (18 - i * 3) * w }, { at + 0.1, -0.15, 0.12, 0.05, 6, 24, (20 - i * 3) * w })
		put(c.ev, { at + 0.03, if last then "boltBack" else "magMiss" })
	end
	local top = pulls[#pulls]
	put(c.ev, { top + 0.06, "eject" }, { top + 0.17, "boltFwd" }, { top + 0.27, "tap" })
	put(c.bolt, { top + 0.12, 1 }, { top + 0.17, 0 }, { 1, 0 })
	put(hand, { top + 0.13, "bolt" }, { top + 0.2, "bolt", 1, 2, 3 }, { 0.97, if right then "grip" else "fore" })
	put(c.gun, { top + 0.2, -0.05, 0.05, -0.02, 3, 8, 7 }, { 1, 0, 0, 0, 0, 0, 0 })
	return c
end

-- Протереть стекло прицела: рука проходит по линзе туда и обратно
function Anims.wipe()
	local c = clip(1.5, false)
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.2, -0.05, -0.04, 0.02, -2, 6, -7 }, { 0.8, -0.05, -0.04, 0.02, -2, 7, -8 }, { 1, 0, 0, 0, 0, 0, 0 })
	put(c.lh, { 0, "fore" }, { 0.2, "optic", -3, 1, 4 }, { 0.36, "optic", 3, 1, 4 }, { 0.5, "optic", -3, 0, 4 }, { 0.64, "optic", 3, -1, 4 }, { 0.76, "optic", -2, 0, 4 }, { 0.97, "fore" })
	put(c.ev, { 0.12, "cloth" }, { 0.38, "cloth" }, { 0.6, "cloth" })
	return c
end

-- Граната: левая рука берётся за кольцо и дёргает его в сторону
function Anims.pin(nervous: boolean)
	local c = clip(if nervous then 0.62 else 0.72, nervous)
	-- поднёс к груди, продел палец, рывок: руки расходятся, корпус гранаты уходит вправо
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.3, -0.17, 0.12, 0.16, 6, 22, 14 }, { 0.5, -0.18, 0.12, 0.17, 7, 24, 16 }, { 0.6, -0.02, 0.15, 0.2, 2, 2, -14 }, { 0.75, 0.02, 0.1, 0.14, 6, 4, -8 }, { 1, 0, 0, 0, 0, 0, 0 })
	put(c.lh, { 0, "fore" }, { 0.28, "bolt", -2, 1, 1 }, { 0.36, "bolt" }, { 0.5, "bolt" }, { 0.6, "bolt", -15, 4, 5 }, { 0.8, "bolt", -20, -8, 10 }, { 1, "bolt", -24, -16, 12 })
	put(c.ev, { 0.03, "cloth" }, { 0.3, "grab" }, { 0.54, "switch" })
	return c
end

-- Бросок: замах, выпуск в верхней точке, рука по инерции проваливается вниз и возвращается.
-- soft — снизу, маятником под ноги. Граната улетает на Anims.LET секунде
Anims.LET = 0.24
function Anims.toss(soft: boolean)
	local c = clip(0.62, false)
	if soft then
		put(c.gun, { 0, 0.02, -0.12, 0.3, 30, 0, 0 }, { 0.22, 0.04, -0.34, 0.5, 52, 0, 4 }, { 0.38, -0.06, -0.06, -0.55, -4, 0, 0 }, { 0.5, -0.1, 0.12, -0.85, -34, 0, -4 }, { 0.74, -0.06, -0.3, -0.5, -46, 0, 0 }, { 1, 0, -1.1, 0, -40, 0, 0 })
	else
		put(c.gun, { 0, 0.1, 0.22, 0.3, 24, 0, -8 }, { 0.2, 0.2, 0.42, 0.62, 58, -6, -20 }, { 0.37, -0.02, 0.44, -0.6, -18, 2, 2 }, { 0.48, -0.16, 0.16, -1.1, -52, 4, 14 }, { 0.7, -0.34, -0.5, -0.75, -84, 6, 22 }, { 1, -0.1, -1.3, -0.1, -60, 0, 10 })
	end
	-- левая рука держит равновесие: сперва вперёд, на цель, потом к телу
	put(c.lh, { 0, "bolt", -24, -16, 12 }, { 0.24, "bolt", -26, 4, -34 }, { 0.5, "bolt", -30, -14, 8 }, { 1, "pouch" })
	put(c.ev, { 0.12, "cloth" }, { 0.4, "aim" })
	return c
end

-- Тумблер фонарика: левая рука уходит с цевья вперёд, большой палец жмёт, рука возвращается
function Anims.torch(on: boolean)
	local c = clip(0.42, false)
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.38, -0.015, -0.012, 0.012, -0.6, 1.6, -2.4 }, { 0.46, -0.012, -0.02, 0.016, -1.2, 1.2, if on then -2.8 else -1.8 }, { 1, 0, 0, 0, 0, 0, 0 })
	put(c.lh, { 0, "fore" }, { 0.32, "fore", 0.6, 1.4, -2.6 }, { 0.42, "fore", 0.6, 0.9, -2.6 }, { 0.6, "fore", 0.4, 1, -1.6 }, { 1, "fore" })
	put(c.ev, { 0.06, "cloth" })
	return c
end

-- Мелкие движения в покое. Спокойный перехватывает цевьё, напуганный озирается стволом.
function Anims.fidget(def, nervous: boolean, seed: number)
	local rng = Random.new(seed)
	if nervous then
		local side = if rng:NextNumber() < 0.5 then -1 else 1
		local how = rng:NextInteger(1, 8)
		if how == 1 then -- трясущейся рукой вытирает ладонь о штанину и хватает цевьё заново
			local c = clip(1.3, true)
			put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.2, 0.02, -0.05, 0.03, -4, 3, -6 }, { 0.4, 0.015, -0.045, 0.028, -3, 4, -7 }, { 0.55, 0.02, -0.055, 0.03, -5, 2, -6 }, { 0.8, 0, 0.01, 0, 1, 0, 1 }, { 1, 0, 0, 0, 0, 0, 0 })
			put(c.lh, { 0, "fore" }, { 0.18, "fore", -4, -9, 8 }, { 0.32, "fore", -5, -12, 9 }, { 0.44, "fore", -4, -9, 10 }, { 0.56, "fore", -5, -12, 9 }, { 0.78, "fore", 0, 1, 0 }, { 1, "fore" })
			put(c.ev, { 0.24, "cloth" }, { 0.42, "cloth" }, { 0.76, "grab" })
			return c
		elseif how == 2 then -- проверяет, на месте ли магазин: шлёпает по нему дважды
			local c = clip(0.95, true)
			put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.26, 0.02, 0.03, 0.05, 6, -5, 10 }, { 0.38, 0.02, 0.045, 0.05, 7.5, -5, 11 }, { 0.52, 0.02, 0.03, 0.05, 6, -5, 10 }, { 0.62, 0.02, 0.045, 0.05, 7.5, -5, 11 }, { 1, 0, 0, 0, 0, 0, 0 })
			put(c.lh, { 0, "fore" }, { 0.24, "mag", 0, -5, 0 }, { 0.36, "mag" }, { 0.5, "mag", 0, -4, 0 }, { 0.6, "mag" }, { 1, "fore" })
			put(c.ev, { 0.37, "grab" }, { 0.61, "grab" })
			return c
		elseif how == 3 then -- услышал шорох: рывком вниз-вбок, замер, медленно отпустило
			local c = clip(1.5, true)
			put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.07, 0.04 * side, 0.015, 0.03, 3, -15 * side, 4 * side }, { 0.4, 0.035 * side, 0.012, 0.028, 2.6, -14.4 * side, 3.6 * side }, { 0.48, 0.04 * side, 0.016, 0.03, 3.4, -15.4 * side, 4.2 * side }, { 1, 0, 0, 0, 0, 0, 0 })
			put(c.ev, { 0.05, "cloth" })
			return c
		elseif how == 4 then -- руки ходят ходуном: пытается успокоить ствол и не может
			local c = clip(1.2, true)
			local keys = { { 0, 0, 0, 0, 0, 0, 0 } }
			for k = 1, 9 do
				table.insert(keys, { k / 10.5, rng:NextNumber(-0.014, 0.014), rng:NextNumber(-0.02, 0.006), rng:NextNumber(0, 0.02), rng:NextNumber(-2.4, 2), rng:NextNumber(-2.2, 2.2), rng:NextNumber(-3, 3) })
			end
			table.insert(keys, { 1, 0, 0, 0, 0, 0, 0 })
			put(c.gun, table.unpack(keys))
			put(c.ev, { 0.3, "cloth" })
			return c
		elseif how == 5 then -- утирает пот предплечьем, ствол уходит вниз
			local c = clip(1.35, true)
			put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.25, 0.05, -0.12, 0.06, -12, 6, 8 }, { 0.55, 0.05, -0.13, 0.06, -13, 7, 9 }, { 0.8, 0.01, -0.01, 0.01, -1, 0, 0 }, { 1, 0, 0, 0, 0, 0, 0 })
			put(c.lh, { 0, "fore" }, { 0.28, "fore", -3, 13, 9 }, { 0.42, "fore", 3, 15, 10 }, { 0.56, "fore", 7, 14, 10 }, { 0.8, "fore", 0, 1, 0 }, { 1, "fore" })
			put(c.ev, { 0.3, "cloth" }, { 0.5, "cloth" }, { 0.8, "grab" })
			return c
		elseif how == 6 then -- вжимает приклад в плечо и съёживается
			local c = clip(1.6, true)
			put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.18, -0.03, 0.03, 0.09, 4, 2, -4 }, { 0.6, -0.032, 0.026, 0.095, 3.4, 2.6, -4.6 }, { 0.72, -0.028, 0.034, 0.088, 4.4, 1.6, -3.6 }, { 1, 0, 0, 0, 0, 0, 0 })
			put(c.ev, { 0.12, "cloth" }, { 0.7, "cloth" })
			return c
		end
		local c = clip(0.9, true)
		put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.14, 0.03 * side, 0.02, 0.02, 2, -9 * side, 3 * side }, { 0.34, 0.03 * side, 0, 0.02, 1, -10 * side, 4 * side }, { 0.48, -0.03 * side, 0.02, 0.01, 2, 7 * side, -3 * side }, { 0.7, -0.02 * side, 0, 0.01, 0, 6 * side, -2 * side }, { 1, 0, 0, 0, 0, 0, 0 })
		put(c.lh, { 0, "fore" }, { 0.5, "fore" }, { 0.6, "fore", -1, -3, 2 }, { 0.72, "fore" })
		put(c.ev, { 0.12, "cloth" }, { 0.62, "grab" })
		return c
	end
	local v = rng:NextInteger(1, 3)
	local c = clip(2.2, false)
	if v == 1 then
		put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.3, 0, -0.04, 0.03, -3, 2, -5 }, { 0.65, 0.01, -0.03, 0.02, -2, 2, -6 }, { 1, 0, 0, 0, 0, 0, 0 })
		put(c.lh, { 0, "fore" }, { 0.2, "fore", -2, -4, 3 }, { 0.42, "fore", -2, -5, 6 }, { 0.66, "fore" })
		put(c.ev, { 0.62, "grab" })
	elseif v == 2 then
		put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.35, 0.05, 0.05, 0.05, 4, -8, 9 }, { 0.6, 0.05, 0.05, 0.05, 4, -9, 10 }, { 1, 0, 0, 0, 0, 0, 0 })
		put(c.ev, { 0.1, "cloth" })
	else
		put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.4, -0.02, -0.1, 0.02, -8, 4, 3 }, { 0.7, -0.02, -0.1, 0.02, -8, 4, 3 }, { 1, 0, 0, 0, 0, 0, 0 })
		put(c.ev, { 0.08, "cloth" })
	end
	return c
end

-- Оборвать движение: из текущего положения плавно вернуть оружие в стойку
function Anims.settle(gun: { number })
	local c = clip(0.2, false)
	put(c.gun, { 0, table.unpack(gun) }, { 1, 0, 0, 0, 0, 0, 0 })
	put(c.lh, { 0, "mag" }, { 1, "fore" })
	return c
end

-- Осечка: пустой магазин
function Anims.dry()
	local c = clip(0.24, false)
	put(c.gun, { 0, 0, 0, 0, 0, 0, 0 }, { 0.25, 0, -0.008, 0.012, -0.8, 0, 0.6 }, { 1, 0, 0, 0, 0, 0, 0 })
	put(c.ev, { 0, "dry" })
	return c
end

-- Выборка -----------------------------------------------------------------

local function segment(keys, t)
	local n = #keys
	if t <= keys[1][1] then
		return keys[1], keys[1], 0
	end
	for i = 2, n do
		if t < keys[i][1] then
			local a, b = keys[i - 1], keys[i]
			return a, b, (t - a[1]) / math.max(1e-5, b[1] - a[1])
		end
	end
	return keys[n], keys[n], 0
end

local function ease(x, nervous)
	if nervous then -- рывок и лёгкий перелёт
		local y = 1 - (1 - x) ^ 3
		return y + math.sin(x * math.pi) * 0.06
	end
	return x * x * (3 - 2 * x)
end

-- Числовая дорожка → список значений (или nil, если дорожки нет)
function Anims.numbers(keys, t: number, nervous: boolean): { number }?
	if #keys == 0 then
		return nil
	end
	local a, b, x = segment(keys, t)
	local k = ease(x, nervous)
	local out = {}
	for i = 2, #a do
		local u, v = a[i] or 0, b[i] or 0
		out[i - 1] = u + (v - u) * k
	end
	return out
end

-- Ступенчатая дорожка (видимость)
function Anims.step(keys, t: number): number?
	if #keys == 0 then
		return nil
	end
	local a = segment(keys, t)
	return a[2]
end

-- Дорожка руки → якорь А, якорь Б и доля между ними
function Anims.hand(keys, t: number, nervous: boolean)
	if #keys == 0 then
		return nil
	end
	local a, b, x = segment(keys, t)
	return a, b, ease(x, nervous)
end

return Anims
