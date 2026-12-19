-- Test lifecycle invariants with a small fake grid; not a Roblox physics test.
local methods, meta = {}, {}
meta.__index = function(self, k) return methods[k] or self.props[k] end
meta.__newindex = function(self, k, v)
    if k == 'Parent' then
        local old=self.props.Parent
        if old then for i,c in ipairs(old.children) do if c==self then table.remove(old.children,i); break end end end
        if v then table.insert(v.children,self) end
    end
    self.props[k]=v
end
local function object() return setmetatable({props={},children={},attrs={}},meta) end
function methods:Destroy() self.Parent=nil; self.destroyed=true end
function methods:GetChildren() return self.children end
function methods:SetAttribute(k,v) self.attrs[k]=v end
function methods:GetAttribute(k) return self.attrs[k] end
Instance={new=function() return object() end}
Vector3={new=function(x,y,z) return {X=x,Y=y,Z=z} end}
Color3={fromRGB=function(...) return {...} end}
Enum={Material={Grass='grass', SmoothPlastic='plastic',Ground='ground',Slate='slate'}}
local grid={CHUNKS=16,CHUNK=4,CELL=4,DEPTH=45,X0=-130,Z0=-130}
local edited,missing={},{}
function grid.new()
    return {hasEdits=function(_,x,z) return edited[x..':'..z] end,
        mesh=function() return {} end,
        kind=function(_,x,d,z) if missing[x..':'..z] then return nil end; return 'Top' end,
        restoreTop=function(_,x,z) missing[x..':'..z]=nil; return true end}
end
function grid.center(x,d,z) return grid.X0+(x+.5)*4,-2,grid.Z0+(z+.5)*4 end
function grid.cellAt(x,y,z) return math.floor((x-grid.X0)/4),0,math.floor((z-grid.Z0)/4) end
local connected={}
local players={GetPlayers=function() return connected end}
local makePart=function(parent) local o=object(); o.Parent=parent; return o end
local runtime=dofile('src/server/VoxelRuntime.lua').new(object(),grid,makePart,function() return 'Grass' end,players,function(p) return p.root end)
runtime:initialize()
for i=0,47 do
    local x,z=i%16,math.floor(i/16)
    assert(runtime:makeRoom(x,z))
    edited[x..':'..z]=true
end
assert(runtime.activeCount==48)
-- Protect all 48 chunks with players: no near-player eviction is allowed.
for i=0,47 do
    local cx,cz=i%16,math.floor(i/16)
    connected[#connected+1]={root={Position={X=grid.X0+(cx*4+2)*4,Y=-8,Z=grid.Z0+(cz*4+2)*4}}}
end
assert(not runtime:makeRoom(0,3), 'chunks close to players must not be replaced by solid proxies')
assert(runtime.activeCount==48)
for i=#connected,1,-1 do connected[i]=nil end
assert(runtime:makeRoom(0,3), 'a distant edited chunk can be evicted without losing logical edits')
assert(runtime.activeCount==48)
local evicted
for i=0,47 do local cx,cz=i%16,math.floor(i/16);if not runtime.active[cx..':'..cz] then evicted={cx,cz};break end end
assert(evicted and runtime.data:hasEdits(evicted[1],evicted[2]))
connected[1]={root={Position={X=grid.X0+(evicted[1]*4+2)*4,Y=-8,Z=grid.Z0+(evicted[2]*4+2)*4}}}
runtime:prefetch()
assert(runtime.active[evicted[1]..':'..evicted[2]], 'approaching an edited chunk restores its geometry')
connected[1]=nil
missing['4:0']=true
local wx,_,wz=grid.center(4,0,0)
connected[1]={root={Position={X=wx,Y=0,Z=wz}}}
runtime:beginRestore(); for _=1,48 do runtime:stepRestore() end
assert(missing['4:0'], 'recovery must not refill an occupied top voxel')
connected[1].root.Position.Y=20
for _=1,48 do runtime:stepRestore() end
assert(not missing['4:0'], 'recovery must retry the top voxel after the player moves')
print('Voxel runtime: protected eviction, edit persistence, prefetch and deferred recovery passed')
