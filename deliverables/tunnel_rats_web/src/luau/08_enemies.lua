
	---------------------------------------------------------------------------
	-- 15. SERVERSTORAGE / Enemies — гуманоидные риги на Motor6D (схема R6)
	---------------------------------------------------------------------------
	do
		local enemies = folder("Enemies", ServerStorage)
		-- стандартные повороты суставов R6 (совместимы со стандартными R6-анимациями)
		local ROT_ROOT = { -1, 0, 0, 0, 0, 1, 0, 1, 0 }
		local ROT_RIGHT = { 0, 0, 1, 0, 1, 0, -1, 0, 0 }
		local ROT_LEFT = { 0, 0, -1, 0, 1, 0, 1, 0, 0 }
		local function jointCF(x, y, z, r)
			return CFrame.new(x, y, z, r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9])
		end
		local function motor(name, p0, p1, c0, c1)
			p1.CFrame = p0.CFrame * c0 * c1:Inverse()
			return make("Motor6D", { Name = name, Part0 = p0, Part1 = p1, C0 = c0, C1 = c1 }, p0)
		end
		-- приварить аксессуар к части тела
		local function attach(bodyPart, accessory)
			accessory.Anchored = false
			accessory.CanCollide = false
			accessory.Massless = true
			local wc = make("WeldConstraint", { Name = "Weld_" .. accessory.Name, Part0 = bodyPart, Part1 = accessory }, bodyPart)
			STATS.welds = STATS.welds + 1
			return wc
		end

		-- buildRig: HumanoidRootPart + Torso + Head + 4 конечности, 6 Motor6D, Humanoid
		local function buildRig(name, rootCf, s)
			local model = make("Model", { Name = name }, enemies)
			local hrp = block(model, "HumanoidRootPart", V(2, 2, 1), rootCf, C.White, M.SmoothPlastic, { Transparency = 1, CanCollide = false })
			local torso = block(model, "Torso", V(s.tw, s.th, s.td), rootCf, s.bodyColor, s.material)
			local head = block(model, "Head", V(s.hw, s.hh, s.hd), rootCf, s.skinColor, s.material)
			make("SpecialMesh", { Name = "Mesh", MeshType = s.headMesh, Scale = s.headScale }, head)
			local ra = block(model, "Right Arm", V(s.aw, s.ah, s.aw), rootCf, s.armColor, s.material, { CanCollide = false })
			local la = block(model, "Left Arm", V(s.aw, s.ah, s.aw), rootCf, s.armColor, s.material, { CanCollide = false })
			local rl = block(model, "Right Leg", V(s.lw, s.lh, s.lw), rootCf, s.legColor, s.material, { CanCollide = false })
			local ll = block(model, "Left Leg", V(s.lw, s.lh, s.lw), rootCf, s.legColor, s.material, { CanCollide = false })
			motor("RootJoint", hrp, torso, jointCF(0, 0, 0, ROT_ROOT), jointCF(0, 0, 0, ROT_ROOT))
			motor("Neck", torso, head, jointCF(0, s.th / 2, 0, ROT_ROOT), jointCF(0, -s.hh / 2, 0, ROT_ROOT))
			motor("Right Shoulder", torso, ra, jointCF(s.tw / 2, s.th / 2 - 0.5, 0, ROT_RIGHT), jointCF(-s.aw / 2, s.ah / 2 - 0.5, 0, ROT_RIGHT))
			motor("Left Shoulder", torso, la, jointCF(-s.tw / 2, s.th / 2 - 0.5, 0, ROT_LEFT), jointCF(s.aw / 2, s.ah / 2 - 0.5, 0, ROT_LEFT))
			motor("Right Hip", torso, rl, jointCF(s.tw / 2, -s.th / 2, 0, ROT_RIGHT), jointCF(s.lw / 2, s.lh / 2, 0, ROT_RIGHT))
			motor("Left Hip", torso, ll, jointCF(-s.tw / 2, -s.th / 2, 0, ROT_LEFT), jointCF(-s.lw / 2, s.lh / 2, 0, ROT_LEFT))
			local hum = make("Humanoid", { Name = "Humanoid" }, model)
			hum.RigType = Enum.HumanoidRigType.R6
			hum.MaxHealth = s.health
			hum.Health = s.health
			hum.WalkSpeed = s.walkSpeed
			hum.HipHeight = 0
			hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
			hum.BreakJointsOnDeath = false
			model.PrimaryPart = hrp
			local parts = { hrp = hrp, torso = torso, head = head, ra = ra, la = la, rl = rl, ll = ll }
			for _, p in pairs(parts) do
				p.Anchored = false
			end
			return model, parts
		end

		-- 15.1 NPC_Vietcong ---------------------------------------------------------
		do
			local root = CFrame.new(STAGE + V(46, 3, 0))
			local model, p = buildRig("NPC_Vietcong", root, {
				tw = 2, th = 2, td = 1, hw = 2, hh = 1, hd = 1, aw = 1, ah = 2, lw = 1, lh = 2,
				bodyColor = C.Olive, armColor = C.OliveDark, legColor = rgb(74, 62, 44), skinColor = C.Skin,
				material = M.Fabric, headMesh = Enum.MeshType.Head, headScale = V(1.25, 1.25, 1.25), health = 100, walkSpeed = 9,
			})
			-- коническая шляпа Nón lá: ступенчатый конус из цилиндров (надёжно без MeshId)
			for i, d in ipairs({ 3.4, 2.6, 1.8, 1, 0.3 }) do
				local tier = cylY(model, "Hat_Tier_" .. i, 0.24, d, p.head.CFrame * at(0, 0.5 + i * 0.22, 0), rgb(196, 176, 120), M.Fabric)
				attach(p.head, tier)
				tag(tier, "NonLaHat")
			end
			attach(p.torso, block(model, "Scarf", V(2.1, 0.4, 1.1), p.torso.CFrame * at(0, 0.95, 0), rgb(200, 196, 180), M.Fabric))
			attach(p.torso, block(model, "AmmoBelt", V(2.1, 0.35, 1.1), p.torso.CFrame * at(0, -0.75, 0), rgb(58, 46, 30), M.Fabric))
			attach(p.torso, block(model, "ChestPouch", V(0.8, 0.7, 0.3), p.torso.CFrame * at(-0.4, 0.1, -0.62), rgb(70, 60, 40), M.Fabric))
			-- макет винтовки в правой руке
			local gun = p.torso.CFrame * at(1.25, -0.35, -1)
			attach(p.ra, block(model, "Rifle_Receiver", V(0.3, 0.45, 1.7), gun, C.MetalDark, M.Metal))
			attach(p.ra, block(model, "Rifle_Stock", V(0.3, 0.55, 1.3), gun * at(0, -0.12, 1.45), C.WoodDark, M.Wood))
			attach(p.ra, cylZ(model, "Rifle_Barrel", 2.1, 0.14, gun * at(0, 0.08, -1.9), C.Black, M.Metal))
			attach(p.ra, block(model, "Rifle_Magazine", V(0.2, 0.75, 0.42), gun * at(0, -0.55, -0.3) * CFrame.Angles(math.rad(15), 0, 0), C.MetalDark, M.Metal))
			attach(p.ra, block(model, "Rifle_Handguard", V(0.32, 0.3, 1), gun * at(0, 0, -1.2), C.WoodDark, M.Wood))
			local muzzle = make("Attachment", { Name = "RifleMuzzle", CFrame = p.ra.CFrame:Inverse() * (gun * at(0, 0.08, -3)) }, p.ra)
			make("PointLight", { Name = "MuzzleFlashLight", Enabled = false, Color = rgb(255, 200, 120), Range = 14, Brightness = 6 }, muzzle)
			tag(model, "Enemy", "Vietcong")
			attrs(model, { EnemyType = "NPC_Vietcong", Damage = 25, VisionRange = 45, HearingRange = 30, PatrolSpeed = 9, ChaseSpeed = 13, WalkAnimation = "Vietcong_Walk", ShootAnimation = "Vietcong_Shoot" })
		end

		-- 15.2 Monster_TunnelHorror ---------------------------------------------------
		do
			local dark, dark2 = rgb(20, 17, 17), rgb(34, 26, 26)
			local root = CFrame.new(STAGE + V(52, 5.6, 0))
			local model, p = buildRig("Monster_TunnelHorror", root, {
				tw = 1.8, th = 3.2, td = 0.9, hw = 1.3, hh = 1.9, hd = 1.3, aw = 0.6, ah = 5, lw = 0.7, lh = 4,
				bodyColor = dark, armColor = dark2, legColor = dark, skinColor = dark2,
				material = M.Slate, headMesh = Enum.MeshType.Sphere, headScale = V(1, 1, 1), health = 100000, walkSpeed = 12,
			})
			-- светящиеся красные глаза
			for _, sx in ipairs({ -0.3, 0.3 }) do
				local eye = ball(model, "Eye", 0.28, p.head.CFrame * at(sx, 0.25, -0.6), rgb(255, 30, 20), M.Neon)
				attach(p.head, eye)
				light(eye, "PointLight", rgb(255, 30, 20), 7, 2)
				tag(eye, "MonsterEye")
			end
			attach(p.head, block(model, "Jaw", V(0.9, 0.5, 0.8), p.head.CFrame * at(0, -1.05, -0.25), dark, M.Slate))
			for i = 1, 5 do
				attach(p.head, wedge(model, "Tooth_" .. i, V(0.1, 0.35, 0.12), p.head.CFrame * at(-0.36 + (i - 1) * 0.18, -0.72, -0.62) * CFrame.Angles(0, 0, math.rad(180)), C.Bone, M.SmoothPlastic))
			end
			-- длинные руки-когти
			for _, arm in ipairs({ p.ra, p.la }) do
				for i = 1, 3 do
					attach(arm, wedge(model, "Claw_" .. i, V(0.12, 1.3, 0.3), arm.CFrame * at(-0.2 + (i - 1) * 0.2, -3.1, -0.1) * CFrame.Angles(math.rad(180), 0, 0), C.Bone, M.SmoothPlastic))
				end
			end
			-- шипы вдоль позвоночника и наросты на плечах
			for i = 1, 5 do
				attach(p.torso, wedge(model, "SpineSpike_" .. i, V(0.2, 0.7, 0.6), p.torso.CFrame * at(0, 1.5 - i * 0.55, 0.7) * CFrame.Angles(math.rad(-70), 0, 0), dark2, M.Slate))
			end
			attach(p.torso, cornerWedge(model, "ShoulderGrowth_R", V(0.9, 0.8, 0.9), p.torso.CFrame * at(0.9, 1.9, 0), dark2, M.Slate))
			attach(p.torso, cornerWedge(model, "ShoulderGrowth_L", V(0.9, 0.8, 0.9), p.torso.CFrame * at(-0.9, 1.9, 0) * yaw(180), dark2, M.Slate))
			for i = 1, 4 do
				attach(p.torso, block(model, "Rib_" .. i, V(1.5, 0.12, 0.2), p.torso.CFrame * at(0, 1 - i * 0.45, -0.5), C.Bone, M.SmoothPlastic))
			end
			-- тёмный дым
			make("ParticleEmitter", { Name = "DarkSmoke", Rate = 14, Lifetime = NumberRange.new(1.2, 2.4), Speed = NumberRange.new(0.5, 1.6), Size = NumberSequence.new(1.2, 3.4), Transparency = NumberSequence.new(0.35, 1), Color = ColorSequence.new(rgb(12, 10, 10), rgb(40, 8, 8)), SpreadAngle = Vector2.new(180, 180) }, p.torso)
			-- невидимая точка для камеры скримера: 2.5 studs перед лицом, смотрит на лицо
			local anchorPos = (p.head.CFrame * at(0, 0.1, -2.5)).Position
			local camAnchor = block(model, "JumpscareCamAnchor", V(0.2, 0.2, 0.2), CFrame.lookAt(anchorPos, (p.head.CFrame * at(0, 0.1, 0)).Position), C.White, M.SmoothPlastic, { Transparency = 1, CanCollide = false, CanQuery = false, CanTouch = false })
			attach(p.head, camAnchor)
			make("Attachment", { Name = "CamAttachment" }, camAnchor)
			tag(camAnchor, "JumpscareCamAnchor")
			attrs(camAnchor, { Distance = 2.5, FieldOfView = 50, ShakeIntensity = 0.6 })
			tag(model, "Enemy", "Monster")
			attrs(model, { EnemyType = "Monster_TunnelHorror", Rare = true, KillDistance = 4, CrawlSpeed = 12, ChaseSpeed = 19, FlashlightStunTime = 2.5, CrawlAnimation = "Monster_Crawl", JumpscareAnimation = "Monster_Jumpscare" })
		end
	end
