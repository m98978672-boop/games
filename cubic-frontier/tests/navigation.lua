local GridNav = dofile('src/server/GridNav.lua')
local function open(x,z)
    if math.abs(x)>8 or math.abs(z)>8 then return false end
    return not (x==0 and z >= -4 and z < 4)
end
local s = GridNav.new(-3,0,3,0,0,open)
local state, path
for _=1,400 do state,path=s:step(1); if state~='searching' then break end end
assert(state=='found' and #path>6, 'must go around the wall')
for _,p in ipairs(path) do assert(open(p.x,p.z), 'path goes through an obstacle') end
assert(path[#path].x==3 and path[#path].z==0)
local unreachable = GridNav.new(0,0,4,4,0,function() return false end)
assert(unreachable:step(2)=='failed')
local limited = GridNav.new(0,0,1000,1000,0,function() return true end)
while limited:step(80)=='searching' do end
assert(limited.status=='failed' and limited.expanded==1500)
print('Grid navigation: detours, unreachable goals and work cap passed')

local voxelGrid={cellAt=function(x,_,z) if x<0 then return nil end; return x,0,z end}
local voxelData={kind=function(_,x,_,z) if x==4 and z==8 then return nil end; return 'Top' end}
assert(GridNav.surfaceOpen(4,4,voxelData,voxelGrid))
assert(not GridNav.surfaceOpen(4,8,voxelData,voxelGrid), 'surface agents must avoid dug out cells')
assert(not GridNav.surfaceOpen(-1,8,voxelData,voxelGrid), 'surface agents stay within voxel bounds')
assert(GridNav.surfaceOpen(4,8,nil,voxelGrid), 'empty world fallback')
print('Navigation: surface holes are not walkable passed')
