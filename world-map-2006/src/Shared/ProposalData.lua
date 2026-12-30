--!strict
-- Предложения (раздел 15): 50 решений P01–P50 трёх классов риска.
-- tier: 1 спокойное (база судьи 60%), 2 среднее (30%), 3 рискованное (10%).
-- gainKind/gainAmount — эффект при удаче судьи, failKind/failAmount —
-- при провале (отрицательные числа — потери). Ресурсные суммы ещё
-- умножатся на (1 + регионы страны/20) при применении (раздел 15).
-- Виды эффектов: money, food, metal, oil, happiness (довольство),
-- warFatigue (усталость от войны), troops (отряды пехоты),
-- building (уровень постройки), population (% региона),
-- statFood/statMetal/statOil (показатель региона +-1), revolt, damage,
-- opinion (мнение всех остальных стран о вас, этап 7).
-- С этапа 7 у многих предложений есть второй эффект исхода
-- (gainKind2/failKind2): последствия разнообразнее и честнее —
-- у удачи часто есть цена (например, деньги ценой недовольства),
-- а провал бьёт сразу по двум местам.

export type ProposalDef = {
	id: string,
	tier: number,
	title: string,
	text: string,
	gainKind: string,
	gainAmount: number,
	failKind: string,
	failAmount: number,
	gainKind2: string?,
	gainAmount2: number?,
	failKind2: string?,
	failAmount2: number?,
}

local ProposalData = {}

local DEFS: { ProposalDef } = {
	-- Класс 1: спокойные решения.
	{ id = "P01", tier = 1, title = "Инвесторы", text = "Частные инвесторы готовы вложиться в ваш завод. Рискнуть и принять деньги?", gainKind = "money", gainAmount = 120, failKind = "money", failAmount = -40, gainKind2 = "happiness", gainAmount2 = 3, failKind2 = "happiness", failAmount2 = -2 },
	{ id = "P02", tier = 1, title = "Дождливое лето", text = "Синоптики обещают дожди. Урожай почти наверняка будет хорошим.", gainKind = "food", gainAmount = 90, failKind = "food", failAmount = -20, failKind2 = "money", failAmount2 = -10 },
	{ id = "P03", tier = 1, title = "Новая жила", text = "Шахтёры доложили о богатой жиле руды. Разрабатываем?", gainKind = "metal", gainAmount = 70, failKind = "money", failAmount = -30 },
	{ id = "P04", tier = 1, title = "Скважина", text = "Нефтяники нашли перспективное место для скважины. Бурим?", gainKind = "oil", gainAmount = 60, failKind = "money", failAmount = -40, gainKind2 = "metal", gainAmount2 = 20, failKind2 = "food", failAmount2 = -15 },
	{ id = "P05", tier = 1, title = "Фестиваль в столице", text = "Устроить большой фестиваль для народа?", gainKind = "happiness", gainAmount = 6, failKind = "happiness", failAmount = -3, gainKind2 = "money", gainAmount2 = 30, failKind2 = "money", failAmount2 = -20 },
	{ id = "P06", tier = 1, title = "Школа", text = "Открыть новую школу за счёт казны?", gainKind = "happiness", gainAmount = 4, failKind = "money", failAmount = -30 },
	{ id = "P07", tier = 1, title = "Экспорт зерна", text = "Продать излишки зерна за границу?", gainKind = "money", gainAmount = 100, failKind = "food", failAmount = -40, gainKind2 = "happiness", gainAmount2 = 3, failKind2 = "money", failAmount2 = -15 },
	{ id = "P08", tier = 1, title = "Туристы", text = "Туристы едут толпой. Подготовим страну к сезону?", gainKind = "money", gainAmount = 70, failKind = "happiness", failAmount = -2 },
	{ id = "P09", tier = 1, title = "Вакцинация", text = "Бесплатная вакцинация населения. Проводим?", gainKind = "happiness", gainAmount = 5, failKind = "happiness", failAmount = -4 },
	{ id = "P10", tier = 1, title = "Ремонт дорог", text = "Отремонтировать главные дороги страны?", gainKind = "happiness", gainAmount = 3, failKind = "money", failAmount = -50 },
	{ id = "P11", tier = 1, title = "Субсидии рыбакам", text = "Рыбаки просят субсидии на новые сети.", gainKind = "food", gainAmount = 60, failKind = "money", failAmount = -40, gainKind2 = "money", gainAmount2 = 20, failKind2 = "happiness", failAmount2 = -3 },
	{ id = "P12", tier = 1, title = "Геологи", text = "Геологи просят экспедицию в горы.", gainKind = "metal", gainAmount = 50, failKind = "metal", failAmount = -10 },
	{ id = "P13", tier = 1, title = "Продажа нефти", text = "Продать часть нефти союзникам по хорошей цене?", gainKind = "money", gainAmount = 90, failKind = "oil", failAmount = -30, gainKind2 = "happiness", gainAmount2 = 2, failKind2 = "money", failAmount2 = -20 },
	{ id = "P14", tier = 1, title = "Каникулы", text = "Продлить школьные каникулы на месяц?", gainKind = "happiness", gainAmount = 4, failKind = "money", failAmount = -20 },
	{ id = "P15", tier = 1, title = "Ярмарка ремёсел", text = "Устроить ярмарку народных ремёсел?", gainKind = "money", gainAmount = 60, failKind = "happiness", failAmount = -2 },
	{ id = "P16", tier = 1, title = "Библиотеки", text = "Открыть библиотеки в регионах?", gainKind = "happiness", gainAmount = 5, failKind = "money", failAmount = -25 },
	{ id = "P17", tier = 1, title = "Пожарные учения", text = "Провести учения пожарных по всей стране?", gainKind = "happiness", gainAmount = 3, failKind = "money", failAmount = -35, gainKind2 = "metal", gainAmount2 = 10, failKind2 = "money", failAmount2 = -15 },
	-- Класс 2: средние.
	{ id = "P18", tier = 2, title = "Крупный заём", text = "Взять крупный заём на новые заводы. Успеем вернуть?", gainKind = "money", gainAmount = 250, failKind = "money", failAmount = -120, gainKind2 = "happiness", gainAmount2 = 4, failKind2 = "warFatigue", failAmount2 = 8 },
	{ id = "P19", tier = 2, title = "Месторождение", text = "Разведать и открыть новое нефтяное месторождение?", gainKind = "oil", gainAmount = 120, failKind = "money", failAmount = -100, gainKind2 = "money", gainAmount2 = 40, failKind2 = "happiness", failAmount2 = -6 },
	{ id = "P20", tier = 2, title = "Военная реформа", text = "Реформировать армию и набрать рекрутов?", gainKind = "troops", gainAmount = 3, failKind = "money", failAmount = -80, gainKind2 = "happiness", gainAmount2 = 5, failKind2 = "warFatigue", failAmount2 = 6 },
	{ id = "P21", tier = 2, title = "Амнистия", text = "Объявить амнистию заключённым.", gainKind = "happiness", gainAmount = 10, failKind = "happiness", failAmount = -6 },
	{ id = "P22", tier = 2, title = "Приватизация шахт", text = "Приватизировать государственные шахты?", gainKind = "money", gainAmount = 180, failKind = "happiness", failAmount = -8, gainKind2 = "happiness", gainAmount2 = -4, failKind2 = "happiness", failAmount2 = -4 },
	{ id = "P23", tier = 2, title = "Олимпийская заявка", text = "Подать заявку на Олимпийские игры 2014 года!", gainKind = "happiness", gainAmount = 8, failKind = "money", failAmount = -150 },
	{ id = "P24", tier = 2, title = "Расширение порта", text = "Расширить главный порт страны.", gainKind = "money", gainAmount = 150, failKind = "building", failAmount = -1, gainKind2 = "opinion", gainAmount2 = 5, failKind2 = "happiness", failAmount2 = -3 },
	{ id = "P25", tier = 2, title = "Иностранные специалисты", text = "Пригласить иностранных инженеров строить заводы.", gainKind = "building", gainAmount = 1, failKind = "money", failAmount = -100, gainKind2 = "opinion", gainAmount2 = 8, failKind2 = "opinion", failAmount2 = -8 },
	{ id = "P26", tier = 2, title = "Снижение налогов", text = "Снизить налоги для малого бизнеса?", gainKind = "happiness", gainAmount = 8, failKind = "money", failAmount = -90 },
	{ id = "P27", tier = 2, title = "Закупка зерна", text = "Закупить зерно за рубежом впрок.", gainKind = "food", gainAmount = 150, failKind = "money", failAmount = -110 },
	{ id = "P28", tier = 2, title = "Перевооружение", text = "Срочно перевооружить армию.", gainKind = "troops", gainAmount = 4, failKind = "money", failAmount = -120, gainKind2 = "warFatigue", gainAmount2 = 5, failKind2 = "happiness", failAmount2 = -5 },
	{ id = "P29", tier = 2, title = "Открытая граница", text = "Открыть границу для свободной торговли?", gainKind = "money", gainAmount = 160, failKind = "happiness", failAmount = -5 },
	{ id = "P30", tier = 2, title = "Реформа образования", text = "Большая реформа школ и университетов.", gainKind = "happiness", gainAmount = 9, failKind = "money", failAmount = -70 },
	{ id = "P31", tier = 2, title = "Дамба", text = "Построить дамбу на большой реке: поля окрепнут.", gainKind = "statFood", gainAmount = 1, failKind = "statFood", failAmount = -1, gainKind2 = "money", gainAmount2 = 30, failKind2 = "money", failAmount2 = -30 },
	{ id = "P32", tier = 2, title = "Атомная станция", text = "Построить атомную электростанцию.", gainKind = "money", gainAmount = 200, failKind = "happiness", failAmount = -12, gainKind2 = "happiness", gainAmount2 = -5, failKind2 = "warFatigue", failAmount2 = 5 },
	{ id = "P33", tier = 2, title = "Малый бизнес", text = "Программа поддержки малого бизнеса.", gainKind = "money", gainAmount = 140, failKind = "money", failAmount = -60 },
	{ id = "P34", tier = 2, title = "Миротворцы", text = "Отправить миротворцев за границу — и снять напряжение дома.", gainKind = "warFatigue", gainAmount = -10, failKind = "troops", failAmount = -3, gainKind2 = "opinion", gainAmount2 = 10, failKind2 = "happiness", failAmount2 = -5 },
	-- Класс 3: рискованные.
	{ id = "P35", tier = 3, title = "Казино в столице", text = "Открыть казино в столице? Деньги большие, репутация — сомнительна.", gainKind = "money", gainAmount = 300, failKind = "happiness", failAmount = -15, gainKind2 = "happiness", gainAmount2 = -5, failKind2 = "opinion", failAmount2 = -10 },
	{ id = "P36", tier = 3, title = "Лотерея века", text = "Государственная лотерея с огромным фондом.", gainKind = "money", gainAmount = 350, failKind = "money", failAmount = -150 },
	{ id = "P37", tier = 3, title = "Глубоководная нефть", text = "Добывать нефть с морского шельфа. Риск аварии велик.", gainKind = "oil", gainAmount = 200, failKind = "oil", failAmount = -80 },
	{ id = "P38", tier = 3, title = "Новый актив", text = "Вложить казну в модный новый актив. Все говорят — вырастет!", gainKind = "money", gainAmount = 400, failKind = "money", failAmount = -200, gainKind2 = "warFatigue", gainAmount2 = 5, failKind2 = "happiness", failAmount2 = -8 },
	{ id = "P39", tier = 3, title = "Быстрые деньги", text = "Конфисковать активы олигархов в пользу казны.", gainKind = "money", gainAmount = 250, failKind = "warFatigue", failAmount = 15, gainKind2 = "happiness", gainAmount2 = -8, failKind2 = "opinion", failAmount2 = -15 },
	{ id = "P40", tier = 3, title = "Параллельный импорт", text = "Легализовать параллельный импорт товаров.", gainKind = "money", gainAmount = 220, failKind = "happiness", failAmount = -10 },
	{ id = "P41", tier = 3, title = "Разгон облаков", text = "Эксперимент с погодой: разогнать облака над полями.", gainKind = "statFood", gainAmount = 1, failKind = "statFood", failAmount = -1 },
	{ id = "P42", tier = 3, title = "Дальняя экспедиция", text = "Отправить экспедицию на далёкий остров за ресурсами.", gainKind = "troops", gainAmount = 2, failKind = "troops", failAmount = -4 },
	{ id = "P43", tier = 3, title = "Секретное ПВО", text = "Секретная программа противоракетной обороны.", gainKind = "building", gainAmount = 1, failKind = "money", failAmount = -200, gainKind2 = "troops", gainAmount2 = 2, failKind2 = "warFatigue", failAmount2 = 8 },
	{ id = "P44", tier = 3, title = "Референдум", text = "Референдум о присоединении к союзу соседей.", gainKind = "happiness", gainAmount = 12, failKind = "happiness", failAmount = -12 },
	{ id = "P45", tier = 3, title = "Спутник", text = "Запустить первый спутник страны!", gainKind = "happiness", gainAmount = 10, failKind = "money", failAmount = -250, gainKind2 = "money", gainAmount2 = -50, failKind2 = "happiness", failAmount2 = -5 },
	{ id = "P46", tier = 3, title = "Поиск клада", text = "Карта сокровищ найдена. Ищем клад?", gainKind = "money", gainAmount = 500, failKind = "money", failAmount = -180 },
	{ id = "P47", tier = 3, title = "Гонка вооружений", text = "Развернуть гонку вооружений с соседями.", gainKind = "troops", gainAmount = 6, failKind = "warFatigue", failAmount = 12, gainKind2 = "metal", gainAmount2 = 30, failKind2 = "money", failAmount2 = -60 },
	{ id = "P48", tier = 3, title = "Мобилизация экономики", text = "Все заводы — на военные рельсы. Металла будет много, еды — меньше.", gainKind = "metal", gainAmount = 150, failKind = "food", failAmount = -120, gainKind2 = "happiness", gainAmount2 = -6, failKind2 = "warFatigue", failAmount2 = 10 },
	{ id = "P49", tier = 3, title = "Новый устав армии", text = "Ввести новый устав армии по образцу лучших армий мира.", gainKind = "troops", gainAmount = 5, failKind = "happiness", failAmount = -8 },
	{ id = "P50", tier = 3, title = "Всё или ничего", text = "Национализировать всю нефть страны. Либо пан, либо пропал!", gainKind = "oil", gainAmount = 180, failKind = "happiness", failAmount = -15, gainKind2 = "money", gainAmount2 = -40, failKind2 = "opinion", failAmount2 = -12 },
}

ProposalData.List = DEFS

local BY_ID: { [string]: ProposalDef } = {}
for _, def in ipairs(DEFS) do
	BY_ID[def.id] = def
end
ProposalData.ById = BY_ID

-- Фразы судьи (раздел 16): не меньше пяти шаблонов на исход.
ProposalData.SuccessPhrases = {
	"Дело выгорело!",
	"Повезло — всё получилось.",
	"Советники оказались правы.",
	"Страна может собой гордиться.",
	"Талант и удача встретились.",
	"Скептики посрамлены.",
}
ProposalData.FailPhrases = {
	"Удача отвернулась.",
	"Советники ошиблись.",
	"Как всегда, всё пошло не так.",
	"Надо было подумать дважды.",
	"Черная полоса началась.",
	"Цена оказалась слишком высокой.",
}

return ProposalData
