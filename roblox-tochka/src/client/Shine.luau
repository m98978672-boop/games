--[[
	Живые облики. У легендарных и реликвий полосы не стоят на месте: по стволу бежит свет,
	один цвет перетекает в другой. Меняется только цвет готовых деталей, двадцать раз в секунду
	и только у тех, что рядом с камерой, поэтому кадр от этого не тяжелеет.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local GunModels = require(Shared.GunModels)
local Skins = require(Shared.Skins)
local State = require(script.Parent.State)

local Shine = {}
local live: { [Model]: any } = {}
local at, scanAt = 0, 0

function Shine.add(model: Model)
	local skin = model:GetAttribute("Skin")
	local _, finish = Skins.parse(skin)
	if live[model] or not finish or not finish.live then
		return
	end
	local parts = {}
	for _, d in model:GetChildren() do
		if d.Name == "Band" then
			table.insert(parts, d)
		end
	end
	if #parts > 0 then
		live[model] = { parts = parts, colors = finish.bands, speed = finish.live, born = os.clock() }
	end
end
GunModels.made = Shine.add

function Shine.step()
	local now = os.clock()
	if now < at then
		return
	end
	at = now + 0.05
	if now > scanAt then -- оружие в руках у других приходит с сервера
		scanAt = now + 0.7
		local folder = State.at("Characters")
		for _, char in if folder then folder:GetChildren() else {} do
			local gun = char:FindFirstChild("Gun")
			if gun then
				Shine.add(gun)
			end
		end
	end
	local camera = workspace.CurrentCamera
	for model, s in live do
		if not model.Parent then
			if now - s.born > 1 then -- модель только что собрана и ещё не вставлена
				live[model] = nil
			end
			continue
		end
		local first = s.parts[1]
		if first and model:IsDescendantOf(workspace) and camera and (first.Position - camera.CFrame.Position).Magnitude > 45 then
			continue
		end
		local n = #s.colors
		for i, p in s.parts do
			local t = (now * s.speed + i * 0.17) % n
			local a, b = math.floor(t), t % 1
			local wave = 0.72 + 0.28 * math.sin(now * s.speed * 4 - i * 0.55)
			p.Color = s.colors[a % n + 1]:Lerp(s.colors[(a + 1) % n + 1], b):Lerp(Color3.new(), 1 - wave)
		end
	end
end

return Shine
