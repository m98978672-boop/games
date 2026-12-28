--!strict
-- Shared, server-validated settings and localization for Tunnel Rats.
-- This module is replicated to clients; it contains no executable game logic.
local Shared = {}

export type LanguageCode = "en" | "ru" | "es" | "fr" | "de" | "pt"
export type Quality = "Low" | "Medium" | "High"

export type Settings = {
	Language: LanguageCode,
	MasterVolume: number,
	AmbienceVolume: number,
	SFXVolume: number,
	EnemyVolume: number,
	UIScale: number,
	FieldOfView: number,
	MouseSensitivity: number,
	InvertY: boolean,
	FogEnabled: boolean,
	FogStart: number,
	FogEnd: number,
	AmbientBrightness: number,
	ColorSaturation: number,
	ColorContrast: number,
	CameraShake: number,
	Subtitles: boolean,
	Crosshair: boolean,
	KeyHints: boolean,
	Shadows: boolean,
	Quality: Quality,
}

Shared.VERSION = "1.1.0"
Shared.LANGUAGES = {
	{ Code = "en", Name = "English", Native = "English" },
	{ Code = "ru", Name = "Russian", Native = "Русский" },
	{ Code = "es", Name = "Spanish", Native = "Español" },
	{ Code = "fr", Name = "French", Native = "Français" },
	{ Code = "de", Name = "German", Native = "Deutsch" },
	{ Code = "pt", Name = "Portuguese", Native = "Português" },
}

Shared.DEFAULTS = {
	Language = "en",
	MasterVolume = 0.8,
	AmbienceVolume = 0.65,
	SFXVolume = 0.85,
	EnemyVolume = 0.8,
	UIScale = 1,
	FieldOfView = 70,
	MouseSensitivity = 1,
	InvertY = false,
	FogEnabled = true,
	FogStart = 8,
	FogEnd = 110,
	AmbientBrightness = 0.55,
	ColorSaturation = 0.62,
	ColorContrast = 1.22,
	CameraShake = 0.5,
	Subtitles = true,
	Crosshair = true,
	KeyHints = true,
	Shadows = true,
	Quality = "Medium",
}

-- Every remote value is checked against these limits before it is cached or saved.
Shared.LIMITS = {
	MasterVolume = { 0, 1 },
	AmbienceVolume = { 0, 1 },
	SFXVolume = { 0, 1 },
	EnemyVolume = { 0, 1 },
	UIScale = { 0.75, 1.5 },
	FieldOfView = { 45, 100 },
	MouseSensitivity = { 0.1, 5 },
	FogStart = { 0, 80 },
	FogEnd = { 20, 250 },
	AmbientBrightness = { 0, 2 },
	ColorSaturation = { 0, 1 },
	ColorContrast = { 0.5, 2 },
	CameraShake = { 0, 1 },
}

Shared.SETTING_ORDER = {
	"MasterVolume", "AmbienceVolume", "SFXVolume", "EnemyVolume",
	"UIScale", "FieldOfView", "MouseSensitivity", "InvertY",
	"FogEnabled", "FogStart", "FogEnd", "AmbientBrightness",
	"ColorSaturation", "ColorContrast", "CameraShake", "Subtitles",
	"Crosshair", "KeyHints", "Shadows", "Quality",
}

local languageIndex: { [string]: number } = {}
for index, language in ipairs(Shared.LANGUAGES) do
	languageIndex[language.Code] = index
end

local function finiteNumber(value: any): boolean
	return type(value) == "number" and value == value and value ~= math.huge and value ~= -math.huge
end

function Shared.IsLanguage(value: any): boolean
	return type(value) == "string" and languageIndex[value] ~= nil
end

function Shared.SanitizeSettings(input: any, base: any): Settings
	local source: any = if type(base) == "table" then base else Shared.DEFAULTS
	local incoming: any = if type(input) == "table" then input else {}
	local result: any = {}
	for key, defaultValue in pairs(Shared.DEFAULTS) do
		local fallback: any = source[key]
		if fallback == nil then
			fallback = defaultValue
		end
		local value: any = if incoming[key] ~= nil then incoming[key] else fallback
		if key == "Language" then
			result[key] = if Shared.IsLanguage(value) then value else "en"
		elseif key == "Quality" then
			result[key] = if value == "Low" or value == "Medium" or value == "High" then value else "Medium"
		elseif type(defaultValue) == "boolean" then
			result[key] = if type(value) == "boolean" then value else fallback
		elseif Shared.LIMITS[key] ~= nil then
			local limits = Shared.LIMITS[key]
			result[key] = if finiteNumber(value) then math.clamp(value, limits[1], limits[2]) else fallback
		else
			result[key] = defaultValue
		end
	end
	-- FogEnd must remain in front of the camera, even for a malformed remote payload.
	if result.FogEnd < result.FogStart + 10 then
		result.FogEnd = math.min(250, result.FogStart + 10)
	end
	return result :: Settings
end

-- Rows are ordered as en, ru, es, fr, de, pt. Keeping rows compact makes the
-- dictionary practical to audit and avoids divergent per-screen translations.
local TRANSLATIONS: { [string]: { string } } = {
	settings = { "Settings", "Настройки", "Ajustes", "Paramètres", "Einstellungen", "Configurações" },
	settingsTitle = { "TUNNEL RATS — SETTINGS", "TUNNEL RATS — НАСТРОЙКИ", "TUNNEL RATS — AJUSTES", "TUNNEL RATS — PARAMÈTRES", "TUNNEL RATS — EINSTELLUNGEN", "TUNNEL RATS — CONFIGURAÇÕES" },
	language = { "Language", "Язык", "Idioma", "Langue", "Sprache", "Idioma" },
	chooseLanguage = { "Choose your language", "Выберите язык", "Elige tu idioma", "Choisissez votre langue", "Wähle deine Sprache", "Escolha seu idioma" },
	firstEntry = { "Select a language to begin. You can change it later with P.", "Выберите язык для начала. Позже его можно изменить клавишей P.", "Selecciona un idioma para comenzar. Puedes cambiarlo después con P.", "Choisissez une langue pour commencer. Vous pourrez la changer plus tard avec P.", "Wähle eine Sprache zum Starten. Du kannst sie später mit P ändern.", "Escolha um idioma para começar. Você pode mudá-lo depois com P." },
	close = { "Close", "Закрыть", "Cerrar", "Fermer", "Schließen", "Fechar" },
	save = { "Save", "Сохранить", "Guardar", "Enregistrer", "Speichern", "Salvar" },
	defaults = { "Defaults", "По умолчанию", "Predeterminados", "Défaut", "Standard", "Padrões" },
	saved = { "Settings saved", "Настройки сохранены", "Ajustes guardados", "Paramètres enregistrés", "Einstellungen gespeichert", "Configurações salvas" },
	masterVolume = { "Master volume", "Общая громкость", "Volumen general", "Volume général", "Gesamtlautstärke", "Volume geral" },
	ambienceVolume = { "Ambience", "Атмосфера", "Ambiente", "Ambiance", "Atmosphäre", "Ambiente" },
	sfxVolume = { "Effects", "Эффекты", "Efectos", "Effets", "Effekte", "Efeitos" },
	enemyVolume = { "Enemies", "Враги", "Enemigos", "Ennemis", "Gegner", "Inimigos" },
	uiScale = { "UI text scale", "Масштаб текста UI", "Escala de texto de la UI", "Échelle du texte de l’interface", "UI-Textskalierung", "Escala do texto da interface" },
	fieldOfView = { "Field of view", "Угол обзора", "Campo de visión", "Champ de vision", "Sichtfeld", "Campo de visão" },
	mouseSensitivity = { "Mouse sensitivity", "Чувствительность мыши", "Sensibilidad del ratón", "Sensibilité de la souris", "Mausempfindlichkeit", "Sensibilidade do mouse" },
	invertY = { "Invert vertical look", "Инвертировать вертикальный обзор", "Invertir la vista vertical", "Inverser le regard vertical", "Vertikale Blickrichtung umkehren", "Inverter visão vertical" },
	fogEnabled = { "Dense tunnel fog", "Плотный туман в туннелях", "Niebla densa en túneles", "Brouillard dense dans les tunnels", "Dichter Tunnelnebel", "Neblina densa nos túneis" },
	fogStart = { "Fog start", "Начало тумана", "Inicio de niebla", "Début du brouillard", "Nebelanfang", "Início da névoa" },
	fogEnd = { "Fog end", "Конец тумана", "Fin de niebla", "Fin du brouillard", "Nebelende", "Fim da névoa" },
	ambientBrightness = { "Ambient brightness", "Яркость ambient", "Brillo ambiental", "Luminosité ambiante", "Umgebungshelligkeit", "Brilho ambiental" },
	colorSaturation = { "Color saturation", "Насыщенность цвета", "Saturación de color", "Saturation des couleurs", "Farbsättigung", "Saturação das cores" },
	colorContrast = { "Color contrast", "Контраст цвета", "Contraste de color", "Contraste des couleurs", "Farbkontrast", "Contraste das cores" },
	cameraShake = { "Camera shake / scares", "Тряска камеры и скримеры", "Sacudida de cámara y sustos", "Secousse de caméra et frayeurs", "Kameraverwacklung und Schreckmomente", "Tremor da câmera e sustos" },
	subtitles = { "Subtitles", "Субтитры", "Subtítulos", "Sous-titres", "Untertitel", "Legendas" },
	crosshair = { "Crosshair", "Прицел", "Mira", "Réticule", "Fadenkreuz", "Mira" },
	keyHints = { "Key hints", "Подсказки клавиш", "Pistas de teclas", "Indices des touches", "Tastenhinweise", "Dicas de teclas" },
	shadows = { "Shadows", "Тени", "Sombras", "Ombres", "Schatten", "Sombras" },
	quality = { "Graphics quality", "Качество графики", "Calidad gráfica", "Qualité graphique", "Grafikqualität", "Qualidade gráfica" },
	low = { "Low", "Низкое", "Baja", "Faible", "Niedrig", "Baixa" },
	medium = { "Medium", "Среднее", "Media", "Moyen", "Mittel", "Média" },
	high = { "High", "Высокое", "Alta", "Élevée", "Hoch", "Alta" },
	masterVolumeHelp = { "Adjusts all game audio together.", "Регулирует общий звук игры.", "Ajusta todo el audio del juego.", "Ajuste tout le son du jeu.", "Stellt die gesamte Spiellautstärke ein.", "Ajusta todo o som do jogo." },
	ambienceVolumeHelp = { "Controls tunnel ambience and water sounds.", "Управляет звуками туннелей и воды.", "Controla el ambiente de túneles y el agua.", "Contrôle l’ambiance des tunnels et de l’eau.", "Steuert Tunnelatmosphäre und Wassgeräusche.", "Controla o ambiente dos túneis e da água." },
	sfxVolumeHelp = { "Controls weapons, tools, traps and interactions.", "Управляет звуками оружия, инструментов, ловушек и взаимодействий.", "Controla armas, herramientas, trampas e interacciones.", "Contrôle les armes, outils, pièges et interactions.", "Steuert Waffen, Werkzeuge, Fallen und Interaktionen.", "Controla armas, ferramentas, armadilhas e interações." },
	enemyVolumeHelp = { "Controls monster, jumpscare and enemy audio.", "Управляет звуками монстров, скримеров и врагов.", "Controla el audio de monstros, sustos y enemigos.", "Contrôle le son des monstres, frayeurs et ennemis.", "Steuert Monster-, Schreck- und Gegnergeräusche.", "Controla o som de monstros, sustos e inimigos." },
	uiScaleHelp = { "Scales interface text without changing gameplay.", "Меняет размер текста интерфейса, не влияя на игровой процесс.", "Escala el texto de la interfaz sin cambiar el juego.", "Change la taille du texte de l’interface sans modifier le jeu.", "Skaliert UI-Text ohne Einfluss auf das Spiel.", "Dimensiona o texto da interface sem alterar o jogo." },
	fieldOfViewHelp = { "Changes how much of the scene is visible.", "Меняет часть сцены, видимую на экране.", "Cambia cuánta escena ves.", "Change la quantité de scène visible.", "Ändert den sichtbaren Ausschnitt der Szene.", "Altera quanta cena você vê." },
	mouseSensitivityHelp = { "Changes camera turning speed; use −/+ or type a value.", "Меняет скорость поворота камеры; используйте −/+ или введите значение.", "Cambia la velocidad de giro; usa −/+ o escribe un valor.", "Change la vitesse de rotation ; utilisez −/+ ou saisissez une valeur.", "Ändert die Drehgeschwindigkeit; nutze −/+ oder gib einen Wert ein.", "Altera a velocidade de giro; use −/+ ou digite um valor." },
	invertYHelp = { "Switches vertical mouse look direction on or off.", "Включает или отключает инверсию вертикального обзора мышью.", "Activa o desactiva la vista vertical invertida.", "Active ou désactive l’inversion verticale de la souris.", "Schaltet die vertikale Mausumkehr ein oder aus.", "Ativa ou desativa a inversão vertical do mouse." },
	fogEnabledHelp = { "Turns dense tunnel fog on or off.", "Включает или отключает плотный туман в туннелях.", "Activa o desactiva la niebla densa de los túneles.", "Active ou désactive le brouillard dense des tunnels.", "Schaltet dichten Tunnelnebel ein oder aus.", "Ativa ou desativa a névoa densa dos túneis." },
	fogStartHelp = { "Sets where distance fog begins.", "Задаёт начало тумана на расстоянии.", "Define dónde comienza la niebla a distancia.", "Définit le début du brouillard de distance.", "Legt den Beginn des Nebels in der Ferne fest.", "Define onde começa a névoa de distância." },
	fogEndHelp = { "Sets where distance fog ends.", "Задаёт конец тумана на расстоянии.", "Define dónde termina la niebla a distancia.", "Définit la fin du brouillard de distance.", "Legt das Ende des Nebels in der Ferne fest.", "Define onde termina a névoa de distância." },
	ambientBrightnessHelp = { "Changes overall scene brightness.", "Меняет общую яркость сцены.", "Cambia el brillo general de la escena.", "Change la luminosité générale de la scène.", "Ändert die allgemeine Helligkeit der Szene.", "Altera o brilho geral da cena." },
	colorSaturationHelp = { "Changes color intensity from dull to vivid.", "Меняет насыщенность цвета от тусклой до яркой.", "Cambia la intensidad del color, de apagado a vivo.", "Change l’intensité des couleurs, du terne au vif.", "Ändert die Farbsättigung von matter bis leuchtend.", "Altera a intensidade das cores, de apagada a viva." },
	colorContrastHelp = { "Changes the difference between light and dark.", "Меняет разницу между светлыми и тёмными участками.", "Cambia la diferencia entre zonas claras y oscuras.", "Change le contraste entre zones claires et sombres.", "Ändert den Kontrast zwischen hellen und dunklen Bereichen.", "Altera o contraste entre áreas claras e escuras." },
	cameraShakeHelp = { "Controls camera shake during scares and hits.", "Управляет тряской камеры при скримерах и попаданиях.", "Controla la sacudida de cámara durante sustos y golpes.", "Contrôle la secousse de la caméra pendant les frayeurs et les coups.", "Steuert Kameraverwacklung bei Schreckmomenten und Treffern.", "Controla o tremor da câmera durante sustos e impactos." },
	subtitlesHelp = { "Shows or hides spoken dialogue subtitles.", "Показывает или скрывает субтитры к речи.", "Muestra u oculta los subtítulos del diálogo.", "Affiche ou masque les sous-titres des dialogues.", "Zeigt oder verbirgt Untertitel für Sprechdialoge.", "Mostra ou oculta as legendas dos dialogues." },
	crosshairHelp = { "Shows or hides the center aiming dot.", "Показывает или скрывает центральную точку прицела.", "Muestra u oculta el punto central de puntería.", "Affiche ou masque le point central de visée.", "Zeigt oder verbirgt den zentralen Zielpunkt.", "Mostra ou oculta o ponto central de mira." },
	keyHintsHelp = { "Shows or hides keyboard control hints.", "Показывает или скрывает подсказки клавиш управления.", "Muestra u oculta las pistas de teclas de control.", "Affiche ou masque les indices des touches de contrôle.", "Zeigt oder verbirgt Tastaturhinweise.", "Mostra ou oculta as dicas de teclas de controle." },
	shadowsHelp = { "Turns dynamic shadows on or off.", "Включает или отключает динамические тени.", "Activa o desactiva las sombras dinámicas.", "Active ou désactive les ombres dynamiques.", "Schaltet dynamische Schatten ein oder aus.", "Ativa ou desativa as sombras dynamics." },
	qualityHelp = { "Low favors performance; High adds blur and depth of field.", "Низкое качество экономит ресурсы; высокое добавляет blur и глубину резкости.", "Baja prioriza el rendimiento; Alta añade desenfoque y profundidad de campo.", "Faible privilégie les performances ; Élevée ajoute flou et profondeur de champ.", "Niedrig spart Leistung; Hoch fügt Unschärfe und Tiefenschärfe hinzu.", "Baixa prioriza o desempenho; Alta adiciona desfoque e profundidad de campo." },
	settingsHelp = { "Opens settings. Press P to toggle this panel.", "Открывает настройки. Нажмите P, чтобы открыть или закрыть панель.", "Abre los ajustes. Pulsa P para mostrar u ocultar este panel.", "Ouvre les paramètres. Appuyez sur P pour afficher ou masquer ce panneau.", "Öffnet die Einstellungen. Drücke P zum Ein- oder Ausblenden.", "Abre as configurações. Pressione P para mostrar ou ocultar este painel." },
	settingsFooterHelp = { "Save stores your profile; Defaults restores defaults; Language changes UI text; Close returns to the menu.", "Сохранить сохраняет профиль; По умолчанию восстанавливает значения; Язык меняет текст интерфейса; Закрыть возвращает в меню.", "Guardar guarda tu perfil; Predeterminados restaura valores; Idioma cambia el texto; Cerrar vuelve al menú.", "Enregistrer enregistre votre profil ; Défaut restaure les valeurs ; Langue change le texte ; Fermer retourne au menu.", "Speichern speichert dein Profil; Standard stellt Werte wieder her; Sprache ändert UI-Text; Schließen kehrt zum Menü zurück.", "Salvar guarda seu perfil; Padrões restaura valores; Idioma altera o texto; Fechar volta ao menu." },
	lobbyControlsHelp = { "Lobby: move the mouse to look; the cursor stays free for buttons. Playing: mouse or finger look, center dot. Q: unequip. C: prone. P: settings.", "Lobby: двигайте мышь для поворота, курсор свободен для кнопок. В игре: мышь или палец, центральная точка. Q: убрать предмет. C: ползти. P: настройки.", "Lobby: mueva el ratón; el cursor queda libre para los botones. En partida: ratón o dedo, punto central. Q: soltar objeto. C: gateo. P: ajustes.", "Lobby : déplacez la souris ; le curseur reste libre. En jeu : souris ou doigt, point central. Q : retirer l'objet. C : ramper. P : paramètres.", "Lobby: Maus zum Drehen, Cursor für Buttons frei. Im Spiel: Maus oder Finger, zentraler Punkt. Q: Gegenstand ablegen. C: Kriechen. P: Einstellungen.", "Lobby: mova o mouse; o cursor fica livre para os botões. Na partida: mouse ou dedo, ponto central. Q: soltar item. C: rastejar. P: configurações." },
	on = { "On", "Вкл", "Activado", "Activé", "An", "Ligado" },
	off = { "Off", "Выкл", "Desactivado", "Désactivé", "Aus", "Desligado" },
	notReady = { "NOT READY", "НЕ ГОТОВ", "NO LISTO", "PAS PRÊT", "NICHT BEREIT", "NÃO PRONTO" },
	waitingPlayer = { "Waiting for player…", "Ожидание игрока…", "Esperando jugador…", "En attente d’un joueur…", "Warte auf Spieler…", "Aguardando jogador…" },
	gameMode = { "GAME MODE", "РЕЖИМ ИГРЫ", "MODO DE JUEGO", "MODE DE JEU", "SPIELMODUS", "MODO DE JOGO" },
	hq = { "HQ", "ШТАБ", "CUARTEL", "QG", "STABSQUARTIER", "QUARTEL" },
	storage = { "STORAGE", "СКЛАД", "ALMACÉN", "DÉPÔT", "LAGER", "DEPÓSITO" },
	medbay = { "MEDBAY", "ЛАЗАРЕТ", "ENFERMERÍA", "INFIRMERIE", "SANITÄT", "ENFERARIA" },
	support = { "SUPPORT", "ОПОРА", "SOPORTE", "SOUTIEN", "STÜTZE", "APOIO" },
	water = { "~ WATER ~", "~ ВОДА ~", "~ AGUA ~", "~ EAU ~", "~ WASSER ~", "~ ÁGUA ~" },
	youAreHere = { "● YOU ARE HERE", "● ВЫ ЗДЕСЬ", "● ESTÁS AQUÍ", "● VOUS ÊTES ICI", "● DU BIST HIER", "● VOCÊ ESTÁ AQUI" },
	exit = { "EXIT ✔", "ВЫХОД ✔", "SALIDA ✔", "SORTIE ✔", "AUSGANG ✔", "SAÍDA ✔" },
	trap = { "✖ TRAP", "✖ ЛОВУШКА", "✖ TRAMPA", "✖ PIÈGE", "✖ FALLE", "✖ ARMADILHA" },
	missionTitle = { "MISSION\nCU CHI — 1967", "ВЫЛАЗКА\nКУТИ — 1967", "MISIÓN\nCU CHI — 1967", "MISSION\nCU CHI — 1967", "MISSION\nCU CHI — 1967", "MISSÃO\nCU CHI — 1967" },
	withFriends = { "WITH FRIENDS", "С ДРУЗЬЯМИ", "CON AMIGOS", "AVEC DES AMIS", "MIT FREUNDEN", "COM AMIGOS" },
	public = { "PUBLIC", "ПУБЛИЧНАЯ", "PÚBLICA", "PUBLIQUE", "ÖFFENTLICH", "PÚBLICA" },
	endingsZero = { "ENDINGS FOUND: 0/5", "ОТКРЫТО КОНЦОВОК: 0/5", "FINALES: 0/5", "FINS DÉCOUVERTES : 0/5", "ENDES GEFUNDEN: 0/5", "FINAIS: 0/5" },
	endingsProgress = { "Endings found: 0/5", "Открыто концовок: 0/5", "Finales encontrados: 0/5", "Fins découvertes : 0/5", "Endes gefunden: 0/5", "Finais encontrados: 0/5" },
	cuChiSector = { "CU CHI AREA — SECTOR 4", "РАЙОН КУТИ — СЕКТОР 4", "ZONA DE CU CHI — SECTOR 4", "ZONE DE CU CHI — SECTEUR 4", "CU CHI GEBIET — SEKTOR 4", "ÁREA DE CU CHI — SETOR 4" },
	mapCaption = { "TUNNEL MAP\n(fragment; eastern part torn off)", "КАРТА ТУННЕЛЕЙ\n(фрагмент, восточная часть оторвана)", "MAPA DE TÚNELES\n(fragmento; parte oriental rota)", "CARTE DES TUNNELS\n(fragment ; partie est arrachée)", "TUNNELKARTE\n(Fragment; Ostteil abgerissen)", "MAPA DE TÚNEIS\n(fragmento; parte leste rasgada)" },
	tunnelEntrance = { "DIA DAO CU CHI\nENTRANCE ↓", "ДИА ДАО КУТИ\nВХОД ↓", "ENTRADA DIA DAO DE CU CHI\nENTRADA ↓", "ENTRÉE DIA DAO DE CU CHI\nENTRÉE ↓", "DIA-DAO- EINGANG CU CHI\nEINGANG ↓", "ENTRADA DIA DAO DE CU CHI\nENTRADA ↓" },
	c4 = { "C4", "C4", "C4", "C4", "C4", "C4" },
	dangerSupport = { "DANGER!\nthis support holds the sector", "NGUY HIEM!\nопора держит весь сектор", "¡PELIGRO!\nel soporte sostiene el sector", "DANGER !\nce support maintient le secteur", "GEFAHR!\ndie Stütze hält den Sektor", "PERIGO!\no suporte mantém o setor" },
	exitDirection = { "EXIT ↓\nLOI RA", "ВЫХОД ↓\nLOI RA", "SALIDA ↓\nLOI RA", "SORTIE ↓\nLOI RA", "AUSGANG ↓\nLOI RA", "SAÍDA ↓\nLOI RA" },
	doNotEnter = { "✖ DO NOT ENTER\nCAM VAO", "✖ НЕ ВХОДИТЬ\nCAM VAO", "✖ NO ENTRAR\nCAM VAO", "✖ NE PAS ENTRER\nCAM VAO", "✖ NICHT BETRETEN\nCAM VAO", "✖ NÃO ENTRAR\nCAM VAO" },
	ritualHint = { "THREE NOTES — THREE STRIKES. THEN SHOOT.", "ТРИ ЗАПИСКИ — ТРИ УДАРА. ЗАТЕМ СТРЕЛЯЙ.", "TRES NOTAS — TRES GOLPES. LUEGO DISPARA.", "TROIS NOTES — TROIS COUPS. PUIS TIRER.", "DREI NOTIZEN — DREI SCHLÄGE. DANN SCHIESSEN.", "TRÊS NOTAS — TRÊS GOLPES. DEPOIS ATIRE." },
	stamina = { "STAMINA", "СТАМИНА", "RESISTENCIA", "ENDURANCE", "AUSDAUER", "RESISTÊNCIA" },
	oxygen = { "OXYGEN", "КИСЛОРОД", "OXÍGENO", "OXygène", "SAUERSTOFF", "OXIGÊNIO" },
	pistol = { ".45 PISTOL", "ПИСТОЛЕТ .45", "PISTOLA .45", "PISTOLET .45", ".45 PISTOLE", "PISTOLA .45" },
	flashlight = { "FLASHLIGHT", "ФОНАРЬ", "LINTERNA", "LAMPE TORCHE", "TASCHENLAMPE", "LANTERNA" },
	crawlHint = { "[C] Crawl", "[C] Ползти", "[C] Gatear", "[C] Ramper", "[C] Kriechen", "[C] Rastejar" },
	flashlightHint = { "[F] Flashlight", "[F] Фонарь", "[F] Linterna", "[F] Lampe torche", "[F] Taschenlampe", "[F] Lanterna" },
	mapHint = { "[M] Old map", "[M] Старая карта", "[M] Mapa viejo", "[M] Vieille carte", "[M] Alte Karte", "[M] Mapa velho" },
	markHint = { "[G] Leave a wall mark", "[G] Оставить метку на стене", "[G] Dejar una marca en la pared", "[G] Laisser une marque au mur", "[G] Wandmarke setzen", "[G] Deixar marca na parede" },
	unequip = { "Unequip all [Q]", "Убрать все [Q]", "Soltar todo [Q]", "Retirer tout [Q]", "Alle ablegen [Q]", "Soltar todos [Q]" },
	objective = { "OBJECTIVE: open the hatch and descend into the tunnel", "ЦЕЛЬ: откройте люк и спуститесь в туннель", "OBJETIVO: abre la escotilla y baja al túnel", "OBJECTIF : ouvrez la trappe et descendez dans le tunnel", "AUFGABE: Öffne die Luke und steige in den Tunnel", "OBJETIVO: abra a escotilha e desça para o túnel" },
	mapSlot = { "MAP —", "КАРТА —", "MAPA —", "CARTE —", "KARTE —", "MAPA —" },
	documentsSlot = { "DOCUMENTS —", "ДОКУМЕНТЫ —", "DOCUMENTOS —", "DOCUMENTS —", "DOKUMENTE —", "DOCUMENTOS —" },
	c4Slot = { "C4 —", "C4 —", "C4 —", "C4 —", "C4 —", "C4 —" },
	notesSlot = { "NOTES 0/3", "ЗАПИСКИ 0/3", "NOTAS 0/3", "NOTES 0/3", "NOTIZEN 0/3", "NOTAS 0/3" },
	interactHint = { "[E] Interact", "[E] Взаимодействовать", "[E] Interactuar", "[E] Interagir", "[E] Interagieren", "[E] Interagir" },
	closeMapHint = { "[M] close map", "[M] закрыть карту", "[M] cerrar mapa", "[M] fermer la carte", "[M] Karte schließen", "[M] fechar mapa" },
	markTitle = { "WALL MARK", "МЕТКА НА СТЕНЕ", "MARCA EN LA PARED", "MARQUE AU MUR", "WANDMARKE", "MARCA NA PAREDE" },
	marksCounter = { "MARKS: 12/12", "МЕТОК: 12/12", "MARCAS: 12/12", "MARQUES : 12/12", "MARKEN: 12/12", "MARCAS: 12/12" },
	arrow = { "Arrow", "Стрелка", "Flecha", "Flèche", "Pfeil", "Seta" },
	danger = { "Danger", "Опасность", "Peligro", "Danger", "Gefahr", "Perigo" },
	skull = { "Skull", "Череп", "Calavera", "Crâne", "Totenkopf", "Caveira" },
	checked = { "Checked", "Проверено", "Verificado", "Vérifié", "Geprüft", "Verificado" },
	lobbySubtitle = { "CU CHI, 1967 — CO-OP FOR UP TO 4 PLAYERS", "КУТИ, 1967 — КООПЕРАТИВ ДО 4 ИГРОКОВ", "CU CHI, 1967 — CO-OP HASTA 4 JUGADORES", "CU CHI, 1967 — CO-OP JUSQU’À 4 JOUEURS", "CU CHI, 1967 — KO-OP FÜR BIS ZU 4 SPIELER", "CU CHI, 1967 — CO-OP PARA ATÉ 4 JOGADORES" },
	you = { "You", "Вы", "Tú", "Vous", "Du", "Você" },
	friends = { "FRIENDS", "ДРУЗЬЯ", "AMIGOS", "AMIS", "FREUNDE", "AMIGOS" },
	publicButton = { "PUBLIC", "ПУБЛИЧНЫЙ", "PÚBLICO", "PUBLIC", "ÖFFENTLICH", "PÚBLICO" },
	ready = { "READY", "ГОТОВ", "LISTO", "PRÊT", "BEREIT", "PRONTO" },
	playersWaiting = { "Players: 1/4 — waiting for ready", "Игроков: 1/4 — ждём готовности", "Jugadores: 1/4 — esperando readiness", "Joueurs : 1/4 — en attente", "Spieler: 1/4 — bereit warten", "Jogadores: 1/4 — aguardando" },
	endingIndex = { "ENDING 1 / 5", "КОНЦОВКА 1 / 5", "FINAL 1 / 5", "FIN 1 / 5", "ENDE 1 / 5", "FINAL 1 / 5" },
	extraction = { "EXTRACTION", "ЭВАКУАЦИЯ", "EXTRACCIÓN", "ÉVACUATION", "EVAKUIERUNG", "EXTRAÇÃO" },
	endingExtractionDescription = { "You found the documents, escaped through the real exit and waited for the helicopter. Every survivor leaves together.", "Вы нашли документы, выбрались через настоящий выход и дождались вертолёта. Все выжившие улетают вместе.", "Encontraste los documentos, escapaste por la salida real y esperaste el helicóptero. Todos los supervivientes se van juntos.", "Vous avez trouvé les documents, pris la vraie sortie et attendu l’hélicoptère. Tous les survivants partent ensemble.", "Du findest die Dokumente, entkommst durch den echten Ausgang und wartest auf den Hubschrauber. Alle Überlebenden fliegen zusammen.", "Você encontrou os documentos, escapou pela saída real e esperou o helicóptero. Todos os sobreviventes vão juntos." },
	survivors = { "Survivors: 0/4", "Выжило: 0/4", "Supervivientes: 0/4", "Survivants : 0/4", "Überlebende: 0/4", "Sobreviventes: 0/4" },
	time = { "Time: 00:00", "Время: 00:00", "Tiempo: 00:00", "Temps : 00:00", "Zeit: 00:00", "Tempo: 00:00" },
	marks = { "Marks: 0", "Меток: 0", "Marcas: 0", "Marques : 0", "Marken: 0", "Marcas: 0" },
	badge = { "Badge earned: Extraction", "Значок получен: Эвакуация", "Insignia conseguida: Extracción", "Badge obtenu : Évacuation", "Abzeichen erhalten: Evakuierung", "Insígnia conquistada: Extração" },
	returnLobby = { "RETURN TO LOBBY", "ВЕРНУТЬСЯ В ЛОББИ", "VOLVER AL LOBBY", "RETOURNER AU LOBBY", "ZURÜCK ZUR LOBBY", "VOLTAR AO LOBBY" },
	endingsOne = { "Endings found: 1/5", "Открыто концовок: 1/5", "Finales encontrados: 1/5", "Fins découvertes : 1/5", "Endes gefunden: 1/5", "Finais encontrados: 1/5" },
	role = { "ROLE", "РОЛЬ", "ROL", "RÔLE", "ROLLE", "FUNÇÃO" },
	rifleman = { "RIFLEMAN", "СТРЕЛОК", "FUSILERO", "FUSILIER", "SCHÜTZE", "FUZILEIRO" },
	medic = { "MEDIC", "САНИТАР", "MEDICO", "SANTAIRE", "SANITÄTER", "MEDICO" },
	radioOperator = { "RADIO OPERATOR", "РАДИСТ", "RADISTA", "OPÉRATEUR RADIO", "FUNKERR", "OPERADOR DE RÁDIO" },
	demolitions = { "DEMOLITIONS", "ПОДРЫВНИК", "DEMOLICIÓN", "DÉMOLITION", "SPRENGMEISTER", "DEMOLIÇÃO" },
	readyStatus = { "READY", "ГОТОВ", "LISTO", "PRÊT", "BEREIT", "PRONTO" },
	notReadyStatus = { "NOT READY", "НЕ ГОТОВ", "NO LISTO", "PAS PRÊT", "NICHT BEREIT", "NÃO PRONTO" },
	documentsRequired = { "Find the intelligence documents first.", "Сначала найдите разведданные.", "Primero encuentra los documentos de inteligencia.", "Trouvez d'abord les documents de renseignement.", "Finde zuerst die Aufklärungsdokumente.", "Encontre primeiro os documentos de inteligência." },
	rescueRequired = { "Bring a living teammate into the pit first.", "Сначала приведите живого напарника к яме.", "Trae primero a un compañero vivo a la fosa.", "Amenez d'abord un coéquipier vivant près de la fosse.", "Bringe zuerst einen lebenden Kameraden zur Grube.", "Traga primeiro um companheiro vivo para a cova." },
	teamRequired = { "Every living teammate must board the helicopter.", "Все живые напарники должны сесть в вертолёт.", "Todos los compañeros vivos deben subir al helicóptero.", "Tous les coéquipiers vivants doivent monter dans l’hélicoptère.", "Alle lebenden Kameraden müssen in den Hubschrauber.", "Todos os companheiros vivos devem embarcar no helicóptero." },
	teammatesRequired = { "A living teammate must remain below to leave immediately.", "Для немедленного отлёта живой напарник должен остаться внизу.", "Debe quedar un compañero vivo abajo para irte inmediatamente.", "Un coéquipier vivant doit rester en bas pour partir immédiatement.", "Ein lebender Kamerad muss unten bleiben, um sofort abzufliegen.", "Um sair imediatamente, um companheiro vivo deve ficar embaixo." },
	flashlightStun = { "The monster is stunned by your light.", "Свет фонаря оглушил монстра.", "Tu luz aturde al monstruo.", "Votre lumière étourdit le monstre.", "Dein Licht betäubt das Monster.", "Sua luz atordoa o monstro." },
	monsterBanished = { "The monster has vanished.", "Монстр исчез.", "El monstruo ha desaparecido.", "Le monstre a disparu.", "Das Monster ist verschwunden.", "O monstro desapareceu." },
	secretDoorBroken = { "The rotten planks give way.", "Гнилые доски поддались.", "Las tablas podridas ceden.", "Les planches pourries cèdent.", "Die faulen Bretter geben nach.", "As tábuas podres cedem." },
	teammateRescued = { "Teammate rescued.", "Напарник спасён.", "Compañero rescatado.", "Coéquipier secouru.", "Kamerad gerettet.", "Companheiro resgatado." },
	medicRequired = { "Only the medic can heal.", "Только санитар может лечить.", "Solo el médico puede curar.", "Seul le médecin peut soigner.", "Nur der Sanitäter kann heilen.", "Somente o médico pode curar." },
	emptyWeapon = { "The pistol is empty.", "Пистолет пуст.", "La pistola está vacía.", "Le pistolet est vide.", "Die Pistole ist leer.", "A pistola está vazia." },
	notesRequired = { "Three ritual notes are required.", "Нужны три записки ритуала.", "Se necesitan tres notas del ritual.", "Trois notes du rituel sont nécessaires.", "Drei Ritualnotizen sind erforderlich.", "São necessárias três notas do ritual." },
	flashlightRequired = { "Find a flashlight first.", "Сначала найдите фонарь.", "Primero encuentra una linterna.", "Trouvez d'abord une lampe torche.", "Finde zuerst eine Taschenlampe.", "Encontre primeiro uma lanterna." },
	mapRequired = { "Find the old paper map first.", "Сначала найдите старую бумажную карту.", "Primero encuentra el mapa de papel viejo.", "Trouvez d'abord la vieille carte en papier.", "Finde zuerst die alte Papierkarte.", "Encontre primeiro o mapa de papel antigo." },
	players = { "Players", "Игроки", "Jugadores", "Joueurs", "Spieler", "Jogadores" },
	crawl = { "Crawl", "Ползти", "Gatear", "Ramper", "Kriechen", "Rastejar" },
	stand = { "Stand", "Встать", "Levantarse", "Se lever", "Aufstehen", "Levantar" },
	crawling = { "CRAWLING", "ПОЛЗЁТ", "GATEANDO", "RAMPANT", "KRIECHEN", "RASTEJANDO" },
	crouching = { "CROUCHING", "ПРИСЕЛ", "AGACHADO", "ACCROUPI", "DUCKEND", "AGACHADO" },
	standing = { "STANDING", "СТОИТ", "DE PIE", "DEBOUT", "STEHEND", "DE PÉ" },
	map = { "MAP", "КАРТА", "MAPA", "CARTE", "KARTE", "MAPA" },
	documents = { "DOCUMENTS", "ДОКУМЕНТЫ", "DOCUMENTOS", "DOCUMENTS", "DOKUMENTE", "DOCUMENTOS" },
	notes = { "NOTES", "ЗАПИСКИ", "NOTAS", "NOTES", "NOTIZEN", "NOTAS" },
	objectiveHatch = { "OBJECTIVE: open the hatch and descend into the tunnel", "ЦЕЛЬ: откройте люк и спуститесь в туннель", "OBJETIVO: abre la escotilla y baja al túnel", "OBJECTIF : ouvrez la trappe et descendez", "AUFGABE: Luke öffnen und in den Tunnel", "OBJETIVO: abra a escotilha e desça" },
	objectiveNotes = { "OBJECTIVE: find the three ritual notes", "ЦЕЛЬ: найдите три записки ритуала", "OBJETIVO: encuentra las tres notas", "OBJECTIF : trouvez les trois notes", "AUFGABE: Finde die drei Notizen", "OBJETIVO: encontre as três notas" },
	objectiveEscape = { "OBJECTIVE: find the documents and reach the real exit", "ЦЕЛЬ: найдите документы и настоящий выход", "OBJETIVO: encuentra los documentos y la salida real", "OBJECTIF : trouvez les documents et la sortie réelle", "AUFGABE: Dokumente und echten Ausgang finden", "OBJETIVO: encontre os documentos e a saída real" },
	objectiveEscapeC4 = { "OBJECTIVE: escape before the C4 detonates", "ЦЕЛЬ: спасайтесь до взрыва C4", "OBJETIVO: escápate antes de la explosión", "OBJECTIF : sortez avant l'explosion", "AUFGABE: Entkommen vor der Explosion", "OBJETIVO: escape antes da explosão" },
	objectiveHelicopter = { "OBJECTIVE: reach the extraction helicopter", "ЦЕЛЬ: добритесь до вертолёта эвакуации", "OBJETIVO: llega al helicóptero", "OBJECTIF : rejoignez l'hélicoptère", "AUFGABE: Erreiche den Hubschrauber", "OBJETIVO: chegue ao helicóptero" },
	mapFound = { "Old map added to the team inventory.", "Карта добавлена в инвентарь команды.", "Mapa añadido al inventario del equipo.", "Carte ajoutée à l'inventaire de l'équipe.", "Karte zum Team-Inventar hinzugefügt.", "Mapa adicionado ao inventário da equipe." },
	documentsFound = { "Intelligence documents added to the team inventory.", "Документы добавлены в инвентарь команды.", "Documentos añadidos al inventario del equipo.", "Documents ajoutés à l'inventaire de l'équipe.", "Dokumente zum Team-Inventar hinzugefügt.", "Documentos adicionados ao inventário da equipe." },
	c4Found = { "C4 added to the team inventory.", "C4 добавлен в инвентарь команды.", "C4 añadido al inventario del equipo.", "C4 ajouté à l'inventaire de l'équipe.", "C4 zum Team-Inventar hinzugefügt.", "C4 adicionado ao inventário da equipe." },
	crawlZoneRequired = { "You must remain prone inside this crawlspace.", "В этом лазе нужно оставаться в положении лёжа.", "Debes permanecer boca abajo en este paso.", "Vous devez rester à plat dans ce passage.", "Du musst in diesem Schlupf flach liegen bleiben.", "Você deve permanecer deitado neste passage." },
	batteryEmpty = { "The flashlight battery is empty.", "Батарейка фонаря разрядилась.", "La batería de la linterna está vacía.", "La pile de la lampe est vide.", "Die Taschenlampenbatterie ist leer.", "A bateria da lanterna está vazia." },
	batteryFull = { "The flashlight battery is already full.", "Батарейка фонаря уже заряжена.", "La batería de la linterna ya está cargada.", "La pile de la lampe est déjà chargée.", "Die Taschenlampenbatterie ist bereits voll.", "A bateria da lanterna já está carregada." },
	c4Required = { "Find C4 before planting the charge.", "Сначала найдите C4.", "Encuentra C4 antes de colocar la carga.", "Trouvez le C4 avant de poser la charge.", "Finde C4 vor dem Platzieren.", "Encontre o C4 antes de plantar." },
	radioStatic = { "Radio static...", "Радиопомехи...", "Estática de radio...", "Statique radio...", "Funkrauschen...", "Estática de rádio..." },
	audioFallback = { "Template audio assets are empty; showing a visual caption fallback.", "Звуковые ассеты шаблона пусты; показываю визуальную подсказку.", "Los assets de audio de la plantilla están vacíos; muestro una señal visual.", "Les assets audio du template sont vides ; j’affiche un indice visuel.", "Die Audio-Assets der Vorlage sind leer; ich zeige einen visuellen Hinweis.", "Os assets de áudio do template estão vazios; mostrando uma indicação visual." },
	visualScareFallback = { "VISUAL CUE — AUDIO FALLBACK", "ВИЗУАЛЬНЫЙ СИГНАЛ — ЗВУКОВОЙ FALLBACK", "SEÑAL VISUAL — FALLBACK DE AUDIO", "INDICE VISUEL — FALLBACK AUDIO", "VISUELLER HINWEIS — AUDIO-FALLBACK", "INDICAÇÃO VISUAL — FALLBACK DE ÁUDIO" },
	r6PoseFallback = { "R6 motor pose", "Поза R6", "Posición R6", "Pose R6", "R6-Posen", "Pose R6" },
	badgeUnavailable = { "Badge unavailable: no BadgeId is configured in this template.", "Значок недоступен: BadgeId не задан в шаблоне.", "Insignia no disponible: no hay BadgeId en la plantilla.", "Badge indisponible : aucun BadgeId dans le template.", "Abzeichen nicht verfügbar: keine BadgeId in der Vorlage.", "Insígnia indisponível: nenhum BadgeId no template." },
	extractionRequired = { "Call extraction before leaving immediately.", "Сначала вызовите эвакуацию.", "Llama a la evacuación antes de irte.", "Appelez l'évacuation avant de partir.", "Rufe die Evakuierung vor dem sofortigen Gehen an.", "Chame a evacuação antes de salir." },
	ammoFull = { "The pistol ammo pouch is full.", "Патронная сумка пистолета полна.", "La bolsa de munición está llena.", "Le chargeur est plein.", "Das Munitionsfach ist voll.", "O carregador está cheio." },
	roleSelected = { "Role selected", "Роль выбрана", "Rol seleccionado", "Rôle sélectionné", "Rolle ausgewählt", "Função selecionada" },
	scare1 = { "The tunnel horror attacks.", "Тварь из туннеля атакует.", "El horror del túnel ataca.", "L'horreur du tunnel attaque.", "Das Tunnel-Ungeheuer attackiert.", "O horror do túnel ataca." },
	scare2 = { "A figure is standing in the dark.", "В темноте стоит силуэт.", "Una figura está de pie en la oscuridad.", "Une silhouette se tient dans l'obscurité.", "Eine Gestalt steht in der Dunkelheit.", "Uma figura está de pé na escuridão." },
	scare3 = { "Ambush!", "Засада!", "¡Emboscada!", "Embuscade !", "Hinterhalt!", "Embosca!" },
	scare4 = { "Something moves under the water.", "Что-то движется под водой.", "Algo se mueve bajo el agua.", "Quelque chose bouge sous l'eau.", "Etwas bewegt sich unter dem Wasser.", "Algo se move debaixo d'água." },
	scare5 = { "The lights are failing.", "Свет гаснет.", "Las luces fallan.", "Les lumières vacillent.", "Die Lichter gehen aus.", "As luzes estão falhando." },
	ending2Title = { "BURY THE TUNNELS", "ПОХОРОНИТЬ ТУННЕЛИ", "ENTERRAR LOS TÚNELES", "ENTERRER LES TUNNELS", "DIE TUNNELS BEERDIGEN", "ENTERRAR OS TÚNEIS" },
	ending2Description = { "C4 is planted on the load-bearing support. The tunnels of Cu Chi are gone.", "C4 заложен на несущей опоре. Туннели Кути перестали существовать.", "C4 está colocado en el soporte de carga. Los túneles de Cu Chi han desaparecido.", "Le C4 est posé sur le support porteur. Les tunnels de Cu Chi ont disparu.", "C4 ist an der tragenden Stütze platziert. Die Tunnel von Cu Chi sind verschwunden.", "O C4 foi instalado no suporte de carga. Os túneis de Cu Chi desapareceram." },
	ending3Title = { "BREAK THE CURSE", "СНЯТЬ ПРОКЛЯТИЕ", "ROMPER LA MALDICIÓN", "BRISER LA MALÉDICTION", "DEN FLUCH BRECHEN", "QUEBRAR A MALDIÇÃO" },
	ending3Description = { "The three ritual notes lead to the altar. The cursed heart is destroyed.", "Три записки ритуала привели к алтарю. Проклятое сердце уничтожено.", "Las tres notas del ritual llevan al altar. El corazón maldito es destruido.", "Les trois notes du rituel mènent à l'autel. Le cœur maudit est détruit.", "Drei Ritualnotizen führen zum Altar. Das verfluchte Herz wird zerstört.", "As três notas do ritual levam ao altar. O coração amaldiçoado é destruído." },
	ending4Title = { "BETRAYAL", "ПРЕДАТЕЛЬСТВО", "TRAICIÓN", "TRAHISON", "VERRAT", "TRAIÇÃO" },
	ending4Description = { "You leave immediately. Your teammates remain below.", "Ты улетаешь немедленно. Напарники остаются внизу.", "Te vas inmediatamente. Tus compañeros se quedan abajo.", "Tu pars immédiatement. Tes coéquipiers restent en bas.", "Du verlässt sie sofort. Deine Teamkameraden bleiben unten.", "Você sai imediatamente. Seus companheiros ficam embaixo." },
	ending5Title = { "FALSE EXIT", "ЛОЖНЫЙ ВЫХОД", "SALIDA FALSA", "FAUSSE SORTIE", "FALSCHER AUSGANG", "SAÍDA FALSA" },
	ending5Description = { "The light at the end of the tunnel was a trap.", "Свет в конце туннеля оказался приманкой.", "La luz al final del túnel era una trampa.", "La lumière au bout du tunnel était un piège.", "Das Licht am Ende des Tunnels war eine Falle.", "A luz no final do túnel era uma armadilha." },
}

-- The old builder used Russian display strings rather than stable keys. These
-- aliases let the client upgrade existing GUI and SurfaceGui text in place.
local ALIASES: { [string]: string } = {
	["НЕ ГОТОВ"] = "notReady",
	["Ожидание игрока…"] = "waitingPlayer",
	["РЕЖИМ ИГРЫ"] = "gameMode",
	["Режим игры"] = "gameMode",
	["ШТАБ"] = "hq",
	["СКЛАД"] = "storage",
	["ЛАЗАРЕТ"] = "medbay",
	["ОПОРА"] = "support",
	["~ ВОДА ~"] = "water",
	["● ВЫ ЗДЕСЬ"] = "youAreHere",
	["ВЫХОД ✔"] = "exit",
	["✖ ЛОВУШКА"] = "trap",
	["ВЫЛАЗКА\nCU CHI — 1967"] = "missionTitle",
	["С ДРУЗЬЯМИ"] = "withFriends",
	["ПУБЛИЧНАЯ"] = "public",
	["ОТКРЫТО КОНЦОВОК: 0/5"] = "endingsZero",
	["РАЙОН КУТИ — СЕКТОР 4"] = "cuChiSector",
	["КАРТА ТУННЕЛЕЙ\n(фрагмент, восточная часть оторвана)"] = "mapCaption",
	["ДИА ДАО КУТИ\nВХОД ↓"] = "tunnelEntrance",
	["NGUY HIEM!\nопора держит весь сектор"] = "dangerSupport",
	["LOI RA ↓\nВЫХОД"] = "exitDirection",
	["✖ CAM VAO\nНЕ ВХОДИТЬ"] = "doNotEnter",
	["ТРИ ЗАПИСКИ — ТРИ УДАРА. ЗАТЕМ СТРЕЛЯЙ."] = "ritualHint",
	["СТАМИНА"] = "stamina",
	["КИСЛОРОД"] = "oxygen",
	["ПИСТОЛЕТ .45"] = "pistol",
	["ФОНАРЬ"] = "flashlight",
	["[C] Ползти"] = "crawlHint",
	["[F] Фонарь"] = "flashlightHint",
	["[M] Старая карта"] = "mapHint",
	["[G] Оставить метку на стене"] = "markHint",
	["ЦЕЛЬ: откройте люк и спуститесь в туннель"] = "objective",
	["КАРТА —"] = "mapSlot",
	["ДОКУМЕНТЫ —"] = "documentsSlot",
	["C4 —"] = "c4Slot",
	["ЗАПИСКИ 0/3"] = "notesSlot",
	["[E] Взаимодействовать"] = "interactHint",
	["[M] закрыть карту"] = "closeMapHint",
	["МЕТКА НА СТЕНЕ"] = "markTitle",
	["МЕТОК: 12/12"] = "marksCounter",
	["Стрелка"] = "arrow",
	["Опасность"] = "danger",
	["Череп"] = "skull",
	["Проверено"] = "checked",
	["КУТИ, 1967 — КООПЕРАТИВ ДО 4 ИГРОКОВ"] = "lobbySubtitle",
	["Вы"] = "you",
	["ДРУЗЬЯ"] = "friends",
	["ПУБЛИЧНЫЙ"] = "publicButton",
	["ГОТОВ"] = "ready",
	["Игроков: 1/4 — ждём готовности"] = "playersWaiting",
	["Открыто концовок: 0/5"] = "endingsProgress",
	["КОНЦОВКА 1 / 5"] = "endingIndex",
	["ЭВАКУАЦИЯ"] = "extraction",
	["Вы нашли документы, выбрались через настоящий выход и дождались вертолёта. Все выжившие улетают вместе."] = "endingExtractionDescription",
	["Выжило: 0/4"] = "survivors",
	["Время: 00:00"] = "time",
	["Меток: 0"] = "marks",
	["Значок получен: Эвакуация"] = "badge",
	["ВЕРНУТЬСЯ В ЛОББИ"] = "returnLobby",
	["Открыто концовок: 1/5"] = "endingsOne",
	["Прочитать записку"] = "readNote",
	["Записка ритуала 1/3"] = "noteObject1",
	["Записка ритуала 2/3"] = "noteObject2",
	["Записка ритуала 3/3"] = "noteObject3",
	["Взять старую карту"] = "takeMap",
	["Потрёпанная карта туннелей"] = "oldMapObject",
	["Подобрать патроны"] = "takeAmmo",
	["Патроны .45 ACP"] = "ammoObject",
	["Подобрать батарейки"] = "takeBattery",
	["Батарейки для фонаря"] = "batteryObject",
	["Взять аптечку"] = "takeMedkit",
	["Полевая аптечка"] = "medkitObject",
	["Обезвредить"] = "defuse",
	["Растяжка с гранатой"] = "tripwireObject",
	["Вытащить напарника"] = "rescue",
	["Яма Пунджи"] = "punjiObject",
	["Начать вылазку"] = "startMission",
	["Вход в туннели"] = "tunnelObject",
	["Открыть люк"] = "openHatch",
	["Вход в туннель"] = "tunnelObject",
	["Забрать документы"] = "takeDocuments",
	["Разведданные"] = "documentsObject",
	["Слушать эфир"] = "listenRadio",
	["Трофейная рация"] = "radioObject",
	["Взять C4"] = "takeC4",
	["Взрывчатка C4"] = "c4Object",
	["Заложить C4"] = "plantC4",
	["Несущая опора"] = "supportObject",
	["Вызвать эвакуацию"] = "callExtraction",
	["Рация PRC-25"] = "radioObject",
	["Улететь немедленно"] = "leaveImmediately",
	["Бросить напарников"] = "abandonTeammates",
}

function Shared.KeyForText(value: any): string?
	if type(value) ~= "string" then
		return nil
	end
	if ALIASES[value] ~= nil then
		return ALIASES[value]
	end
	if TRANSLATIONS[value] ~= nil then
		return value
	end
	-- Authored GUI text exists in several languages.  Match every row so a
	-- player who changes language can still localize the original template.
	for key, row in pairs(TRANSLATIONS) do
		for _, translatedValue in ipairs(row) do
			if value == translatedValue then
				return key
			end
		end
	end
	return nil
end

function Shared.Translate(key: string, language: any): string
	if not Shared.IsLanguage(language) then
		language = "en"
	end
	local row = TRANSLATIONS[key]
	if row == nil then
		return key
	end
	local index = languageIndex[language]
	return row[index] or row[1] or key
end

-- Additional prompt translations are kept separate from display rows so the
-- same key can be used by ProximityPrompt.ActionText and ObjectText.
local PROMPT_TRANSLATIONS: { [string]: { string } } = {
	selectFriends = { "Select: With friends", "Выбрать: С друзьями", "Seleccionar: Con amigos", "Sélectionner : Avec des amis", "Mit Freunden auswählen", "Selecionar: Com amigos" },
	selectPublic = { "Select: Public", "Выбрать: Публичная", "Seleccionar: Pública", "Sélectionner : Publique", "Öffentlich auswählen", "Selecionar: Pública" },
	readNote = { "Read note", "Прочитать записку", "Leer nota", "Lire la note", "Notiz lesen", "Ler nota" },
	noteObject1 = { "Ritual note 1", "Ритуальная записка 1", "Nota ritual 1", "Note rituelle 1", "Ritualnotiz 1", "Nota ritualística 1" },
	noteObject2 = { "Ritual note 2", "Ритуальная записка 2", "Nota ritual 2", "Note rituelle 2", "Ritualnotiz 2", "Nota ritualística 2" },
	noteObject3 = { "Ritual note 3", "Ритуальная записка 3", "Nota ritual 3", "Note rituelle 3", "Ritualnotiz 3", "Nota ritualística 3" },
	takeMap = { "Take old map", "Взять старую карту", "Tomar mapa viejo", "Prendre la vieille carte", "Alte Karte nehmen", "Pegar mapa velho" },
	oldMapObject = { "Torn tunnel map", "Потрёпанная карта туннелей", "Mapa de túneles roto", "Carte de tunnels déchirée", "Zerrissene Tunnelkarte", "Mapa de túneis rasgado" },
	takeAmmo = { "Pick up ammo", "Подобрать патроны", "Recoger munición", "Ramasser les munitions", "Munition aufnehmen", "Pegar munição" },
	ammoObject = { ".45 ACP ammo", "Патроны .45 ACP", "Munición .45 ACP", "Munitions .45 ACP", ".45-ACP-Munition", "Munição .45 ACP" },
	takeBattery = { "Pick up batteries", "Подобрать батарейки", "Recoger baterías", "Ramasser les piles", "Batterien aufnehmen", "Pegar baterias" },
	batteryObject = { "Flashlight batteries", "Батарейки для фонаря", "Baterías para linterna", "Piles pour lampe torche", "Batterien für Taschenlampe", "Baterias para lanterna" },
	takeMedkit = { "Take medkit", "Взять аптечку", "Tomar botiquín", "Prendre la trousse", "Erste-Hilfe-Kasten nehmen", "Pegar kit médico" },
	medkitObject = { "Field medkit", "Полевая аптечка", "Botiquín de campaña", "Trousse de premiers soins", "Feld-Erste-Hilfe-Kasten", "Kit médico de campanha" },
	defuse = { "Defuse", "Обезвредить", "Desactivar", "Désactiver", "Entschärfen", "Desativar" },
	breakPlanks = { "Break rotten planks", "Сломать гнилые доски", "Romper tablas podridas", "Briser les planches pourries", "Faule Bretter einreißen", "Quebrar tábuas podres" },
	planksObject = { "Rotten planks", "Гнилые доски", "Tablas podridas", "Planches pourries", "Faule Bretter", "Tábuas podres" },
	tripwireObject = { "Tripwire grenade", "Растяжка с гранатой", "Granada de tripwire", "Grenade à fil de fer", "Stolperdraht-Granate", "Granada de arame" },
	rescue = { "Rescue teammate", "Вытащить напарника", "Rescatar compañero", "Secourir un coéquipier", "Kameraden retten", "Resgatar companheiro" },
	punjiObject = { "Punji pit", "Яма Пунджи", "Fosa Punji", "Fosse Punji", "Punji-Graben", "Fossa Punji" },
	startMission = { "Start mission", "Начать вылазку", "Iniciar misión", "Commencer la mission", "Mission starten", "Iniciar missão" },
	tunnelObject = { "Tunnel entrance", "Вход в туннель", "Entrada al túnel", "Entrée du tunnel", "Tuneleingang", "Entrada do túnel" },
	openHatch = { "Open hatch", "Открыть люк", "Abrir escotilla", "Ouvrir la trappe", "Luke öffnen", "Abrir escotilha" },
	takeDocuments = { "Take documents", "Забрать документы", "Tomar documentos", "Prendre les documents", "Dokumente nehmen", "Pegar documentos" },
	documentsObject = { "Intelligence", "Разведданные", "Inteligencia", "Renseignements", "Aufklärung", "Inteligência" },
	listenRadio = { "Listen to transmission", "Слушать эфир", "Escuchar transmisión", " Écouter la transmission", "Funk hören", "Ouvir transmissão" },
	radioObject = { "Captured radio", "Трофейная рация", "Radio capturada", "Radio capturée", "Beutefunk", "Rádio capturado" },
	takeC4 = { "Take C4", "Взять C4", "Tomar C4", "Prendre le C4", "C4 nehmen", "Pegar C4" },
	c4Object = { "C4 explosives", "Взрывчатка C4", "Explosivos C4", "Explosifs C4", "C4-Sprengstoff", "Explosivos C4" },
	plantC4 = { "Plant C4", "Заложить C4", "Colocar C4", "Poser le C4", "C4 platzieren", "Colocar C4" },
	supportObject = { "Load-bearing support", "Несущая опора", "Soporte estructural", "Support porteur", "Tragende Stütze", "Suporte estructural" },
	callExtraction = { "Call extraction", "Вызвать эвакуацию", "Llamar extracción", "Appeler l’extraction", "Evakuierung rufen", "Chamar extração" },
	leaveImmediately = { "Leave immediately", "Улететь немедленно", "Marcharse ahora", "Partir immédiatement", "Sofort abfliegen", "Imediatamente sair" },
	abandonTeammates = { "Abandon teammates", "Бросить напарников", "Abandonar compañeros", "Abandonner les coéquipiers", "Kameraden zurücklassen", "Abandonar companheiros" },
}

function Shared.TranslatePrompt(key: string, language: any): string
	if not Shared.IsLanguage(language) then
		language = "en"
	end
	local row = PROMPT_TRANSLATIONS[key]
	if row == nil then
		return Shared.Translate(key, language)
	end
	return row[languageIndex[language]] or row[1] or key
end

function Shared.KeyForPrompt(value: any): string?
	if type(value) ~= "string" then
		return nil
	end
	if ALIASES[value] ~= nil then
		return ALIASES[value]
	end
	-- Prompt text is replicated and may already have been translated by the
	-- client. Match every language row, not only the original Russian text,
	-- so the server still recognizes the same interaction after localization.
	for key, row in pairs(PROMPT_TRANSLATIONS) do
		if key == value then
			return key
		end
		for _, translatedValue in ipairs(row) do
			if value == translatedValue then
				return key
			end
		end
	end
	return nil
end

return Shared
