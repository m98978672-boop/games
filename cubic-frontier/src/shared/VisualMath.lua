-- Pure pose math shared by the local visual controller and offline tests.
local VisualMath = {}
function VisualMath.pose(phase, movement, swingProgress)
    movement = math.max(0, math.min(1, movement))
    local gait = math.sin(phase) * movement
    local swing = 0
    if swingProgress >= 0 and swingProgress <= 1 then
        swing = math.sin(math.pi * swingProgress)
    end
    local idle = math.sin(phase / 3) * (1 - movement) * 0.035
    return gait * 0.55, -gait * 0.55, -gait * 0.6 + idle, gait * 0.6 - idle - swing * 1.45
end
return VisualMath
