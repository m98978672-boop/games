--!strict
-- Форматирование чисел для интерфейса (раздел 20). Русская запись:
-- тысячи отделяются пробелом, например 1 250 000.

local Format = {}

function Format.int(n: number): string
	local negative = n < 0
	local digits = string.format("%d", math.floor(math.abs(n) + 0.5))
	local parts: { string } = {}
	while #digits > 3 do
		table.insert(parts, 1, string.sub(digits, -3))
		digits = string.sub(digits, 1, -4)
	end
	table.insert(parts, 1, digits)
	local grouped = table.concat(parts, " ")
	if negative then
		return "-" .. grouped
	end
	return grouped
end

-- Изменение ресурса за ход со знаком: +12, -3, 0.
function Format.delta(n: number): string
	local rounded = math.floor(n + 0.5)
	if rounded > 0 then
		return "+" .. Format.int(rounded)
	elseif rounded < 0 then
		return Format.int(rounded)
	end
	return "0"
end

return Format
