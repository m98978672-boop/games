-- Pure rules shared with the offline tests. No Roblox services are required.
local Rules = {}
Rules.Blocks = {
    Dirt = {health = 50, dirt = 1, stone = 0, ore = 0},
    Stone = {health = 150, dirt = 0, stone = 3, ore = 0},
    Reinforced = {health = 250, dirt = 0, stone = 4, ore = 1},
}
function Rules.crystalUpgradeCost(level)
    return 5 + 10 * level, 1 + 2 * level
end
function Rules.toolUpgradeCost(level)
    return 8 + 8 * level, 1 + level
end
function Rules.toolPower(level)
    return 3 + (level - 1) * 2, 25 + (level - 1) * 5
end
function Rules.desiredBots(players, target, limit)
    if players <= 0 then return 0 end
    return math.max(0, math.min(limit, target - players))
end
function Rules.waveSize(wave, players, bots)
    local strength = players + bots * 0.6
    local scale = math.max(1, math.min(2, strength / 5.2))
    return math.floor((5 + wave * 4) * scale)
end
function Rules.waveSpawnInterval(wave, total, baseInterval)
    local baseCount = 5 + wave * 4
    return baseInterval * baseCount / math.max(baseCount, total)
end
function Rules.enemyKind(wave, index, total, finalWave)
    if wave == finalWave and index == total then return "Boss" end
    if wave >= 3 and index % 5 == 0 then return "Breaker" end
    if wave >= 2 and index % 3 == 0 then return "Runner" end
    return "Basic"
end
function Rules.isFiniteCoordinate(n)
    return type(n) == "number" and n == n and n > -10000 and n < 10000
end
function Rules.snap(n, size)
    return math.floor(n / size + 0.5) * size
end
return Rules
