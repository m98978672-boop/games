-- Pure rules shared with the offline tests. No Roblox services are required.
local Rules = {}
Rules.Blocks = {
    Dirt = {health = 50, dirt = 1, stone = 0, ore = 0, weight = 1, capacity = 4},
    Stone = {health = 150, dirt = 0, stone = 3, ore = 0, weight = 2, capacity = 9},
    Reinforced = {health = 250, dirt = 0, stone = 4, ore = 1, weight = 3, capacity = 18},
}
-- Craftable construction inventory: each recipe yields one distinct, usable
-- block. Variations deliberately differ in colour and support/health as well
-- as price; they are building materials, not 57 weapon or tool types.
Rules.CraftRecipes = {}
Rules.CraftById = {}
local variants = {
    {"Обычный",150,135,115}, {"Светлый",205,196,174}, {"Тёмный",63,63,67},
    {"Красный",170,74,65}, {"Оранжевый",195,117,62}, {"Золотой",191,159,72},
    {"Оливковый",116,128,70}, {"Зелёный",71,140,82}, {"Мятный",88,162,131},
    {"Бирюзовый",63,144,143}, {"Голубой",88,153,181}, {"Синий",65,99,166},
    {"Сиреневый",130,100,170}, {"Пурпурный",153,79,151}, {"Розовый",196,128,148},
    {"Коричневый",120,86,64}, {"Песочный",200,178,130}, {"Сланцевый",105,123,130},
    {"Медный",165,109,72},
}
local families = {
    {id="Clay", name="глиняный", base="Dirt", dirt=2,stone=0,ore=0,wood=0},
    {id="Masonry", name="каменный", base="Stone", dirt=0,stone=4,ore=0,wood=0},
    {id="Alloy", name="армированный", base="Reinforced", dirt=0,stone=5,ore=2,wood=0},
}
for _, family in ipairs(families) do
    local base = Rules.Blocks[family.base]
    for i, variant in ipairs(variants) do
        local id = family.id .. tostring(i)
        local recipe = {id=id, name=variant[1] .. " " .. family.name .. " блок", family=family.base,
            dirt=family.dirt, stone=family.stone, ore=family.ore, wood=family.wood + (i>1 and 1 or 0)}
        Rules.CraftRecipes[#Rules.CraftRecipes+1] = recipe
        Rules.CraftById[id] = recipe
        Rules.Blocks[id] = {health=base.health + ((i-1)%3)*5, capacity=base.capacity + ((i-1)%3),
            weight=base.weight, dirt=0,stone=0,ore=0, crafted=true, color={variant[2],variant[3],variant[4]}, family=family.base}
    end
end
-- Functional equipment and consumables, in addition to cosmetic block variants.
-- Every tier has an explicit cost and magnitude; all effects are server-side.
Rules.GearFamilies = {
    {id="Pick", name="Кирка", effect="Mining", unit="добыча +"},
    {id="Blade", name="Меч", effect="Attack", unit="урон +"},
    {id="Vest", name="Броня", effect="Armor", unit="защита % "},
    {id="Medkit", name="Аптечка", effect="Heal", unit="здоровье +"},
    {id="CrystalKit", name="Ремкомплект кристалла", effect="Crystal", unit="прочность +"},
    {id="Charge", name="Боевой заряд", effect="Charge", unit="урон "},
}
for _, family in ipairs(Rules.GearFamilies) do
    for tier=1,10 do
        local id=family.id..tier
        local value=family.effect=="Mining" and tier
            or family.effect=="Attack" and tier*3
            or family.effect=="Armor" and tier*3
            or family.effect=="Heal" and (10+tier*5)
            or family.effect=="Crystal" and tier*25
            or (20+tier*10)
        local recipe={id=id,name=family.name.." "..tier,effect=family.effect,value=value,
            description=family.unit..value,dirt=family.effect=="Heal" and tier or 0,
            stone=family.effect=="Heal" and 0 or 2+tier,
            ore=(family.effect=="Heal" and 0 or math.floor(tier/3)),wood=1+math.floor((tier-1)/4)}
        Rules.CraftRecipes[#Rules.CraftRecipes+1]=recipe
        Rules.CraftById[id]=recipe
    end
end
function Rules.playerDamage(damage, armorCrafted, armorPercent)
    local reduction=math.max(armorCrafted and 0.25 or 0,math.max(0,math.min(30,armorPercent or 0))/100)
    return damage*(1-reduction)
end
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
