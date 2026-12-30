--!strict
-- World Fronts: 2006 — Shared/Formatters.lua
local Utilities = require(script.Parent.Utilities)

local Formatters = {}

function Formatters.resourceLine(bag: { [string]: number }): string
	local parts: { string } = {}
	for _, key in ipairs({ "Gold", "Food", "Materials", "Fuel", "Energy", "Oil", "RareMetals" }) do
		local v = bag[key] or 0
		if v ~= 0 then
			table.insert(parts, key .. ": " .. Utilities.formatInt(v))
		end
	end
	if #parts == 0 then return "—" end
	return table.concat(parts, "  ")
end

function Formatters.percent(v: number): string
	return tostring(math.floor(v + 0.5)) .. "%"
end

function Formatters.timeLeft(deadline: number): string
	local left = deadline - os.time()
	if left <= 0 then return "expired" end
	local m = math.floor(left / 60)
	local s = left % 60
	return string.format("%d:%02d", m, s)
end

return Formatters
