-- StarterPlayer/StarterPlayerScripts/EndingClient (LocalScript)
-- Экран концовки: оживляет готовый StarterGui/EndingScreenUI (Root/Title/Description/Continue).
-- Сервер шлёт ShowEnding(endingId, title, text). Кнопка «В лагерь» = респаун в лобби через LobbyManager.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui", 15)
local gui = playerGui and playerGui:WaitForChild("EndingScreenUI", 180)
if not gui then
	warn("[EndingClient] Нет StarterGui/EndingScreenUI — сначала запусти Command Bar сборщик (01_CommandBar_Build)")
	return
end
local root = gui:WaitForChild("Root", 10)
local titleLabel = root and root:FindFirstChild("Title", true)
local descLabel = root and root:FindFirstChild("Description", true)
local continueButton = root and root:FindFirstChild("Continue", true)
if not (root and titleLabel and descLabel and continueButton) then
	warn("[EndingClient] В EndingScreenUI не хватает Root/Title/Description/Continue — пересоберите мир (01_CommandBar_Build)")
	return
end

local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local ShowEndingRemote = Remotes:WaitForChild("ShowEnding")
local LobbyRequest = Remotes:WaitForChild("LobbyRequest")

ShowEndingRemote.OnClientEvent:Connect(function(endingId, title, text)
	titleLabel.Text = tostring(title or "")
	descLabel.Text = tostring(text or "")
	root.Visible = true
	-- FirstPersonController сам не лочит мышь, пока виден EndingScreenUI
end)

continueButton.MouseButton1Click:Connect(function()
	root.Visible = false
	LobbyRequest:FireServer("Respawn")
end)

print("[EndingClient] Готов: экран концовок активен")
