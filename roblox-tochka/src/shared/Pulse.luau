-- Ответ на проверку «клиент жив». Сервер присылает случайное число, клиент обязан
-- вернуть результат этой функции. Вырезанный или подменённый клиент ответить не сможет.
return function(nonce: number, userId: number): number
	local x = bit32.bxor(nonce, math.abs(userId) % 2147483647)
	for i = 1, 6 do
		x = bit32.bxor(bit32.lrotate(x, 5 + i), (x * 31 + 40503 * i) % 4294967296)
	end
	return x
end
