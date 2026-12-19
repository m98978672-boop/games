-- Deterministic, bounded support-tree approximation for constructed blocks.
-- Each block sends its full load to ONE shortest-path parent, not a physical
-- simulation or distributed engineering calculation.
local Structure={}
local function key(x,y,z) return tostring(x)..":"..tostring(y)..":"..tostring(z) end
function Structure.analyze(blocks,specs,isGrounded,step)
    step=step or 4
    local keys,roots={},{}
    for k,block in pairs(blocks) do
        keys[#keys+1]=k
        if isGrounded(block) then roots[#roots+1]=k end
    end
    table.sort(keys); table.sort(roots)
    local queue,parent,seen,load={}, {}, {}, {}
    for _,k in ipairs(roots) do seen[k]=true; queue[#queue+1]=k end
    local head=1
    while head<=#queue do
        local k=queue[head]; head=head+1
        local pos=blocks[k].part.Position
        for _,d in ipairs({{0,step,0},{-step,0,0},{step,0,0},{0,0,-step},{0,0,step},{0,-step,0}}) do
            local nextKey=key(pos.X+d[1],pos.Y+d[2],pos.Z+d[3])
            if blocks[nextKey] and not seen[nextKey] then
                seen[nextKey]=true; parent[nextKey]=k; queue[#queue+1]=nextKey
            end
        end
    end
    for _,k in ipairs(queue) do load[k]=specs[blocks[k].kind].weight end
    for i=#queue,1,-1 do
        local k=queue[i]
        if parent[k] then load[parent[k]]=load[parent[k]]+load[k] end
    end
    local unsupported,overloaded={},{}
    for _,k in ipairs(keys) do
        if not seen[k] then unsupported[#unsupported+1]=k
        else
            local block=blocks[k]; local spec=specs[block.kind]
            if load[k] > math.max(0,spec.capacity*block.health/spec.health) then overloaded[#overloaded+1]=k end
        end
    end
    return {load=load,unsupported=unsupported,overloaded=overloaded,parent=parent}
end
return Structure
