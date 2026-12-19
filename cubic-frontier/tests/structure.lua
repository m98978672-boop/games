local Structure=dofile('src/shared/Structure.lua')
local Rules=dofile('src/shared/Rules.lua')
local blocks={}
local function put(x,y,z,kind)
    local key=x..':'..y..':'..z
    blocks[key]={kind=kind,health=Rules.Blocks[kind].health,part={Position={X=x,Y=y,Z=z}}}
    return key
end
local function grounded(block) return block.part.Position.Y==2 end
local left=put(0,2,0,'Reinforced')
local ltop=put(0,6,0,'Stone')
local middle=put(4,6,0,'Dirt')
local right=put(8,2,0,'Reinforced')
local rtop=put(8,6,0,'Stone')
local result=Structure.analyze(blocks,Rules.Blocks,grounded,4)
assert(#result.unsupported==0 and #result.overloaded==0 and result.load[left]>=5)
blocks[ltop]=nil
result=Structure.analyze(blocks,Rules.Blocks,grounded,4)
assert(#result.unsupported==0 and result.parent[middle]==rtop,'beam should reroute to the remaining support')
blocks[rtop]=nil
result=Structure.analyze(blocks,Rules.Blocks,grounded,4)
assert(#result.unsupported==1 and result.unsupported[1]==middle,'unsupported beam should collapse')
blocks={}
local bottom=put(0,2,0,'Dirt');put(0,6,0,'Reinforced');put(0,10,0,'Stone')
result=Structure.analyze(blocks,Rules.Blocks,grounded,4)
assert(result.load[bottom]==6 and #result.overloaded==1 and result.overloaded[1]==bottom,'overload must include full supported subtree')
blocks={}
for x=0,31 do for z=0,3 do for y=0,3 do put(x*4,2+y*4,z*4,'Reinforced') end end end
result=Structure.analyze(blocks,Rules.Blocks,grounded,4)
local count=0;for _ in pairs(result.load) do count=count+1 end
assert(count==512 and #result.unsupported==0 and #result.overloaded==0,'support analysis must handle the full block limit')
print('Structure: alternative supports, collapse, load limits and 512-block analysis passed')
