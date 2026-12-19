local Grid=dofile('src/shared/VoxelGrid.lua')
local g=Grid.new()
assert(Grid.DEPTH==45 and Grid.SIZE==64)
local x,y,z=Grid.center(0,0,0)
local a,b,c=Grid.cellAt(x,y,z)
assert(a==0 and b==0 and c==0 and g:kind(a,b,c)=='Top')
local ex,ey,ez=Grid.center(63,44,63)
local aa,bb,cc=Grid.cellAt(ex,ey,ez)
assert(aa==63 and bb==44 and cc==63)
assert(not Grid.cellAt(-131,-0.1,0) and not Grid.cellAt(70,-181,0))
assert(g:kind(12,16,12)==nil and g:kind(20,32,48)==nil, 'caves should exist below surface')
local function verifyMesh(cx,cz)
    local coverage, count = {},0
    local boxes=g:mesh(cx,cz)
    for _,box in ipairs(boxes) do
        for d=box.d,box.d+box.sd-1 do for z=box.z,box.z+box.sz-1 do for x=box.x,box.x+box.sx-1 do
            local key=x..':'..d..':'..z
            assert(not coverage[key], 'meshes must not overlap')
            assert(g:kind(x,d,z)==box.kind, 'mesh must contain only matching solids')
            coverage[key]=true; count=count+1
        end end end
    end
    for d=0,44 do for z=cz*4,cz*4+3 do for x=cx*4,cx*4+3 do
        assert((coverage[x..':'..d..':'..z] == true)==(g:kind(x,d,z)~=nil), 'mesh must cover every solid exactly once')
    end end end
    assert(#boxes<count/2, 'greedy merging must use fewer parts than solid voxels')
    return #boxes,count
end
local boxes,count=verifyMesh(0,0)
verifyMesh(0,1); verifyMesh(8,8); verifyMesh(15,15)
assert(g:mine(0,0,0)=='Top' and not g:mine(0,0,0))
verifyMesh(0,0)
assert(g:restoreTop(0,0) and g:kind(0,0,0)=='Top' and not g:restoreTop(0,0), 'surface recovery must restore only missing top cells')
local g2=Grid.new(); assert(g2:kind(0,0,0)=='Top', 'new match resets edits')
print('Voxel dig site: 45 layers, caves, exact merged-mesh coverage and edits passed ('..boxes..' parts for '..count..' solids)')
