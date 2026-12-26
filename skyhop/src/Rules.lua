-- Чистая логика: проверяется отдельно от Roblox Studio.
local Rules = {}

local function finite(value, fallback)
	if type(value) ~= "number" or value ~= value or value == math.huge or value == -math.huge then
		return fallback
	end
	return value
end

function Rules.clampInteger(value, minimum, maximum, fallback)
	local number = finite(value, fallback)
	return math.clamp(math.floor(number), minimum, maximum)
end

function Rules.sanitizeProfile(raw, trails)
	local source = if type(raw) == "table" then raw else {}
	local allowed = {}
	for _, trail in ipairs(trails) do
		allowed[trail.Id] = true
	end
	local owned = { mint = true }
	if type(source.owned) == "table" then
		for id, value in pairs(source.owned) do
			if allowed[id] and value == true then
				owned[id] = true
			end
		end
	end
	local equipped = if type(source.equipped) == "string" and owned[source.equipped] then source.equipped else "mint"
	local daily = if type(source.daily) == "string" then source.daily else ""
	return {
		coins = Rules.clampInteger(source.coins, 0, 100000000, 0),
		stars = Rules.clampInteger(source.stars, 0, 100000000, 0),
		finishes = Rules.clampInteger(source.finishes, 0, 100000000, 0),
		best = math.max(0, finite(source.best, 0)),
		owned = owned,
		equipped = equipped,
		daily = daily,
	}
end

function Rules.formatTime(seconds)
	local value = math.max(0, math.floor(finite(seconds, 0)))
	return string.format("%02d:%02d", math.floor(value / 60), value % 60)
end

function Rules.dailyKey(now)
	local date = os.date("!*t", now)
	return string.format("%04d-%02d-%02d", date.year, date.month, date.day)
end

function Rules.canAdvance(current, requested, maximum)
	if type(requested) ~= "number" or requested ~= math.floor(requested) then
		return false
	end
	return requested >= 1 and requested <= maximum and requested == current + 1
end

function Rules.canCollect(collected, starId, starStage, checkpoint)
	return type(starId) == "string" and not collected[starId] and starStage <= checkpoint + 1
end

function Rules.starReward(base, windActive)
	return base * (if windActive then 2 else 1)
end

function Rules.finishReward(base, starBonusAt, starBonusValue, runStars)
	return base + (if runStars >= starBonusAt then starBonusValue else 0)
end

function Rules.newBest(current, elapsed)
	if type(elapsed) ~= "number" or elapsed <= 0 or elapsed ~= elapsed or elapsed == math.huge then
		return current
	end
	if current <= 0 or elapsed < current then
		return elapsed
	end
	return current
end

function Rules.purchase(profile, trail)
	if not trail then
		return false, "Неизвестный след."
	end
	if profile.owned[trail.Id] then
		profile.equipped = trail.Id
		return true, "След выбран: " .. trail.Name
	end
	if profile.coins < trail.Price then
		return false, "Не хватает монет. Собери ещё звёзды!"
	end
	profile.coins -= trail.Price
	profile.owned[trail.Id] = true
	profile.equipped = trail.Id
	return true, "Новый след: " .. trail.Name
end

return Rules
