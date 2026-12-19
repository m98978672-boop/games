-- Independent atomic match awards: no whole-profile overwrite and no cross-server session lock.
local Progress = {}
local RECEIPT_LIMIT = 128
local function nonnegative(value, limit)
    if type(value) ~= "number" or value ~= value or value < 0 or value == math.huge then return 0 end
    return math.min(math.floor(value), limit)
end
function Progress.normalize(raw)
    raw = type(raw) == "table" and raw or {}
    local profile = {
        coins = nonnegative(raw.coins, 1000000000),
        wins = nonnegative(raw.wins, 10000000),
        matches = nonnegative(raw.matches, 10000000),
        revision = nonnegative(raw.revision, 1000000000),
        receipts = {},
        owned = {Default = true},
        selected = "Default",
    }
    if type(raw.owned) == "table" then
        for _, style in ipairs({"Azure", "Gold"}) do
            if raw.owned[style] == true then profile.owned[style] = true end
        end
    end
    if type(raw.selected) == "string" and profile.owned[raw.selected] then profile.selected = raw.selected end
    -- Keep an ordered, bounded receipt history for idempotent retry of recent awards.
    if type(raw.receipts) == "table" then
        local first = math.max(1, #raw.receipts - RECEIPT_LIMIT + 1)
        for i = first, #raw.receipts do
            if type(raw.receipts[i]) == "string" and #raw.receipts[i] <= 100 then
                table.insert(profile.receipts, raw.receipts[i])
            end
        end
    end
    return profile
end
function Progress.applyAward(raw, awardId, amount, won)
    local profile = Progress.normalize(raw)
    for _, id in ipairs(profile.receipts) do
        if id == awardId then return profile end
    end
    profile.coins = math.min(1000000000, profile.coins + nonnegative(amount, 150))
    profile.matches = math.min(10000000, profile.matches + 1)
    if won then profile.wins = math.min(10000000, profile.wins + 1) end
    profile.revision = profile.revision + 1
    table.insert(profile.receipts, awardId)
    if #profile.receipts > RECEIPT_LIMIT then table.remove(profile.receipts, 1) end
    return profile
end
function Progress.applyCosmetic(raw, operationId, style, price)
    local profile = Progress.normalize(raw)
    for _, id in ipairs(profile.receipts) do
        if id == operationId then return profile end
    end
    if style ~= "Default" and style ~= "Azure" and style ~= "Gold" then return profile end
    price = nonnegative(price, 1000)
    if not profile.owned[style] then
        if profile.coins < price then return profile end
        profile.coins = profile.coins - price
        profile.owned[style] = true
    end
    profile.selected = style
    profile.revision = profile.revision + 1
    table.insert(profile.receipts, operationId)
    if #profile.receipts > RECEIPT_LIMIT then table.remove(profile.receipts, 1) end
    return profile
end

function Progress.new(store)
    local self = {}
    function self:load(userId)
        local ok, value = pcall(function() return store:GetAsync("u_" .. tostring(userId)) end)
        if not ok then return false, value end
        return true, Progress.normalize(value)
    end
    function self:award(userId, awardId, coins, won)
        local ok, value = pcall(function()
            return store:UpdateAsync("u_" .. tostring(userId), function(old)
                return Progress.applyAward(old, awardId, coins, won)
            end)
        end)
        if not ok or type(value) ~= "table" then return false, value end
        return true, Progress.normalize(value)
    end
    function self:cosmetic(userId, operationId, style, price)
        local ok, value = pcall(function()
            return store:UpdateAsync("u_" .. tostring(userId), function(old)
                return Progress.applyCosmetic(old, operationId, style, price)
            end)
        end)
        if not ok or type(value) ~= "table" then return false, value end
        return true, Progress.normalize(value)
    end
    return self
end
return Progress
