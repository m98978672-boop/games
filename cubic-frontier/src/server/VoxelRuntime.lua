-- Server-only bounded chunk lifecycle. Unloaded chunks retain logical edits;
-- distant chunks may be proxied; edits are restored before nearby players reach them.
local Runtime = {}
Runtime.MAX_ACTIVE = 48
function Runtime.new(parent, grid, makePart, getStage, players, rootOf)
    local self = {data=grid.new(), chunks={}, active={}, touched={}, activeCount=0, folder=Instance.new("Folder")}
    self.folder.Name = "VoxelWorld"
    self.folder.Parent = parent
    local function key(cx,cz) return cx .. ":" .. cz end
    local function colorMaterial(kind)
        local stage = getStage()
        if kind == "Top" then
            return stage == "Grass" and Color3.fromRGB(90,143,72) or stage == "Dust" and Color3.fromRGB(163,150,129) or Color3.fromRGB(120,81,55),
                stage == "Grass" and Enum.Material.Grass or stage == "Dust" and Enum.Material.SmoothPlastic or Enum.Material.Ground
        end
        if kind == "Dirt" then return Color3.fromRGB(120,81,55), Enum.Material.Ground end
        if kind == "Ore" then return Color3.fromRGB(238,196,108), Enum.Material.Slate end
        return Color3.fromRGB(111,120,117), Enum.Material.Slate
    end
    local function createFolder(cx,cz)
        local folder=Instance.new("Folder")
        folder.Name = "Chunk_" .. cx .. "_" .. cz
        folder.Parent=self.folder
        return folder
    end
    local function block(folder,cx,cz,size,position,kind)
        local color,material = colorMaterial(kind)
        local object=makePart(folder,"VoxelChunk",size,position,color,material)
        object:SetAttribute("TopLayer",kind=="Top")
        object:SetAttribute("VoxelKind",kind)
        object:SetAttribute("VoxelChunk",true)
        object:SetAttribute("ChunkX",cx)
        object:SetAttribute("ChunkZ",cz)
    end
    local function swap(cx,cz,folder)
        local k=key(cx,cz)
        local old=self.chunks[k]
        self.chunks[k]=folder
        if old then old:Destroy() end
    end
    function self:proxy(cx,cz)
        local folder=createFolder(cx,cz)
        local edge=grid.CHUNK*grid.CELL
        local x=grid.X0+(cx*grid.CHUNK+grid.CHUNK/2)*grid.CELL
        local z=grid.Z0+(cz*grid.CHUNK+grid.CHUNK/2)*grid.CELL
        block(folder,cx,cz,Vector3.new(edge,4,edge),Vector3.new(x,-2,z),"Top")
        block(folder,cx,cz,Vector3.new(edge,(grid.DEPTH-1)*4,edge),Vector3.new(x,-(grid.DEPTH+1)*2,z),"Stone")
        swap(cx,cz,folder)
    end
    function self:render(cx,cz)
        local folder=createFolder(cx,cz)
        for _,box in ipairs(self.data:mesh(cx,cz)) do
            local size=Vector3.new(box.sx*4,box.sd*4,box.sz*4)
            local position=Vector3.new(grid.X0+(box.x+box.sx/2)*4,-(box.d+box.sd/2)*4,grid.Z0+(box.z+box.sz/2)*4)
            block(folder,cx,cz,size,position,box.kind)
        end
        swap(cx,cz,folder)
        self.touched[key(cx,cz)]=os.clock()
    end
    function self:initialize()
        for cx=0,grid.CHUNKS-1 do for cz=0,grid.CHUNKS-1 do self:proxy(cx,cz) end end
    end
    function self:setStage()
        local color,material=colorMaterial("Top")
        for _,folder in pairs(self.chunks) do
            for _,object in ipairs(folder:GetChildren()) do
                if object:GetAttribute("TopLayer") then object.Color,object.Material=color,material end
            end
        end
    end
    function self:makeRoom(cx,cz)
        local k=key(cx,cz)
        if self.active[k] then self.touched[k]=os.clock(); return true end
        if self.activeCount>=Runtime.MAX_ACTIVE then
            local victim, oldest
            for candidate,coords in pairs(self.active) do
                local wx=grid.X0+(coords[1]*grid.CHUNK+grid.CHUNK/2)*grid.CELL
                local wz=grid.Z0+(coords[2]*grid.CHUNK+grid.CHUNK/2)*grid.CELL
                local safe=true
                for _,player in ipairs(players:GetPlayers()) do
                    local root=rootOf(player)
                    if root and math.abs(root.Position.X-wx)<48 and math.abs(root.Position.Z-wz)<48 then safe=false; break end
                end
                local time=self.touched[candidate] or 0
                -- Only evict well away from all players. Logical edits survive;
                -- approaching players trigger a bounded high-priority prefetch.
                if safe and (not oldest or time<oldest) then
                    victim,oldest=candidate,time
                end
            end
            if not victim then return false end
            local coords=self.active[victim]
            self:proxy(coords[1],coords[2])
            self.active[victim],self.touched[victim]=nil,nil
            self.activeCount=self.activeCount-1
        end
        self.active[k]={cx,cz}
        self.activeCount=self.activeCount+1
        self.touched[k]=os.clock()
        return true
    end
    -- At a recovery event refill exactly the missing top layer in bounded
    -- chunks. Occupied cells wait until nobody can be trapped inside them.
    function self:beginRestore()
        self.restoreQueue={}
        for cx=0,grid.CHUNKS-1 do for cz=0,grid.CHUNKS-1 do
            if self.data:hasEdits(cx,cz) then table.insert(self.restoreQueue,{cx,cz}) end
        end end
    end
    function self:stepRestore()
        if not self.restoreQueue or #self.restoreQueue==0 then return end
        local coords=table.remove(self.restoreQueue,1)
        local cx,cz=coords[1],coords[2]
        local changed, deferred = false,false
        for x=cx*grid.CHUNK,cx*grid.CHUNK+grid.CHUNK-1 do
            for z=cz*grid.CHUNK,cz*grid.CHUNK+grid.CHUNK-1 do
                if not self.data:kind(x,0,z) then
                    local wx,_,wz=grid.center(x,0,z)
                    local clear=true
                    for _,player in ipairs(players:GetPlayers()) do
                        local root=rootOf(player)
                        if root and math.abs(root.Position.X-wx)<3 and math.abs(root.Position.Z-wz)<3
                            and root.Position.Y > -6 and root.Position.Y < 4 then clear=false; break end
                    end
                    if clear then changed=self.data:restoreTop(x,z) or changed else deferred=true end
                end
            end
        end
        if changed and self.active[key(cx,cz)] then self:render(cx,cz) end
        if deferred then table.insert(self.restoreQueue,coords) end
    end
    -- Prioritize each player's current edited chunk, then nearby edits and
    -- undiscovered cave chunks if underground. Limit expensive rebuilds/tick.
    function self:prefetch()
        local candidates, seen = {}, {}
        for _,player in ipairs(players:GetPlayers()) do
            local root=rootOf(player)
            if root then
                local x,_,z=grid.cellAt(root.Position.X, -0.01, root.Position.Z)
                if x then
                    local bx,bz=math.floor(x/grid.CHUNK),math.floor(z/grid.CHUNK)
                    for dx=-1,1 do for dz=-1,1 do
                        local cx,cz=bx+dx,bz+dz
                        local k=key(cx,cz)
                        if cx>=0 and cx<grid.CHUNKS and cz>=0 and cz<grid.CHUNKS
                            and not self.active[k] and not seen[k]
                            and (self.data:hasEdits(cx,cz) or root.Position.Y < -4) then
                            seen[k]=true
                            table.insert(candidates,{cx=cx,cz=cz,priority=math.abs(dx)+math.abs(dz)})
                        end
                    end end
                end
            end
        end
        table.sort(candidates,function(a,b) return a.priority<b.priority end)
        local loaded=0
        for _,candidate in ipairs(candidates) do
            if self:makeRoom(candidate.cx,candidate.cz) then
                self:render(candidate.cx,candidate.cz)
                loaded=loaded+1
                if loaded>=2 then break end
            end
        end
    end
    return self
end
return Runtime
