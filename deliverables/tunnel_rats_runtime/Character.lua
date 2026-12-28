--!strict
-- Shared character geometry, authoritative crawl collision, and procedural R6/R15 motion.
-- No Humanoid.Sit/PlatformStand and no root-part pitch are used.  The root stays
-- vertical; the visible body is posed through Motor6D joints instead.
local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")

local Character = {}
local records: { [Instance]: any } = setmetatable({}, { __mode = "k" })
-- Reset clears the active pose record, but not the original bind geometry.
-- Keeping this separate prevents a crawl-posed rig from becoming its own
-- standing reference on a later spawn/reset.
local bindGeometry: { [Instance]: any } = setmetatable({}, { __mode = "k" })

local CRAWL_COLLIDER_NAME = "TunnelRatsCrawlCollider"
local CRAWL_HEIGHT = 0.75
local CRAWL_LENGTH = 3.2
local CROUCH_DROP = 1.0

local function hasR6Parts(character: Model): boolean
	return character:FindFirstChild("Torso") ~= nil
		and (character:FindFirstChild("Left Leg") ~= nil or character:FindFirstChild("Right Leg") ~= nil)
end

-- Measure the bind pose instead of assuming that every avatar has the same leg
-- length.  In particular, the custom monster rig has a different root/torso
-- offset from the default R6 player.  The root's local Y axis is used so a yaw
-- rotation does not change the result.
local function measureStandingGeometry(character: Model, root: BasePart, humanoid: Humanoid): (number, number, boolean)
	local isR6 = hasR6Parts(character)
	local leftLeg = character:FindFirstChild("Left Leg") :: BasePart?
	local rightLeg = character:FindFirstChild("Right Leg") :: BasePart?
	local legLength = leftLeg and leftLeg.Size.Y or rightLeg and rightLeg.Size.Y or 0
	local footParts: { BasePart } = {}
	if isR6 then
		if leftLeg then
			table.insert(footParts, leftLeg)
		end
		if rightLeg then
			table.insert(footParts, rightLeg)
		end
	else
		local leftFoot = character:FindFirstChild("LeftFoot") :: BasePart?
		local rightFoot = character:FindFirstChild("RightFoot") :: BasePart?
		if leftFoot then
			table.insert(footParts, leftFoot)
		end
		if rightFoot then
			table.insert(footParts, rightFoot)
		end
	end

	local lowestBottom: number? = nil
	for _, part in ipairs(footParts) do
		local ok, localPosition = pcall(function()
			return root.CFrame:PointToObjectSpace(part.Position)
		end)
		if ok and localPosition then
			local bottom = localPosition.Y - part.Size.Y * 0.5
			if lowestBottom == nil or bottom < lowestBottom then
				lowestBottom = bottom
			end
		end
	end

	local clearance: number
	if lowestBottom ~= nil and lowestBottom < -root.Size.Y * 0.5 - 0.001 then
		clearance = -lowestBottom
	elseif #footParts == 0 then
		-- A lightweight/custom rig without legs has no separate foot reference.
		-- Its root bottom is the safest available standing reference.
		clearance = root.Size.Y * 0.5
	elseif isR6 then
		-- Fallback for a rig whose joints have not reached their bind pose yet.
		clearance = legLength + root.Size.Y * 0.5 + humanoid.HipHeight
	else
		clearance = root.Size.Y * 0.5 + humanoid.HipHeight
	end
	return math.max(0.25, clearance), legLength, isR6
end

local function capture(character: Model): any
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local humanoid = character:FindFirstChildOfClass("Humanoid") :: Humanoid?
	if root == nil or humanoid == nil then
		return nil
	end
	-- A record can be lost while a character is being reset.  Do not leave an
	-- old low collider behind when capturing the new geometry.
	local staleCollider = character:FindFirstChild(CRAWL_COLLIDER_NAME)
	if staleCollider then
		staleCollider:Destroy()
	end

	local bind = bindGeometry[character]
	if bind == nil then
		local standingClearance, legLength, isR6 = measureStandingGeometry(character, root, humanoid)
		bind = {
			RootSize = root.Size,
			RootCanCollide = root.CanCollide,
			RootCanTouch = root.CanTouch,
			HipHeight = humanoid.HipHeight,
			StandingRootClearance = standingClearance,
			LegLength = legLength,
			IsR6 = isR6,
			Parts = {},
			Motors = {},
		}
		bindGeometry[character] = bind
	end
	-- Add newly cloned parts without overwriting the original bind values.
	-- This matters when capture happens after Reset while the old pose was active.
	for _, descendant in ipairs(character:GetDescendants()) do
		if descendant.Name ~= CRAWL_COLLIDER_NAME then
			if descendant:IsA("BasePart") and bind.Parts[descendant] == nil then
				bind.Parts[descendant] = {
					CanCollide = descendant.CanCollide,
					CanTouch = descendant.CanTouch,
				}
			elseif descendant:IsA("Motor6D") and bind.Motors[descendant] == nil then
				bind.Motors[descendant] = { C0 = descendant.C0, C1 = descendant.C1 }
			end
		end
	end

	local record: any = {
		Character = character,
		Root = root,
		Humanoid = humanoid,
		RootSize = bind.RootSize,
		RootCanCollide = bind.RootCanCollide,
		RootCanTouch = bind.RootCanTouch,
		HipHeight = bind.HipHeight,
		StandingRootClearance = bind.StandingRootClearance,
		LegLength = bind.LegLength,
		IsR6 = bind.IsR6,
		Parts = bind.Parts,
		Motors = bind.Motors,
		Crawling = nil,
		Crouching = nil,
		CrawlCollider = nil,
		CrawlWeld = nil,
		AnimationTime = 0,
	}
	records[character] = record
	return record
end

local function getRecord(character: Model): any
	local record = records[character]
	if record == nil or record.Character ~= character or record.Root.Parent == nil then
		record = capture(character)
	end
	return record
end

local function destroyCrawlCollider(record: any)
	local weld = record.CrawlWeld :: WeldConstraint?
	local collider = record.CrawlCollider :: BasePart?
	if weld and weld.Parent then
		weld:Destroy()
	end
	if collider and collider.Parent then
		collider:Destroy()
	end
	record.CrawlWeld = nil
	record.CrawlCollider = nil
end

local function restoreRecord(record: any)
	local root = record.Root :: BasePart
	local humanoid = record.Humanoid :: Humanoid
	if root.Parent == nil or humanoid.Parent == nil then
		return
	end
	destroyCrawlCollider(record)
	root.Size = record.RootSize
	root.CanCollide = record.RootCanCollide
	root.CanTouch = record.RootCanTouch
	humanoid.HipHeight = record.HipHeight
	for part, saved in pairs(record.Parts) do
		if part.Parent ~= nil then
			part.CanCollide = saved.CanCollide
			part.CanTouch = saved.CanTouch
		end
	end
	for motor, saved in pairs(record.Motors) do
		if motor.Parent ~= nil then
			motor.C0 = saved.C0
			motor.C1 = saved.C1
		end
	end
end

local function rotateMotor(record: any, name: string, x: number, y: number, z: number)
	for motor, saved in pairs(record.Motors) do
		if motor.Name == name and motor.Parent ~= nil then
			-- Always apply the offset to the captured bind pose.  This prevents
			-- per-frame animation from accumulating rotations.
			motor.C0 = saved.C0 * CFrame.Angles(x, y, z)
			return
		end
	end
end

local function applyCrawlMotors(record: any, phase: number, moving: boolean)
	-- This is a procedural crawl cycle, not a fixed prone pose.  The root
	-- remains vertical; the torso makes a modest joint rotation and the limbs
	-- alternate around that pose.  R15 names are included alongside R6 names.
	local amplitude = moving and 0.58 or 0.07
	local swing = math.sin(phase) * amplitude
	local counterSwing = math.cos(phase) * amplitude * 0.45
	local breath = math.sin(phase * 0.5) * 0.025
	rotateMotor(record, "RootJoint", -0.72 + breath, 0, 0)
	rotateMotor(record, "Waist", -0.10 + breath * 0.5, 0, 0)
	rotateMotor(record, "Neck", 0.72 - breath, 0, 0)
	rotateMotor(record, "Right Shoulder", -0.34 + swing, 0, -0.12)
	rotateMotor(record, "Left Shoulder", -0.34 - swing, 0, 0.12)
	rotateMotor(record, "RightShoulder", -0.34 + swing, 0, -0.12)
	rotateMotor(record, "LeftShoulder", -0.34 - swing, 0, 0.12)
	rotateMotor(record, "Right Hip", 0.34 - swing, 0, 0.08)
	rotateMotor(record, "Left Hip", 0.34 + swing, 0, -0.08)
	rotateMotor(record, "RightHip", 0.34 - swing, 0, 0.08)
	rotateMotor(record, "LeftHip", 0.34 + swing, 0, -0.08)
	rotateMotor(record, "RightElbow", -0.18 - counterSwing, 0, 0)
	rotateMotor(record, "LeftElbow", -0.18 + counterSwing, 0, 0)
	rotateMotor(record, "RightKnee", 0.22 + counterSwing, 0, 0)
	rotateMotor(record, "LeftKnee", 0.22 - counterSwing, 0, 0)
end

-- Advance the procedural motor cycle.  The server calls this at its movement
-- rate so the pose replicates; the client only uses it for camera bob.
function Character.UpdateCrawlAnimation(character: Model, deltaTime: number, moving: boolean): boolean
	local record = getRecord(character)
	if record == nil or record.Crawling ~= true then
		return false
	end
	local dt = math.max(0, deltaTime or 0.016)
	record.AnimationTime = (record.AnimationTime or 0) + dt * (moving and 3.1 or 1.15)
	applyCrawlMotors(record, record.AnimationTime, moving == true)
	return true
end

local function vectorDot(a: Vector3, b: Vector3): number
	return a.X * b.X + a.Y * b.Y + a.Z * b.Z
end

local function vectorCross(a: Vector3, b: Vector3): Vector3
	return Vector3.new(
		a.Y * b.Z - a.Z * b.Y,
		a.Z * b.X - a.X * b.Z,
		a.X * b.Y - a.Y * b.X
	)
end

local function boxAxes(cf: CFrame): { Vector3 }
	-- CFrame's axes are available in Studio.  The identity fallback keeps the
	-- lightweight mock useful for axis-aligned regression cases.
	local ok, right, up, back = pcall(function()
		return cf.RightVector, cf.UpVector, cf.LookVector
	end)
	if ok and right and up and back then
		return { right, up, back }
	end
	return { Vector3.new(1, 0, 0), Vector3.new(0, 1, 0), Vector3.new(0, 0, 1) }
end

-- Separating-axis test for the two oriented bounding boxes.  GetPartBoundsInBox
-- is only a broad-phase query in some Studio versions; checking the actual boxes
-- prevents a high lintel or a supporting floor from being mistaken for a wall.
-- Contact is treated as support, with a small tolerance for physics jitter.
local function orientedBoxesOverlap(a: CFrame, aSize: Vector3, b: CFrame, bSize: Vector3): boolean
	local aAxes = boxAxes(a)
	local bAxes = boxAxes(b)
	local aHalf = { aSize.X * 0.5, aSize.Y * 0.5, aSize.Z * 0.5 }
	local bHalf = { bSize.X * 0.5, bSize.Y * 0.5, bSize.Z * 0.5 }
	local aPosition = a.Position
	local bPosition = b.Position
	local delta = { bPosition.X - aPosition.X, bPosition.Y - aPosition.Y, bPosition.Z - aPosition.Z }
	local function separatingAxis(axis: Vector3): boolean
		local length = math.sqrt(vectorDot(axis, axis))
		if length < 0.000001 then
			return false
		end
		local x, y, z = axis.X / length, axis.Y / length, axis.Z / length
		local unit = Vector3.new(x, y, z)
		local distance = math.abs(delta[1] * x + delta[2] * y + delta[3] * z)
		local radiusA = 0
		local radiusB = 0
		for i = 1, 3 do
			radiusA += aHalf[i] * math.abs(vectorDot(aAxes[i], unit))
			radiusB += bHalf[i] * math.abs(vectorDot(bAxes[i], unit))
		end
		return distance >= radiusA + radiusB - 0.02
	end
	for i = 1, 3 do
		if separatingAxis(aAxes[i]) then
			return false
		end
	end
	for i = 1, 3 do
		if separatingAxis(bAxes[i]) then
			return false
		end
	end
	for i = 1, 3 do
		for j = 1, 3 do
			if separatingAxis(vectorCross(aAxes[i], bAxes[j])) then
				return false
			end
		end
	end
	return true
end

-- Return true only for a collidable world part that intersects the proposed
-- character volume.  The floor directly underneath the root is supporting
-- geometry, not a reason to keep nudging the avatar upward.
function Character.HasBlockingOverlap(character: Model, queryCFrame: CFrame?, querySize: Vector3?): boolean
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root == nil then
		return false
	end
	local cf = queryCFrame or root.CFrame
	local size = querySize or root.Size
	if cf == nil or size == nil then
		return false
	end
	local ok, parts = pcall(function()
		local params = OverlapParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = { character }
		return Workspace:GetPartBoundsInBox(cf, size, params)
	end)
	-- Older Studio versions and lightweight mocks may not implement box
	-- queries.  Fail open rather than freezing movement; the physics engine
	-- still prevents the character from entering solid geometry.
	if not ok or type(parts) ~= "table" then
		return false
	end
	for _, part in ipairs(parts) do
		if part:IsA("BasePart") and part.CanCollide and not part:IsDescendantOf(character) then
			if orientedBoxesOverlap(cf, size, part.CFrame, part.Size) then
				return true
			end
		end
	end
	return false
end

-- Explicitly check the space above a crawling character before allowing it to
-- stand.  The ray starts at the low body and reaches through the normal standing
-- height; the box check afterward also catches side walls and low ceilings.
function Character.HasOverheadClearance(character: Model, standingSize: Vector3?, standingCFrame: CFrame?): boolean
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root == nil then
		return false
	end
	local record = getRecord(character)
	local size = standingSize or (record and record.RootSize) or Vector3.new(root.Size.X, 2, root.Size.Z)
	local queryCFrame = standingCFrame or root.CFrame
	local origin = root.Position + Vector3.new(0, 0.35, 0)
	-- Measure to the proposed standing top, not just the current crawl root.
	-- The root-to-foot clearance also covers tall custom rigs whose head is
	-- much higher than HumanoidRootPart + root.Size.Y * 0.5.
	local standingReach = math.max(size.Y * 0.5, record and record.StandingRootClearance or 0)
	local distance = math.max(0.5, queryCFrame.Position.Y + standingReach - origin.Y + 1)
	local raycastOk, hit = pcall(function()
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = { character }
		return Workspace:Raycast(origin, Vector3.new(0, distance, 0), params)
	end)
	if raycastOk and hit and hit.Instance and hit.Instance:IsA("BasePart")
		and hit.Instance.CanCollide and not hit.Instance:IsDescendantOf(character) then
		return false
	end
	-- If Raycast is unavailable in an older mock/Studio build, retain the
	-- conservative box fallback rather than standing blindly into a ceiling.
	return not Character.HasBlockingOverlap(character, queryCFrame, size)
end

-- Check whether a character is intersecting world geometry.  Do not guess an
-- exit by moving the root through a wall: a final box that happens to be empty
-- does not prove that the path to it was safe.  Ordinary physics contact is left
-- to the engine; explicit teleports must validate their destination first.
function Character.TryDepenetrate(character: Model): boolean
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root == nil then
		return false
	end
	return not Character.HasBlockingOverlap(character)
end

-- Distance from the supporting surface to the center of HumanoidRootPart in
-- the standing bind pose.  Prefer the measured rig geometry; the Roblox formula
-- is only a fallback for a rig whose joints have not been posed yet.
function Character.GetStandingRootClearance(character: Model): number
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local humanoid = character:FindFirstChildOfClass("Humanoid") :: Humanoid?
	if root == nil or humanoid == nil then
		return 3
	end
	local record = getRecord(character)
	if record and record.StandingRootClearance ~= nil then
		return record.StandingRootClearance
	end
	return 3
end

-- surfaceCFrame describes the supporting top surface, not the center of a
-- SpawnLocation.  The small margin prevents physics jitter from starting with
-- the feet already inside the floor.
function Character.GetRootCFrameAbove(character: Model, surfaceCFrame: CFrame): CFrame
	local clearance = Character.GetStandingRootClearance(character) + 0.1
	return surfaceCFrame * CFrame.new(0, clearance, 0)
end

function Character.GetStandingRootSize(character: Model): Vector3?
	local record = records[character]
	if record and record.RootSize ~= nil then
		return record.RootSize
	end
	local bind = bindGeometry[character]
	if bind and bind.RootSize ~= nil then
		return bind.RootSize
	end
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	return root and root.Size or nil
end

-- Find a collidable supporting surface below an authored spawn/anchor.  The
-- returned frame keeps the anchor's X/Z and rotation, but uses the hit's Y.
-- Non-collidable trigger parts are skipped instead of being mistaken for floors.
-- maxDistance is the desired depth below the anchor center.  The ray starts
-- above the marker so tall trigger volumes do not hide the supporting floor.
function Character.FindSupportingSurface(character: Model, anchor: BasePart, maxDistance: number): CFrame?
	if anchor.Parent == nil or maxDistance <= 0 then
		return nil
	end
	local ok, rotation = pcall(function()
		return anchor.CFrame.Rotation
	end)
	if not ok or rotation == nil then
		rotation = CFrame.new().Rotation
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	-- The authored marker is not a supporting floor, even when a mock or an
	-- older Studio version does not honor CanQuery filtering.
	params.FilterDescendantsInstances = { character, anchor }
	params.IgnoreWater = true
	local direction = Vector3.new(0, -1, 0)
	local origin = Vector3.new(
		anchor.Position.X,
		anchor.Position.Y + anchor.Size.Y * 0.5 + 0.25,
		anchor.Position.Z
	)
	local minimumY = anchor.Position.Y - maxDistance
	for _ = 1, 12 do
		local remaining = origin.Y - minimumY
		if remaining <= 0 then
			return nil
		end
		local queryOk, hit = pcall(function()
			return Workspace:Raycast(origin, direction * remaining, params)
		end)
		if not queryOk or not hit or not hit.Instance or not hit.Instance:IsA("BasePart") then
			return nil
		end
		local part = hit.Instance :: BasePart
		local hitY = hit.Position.Y
		local normalY = hit.Normal and hit.Normal.Y or 1
		local isSupport = part ~= anchor
			and part.CanCollide == true
			and part.CanQuery ~= false
			and not part:IsDescendantOf(character)
			and hitY <= anchor.Position.Y + 0.25
			and hitY >= minimumY - 0.001
			and normalY >= 0.5
		if isSupport then
			return CFrame.new(anchor.Position.X, hitY, anchor.Position.Z) * rotation
		end
		-- Continue below a trigger, ceiling, or side hit.  Never return a
		-- non-supporting part as the floor merely because it was hit first.
		if hitY >= origin.Y then
			return nil
		end
		origin = hit.Position + direction * 0.05
	end
	return nil
end

function Character.GetSpawnCFrame(character: Model, spawn: BasePart): CFrame?
	local surface = Character.FindSupportingSurface(character, spawn, math.max(4, spawn.Size.Y * 0.5 + 4))
	if surface then
		return Character.GetRootCFrameAbove(character, surface)
	end
	-- Older Studio versions and lightweight mocks may not implement Raycast.
	-- Authored spawn/enemy markers are thin pads whose bottom is the floor
	-- reference.  Never apply that assumption to a tall trigger volume.
	if spawn.Size.Y <= 0.5 then
		local bottomSurface = spawn.CFrame * CFrame.new(0, -spawn.Size.Y * 0.5, 0)
		return Character.GetRootCFrameAbove(character, bottomSurface)
	end
	return nil
end

-- Move a player character by its HumanoidRootPart, not by Model.PrimaryPart.
-- R6 characters can have Head as their default PrimaryPart; using PivotTo
-- directly on such a model moves the head and leaves the movement root behind.
-- This is a server-only operation, like ApplyPhysicalState and ApplyLook.
function Character.PivotToRoot(character: Model, targetCFrame: CFrame): boolean
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root == nil then
		return false
	end
	local standingSize = Character.GetStandingRootSize(character)
	if standingSize ~= nil and Character.HasBlockingOverlap(character, targetCFrame, standingSize) then
		return false
	end
	local ok = pcall(function()
		local pivotOffset = CFrame.new()
		pcall(function()
			pivotOffset = root.PivotOffset or pivotOffset
		end)
		character.PrimaryPart = root
		-- A model pivot is PrimaryPart.CFrame * PrimaryPart.PivotOffset.  Include
		-- that offset so PivotTo places the root itself at targetCFrame instead of
		-- leaving an R6 Head offset in the transform.
		character:PivotTo(targetCFrame * pivotOffset)
	end)
	if ok then
		return true
	end
	-- Moving only HumanoidRootPart leaves the connected avatar behind and can
	-- snag it on geometry.  If the model pivot could not be performed, fail
	-- instead of silently doing a different, unsafe teleport.
	return false
end

function Character.PivotToSpawn(character: Model, spawn: BasePart): boolean
	local targetCFrame = Character.GetSpawnCFrame(character, spawn)
	if targetCFrame == nil then
		return false
	end
	return Character.PivotToRoot(character, targetCFrame)
end

-- Set the R6/R15 head's world orientation without moving its joint position.
-- The server calls this after body/pose updates; using the Neck motor keeps the
-- head attached to the torso instead of teleporting a BasePart through physics.
function Character.ApplyLook(character: Model, yaw: number, pitch: number): boolean
	if yaw ~= yaw or pitch ~= pitch then
		return false
	end
	local torso = character:FindFirstChild("Torso") or character:FindFirstChild("UpperTorso") :: BasePart?
	local head = character:FindFirstChild("Head") :: BasePart?
	local neck = torso and torso:FindFirstChild("Neck")
	if not torso or not head or not neck or not neck:IsA("Motor6D") then
		return false
	end
	local ok, c0 = pcall(function()
		-- Motor6D uses Part0.CFrame * C0 == Part1.CFrame * C1.  Keep the
		-- current joint position fixed and rotate the joint so the resulting
		-- head orientation is the camera's world orientation.  If C1 has a
		-- translation, the head rotates around the joint instead of snapping
		-- to an absolute world position.
		local joint = torso.CFrame * neck.C0
		local desiredJoint = CFrame.new(joint.Position)
			* CFrame.Angles(pitch, yaw, 0) * neck.C1.Rotation
		return torso.CFrame:Inverse() * desiredJoint
	end)
	if not ok then
		return false
	end
	neck.C0 = c0
	return true
end

local function currentRootClearance(root: BasePart, record: any): number
	if record.Crawling == true then
		return root.Size.Y * 0.5
	elseif record.Crouching == true then
		return math.max(CRAWL_HEIGHT * 0.5, record.StandingRootClearance - CROUCH_DROP)
	end
	return record.StandingRootClearance
end

local function findSupportingFloorY(character: Model, root: BasePart, record: any): number?
	-- Use the actual floor when available.  This also handles a crouch transition,
	-- where root.Position - standingClearance is no longer a reliable foot
	-- position.  Non-query trigger volumes are deliberately ignored.
	local ok, hit = pcall(function()
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = { character }
		params.IgnoreWater = true
		local distance = math.max(4, record.StandingRootClearance + 4)
		return Workspace:Raycast(root.Position + Vector3.new(0, 0.1, 0), Vector3.new(0, -distance, 0), params)
	end)
	if ok and hit and hit.Instance and hit.Instance:IsA("BasePart")
		and hit.Instance.CanCollide and hit.Instance.CanQuery ~= false
		and not hit.Instance:IsDescendantOf(character) then
		-- A floor far below a jumping character is not a reason to snap the
		-- character down when its stance changes.  Accept only a nearby support
		-- surface; otherwise retain the current relative foot height.
		local expectedFootY = root.Position.Y - currentRootClearance(root, record)
		if math.abs(hit.Position.Y - expectedFootY) <= 0.75 then
			return hit.Position.Y
		end
	end
	return nil
end

local function transitionGroundY(character: Model, root: BasePart, record: any): number
	local floorY = findSupportingFloorY(character, root, record)
	if floorY ~= nil then
		return floorY
	end
	return root.Position.Y - currentRootClearance(root, record)
end

local function hipHeightForClearance(record: any, clearance: number, rootHeight: number): number
	-- Humanoid uses different formulas for R6 and R15.  Solve for the hip value
	-- that puts the root at the requested height above the supporting floor.
	if record.IsR6 then
		return clearance - record.LegLength - rootHeight * 0.5
	end
	return clearance - rootHeight * 0.5
end

local function makeCrawlCollision(record: any)
	local root = record.Root :: BasePart
	-- Keep the root as the physical collider.  A second welded collider can
	-- confuse Humanoid floor detection and, on newer avatar settings, can kill
	-- the character when its weld is changed.  Touch remains enabled so traps,
	-- exits, and other Touched-based gameplay continue to work while crawling.
	root.CanCollide = true
	root.CanTouch = true
	for part, _ in pairs(record.Parts) do
		if part.Parent ~= nil and part ~= root then
			part.CanCollide = false
			-- Do not disable CanTouch here.  It is independent of CanCollide and
			-- is required by the game's trigger system.
		end
	end
end

-- Called only by the server.  Returns false when the requested volume or
-- standing clearance is blocked, leaving the last safe pose untouched.
function Character.ApplyPhysicalState(character: Model, crawling: boolean, crouching: boolean): boolean
	local record = getRecord(character)
	if record == nil then
		return false
	end
	local root = record.Root :: BasePart
	local humanoid = record.Humanoid :: Humanoid
	if root.Parent == nil or humanoid.Parent == nil then
		return false
	end
	-- Crawl takes precedence over crouch.  Normalize before comparing state so
	-- a caller that sends both flags cannot repeatedly reapply the same pose.
	crouching = crouching and not crawling
	local changed = record.Crawling ~= crawling or record.Crouching ~= crouching
	if not changed then
		return true
	end

	local wasCrawling = record.Crawling == true
	local wasCrouching = record.Crouching == true
	local hadPose = record.Crawling ~= nil or record.Crouching ~= nil
	if not hadPose and not crawling and not crouching then
		restoreRecord(record)
		record.Crawling = false
		record.Crouching = false
		character:SetAttribute("TunnelRatsCrawlPose", false)
		character:SetAttribute("TunnelRatsCrouchPose", false)
		return true
	end

	local groundY = transitionGroundY(character, root, record)
	local targetSize = crawling
		and Vector3.new(math.max(record.RootSize.X, 1.6), CRAWL_HEIGHT, math.max(record.RootSize.Z, CRAWL_LENGTH))
		or record.RootSize
	local targetClearance: number
	if crawling then
		targetClearance = CRAWL_HEIGHT * 0.5
	elseif crouching then
		targetClearance = math.max(CRAWL_HEIGHT * 0.5, record.StandingRootClearance - CROUCH_DROP)
	else
		targetClearance = record.StandingRootClearance
	end
	local targetCenterY = groundY + targetClearance
	local targetCFrame = root.CFrame * CFrame.new(0, targetCenterY - root.Position.Y, 0)

	if crawling then
		if Character.HasBlockingOverlap(character, targetCFrame, targetSize) then
			return false
		end
	elseif wasCrawling or wasCrouching or crouching then
		if not Character.HasOverheadClearance(character, record.RootSize, targetCFrame)
			or Character.HasBlockingOverlap(character, targetCFrame, record.RootSize) then
			return false
		end
	end

	if crawling then
		if wasCrouching then
			restoreRecord(record)
		end
		-- Remove a collider left by an older runtime before using the root itself.
		destroyCrawlCollider(record)
		root.Size = targetSize
		root.CFrame = targetCFrame
		makeCrawlCollision(record)
		humanoid.HipHeight = hipHeightForClearance(record, targetClearance, targetSize.Y)
		record.AnimationTime = 0
		applyCrawlMotors(record, 0, false)
	elseif crouching then
		restoreRecord(record)
		root.CFrame = targetCFrame
		humanoid.HipHeight = hipHeightForClearance(record, targetClearance, record.RootSize.Y)
	else
		restoreRecord(record)
		root.CFrame = targetCFrame
		-- Preserve the measured bind-pose clearance even for a custom rig whose
		-- authored root offset differs from Roblox's default R6 formula.
		humanoid.HipHeight = hipHeightForClearance(record, targetClearance, record.RootSize.Y)
	end
	record.Crawling = crawling
	record.Crouching = crouching and not crawling
	character:SetAttribute("TunnelRatsCrawlPose", crawling)
	character:SetAttribute("TunnelRatsCrouchPose", crouching and not crawling)
	return true
end

function Character.Reset(character: Model)
	local record = records[character]
	if record == nil and bindGeometry[character] ~= nil then
		-- Recreate a record from the saved bind values before restoring.  The
		-- current root/motors may still be in the crawl pose.
		record = capture(character)
	end
	if record then
		restoreRecord(record)
		records[character] = nil
	else
		-- Also clean up a collider left by an older runtime or an interrupted
		-- respawn, even when no Lua record survived.
		local staleCollider = character:FindFirstChild(CRAWL_COLLIDER_NAME)
		if staleCollider then
			staleCollider:Destroy()
		end
	end
	if character.Parent ~= nil then
		character:SetAttribute("TunnelRatsCrawlPose", false)
		character:SetAttribute("TunnelRatsCrouchPose", false)
	end
end

function Character.IsInsidePart(position: Vector3, part: BasePart?, padding: number?): boolean
	if part == nil or part.Parent == nil then
		return false
	end
	local extra = padding or 0
	local localPosition = part.CFrame:PointToObjectSpace(position)
	local half = part.Size * 0.5
	return math.abs(localPosition.X) <= half.X + extra
		and math.abs(localPosition.Y) <= half.Y + extra
		and math.abs(localPosition.Z) <= half.Z + extra
end

function Character.GetCrawlZone(root: BasePart?): BasePart?
	if root == nil then
		return nil
	end
	-- Test the root center itself.  Adding a fixed upward offset can put a
	-- standing player above a low CrawlZone before the zone can force the pose.
	local point = root.Position
	for _, zone in ipairs(CollectionService:GetTagged("CrawlZone")) do
		if zone:IsA("BasePart") and Character.IsInsidePart(point, zone, 0.35) then
			return zone
		end
	end
	return nil
end

function Character.GetEnvironment(root: BasePart?): (boolean, boolean, BasePart?)
	if root == nil then
		return false, false, nil
	end
	-- Oxygen is determined by the head, not by the feet.  This matters at the
	-- waterline and in the low air pocket, where root and head are on opposite
	-- sides of SurfaceY.
	local character = root:FindFirstAncestorOfClass("Model")
	local head = character and character:FindFirstChild("Head", true)
	local point = head and head:IsA("BasePart") and head.Position or (root.Position + Vector3.new(0, 1, 0))
	local underwater = false
	local airPocket = false
	local water: BasePart? = nil
	for _, zone in ipairs(CollectionService:GetTagged("AirPocket")) do
		if zone:IsA("BasePart") and Character.IsInsidePart(point, zone, 0.1) then
			airPocket = true
		end
	end
	for _, zone in ipairs(CollectionService:GetTagged("WaterVolume")) do
		if zone:IsA("BasePart") and Character.IsInsidePart(point, zone, 0.1) then
			local surfaceY = tonumber(zone:GetAttribute("SurfaceY")) or zone.CFrame.Position.Y + zone.Size.Y * 0.5
			if point.Y <= surfaceY then
				underwater = true
				water = zone
			end
		end
	end
	if airPocket then
		underwater = false
	end
	return underwater, airPocket, water
end

return Character
