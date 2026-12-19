-- Pure rules shared with the offline tests. No Roblox services are required.
local Rules = {}
Rules.Blocks = {
    Dirt = {health = 50, dirt = 1, stone = 0, ore = 0, weight = 1, capacity = 4},
    Stone = {health = 150, dirt = 0, stone = 3, ore = 0, weight = 2, capacity = 9},
    Reinforced = {health = 250, dirt = 0, stone = 4, ore = 1, weight = 3, capacity = 18},
}
function Rules.blockCapacity(spec, health)
    return math.max(0, spec.capacity * health / spec.health)
end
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
    return math.min(128, math.floor((5 + wave * 4) * scale))
end
function Rules.waveSpawnInterval(wave, total, baseInterval)
    local baseCount = math.min(5 + wave * 4, total)
    return baseInterval * baseCount / math.max(1, total)
end
-- Bounded escalation; higher waves flank and scout farther around obstructions.
function Rules.enemyAdaptation(wave)
    return math.min(2.5, 1 + math.max(0, wave - 4) * 0.035), wave >= 10 and 2 or wave >= 5 and 1 or 0
end
function Rules.enemyKind(wave, index, total, finalWave, mode)
    local bossWave = mode == "Survival" and wave % finalWave == 0 or mode ~= "Survival" and wave == finalWave
    if bossWave and index == total then return "Boss" end
    if wave >= 3 and index % 5 == 0 then return "Creeper" end
    if wave >= 2 and index % 3 == 0 then return "Skeleton" end
    return "Zombie"
end
function Rules.artilleryWave(wave) return wave > 0 and wave % 10 == 0 end
function Rules.recoveryWave(wave) return wave > 0 and wave % 20 == 0 end
function Rules.dustMaturesAt(wave) return wave + 3 end
Rules.Recipes = {
    Sword = {stone = 8, ore = 3},
    Armor = {stone = 10, ore = 4},
}
function Rules.isFiniteCoordinate(n)
    return type(n) == "number" and n == n and n > -10000 and n < 10000
end
function Rules.snap(n, size)
    return math.floor(n / size + 0.5) * size
end
return Rules
