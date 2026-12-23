-- Маленький сигнал для общения модулей внутри одного клиента или сервера.
local Signal = {}
Signal.__index = Signal

function Signal.new()
	return setmetatable({ _fns = {} }, Signal)
end

function Signal:Connect(fn)
	table.insert(self._fns, fn)
	return {
		Disconnect = function()
			local i = table.find(self._fns, fn)
			if i then
				table.remove(self._fns, i)
			end
		end,
	}
end

function Signal:Fire(...)
	for _, fn in table.clone(self._fns) do
		task.spawn(fn, ...)
	end
end

return Signal
