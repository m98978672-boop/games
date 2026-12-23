-- Пружина для чисел и Vector3: на ней держатся отдача, качание камеры и рук.
local Spring = {}
Spring.__index = Spring

-- zero — значение в покое, freq — скорость (рад/с), damp — затухание (1 — без перелёта)
function Spring.new(zero: any, freq: number, damp: number)
	return setmetatable({ p = zero, v = zero * 0, t = zero, f = freq, d = damp }, Spring)
end

function Spring:step(dt: number): any
	local n = math.clamp(math.ceil(dt * 120), 1, 10)
	local h = math.min(dt, 0.08) / n
	for _ = 1, n do
		local a = (self.t - self.p) * (self.f * self.f) - self.v * (2 * self.d * self.f)
		self.v += a * h
		self.p += self.v * h
	end
	return self.p
end

function Spring:push(v: any)
	self.v += v
end

function Spring:snap(value: any)
	self.p = value
	self.t = value
	self.v = value * 0
end

return Spring
