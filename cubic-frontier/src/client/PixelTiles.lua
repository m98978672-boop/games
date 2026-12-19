-- Self-contained 16x16 pixel patterns made from ordinary UI frames.
-- No uploaded image, EditableImage or Mesh / Image API permission is needed.
-- Merged terrain is tiled at one 16x16 pattern per 4-stud voxel. Only a
-- bounded neighbourhood of faces is decorated; distant terrain keeps its
-- normal colour. Neither this module nor its UI affects server physics.
local PixelTiles = {}
PixelTiles.MAX_PARTS = 24
PixelTiles.MAX_REBUILDS = 2
PixelTiles.MAX_TILES_PER_FACE = 16

-- Each entry is an integral rectangle in a 16-by-16 pixel tile. Transparent
-- black/white ink lets the actual block colour and dust-stage tint show through.
local patterns = {
    Stone = {
        {1,1,3,2,0}, {8,0,4,1,1}, {5,4,2,2,0}, {12,4,3,1,1},
        {0,7,4,1,1}, {8,7,3,2,0}, {4,10,4,1,1}, {12,11,2,2,0},
        {0,13,2,2,0}, {8,14,5,1,1}, {15,15,1,1,0},
    },
    Dirt = {
        {0,1,2,2,0}, {6,0,3,1,1}, {11,2,4,2,0}, {4,4,2,1,1},
        {0,6,3,1,1}, {8,6,2,2,0}, {14,7,2,1,1}, {3,9,3,2,0},
        {10,11,3,1,1}, {0,13,2,1,0}, {6,14,3,2,1}, {14,14,1,1,0},
    },
    Grass = {
        {1,0,2,2,1}, {6,1,1,2,0}, {11,0,4,1,1}, {3,4,2,1,0},
        {9,4,3,2,1}, {0,7,3,1,0}, {6,8,3,1,1}, {13,7,2,2,0},
        {2,11,2,1,1}, {9,11,2,2,0}, {13,13,3,1,1}, {4,15,1,1,0},
    },
    Wood = {
        {2,0,2,7,0}, {7,0,1,4,1}, {12,0,2,6,0}, {5,5,1,7,1},
        {10,7,2,6,0}, {0,9,2,5,1}, {14,8,1,7,1}, {3,12,1,4,0},
        {7,14,2,2,0}, {12,14,2,1,1},
    },
    Ore = {
        {1,1,3,2,0}, {8,0,4,1,1}, {5,4,3,3,1}, {12,4,3,2,0},
        {0,7,4,1,1}, {9,7,3,2,0}, {3,10,4,3,1}, {12,11,2,2,0},
        {0,13,2,2,0}, {8,14,5,1,1},
    },
}
-- A one-pixel outline makes the 4-stud voxel grid visible even on merged
-- geometry, without adding physical parts or using an image asset.
for _,pattern in pairs(patterns) do
    pattern[#pattern+1]={0,0,16,1,0}; pattern[#pattern+1]={0,15,16,1,0}
    pattern[#pattern+1]={0,1,1,14,0}; pattern[#pattern+1]={15,1,1,14,0}
end
local function patternFor(part)
    local kind = part:GetAttribute("VoxelKind")
    if kind == "Top" then return patterns.Grass end
    if kind == "Dirt" then return patterns.Dirt end
    if kind == "Ore" then return patterns.Ore end
    if part.Name == "TreeWood" then return patterns.Wood end
    if part.Name == "TreeLeaf" then return patterns.Grass end
    if part.Name:sub(1,4) == "Clay" or part.Name == "DirtBlock" then return patterns.Dirt end
    return patterns.Stone
end
local function eligible(part)
    return part:IsA("BasePart") and (part:GetAttribute("VoxelChunk") or part:GetAttribute("Constructed")
        or part.Name == "TreeWood" or part.Name == "TreeLeaf" or part.Name == "MobGateBlock")
        and part.Transparency < 1
end
local function facePlan(part, camera)
    local p,s,c = part.Position,part.Size,camera.CFrame.Position
    local function plan(face, width, height, u, v)
        local w=math.max(1,math.floor(width/4+0.5))
        local h=math.max(1,math.floor(height/4+0.5))
        local cols=math.min(4,w)
        local rows=math.min(4,h)
        local cx=math.floor((u+width/2)/4)
        local cy=math.floor((v+height/2)/4)
        local x=math.max(0,math.min(w-cols,cx-math.floor(cols/2)))
        local y=math.max(0,math.min(h-rows,cy-math.floor(rows/2)))
        return {face=face,w=w,h=h,x=x,y=y,cols=cols,rows=rows}
    end
    -- Faces are axis-aligned for terrain, placed blocks, trees and mob gates.
    return {
        plan(c.Y>=p.Y and Enum.NormalId.Top or Enum.NormalId.Bottom,s.X,s.Z,c.X-p.X,c.Z-p.Z),
        plan(c.Z>=p.Z and Enum.NormalId.Back or Enum.NormalId.Front,s.X,s.Y,c.X-p.X,p.Y-c.Y),
        plan(c.X>=p.X and Enum.NormalId.Right or Enum.NormalId.Left,s.Z,s.Y,c.Z-p.Z,p.Y-c.Y),
    }
end
local function signature(plans)
    local result={}
    for _,p in ipairs(plans) do
        result[#result+1]=tostring(p.face)..":"..p.w..":"..p.h..":"..p.x..":"..p.y
    end
    return table.concat(result,"|")
end
function PixelTiles.new()
    local self={active={},available=true}
    local function clear(part)
        local record=self.active[part]
        if not record then return end
        if record.colorChanged then record.colorChanged:Disconnect() end
        for _,surface in ipairs(record.surfaces) do surface:Destroy() end
        self.active[part]=nil
    end
    local function add(part,plans,key)
        local record={surfaces={},bases={},signature=key}
        self.active[part]=record
        local pattern=patternFor(part)
        for _,p in ipairs(plans) do
            local surface=Instance.new("SurfaceGui")
            surface.Name="CubicPixelTile"
            surface.Face=p.face
            surface.SizingMode=Enum.SurfaceGuiSizingMode.FixedSize
            surface.CanvasSize=Vector2.new(p.w*16,p.h*16)
            surface.LightInfluence=1
            surface.AlwaysOnTop=false
            surface.Parent=part
            record.surfaces[#record.surfaces+1]=surface
            -- Opaque base prevents Roblox's high-resolution material pattern
            -- from showing through the deliberately 16x16 pixel artwork.
            local base=Instance.new("Frame")
            base.Name="PixelBase"; base.BorderSizePixel=0
            base.BackgroundColor3=part.Color; base.Size=UDim2.fromScale(1,1); base.ZIndex=1; base.Parent=surface
            record.bases[#record.bases+1]=base
            for y=p.y,p.y+p.rows-1 do for x=p.x,p.x+p.cols-1 do
                for _,mark in ipairs(pattern) do
                    local pixel=Instance.new("Frame")
                    pixel.Name="PixelInk"
                    pixel.BorderSizePixel=0
                    pixel.BackgroundColor3=mark[5]==0 and Color3.fromRGB(0,0,0) or Color3.fromRGB(255,255,255)
                    pixel.BackgroundTransparency=mark[5]==0 and 0.75 or 0.82
                    pixel.ZIndex=2
                    pixel.Position=UDim2.fromOffset(x*16+mark[1],y*16+mark[2])
                    pixel.Size=UDim2.fromOffset(mark[3],mark[4])
                    pixel.Parent=surface
                end
            end end
        end
        record.colorChanged=part:GetPropertyChangedSignal("Color"):Connect(function()
            for _,base in ipairs(record.bases) do base.BackgroundColor3=part.Color end
        end)
    end
    function self:update(round,camera)
        local candidates={}
        local function collect(part)
            if not eligible(part) then return end
            local p,s,c=part.Position,part.Size,camera.CFrame.Position
            local dx=math.max(0,math.abs(p.X-c.X)-s.X/2)
            local dy=math.max(0,math.abs(p.Y-c.Y)-s.Y/2)
            local dz=math.max(0,math.abs(p.Z-c.Z)-s.Z/2)
            local distance=dx*dx+dy*dy+dz*dz
            if distance<=80*80 then candidates[#candidates+1]={part=part,distance=distance} end
        end
        if round and camera then
            for _,child in ipairs(round:GetChildren()) do
                if child.Name=="VoxelWorld" then
                    for _,chunk in ipairs(child:GetChildren()) do
                        for _,part in ipairs(chunk:GetChildren()) do collect(part) end
                    end
                else collect(child) end
            end
        end
        table.sort(candidates,function(a,b) return a.distance<b.distance end)
        local selected={}
        for i=1,math.min(#candidates,PixelTiles.MAX_PARTS) do selected[candidates[i].part]=true end
        for part in pairs(self.active) do if not selected[part] or not part.Parent then clear(part) end end
        local budget=PixelTiles.MAX_REBUILDS
        -- Nearest first; spread creations across ticks to avoid a large spike.
        for i=1,math.min(#candidates,PixelTiles.MAX_PARTS) do
            local part=candidates[i].part
            local plans=facePlan(part,camera)
            local key=signature(plans)
            local record=self.active[part]
            if not record or record.signature~=key then
                if budget>0 then
                    clear(part); add(part,plans,key); budget=budget-1
                end
            end
        end
    end
    function self:destroy()
        for part in pairs(self.active) do clear(part) end
    end
    return self
end
return PixelTiles
