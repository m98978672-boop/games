-- Compact 8×8×45 dig site. Logical voxels are stored procedurally; only edits
-- are retained. Each 4×4×45 chunk is greedily merged into solid cuboids.
local Grid = {}
Grid.X0, Grid.Z0, Grid.SIZE, Grid.DEPTH, Grid.CELL, Grid.CHUNK = 64, -16, 8, 45, 4, 4
function Grid.valid(x, d, z)
    return type(x)=='number' and type(d)=='number' and type(z)=='number'
        and x==math.floor(x) and d==math.floor(d) and z==math.floor(z)
        and x>=0 and x<Grid.SIZE and z>=0 and z<Grid.SIZE and d>=0 and d<Grid.DEPTH
end
function Grid.cellAt(x, y, z)
    local ix = math.floor((x - Grid.X0) / Grid.CELL)
    local iz = math.floor((z - Grid.Z0) / Grid.CELL)
    local d = math.floor(-y / Grid.CELL)
    if Grid.valid(ix,d,iz) then return ix,d,iz end
end
function Grid.center(x,d,z)
    return Grid.X0 + (x+0.5)*Grid.CELL, -(d+0.5)*Grid.CELL, Grid.Z0 + (z+0.5)*Grid.CELL
end
local function index(x,d,z) return (d * Grid.SIZE + z) * Grid.SIZE + x + 1 end
local caves = {{3,16,3}, {5,32,5}}
local function generated(x,d,z)
    if d == 0 then return 'Top' end
    if d < 3 then return 'Dirt' end
    -- Two enclosed caverns. They are uncovered by digging, not by teleport.
    for _, c in ipairs(caves) do
        local dx, dy, dz = x-c[1], (d-c[2])*1.4, z-c[3]
        if dx*dx+dy*dy+dz*dz <= 6.25 then return nil end
    end
    if d >= 5 and (x*41+z*23+d*17) % 59 == 0 then return 'Ore' end
    return 'Stone'
end
function Grid.new()
    local removed = {}
    local self = {}
    function self:kind(x,d,z)
        if not Grid.valid(x,d,z) or removed[index(x,d,z)] then return nil end
        return generated(x,d,z)
    end
    function self:mine(x,d,z)
        local kind = self:kind(x,d,z)
        if kind then removed[index(x,d,z)] = true end
        return kind
    end
    function self:mesh(cx,cz)
        assert(cx>=0 and cx<2 and cz>=0 and cz<2)
        local x0,z0 = cx*Grid.CHUNK,cz*Grid.CHUNK
        local used, boxes = {}, {}
        local function same(x,d,z,kind)
            return x<x0+Grid.CHUNK and z<z0+Grid.CHUNK and d<Grid.DEPTH
                and not used[index(x,d,z)] and self:kind(x,d,z)==kind
        end
        for d=0,Grid.DEPTH-1 do
            for z=z0,z0+Grid.CHUNK-1 do
                for x=x0,x0+Grid.CHUNK-1 do
                    local kind = self:kind(x,d,z)
                    if kind and not used[index(x,d,z)] then
                        local xe=x
                        while same(xe+1,d,z,kind) do xe=xe+1 end
                        local ze=z
                        while ze+1<z0+Grid.CHUNK do
                            local ok=true
                            for xx=x,xe do if not same(xx,d,ze+1,kind) then ok=false; break end end
                            if not ok then break end
                            ze=ze+1
                        end
                        local de=d
                        while de+1<Grid.DEPTH do
                            local ok=true
                            for zz=z,ze do
                                for xx=x,xe do if not same(xx,de+1,zz,kind) then ok=false; break end end
                                if not ok then break end
                            end
                            if not ok then break end
                            de=de+1
                        end
                        for dd=d,de do for zz=z,ze do for xx=x,xe do used[index(xx,dd,zz)]=true end end end
                        table.insert(boxes, {x=x,z=z,d=d, sx=xe-x+1,sz=ze-z+1,sd=de-d+1,kind=kind})
                    end
                end
            end
        end
        return boxes
    end
    return self
end
return Grid
