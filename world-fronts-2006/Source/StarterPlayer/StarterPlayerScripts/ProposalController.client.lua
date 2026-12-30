--!strict
-- World Fronts: 2006 — StarterPlayerScripts/ProposalController.client.lua
-- Карточки предложений государства: варианты, стоимость, последствия, рекомендация Advisor.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local Formatters = require(ReplicatedStorage.Shared.Formatters)
local StateStore = require(script.Parent:WaitForChild("StateStore"))
local UIBuilder = require(script.Parent:WaitForChild("UIBuilder"))

local Theme = UIBuilder.Theme

local panel = UIBuilder.panel("STATE PROPOSALS", "proposals", UDim2.new(0, 470, 0, 430))
panel.Position = UDim2.new(0, 112, 0, 66)
local body = panel:FindFirstChild("Body") :: Frame
local status = UIBuilder.label(body, "", UDim2.new(1, 0, 0, 18), UDim2.new(0, 0, 0, 0), 12)
status.TextColor3 = Theme.textDim
local scroller = UIBuilder.scroller(body, "Proposals", UDim2.new(1, 0, 1, -24), UDim2.new(0, 0, 0, 20))

local pendingConfirm: { proposalId: string?, choiceIndex: number? } = {}

local function effectText(choice: any): string
	local parts = {}
	local fx = choice.effects or {}
	for key, value in pairs(fx) do
		table.insert(parts, string.format("%s %s%d", key, value >= 0 and "+" or "", value))
	end
	table.sort(parts)
	return table.concat(parts, ", ")
end

local function costText(choice: any): string
	local cost = choice.cost or choice.costs or {}
	if next(cost) == nil then return "без затрат" end
	return Formatters.resourceLine(cost)
end

local function requestChoice(proposalId: string, choiceIndex: number, label: string)
	if pendingConfirm.proposalId == proposalId and pendingConfirm.choiceIndex == choiceIndex then
		UIBuilder.fire("SelectProposal", proposalId, choiceIndex)
		UIBuilder.hint("Решение отправлено: " .. label)
		pendingConfirm = {}
		return
	end
	pendingConfirm = { proposalId = proposalId, choiceIndex = choiceIndex }
	UIBuilder.hint("Нажмите ещё раз для подтверждения: " .. label)
end

local function render(snapshot: any)
	UIBuilder.clear(scroller)
	local me = snapshot ~= nil and snapshot.me or nil
	if me == nil then
		status.Text = "Ожидание состояния..."
		return
	end
	local proposals = me.proposals or {}
	status.Text = string.format("Активных предложений: %d (таймер обновляется сервером)", #proposals)
	if #proposals == 0 then
		local empty = UIBuilder.label(scroller, "Новых предложений нет. Они появятся по ходу кампании.", UDim2.new(1, -8, 0, 20), UDim2.new(0, 0, 0, 0), 12)
		empty.TextColor3 = Theme.textDim
		return
	end
	for _, p in ipairs(proposals) do
		local card = Instance.new("Frame")
		card.Size = UDim2.new(1, -8, 0, 150)
		card.BackgroundColor3 = Theme.panelAlt
		card.BorderSizePixel = 1
		card.BorderColor3 = Theme.border
		card.Parent = scroller

		local urgency = p.urgency or 1
		local title = UIBuilder.label(card, string.format("[%s] %s", tostring(p.category), tostring(p.title)),
			UDim2.new(1, -12, 0, 20), UDim2.new(0, 6, 0, 4), 13)
		title.Font = Theme.fontBold
		title.TextColor3 = urgency >= 3 and Theme.bad or Theme.text

		local desc = UIBuilder.label(card, tostring(p.description), UDim2.new(1, -12, 0, 32), UDim2.new(0, 6, 0, 24), 11)
		desc.TextWrapped = true
		desc.TextColor3 = Theme.textDim

		local timer = UIBuilder.label(card, "До истечения: " .. Formatters.timeLeft(p.deadline or 0),
			UDim2.new(1, -12, 0, 14), UDim2.new(0, 6, 0, 56), 10)
		timer.TextColor3 = Theme.warn

		local rec = p.aiRecommendation
		local recText = ""
		if rec ~= nil and rec.choiceIndex ~= nil then
			recText = string.format("Advisor: вариант %d (уверенность %d%%)", rec.choiceIndex, math.floor((rec.confidence or 0.5) * 100))
		end
		local recLbl = UIBuilder.label(card, recText, UDim2.new(1, -12, 0, 14), UDim2.new(0, 6, 0, 70), 10)
		recLbl.TextColor3 = Theme.accent

		local choices = p.choices or {}
		for i, choice in ipairs(choices) do
			if i > 3 then break end
			local y = 84 + (i - 1) * 22
			local btn = UIBuilder.button(card, string.format("%d) %s · %s · %s", i, tostring(choice.text), costText(choice), effectText(choice)),
				UDim2.new(1, -12, 0, 20), UDim2.new(0, 6, 0, y), function()
					requestChoice(p.id, i, tostring(choice.text))
				end)
			btn.TextSize = 10
			btn.TextXAlignment = Enum.TextXAlignment.Left
			if rec ~= nil and rec.choiceIndex == i then
				btn.TextColor3 = Theme.good
			end
		end
	end
end

StateStore.subscribe(render)

-- Таймер предложений: перерисовка раз в секунду
task.spawn(function()
	while true do
		task.wait(1)
		if panel.Visible then
			local snapshot = StateStore.get()
			if snapshot ~= nil then render(snapshot) end
		end
	end
end)

return nil
