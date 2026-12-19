-- Self-contained 16x16 pixel patterns made from ordinary UI frames.
-- No uploaded image, EditableImage or Mesh / Image API permission is needed.
-- Merged terrain is tiled at one 16x16 pattern per 4-stud voxel. Only a
-- bounded neighbourhood of faces is decorated; distant terrain keeps its
-- normal colour. Neither this module nor its UI affects server physics.
local PixelMaterials = require(script.Parent:WaitForChild("PixelMaterials"))
local PixelTiles = {}
PixelTiles.MAX_PARTS = 12
PixelTiles.MAX_REBUILDS = 2
PixelTiles.MAX_TILES_PER_FACE = 16

local function patternFor(part)
    local kind = part:GetAttribute("VoxelKind") or part:GetAttribute("ResourceKind")
    if kind == "Top" then return PixelMaterials.Grass end
    if kind == "Dirt" then return PixelMaterials.Dirt end
    if kind == "Ore" then return PixelMaterials.Ore end
    if kind == "Wood" or part.Name == "TreeWood" then return PixelMaterials.Wood end
    if kind == "Leaf" or part.Name == "TreeLeaf" then return PixelMaterials.Leaf end
    if part.Name:sub(1,4) == "Clay" or part.Name == "DirtBlock" then return PixelMaterials.Dirt end
    if part.Name:sub(1,5) == "Alloy" or part.Name == "ReinforcedBlock" then return PixelMaterials.Reinforced end
    return PixelMaterials.Stone
end
local function pixelColor(part, material, colorIndex)
    local rgb, ref = material.palette[colorIndex], material.base
    -- Ore deposits use a grey underlying part; don't tint their gold artwork.
    if part.Name == "OreDeposit" then return Color3.fromRGB(rgb[1],rgb[2],rgb[3]) end
    local tint = part.Color
    return Color3.new(math.min(1,tint.R*rgb[1]/ref[1]),math.min(1,tint.G*rgb[2]/ref[2]),math.min(1,tint.B*rgb[3]/ref[3]))
end
local function eligible(part)
    return part:IsA("BasePart") and (part:GetAttribute("VoxelChunk") or part:GetAttribute("Constructed")
        or part:GetAttribute("ResourceKind") ~= nil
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
        local record={surfaces={},colored={},signature=key}
        self.active[part]=record
        local material=patternFor(part)
        local rectangles,background=PixelMaterials.rectangles(material)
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
            base.BackgroundColor3=pixelColor(part,material,background); base.Size=UDim2.fromScale(1,1); base.ZIndex=1; base.Parent=surface
            record.colored[#record.colored+1]={frame=base,color=background}
            for y=p.y,p.y+p.rows-1 do for x=p.x,p.x+p.cols-1 do
                for _,mark in ipairs(rectangles) do
                    local pixel=Instance.new("Frame")
                    pixel.Name="PixelInk"
                    pixel.BorderSizePixel=0
                    pixel.BackgroundColor3=pixelColor(part,material,mark.color)
                    pixel.ZIndex=2
                    pixel.Position=UDim2.fromOffset(x*16+mark.x,y*16+mark.y)
                    pixel.Size=UDim2.fromOffset(mark.w,mark.h)
                    pixel.Parent=surface
                    record.colored[#record.colored+1]={frame=pixel,color=mark.color}
                end
            end end
        end
        record.colorChanged=part:GetPropertyChangedSignal("Color"):Connect(function()
            for _,entry in ipairs(record.colored) do entry.frame.BackgroundColor3=pixelColor(part,material,entry.color) end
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
