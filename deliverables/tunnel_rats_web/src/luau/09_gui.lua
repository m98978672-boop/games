
	---------------------------------------------------------------------------
	-- 16. STARTERGUI — HorrorHUD, LobbyUI, EndingScreenUI
	---------------------------------------------------------------------------
	do
		local UI_DARK, UI_LINE = rgb(18, 19, 15), rgb(126, 118, 86)
		local function corner(inst, px)
			return make("UICorner", { CornerRadius = UDim.new(0, px) }, inst)
		end
		local function stroke(inst, color, thickness, transparency)
			return make("UIStroke", { Color = color, Thickness = thickness or 1, Transparency = transparency or 0, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }, inst)
		end
		local function panel(parent, name, pos, size, color, transparency)
			return make("Frame", { Name = name, Position = pos, Size = size, BackgroundColor3 = color or UI_DARK, BackgroundTransparency = transparency or 0, BorderSizePixel = 0 }, parent)
		end
		local function text(parent, name, str, pos, size, textSize, color, font, extra)
			local t = make("TextLabel", {
				Name = name, Position = pos, Size = size, BackgroundTransparency = 1, BorderSizePixel = 0,
				Text = str, TextColor3 = color or C.Paper, TextSize = textSize, Font = font or Enum.Font.SpecialElite,
				TextXAlignment = Enum.TextXAlignment.Left, TextWrapped = true,
			}, parent)
			if extra then
				for key, value in pairs(extra) do
					t[key] = value
				end
			end
			return t
		end
		local function button(parent, name, str, pos, size, color, textSize)
			local b = make("TextButton", {
				Name = name, Position = pos, Size = size, BackgroundColor3 = color, BorderSizePixel = 0, AutoButtonColor = true,
				Text = str, TextColor3 = C.Paper, TextSize = textSize or 18, Font = Enum.Font.SpecialElite,
			}, parent)
			stroke(b, UI_LINE, 1)
			return b
		end
		local function bar(parent, name, pos, size, fillColor, caption)
			local back = panel(parent, name, pos, size, rgb(12, 12, 10), 0.3)
			stroke(back, UI_LINE, 1)
			make("Frame", { Name = "Fill", Size = UDim2.fromScale(1, 1), BackgroundColor3 = fillColor, BorderSizePixel = 0 }, back)
			text(back, "Caption", caption, UDim2.new(0, 6, 0, 0), UDim2.new(1, -12, 1, 0), 12, C.White, Enum.Font.RobotoMono, { ZIndex = 2 })
			return back
		end
		local CENTER = Enum.TextXAlignment.Center

		-- 16.1 HorrorHUD ------------------------------------------------------------
		do
			local hud = make("ScreenGui", { Name = "HorrorHUD", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 10, ZIndexBehavior = Enum.ZIndexBehavior.Sibling }, StarterGui)
			tag(hud, "HorrorGui")

			-- виньетка страха по краям экрана
			local vignette = panel(hud, "FearVignette", UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), C.Black, 1)
			attrs(vignette, { Intensity = 0.35, MaxIntensity = 1 })
			for _, e in ipairs({
				{ "Top", UDim2.fromScale(0, 0), UDim2.fromScale(1, 0.28), 90 },
				{ "Bottom", UDim2.fromScale(0, 0.72), UDim2.fromScale(1, 0.28), 270 },
				{ "Left", UDim2.fromScale(0, 0), UDim2.fromScale(0.2, 1), 0 },
				{ "Right", UDim2.fromScale(0.8, 0), UDim2.fromScale(0.2, 1), 180 },
			}) do
				local edge = panel(vignette, "Edge_" .. e[1], e[2], e[3], C.Black, 0)
				make("UIGradient", { Rotation = e[4], Transparency = NumberSequence.new(0.2, 1) }, edge)
			end
			local hurt = panel(hud, "HealthVignette", UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), C.Red, 1)
			attrs(hurt, { FlashTransparency = 0.6 })
			local water = panel(hud, "UnderwaterOverlay", UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), rgb(30, 90, 90), 0.55)
			water.Visible = false

			-- статус: HP, стамина, кислород (скрыт на суше)
			local status = panel(hud, "StatusPanel", UDim2.new(0, 24, 1, -112), UDim2.new(0, 260, 0, 88), UI_DARK, 1)
			bar(status, "HealthBar", UDim2.new(0, 0, 0, 0), UDim2.new(1, 0, 0, 20), rgb(150, 40, 34), "HP 100")
			bar(status, "StaminaBar", UDim2.new(0, 0, 0, 28), UDim2.new(1, 0, 0, 16), rgb(170, 156, 96), "СТАМИНА")
			local oxygen = bar(status, "OxygenBar", UDim2.new(0, 0, 0, 52), UDim2.new(1, 0, 0, 16), rgb(70, 150, 190), "КИСЛОРОД")
			oxygen.Visible = false
			attrs(oxygen, { HiddenOnLand = true })

			-- патроны и фонарь
			local ammo = panel(hud, "AmmoPanel", UDim2.new(1, -244, 1, -124), UDim2.new(0, 220, 0, 100), UI_DARK, 0.35)
			stroke(ammo, UI_LINE, 1)
			text(ammo, "AmmoCaption", "ПИСТОЛЕТ .45", UDim2.new(0, 10, 0, 6), UDim2.new(0, 120, 0, 14), 12, C.Khaki, Enum.Font.RobotoMono)
			text(ammo, "AmmoLabel", "7 / 7", UDim2.new(0, 10, 0, 24), UDim2.new(0, 120, 0, 42), 36, C.Paper, Enum.Font.Oswald)
			text(ammo, "FlashlightCaption", "ФОНАРЬ", UDim2.new(0, 132, 0, 6), UDim2.new(0, 80, 0, 14), 12, C.Khaki, Enum.Font.RobotoMono)
			text(ammo, "BatteryLabel", "100%", UDim2.new(0, 132, 0, 24), UDim2.new(0, 80, 0, 42), 28, C.Yellow, Enum.Font.Oswald)
			local battery = bar(ammo, "BatteryBar", UDim2.new(0, 10, 0, 72), UDim2.new(1, -20, 0, 14), C.Yellow, "")
			attrs(battery, { FlickerBelow = 20 })

			-- подсказки клавиш
			local hints = panel(hud, "KeyHints", UDim2.new(1, -304, 0.5, -64), UDim2.new(0, 280, 0, 112), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Vertical, Padding = UDim.new(0, 4), SortOrder = Enum.SortOrder.LayoutOrder }, hints)
			for i, h in ipairs({ "[C] Ползти", "[F] Фонарь", "[M] Старая карта", "[G] Оставить метку на стене" }) do
				local lbl = text(hints, "Hint_" .. i, h, UDim2.new(0, 0, 0, 0), UDim2.new(1, 0, 0, 24), 14, C.Paper, Enum.Font.RobotoMono, { LayoutOrder = i, BackgroundTransparency = 0.45, BackgroundColor3 = UI_DARK, TextWrapped = false })
				make("UIPadding", { PaddingLeft = UDim.new(0, 8) }, lbl)
			end

			-- цель и квестовые предметы команды
			text(hud, "ObjectiveLabel", "ЦЕЛЬ: откройте люк и спуститесь в туннель", UDim2.new(0, 24, 0, 20), UDim2.new(0, 460, 0, 22), 17, C.Paper)
			local quest = panel(hud, "QuestRow", UDim2.new(0, 24, 0, 48), UDim2.new(0, 460, 0, 24), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }, quest)
			for i, q in ipairs({ { "Slot_Map", "КАРТА —" }, { "Slot_Documents", "ДОКУМЕНТЫ —" }, { "Slot_C4", "C4 —" }, { "Slot_Notes", "ЗАПИСКИ 0/3" } }) do
				local slot = text(quest, q[1], q[2], UDim2.new(0, 0, 0, 0), UDim2.new(0, 108, 1, 0), 12, C.Khaki, Enum.Font.RobotoMono, { LayoutOrder = i, BackgroundTransparency = 0.4, BackgroundColor3 = UI_DARK, TextXAlignment = CENTER })
				attrs(slot, { Owned = false })
			end

			local cross = panel(hud, "Crosshair", UDim2.new(0.5, -2, 0.5, -2), UDim2.new(0, 4, 0, 4), C.Paper, 0.2)
			corner(cross, 2)
			local interact = text(hud, "InteractHint", "[E] Взаимодействовать", UDim2.new(0.5, -160, 0.62, 0), UDim2.new(0, 320, 0, 24), 16, C.Paper, Enum.Font.RobotoMono, { TextXAlignment = CENTER })
			interact.Visible = false
			text(hud, "SubtitleLabel", "", UDim2.new(0.5, -320, 1, -64), UDim2.new(0, 640, 0, 40), 18, C.Paper, Enum.Font.SpecialElite, { TextXAlignment = CENTER })

			-- красный обратный отсчёт C4 (Концовка 2)
			local timer = text(hud, "EscapeTimerLabel", "45.0", UDim2.new(0.5, -110, 0, 26), UDim2.new(0, 220, 0, 64), 58, rgb(230, 40, 30), Enum.Font.Oswald, { TextXAlignment = CENTER })
			timer.Visible = false
			attrs(timer, { Duration = 45, Format = "%.1f" })
			stroke(timer, C.Black, 2).ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual

			-- старая бумажная карта (открывается только если команда нашла карту)
			local mapOverlay = make("Frame", { Name = "OldMapOverlay", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(0.72, 0.84), BackgroundColor3 = C.PaperOld, BorderSizePixel = 0, Rotation = -1.5, Visible = false, ZIndex = 20 }, hud)
			make("UIAspectRatioConstraint", { AspectRatio = 1.42 }, mapOverlay)
			stroke(mapOverlay, rgb(96, 70, 40), 3)
			attrs(mapOverlay, { RequiresMap = true, ToggleKey = "M", TeamHasMap = false })
			tag(mapOverlay, "OldMapOverlay")
			make("UIGradient", { Rotation = 35, Color = ColorSequence.new(rgb(255, 255, 255), rgb(206, 186, 150)) }, mapOverlay)
			for i, e in ipairs({ { 0, 0, 1, 0.05 }, { 0, 0.95, 1, 0.05 }, { 0, 0, 0.035, 1 }, { 0.965, 0, 0.035, 1 } }) do
				panel(mapOverlay, "EdgeBurn_" .. i, UDim2.fromScale(e[1], e[2]), UDim2.fromScale(e[3], e[4]), rgb(90, 62, 34), 0.72)
			end
			local sheet = panel(mapOverlay, "Sheet", UDim2.fromScale(0.04, 0.06), UDim2.fromScale(0.92, 0.86), C.PaperOld, 1)
			drawTunnelMap(sheet)
			text(mapOverlay, "CloseHint", "[M] закрыть карту", UDim2.fromScale(0.36, 0.93), UDim2.fromScale(0.28, 0.05), 14, INK, Enum.Font.SpecialElite, { TextXAlignment = CENTER })

			-- выбор значка метки
			local wheel = make("Frame", { Name = "WallMarkWheel", AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -132), Size = UDim2.new(0, 352, 0, 118), BackgroundColor3 = UI_DARK, BackgroundTransparency = 0.25, BorderSizePixel = 0, Visible = false, ZIndex = 15 }, hud)
			stroke(wheel, UI_LINE, 1)
			attrs(wheel, { ToggleKey = "G", Selected = "Arrow" })
			text(wheel, "Title", "МЕТКА НА СТЕНЕ", UDim2.new(0, 10, 0, 4), UDim2.new(0, 180, 0, 16), 12, C.Khaki, Enum.Font.RobotoMono)
			text(wheel, "Counter", "МЕТОК: 12/12", UDim2.new(1, -130, 0, 4), UDim2.new(0, 120, 0, 16), 12, C.Khaki, Enum.Font.RobotoMono, { TextXAlignment = Enum.TextXAlignment.Right })
			local buttons = panel(wheel, "Buttons", UDim2.new(0, 10, 0, 26), UDim2.new(1, -20, 0, 84), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 8), SortOrder = Enum.SortOrder.LayoutOrder }, buttons)
			for i, m in ipairs({ { "Arrow", "➔", "Стрелка" }, { "Cross", "✖", "Опасность" }, { "Skull", "☠", "Череп" }, { "Safe", "✔", "Проверено" } }) do
				local b = make("TextButton", { Name = "Mark_" .. m[1], Size = UDim2.new(0, 77, 1, 0), LayoutOrder = i, BackgroundColor3 = i == 1 and C.Olive or rgb(40, 42, 32), BorderSizePixel = 0, Text = m[2], TextColor3 = C.Paper, TextSize = 34, Font = Enum.Font.PermanentMarker }, buttons)
				stroke(b, UI_LINE, 1)
				attrs(b, { MarkType = m[1], Hotkey = i })
				text(b, "Caption", m[3], UDim2.new(0, 0, 1, -17), UDim2.new(1, 0, 0, 14), 10, C.Khaki, Enum.Font.RobotoMono, { TextXAlignment = CENTER, TextWrapped = false })
				text(b, "HotkeyLabel", tostring(i), UDim2.new(0, 5, 0, 2), UDim2.new(0, 14, 0, 14), 11, C.Khaki, Enum.Font.RobotoMono)
			end

			-- экран скримеров и вспышек
			local scare = make("Frame", { Name = "JumpscareOverlay", Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.Black, BackgroundTransparency = 0, BorderSizePixel = 0, Visible = false, ZIndex = 50 }, hud)
			attrs(scare, { ScareCount = 5, DefaultDuration = 1.2 })
			tag(scare, "JumpscareOverlay")
			make("ImageLabel", { Name = "ScareImage", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Image = "", ScaleType = Enum.ScaleType.Crop, ZIndex = 51 }, scare)
			make("ImageLabel", { Name = "StaticNoise", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Image = "", ImageTransparency = 0.7, ScaleType = Enum.ScaleType.Tile, ZIndex = 52 }, scare)
			make("Frame", { Name = "FlashWhite", Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.White, BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 53 }, scare)
			make("Frame", { Name = "FlashRed", Size = UDim2.fromScale(1, 1), BackgroundColor3 = rgb(200, 20, 16), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 54 }, scare)
			text(scare, "Placeholder", "[ SCARE IMAGE 1–5 ]", UDim2.fromScale(0.3, 0.44), UDim2.fromScale(0.4, 0.12), 34, rgb(200, 30, 24), Enum.Font.Creepster, { TextXAlignment = CENTER, ZIndex = 55 })
		end

		-- 16.2 LobbyUI ----------------------------------------------------------------
		do
			local lobby = make("ScreenGui", { Name = "LobbyUI", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 20, ZIndexBehavior = Enum.ZIndexBehavior.Sibling }, StarterGui)
			tag(lobby, "HorrorGui")
			attrs(lobby, { MaxPlayers = 4, Mode = "Friends" })
			local main = make("Frame", { Name = "MainPanel", AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 32, 0.5, 0), Size = UDim2.new(0, 380, 0, 486), BackgroundColor3 = UI_DARK, BackgroundTransparency = 0.12, BorderSizePixel = 0 }, lobby)
			stroke(main, UI_LINE, 1)
			text(main, "Title", "TUNNEL RATS", UDim2.new(0, 20, 0, 14), UDim2.new(1, -40, 0, 38), 34, C.Paper, Enum.Font.SpecialElite)
			text(main, "Subtitle", "КУТИ, 1967 — КООПЕРАТИВ ДО 4 ИГРОКОВ", UDim2.new(0, 20, 0, 54), UDim2.new(1, -40, 0, 16), 12, C.Khaki, Enum.Font.RobotoMono)
			panel(main, "Divider", UDim2.new(0, 20, 0, 78), UDim2.new(1, -40, 0, 1), UI_LINE, 0.3)

			local list = panel(main, "PlayerList", UDim2.new(0, 20, 0, 90), UDim2.new(1, -40, 0, 196), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Vertical, Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }, list)
			for i = 1, 4 do
				local slot = make("Frame", { Name = "PlayerSlot_" .. i, Size = UDim2.new(1, 0, 0, 44), LayoutOrder = i, BackgroundColor3 = rgb(34, 36, 28), BackgroundTransparency = 0.2, BorderSizePixel = 0 }, list)
				attrs(slot, { SlotIndex = i, UserId = 0, Ready = false })
				text(slot, "Index", tostring(i), UDim2.new(0, 10, 0, 0), UDim2.new(0, 24, 1, 0), 24, C.Yellow, Enum.Font.Oswald)
				text(slot, "NameLabel", i == 1 and "Вы" or "Ожидание игрока…", UDim2.new(0, 42, 0, 0), UDim2.new(1, -150, 1, 0), 16, i == 1 and C.Paper or C.Khaki)
				text(slot, "ReadyLabel", "НЕ ГОТОВ", UDim2.new(1, -104, 0, 0), UDim2.new(0, 96, 1, 0), 12, rgb(190, 80, 60), Enum.Font.RobotoMono, { TextXAlignment = Enum.TextXAlignment.Right })
			end

			text(main, "ModeCaption", "РЕЖИМ ИГРЫ", UDim2.new(0, 20, 0, 296), UDim2.new(1, -40, 0, 14), 12, C.Khaki, Enum.Font.RobotoMono)
			local mode = panel(main, "ModeToggle", UDim2.new(0, 20, 0, 314), UDim2.new(1, -40, 0, 38), UI_DARK, 1)
			attrs(mode, { Selected = "Friends" })
			button(mode, "FriendsButton", "ДРУЗЬЯ", UDim2.fromScale(0, 0), UDim2.new(0.5, -4, 1, 0), C.Olive, 16)
			button(mode, "PublicButton", "ПУБЛИЧНЫЙ", UDim2.new(0.5, 4, 0, 0), UDim2.new(0.5, -4, 1, 0), rgb(40, 42, 32), 16)
			local ready = button(main, "ReadyButton", "ГОТОВ", UDim2.new(0, 20, 0, 366), UDim2.new(1, -40, 0, 52), rgb(64, 110, 54), 26)
			attrs(ready, { Ready = false })
			text(main, "StatusLabel", "Игроков: 1/4 — ждём готовности", UDim2.new(0, 20, 0, 428), UDim2.new(1, -40, 0, 18), 14, C.Paper)
			text(main, "EndingsLabel", "Открыто концовок: 0/5", UDim2.new(0, 20, 0, 452), UDim2.new(1, -40, 0, 18), 14, C.Yellow)
		end

		-- 16.3 EndingScreenUI -----------------------------------------------------------
		do
			local ending = make("ScreenGui", { Name = "EndingScreenUI", Enabled = false, ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 100, ZIndexBehavior = Enum.ZIndexBehavior.Sibling }, StarterGui)
			tag(ending, "HorrorGui")
			local bg = panel(ending, "Background", UDim2.fromScale(0, 0), UDim2.fromScale(1, 1), rgb(6, 6, 5), 0.04)
			text(bg, "EndingIndexLabel", "КОНЦОВКА 1 / 5", UDim2.fromScale(0.2, 0.2), UDim2.fromScale(0.6, 0.04), 18, C.Khaki, Enum.Font.RobotoMono, { TextXAlignment = CENTER })
			text(bg, "EndingTitle", "ЭВАКУАЦИЯ", UDim2.fromScale(0.1, 0.25), UDim2.fromScale(0.8, 0.13), 68, C.Paper, Enum.Font.SpecialElite, { TextXAlignment = CENTER })
			panel(bg, "Divider", UDim2.fromScale(0.35, 0.4), UDim2.new(0.3, 0, 0, 1), UI_LINE, 0.2)
			text(bg, "EndingDescription", "Вы нашли документы, выбрались через настоящий выход и дождались вертолёта. Все выжившие улетают вместе.", UDim2.fromScale(0.25, 0.43), UDim2.fromScale(0.5, 0.14), 20, C.Paper, Enum.Font.SpecialElite, { TextXAlignment = CENTER })
			local stats = panel(bg, "StatsFrame", UDim2.fromScale(0.3, 0.59), UDim2.fromScale(0.4, 0.05), UI_DARK, 1)
			make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 18), SortOrder = Enum.SortOrder.LayoutOrder, HorizontalAlignment = Enum.HorizontalAlignment.Center }, stats)
			for i, s in ipairs({ { "Survivors", "Выжило: 0/4" }, { "Time", "Время: 00:00" }, { "Marks", "Меток: 0" } }) do
				text(stats, "Stat_" .. s[1], s[2], UDim2.new(0, 0, 0, 0), UDim2.new(0, 150, 1, 0), 15, C.Khaki, Enum.Font.RobotoMono, { LayoutOrder = i, TextXAlignment = CENTER })
			end
			local badge = panel(bg, "BadgeNotice", UDim2.new(0.5, -150, 0.67, 0), UDim2.new(0, 300, 0, 52), rgb(34, 36, 28), 0.2)
			stroke(badge, C.Yellow, 1)
			badge.Visible = false
			attrs(badge, { BadgeId = 0, AwardOnShow = true })
			tag(badge, "BadgePlaceholder")
			make("ImageLabel", { Name = "BadgeIcon", Position = UDim2.new(0, 6, 0, 6), Size = UDim2.new(0, 40, 0, 40), BackgroundColor3 = C.Yellow, BackgroundTransparency = 0.6, BorderSizePixel = 0, Image = "" }, badge)
			text(badge, "BadgeLabel", "Значок получен: Эвакуация", UDim2.new(0, 56, 0, 0), UDim2.new(1, -62, 1, 0), 15, C.Yellow)
			local back = button(bg, "ReturnToLobbyButton", "ВЕРНУТЬСЯ В ЛОББИ", UDim2.new(0.5, -150, 0.77, 0), UDim2.new(0, 300, 0, 50), C.Olive, 20)
			attrs(back, { Action = "ReturnToLobby" })
			text(bg, "ProgressLabel", "Открыто концовок: 1/5", UDim2.fromScale(0.3, 0.86), UDim2.fromScale(0.4, 0.04), 15, C.Yellow, Enum.Font.RobotoMono, { TextXAlignment = CENTER })

			-- данные 5 концовок для клиентского скрипта экрана
			local data = folder("EndingsData", ending)
			local ENDINGS = {
				{ "Extraction", "Эвакуация", "Вы нашли документы, выбрались через настоящий выход и дождались вертолёта. Все выжившие улетают вместе." },
				{ "BuryTheTunnels", "Похоронить туннели", "C4 заложен на несущей опоре. 45 секунд — и туннели Кути перестали существовать." },
				{ "BreakTheCurse", "Снять проклятие", "Три записки ритуала привели к алтарю. Выстрел в проклятое сердце — и тварь исчезла навсегда." },
				{ "Betrayal", "Предательство", "Ты улетел немедленно. Напарники остались внизу, и рация ещё долго хрипела их голосами." },
				{ "FalseExit", "Ложный выход", "Свет в конце туннеля оказался приманкой. Наверху вас уже ждали." },
			}
			for i, e in ipairs(ENDINGS) do
				local cfg = make("Configuration", { Name = "Ending_" .. i }, data)
				attrs(cfg, { EndingId = i, Key = e[1], Title = e[2], Description = e[3], BadgeId = 0 })
				tag(cfg, "EndingData")
			end
		end
	end

	---------------------------------------------------------------------------
	-- 17. ФИНАЛ: метка сборки, точка отмены, отчёт
	---------------------------------------------------------------------------
	attrs(Workspace, { HorrorTemplateVersion = "1.0", HorrorTemplateBuilt = true })
	ChangeHistoryService:SetWaypoint("BuildTunnelHorrorTemplate")
	print(string.format("[%s] готово: %d instances, %d parts, %d welds, %d tags", BUILD_NAME, STATS.instances, STATS.parts, STATS.welds, STATS.tags))
	print("[" .. BUILD_NAME .. "] Ctrl+Z отменяет сборку целиком. Дальше — см. манифест передачи.")
end
