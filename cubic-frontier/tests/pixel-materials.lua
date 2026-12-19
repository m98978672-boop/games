-- The material data describes complete 16x16 images, not sparse decorations.
local art=dofile('src/client/PixelMaterials.lua')
local names={'Grass','Dirt','Stone','Ore','Wood','Leaf','Reinforced','GrassSide','WoodTop','Planks','Brick','Cobble','Bedrock','Crystal','Cloth','Skin','Zombie','Skeleton','Creeper','Boss'}
for _,name in ipairs(names) do
    local image=assert(art[name])
    assert(#image.rows==16 and #image.base==3)
    for _,row in ipairs(image.rows) do assert(#row==16, name..' must be exactly 16 pixels wide') end
    local rects,bg=art.rectangles(image)
    assert(#rects>0 and #rects<=40 and image.palette[bg], name..' must be compact and valid')
    local pixels,seen={},{}
    for i=0,255 do pixels[i]=bg end
    for _,r in ipairs(rects) do
        assert(r.x>=0 and r.y>=0 and r.x+r.w<=16 and r.y+r.h<=16 and image.palette[r.color])
        for y=r.y,r.y+r.h-1 do for x=r.x,r.x+r.w-1 do
            local key=y*16+x
            assert(not seen[key],'compressed rectangles must not overlap')
            seen[key]=true;pixels[key]=r.color
        end end
    end
    for y=0,15 do for x=0,15 do
        local expected=tonumber(image.rows[y+1]:sub(x+1,x+1))+1
        assert(pixels[y*16+x]==expected,name..' must reproduce every original pixel')
    end end
end
print('Pixel materials: twenty complete 16x16 images and exact rectangle reconstruction passed')
