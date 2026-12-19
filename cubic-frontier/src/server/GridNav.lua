-- Incremental breadth-first grid search. The caller supplies bounds/collision checks.
local GridNav = {}
local function key(x, z) return x .. ":" .. z end
-- Surface NPCs have no vertical physics: do not route them over dug-out
-- cells. This is conservative; it does not climb or navigate underground.
function GridNav.surfaceOpen(x,z,voxelData,voxelGrid)
    if not voxelData then return true end
    local vx,_,vz=voxelGrid.cellAt(x,-0.01,z)
    return vx~=nil and voxelData:kind(vx,0,vz)~=nil
end
function GridNav.new(startX, startZ, goalX, goalZ, radius, isOpen)
    local startKey = key(startX, startZ)
    local search = {
        queue = {{x = startX, z = startZ, key = startKey}}, head = 1,
        seen = {[startKey] = true}, previous = {}, points = {},
        goalX = goalX, goalZ = goalZ, radius = radius,
        isOpen = isOpen, expanded = 0, status = "searching",
    }
    search.points[startKey] = {x = startX, z = startZ}
    function search:step(budget)
        if self.status ~= "searching" then return self.status, self.path end
        for _ = 1, budget do
            local node = self.queue[self.head]
            if not node or self.expanded >= 1500 then self.status = "failed"; return self.status end
            self.head = self.head + 1
            self.expanded = self.expanded + 1
            local dx, dz = node.x - self.goalX, node.z - self.goalZ
            if dx * dx + dz * dz <= self.radius * self.radius then
                local reversed = {}
                local cursor = node.key
                while cursor ~= startKey do
                    table.insert(reversed, self.points[cursor])
                    cursor = self.previous[cursor]
                end
                self.path = {}
                for i = #reversed, 1, -1 do table.insert(self.path, reversed[i]) end
                self.status = "found"
                return self.status, self.path
            end
            for _, dir in ipairs({{1,0}, {-1,0}, {0,1}, {0,-1}}) do
                local x, z = node.x + dir[1], node.z + dir[2]
                local nodeKey = key(x, z)
                if not self.seen[nodeKey] and self.isOpen(x, z) then
                    self.seen[nodeKey] = true
                    self.previous[nodeKey] = node.key
                    self.points[nodeKey] = {x = x, z = z}
                    table.insert(self.queue, {x = x, z = z, key = nodeKey})
                end
            end
        end
        return self.status
    end
    return search
end
return GridNav
