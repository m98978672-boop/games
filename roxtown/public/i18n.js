// Lightweight UI localization. English plus standard Slavic languages, Serbian scripts, and closely related regional varieties.
(() => {
  'use strict';

  const KEYS = [
    'Multiplayer mayhem · in your browser',
    'Steal cars, start fist fights, crush traffic with a tank.',
    'YOUR NAME', 'Your name', 'JOIN THE CITY', '● Someone is playing right now',
    'START A NEW CITY', 'GAME', 'ONLINE ROOM', 'SOLO', 'BOTS', 'No bots', 'With bots',
    'SKILL', 'CITY', 'Small', 'Medium', 'Large', 'ISLANDS', 'None', 'One', 'Two',
    'HIT THE STREETS ▶', '⌨ HOW TO PLAY ▸', '🏆 LEADERBOARD', 'SCREEN', 'Fullscreen', 'Window',
    'PLAYER', 'FRAGS', 'DEATHS', 'PING',
    'SOUND: ON', 'SOUND: OFF', 'VOICE LANGUAGE: RUSSIAN', 'VOICE LANGUAGE: ENGLISH',
    'ANNOUNCER: ON', 'ANNOUNCER: OFF', '🎙 PLAY 8 RUSSIAN VOICE LINES',
    '🎙 PLAYING RUSSIAN VOICE DEMO…', 'RUSSIAN VOICES NOT READY',
    'CAR RADIO: ON', 'CAR RADIO: OFF', 'TIME: DAY', 'TIME: NIGHT', 'TIME: DAY + NIGHT',
    'POLICE: ON', 'POLICE: OFF', 'FULL SCREEN', 'EXIT FULL SCREEN', 'RESTART MATCH',
    'CLICK AGAIN: RESTART FOR EVERYONE', 'QUIT TO MAIN MENU', '🥊 FIST FIGHT', '👊 STREET BRAWL',
    'BACK TO THE STREETS', 'VOLUME', 'EFFECTS', 'VOICES', 'RADIO', 'GRAPHICS', 'AUTO', 'SHARP', 'FAST',
    'KEYS', 'FIST FIGHT?', '⏸ BOTH PAUSED · FIRST ANSWER DECIDES', 'FIGHT', 'WALK AWAY',
    'DISCONNECTED', 'RECONNECT', 'Say something… (Enter to send, Esc to cancel)', 'UI LANGUAGE',
    'ANNOUNCER: CAN BE DISABLED IN SETTINGS', 'Announcer speech can be turned off in Settings.',
    'Looking for other players…', 'You against the bots, nobody else joins.',
    'Online play is not available in this view, so you will play solo against bots.',
    'Nobody else is here yet. You are the host: anyone who opens this page joins your city.',
    'YOU ARE THE HOST: your choices set the city for everyone.',
    'The server is empty. You are the host: you pick the city.',
    'Small city', 'Medium city', 'Large city', 'with one island', 'with two islands',
    'no bots', 'bot', 'bots', 'You can turn off announcer speech in Settings.',
    'Could not enter full screen. Use your browser’s full-screen control.',
    'Fullscreen is unavailable in this browser.',
    'Copy invite link', 'Invite link copied', 'Could not copy invite link',
    'The game has been updated', 'The game server is running older code',
    "NOBODY FINISHED: RACE OFF",
    "THE RACE FLAG IS BACK OUT THERE",
    "NOBODY FREE TO FIGHT RIGHT NOW (OR NO CAR TO FIGHT OVER)",
    "A PUNCH · Z KICK · S BLOCK · X THROW · STAND STILL TO FACE THEM",
    "{name} WANTS A FIGHT",
    "{name} WALKED AWAY",
    "ONE OF YOUR CREW IS DOWN",
    "GANG MEMBER IN · CREW {n}/3",
    "THE POLICE LOST YOUR DESCRIPTION",
    "BOTS {n} · SKILL {skill}",
    "GANG MEMBERS: HONK (H) TO PICK THEM UP",
    "WAITING FOR {name} TO TAKE ON A {what}…",
    "{name} CHALLENGES YOU TO A {what}!",
    "{what} WITH {name}?",
    "CALL IT OFF",
    "⏸ BOTH PAUSED · THEY DECIDE",
    "{n} playing now",
    "{n} playing in a {city}.{waiting}",
    "{n} more waiting on the start screen.",
    "{host} IS THE HOST and picks the city. You can hit the streets now or wait for them.",
    "NEXT MATCH IN {n}",
    "{time} LEFT · FIRST TO {frags} FRAGS",
    "FRAGS {score} / {target}",
    "GAME UPDATED",
    "SERVER RESTARTED",
    "CONNECTION LOST",
    "DISCONNECTED ({code})",
    "{reason} · RECONNECTING…",
    "The game has been updated ({version}).",
    "The game server is running older code ({version}) than this page ({current}), so the city will be wrong.",
    "Restarting the server with {version}… the page reloads in a moment.",
    "The new files are not on the server yet (it has {version}): upload the zip first, then try again.",
    "This server can't restart itself: restart it by hand.",
    "A restart was just asked for: give it a few seconds, then reload.",
    "This server is too old to restart from here: restart the app once in cPanel (Setup Node.js App → Restart).",
    "ROOKIE",
    "EASY",
    "STREETWISE",
    "HARD",
    "PSYCHO",
  ];

  const pack = (lines) => {
    const values = lines.trim().split('\n');
    if (values.length !== KEYS.length) console.error('[RoxTown i18n] pack length mismatch:', values.length, 'expected', KEYS.length);
    return Object.fromEntries(KEYS.map((key, i) => [key, values[i] || key]));
  };
  const PACKS = {
    ru: pack(`
Многопользовательский хаос · прямо в браузере
Кради машины, начинай драки и дави поток на танке.
ВАШЕ ИМЯ
Ваше имя
ВОЙТИ В ГОРОД
● Кто-то уже играет
НОВЫЙ ГОРОД
ИГРА
СЕТЕВАЯ КОМНАТА
ОДИНОЧНАЯ ИГРА
БОТЫ
Без ботов
С ботами
СЛОЖНОСТЬ
ГОРОД
Маленький
Средний
Большой
ОСТРОВА
Нет
Один
Два
НА УЛИЦЫ ▶
⌨ КАК ИГРАТЬ ▸
🏆 ТАБЛИЦА ЛИДЕРОВ
ЭКРАН
На весь экран
Окно
ИГРОК
ФРАГИ
СМЕРТИ
ПИНГ
ЗВУК: ВКЛ
ЗВУК: ВЫКЛ
ЯЗЫК ГОЛОСА: РУССКИЙ
ЯЗЫК ГОЛОСА: АНГЛИЙСКИЙ
ДИКТОР: ВКЛ
ДИКТОР: ВЫКЛ
🎙 ПРОСЛУШАТЬ 8 РУССКИХ ФРАЗ
🎙 ЗВУЧАТ РУССКИЕ ГОЛОСА…
РУССКИЕ ГОЛОСА НЕ ГОТОВЫ
АВТОРАДИО: ВКЛ
АВТОРАДИО: ВЫКЛ
ВРЕМЯ: ДЕНЬ
ВРЕМЯ: НОЧЬ
ВРЕМЯ: ДЕНЬ И НОЧЬ
ПОЛИЦИЯ: ВКЛ
ПОЛИЦИЯ: ВЫКЛ
ПОЛНЫЙ ЭКРАН
ВЫЙТИ ИЗ ПОЛНОГО ЭКРАНА
ПЕРЕЗАПУСТИТЬ МАТЧ
НАЖМИТЕ ЕЩЁ РАЗ: ПЕРЕЗАПУСК ДЛЯ ВСЕХ
ВЫХОД В ГЛАВНОЕ МЕНЮ
🥊 КУЛАЧНЫЙ БОЙ
👊 УЛИЧНАЯ ДРАКА
НАЗАД НА УЛИЦЫ
ГРОМКОСТЬ
ЭФФЕКТЫ
ГОЛОСА
РАДИО
ГРАФИКА
АВТО
ЧЁТКО
БЫСТРО
КЛАВИШИ
КУЛАЧНЫЙ БОЙ?
⏸ ОБА НА ПАУЗЕ · РЕШИТ ПЕРВЫЙ ОТВЕТ
ДРАТЬСЯ
УЙТИ
ОТКЛЮЧЕНО
ПОДКЛЮЧИТЬСЯ СНОВА
Сказать… (Enter — отправить, Esc — отменить)
ЯЗЫК ИНТЕРФЕЙСА
ДИКТОР: МОЖНО ОТКЛЮЧИТЬ В НАСТРОЙКАХ
Речь диктора можно отключить в настройках.
Ищем других игроков…
Вы играете против ботов, без других игроков.
Сетевая игра недоступна в этом режиме — вы играете с ботами.
Пока здесь никого нет. Откройте страницу, чтобы присоединиться к вашему городу.
ВЫ ХОСТ: ваши настройки определяют город для всех.
Сервер пуст. Вы — хост и выбираете город.
Маленький город
Средний город
Большой город
с одним островом
с двумя островами
без ботов
бот
ботов
Отключить речь диктора можно в настройках.
Не удалось открыть полный экран. Используйте кнопку браузера.
Полный экран недоступен в этом браузере.
Скопировать ссылку-приглашение
Ссылка-приглашение скопирована
Не удалось скопировать ссылку-приглашение
Игра обновлена
На сервере установлена более старая версия игры
НИКТО НЕ ФИНИШИРОВАЛ: ЗАЕЗД ОТМЕНЁН
ФЛАГ ЗАЕЗДА СНОВА НА МЕСТЕ
СЕЙЧАС НЕКОМУ ДРАТЬСЯ (ИЛИ НЕТ МАШИНЫ, ИЗ-ЗА КОТОРОЙ МОЖНО СПОРИТЬ)
УДАР — A · НОГА — Z · БЛОК — S · БРОСОК — X · СТОЙТЕ НА МЕСТЕ, ЧТОБЫ ПОВЕРНУТЬСЯ К СОПЕРНИКУ
{name} ВЫЗЫВАЕТ ВАС НА ДРАКУ
{name} ОТКЛОНИЛ ВЫЗОВ
ОДИН ИЗ УЧАСТНИКОВ ВАШЕЙ БАНДЫ ПОВЕРЖЕН
СОЮЗНИК В КОМАНДЕ · ОТРЯД {n}/3
ПОЛИЦИЯ ПОТЕРЯЛА ВАШЕ ОПИСАНИЕ
БОТЫ {n} · СЛОЖНОСТЬ {skill}
ЧЛЕНЫ БАНДЫ: ГУДИТЕ (H), ЧТОБЫ ЗАБРАТЬ ИХ
ЖДЁМ, КОГДА {name} ПРИМЕТ ВЫЗОВ НА «{what}»…
{name} ВЫЗЫВАЕТ ВАС НА «{what}»!
«{what}» С {name}?
ОТМЕНИТЬ
⏸ ОБА НА ПАУЗЕ · РЕШАЕТ ОН
ИГРОКОВ СЕЙЧАС: {n}
ИГРОКОВ: {n} · {city}.{waiting}
ЕЩЁ {n} ЖДУТ НА СТАРТОВОМ ЭКРАНЕ.
{host} — ХОСТ И ВЫБИРАЕТ ГОРОД. МОЖНО НАЧАТЬ ИГРУ ИЛИ ПОДОЖДАТЬ.
СЛЕДУЮЩИЙ МАТЧ ЧЕРЕЗ {n}
{time} ОСТАЛОСЬ · ДО {frags} ФРАГОВ
ФРАГИ {score} / {target}
ИГРА ОБНОВЛЕНА
СЕРВЕР ПЕРЕЗАПУЩЕН
СОЕДИНЕНИЕ ПОТЕРЯНО
ОТКЛЮЧЕНО ({code})
{reason} · ПОВТОРНОЕ ПОДКЛЮЧЕНИЕ…
Игра обновлена ({version}).
На сервере запущен старый код ({version}) вместо версии страницы ({current}), поэтому город будет отличаться.
Перезапуск сервера с версией {version}… страница скоро перезагрузится.
Новых файлов на сервере пока нет (версия {version}): сначала загрузите архив, затем повторите попытку.
Этот сервер не может перезапуститься сам — перезапустите его вручную.
Запрос на перезапуск уже отправлен. Подождите несколько секунд, затем обновите страницу.
Сервер слишком старый для перезапуска отсюда. Перезапустите приложение в cPanel (Setup Node.js App → Restart).
НОВИЧОК
ЛЁГКИЙ
УЛИЧНЫЙ
СЛОЖНЫЙ
ПСИХО
`),
    uk: pack(`
Багатокористувацький хаос · просто у браузері
Кради автівки, починай бійки й трощи трафік на танку.
ВАШЕ ІМ’Я
Ваше ім’я
УВІЙТИ ДО МІСТА
● Хтось уже грає
НОВЕ МІСТО
ГРА
МЕРЕЖЕВА КІМНАТА
ОДИНОЧНА ГРА
БОТИ
Без ботів
З ботами
СКЛАДНІСТЬ
МІСТО
Мале
Середнє
Велике
ОСТРОВИ
Немає
Один
Два
НА ВУЛИЦІ ▶
⌨ ЯК ГРАТИ ▸
🏆 ТАБЛИЦЯ ЛІДЕРІВ
ЕКРАН
На весь екран
Вікно
ГРАВЕЦЬ
ФРАГИ
СМЕРТІ
ПІНГ
ЗВУК: УВІМК.
ЗВУК: ВИМК.
МОВА ГОЛОСУ: РОСІЙСЬКА
МОВА ГОЛОСУ: АНГЛІЙСЬКА
ДИКТОР: УВІМК.
ДИКТОР: ВИМК.
🎙 ПРОСЛУХАТИ 8 РОСІЙСЬКИХ ФРАЗ
🎙 ЗВУЧАТЬ РОСІЙСЬКІ ГОЛОСИ…
РОСІЙСЬКІ ГОЛОСИ НЕ ГОТОВІ
АВТОРАДІО: УВІМК.
АВТОРАДІО: ВИМК.
ЧАС: ДЕНЬ
ЧАС: НІЧ
ЧАС: ДЕНЬ І НІЧ
ПОЛІЦІЯ: УВІМК.
ПОЛІЦІЯ: ВИМК.
ПОВНИЙ ЕКРАН
ВИЙТИ З ПОВНОГО ЕКРАНА
ПЕРЕЗАПУСТИТИ МАТЧ
НАТИСНІТЬ ЩЕ РАЗ: ПЕРЕЗАПУСК ДЛЯ ВСІХ
ВИЙТИ ДО ГОЛОВНОГО МЕНЮ
🥊 КУЛАЧНИЙ БІЙ
👊 ВУЛИЧНА БІЙКА
НАЗАД НА ВУЛИЦІ
ГУЧНІСТЬ
ЕФЕКТИ
ГОЛОСИ
РАДІО
ГРАФІКА
АВТО
ЧІТКО
ШВИДКО
КЛАВІШІ
КУЛАЧНИЙ БІЙ?
⏸ ОБОЄ НА ПАУЗІ · ВИРІШУЄ ПЕРША ВІДПОВІДЬ
БИТИСЯ
ПІТИ
ВІД’ЄДНАНО
ПІДКЛЮЧИТИСЯ ЗНОВУ
Сказати… (Enter — надіслати, Esc — скасувати)
МОВА ІНТЕРФЕЙСУ
ДИКТОРА МОЖНА ВИМКНУТИ В НАЛАШТУВАННЯХ
Мову диктора можна вимкнути в налаштуваннях.
Шукаємо інших гравців…
Ви граєте проти ботів, без інших гравців.
Мережева гра недоступна в цьому режимі — ви граєте з ботами.
Поки нікого немає. Відкрийте сторінку, щоб приєднатися до вашого міста.
ВИ ХОСТ: ваші налаштування визначають місто для всіх.
Сервер порожній. Ви — хост і обираєте місто.
Мале місто
Середнє місто
Велике місто
з одним островом
з двома островами
без ботів
бот
ботів
Диктора можна вимкнути в налаштуваннях.
Не вдалося відкрити повний екран. Скористайтеся кнопкою браузера.
Повний екран недоступний у цьому браузері.
Скопіювати посилання-запрошення
Посилання-запрошення скопійовано
Не вдалося скопіювати посилання-запрошення
Гру оновлено
На сервері встановлено старішу версію гри
НІХТО НЕ ФІНІШУВАВ: ЗАЇЗД СКАСОВАНО
ПРАПОР ЗАЇЗДУ ЗНОВУ НА МІСЦІ
ЗАРАЗ НІКОМУ БИТИСЯ (АБО НЕМАЄ МАШИНИ, ЗА ЯКУ МОЖНА БИТИСЯ)
УДАР — A · НОГА — Z · БЛОК — S · КИДОК — X · СТІЙТЕ НА МІСЦІ, ЩОБ ПОВЕРНУТИСЯ ДО СУПЕРНИКА
{name} ВИКЛИКАЄ ВАС НА БІЙКУ
{name} ВІДХИЛИВ ВИКЛИК
ОДИН ІЗ ВАШОЇ БАНДИ ПОВАЛЕНИЙ
СОЮЗНИК У КОМАНДІ · ЗАГІН {n}/3
ПОЛІЦІЯ ВТРАТИЛА ВАШ ОПИС
БОТИ {n} · СКЛАДНІСТЬ {skill}
ЧЛЕНИ БАНДИ: ПОГУДІТЬ (H), ЩОБ ЇХ ПІДІБРАТИ
ЧЕКАЄМО, ЩО {name} ПРИЙМЕ ВИКЛИК НА «{what}»…
{name} ВИКЛИКАЄ ВАС НА «{what}»!
«{what}» З {name}?
СКАСУВАТИ
⏸ ОБОЄ НА ПАУЗІ · ВИРІШУЄ ВІН
ГРАВЦІВ ЗАРАЗ: {n}
ГРАВЦІВ: {n} · {city}.{waiting}
ЩЕ {n} ЧЕКАЮТЬ НА ЕКРАНІ СТАРТУ.
{host} — ХОСТ І ОБИРАЄ МІСТО. МОЖНА ГРАТИ АБО ПОЧЕКАТИ.
НАСТУПНИЙ МАТЧ ЧЕРЕЗ {n}
ЗАЛИШИЛОСЯ {time} · ДО {frags} ФРАГІВ
ФРАГИ {score} / {target}
ГРУ ОНОВЛЕНО
СЕРВЕР ПЕРЕЗАПУЩЕНО
З’ЄДНАННЯ ВТРАЧЕНО
ВІД’ЄДНАНО ({code})
{reason} · ПОВТОРНЕ ПІДКЛЮЧЕННЯ…
Гру оновлено ({version}).
На сервері працює старий код ({version}) замість версії сторінки ({current}), тому місто буде іншим.
Перезапуск сервера з версією {version}… сторінка незабаром перезавантажиться.
Нових файлів на сервері ще немає (версія {version}): спочатку завантажте архів, потім спробуйте знову.
Цей сервер не може перезапуститися самостійно — перезапустіть його вручну.
Запит на перезапуск уже надіслано. Зачекайте кілька секунд, а потім оновіть сторінку.
Сервер надто старий для перезапуску звідси. Перезапустіть програму в cPanel (Setup Node.js App → Restart).
НОВАЧОК
ЛЕГКИЙ
ВУЛИЧНИЙ
ВАЖКИЙ
ПСИХО
`),
    be: pack(`
Шматкарыстальніцкі хаос · проста ў браўзеры
Крадзі машыны, пачынай бойкі і цісні трафік на танку.
ВАША ІМЯ
Ваша імя
ЎВАЙСЦІ Ў ГОРАД
● Хтосьці ўжо гуляе
НОВЫ ГОРАД
ГУЛЬНЯ
СЕТКАВЫ ПАКОЙ
АДЗІНОЧНАЯ ГУЛЬНЯ
БОТЫ
Без ботаў
З ботамі
СКЛАДАНАСЦЬ
ГОРАД
Малы
Сярэдні
Вялікі
АСТРАВЫ
Няма
Адзін
Два
НА ВУЛІЦЫ ▶
⌨ ЯК ГУЛЯЦЬ ▸
🏆 ТАБЛІЦА ЛІДАРАЎ
ЭКРАН
На ўвесь экран
Акно
ГУЛЕЦ
ФРАГІ
СМЕРЦІ
ПІНГ
ГУК: УКЛ.
ГУК: ВЫКЛ.
МОВА ГАЛАСУ: РУСКАЯ
МОВА ГАЛАСУ: АНГЛІЙСКАЯ
ДЫКТАР: УКЛ.
ДЫКТАР: ВЫКЛ.
🎙 ПРАСЛУХАЦЬ 8 РУСКІХ ФРАЗ
🎙 ГУЧАЦЬ РУСКІЯ ГАЛАСЫ…
РУСКІЯ ГАЛАСЫ НЕ ГАТОВЫЯ
АЎТА-РАДЫЁ: УКЛ.
АЎТА-РАДЫЁ: ВЫКЛ.
ЧАС: ДЗЕНЬ
ЧАС: НОЧ
ЧАС: ДЗЕНЬ І НОЧ
ПАЛІЦЫЯ: УКЛ.
ПАЛІЦЫЯ: ВЫКЛ.
ПОЎНЫ ЭКРАН
ВЫЙСЦІ З ПОЎНАГА ЭКРАНА
ПЕРАЗАПУСЦІЦЬ МАТЧ
НАЦІСНІЦЕ ЯШЧЭ РАЗ: ПЕРАЗАПУСК ДЛЯ ЎСІХ
ВЫХАД У ГАЛОЎНАЕ МЕНЮ
🥊 КУЛАЧНЫ БОЙ
👊 ВУЛІЧНАЯ БІТВА
НАЗАД НА ВУЛІЦЫ
ГУЧНАСЦЬ
ЭФЕКТЫ
ГАЛАСЫ
РАДЫЁ
ГРАФІКА
АЎТА
ЧЫТКА
ХУТКА
КЛАВІШЫ
КУЛАЧНЫ БОЙ?
⏸ АБОДВА НА ПАЎЗЕ · ВЫРАШАЕ ПЕРШЫ АДКАЗ
БІЦЦА
СЫСЦІ
АДКЛЮЧАНА
ПАДКЛЮЧЫЦЦА ЗНОЎ
Сказаць… (Enter — адправіць, Esc — скасаваць)
МОВА ІНТЭРФЕЙСУ
ДЫКТАРА МОЖНА ВЫКЛЮЧЫЦЬ У НАЛАДАХ
Голас дыктара можна выключыць у наладах.
Шукаем іншых гульцоў…
Вы гуляеце супраць ботаў, без іншых гульцоў.
Сеткавая гульня недаступная ў гэтым рэжыме — вы гуляеце з ботамі.
Пакуль нікога няма. Адкрыйце старонку, каб далучыцца да вашага горада.
ВЫ ХОСТ: вашы налады вызначаюць горад для ўсіх.
Сервер пусты. Вы — хост і выбіраеце горад.
Малы горад
Сярэдні горад
Вялікі горад
з адным востравам
з двума астравамі
без ботаў
бот
ботаў
Дыктара можна выключыць у наладах.
Не ўдалося адкрыць поўны экран. Скарыстайцеся кнопкай браўзера.
Поўны экран недаступны ў гэтым браўзеры.
Скапіраваць спасылку-запрашэнне
Спасылка-запрашэнне скапіяваная
Не ўдалося скапіраваць спасылку-запрашэнне
Гульня абноўленая
На серверы ўсталяваная старэйшая версія гульні
НІХТО НЕ ФІНІШАВАЎ: ЗАЕЗД СКАСАВАНЫ
СЦЯГ ЗАЕЗДУ ЗНОЎ НА МЕСЦЫ
ЗАРАЗ НЯМА КАМУ БІЦЦА (АБО НЯМА МАШЫНЫ, ЗА ЯКУЮ МОЖНА БІЦЦА)
УДАР — A · УДАР НОГАЙ — Z · БЛОК — S · КІДОК — X · СТАНЬЦЕ НА МЕСЦЫ, КАБ РАЗВЯРНУЦЦА ДА САПЕРНІКА
{name} ВЫКЛІКАЕ ВАС НА БІТВУ
{name} АДХІЛІЎ ВЫКЛІК
АДЗІН З УДЗЕЛЬНІКАЎ ВАШАЙ БАНДЫ ПАВАЛЕНЫ
САЮЗНІК У КАМАНДЗЕ · АТРЯД {n}/3
ПАЛІЦЫЯ ЗГУБІЛА ВАША АПІСАННЕ
БОТЫ {n} · СКЛАДАНАСЦЬ {skill}
УДЗЕЛЬНІКІ БАНДЫ: ГУДЗІЦЕ (H), КАБ ІХ ПАДАБРАЦЬ
ЧАКАЕМ, КАЛІ {name} ПРЫМЕ ВЫКЛІК НА «{what}»…
{name} ВЫКЛІКАЕ ВАС НА «{what}»!
«{what}» З {name}?
АДМЯНІЦЬ
⏸ АБОДВА НА ПАЎЗЕ · ВЫРАШАЕ ЁН
ГУЛЬЦОЎ ЗАРАЗ: {n}
ГУЛЬЦОЎ: {n} · {city}.{waiting}
ЯШЧЭ {n} ЧАКАЮЦЬ НА СТАРТАВЫМ ЭКРАНЕ.
{host} — ГАСПАДАР І ВЫБІРАЕ ГОРАД. МОЖНА ГУЛЯЦЬ АБО ПАЧАКАЦЬ.
НАСТУПНЫ МАТЧ ПРАЗ {n}
ЗАСТАЛОСЯ {time} · ДА {frags} ФРАГАЎ
ФРАГІ {score} / {target}
ГУЛЬНЯ АБНОЎЛЕНА
СЕРВЕР ПЕРАЗАПУШЧАНЫ
ЗЛУЧЭННЕ СТРАНЧАНА
АДКЛЮЧАНА ({code})
{reason} · ПОВТОРНАЕ ПАДКЛЮЧЭННЕ…
Гульню абноўлена ({version}).
На серверы працуе стары код ({version}) замест версіі старонкі ({current}), таму горад будзе адрознівацца.
Перазапуск сервера з версіяй {version}… старонка хутка перазагрузіцца.
Новых файлаў на серверы пакуль няма (версія {version}): спачатку загрузіце архіў, потым паспрабуйце зноў.
Гэты сервер не можа перазапусціцца сам — перазапусціце яго ўручную.
Запыт на перазапуск ужо адпраўлены. Пачакайце некалькі секунд, а потым абнавіце старонку.
Сервер занадта стары для перазапуску адсюль. Перазапусціце праграму ў cPanel (Setup Node.js App → Restart).
НАВІЧОК
ЛЁГКІ
ВУЛІЧНЫ
ЦЯЖКІ
ПСІХО
`),
    pl: pack(`
Wieloosobowy chaos · prosto w przeglądarce
Kradnij auta, wszczynaj bójki i rozjeżdżaj ruch czołgiem.
TWOJE IMIĘ
Twoje imię
DOŁĄCZ DO MIASTA
● Ktoś już gra
NOWE MIASTO
GRA
POKÓJ ONLINE
SOLO
BOTY
Bez botów
Z botami
POZIOM
MIASTO
Małe
Średnie
Duże
WYSPY
Brak
Jedna
Dwie
NA ULICE ▶
⌨ JAK GRAĆ ▸
🏆 TABELA WYNIKÓW
EKRAN
Pełny ekran
Okno
GRACZ
FRAGI
ZGONY
PING
DŹWIĘK: WŁ.
DŹWIĘK: WYŁ.
JĘZYK GŁOSU: ROSYJSKI
JĘZYK GŁOSU: ANGIELSKI
NARRATOR: WŁ.
NARRATOR: WYŁ.
🎙 ODSŁUCHAJ 8 ROSYJSKICH KWESTII
🎙 ODTWARZANIE ROSYJSKICH GŁOSÓW…
ROSYJSKIE GŁOSY NIEDOSTĘPNE
RADIO SAMOCHODOWE: WŁ.
RADIO SAMOCHODOWE: WYŁ.
PORA: DZIEŃ
PORA: NOC
PORA: DZIEŃ I NOC
POLICJA: WŁ.
POLICJA: WYŁ.
PEŁNY EKRAN
WYJDŹ Z PEŁNEGO EKRANU
ZRESTARTUJ MECZ
KLIKNIJ PONOWNIE: RESTART DLA WSZYSTKICH
WRÓĆ DO MENU GŁÓWNEGO
🥊 WALKA NA PIĘŚCI
👊 ULICZNA BIJATYKA
WRÓĆ NA ULICE
GŁOŚNOŚĆ
EFEKTY
GŁOSY
RADIO
GRAFIKA
AUTO
OSTRO
SZYBKO
KLAWISZE
WALKA NA PIĘŚCI?
⏸ OBOJE PAUZUJĄ · DECYDUJE PIERWSZA ODPOWIEDŹ
WALCZ
ODEJDŹ
ROZŁĄCZONO
POŁĄCZ PONOWNIE
Napisz… (Enter — wyślij, Esc — anuluj)
JĘZYK INTERFEJSU
NARRATORA MOŻNA WYŁĄCZYĆ W USTAWIENIACH
Głos narratora można wyłączyć w ustawieniach.
Szukanie innych graczy…
Grasz przeciw botom, nikt inny nie dołącza.
Gra online jest niedostępna w tym widoku — grasz z botami.
Nikogo tu jeszcze nie ma. Otwórz tę stronę, aby dołączyć do miasta.
JESTEŚ HOSTEM: twoje ustawienia określają miasto dla wszystkich.
Serwer jest pusty. Jesteś hostem i wybierasz miasto.
Małe miasto
Średnie miasto
Duże miasto
z jedną wyspą
z dwiema wyspami
bez botów
bot
boty
Narratora można wyłączyć w ustawieniach.
Nie udało się włączyć pełnego ekranu. Użyj przycisku przeglądarki.
Pełny ekran jest niedostępny w tej przeglądarce.
Kopiuj link zaproszenia
Link zaproszenia skopiowany
Nie udało się skopiować linku zaproszenia
Gra została zaktualizowana
Serwer uruchamia starszą wersję gry
NIKT NIE UKOŃCZYŁ: WYŚCIG ODWOŁANY
FLAGA WYŚCIGU ZNÓW JEST NA MIEJSCU
TERAZ NIE MA Z KIM WALCZYĆ (ALBO NIE MA AUTA, O KTÓRE MOŻNA WALCZYĆ)
CIOŚNIJ A · KOPNIJ Z · BLOKUJ S · RZUĆ X · STAŃ, ABY ZWRÓCIĆ SIĘ DO PRZECIWNIKA
{name} WYZWYWA CIĘ NA WALKĘ
{name} ODRZUCIŁ WYZWANIE
KTOŚ Z TWOJEJ EKIPY ZOSTAŁ POKONANY
CZŁONEK EKIPY DOŁĄCZYŁ · EKIPA {n}/3
POLICJA STRACIŁA TWÓJ RYSOPIS
BOTY {n} · POZIOM {skill}
CZŁONKOWIE GANGU: ZATRĄB (H), ABY ICH ZABRAĆ
CZEKAMY, AŻ {name} PRZYJMIE WYZWANIE DO {what}…
{name} WYZYWA CIĘ NA {what}!
{what} Z {name}?
ODWOŁAJ
⏸ OBOJE PAUZUJECIE · DECYDUJE DRUGA OSOBA
GRAJĄCYCH TERAZ: {n}
GRACZY: {n} · {city}.{waiting}
JESZCZE {n} OSÓB CZEKA NA EKRANIE STARTOWYM.
{host} JEST GOSPODARZEM I WYBIERA MIASTO. MOŻESZ GRAĆ LUB POCZEKAĆ.
NASTĘPNY MECZ ZA {n}
POZOSTAŁO {time} · DO {frags} FRAGÓW
FRAGI {score} / {target}
GRA ZOSTAŁA ZAKTUALIZOWANA
SERWER URUCHOMIONO PONOWNIE
POŁĄCZENIE UTRACONE
ROZŁĄCZONO ({code})
{reason} · PONOWNE ŁĄCZENIE…
Gra została zaktualizowana ({version}).
Serwer używa starszego kodu ({version}) niż ta strona ({current}), więc miasto będzie inne.
Ponowne uruchamianie serwera z wersją {version}… strona za chwilę się przeładuje.
Nowych plików nie ma jeszcze na serwerze (wersja {version}): najpierw wgraj archiwum, a potem spróbuj ponownie.
Ten serwer nie może uruchomić się ponownie samodzielnie — uruchom go ręcznie.
Prośba o restart została już wysłana. Odczekaj kilka sekund i odśwież stronę.
Ten serwer jest zbyt stary, by uruchomić go ponownie stąd. Zrestartuj aplikację w cPanel (Setup Node.js App → Restart).
NOWICJUSZ
ŁATWY
ULICZNY
TRUDNY
SZALEŃCZY
`),
    cs: pack(`
Multiplayerový chaos · přímo v prohlížeči
Krádeže aut, rvačky a rozdrcený provoz pod pásy tanku.
VAŠE JMÉNO
Vaše jméno
VSTOUPIT DO MĚSTA
● Někdo už hraje
NOVÉ MĚSTO
HRA
ONLINE MÍSTNOST
SÓLO
BOTS
Bez botů
S boty
OBTÍŽNOST
MĚSTO
Malé
Střední
Velké
OSTROVY
Žádné
Jeden
Dva
DO ULIC ▶
⌨ JAK HRÁT ▸
🏆 ŽEBŘÍČEK
OBRAZOVKA
Celá obrazovka
Okno
HRÁČ
FRAGY
SMRTI
PING
ZVUK: ZAP.
ZVUK: VYP.
JAZYK HLASU: RUŠTINA
JAZYK HLASU: ANGLIČTINA
KOMENTÁTOR: ZAP.
KOMENTÁTOR: VYP.
🎙 PŘEHRÁT 8 RUSKÝCH HLÁŠEK
🎙 PŘEHRÁVAJÍ SE RUSKÉ HLÁŠKY…
RUSKÉ HLÁŠKY NEJSOU PŘIPRAVENÉ
AUTORÁDIO: ZAP.
AUTORÁDIO: VYP.
ČAS: DEN
ČAS: NOC
ČAS: DEN A NOC
POLICIE: ZAP.
POLICIE: VYP.
CELÁ OBRAZOVKA
UKONČIT CELOU OBRAZOVKU
RESTARTOVAT ZÁPAS
KLIKNĚTE ZNOVU: RESTART PRO VŠECHNY
ZPĚT DO HLAVNÍ NABÍDKY
🥊 PĚSTNÍ SOUBOJ
👊 ULIČNÍ BITKA
ZPĚT DO ULIC
HLASITOST
EFEKTY
HLASY
RÁDIO
GRAFIKA
AUTO
OSTRÁ
RYCHLÁ
KLÁVESY
PĚSTNÍ SOUBOJ?
⏸ OBA PAUZUJÍ · ROZHODNE PRVNÍ ODPOVĚĎ
BOJOVAT
ODEJÍT
ODPOJENO
ZKUSIT ZNOVU
Napište… (Enter odešle, Esc zruší)
JAZYK ROZHRANÍ
HLAS KOMENTÁTORA LZE VYPNOUT V NASTAVENÍ
Hlas komentátora lze vypnout v nastavení.
Hledají se další hráči…
Hrajete proti botům, nikdo další se nepřipojí.
Online hra tu není dostupná — hrajete proti botům.
Zatím tu nikdo není. Otevřete stránku a připojte se k městu.
JSTE HOSTITEL: vaše volby určují město pro všechny.
Server je prázdný. Jste hostitel a vybíráte město.
Malé město
Střední město
Velké město
s jedním ostrovem
se dvěma ostrovy
bez botů
bot
boti
Hlas komentátora můžete vypnout v nastavení.
Celou obrazovku se nepodařilo zapnout. Použijte ovládání prohlížeče.
Celá obrazovka není v tomto prohlížeči dostupná.
Kopírovat pozvánku
Pozvánka zkopírována
Pozvánku se nepodařilo zkopírovat
Hra byla aktualizována
Server používá starší verzi hry
NIKDO NEDOJEL: ZÁVOD ZRUŠEN
ZÁVODNÍ VLAJKA JE ZPĚT NA MÍSTĚ
TEĎ NENÍ S KÝM BOJOVAT (NEBO NENÍ O CO AUTO, KVŮLI KTERÉMU SE PRÁT)
ÚDER A · KOP Z · KRYT S · HOD X · ZŮSTAŇ STÁT, ABYS SE OTOČIL K PROTIVNÍKOVI
{name} TĚ VYZÝVÁ K BITCE
{name} VÝZVU ODMÍTL
NĚKDO Z TVÉ PARTY PADL
ČLEN PARTY SE PŘIDAL · PARTA {n}/3
POLICIE ZTRATILA TVŮJ POPIS
BOTI {n} · OBTÍŽNOST {skill}
ČLENOVÉ GANGU: ZATROUB (H), ABYS JE NABRAL
ČEKÁME, AŽ {name} PŘIJME VÝZVU NA {what}…
{name} TĚ VYZÝVÁ NA {what}!
{what} S HRÁČEM {name}?
ZRUŠIT
⏸ OBA MAJÍ PAUZU · ROZHODNE ON
PRÁVĚ HRAJE: {n}
HRÁČŮ: {n} · {city}.{waiting}
DALŠÍ {n} ČEKAJÍ NA STARTOVNÍ OBRAZOVCE.
{host} JE HOSTITEL A VYBÍRÁ MĚSTO. MŮŽEŠ HRÁT NEBO POČKAT.
DALŠÍ ZÁPAS ZA {n}
ZBÝVÁ {time} · DO {frags} FRAGŮ
FRAGY {score} / {target}
HRA BYLA AKTUALIZOVÁNA
SERVER BYL RESTARTOVÁN
PŘIPOJENÍ ZTRACENO
ODPOJENO ({code})
{reason} · ZNOVU SE PŘIPOJUJE…
Hra byla aktualizována ({version}).
Server používá starší kód ({version}) než tato stránka ({current}), město se proto bude lišit.
Server se restartuje s verzí {version}… stránka se za chvíli znovu načte.
Nové soubory na serveru ještě nejsou (verze {version}): nejdřív nahraj archiv a pak to zkus znovu.
Tento server se nemůže restartovat sám — restartuj ho ručně.
Žádost o restart už byla odeslána. Počkej několik sekund a obnov stránku.
Tento server je příliš starý na restart odtud. Restartuj aplikaci v cPanel (Setup Node.js App → Restart).
ZAČÁTEČNÍK
LEHKÝ
ULIČNÍK
TĚŽKÝ
ŠÍLENEC
`),
    sk: pack(`
Multiplayerový chaos · priamo v prehliadači
Kradni autá, vyvolávaj bitky a drv dopravu tankom.
VAŠE MENO
Vaše meno
VSTÚPIŤ DO MESTA
● Niekto už hrá
NOVÉ MESTO
HRA
ONLINE MIESTNOSŤ
SÓLO
BOTI
Bez botov
S botmi
OBTIAŽNOSŤ
MESTO
Malé
Stredné
Veľké
OSTROVY
Žiadne
Jeden
Dva
DO ULÍC ▶
⌨ AKO HRAŤ ▸
🏆 REBRÍČEK
OBRAZOVKA
Celá obrazovka
Okno
HRÁČ
FRAGY
ÚMRTIA
PING
ZVUK: ZAP.
ZVUK: VYP.
JAZYK HLASU: RUŠTINA
JAZYK HLASU: ANGLIČTINA
KOMENTÁTOR: ZAP.
KOMENTÁTOR: VYP.
🎙 PREHRAŤ 8 RUSKÝCH HLÁŠOK
🎙 PREHRÁVAJÚ SA RUSKÉ HLÁŠKY…
RUSKÉ HLÁŠKY NIE SÚ PRIPRAVENÉ
AUTORÁDIO: ZAP.
AUTORÁDIO: VYP.
ČAS: DEŇ
ČAS: NOC
ČAS: DEŇ A NOC
POLÍCIA: ZAP.
POLÍCIA: VYP.
CELÁ OBRAZOVKA
UKONČIŤ CELÚ OBRAZOVKU
REŠTARTOVAŤ ZÁPAS
KLIKNITE ZNOVA: REŠTART PRE VŠETKÝCH
SPÄŤ DO HLAVNEJ PONUKY
🥊 PÄSTNÝ SÚBOJ
👊 ULIČNÁ BITKA
SPÄŤ DO ULÍC
HLASITOSŤ
EFEKTY
HLASY
RÁDIO
GRAFIKA
AUTO
OSTRÁ
RÝCHLA
KLÁVESY
PÄSTNÝ SÚBOJ?
⏸ OBAJA PAUZUJÚ · ROZHODNE PRVÁ ODPOVEĎ
BOJOVAŤ
ODÍSŤ
ODPOJENÉ
ZNOVU PRIPOJIŤ
Napíšte… (Enter odošle, Esc zruší)
JAZYK ROZHRANIA
HLAS KOMENTÁTORA SA DÁ VYPNÚŤ V NASTAVENIACH
Hlas komentátora sa dá vypnúť v nastaveniach.
Hľadajú sa ďalší hráči…
Hráte proti botom, nikto ďalší sa nepripojí.
Online hra tu nie je dostupná — hráte proti botom.
Zatiaľ tu nikto nie je. Otvorte stránku a pripojte sa k mestu.
STE HOSTITEĽ: vaše voľby určujú mesto pre všetkých.
Server je prázdny. Ste hostiteľ a vyberáte mesto.
Malé mesto
Stredné mesto
Veľké mesto
s jedným ostrovom
s dvoma ostrovmi
bez botov
bot
boti
Hlas komentátora sa dá vypnúť v nastaveniach.
Nepodarilo sa zapnúť celú obrazovku. Použite ovládanie prehliadača.
Celá obrazovka nie je v tomto prehliadači dostupná.
Kopírovať pozvánku
Pozvánka skopírovaná
Pozvánku sa nepodarilo skopírovať
Hra bola aktualizovaná
Server používa staršiu verziu hry
NIKTO NEDOKONČIL: PRETEK ZRUŠENÝ
PRETEKÁRSKA VLAJKA JE OPÄŤ NA MIESTE
TERAZ NIE JE S KÝM BOJOVAŤ (ALEBO NIE JE O ČO AUTO, KVÔLI KTORÉMU SA HÁDAŤ)
ÚDER A · KOP Z · BLOK S · HOD X · ZOSTAŇ STÁŤ, ABY SI SA OTOČIL K SÚPEROVI
{name} ŤA VYZÝVA NA BITKU
{name} VÝZVU ODMIETOL
NIEKTO Z TVOJEJ PARTIE PADOL
ČLEN PARTIE SA PRIDAL · PARTIA {n}/3
POLÍCIA STRATILA TVOJ OPIS
BOTI {n} · OBTIAŽNOSŤ {skill}
ČLENOVIA GANGU: ZATRÚB (H), ABY SI ICH NABRAL
ČAKÁME, KÝM {name} PRIJME VÝZVU NA {what}…
{name} ŤA VYZÝVA NA {what}!
{what} S HRÁČOM {name}?
ZRUŠIŤ
⏸ OBAJA MAJÚ PAUZU · ROZHODNE ON
PRÁVE HRÁ: {n}
HRÁČOV: {n} · {city}.{waiting}
ĎALŠÍ {n} ČAKAJÚ NA ŠTARTOVACEJ OBRAZOVKE.
{host} JE HOSTITEĽ A VYBERÁ MESTO. MÔŽEŠ HRAŤ ALEBO POČKAŤ.
ĎALŠÍ ZÁPAS O {n}
ZOSTÁVA {time} · DO {frags} FRAGOV
FRAGY {score} / {target}
HRA BOLA AKTUALIZOVANÁ
SERVER BOL REŠTARTOVANÝ
SPOJENIE STRATENÉ
ODPOJENÉ ({code})
{reason} · ZNOVA SA PRIPÁJA…
Hra bola aktualizovaná ({version}).
Server používa starší kód ({version}) než táto stránka ({current}), mesto sa preto bude líšiť.
Server sa reštartuje s verziou {version}… stránka sa o chvíľu znovu načíta.
Nové súbory na serveri ešte nie sú (verzia {version}): najprv nahraj archív a potom to skús znova.
Tento server sa nemôže reštartovať sám — reštartuj ho ručne.
Žiadosť o reštart už bola odoslaná. Počkaj niekoľko sekúnd a obnov stránku.
Tento server je príliš starý na reštart odtiaľto. Reštartuj aplikáciu v cPanel (Setup Node.js App → Restart).
ZAČIATOČNÍK
ĽAHKÝ
ULIČNÍK
ŤAŽKÝ
ŠIALENEC
`),
    bg: pack(`
Многопотребителски хаос · направо в браузъра
Кради коли, започвай сбивания и мачкай трафика с танк.
ВАШЕТО ИМЕ
Вашето име
ВЛЕЗ В ГРАДА
● Някой вече играе
НОВ ГРАД
ИГРА
ОНЛАЙН СТАЯ
САМОСТОЯТЕЛНО
БОТОВЕ
Без ботове
С ботове
ТРУДНОСТ
ГРАД
Малък
Среден
Голям
ОСТРОВИ
Няма
Един
Два
НА УЛИЦАТА ▶
⌨ КАК СЕ ИГРАЕ ▸
🏆 КЛАСИРАНЕ
ЕКРАН
На цял екран
Прозорец
ИГРАЧ
ФРАГОВЕ
СМЪРТИ
ПИНГ
ЗВУК: ВКЛ.
ЗВУК: ИЗКЛ.
ЕЗИК НА ГЛАСА: РУСКИ
ЕЗИК НА ГЛАСА: АНГЛИЙСКИ
ДИКТОР: ВКЛ.
ДИКТОР: ИЗКЛ.
🎙 ПУСНИ 8 РУСКИ РЕПЛИКИ
🎙 РУСКИТЕ ГЛАСОВЕ СЕ ПУСНАТ…
РУСКИТЕ ГЛАСОВЕ НЕ СА ГОТОВИ
АВТОРАДИО: ВКЛ.
АВТОРАДИО: ИЗКЛ.
ВРЕМЕ: ДЕН
ВРЕМЕ: НОЩ
ВРЕМЕ: ДЕН И НОЩ
ПОЛИЦИЯ: ВКЛ.
ПОЛИЦИЯ: ИЗКЛ.
ЦЯЛ ЕКРАН
ИЗХОД ОТ ЦЯЛ ЕКРАН
РЕСТАРТИРАЙ МАЧА
НАТИСНИ ОТНОВО: РЕСТАРТ ЗА ВСИЧКИ
КЪМ ГЛАВНОТО МЕНЮ
🥊 БОЙ С ЮМРУЦИ
👊 УЛИЧНО СБИВАНЕ
НАЗАД КЪМ УЛИЦИТЕ
СИЛА НА ЗВУКА
ЕФЕКТИ
ГЛАСОВЕ
РАДИО
ГРАФИКА
АВТО
ЯСНА
БЪРЗА
КЛАВИШИ
БОЙ С ЮМРУЦИ?
⏸ И ДВАМАТА СА НА ПАУЗА · ПЪРВИЯТ ОТГОВОР РЕШАВА
БИЙ СЕ
ТРЪГНИ СИ
ВРЪЗКАТА Е ПРЕКЪСНАТА
СВЪРЖИ СЕ ОТНОВО
Кажи нещо… (Enter изпраща, Esc отменя)
ЕЗИК НА ИНТЕРФЕЙСА
ДИКТОРЪТ МОЖЕ ДА СЕ ИЗКЛЮЧИ ОТ НАСТРОЙКИТЕ
Гласът на диктора може да се изключи от настройките.
Търсят се други играчи…
Играеш срещу ботове, без други играчи.
Онлайн играта не е достъпна тук — играеш срещу ботове.
Още няма никого. Отвори страницата, за да се присъединиш към града.
ТИ СИ ХОСТ: твоите настройки определят града за всички.
Сървърът е празен. Ти си хостът и избираш града.
Малък град
Среден град
Голям град
с един остров
с два острова
без ботове
бот
бота
Дикторът може да се изключи от настройките.
Целият екран не се отвори. Използвай бутона на браузъра.
Целият екран не е наличен в този браузър.
Копирай покана
Поканата е копирана
Поканата не можа да се копира
Играта е актуализирана
Сървърът работи с по-стара версия на играта
НИКОЙ НЕ ФИНИШИРА: СЪСТЕЗАНИЕТО Е ОТМЕНЕНО
ФЛАГЪТ НА СЪСТЕЗАНИЕТО Е ОТНОВО НА МЯСТО
СЕГА НЯМА С КОГО ДА СЕ БИЕШ (ИЛИ НЯМА КОЛА, ЗА КОЯТО ДА СЕ КАРАТЕ)
УДАР A · РИТНИ Z · БЛОК S · ХВЪРЛИ X · СПРИ, ЗА ДА СЕ ОБЪРНЕШ КЪМ ПРОТИВНИКА
{name} ТЕ ПРЕДИЗВИКВА НА БОЙ
{name} ОТКАЗА ПРЕДИЗВИКАТЕЛСТВОТО
ЧЛЕН НА БАНДАТА ТИ Е ПОВАЛЕН
СЪЮЗНИК В ОТБОРА · ОТБОР {n}/3
ПОЛИЦИЯТА ИЗГУБИ ОПИСАНИЕТО ТИ
БОТОВЕ {n} · ТРУДНОСТ {skill}
ЧЛЕНОВЕ НА БАНДАТА: НАТИСНИ КЛАКСОНА (H), ЗА ДА ГИ ВЗЕМЕШ
ЧАКАМЕ {name} ДА ПРИЕМЕ ПРЕДИЗВИКАТЕЛСТВОТО ЗА {what}…
{name} ТЕ ПРЕДИЗВИКВА НА {what}!
{what} С {name}?
ОТМЕНИ
⏸ И ДВАМАТА СТЕ НА ПАУЗА · ТОЙ РЕШАВА
ИГРАЯТ СЕГА: {n}
ИГРАЧИ: {n} · {city}.{waiting}
ОЩЕ {n} ЧАКАТ НА СТАРТОВИЯ ЕКРАН.
{host} Е ДОМАКИНЪТ И ИЗБИРА ГРАДА. МОЖЕШ ДА ИГРАЕШ ИЛИ ДА ИЗЧАКАШ.
СЛЕДВАЩ МАЧ СЛЕД {n}
ОСТАВАТ {time} · ДО {frags} ФРАГА
ФРАГОВЕ {score} / {target}
ИГРАТА Е ОБНОВЕНА
СЪРВЪРЪТ Е РЕСТАРТИРАН
ВРЪЗКАТА Е ПРЕКЪСНАТА
ИЗКЛЮЧЕН ({code})
{reason} · ПОВТОРНО СВЪРЗВАНЕ…
Играта е обновена ({version}).
Сървърът използва по-стар код ({version}) от тази страница ({current}), затова градът ще е различен.
Сървърът се рестартира с версия {version}… страницата ще се презареди след малко.
Новите файлове още не са на сървъра (версия {version}): първо качи архива, после опитай пак.
Този сървър не може да се рестартира сам — рестартирай го ръчно.
Заявка за рестарт вече е изпратена. Изчакай няколко секунди и презареди страницата.
Този сървър е твърде стар за рестарт оттук. Рестартирай приложението в cPanel (Setup Node.js App → Restart).
НОВАК
ЛЕСЕН
УЛИЧЕН
ТРУДЕН
ПСИХО
`),
    mk: pack(`
Мултиплеер хаос · директно во прелистувачот
Кради автомобили, почнувај тепачки и гази сообраќај со тенк.
ВАШЕ ИМЕ
Вашето име
ВЛЕЗИ ВО ГРАДОТ
● Некој веќе игра
НОВ ГРАД
ИГРА
ОНЛАЈН СОБА
СОЛО
БОТОВИ
Без ботови
Со ботови
ТЕЖИНА
ГРАД
Мал
Среден
Голем
ОСТРОВИ
Нема
Еден
Два
НА УЛИЦА ▶
⌨ КАКО СЕ ИГРА ▸
🏆 РАНГ-ЛИСТА
ЕКРАН
Цел екран
Прозорец
ИГРАЧ
ФРАГОВИ
СМРТНИ СЛУЧАИ
ПИНГ
ЗВУК: ВКЛ.
ЗВУК: ИСКЛ.
ЈАЗИК НА ГЛАСОТ: РУСКИ
ЈАЗИК НА ГЛАСОТ: АНГЛИСКИ
СПИКЕР: ВКЛ.
СПИКЕР: ИСКЛ.
🎙 ПУШТИ 8 РУСКИ РЕПЛИКИ
🎙 СЕ ПУШТААТ РУСКИТЕ ГЛАСОВИ…
РУСКИТЕ ГЛАСОВИ НЕ СЕ ПОДГОТВЕНИ
АВТО-РАДИО: ВКЛ.
АВТО-РАДИО: ИСКЛ.
ВРЕМЕ: ДЕН
ВРЕМЕ: НОЌ
ВРЕМЕ: ДЕН И НОЌ
ПОЛИЦИЈА: ВКЛ.
ПОЛИЦИЈА: ИСКЛ.
ЦЕЛ ЕКРАН
ИЗЛЕЗ ОД ЦЕЛ ЕКРАН
РЕСТАРТИРАЈ НАТПРЕВАР
КЛИКНИ ПОВТОРНО: РЕСТАРТ ЗА СИТЕ
КОН ГЛАВНОТО МЕНИ
🥊 БОРБА СО ТУПАНИЦИ
👊 УЛИЧНА ТЕПАЧКА
НАЗАД НА УЛИЦИТЕ
ЈАЧИНА НА ЗВУКОТ
ЕФЕКТИ
ГЛАСОВИ
РАДИО
ГРАФИКА
АВТО
ОСТРО
БРЗО
ТАСТЕРИ
БОРБА СО ТУПАНИЦИ?
⏸ ДВАЈЦАТА СЕ НА ПАУЗА · ОДЛУЧУВА ПРВИОТ ОДГОВОР
БОРИ СЕ
ОДИ СИ
ВРСКАТА Е ПРЕКИНАТА
ПОВТОРНО ПОВРЗУВАЊЕ
Кажи нешто… (Enter за испраќање, Esc за откажување)
ЈАЗИК НА ИНТЕРФЕЈСОТ
ГЛАСОТ НА СПИКЕРОТ МОЖЕ ДА СЕ ИСКЛУЧИ ВО ПОСТАВКИТЕ
Гласот на спикерот може да се исклучи во поставките.
Се бараат други играчи…
Играеш против ботови, без други играчи.
Онлајн играта не е достапна тука — играш против ботови.
Сè уште нема никој. Отвори ја страницата за да се приклучиш во градот.
ТИ СИ ДОМАЌИН: твоите избори го одредуваат градот за сите.
Серверот е празен. Ти си домаќин и го избираш градот.
Мал град
Среден град
Голем град
со еден остров
со два острова
без ботови
бот
ботови
Гласот на спикерот може да се исклучи во поставките.
Не можев да отворам цел екран. Користи ја контролата на прелистувачот.
Целиот екран не е достапен во овој прелистувач.
Копирај линк за покана
Линкот за покана е копиран
Линкот за покана не можеше да се копира
Играта е ажурирана
Серверот користи постара верзија на играта
НИКОЈ НЕ ЗАВРШИ: ТРКАТА Е ОТКАЖАНА
ЗНАМЕТО НА ТРКАТА Е ПОВТОРНО НА МЕСТО
СЕГА НЕМА СО КОГО ДА СЕ ТЕПАШ (ИЛИ НЕМА АВТО ЗА КОЕ ДА СЕ КАРАТЕ)
УДРИ A · КИКНИ Z · БЛОКИРАЈ S · ФРЛИ X · ЗАСТАНИ ЗА ДА СЕ СВРТИШ КОН ПРОТИВНИКОТ
{name} ТЕ ПРЕДИЗВИКУВА НА ТЕПАЧКА
{name} ГО ОДБИ ПРЕДИЗВИКОТ
ЧЛЕН ОД ТВОЈАТА БАНДА Е ПОВАЛЕН
СОЈУЗНИК ВО ЕКИПАТА · ЕКИПА {n}/3
ПОЛИЦИЈАТА ГО ИЗГУБИ ТВОЈОТ ОПИС
БОТОВИ {n} · ТЕЖИНА {skill}
ЧЛЕНОВИ НА БАНДАТА: СВИРНИ (H) ЗА ДА ГИ ЗЕМЕШ
ЧЕКАМЕ {name} ДА ГО ПРИФАТИ ПРЕДИЗВИКОТ ЗА {what}…
{name} ТЕ ПРЕДИЗВИКУВА НА {what}!
{what} СО {name}?
ОТКАЖИ
⏸ ДВАЈЦАТА СТЕ НА ПАУЗА · ТОЈ ОДЛУЧУВА
ИГРАЧИ СЕГА: {n}
ИГРАЧИ: {n} · {city}.{waiting}
УШТЕ {n} ЧЕКААТ НА ПОЧЕТНИОТ ЕКРАН.
{host} Е ДОМАЌИН И ГО ИЗБИРА ГРАДОТ. МОЖЕШ ДА ИГРАШ ИЛИ ДА ПОЧЕКАШ.
СЛЕДЕН НАТПРЕВАР ЗА {n}
ОСТАНУВААТ {time} · ДО {frags} ФРАГОВИ
ФРАГОВИ {score} / {target}
ИГРАТА Е АЖУРИРАНА
СЕРВЕРОТ Е РЕСТАРТИРАН
ВРСКАТА Е ИЗГУБЕНА
ИСКЛУЧЕНО ({code})
{reason} · ПОВТОРНО ПОВРЗУВАЊЕ…
Играта е ажурирана ({version}).
Серверот користи постар код ({version}) од оваа страница ({current}), па градот ќе биде различен.
Серверот се рестартира со верзијата {version}… страницата наскоро ќе се вчита повторно.
Новите датотеки сè уште не се на серверот (верзија {version}): прво постави ја архивата, па обиди се повторно.
Овој сервер не може сам да се рестартира — рестартирај го рачно.
Барањето за рестартирање е испратено. Почекај неколку секунди, па освежи ја страницата.
Овој сервер е премногу стар за рестартирање одовде. Рестартирај ја апликацијата во cPanel (Setup Node.js App → Restart).
ПОЧЕТНИК
ЛЕСЕН
УЛИЧЕН
ТЕЖОК
ПСИХО
`),
    'sr-Cyrl': pack(`
Хаос за више играча · директно у прегледачу
Кради аутомобиле, започињи туче и гази саобраћај тенком.
ВАШЕ ИМЕ
Ваше име
УЂИ У ГРАД
● Неко већ игра
НОВИ ГРАД
ИГРА
ОНЛАЈН СОБА
СОЛО
БОТОВИ
Без ботова
Са ботовима
ТЕЖИНА
ГРАД
Мали
Средњи
Велики
ОСТРВА
Нема
Једно
Два
НА УЛИЦУ ▶
⌨ КАКО СЕ ИГРА ▸
🏆 ТАБЕЛА РЕЗУЛТАТА
ЕКРАН
Цео екран
Прозор
ИГРАЧ
ФРАГОВИ
СМРТИ
ПИНГ
ЗВУК: УКЉ.
ЗВУК: ИСКЉ.
ЈЕЗИК ГЛАСА: РУСКИ
ЈЕЗИК ГЛАСА: ЕНГЛЕСКИ
СПИКЕР: УКЉ.
СПИКЕР: ИСКЉ.
🎙 ПУСТИ 8 РУСКИХ РЕПЛИКА
🎙 ПУШТАЈУ СЕ РУСКИ ГЛАСОВИ…
РУСКИ ГЛАСОВИ НИСУ СПРЕМНИ
АУТО-РАДИО: УКЉ.
АУТО-РАДИО: ИСКЉ.
ВРЕМЕ: ДАН
ВРЕМЕ: НОЋ
ВРЕМЕ: ДАН И НОЋ
ПОЛИЦИЈА: УКЉ.
ПОЛИЦИЈА: ИСКЉ.
ЦЕО ЕКРАН
ИЗАЂИ ИЗ ЦЕЛОГ ЕКРАНА
ПОНОВО ПОКРЕНИ МЕЧ
КЛИКНИ ПОНОВО: ПОНОВНО ПОКРЕТАЊЕ ЗА СВЕ
НАЗАД У ГЛАВНИ МЕНИ
🥊 ТУЧА ПЕСНИЦАМА
👊 УЛИЧНА ТУЧА
НАЗАД НА УЛИЦУ
ЈАЧИНА ЗВУКА
ЕФЕКТИ
ГЛАСОВИ
РАДИО
ГРАФИКА
АУТО
ОШТРО
БРЗО
ТАСТЕРИ
ТУЧА ПЕСНИЦАМА?
⏸ ОБОЈЕ ПАУЗИРАЈУ · ПРВИ ОДГОВОР ОДЛУЧУЈЕ
БОРИ СЕ
ОДУСТАНИ
ВЕЗА ЈЕ ПРЕКИНУТА
ПОНОВО СЕ ПОВЕЖИ
Реци нешто… (Enter шаље, Esc отказује)
ЈЕЗИК ИНТЕРФЕЈСА
ГЛАС СПИКЕРА МОЖЕ ДА СЕ ИСКЉУЧИ У ПОДЕШАВАЊИМА
Глас спикера може да се искључи у подешавањима.
Тражимо друге играче…
Играш против ботова, нико други се не придружује.
Онлајн игра није доступна овде — играш против ботова.
Овде још нема никога. Отвори страницу да се придружиш граду.
ТИ СИ ДОМАЋИН: твоје поставке одређују град за све.
Сервер је празан. Ти си домаћин и бираш град.
Мали град
Средњи град
Велики град
са једним острвом
са два острва
без ботова
бот
ботови
Глас спикера може да се искључи у подешавањима.
Није могуће отворити цео екран. Користи контролу прегледача.
Цео екран није доступан у овом прегледачу.
Копирај позивни линк
Позивни линк је копиран
Није могуће копирати позивни линк
Игра је ажурирана
Сервер користи старију верзију игре
НИКО НИЈЕ ЗАВРШИО: ТРКА ОТКАЗАНА
ЗАСТАВИЦА ЗА ТРКУ ЈЕ ПОНОВО НА МЕСТУ
САДА НЕМА С КИМ ДА СЕ ТУЧЕШ (ИЛИ НЕМА АУТА ОКО КОЈЕГ БИ СЕ СВАЂАЛИ)
УДАРИ A · ШУТНИ Z · БЛОКИРАЈ S · БАЦИ X · СТАНИ ДА СЕ ОКРЕНЕШ ПРЕМА ПРОТИВНИКУ
{name} ТЕ ИЗАЗИВА НА ТУЧУ
{name} ЈЕ ОДБИО ИЗАЗОВ
НЕКО ИЗ ТВОЈЕ ЕКИПЕ ЈЕ ПАО
САИГРАЧ У ЕКИПИ · ЕКИПА {n}/3
ПОЛИЦИЈА ЈЕ ИЗГУБИЛА ТВОЈ ОПИС
БОТОВИ {n} · ТЕЖИНА {skill}
ЧЛАНОВИ БАНДЕ: ЗАТРУБИ (H) ДА ИХ ПОВЕЗЕШ
ЧЕКАМО ДА {name} ПРИХВАТИ ИЗАЗОВ ЗА {what}…
{name} ТЕ ИЗАЗИВА НА {what}!
{what} СА {name}?
ОТКАЖИ
⏸ ОБОЈЕ СТЕ НА ПАУЗИ · ОН ОДЛУЧУЈЕ
ИГРАЧА САДА: {n}
ИГРАЧА: {n} · {city}.{waiting}
ЈОШ {n} ЧЕКА НА ПОЧЕТНОМ ЕКРАНУ.
{host} ЈЕ ДОМАЋИН И БИРА ГРАД. МОЖЕШ ДА ИГРАШ ИЛИ ДА САЧЕКАШ.
СЛЕДЕЋИ МЕЧ ЗА {n}
ПРЕОСТАЛО {time} · ДО {frags} ФРАГОВА
ФРАГОВИ {score} / {target}
ИГРА ЈЕ АЖУРИРАНА
СЕРВЕР ЈЕ ПОНОВО ПОКРЕНУТ
ВЕЗА ЈЕ ИЗГУБЉЕНА
ПРЕКИНУТА ВЕЗА ({code})
{reason} · ПОНОВНО ПОВЕЗИВАЊЕ…
Игра је ажурирана ({version}).
Сервер користи старији код ({version}) од ове странице ({current}), па ће град бити другачији.
Сервер се поново покреће са верзијом {version}… страница ће се ускоро поново учитати.
Нове датотеке још нису на серверу (верзија {version}): прво отпреми архиву, па покушај поново.
Овај сервер не може сам да се поново покрене — покрени га ручно.
Захтев за поновно покретање је послат. Сачекај неколико секунди, па освежи страницу.
Овај сервер је престар за поновно покретање одавде. Поново покрени апликацију у cPanel (Setup Node.js App → Restart).
ПОЧЕТНИК
ЛАКО
УЛИЧАР
ТЕШКО
ПСИХО
`),
    hr: pack(`
Višeigrački kaos · izravno u pregledniku
Kradite automobile, započnite tučnjave i pregazite promet tenkom.
VAŠE IME
Vaše ime
UĐI U GRAD
● Netko već igra
NOVI GRAD
IGRA
ONLINE SOBA
SOLO
BOTOVI
Bez botova
S botovima
TEŽINA
GRAD
Mali
Srednji
Veliki
OTOCI
Nema
Jedan
Dva
NA ULICU ▶
⌨ KAKO IGRATI ▸
🏆 LJESTVICA
ZASLON
Cijeli zaslon
Prozor
IGRAČ
FRAGOVI
SMRTI
PING
ZVUK: UKLJ.
ZVUK: ISKLJ.
JEZIK GLASA: RUSKI
JEZIK GLASA: ENGLESKI
NARATOR: UKLJ.
NARATOR: ISKLJ.
🎙 POSLUŠAJ 8 RUSKIH REPLIKA
🎙 REPRODUCIRAJU SE RUSKI GLASOVI…
RUSKI GLASOVI NISU SPREMNI
AUTORADIO: UKLJ.
AUTORADIO: ISKLJ.
VRIJEME: DAN
VRIJEME: NOĆ
VRIJEME: DAN I NOĆ
POLICIJA: UKLJ.
POLICIJA: ISKLJ.
CIJELI ZASLON
IZAĐI IZ CIJELOG ZASLONA
PONOVNO POKRENI MEČ
KLIKNITE PONOVNO: PONOVNO POKRETANJE ZA SVE
POVRATAK U GLAVNI IZBORNIK
🥊 TUČNJAVA ŠAKAMA
👊 ULIČNA TUČNJAVA
NAZAD NA ULICU
GLASNOĆA
EFEKTI
GLASOVI
RADIO
GRAFIKA
AUTO
OŠTRO
BRZO
TIPKE
TUČNJAVA ŠAKAMA?
⏸ OBOJE PAUZIRAJU · ODLUČUJE PRVI ODGOVOR
BORI SE
ODUSTANI
VEZA PREKINUTA
PONOVNO SE POVEŽI
Reci nešto… (Enter šalje, Esc odustaje)
JEZIK SUČELJA
NARATOR SE MOŽE ISKLJUČITI U POSTAVKAMA
Glas naratora može se isključiti u postavkama.
Traže se drugi igrači…
Igrate protiv botova, nitko se drugi ne pridružuje.
Online igra nije dostupna ovdje — igrate protiv botova.
Još nema nikoga. Otvorite stranicu da se pridružite gradu.
TI SI DOMAĆIN: tvoje postavke određuju grad za sve.
Poslužitelj je prazan. Ti si domaćin i biraš grad.
Mali grad
Srednji grad
Veliki grad
s jednim otokom
s dva otoka
bez botova
bot
botovi
Narator se može isključiti u postavkama.
Nije moguće otvoriti cijeli zaslon. Upotrijebite kontrolu preglednika.
Cijeli zaslon nije dostupan u ovom pregledniku.
Kopiraj poveznicu za poziv
Poveznica za poziv je kopirana
Nije moguće kopirati poveznicu za poziv
Igra je ažurirana
Poslužitelj koristi stariju verziju igre
NITKO NIJE ZAVRŠIO: UTRKA OTKAZANA
ZASTAVICA UTRKE PONOVNO JE NA MJESTU
SADA SE NEMA S KIM BORITI (ILI NEMA AUTA OKO KOJEG SE MOŽE POSVAĐATI)
UDARI A · ŠUTNI Z · BLOKIRAJ S · BACI X · STANI DA SE OKRENEŠ PREMA SUPARNIKU
{name} TE IZAZIVA NA TUČNJAVU
{name} JE ODBIO IZAZOV
NETKO IZ TVOJE EKIPE JE PAO
ČLAN EKIPE SE PRIDRUŽIO · EKIPA {n}/3
POLICIJA JE IZGUBILA TVOJ OPIS
BOTOVI {n} · TEŽINA {skill}
ČLANOVI BANDE: ZATURIRAJ (H) DA IH POVEZEŠ
ČEKAMO DA {name} PRIHVATI IZAZOV ZA {what}…
{name} TE IZAZIVA NA {what}!
{what} S IGRAČEM {name}?
ODUSTANI
⏸ OBOJE STE NA PAUZI · ON ODLUČUJE
IGRAČA SADA: {n}
IGRAČA: {n} · {city}.{waiting}
JOŠ {n} ČEKA NA POČETNOM ZASLONU.
{host} JE DOMAĆIN I BIRA GRAD. MOŽEŠ IGRATI ILI PRIČEKATI.
SLJEDEĆA UTAKMICA ZA {n}
PREOSTALO {time} · DO {frags} FRAGOVA
FRAGOVI {score} / {target}
IGRA JE AŽURIRANA
POSLUŽITELJ JE PONOVNO POKRENUT
VEZA JE IZGUBLJENA
PREKINUTA VEZA ({code})
{reason} · PONOVNO POVEZIVANJE…
Igra je ažurirana ({version}).
Poslužitelj koristi stariji kod ({version}) od ove stranice ({current}), pa će grad biti drukčiji.
Poslužitelj se ponovno pokreće s verzijom {version}… stranica će se uskoro ponovno učitati.
Nove datoteke još nisu na poslužitelju (verzija {version}): prvo prenesi arhivu, pa pokušaj ponovno.
Ovaj se poslužitelj ne može sam ponovno pokrenuti — pokreni ga ručno.
Zahtjev za ponovnim pokretanjem već je poslan. Pričekaj nekoliko sekundi pa osvježi stranicu.
Ovaj je poslužitelj prestar za ponovno pokretanje odavde. Ponovno pokreni aplikaciju u cPanel (Setup Node.js App → Restart).
POČETNIK
LAKO
ULIČNO
TEŠKO
PSIHO
`),
    bs: pack(`
Višeigrački haos · direktno u pregledniku
Kradite automobile, započnite tuče i gazite saobraćaj tenkom.
VAŠE IME
Vaše ime
UĐI U GRAD
● Neko već igra
NOVI GRAD
IGRA
ONLINE SOBA
SOLO
BOTOVI
Bez botova
S botovima
TEŽINA
GRAD
Mali
Srednji
Veliki
OTOCI
Nema
Jedan
Dva
NA ULICU ▶
⌨ KAKO IGRATI ▸
🏆 RANG-LISTA
EKRAN
Cijeli ekran
Prozor
IGRAČ
FRAGOVI
SMRTI
PING
ZVUK: UKLJ.
ZVUK: ISKLJ.
JEZIK GLASA: RUSKI
JEZIK GLASA: ENGLESKI
NARATOR: UKLJ.
NARATOR: ISKLJ.
🎙 POSLUŠAJ 8 RUSKIH REPLIKA
🎙 PUŠTAJU SE RUSKI GLASOVI…
RUSKI GLASOVI NISU SPREMNI
AUTORADIO: UKLJ.
AUTORADIO: ISKLJ.
VRIJEME: DAN
VRIJEME: NOĆ
VRIJEME: DAN I NOĆ
POLICIJA: UKLJ.
POLICIJA: ISKLJ.
CIJELI EKRAN
IZAĐI IZ CIJELOG EKRANA
PONOVO POKRENI MEČ
KLIKNITE PONOVO: PONOVNO POKRETANJE ZA SVE
NAZAD NA GLAVNI MENI
🥊 TUČA PESNICAMA
👊 ULIČNA TUČA
NAZAD NA ULICU
GLASNOĆA
EFEKTI
GLASOVI
RADIO
GRAFIKA
AUTO
OŠTRO
BRZO
TIPKE
TUČA PESNICAMA?
⏸ OBOJE PAUZIRAJU · ODLUČUJE PRVI ODGOVOR
BORI SE
ODUSTANI
VEZA PREKINUTA
PONOVO SE POVEŽI
Reci nešto… (Enter šalje, Esc odustaje)
JEZIK SUČELJA
NARATOR SE MOŽE ISKLJUČITI U POSTAVKAMA
Glas naratora može se isključiti u postavkama.
Traže se drugi igrači…
Igrate protiv botova, niko drugi se ne pridružuje.
Online igra nije dostupna ovdje — igrate protiv botova.
Još nema nikoga. Otvorite stranicu da se pridružite gradu.
TI SI DOMAĆIN: tvoje postavke određuju grad za sve.
Server je prazan. Ti si domaćin i biraš grad.
Mali grad
Srednji grad
Veliki grad
s jednim ostrvom
sa dva ostrva
bez botova
bot
botovi
Narator se može isključiti u postavkama.
Nije moguće otvoriti cijeli ekran. Koristite kontrolu preglednika.
Cijeli ekran nije dostupan u ovom pregledniku.
Kopiraj link poziva
Link poziva je kopiran
Nije moguće kopirati link poziva
Igra je ažurirana
Server koristi stariju verziju igre
NIKO NIJE ZAVRŠIO: UTRKA OTKAZANA
ZASTAVICA UTRKE JE PONOVO NA MJESTU
SADA NEMA S KIM DA SE BIJEŠ (ILI NEMA AUTA OKO KOJEG SE MOŽE SVAĐATI)
UDARI A · ŠUTNI Z · BLOKIRAJ S · BACI X · STANI DA SE OKRENEŠ PREMA PROTIVNIKU
{name} TE IZAZIVA NA TUČU
{name} JE ODBIO IZAZOV
NEKO IZ TVOJE EKIPE JE PAO
ČLAN EKIPE SE PRIDRUŽIO · EKIPA {n}/3
POLICIJA JE IZGUBILA TVOJ OPIS
BOTOVI {n} · TEŽINA {skill}
ČLANOVI BANDE: ZATURIRAJ (H) DA IH POVEŽEŠ
ČEKAMO DA {name} PRIHVATI IZAZOV ZA {what}…
{name} TE IZAZIVA NA {what}!
{what} S IGRAČEM {name}?
ODUSTANI
⏸ OBOJE STE NA PAUZI · ON ODLUČUJE
IGRAČA SADA: {n}
IGRAČA: {n} · {city}.{waiting}
JOŠ {n} ČEKA NA POČETNOM EKRANU.
{host} JE DOMAĆIN I BIRA GRAD. MOŽEŠ IGRATI ILI SAČEKATI.
SLJEDEĆA UTAKMICA ZA {n}
PREOSTALO {time} · DO {frags} FRAGOVA
FRAGOVI {score} / {target}
IGRA JE AŽURIRANA
SERVER JE PONOVO POKRENUT
VEZA JE IZGUBLJENA
PREKINUTA VEZA ({code})
{reason} · PONOVNO POVEZIVANJE…
Igra je ažurirana ({version}).
Server koristi stariji kod ({version}) od ove stranice ({current}), pa će grad biti drugačiji.
Server se ponovo pokreće s verzijom {version}… stranica će se uskoro ponovo učitati.
Novi fajlovi još nisu na serveru (verzija {version}): prvo postavi arhivu, pa pokušaj ponovo.
Ovaj server ne može sam da se ponovo pokrene — pokreni ga ručno.
Zahtjev za ponovnim pokretanjem je već poslan. Sačekaj nekoliko sekundi, pa osvježi stranicu.
Ovaj server je prestar za ponovno pokretanje odavde. Ponovo pokreni aplikaciju u cPanel (Setup Node.js App → Restart).
POČETNIK
LAKO
ULIČNO
TEŠKO
PSIHO
`),
    sl: pack(`
Večigralski kaos · neposredno v brskalniku
Kradite avtomobile, začnite pretepe in zmečkajte promet s tankom.
VAŠE IME
Vaše ime
VSTOPI V MESTO
● Nekdo že igra
NOVO MESTO
IGRA
SPLETNA SOBA
SOLO
BOTI
Brez botov
Z boti
TEŽAVNOST
MESTO
Majhno
Srednje
Veliko
OTOKI
Brez
Eden
Dva
NA ULICE ▶
⌨ KAKO IGRATI ▸
🏆 LESTVICA
ZASLON
Celozaslonsko
Okno
IGRALEC
FRAGI
SMRTI
PING
ZVOK: VKL.
ZVOK: IZKL.
JEZIK GLASU: RUŠČINA
JEZIK GLASU: ANGLEŠČINA
NAPOVEDOVALEC: VKL.
NAPOVEDOVALEC: IZKL.
🎙 PREDVAJAJ 8 RUSKIH REPLIK
🎙 PREDVAJANJE RUSKIH GLASOV…
RUSKI GLASOVI NISO PRIPRAVLJENI
AVTORADIO: VKL.
AVTORADIO: IZKL.
ČAS: DAN
ČAS: NOČ
ČAS: DAN IN NOČ
POLICIJA: VKL.
POLICIJA: IZKL.
CELOZASLONSKO
ZAPUSTI CELOZASLONSKI NAČIN
ZNOVA ZAŽENI TEKMO
KLIKNI ŠE ENKRAT: PONOVNI ZAGON ZA VSE
NAZAJ V GLAVNI MENI
🥊 BOKSARSKI BOJ
👊 ULIČNI PRETEP
NAZAJ NA ULICE
GLASNOST
UČINKI
GLASOVI
RADIO
GRAFIKA
SAMODEJNO
OSTRO
HITRO
TIPKE
BOKSARSKI BOJ?
⏸ OBA STA NA PAVZI · ODLOČI PRVI ODGOVOR
BORI SE
ODIDI
POVEZAVA PREKINJENA
ZNOVA SE POVEŽI
Povej nekaj… (Enter pošlje, Esc prekliče)
JEZIK VMESNIKA
NAPOVEDOVALEC JE LAHKO IZKLOPLJEN V NASTAVITVAH
Govor napovedovalca lahko izklopite v nastavitvah.
Iščem druge igralce…
Igraš proti botom, nihče drug se ne pridruži.
Spletno igranje tukaj ni na voljo — igraš proti botom.
Tukaj še ni nikogar. Odpri stran in se pridruži mestu.
TI SI GOSTITELJ: tvoje nastavitve določajo mesto za vse.
Strežnik je prazen. Ti si gostitelj in izbereš mesto.
Majhno mesto
Srednje mesto
Veliko mesto
z enim otokom
z dvema otokoma
brez botov
bot
boti
Napovedovalca lahko izklopite v nastavitvah.
Celozaslonskega načina ni bilo mogoče vklopiti. Uporabi kontrolnik brskalnika.
Celozaslonski način v tem brskalniku ni na voljo.
Kopiraj povezavo za povabilo
Povezava za povabilo je kopirana
Povezave za povabilo ni bilo mogoče kopirati
Igra je posodobljena
Strežnik uporablja starejšo različico igre
NIHČE NI KONČAL: DIRKA JE ODPOVEDANA
ZASTAVICA DIRKE JE SPET NA MESTU
ZDAJ SE NIMAŠ S KOM BORITI (ALI NI AVTA, ZARADI KATEREGA BI SE PREPIRALI)
UDARI A · BRCAJ Z · BLOKIRAJ S · VRZI X · STOJ NA MESTU, DA SE OBRNEŠ PROTI NASPROTNIKU
{name} TE IZZIVA NA PRETEP
{name} JE ZAVRNIL IZZIV
NEKDO IZ TVOJE EKIPE JE PADAL
ČLAN EKIPE SE JE PRIDRUŽIL · EKIPA {n}/3
POLICIJA JE IZGUBILA TVOJ OPIS
BOTI {n} · TEŽAVNOST {skill}
ČLANI GANGU: POHUPAJ (H), DA JIH POBEREŠ
ČAKAMO, DA {name} SPREJME IZZIV ZA {what}…
{name} TE IZZIVA NA {what}!
{what} Z IGRALCEM {name}?
PREKLIČI
⏸ OBA STA NA ODMORU · ON ODLOČI
IGRAJO ZDAJ: {n}
IGRALCEV: {n} · {city}.{waiting}
ŠE {n} JIH ČAKA NA ZAČETNEM ZASLONU.
{host} JE GOSTITELJ IN IZBERE MESTO. LAHKO IGRAŠ ALI POČAKAŠ.
NASLEDNJA TEKMA ČEZ {n}
OSTANE {time} · DO {frags} FRAGOV
FRAGI {score} / {target}
IGRA JE POSODOBLJENA
STREŽNIK JE ZNOVA ZAGNAN
POVEZAVA JE PREKINJENA
PREKINJENO ({code})
{reason} · PONOVNO POVEZOVANJE…
Igra je posodobljena ({version}).
Strežnik uporablja starejšo kodo ({version}) kot ta stran ({current}), zato bo mesto drugačno.
Strežnik se znova zaganja z različico {version}… stran se bo kmalu znova naložila.
Novih datotek še ni na strežniku (različica {version}): najprej naloži arhiv, nato poskusi znova.
Tega strežnika ni mogoče znova zagnati samodejno — zaženi ga ročno.
Zahteva za ponovni zagon je že poslana. Počakaj nekaj sekund in osveži stran.
Ta strežnik je prestar za ponovni zagon od tukaj. Znova zaženi aplikacijo v cPanel (Setup Node.js App → Restart).
ZAČETNIK
LAHKO
ULIČNO
TEŽKO
PSIHO
`),
  };

  // Serbian Latin, Montenegrin and minority Slavic standards follow the closest orthographic base.
  const toLatin = (s) => s.replace(/[А-Яа-яЂђЈјЉљЊњЋћЏџ]/g, (ch) => ({
    А:'A', Б:'B', В:'V', Г:'G', Д:'D', Ђ:'Đ', Е:'E', Ж:'Ž', З:'Z', И:'I', Ј:'J', К:'K', Л:'L', Љ:'Lj', М:'M', Н:'N', Њ:'Nj', О:'O', П:'P', Р:'R', С:'S', Т:'T', Ћ:'Ć', У:'U', Ф:'F', Х:'H', Ц:'C', Ч:'Č', Џ:'Dž', Ш:'Š',
    а:'a', б:'b', в:'v', г:'g', д:'d', ђ:'đ', е:'e', ж:'ž', з:'z', и:'i', ј:'j', к:'k', л:'l', љ:'lj', м:'m', н:'n', њ:'nj', о:'o', п:'p', р:'r', с:'s', т:'t', ћ:'ć', у:'u', ф:'f', х:'h', ц:'c', ч:'č', џ:'dž', ш:'š',
  }[ch] || ch));
  const derived = (base, tweak) => Object.fromEntries(KEYS.map((key, i) => [key, tweak ? tweak(PACKS[base][key], i) : PACKS[base][key]]));
  PACKS['sr-Latn'] = derived('sr-Cyrl', toLatin);
  PACKS.cnr = derived('sr-Latn', (s) => s.replace(/srpski/gi, 'crnogorski'));
  PACKS.hsb = derived('cs');
  PACKS.dsb = derived('pl');
  PACKS.rue = derived('uk');
  PACKS.csb = derived('pl');
  PACKS.szl = derived('pl');

  const EXTRA_KEYS = [
    'Street-fighter brawls', 'Helicopters', 'A tank', 'Boat races',
    'Call people in!', 'Sends a phone alert to everyone following', 'in the ntfy app:',
    "wants a game. Who's in?", '(One every 2 minutes.)',
    'Kills', 'Matches won', 'Races won', 'Fights won', 'Best score', 'Time played',
    'Voices: original English + Russian AI dub · v',
    'Arrows', 'move / drive ·', 'fire ·', 'jump, or handbrake in a car', 'get in/out of car ·',
    'switch weapon, car weapons too ·', 'horn ·', 'next radio station ·', 'radio on/off ·', 'time of day',
    'menu & scores (hold it to leave fullscreen) ·', 'turn the turret (tank, boat, fire truck) ·', 'chat ·', 'mute',
    'Keep stealing the same car back and forth and it ends in a', 'fist fight', ': best of three rounds',
    'Walk / drive', 'Jump / handbrake', 'Get in / out, car-jack', 'Previous / next weapon (fists too), car weapons too',
    "Accept / turn down a fist fight when you're offered one", 'Horn (next to gang members: pick them up for your crew)',
    'Next radio station', 'Radio on / off', 'Day / night / cycle', 'Chat', 'This menu',
    'Turn the turret (tank and boat): hold Tab and steer the gun with the arrows',
    'Punch', 'Kick', 'Jump / crouch', 'Uppercut', 'Sweep', 'Hubcap toss', 'Flying knee', 'Spin heel',
    'Street combo', 'FINISH HIM', 'Car crush', 'Sky high (close)', 'Fire starter', 'ESC closes this menu',
    'You were sent back here after a minute without touching anything.',
    'RESPAWN IN {n}', 'OUT OF AMMO: FISTS ONLY - FIND A CRATE', 'MUTED', 'RECONNECTED',
    'RADIO ON', 'RADIO OFF', 'DAYTIME', 'NIGHT TIME', 'DAY + NIGHT CYCLE', 'RADIO: {station}',
    'BOT', 'RELOAD', 'RESTART SERVER', 'Asking the server to restart…',
    'The game has been updated', 'The game server is running older code',
    'full resolution, drops it if frames start to stutter', 'running at {percent}% resolution to keep it smooth',
    'always full resolution', 'low resolution, no water shimmer',
  ];
  const extraPack = (lines) => {
    const values = lines.trim().split('\n');
    if (values.length !== EXTRA_KEYS.length) console.error('[RoxTown i18n] extra pack length mismatch:', values.length, 'expected', EXTRA_KEYS.length);
    return Object.fromEntries(EXTRA_KEYS.map((key, i) => [key, values[i] || key]));
  };
  const EXTRA = {
    ru: extraPack(`
Уличные драки
Вертолёты
Танк
Гонки на катерах
Позови друзей!
Отправляет уведомление всем, кто следит за
в приложении ntfy:
Хочешь сыграть. Кто с нами?
(Раз в две минуты.)
Убийства
Победы в матчах
Победы в гонках
Победы в драках
Лучший счёт
Время в игре
Голоса на английском + русский ИИ-дубляж · версия
Стрелки
ходить / ехать ·
стрелять ·
прыжок или ручной тормоз в машине
сесть в машину / выйти ·
сменить оружие, включая оружие машин ·
гудок ·
следующая радиостанция ·
радио вкл. / выкл. ·
время суток
меню и счёт (удерживайте Esc, чтобы выйти из полного экрана) ·
повернуть башню (танк, катер, пожарная машина) ·
чат ·
без звука
Воруй одну и ту же машину по очереди — и начнётся
кулачный бой
: до двух побед
Ходить / ехать
Прыжок / ручной тормоз
Сесть / выйти, угон
Предыдущее / следующее оружие (включая кулаки и оружие машин)
Принять бой или отказаться, когда вас вызывают
Гудок (рядом с членами банды — позвать их в команду)
Следующая радиостанция
Радио вкл. / выкл.
День / ночь / смена времени
Чат
Это меню
Повернуть башню (танк и катер): удерживайте Tab и наводите орудие стрелками
Удар
Пинок
Прыжок / пригнуться
Апперкот
Подсечка
Бросок колпака
Летящее колено
Крутящийся удар
Комбо в уличной драке
Добей его
Раздавить машиной
Подбросить высоко (вблизи)
Поджечь
Нажмите Esc, чтобы закрыть меню
Вы вернулись сюда после минуты бездействия.
ВОЗРОЖДЕНИЕ ЧЕРЕЗ {n}
НЕТ ПАТРОНОВ: ТОЛЬКО КУЛАКИ — НАЙДИТЕ ЯЩИК
БЕЗ ЗВУКА
СНОВА В СЕТИ
РАДИО ВКЛ.
РАДИО ВЫКЛ.
ДЕНЬ
НОЧЬ
СМЕНА ДНЯ И НОЧИ
РАДИО: {station}
БОТ
ПЕРЕЗАГРУЗИТЬ
ПЕРЕЗАПУСТИТЬ СЕРВЕР
Запрашиваем перезапуск сервера…
Игра обновлена
На сервере запущена старая версия игры
полное разрешение; снизим, если начнутся рывки
разрешение {percent}%, чтобы игра не тормозила
всегда полное разрешение
низкое разрешение без мерцания воды
`),
    uk: extraPack(`
Вуличні бійки
Гелікоптери
Танк
Перегони на катерах
Поклич друзів!
Надсилає сповіщення всім, хто стежить за
у застосунку ntfy:
Хочеш зіграти. Хто з нами?
(Раз на дві хвилини.)
Вбивства
Перемоги в матчах
Перемоги в перегонах
Перемоги в бійках
Найкращий рахунок
Час у грі
Англійські голоси + російський ШІ-дубляж · версія
Стрілки
ходити / їхати ·
стріляти ·
стрибок або ручне гальмо в машині
сісти в машину / вийти ·
змінити зброю, також зброю машин ·
сигнал ·
наступна радіостанція ·
радіо: увімк. / вимк. ·
час доби
меню та рахунок (утримуйте Esc, щоб вийти з повного екрана) ·
повертати башту (танк, катер, пожежна машина) ·
чат ·
без звуку
Забирай ту саму машину по черзі — і почнеться
кулачний бій
: до двох перемог
Ходити / їхати
Стрибок / ручне гальмо
Сісти / вийти, викрасти авто
Попередня / наступна зброя (також кулаки й зброя машин)
Прийняти бій або відмовитися, коли тебе викликають
Сигнал (поруч із бандою — покликати їх у команду)
Наступна радіостанція
Радіо: увімк. / вимк.
День / ніч / зміна часу
Чат
Це меню
Повертати башту (танк і катер): утримуй Tab і наводь гармату стрілками
Удар
Удар ногою
Стрибок / присісти
Аперкот
Підсічка
Кинути ковпак
Летюче коліно
Обертальний удар
Комбо у вуличній бійці
Добий його
Розчавити машиною
Підкинути високо (зблизька)
Підпалити
Натисни Esc, щоб закрити меню
Вас повернули сюди після хвилини бездіяльності.
ВІДРОДЖЕННЯ ЗА {n}
НЕМАЄ НАБОЇВ: ЛИШЕ КУЛАКИ — ЗНАЙДІТЬ ЯЩИК
БЕЗ ЗВУКУ
ЗНОВУ В МЕРЕЖІ
РАДІО УВІМК.
РАДІО ВИМК.
ДЕНЬ
НІЧ
ЗМІНА ДНЯ І НОЧІ
РАДІО: {station}
БОТ
ПЕРЕЗАВАНТАЖИТИ
ПЕРЕЗАПУСТИТИ СЕРВЕР
Запитуємо перезапуск сервера…
Гру оновлено
На сервері запущено старішу версію гри
повна роздільність; знизимо, якщо з’являться затримки
роздільність {percent}%, щоб гра не гальмувала
завжди повна роздільність
низька роздільність без мерехтіння води
`),
    be: extraPack(`
Вулічныя бойкі
Верталёты
Танк
Гонкі на катэрах
Пакліч сяброў!
Дасылае апавяшчэнне ўсім, хто сочыць за
у праграме ntfy:
Хочаш згуляць. Хто з намі?
(Раз на дзве хвіліны.)
Забойствы
Перамогі ў матчах
Перамогі ў гонках
Перамогі ў бойках
Найлепшы рахунак
Час у гульні
Англійскія галасы + рускі ШІ-дабляж · версія
Стрэлкі
хадзіць / ехаць ·
страляць ·
скачок ці ручны тормаз у машыне
сесці ў машыну / выйсці ·
змяніць зброю, таксама зброю машын ·
сігнал ·
наступная радыёстанцыя ·
радыё: укл. / выкл. ·
час сутак
меню і рахунак (утрымлівайце Esc, каб выйсці з поўнага экрана) ·
паварочваць вежу (танк, катэр, пажарная машына) ·
чат ·
без гуку
Забірай тую самую машыну па чарзе — і пачнецца
кулачны бой
: да дзвюх перамог
Хадзіць / ехаць
Скачок / ручны тормаз
Сесці / выйсці, угнаць машыну
Папярэдняя / наступная зброя (таксама кулакі і зброя машын)
Прыняць бойку або адмовіцца, калі цябе выклічуць
Сігнал (побач з бандай — паклікаць іх у каманду)
Наступная радыёстанцыя
Радыё: укл. / выкл.
Дзень / ноч / змена часу
Чат
Гэтае меню
Паварочваць вежу (танк і катэр): утрымлівай Tab і наводзь гармату стрэлкамі
Удар
Удар нагой
Скачок / прысесці
Аперкот
Падсечка
Кінуць каўпак
Лятучае калена
Круцільны ўдар
Камбінацыя ў вулічнай бойцы
Дабі яго
Раздушыць машынай
Падкінуць высока (зблізку)
Падпаліць
Націсні Esc, каб закрыць меню
Вас вярнулі сюды пасля хвіліны без дзеянняў.
АДРАДЖЭННЕ ПРАЗ {n}
НЯМА ПАТРОНАЎ: ТОЛЬКІ КУЛАКІ — ЗНАЙДЗІЦЕ СКРЫНЮ
БЕЗ ГУКУ
ЗНОЎ У СЕТЦЫ
РАДЫЁ ЎКЛ.
РАДЫЁ ВЫКЛ.
ДЗЕНЬ
НОЧ
ЗМЕНА ДНЯ І НОЧЫ
РАДЫЁ: {station}
БОТ
ПЕРАЗАГРУЗІЦЬ
ПЕРАЗАПУСЦІЦЬ СЕРВЕР
Запытваем перазапуск сервера…
Гульня абноўлена
На серверы працуе старая версія гульні
поўная раздзяляльнасць; знізім, калі пачнуцца рыўкі
раздзяляльнасць {percent}%, каб гульня працавала плаўна
заўсёды поўная раздзяляльнасць
нізкая раздзяляльнасць без мігацення вады
`),
    pl: extraPack(`
Uliczne bójki
Helikoptery
Czołg
Wyścigi łodzi
Zaproś znajomych!
Wysyła powiadomienie do wszystkich obserwujących
w aplikacji ntfy:
Chcesz zagrać. Kto dołącza?
(Raz na dwie minuty.)
Zabójstwa
Wygrane mecze
Wygrane wyścigi
Wygrane bójki
Najlepszy wynik
Czas gry
Angielskie głosy + rosyjski dubbing AI · wersja
Strzałki
chodzenie / jazda ·
strzał ·
skok lub hamulec ręczny w samochodzie
wsiadanie / wysiadanie z auta ·
zmiana broni, także broni samochodu ·
klakson ·
następna stacja radiowa ·
radio wł. / wył. ·
porę dnia
menu i wyniki (przytrzymaj Esc, aby wyjść z pełnego ekranu) ·
obracanie wieżyczki (czołg, łódź, wóz strażacki) ·
czat ·
wycisz
Kradnijcie sobie ten sam samochód na zmianę, a zacznie się
pojedynek na pięści
: do dwóch zwycięstw
Chodzenie / jazda
Skok / hamulec ręczny
Wsiądź / wysiądź, kradzież auta
Poprzednia / następna broń (także pięści i broń samochodu)
Przyjmij pojedynek lub odmów, gdy ktoś cię wyzwie
Klakson (przy członkach gangu: zwerbuj ich do ekipy)
Następna stacja radiowa
Radio wł. / wył.
Dzień / noc / cykl
Czat
To menu
Obracaj wieżyczkę (czołg i łódź): przytrzymaj Tab i celuj strzałkami
Uderzenie
Kopnięcie
Skok / kucnięcie
Podbródkowy
Podcięcie
Rzut kołpakiem
Latające kolano
Obrotowe kopnięcie
Kombinacja uliczna
DOBIJ GO
Zmiażdżenie autem
Wysoko w górę (z bliska)
Podpalacz
Naciśnij Esc, aby zamknąć menu
Po minucie bezczynności wrócono do tego ekranu.
ODRODZENIE ZA {n}
BRAK AMUNICJI: TYLKO PIĘŚCI — ZNAJDŹ SKRZYNIĘ
WYCISZONO
PONOWNIE POŁĄCZONO
RADIO WŁ.
RADIO WYŁ.
DZIEŃ
NOC
CYKL DNIA I NOCY
RADIO: {station}
BOT
ODŚWIEŻ
URUCHOM SERWER PONOWNIE
Prośba o ponowne uruchomienie serwera…
Gra została zaktualizowana
Serwer używa starszej wersji gry
pełna rozdzielczość; obniżymy ją, gdy pojawią się przycięcia
rozdzielczość {percent}%, aby gra działała płynnie
zawsze pełna rozdzielczość
niska rozdzielczość bez migotania wody
`),
    cs: extraPack(`
Pouliční rvačky
Vrtulníky
Tank
Závody motorových člunů
Pozvi přátele!
Odešle upozornění všem, kteří sledují
v aplikaci ntfy:
Chceš si zahrát. Kdo jde do toho?
(Jednou za dvě minuty.)
Zabití
Vyhrané zápasy
Vyhrané závody
Vyhrané rvačky
Nejlepší skóre
Čas hraní
Anglické hlasy + ruský dabing AI · verze
Šipky
chůze / jízda ·
střelba ·
skok nebo ruční brzda v autě
nastoupit / vystoupit z auta ·
přepnout zbraň, také zbraně aut ·
klakson ·
další rozhlasová stanice ·
rádio zap. / vyp. ·
denní doba
menu a skóre (podržením Esc opustíš celou obrazovku) ·
otáčet věží (tank, člun, hasičské auto) ·
chat ·
ztlumit
Když si budete navzájem krást stejné auto, začne
pěstní souboj
: na dvě vítězství
Chůze / jízda
Skok / ruční brzda
Nastoupit / vystoupit, ukrást auto
Předchozí / další zbraň (i pěsti a zbraně aut)
Přijmi souboj, nebo ho odmítni, když tě někdo vyzve
Klakson (vedle členů gangu: přiber je do týmu)
Další rozhlasová stanice
Rádio zap. / vyp.
Den / noc / cyklus
Chat
Toto menu
Otáčej věží (tank a člun): podrž Tab a zamiř dělo šipkami
Úder
Kop
Skok / skrčit se
Zvedák
Podmet
Hození poklice
Létající koleno
Točivý kop
Pouliční kombinace
DORAŽ HO
Rozmáčknutí autem
Vzhůru (zblízka)
Zapálit
Stisknutím Esc zavřeš toto menu
Po minutě nečinnosti ses vrátil sem.
ZNOVU SE OBJEVÍŠ ZA {n}
DOŠLA MUNICE: JEN PĚSTI — NAJDI BEDNU
ZTLUMENO
ZNOVU PŘIPOJENO
RÁDIO ZAP.
RÁDIO VYP.
DEN
NOC
STŘÍDÁNÍ DNE A NOCI
RÁDIO: {station}
BOT
ZNOVU NAČÍST
RESTARTOVAT SERVER
Požadavek na restart serveru…
Hra byla aktualizována
Server používá starší verzi hry
plné rozlišení; sníží se, pokud začne obraz cukat
rozlišení {percent} %, aby hra běžela plynule
vždy plné rozlišení
nízké rozlišení bez mihotání vody
`),
    sk: extraPack(`
Pouličné bitky
Vrtuľníky
Tank
Preteky motorových člnov
Pozvi priateľov!
Pošle upozornenie všetkým, ktorí sledujú
v aplikácii ntfy:
Chceš si zahrať. Kto sa pridá?
(Raz za dve minúty.)
Zabitia
Vyhrané zápasy
Vyhrané preteky
Vyhrané bitky
Najlepšie skóre
Čas hrania
Anglické hlasy + ruský dabing AI · verzia
Šípky
chôdza / jazda ·
streľba ·
skok alebo ručná brzda v aute
nastúpiť / vystúpiť z auta ·
prepnúť zbraň, aj zbrane áut ·
klaksón ·
ďalšia rozhlasová stanica ·
rádio zap. / vyp. ·
čas dňa
menu a skóre (podrž Esc, ak chceš opustiť celú obrazovku) ·
otáčať vežou (tank, čln, hasičské auto) ·
chat ·
stíšiť
Keď si budete navzájom kradnúť to isté auto, začne sa
pästný súboj
: na dve víťazstvá
Chôdza / jazda
Skok / ručná brzda
Nastúpiť / vystúpiť, ukradnúť auto
Predchádzajúca / ďalšia zbraň (aj päste a zbrane áut)
Prijmi súboj alebo odmietni výzvu
Klaksón (pri členoch gangu: vezmi ich do tímu)
Ďalšia rozhlasová stanica
Rádio zap. / vyp.
Deň / noc / cyklus
Chat
Toto menu
Otáčaj vežou (tank a čln): podrž Tab a mier delom šípkami
Úder
Kop
Skok / skrčiť sa
Zdvihák
Podmet
Hod puklicou
Lietajúce koleno
Točivý kop
Pouličné kombo
DORAZ HO
Rozpučenie autom
Do výšky (zblízka)
Zapáliť
Stlačením Esc zavrieš toto menu
Po minúte nečinnosti si sa vrátil sem.
ZNOVU SA OBJAVÍŠ O {n}
DOŠLA MUNÍCIA: IBA PÄSTE — NÁJDI DEBEDU
STÍŠENÉ
ZNOVA PRIPOJENÉ
RÁDIO ZAP.
RÁDIO VYP.
DEŇ
NOC
STRIEDANIE DŇA A NOCI
RÁDIO: {station}
BOT
ZNOVA NAČÍTAŤ
REŠTARTOVAŤ SERVER
Žiadosť o reštart servera…
Hra bola aktualizovaná
Server používa staršiu verziu hry
plné rozlíšenie; zníži sa, ak obraz začne trhať
rozlíšenie {percent} %, aby hra bežala plynulo
vždy plné rozlíšenie
nízke rozlíšenie bez mihotania vody
`),
    bg: extraPack(`
Улични сбивания
Хеликоптери
Танк
Състезания с лодки
Покани приятели!
Изпраща известие до всички, които следят
в приложението ntfy:
Искаш ли да играем? Кой идва?
(Веднъж на две минути.)
Убийства
Спечелени мачове
Спечелени състезания
Спечелени сбивания
Най-добър резултат
Време в играта
Английски гласове + руски AI дублаж · версия
Стрелки
ходене / шофиране ·
стрелба ·
скок или ръчна спирачка в кола
качване / слизане от кола ·
смяна на оръжие, включително оръжията на колите ·
клаксон ·
следваща радиостанция ·
радио: вкл. / изкл. ·
час от деня
меню и резултати (задръж Esc, за да излезеш от цял екран) ·
върти купола (танк, лодка, пожарна кола) ·
чат ·
без звук
Крадете си една и съща кола поред и ще започне
юмручен бой
: до две победи
Ходене / шофиране
Скок / ръчна спирачка
Качване / слизане, кражба на кола
Предишно / следващо оръжие (включително юмруци и оръжия за коли)
Приеми боя или откажи предизвикателството
Клаксон (до членове на банда: покани ги в екипа)
Следваща радиостанция
Радио: вкл. / изкл.
Ден / нощ / цикъл
Чат
Това меню
Върти купола (танк и лодка): задръж Tab и насочвай оръдието със стрелките
Удар
Ритник
Скок / приклякане
Ъперкът
Подсичане
Хвърляне на тас
Летящо коляно
Въртящ ритник
Улично комбо
ДОВЪРШИ ГО
Смачкване с кола
Високо нагоре (отблизо)
Запалвач
Натисни Esc, за да затвориш менюто
Върнахте се тук след минута бездействие.
ПРЕРАЖДАНЕ СЛЕД {n}
НЯМА МУНИЦИИ: САМО ЮМРУЦИ — НАМЕРИ КАЩА
БЕЗ ЗВУК
ОТНОВО СВЪРЗАН
РАДИО ВКЛ.
РАДИО ИЗКЛ.
ДЕН
НОЩ
СМЯНА НА ДЕНЯ И НОЩТА
РАДИО: {station}
БОТ
ПРЕЗАРЕДИ
РЕСТАРТИРАЙ СЪРВЪРА
Заявка за рестартиране на сървъра…
Играта е актуализирана
Сървърът използва по-стара версия на играта
пълна резолюция; ще я намалим, ако се появи насичане
резолюция {percent}%, за да върви играта плавно
винаги пълна резолюция
ниска резолюция без трептене на водата
`),
    mk: extraPack(`
Улични тепачки
Хеликоптери
Тенк
Трки со чамци
Покани пријатели!
Испраќа известување до сите што следат
во апликацијата ntfy:
Сакаш да играме? Кој доаѓа?
(Еднаш на две минути.)
Убиства
Добиени натпревари
Добиени трки
Добиени тепачки
Најдобар резултат
Време во играта
Англиски гласови + руски AI синхронизиран превод · верзија
Стрелки
одење / возење ·
пукање ·
скок или рачна сопирачка во автомобил
влези / излези од автомобил ·
смени оружје, и оружјето на автомобилот ·
сирена ·
следна радио-станица ·
радио: вкл. / искл. ·
дел од денот
мени и резултати (држи Esc за да излезеш од цел екран) ·
врти ја куполата (тенк, чамец, противпожарно возило) ·
разговор ·
без звук
Крадете си го истиот автомобил наизменично и ќе почне
тепачка со тупаници
: до две победи
Одење / возење
Скок / рачна сопирачка
Влези / излези, укради автомобил
Претходно / следно оружје (и тупаници и оружје на автомобилот)
Прифати тепачка или одбиј го предизвикот
Сирена (до членови на банда: повикај ги во екипата)
Следна радио-станица
Радио: вкл. / искл.
Ден / ноќ / циклус
Разговор
Ова мени
Врти ја куполата (тенк и чамец): држи Tab и нишани со стрелките
Удар
Удар со нога
Скок / клекни
Аперкот
Подметнување
Фрли тас
Летечко колено
Кружен удар
Улична комбинација
ДОВРШИ ГО
Смачкај со автомобил
Високо во воздух (одблизу)
Потпали
Притисни Esc за да го затвориш ова мени
Се врати овде по една минута без активност.
ПОВТОРНО ПОЈАВУВАЊЕ ЗА {n}
НЕМА МУНИЦИЈА: САМО ТУПАНИЦИ — НАЈДИ САНДАЧЕ
БЕЗ ЗВУК
ПОВТОРНО ПОВРЗАН
РАДИО ВКЛ.
РАДИО ИСКЛ.
ДЕН
НОЌ
СМЕНА НА ДЕНОТ И НОЌТА
РАДИО: {station}
БОТ
ПОВТОРНО ВЧИТАЈ
РЕСТАРТИРАЈ ГО СЕРВЕРОТ
Бараме рестартирање на серверот…
Играта е ажурирана
Серверот користи постара верзија на играта
целосна резолуција; ќе се намали ако има засецкање
резолуција {percent}% за непречена игра
секогаш целосна резолуција
ниска резолуција без треперење на водата
`),
    'sr-Cyrl': extraPack(`
Уличне туче
Хеликоптери
Тенк
Трке чамцима
Позови пријатеље!
Шаље обавештење свима који прате
у апликацији ntfy:
Хоћеш да играш. Ко долази?
(Једном у два минута.)
Убиства
Победе у мечевима
Победе у тркама
Победе у тучама
Најбољи резултат
Време игре
Енглески гласови + руска AI синхронизација · верзија
Стрелице
ходање / вожња ·
пуцање ·
скок или ручна кочница у ауту
улазак / излазак из аута ·
промени оружје, укључујући оружје аута ·
сирена ·
следећа радио-станица ·
радио укљ. / искљ. ·
доба дана
мени и резултати (држи Esc за излаз из целог екрана) ·
окретање куполе (тенк, чамац, ватрогасно возило) ·
ћаскање ·
без звука
Крадите једни другима исти ауто и почеће
туча песницама
: до две победе
Ходање / вожња
Скок / ручна кочница
Уђи / изађи, укради ауто
Претходно / следеће оружје (и песнице и оружје аута)
Прихвати тучу или одбиј изазов
Сирена (поред чланова банде: позови их у екипу)
Следећа радио-станица
Радио укљ. / искљ.
Дан / ноћ / циклус
Ћаскање
Овај мени
Окрени куполу (тенк и чамац): држи Tab и нишани стрелицама
Ударац
Ударац ногом
Скок / чучањ
Аперкот
Подметање
Бацање раткапне
Летеће колено
Обртни ударац
Улични комбо
ДОТУЦИ ГА
Гњечење аутом
Високо увис (изблиза)
Запали
Притисни Esc да затвориш овај мени
Враћен си овде после минут без активности.
ПОНОВНО ПОЈАВЉИВАЊЕ ЗА {n}
НЕМА МУНИЦИЈЕ: САМО ПЕСНИЦЕ — НАЂИ КУТИЈУ
БЕЗ ЗВУКА
ПОНОВО ПОВЕЗАН
РАДИО УКЉ.
РАДИО ИСКЉ.
ДАН
НОЋ
СМЕНА ДАНА И НОЋИ
РАДИО: {station}
БОТ
ПОНОВО УЧИТАЈ
ПОНОВО ПОКРЕНИ СЕРВЕР
Тражимо поновно покретање сервера…
Игра је ажурирана
Сервер користи старију верзију игре
пуна резолуција; смањићемо је ако почне да трза
резолуција {percent}% за глатку игру
увек пуна резолуција
ниска резолуција без светлуцања воде
`),
    hr: extraPack(`
Ulične tučnjave
Helikopteri
Tenk
Utrke glisera
Pozovi prijatelje!
Šalje obavijest svima koji prate
u aplikaciji ntfy:
Želiš igrati. Tko dolazi?
(Jednom svake dvije minute.)
Ubojstva
Pobjede u mečevima
Pobjede u utrkama
Pobjede u tučnjavama
Najbolji rezultat
Vrijeme igranja
Engleski glasovi + ruska AI sinkronizacija · verzija
Strelice
hodanje / vožnja ·
pucanje ·
skok ili ručna kočnica u autu
ulazak / izlazak iz auta ·
promijeni oružje, uključujući oružje auta ·
truba ·
sljedeća radiostanica ·
radio uklj. / isklj. ·
doba dana
izbornik i rezultati (drži Esc za izlaz iz cijelog zaslona) ·
okretanje kupole (tenk, čamac, vatrogasno vozilo) ·
čavrljanje ·
utišaj
Kradite jedan drugome isti auto i počet će
šakački obračun
: do dvije pobjede
Hodanje / vožnja
Skok / ručna kočnica
Uđi / izađi, ukradi auto
Prethodno / sljedeće oružje (i šake i oružje auta)
Prihvati tučnjavu ili odbij izazov
Truba (uz članove bande: pozovi ih u ekipu)
Sljedeća radiostanica
Radio uklj. / isklj.
Dan / noć / ciklus
Čavrljanje
Ovaj izbornik
Okreći kupolu (tenk i čamac): drži Tab i ciljaj topom strelicama
Udarac
Udarac nogom
Skok / čučanj
Aperkat
Podmetanje
Bacanje ratkape
Leteće koljeno
Okretni udarac
Ulična kombinacija
DOKRAJČI GA
Zgnječi autom
Visoko u zrak (izbliza)
Zapaliti
Pritisni Esc za zatvaranje ovog izbornika
Vraćen si ovdje nakon minute neaktivnosti.
PONOVNO OŽIVLJAVANJE ZA {n}
NEMA STRELJIVA: SAMO ŠAKE — PRONAĐI SANDUK
UTIŠANO
PONOVNO POVEZAN
RADIO UKLJ.
RADIO ISKLJ.
DAN
NOĆ
SMJENA DANA I NOĆI
RADIO: {station}
BOT
PONOVNO UČITAJ
PONOVNO POKRENI POSLUŽITELJ
Zahtjev za ponovnim pokretanjem poslužitelja…
Igra je ažurirana
Poslužitelj koristi stariju verziju igre
puna razlučivost; smanjit ćemo je ako počne trzati
razlučivost {percent}% za glatku igru
uvijek puna razlučivost
niska razlučivost bez svjetlucanja vode
`),
    bs: extraPack(`
Ulične tuče
Helikopteri
Tenk
Utrke gliserima
Pozovi prijatelje!
Šalje obavijest svima koji prate
u aplikaciji ntfy:
Želiš da igramo. Ko dolazi?
(Jednom u dvije minute.)
Ubistva
Pobjede u mečevima
Pobjede u utrkama
Pobjede u tučama
Najbolji rezultat
Vrijeme igranja
Engleski glasovi + ruska AI sinhronizacija · verzija
Strelice
hodanje / vožnja ·
pucanje ·
skok ili ručna kočnica u autu
ulazak / izlazak iz auta ·
promijeni oružje, uključujući oružje auta ·
truba ·
sljedeća radio-stanica ·
radio uklj. / isklj. ·
doba dana
meni i rezultati (drži Esc za izlaz iz cijelog ekrana) ·
okretanje kupole (tenk, čamac, vatrogasno vozilo) ·
ćaskanje ·
utihni
Kradite jedan drugome isti auto i počeće
tuča pesnicama
: do dvije pobjede
Hodanje / vožnja
Skok / ručna kočnica
Uđi / izađi, ukradi auto
Prethodno / sljedeće oružje (i pesnice i oružje auta)
Prihvati tuču ili odbij izazov
Truba (pored članova bande: pozovi ih u ekipu)
Sljedeća radio-stanica
Radio uklj. / isklj.
Dan / noć / ciklus
Ćaskanje
Ovaj meni
Okreći kupolu (tenk i čamac): drži Tab i ciljaj topom strelicama
Udarac
Udarac nogom
Skok / čučanj
Aperkat
Podmetanje
Bacanje ratkape
Leteće koljeno
Okretni udarac
Ulična kombinacija
DOKRAJČI GA
Zgnječi autom
Visoko u zrak (izbliza)
Zapali
Pritisni Esc da zatvoriš ovaj meni
Vraćen si ovdje nakon minute neaktivnosti.
PONOVNO OŽIVLJAVANJE ZA {n}
NEMA MUNICIJE: SAMO PESNICE — PRONAĐI SANDUK
UTIŠANO
PONOVO POVEZAN
RADIO UKLJ.
RADIO ISKLJ.
DAN
NOĆ
SMJENA DANA I NOĆI
RADIO: {station}
BOT
PONOVO UČITAJ
PONOVO POKRENI SERVER
Zahtjev za ponovnim pokretanjem servera…
Igra je ažurirana
Server koristi stariju verziju igre
puna rezolucija; smanjićemo je ako počne trzati
rezolucija {percent}% za glatku igru
uvijek puna rezolucija
niska rezolucija bez svjetlucanja vode
`),
    sl: extraPack(`
Ulični pretepi
Helikopterji
Tank
Dirke s čolni
Povabi prijatelje!
Pošlje obvestilo vsem, ki spremljajo
v aplikaciji ntfy:
Želiš igrati. Kdo pride?
(Enkrat na dve minuti.)
Uboji
Zmage na tekmah
Zmage na dirkah
Zmage v pretepih
Najboljši rezultat
Čas igranja
Angleški glasovi + ruski AI sinhronizirani govor · različica
Puščice
hoja / vožnja ·
streljanje ·
skok ali ročna zavora v avtu
vstop / izstop iz avta ·
menjava orožja, tudi orožja avtomobilov ·
hupa ·
naslednja radijska postaja ·
radio vkl. / izkl. ·
čas dneva
meni in rezultati (drži Esc za izhod iz celozaslonskega načina) ·
obračanje kupole (tank, čoln, gasilsko vozilo) ·
klepet ·
utihni
Če si izmenično kradete isti avto, se začne
pestni obračun
: do dveh zmag
Hoja / vožnja
Skok / ročna zavora
Vstop / izstop, kraja avtomobila
Prejšnje / naslednje orožje (tudi pesti in orožje avtomobilov)
Sprejmi pretep ali zavrni izziv
Hupa (ob članih tolpe: povabi jih v ekipo)
Naslednja radijska postaja
Radio vkl. / izkl.
Dan / noč / cikel
Klepet
Ta meni
Obračaj kupolo (tank in čoln): drži Tab in meri s puščicami
Udarec
Brca
Skok / počep
Aperkat
Podiranje
Met pokrova
Leteče koleno
Vrtljivi udarec
Ulična kombinacija
DOKONČAJ GA
Zmečkaj z avtom
Visoko v zrak (od blizu)
Podtakni ogenj
Pritisni Esc, da zapreš ta meni
Po minuti nedejavnosti si bil vrnjen sem.
PONOVNO ROJSTVO ČEZ {n}
BREZ STRELIVA: SAMO PESTI — NAJDI ZABOJ
UTIŠANO
ZNOVA POVEZAN
RADIO VKL.
RADIO IZKL.
DAN
NOČ
MENJAVA DNEVA IN NOČI
RADIO: {station}
BOT
ZNOVA NALOŽI
ZNOVA ZAŽENI STREŽNIK
Zahteva za ponovni zagon strežnika…
Igra je posodobljena
Strežnik uporablja starejšo različico igre
polna ločljivost; znižamo jo, če začne zatikanje
ločljivost {percent} % za tekoče igranje
vedno polna ločljivost
nizka ločljivost brez migetanja vode
`),
  };
  const deriveExtra = (base, tweak) => Object.fromEntries(EXTRA_KEYS.map((key) => [key, tweak ? tweak(EXTRA[base][key]) : EXTRA[base][key]]));
  EXTRA['sr-Latn'] = deriveExtra('sr-Cyrl', toLatin);
  EXTRA.cnr = deriveExtra('sr-Latn', (s) => s.replace(/srpski/gi, 'crnogorski'));
  EXTRA.hsb = deriveExtra('cs');
  EXTRA.dsb = deriveExtra('pl');
  EXTRA.rue = deriveExtra('uk');
  EXTRA.csb = deriveExtra('pl');
  EXTRA.szl = deriveExtra('pl');

  const STORY_KEYS = [
    'ROXTOWN · OLD DOCKS', 'ROXTOWN', 'A PLACE TO START', 'Find the safehouse marker.', 'SAFEHOUSE',
    'SKIP INTRO', 'START STORY', 'FREE ROAM', 'THE CITY DOES NOT ASK WHERE YOU CAME FROM.',
    'THE DOCKS ARE WHERE YOU BEGIN AGAIN.', 'START STORY MISSION', 'STORY MISSION ACTIVE', 'REPLAY STORY',
    'MISSION COMPLETE', 'STORY STARTED: {title}', 'FREE ROAM · NO TIME LIMIT', 'RESET FREE ROAM',
  ];
  const STORY_SOURCE = {
    ru: `ROXTOWN · СТАРЫЕ ДОКИ
ROXTOWN
МЕСТО, С КОТОРОГО МОЖНО НАЧАТЬ
Найдите убежище по маркеру.
УБЕЖИЩЕ
ПРОПУСТИТЬ ВСТУПЛЕНИЕ
НАЧАТЬ ИСТОРИЮ
СВОБОДНАЯ ИГРА
ГОРОД НЕ СПРАШИВАЕТ, ОТКУДА ТЫ ПРИШЁЛ.
В ДОКАХ ТЫ НАЧИНАЕШЬ СНОВА.
НАЧАТЬ СЮЖЕТНУЮ МИССИЮ
МИССИЯ АКТИВНА
ПОВТОРИТЬ МИССИЮ
МИССИЯ ВЫПОЛНЕНА
МИССИЯ НАЧАТА: {title}
СВОБОДНАЯ ИГРА · БЕЗ ЛИМИТА ПО ВРЕМЕНИ
СБРОСИТЬ СВОБОДНУЮ ИГРУ`,
    uk: `ROXTOWN · СТАРІ ДОКИ
ROXTOWN
МІСЦЕ, З ЯКОГО МОЖНА ПОЧАТИ
Знайдіть сховок за маркером.
СХОВОК
ПРОПУСТИТИ ВСТУП
ПОЧАТИ ІСТОРІЮ
ВІЛЬНА ГРА
МІСТО НЕ ПИТАЄ, ЗВІДКИ ТИ ПРИЙШОВ.
У ДОКАХ ТИ ПОЧИНАЄШ СПОЧАТКУ.
ПОЧАТИ СЮЖЕТНУ МІСІЮ
МІСІЮ РОЗПОЧАТО
ПОВТОРИТИ МІСІЮ
МІСІЮ ВИКОНАНО
МІСІЮ РОЗПОЧАТО: {title}
ВІЛЬНА ГРА · БЕЗ ОБМЕЖЕННЯ ЧАСУ
СКИНУТИ ВІЛЬНУ ГРУ`,
    be: `ROXTOWN · СТАРЫЯ ДОКІ
ROXTOWN
МЕСЦА, З ЯКОГА МОЖНА ПАЧАЦЬ
Знайдзіце прытулак па маркеры.
ПРЫТУЛАК
ПРАПУСЦІЦЬ УСТУП
ПАЧАЦЬ ГІСТОРЫЮ
ВОЛЬНАЯ ГУЛЬНЯ
ГОРАД НЕ ПЫТАЕЦЦА, АДКУЛЬ ТЫ ПРЫЙШОЎ.
У ДОКАХ ТЫ ПАЧЫНАЕШ ЗНОЎ.
ПАЧАЦЬ СЮЖЭТНУЮ МІСІЮ
МІСІЯ АКТЫЎНАЯ
ПАЎТАРЫЦЬ МІСІЮ
МІСІЯ ВЫКАНАНАЯ
МІСІЯ ПАЧАТАЯ: {title}
ВОЛЬНАЯ ГУЛЬНЯ · БЕЗ ЛІМІТУ ЧАСУ
СКІНУЦЬ ВОЛЬНУЮ ГУЛЬНЮ`,
    pl: `ROXTOWN · STARE DOKI
ROXTOWN
MIEJSCE, OD KTÓREGO MOŻNA ZACZĄĆ
Znajdź kryjówkę oznaczoną na mapie.
KRYJÓWKA
POMIŃ WSTĘP
ROZPOCZNIJ HISTORIĘ
WOLNA GRA
MIASTO NIE PYTA, SKĄD PRZYBYWASZ.
W DOKACH ZACZYNASZ OD NOWA.
ROZPOCZNIJ MISJĘ FABULARNĄ
MISJA W TOKU
POWTÓRZ MISJĘ
MISJA UKOŃCZONA
ROZPOCZĘTO MISJĘ: {title}
WOLNA GRA · BEZ LIMITU CZASU
ZRESETUJ WOLNĄ GRĘ`,
    cs: `ROXTOWN · STARÉ DOKY
ROXTOWN
MÍSTO, KDE MŮŽEŠ ZAČÍT
Najdi úkryt označený na mapě.
ÚKRYT
PŘESKOČIT ÚVOD
ZAČÍT PŘÍBĚH
VOLNÁ HRA
MĚSTO SE NEPTÁ, ODKUD JSI PŘIŠEL.
V DOCÍCH ZAČÍNÁŠ ZNOVU.
ZAČÍT PŘÍBĚHOVOU MISI
PŘÍBĚHOVÁ MISE AKTIVNÍ
ZOPAKOVAT MISI
MISE DOKONČENA
MISE ZAHÁJENA: {title}
VOLNÁ HRA · BEZ ČASOVÉHO LIMITU
RESETOVAT VOLNOU HRU`,
    sk: `ROXTOWN · STARÉ DOKY
ROXTOWN
MIESTO, KDE MÔŽEŠ ZAČAŤ
Nájdi úkryt označený na mape.
ÚKRYT
PRESKOČIŤ ÚVOD
ZAČAŤ PRÍBEH
VOĽNÁ HRA
MESTO SA NEPÝTA, ODKIAĽ SI PRIŠIEL.
V DOKOCH ZAČÍNAŠ ODZNOVA.
ZAČAŤ PRÍBEHOVÚ MISIU
PRÍBEHOVÁ MISIA AKTÍVNA
ZOPAKOVAŤ MISIU
MISIA DOKONČENÁ
MISIA ZAČATÁ: {title}
VOĽNÁ HRA · BEZ ČASOVÉHO LIMITU
RESETOVAŤ VOĽNÚ HRU`,
    bg: `ROXTOWN · СТАРИТЕ ДОКОВЕ
ROXTOWN
МЯСТО, ОТ КОЕТО ДА ЗАПОЧНЕШ
Намери убежището по маркера.
УБЕЖИЩЕ
ПРОПУСНИ ВЪВЕДЕНИЕТО
ЗАПОЧНИ ИСТОРИЯТА
СВОБОДНА ИГРА
ГРАДЪТ НЕ ПИТА ОТКЪДЕ СИ ДОШЪЛ.
В ДОКОВЕТЕ ЗАПОЧВАШ ОТНАЧАЛО.
ЗАПОЧНИ ИСТОРИЧЕСКА МИСИЯ
МИСИЯТА Е АКТИВНА
ПОВТОРИ МИСИЯТА
МИСИЯТА Е ЗАВЪРШЕНА
МИСИЯТА ЗАПОЧНА: {title}
СВОБОДНА ИГРА · БЕЗ ВРЕМЕВО ОГРАНИЧЕНИЕ
НУЛИРАЙ СВОБОДНАТА ИГРА`,
    mk: `ROXTOWN · СТАРИТЕ ДОКОВИ
ROXTOWN
МЕСТО ОД КАДЕ ШТО МОЖЕШ ДА ПОЧНЕШ
Најди го засолништето според маркерот.
ЗАСОЛНИШТЕ
ПРЕСКОКНИ ГО ВОВЕДОТ
ПОЧНИ ЈА ПРИКАЗНАТА
СЛОБОДНА ИГРА
ГРАДОТ НЕ ПРАШУВА ОД КАДЕ СИ ДОШОЛ.
ВО ДОКОВИТЕ ПОЧНУВАШ ОДНОВО.
ПОЧНИ ЈА ПРИКАЗНАТА МИСИЈА
МИСИЈАТА Е АКТИВНА
ПОВТОРИ ЈА МИСИЈАТА
МИСИЈАТА Е ЗАВРШЕНА
МИСИЈАТА ПОЧНА: {title}
СЛОБОДНА ИГРА · БЕЗ ВРЕМЕНСКО ОГРАНИЧУВАЊЕ
РЕСЕТИРАЈ ЈА СЛОБОДНАТА ИГРА`,
    'sr-Cyrl': `ROXTOWN · СТАРИ ДОКОВИ
ROXTOWN
МЕСТО ОД КОЈЕГ МОЖЕШ ДА ПОЧНЕШ
Пронађи скровиште означено на мапи.
СКРОВИШТЕ
ПРЕСКОЧИ УВОД
ЗАПОЧНИ ПРИЧУ
СЛОБОДНА ИГРА
ГРАД НЕ ПИТА ОДАКЛЕ СИ ДОШАО.
У ДОКОВИМА ПОЧИЊЕШ ИЗНОВА.
ЗАПОЧНИ ПРИЧУ МИСИЈЕ
МИСИЈА ЈЕ АКТИВНА
ПОНОВИ МИСИЈУ
МИСИЈА ЗАВРШЕНА
МИСИЈА ЈЕ ПОЧЕЛА: {title}
СЛОБОДНА ИГРА · БЕЗ ВРЕМЕНСКОГ ОГРАНИЧЕЊА
РЕСЕТУЈ СЛОБОДНУ ИГРУ`,
    hr: `ROXTOWN · STARE DOKOVE
ROXTOWN
MJESTO OD KOJEGA MOŽEŠ POČETI
Pronađi skrovište označeno na karti.
SKROVIŠTE
PRESKOČI UVOD
ZAPOČNI PRIČU
SLOBODNA IGRA
GRAD NE PITA ODAKLE SI DOŠAO.
U DOKOVIMA POČINJEŠ IZNOVA.
ZAPOČNI PRIČU MISIJE
PRIČA JE AKTIVNA
PONOVI MISIJU
MISIJA ZAVRŠENA
MISIJA JE ZAPOČELA: {title}
SLOBODNA IGRA · BEZ VREMENSKOG OGRANIČENJA
PONOVNO POKRENI SLOBODNU IGRU`,
    bs: `ROXTOWN · STARE DOKOVE
ROXTOWN
MJESTO OD KOJEG MOŽEŠ POČETI
Pronađi skrovište označeno na mapi.
SKROVIŠTE
PRESKOČI UVOD
ZAPOČNI PRIČU
SLOBODNA IGRA
GRAD NE PITA ODAKLE SI DOŠAO.
U DOKOVIMA POČINJEŠ IZNOVA.
ZAPOČNI PRIČU MISIJE
MISIJA JE AKTIVNA
PONOVI MISIJU
MISIJA ZAVRŠENA
MISIJA JE ZAPOČELA: {title}
SLOBODNA IGRA · BEZ VREMENSKOG OGRANIČENJA
RESETUJ SLOBODNU IGRU`,
    sl: `ROXTOWN · STARA PRISTANIŠČA
ROXTOWN
KRAJ, KJER LAHKO ZAČNEŠ
Poišči zaklonišče, označeno na zemljevidu.
ZAKLONIŠČE
PRESKOČI UVOD
ZAČNI ZGODBO
PROSTA IGRA
MESTO NE SPRAŠUJE, OD KOD SI PRIŠEL.
V PRISTANIŠČU ZAČNEŠ ZNOVA.
ZAČNI ZGODBENI ZAPLET
ZGODBA JE AKTIVNA
PONOVI MISIJO
MISIJA KONČANA
ZGODBA SE ZAČNE: {title}
PROSTA IGRA · BREZ ČASOVNE OMEJITVE
PONASTAVI PROSTO IGRO`,
  };
  const storyPack = (lines) => {
    const values = lines.trim().split('\n');
    if (values.length !== STORY_KEYS.length) console.error('[RoxTown i18n] story pack length mismatch:', values.length, 'expected', STORY_KEYS.length);
    return Object.fromEntries(STORY_KEYS.map((key, i) => [key, values[i] || key]));
  };
  for (const [language, lines] of Object.entries(STORY_SOURCE)) EXTRA[language] = { ...EXTRA[language], ...storyPack(lines) };
  for (const [language, base, tweak] of [
    ['sr-Latn', 'sr-Cyrl', toLatin], ['cnr', 'sr-Cyrl', toLatin], ['hsb', 'cs', (s) => s],
    ['dsb', 'pl', (s) => s], ['rue', 'uk', (s) => s], ['csb', 'pl', (s) => s], ['szl', 'pl', (s) => s],
  ]) EXTRA[language] = { ...EXTRA[language], ...Object.fromEntries(STORY_KEYS.map((key) => [key, tweak(EXTRA[base][key])])) };

  const CITY_STORY_KEYS = [
    'CITY MAP', 'CLOSE MAP', 'ZOOM', 'ZOOM IN', 'ZOOM OUT', 'YOU', 'FRIENDS', 'MISSION TARGET',
    'CHOP SHOP', 'GANG MEMBER', 'SHARED STORY PROGRESSION', 'FRESH PAINT',
    'SCORE', 'MARKER NAME', 'PLACE MARKER', 'CUSTOM MARKER',
    'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.',
    'TAP THE MAP TO PLACE THIS MARKER.',
    'Drive slowly through any chop shop.', 'CALL IN A FAVOR', 'Honk beside a gang member to recruit them.',
    'NEXT STORY MISSION', 'City map', 'Camera zoom', 'G / ESC TO CLOSE THE MAP',
  ];
  const CITY_STORY_SOURCE = {
    ru: {
      'CITY MAP': 'КАРТА ГОРОДА', 'CLOSE MAP': 'ЗАКРЫТЬ КАРТУ', 'ZOOM': 'МАСШТАБ', 'ZOOM IN': 'ПРИБЛИЗИТЬ', 'ZOOM OUT': 'ОТДАЛИТЬ',
      'YOU': 'ВЫ', 'FRIENDS': 'ДРУЗЬЯ', 'MISSION TARGET': 'ЦЕЛЬ МИССИИ', 'CHOP SHOP': 'МАСТЕРСКАЯ', 'GANG MEMBER': 'ЧЛЕН БАНДЫ',
      'SHARED STORY PROGRESSION': 'ОБЩЕЕ ПРОХОЖДЕНИЕ ИСТОРИИ', 'FRESH PAINT': 'НОВАЯ КРАСКА',
      'Drive slowly through any chop shop.': 'Медленно въезжайте в любую мастерскую.', 'CALL IN A FAVOR': 'ПОПРОСИ ОБ УСЛУГЕ',
      'Honk beside a gang member to recruit them.': 'Посигнальте рядом с членом банды, чтобы завербовать его.',
      'NEXT STORY MISSION': 'СЛЕДУЮЩАЯ СЮЖЕТНАЯ МИССИЯ', 'City map': 'Карта города', 'Camera zoom': 'Приближение камеры',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ЗАКРЫТЬ КАРТУ',
      'SCORE': 'СЧЁТ',
      'MARKER NAME': 'НАЗВАНИЕ МЕТКИ',
      'PLACE MARKER': 'ПОСТАВИТЬ МЕТКУ',
      'CUSTOM MARKER': 'ПОЛЬЗОВАТЕЛЬСКАЯ МЕТКА',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Введите название, выберите метку и нажмите на карту. Нажмите на свою метку, чтобы удалить её.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Нажмите на карту, чтобы поставить эту метку.',
    },
    uk: {
      'CITY MAP': 'КАРТА МІСТА', 'CLOSE MAP': 'ЗАКРИТИ КАРТУ', 'ZOOM': 'МАСШТАБ', 'ZOOM IN': 'НАБЛИЗИТИ', 'ZOOM OUT': 'ВІДДАЛИТИ',
      'YOU': 'ВИ', 'FRIENDS': 'ДРУЗІ', 'MISSION TARGET': 'ЦІЛЬ МІСІЇ', 'CHOP SHOP': 'МАЙСТЕРНЯ', 'GANG MEMBER': 'ЧЛЕН БАНДИ',
      'SHARED STORY PROGRESSION': 'СПІЛЬНЕ ПРОХОДЖЕННЯ ІСТОРІЇ', 'FRESH PAINT': 'СВІЖА ФАРБА',
      'Drive slowly through any chop shop.': 'Повільно заїдьте в будь-яку майстерню.', 'CALL IN A FAVOR': 'ПОПРОСИ ПРО ПОСЛУГУ',
      'Honk beside a gang member to recruit them.': 'Посигнальте біля члена банди, щоб завербувати його.',
      'NEXT STORY MISSION': 'НАСТУПНА СЮЖЕТНА МІСІЯ', 'City map': 'Карта міста', 'Camera zoom': 'Наближення камери',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ЗАКРИТИ КАРТУ',
      'SCORE': 'ОЧКИ',
      'MARKER NAME': 'НАЗВА МІТКИ',
      'PLACE MARKER': 'ПОСТАВИТИ МІТКУ',
      'CUSTOM MARKER': 'ВЛАСНА МІТКА',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Введіть назву, виберіть мітку й натисніть на карту. Натисніть свою мітку, щоб видалити її.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Натисніть на карту, щоб поставити цю мітку.',
    },
    be: {
      'CITY MAP': 'КАРТА ГОРАДА', 'CLOSE MAP': 'ЗАКРЫЦЬ КАРТУ', 'ZOOM': 'МАШТАБ', 'ZOOM IN': 'НАБЛІЗІЦЬ', 'ZOOM OUT': 'АДДАЛІЦЬ',
      'YOU': 'ВЫ', 'FRIENDS': 'СЯБРЫ', 'MISSION TARGET': 'МЭТА МІСІІ', 'CHOP SHOP': 'МАЙСТЭРНЯ', 'GANG MEMBER': 'ЧАЛЕЦ БАНДЫ',
      'SHARED STORY PROGRESSION': 'СУМЕСНЫ ПРАХОД ГІСТОРЫІ', 'FRESH PAINT': 'СВЕЖАЯ ФАРБА',
      'Drive slowly through any chop shop.': 'Павольна заедзьце ў любую майстэрню.', 'CALL IN A FAVOR': 'ПАПРАСІЦЬ ПАСЛУГУ',
      'Honk beside a gang member to recruit them.': 'Пасігнальце каля чальца банды, каб завербаваць яго.',
      'NEXT STORY MISSION': 'НАСТУПНАЯ СЮЖЭТНАЯ МІСІЯ', 'City map': 'Карта горада', 'Camera zoom': 'Набліжэнне камеры',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ЗАКРЫЦЬ КАРТУ',
      'SCORE': 'АЧКІ',
      'MARKER NAME': 'НАЗВА МЕТКІ',
      'PLACE MARKER': 'ПАСТАВІЦЬ МЕТКУ',
      'CUSTOM MARKER': 'АСАБІСТАЯ МЕТКА',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Увядзіце назву, выберыце метку і націсніце на карту. Націсніце сваю метку, каб выдаліць яе.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Націсніце на карту, каб паставіць гэтую метку.',
    },
    pl: {
      'CITY MAP': 'MAPA MIASTA', 'CLOSE MAP': 'ZAMKNIJ MAPĘ', 'ZOOM': 'ZOOM', 'ZOOM IN': 'PRZYBLIŻ', 'ZOOM OUT': 'ODDAL',
      'YOU': 'TY', 'FRIENDS': 'ZNAJOMI', 'MISSION TARGET': 'CEL MISJI', 'CHOP SHOP': 'WARSZTAT', 'GANG MEMBER': 'CZŁONEK GANGU',
      'SHARED STORY PROGRESSION': 'WSPÓLNY POSTĘP FABUŁY', 'FRESH PAINT': 'NOWY LAKIER',
      'Drive slowly through any chop shop.': 'Powoli wjedź do dowolnego warsztatu.', 'CALL IN A FAVOR': 'POPROŚ O PRZYSŁUGĘ',
      'Honk beside a gang member to recruit them.': 'Zatrąb obok członka gangu, aby go zwerbować.',
      'NEXT STORY MISSION': 'NASTĘPNA MISJA FABULARNA', 'City map': 'Mapa miasta', 'Camera zoom': 'Przybliżenie kamery',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ZAMKNIJ MAPĘ',
      'SCORE': 'WYNIK',
      'MARKER NAME': 'NAZWA ZNACZNIKA',
      'PLACE MARKER': 'USTAW ZNACZNIK',
      'CUSTOM MARKER': 'WŁASNY ZNACZNIK',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Wpisz nazwę, wybierz znacznik i kliknij mapę. Kliknij swój znacznik, aby go usunąć.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Kliknij mapę, aby umieścić ten znacznik.',
    },
    cs: {
      'CITY MAP': 'MAPA MĚSTA', 'CLOSE MAP': 'ZAVŘÍT MAPU', 'ZOOM': 'ZOOM', 'ZOOM IN': 'PŘIBLÍŽIT', 'ZOOM OUT': 'ODDÁLIT',
      'YOU': 'TY', 'FRIENDS': 'PŘÁTELÉ', 'MISSION TARGET': 'CÍL MISE', 'CHOP SHOP': 'DÍLNA', 'GANG MEMBER': 'ČLEN GANGU',
      'SHARED STORY PROGRESSION': 'SPOLEČNÝ POSTUP PŘÍBĚHEM', 'FRESH PAINT': 'NOVÝ LAK',
      'Drive slowly through any chop shop.': 'Pomalu projeď kteroukoli dílnou.', 'CALL IN A FAVOR': 'POŽÁDEJ O LASKAVOST',
      'Honk beside a gang member to recruit them.': 'Zatrub vedle člena gangu, abys ho naverboval.',
      'NEXT STORY MISSION': 'DALŠÍ PŘÍBĚHOVÁ MISE', 'City map': 'Mapa města', 'Camera zoom': 'Přiblížení kamery',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ZAVŘÍT MAPU',
      'SCORE': 'SKÓRE',
      'MARKER NAME': 'NÁZEV ZNAČKY',
      'PLACE MARKER': 'UMÍSTIT ZNAČKU',
      'CUSTOM MARKER': 'VLASTNÍ ZNAČKA',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Zadej název, vyber značku a klikni na mapu. Kliknutím na svou značku ji odstraníš.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Kliknutím na mapu umístíš tuto značku.',
    },
    sk: {
      'CITY MAP': 'MAPA MESTA', 'CLOSE MAP': 'ZAVRIEŤ MAPU', 'ZOOM': 'ZOOM', 'ZOOM IN': 'PRIBLÍŽIŤ', 'ZOOM OUT': 'ODDIALIŤ',
      'YOU': 'TY', 'FRIENDS': 'PRIATELIA', 'MISSION TARGET': 'CIEĽ MISIE', 'CHOP SHOP': 'DIELŇA', 'GANG MEMBER': 'ČLEN GANGU',
      'SHARED STORY PROGRESSION': 'SPOLOČNÝ PRÍBEHOVÝ POSTUP', 'FRESH PAINT': 'NOVÝ LAK',
      'Drive slowly through any chop shop.': 'Pomaly prejdi ktoroukoľvek dielňou.', 'CALL IN A FAVOR': 'POŽIADAJ O SLUŽBU',
      'Honk beside a gang member to recruit them.': 'Zatrúb pri členovi gangu, aby si ho naverboval.',
      'NEXT STORY MISSION': 'ĎALŠIA PRÍBEHOVÁ MISIA', 'City map': 'Mapa mesta', 'Camera zoom': 'Priblíženie kamery',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ZAVRIEŤ MAPU',
      'SCORE': 'SKÓRE',
      'MARKER NAME': 'NÁZOV ZNAČKY',
      'PLACE MARKER': 'UMIESTNIŤ ZNAČKU',
      'CUSTOM MARKER': 'VLASTNÁ ZNAČKA',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Zadaj názov, vyber značku a ťukni na mapu. Ťuknutím na svoju značku ju odstrániš.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Ťuknutím na mapu umiestniš túto značku.',
    },
    bg: {
      'CITY MAP': 'КАРТА НА ГРАДА', 'CLOSE MAP': 'ЗАТВОРИ КАРТАТА', 'ZOOM': 'МАЩАБ', 'ZOOM IN': 'ПРИБЛИЖИ', 'ZOOM OUT': 'ОТДАЛЕЧИ',
      'YOU': 'ТИ', 'FRIENDS': 'ПРИЯТЕЛИ', 'MISSION TARGET': 'ЦЕЛ НА МИСИЯТА', 'CHOP SHOP': 'РАБОТИЛНИЦА', 'GANG MEMBER': 'ЧЛЕН НА БАНДА',
      'SHARED STORY PROGRESSION': 'ОБЩ НАПРЕДЪК В ИСТОРИЯТА', 'FRESH PAINT': 'НОВА БОЯ',
      'Drive slowly through any chop shop.': 'Влез бавно в която и да е работилница.', 'CALL IN A FAVOR': 'ПОИСКАЙ УСЛУГА',
      'Honk beside a gang member to recruit them.': 'Натисни клаксона до член на бандата, за да го вербуваш.',
      'NEXT STORY MISSION': 'СЛЕДВАЩА МИСИЯ', 'City map': 'Карта на града', 'Camera zoom': 'Приближаване на камерата',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ЗАТВОРИ КАРТАТА',
      'SCORE': 'ТОЧКИ',
      'MARKER NAME': 'ИМЕ НА МАРКЕРА',
      'PLACE MARKER': 'ПОСТАВИ МАРКЕР',
      'CUSTOM MARKER': 'ЛИЧЕН МАРКЕР',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Въведете име, изберете маркер и натиснете върху картата. Натиснете своя маркер, за да го изтриете.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Натиснете върху картата, за да поставите този маркер.',
    },
    mk: {
      'CITY MAP': 'КАРТА НА ГРАДОТ', 'CLOSE MAP': 'ЗАТВОРИ ЈА КАРТАТА', 'ZOOM': 'ЗУМ', 'ZOOM IN': 'ПРИБЛИЖИ', 'ZOOM OUT': 'ОДДАЛЕЧИ',
      'YOU': 'ТИ', 'FRIENDS': 'ПРИЈАТЕЛИ', 'MISSION TARGET': 'ЦЕЛ НА МИСИЈАТА', 'CHOP SHOP': 'РАБОТИЛНИЦА', 'GANG MEMBER': 'ЧЛЕН НА БАНДА',
      'SHARED STORY PROGRESSION': 'ЗАЕДНИЧКО НАПРЕДУВАЊЕ ВО ПРИКАЗНАТА', 'FRESH PAINT': 'НОВА БОЈА',
      'Drive slowly through any chop shop.': 'Возете полека низ која било работилница.', 'CALL IN A FAVOR': 'ПОБАРАЈ УСЛУГА',
      'Honk beside a gang member to recruit them.': 'Свирни до член на бандата за да го регрутираш.',
      'NEXT STORY MISSION': 'СЛЕДНА ПРИКАЗНА МИСИЈА', 'City map': 'Карта на градот', 'Camera zoom': 'Приближување на камерата',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ЗАТВОРИ ЈА КАРТАТА',
      'SCORE': 'ПОЕНИ',
      'MARKER NAME': 'ИМЕ НА ОЗНАКА',
      'PLACE MARKER': 'ПОСТАВИ ОЗНАКА',
      'CUSTOM MARKER': 'СОПСТВЕНА ОЗНАКА',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Внесете име, изберете ознака и допрете ја картата. Допрете ја својата ознака за да ја избришете.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Допрете ја картата за да ја поставите оваа ознака.',
    },
    'sr-Cyrl': {
      'CITY MAP': 'МАПА ГРАДА', 'CLOSE MAP': 'ЗАТВОРИ МАПУ', 'ZOOM': 'УВЕЋАЊЕ', 'ZOOM IN': 'ПРИБЛИЖИ', 'ZOOM OUT': 'УДАЉИ',
      'YOU': 'ТИ', 'FRIENDS': 'ПРИЈАТЕЉИ', 'MISSION TARGET': 'ЦИЉ МИСИЈЕ', 'CHOP SHOP': 'РАДИОНИЦА', 'GANG MEMBER': 'ЧЛАН БАНДЕ',
      'SHARED STORY PROGRESSION': 'ЗАЈЕДНИЧКИ НАПРЕДАК ПРИЧЕ', 'FRESH PAINT': 'НОВА БОЈА',
      'Drive slowly through any chop shop.': 'Полако прођи кроз било коју радионицу.', 'CALL IN A FAVOR': 'ЗАТРАЖИ УСЛУГУ',
      'Honk beside a gang member to recruit them.': 'Затруби поред члана банде да би га регрутовао.',
      'NEXT STORY MISSION': 'СЛЕДЕЋА ПРИЧА МИСИЈА', 'City map': 'Мапа града', 'Camera zoom': 'Увећање камере',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ЗАТВОРИ МАПУ',
      'SCORE': 'ПОЕНИ',
      'MARKER NAME': 'НАЗИВ ОЗНАКЕ',
      'PLACE MARKER': 'ПОСТАВИ ОЗНАКУ',
      'CUSTOM MARKER': 'ЛИЧНА ОЗНАКА',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Унеси назив, изабери ознаку и додирни мапу. Додирни своју ознаку да је уклониш.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Додирни мапу да поставиш ову ознаку.',
    },
    hr: {
      'CITY MAP': 'KARTA GRADA', 'CLOSE MAP': 'ZATVORI KARTU', 'ZOOM': 'ZOOM', 'ZOOM IN': 'PRIBLIŽI', 'ZOOM OUT': 'UDALJI',
      'YOU': 'TI', 'FRIENDS': 'PRIJATELJI', 'MISSION TARGET': 'CILJ MISIJE', 'CHOP SHOP': 'RADIONICA', 'GANG MEMBER': 'ČLAN BANDE',
      'SHARED STORY PROGRESSION': 'ZAJEDNIČKI NAPREDAK PRIČE', 'FRESH PAINT': 'NOVA BOJA',
      'Drive slowly through any chop shop.': 'Polako se provozaj kroz bilo koju radionicu.', 'CALL IN A FAVOR': 'ZATRAŽI USLUGU',
      'Honk beside a gang member to recruit them.': 'Zatrubi pokraj člana bande kako bi ga regrutirao.',
      'NEXT STORY MISSION': 'SLJEDEĆA PRIČA MISIJA', 'City map': 'Karta grada', 'Camera zoom': 'Približavanje kamere',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ZATVORI KARTU',
      'SCORE': 'BODOVI',
      'MARKER NAME': 'NAZIV OZNAKE',
      'PLACE MARKER': 'POSTAVI OZNAKU',
      'CUSTOM MARKER': 'VLASTITA OZNAKA',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Upiši naziv, odaberi oznaku i dodirni kartu. Dodirni svoju oznaku da je ukloniš.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Dodirni kartu da postaviš ovu oznaku.',
    },
    bs: {
      'CITY MAP': 'KARTA GRADA', 'CLOSE MAP': 'ZATVORI KARTU', 'ZOOM': 'ZOOM', 'ZOOM IN': 'PRIBLIŽI', 'ZOOM OUT': 'UDALJI',
      'YOU': 'TI', 'FRIENDS': 'PRIJATELJI', 'MISSION TARGET': 'CILJ MISIJE', 'CHOP SHOP': 'RADIONICA', 'GANG MEMBER': 'ČLAN BANDE',
      'SHARED STORY PROGRESSION': 'ZAJEDNIČKI NAPREDAK PRIČE', 'FRESH PAINT': 'NOVA BOJA',
      'Drive slowly through any chop shop.': 'Polako se provozaj kroz bilo koju radionicu.', 'CALL IN A FAVOR': 'ZATRAŽI USLUGU',
      'Honk beside a gang member to recruit them.': 'Zatrubi pored člana bande kako bi ga regrutovao.',
      'NEXT STORY MISSION': 'SLJEDEĆA PRIČA MISIJA', 'City map': 'Karta grada', 'Camera zoom': 'Približavanje kamere',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ZATVORI KARTU',
      'SCORE': 'BODOVI',
      'MARKER NAME': 'NAZIV OZNAKE',
      'PLACE MARKER': 'POSTAVI OZNAKU',
      'CUSTOM MARKER': 'VLASTITA OZNAKA',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Unesi naziv, odaberi oznaku i dodirni mapu. Dodirni svoju oznaku da je ukloniš.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Dodirni mapu da postaviš ovu oznaku.',
    },
    sl: {
      'CITY MAP': 'ZEMLJEVID MESTA', 'CLOSE MAP': 'ZAPRI ZEMLJEVID', 'ZOOM': 'POVEČAVA', 'ZOOM IN': 'PRIBLIŽAJ', 'ZOOM OUT': 'ODDALJI',
      'YOU': 'TI', 'FRIENDS': 'PRIJATELJI', 'MISSION TARGET': 'CILJ MISIJE', 'CHOP SHOP': 'DELAVNICA', 'GANG MEMBER': 'ČLAN TOLPE',
      'SHARED STORY PROGRESSION': 'SKUPNI NAPREDEK ZGODBE', 'FRESH PAINT': 'SVEŽA BARVA',
      'Drive slowly through any chop shop.': 'Počasi zapelji skozi katero koli delavnico.', 'CALL IN A FAVOR': 'PROSI ZA USLUGO',
      'Honk beside a gang member to recruit them.': 'Pohupaj ob članu tolpe, da ga pridobiš v ekipo.',
      'NEXT STORY MISSION': 'NASLEDNJA ZGODBENA MISIJA', 'City map': 'Zemljevid mesta', 'Camera zoom': 'Povečava kamere',
      'G / ESC TO CLOSE THE MAP': 'G / ESC — ZAPRI ZEMLJEVID',
      'SCORE': 'TOČKE',
      'MARKER NAME': 'IME OZNAKE',
      'PLACE MARKER': 'POSTAVI OZNAKO',
      'CUSTOM MARKER': 'LASTNA OZNAKA',
      'ENTER A LABEL, PLACE A MARKER, THEN TAP THE MAP. TAP YOUR MARKER TO DELETE IT.': 'Vnesi ime, izberi oznako in tapni zemljevid. Tapni svojo oznako, da jo odstraniš.',
      'TAP THE MAP TO PLACE THIS MARKER.': 'Tapni zemljevid, da postaviš to oznako.',
    },
  };
  for (const [language, values] of Object.entries(CITY_STORY_SOURCE)) EXTRA[language] = { ...EXTRA[language], ...values };
  for (const [language, base, tweak] of [
    ['sr-Latn', 'sr-Cyrl', toLatin], ['cnr', 'sr-Cyrl', toLatin], ['hsb', 'cs', (s) => s],
    ['dsb', 'pl', (s) => s], ['rue', 'uk', (s) => s], ['csb', 'pl', (s) => s], ['szl', 'pl', (s) => s],
  ]) EXTRA[language] = { ...EXTRA[language], ...Object.fromEntries(CITY_STORY_KEYS.map((key) => [key, tweak(CITY_STORY_SOURCE[base][key])])) };

  // Map/menu, quick-weapon, nearby-player, and in-game chat labels. Keep one
  // translation per base locale; the closely related script/region variants
  // below inherit the matching Serbian, Czech, Polish, or Ukrainian wording.
  const GAME_UI_LANGUAGES = ['en', 'ru', 'uk', 'be', 'pl', 'cs', 'sk', 'bg', 'mk', 'sr-Cyrl', 'hr', 'sl'];
  const GAME_UI_ROWS = [
    ['PLAY', 'PLAY', 'ИГРАТЬ', 'ГРАТИ', 'ГУЛЬНЯЦЬ', 'GRAJ', 'HRÁT', 'HRAŤ', 'ИГРАЙ', 'ИГРАЈ', 'ИГРАЈ', 'IGRAJ', 'IGRAJ'],
    ['Searching for the best available city…', 'Searching for the best available city…', 'Ищем лучший доступный город…', 'Шукаємо найкраще доступне місто…', 'Шукаем найлепшы даступны горад…', 'Szukamy najlepszego dostępnego miasta…', 'Hledáme nejlepší dostupné město…', 'Hľadáme najlepšie dostupné mesto…', 'Търсим най-подходящия достъпен град…', 'Го бараме најсоодветниот достапен град…', 'Тражимо најбољи доступни град…', 'Tražimo najbolji dostupan grad…', 'Iščemo najboljše razpoložljivo mesto…'],
    ['The active city will be joined automatically.', 'The active city will be joined automatically.', 'Вы автоматически подключитесь к действующему городу.', 'Ви автоматично приєднаєтеся до активного міста.', 'Ты аўтаматычна далучышся да дзейнага горада.', 'Automatycznie dołączysz do aktywnego miasta.', 'Automaticky se připojíš k aktivnímu městu.', 'Automaticky sa pripojíš k aktívnemu mestu.', 'Ще се присъедините автоматично към активния град.', 'Автоматски ќе се приклучиш на активниот град.', 'Аутоматски се придружујеш активном граду.', 'Automatski se pridružuješ aktivnom gradu.', 'Samodejno se pridružiš aktivnemu mestu.'],
    ['No city is active yet. Press Play to start one.', 'No city is active yet. Press Play to start one.', 'Сейчас нет активного города. Нажмите «Играть», чтобы создать его.', 'Зараз немає активного міста. Натисніть «Грати», щоб створити його.', 'Зараз няма дзейнага горада. Націсні «Гуляць», каб стварыць яго.', 'Nie ma aktywnego miasta. Naciśnij „Graj”, aby je uruchomić.', 'Žádné město není aktivní. Stiskni „Hrát“ a spusť ho.', 'Žiadne mesto nie je aktívne. Stlač „Hrať“ a spusti ho.', 'Няма активен град. Натиснете „Играй“, за да го стартирате.', 'Нема активен град. Притисни „Играј“ за да го започнеш.', 'Нема активног града. Притисни „Играј“ да га покренеш.', 'Nema aktivnog grada. Pritisni „Igraj” da ga pokreneš.', 'Ni aktivnega mesta. Pritisni »Igraj«, da ga zaženeš.'],
    ['MAP', 'MAP', 'КАРТА', 'КАРТА', 'КАРТА', 'MAPA', 'MAPA', 'MAPA', 'КАРТА', 'КАРТА', 'МАПА', 'KARTA', 'ZEMLJEVID'],
    ['MENU', 'MENU', 'МЕНЮ', 'МЕНЮ', 'МЕНЮ', 'MENU', 'NABÍDKA', 'PONUKA', 'МЕНЮ', 'МЕНИ', 'МЕНИ', 'IZBORNIK', 'MENI'],
    ['NEARBY PLAYERS', 'NEARBY PLAYERS', 'ИГРОКИ РЯДОМ', 'ГРАВЦІ ПОРУЧ', 'ГУЛЬНЯРЫ ПОРУЧ', 'GRACZE W POBLIŻU', 'HRÁČI V OKOLÍ', 'HRÁČI V BLÍZKOSTI', 'ИГРАЧИ НАБЛИЗО', 'ИГРАЧИ ВО БЛИЗИНА', 'ИГРАЧИ У БЛИЗИНИ', 'IGRAČI U BLIZINI', 'IGRALCI V BLIŽINI'],
    ['CITY MAP SECTIONS', 'CITY MAP SECTIONS', 'РАЗДЕЛЫ КАРТЫ ГОРОДА', 'РОЗДІЛИ МАПИ МІСТА', 'РАЗДЗЕЛЫ КАРТЫ ГОРАДА', 'SEKCJE MAPY MIASTA', 'ČÁSTI MAPY MĚSTA', 'ČASTI MAPY MESTA', 'РАЗДЕЛИ НА ГРАДСКАТА КАРТА', 'ДЕЛОВИ НА ГРАДСКАТА МАПА', 'ДЕЛОВИ МАПЕ ГРАДА', 'ODJELJCI KARTE GRADA', 'RAZDELKI ZEMLJEVIDA MESTA'],
    ['CURRENT WEAPON', 'CURRENT WEAPON', 'ТЕКУЩЕЕ ОРУЖИЕ', 'ПОТОЧНА ЗБРОЯ', 'ЦЯПЕРАШНЯЯ ЗБРОЯ', 'AKTUALNA BROŃ', 'AKTUÁLNÍ ZBRAŇ', 'AKTUÁLNA ZBRAŇ', 'ТЕКУЩО ОРЪЖИЕ', 'ТЕКОВНО ОРУЖЈЕ', 'ТРЕНУТНО ОРУЖЈЕ', 'TRENUTNO ORUŽJE', 'TRENUTNO OROŽJE'],
    ['SELECT WEAPON', 'SELECT WEAPON', 'ВЫБРАТЬ ОРУЖИЕ', 'ВИБРАТИ ЗБРОЮ', 'АБРАЦЬ ЗБРОЮ', 'WYBIERZ BROŃ', 'VYBER ZBRAŇ', 'VYBER ZBRAŇ', 'ИЗБЕРИ ОРЪЖИЕ', 'ИЗБЕРИ ОРУЖЈЕ', 'ИЗАБЕРИ ОРУЖЈЕ', 'ODABERI ORUŽJE', 'IZBERI OROŽJE'],
    ['Tap a weapon or press its key to equip it.', 'Tap a weapon or press its key to equip it.', 'Нажмите на оружие или его клавишу, чтобы выбрать его.', 'Торкніться зброї або натисніть її клавішу, щоб вибрати її.', 'Націсніце на зброю або яе клавішу, каб выбраць яе.', 'Kliknij broń lub naciśnij jej klawisz, aby ją wybrać.', 'Klikni na zbraň nebo stiskni její klávesu.', 'Ťukni na zbraň alebo stlač jej kláves.', 'Докосни оръжието или натисни неговия клавиш.', 'Допрете оружје или притиснете го копчето.', 'Додирни оружје или притисни његов тастер.', 'Dodirni oružje ili pritisni njegovu tipku.', 'Tapni orožje ali pritisni njegovo tipko.'],
    ['ON FOOT', 'ON FOOT', 'ПЕШКОМ', 'ПІШКИ', 'ПЕШКІ', 'PIESZO', 'PĚŠKY', 'PEŠO', 'ПЕША', 'ПЕШ', 'ПЕШКЕ', 'PJEŠICE', 'PEŠ'],
    ['VEHICLE WEAPONS', 'VEHICLE WEAPONS', 'ОРУЖИЕ В МАШИНЕ', 'ЗБРОЯ ТРАНСПОРТУ', 'ЗБРОЯ ТРАНСПАРТУ', 'BROŃ POJAZDU', 'ZBRANĚ VOZIDLA', 'ZBRANE VOZIDLA', 'ОРЪЖИЯ НА ПРЕВОЗНОТО СРЕДСТВО', 'ОРУЖЈА НА ВОЗИЛОТО', 'ОРУЖЈЕ ВОЗИЛА', 'ORUŽJE VOZILA', 'OROŽJE VOZILA'],
    ['NO AMMO', 'NO AMMO', 'НЕТ БОЕПРИПАСОВ', 'НЕМАЄ НАБОЇВ', 'НЯМАЕ ПАТРОНАЎ', 'BRAK AMUNICJI', 'BEZ NÁBOJŮ', 'BEZ NÁBOJOV', 'НЯМА БОЕПРИПАСИ', 'НЕМА МУНИЦИЈА', 'НЕМА МУНИЦИЈЕ', 'NEMA STRELJIVA', 'NI STRELIVA'],
    ['IN CAR', 'IN CAR', 'В МАШИНЕ', 'У МАШИНІ', 'У МАШЫНЕ', 'W POJEŹDZIE', 'VE VOZIDLE', 'VO VOZIDLE', 'В КОЛАТА', 'ВО ВОЗИЛО', 'У ВОЗИЛУ', 'U VOZILU', 'V VOZILU'],
    ['READY', 'READY', 'ГОТОВО', 'ГОТОВО', 'ГАТОВА', 'GOTOWE', 'PŘIPRAVENO', 'PRIPRAVENÉ', 'ГОТОВО', 'ПОДГОТВЕНО', 'СПРЕМНО', 'SPREMNO', 'PRIPRAVLJENO'],
    ['CLOSE', 'CLOSE', 'ЗАКРЫТЬ', 'ЗАКРИТИ', 'ЗАКРЫЦЬ', 'ZAMKNIJ', 'ZAVŘÍT', 'ZAVRIEŤ', 'ЗАТВОРИ', 'ЗАТВОРИ', 'ЗАТВОРИ', 'ZATVORI', 'ZAPRI'],
    ['CLOSE CHAT', 'CLOSE CHAT', 'ЗАКРЫТЬ ЧАТ', 'ЗАКРИТИ ЧАТ', 'ЗАКРЫЦЬ ЧАТ', 'ZAMKNIJ CZAT', 'ZAVŘÍT CHAT', 'ZAVRIEŤ CHAT', 'ЗАТВОРИ ЧАТА', 'ЗАТВОРИ ГО ЧАТОТ', 'ЗАТВОРИ ЧЕТ', 'ZATVORI CHAT', 'ZAPRI KLEPET'],
    ['SEND', 'SEND', 'ОТПРАВИТЬ', 'НАДІСЛАТИ', 'АДПРАВІЦЬ', 'WYŚLIJ', 'ODESLAT', 'ODOSLAŤ', 'ИЗПРАТИ', 'ИСПРАТИ', 'ПОШАЉИ', 'POŠALJI', 'POŠLJI'],
    ['Enter to send · Esc to close', 'Enter to send · Esc to close', 'Enter — отправить · Esc — закрыть', 'Enter — надіслати · Esc — закрити', 'Enter — адправіць · Esc — закрыць', 'Enter — wyślij · Esc — zamknij', 'Enter — odeslat · Esc — zavřít', 'Enter — odoslať · Esc — zavrieť', 'Enter — изпрати · Esc — затвори', 'Enter — испрати · Esc — затвори', 'Enter — пошаљи · Esc — затвори', 'Enter — pošalji · Esc — zatvori', 'Enter — pošlji · Esc — zapri'],
    ['No other players nearby.', 'No other players nearby.', 'Рядом нет других игроков.', 'Поруч немає інших гравців.', 'Побач няма іншых гульцоў.', 'W pobliżu nie ma innych graczy.', 'V okolí nejsou žádní další hráči.', 'V okolí nie sú žiadni ďalší hráči.', 'Няма други играчи наблизо.', 'Нема други играчи во близина.', 'Нема других играча у близини.', 'Nema drugih igrača u blizini.', 'V bližini ni drugih igralcev.'],
    ['DISTANCE', 'DISTANCE', 'РАССТОЯНИЕ', 'ВІДСТАНЬ', 'АДЛЕГЛАСЦЬ', 'ODLEGŁOŚĆ', 'VZDÁLENOST', 'VZDIALENOSŤ', 'РАЗСТОЯНИЕ', 'РАСТОЈАНИЕ', 'УДАЉЕНОСТ', 'UDALJENOST', 'RAZDALJA'],
    ['FISTS', 'FISTS', 'КУЛАКИ', 'КУЛАКИ', 'КУЛАКІ', 'PIĘŚCI', 'PĚSTI', 'PÄSTE', 'ЮМРУЦИ', 'ТУПАНИЦИ', 'ПЕСНИЦЕ', 'ŠAKE', 'PESTI'],
    ['PISTOL', 'PISTOL', 'ПИСТОЛЕТ', 'ПІСТОЛЕТ', 'ПІСТАЛЕТ', 'PISTOLET', 'PISTOLE', 'PIŠTOĽ', 'ПИСТОЛЕТ', 'ПИШТОЛ', 'ПИШТОЉ', 'PIŠTOLJ', 'PIŠTOLA'],
    ['DUAL PISTOL', 'DUAL PISTOL', 'ДВА ПИСТОЛЕТА', 'ПАРА ПІСТОЛЕТІВ', 'ДВА ПІСТАЛЕТЫ', 'PODWÓJNE PISTOLETY', 'DVOJITÉ PISTOLE', 'DVOJITÁ PIŠTOĽ', 'ДВА ПИСТОЛЕТА', 'ДВОЈНИ ПИШТОЛИ', 'ДВОСТРУКИ ПИШТОЉ', 'DVOSTRUKI PIŠTOLJI', 'DVOJNI PIŠTOLI'],
    ['MACHINE GUN', 'MACHINE GUN', 'ПУЛЕМЁТ', 'КУЛЕМЕТ', 'КУЛЕМЁТ', 'KARABIN MASZYNOWY', 'KULOMET', 'GUĽOMET', 'КАРАБИНА', 'ПОЛУАВТОМАТСКА ПУШКА', 'АУТОМАТ', 'PUŠKOMITRALJEZ', 'MITRALJEZ'],
    ['SHOTGUN', 'SHOTGUN', 'ДРОБОВИК', 'ДРОБОВИК', 'ДРАБАВІК', 'STRZELBA', 'BROKOVNICE', 'BROKOVNICA', 'ПУШКА', 'САЧМАРКА', 'САЧМАРИЦА', 'SAČMARICA', 'ŠIBRENICA'],
    ['ELECTRO GUN', 'ELECTRO GUN', 'ЭЛЕКТРОПУШКА', 'ЕЛЕКТРОРУШНИЦЯ', 'ЭЛЕКТРАПУШКА', 'BROŃ ELEKTRYCZNA', 'ELEKTROZBRAŇ', 'ELEKTROZBRAŇ', 'ЕЛЕКТРООРЪЖИЕ', 'ЕЛЕКТРИЧНО ОРУЖЈЕ', 'ЕЛЕКТРИЧНО ОРУЖЈЕ', 'ELEKTRIČNO ORUŽJE', 'ELEKTRIČNO OROŽJE'],
    ['FLAMETHROWER', 'FLAMETHROWER', 'ОГНЕМЁТ', 'ВОГНЕМЕТ', 'АГНЯМЁТ', 'MIOTACZ OGNIA', 'PLAMENOMET', 'PLAMEŇOMET', 'ОГНЕХВЪРГАЧКА', 'ПЛАМЕНОФРЛАЧ', 'БАЦАЧ ПЛАМЕНА', 'BACAČ PLAMENA', 'METALNIK PLAMENA'],
    ['ROCKET LAUNCHER', 'ROCKET LAUNCHER', 'РАКЕТНИЦА', 'РАКЕТНА УСТАНОВКА', 'РАКЕТНАЯ УСТАНОЎКА', 'WYRZUTNIA RAKIET', 'RAKETOMET', 'RAKETOMET', 'РАКЕТОМЕТ', 'РАКЕТОФРЛАЧ', 'РАКЕТНИ БАЦАЧ', 'RAKETNI BACAČ', 'RAKETOMET'],
    ['GRENADES', 'GRENADES', 'ГРАНАТЫ', 'ГРАНАТИ', 'ГРАНАТЫ', 'GRANATY', 'GRANÁTY', 'GRANÁTY', 'ГРАНАТИ', 'ГРАНАТИ', 'ГРАНАТЕ', 'GRANATE', 'GRANATE'],
    ['MOLOTOVS', 'MOLOTOVS', 'КОКТЕЙЛИ МОЛОТОВА', 'КОКТЕЙЛІ МОЛОТОВА', 'КАКТЭЙЛІ МАЛОТАВА', 'MOŁOTOWY', 'MOLOTOVY', 'MOLOTOVY', 'КОКТЕЙЛИ МОЛОТОВ', 'МОЛОТОВИ КОКТЕЛИ', 'МОЛОТОВЉЕВИ КОКТЕЛИ', 'MOLOTOVLJEVI KOKTELI', 'MOLOTOVI KOKTAJLI'],
    ['VEHICLE GUN', 'VEHICLE GUN', 'ПУЛЕМЁТ МАШИНЫ', 'КУЛЕМЕТ ТРАНСПОРТУ', 'КУЛЕМЁТ МАШЫНЫ', 'BROŃ POJAZDU', 'ZBRAŇ VOZIDLA', 'ZBRAŇ VOZIDLA', 'ОРЪЖИЕ НА ПРЕВОЗНОТО СРЕДСТВО', 'ОРУЖЈЕ НА ВОЗИЛОТО', 'ОРУЖЈЕ ВОЗИЛА', 'ORUŽJE VOZILA', 'OROŽJE VOZILA'],
    ['OIL SLICK', 'OIL SLICK', 'МАСЛЯНАЯ ЛУЖА', 'МАСЛЯНА ПЛЯМА', 'АЛЕЙНАЯ ПЛЯМА', 'PLAMA OLEJU', 'OLEJOVÁ SKVRNA', 'OLEJOVÁ ŠKVRNA', 'МАСЛЕНА ПЛЯМА', 'МАСЛЕНА ДАМКА', 'УЛЈАНА МРЉА', 'ULJNA MRLJA', 'OLJNI MADEŽ'],
    ['CAR MINES', 'CAR MINES', 'АВТОМОБИЛЬНЫЕ МИНЫ', 'АВТОМОБІЛЬНІ МІНИ', 'АЎТАМАБІЛЬНЫЯ МІНЫ', 'MINY SAMOCHODOWE', 'AUTOMOBILOVÉ MINY', 'AUTOMOBILOVÉ MÍNY', 'АВТОМОБИЛНИ МИНИ', 'АВТОМОБИЛСКИ МИНИ', 'АУТОМОБИЛСКЕ МИНЕ', 'AUTOMOBILSKE MINE', 'AVTOMOBILSKE MINE'],
    ['CAR JUMP', 'CAR JUMP', 'ПРЫЖОК НА МАШИНЕ', 'СТРИБОК АВТОМОБІЛЯ', 'СКОК МАШЫНЫ', 'SKOK SAMOCHODEM', 'SKOK AUTEM', 'SKOK AUTOM', 'СКОК С КОЛАТА', 'СКОК СО КОЛА', 'СКОК АУТОМОБИЛА', 'SKOK AUTOMOBILOM', 'SKOK Z AVTOMOBILOM'],
    ['MISSILES', 'MISSILES', 'РАКЕТЫ', 'РАКЕТИ', 'РАКЕТЫ', 'RAKIETY', 'RAKETY', 'RAKETY', 'РАКЕТИ', 'РАКЕТИ', 'РАКЕТЕ', 'RAKETE', 'RAKETE'],
    ['TANK CANNON', 'TANK CANNON', 'ТАНКОВАЯ ПУШКА', 'ТАНКОВА ГАРМАТА', 'ТАНКАВАЯ ГАРМАТА', 'ARMATA CZOŁGOWA', 'TANKOVÉ DĚLO', 'TANKOVÉ DELO', 'ТАНКОВО ОРЪДИЕ', 'ТЕНКОВСКИ ТОП', 'ТЕНКОВСКИ ТОП', 'TENKOVSKI TOP', 'TANKOVSKI TOP'],
    ['WATER CANNON', 'WATER CANNON', 'ВОДОМЁТ', 'ВОДОМЕТ', 'ВАДАМЁТ', 'ARMATKA WODNA', 'VODNÍ DĚLO', 'VODNÉ DELO', 'ВОДНО ОРЪДИЕ', 'ВОДЕН ТОП', 'ВОДЕНИ ТОП', 'VODENI TOP', 'VODNI TOP'],
    ['MINIGUN', 'MINIGUN', 'МИНИГАН', 'МІНІГАН', 'МІНІГАН', 'MINIGUN', 'MINIGUN', 'MINIGUN', 'МИНИГЪН', 'МИНИГАН', 'МИНИГАН', 'MINIGUN', 'MINIGUN'],
    ['CHAT', 'CHAT', 'ЧАТ', 'ЧАТ', 'ЧАТ', 'CZAT', 'CHAT', 'CHAT', 'ЧАТ', 'ЧАТ', 'ЧЕТ', 'ČAT', 'KLEPET'],
    ['CASH', 'CASH', 'ДЕНЬГИ', 'ГРОШІ', 'ГРОШЫ', 'GOTÓWKA', 'PENÍZE', 'PENIAZE', 'ПАРИ', 'ПАРИ', 'НОВАЦ', 'NOVAC', 'DENAR'],
    ['STOLEN CAR POINTER', 'STOLEN CAR POINTER', 'УКАЗАТЕЛЬ УГНАННОЙ МАШИНЫ', 'ВКАЗІВНИК ВИКРАДЕНОГО АВТО', 'УКАЗАЛЬНІК СКРАДЗЕНАЙ МАШЫНЫ', 'WSKAŹNIK SKRADZIONEGO AUTA', 'UKAZATEL ODCIZENÉHO AUTA', 'UKAZOVATEĽ ODCUDZENÉHO AUTA', 'МАРКЕР ЗА ОТКРАДНАТА КОЛА', 'ПОКАЗУВАЧ УКРАДЕНОГ ВОЗИЛА', 'POKAZIVAČ UKRADENOG AUTA', 'POKAZIVAČ UKRADENOG AUTA', 'KAZALNIK UKRADENEGA AVTA'],
    ['SHOW STOLEN CAR ON CITY MAP', 'SHOW STOLEN CAR ON CITY MAP', 'ПОКАЗАТЬ УГНАННУЮ МАШИНУ НА КАРТЕ', 'ПОКАЗАТИ ВИКРАДЕНЕ АВТО НА МАПІ', 'ПАКАЗАЦЬ СКРАДЗЕНУЮ МАШЫНУ НА КАРЦЕ', 'POKAŻ SKRADZIONE AUTO NA MAPIE', 'ZOBRAZIT ODCIZENÉ AUTO NA MAPĚ', 'ZOBRAZIŤ ODCUDZENÉ AUTO NA MAPE', 'ПОКАЖИ ОТКРАДНАТАТА КОЛА НА КАРТАТА', 'ПРИКАЖИ ГО УКРАДЕНОТО ВОЗИЛО НА МАПАТА', 'PRIKAŽI UKRADENI AUTO NA KARTI', 'PRIKAŽI UKRADENI AUTO NA KARTI', 'POKAŽI UKRADENI AVTO NA ZEMLJEVIDU'],
    ['HIDE CAR POINTER', 'HIDE CAR POINTER', 'СКРЫТЬ УКАЗАТЕЛЬ МАШИНЫ', 'ПРИХОВАТИ ВКАЗІВНИК АВТО', 'СХАВАЦЬ УКАЗАЛЬНІК МАШЫНЫ', 'UKRYJ WSKAŹNIK AUTA', 'SKRÝT UKAZATEL AUTA', 'SKRYŤ UKAZOVATEĽ AUTA', 'СКРИЙ МАРКЕРА ЗА КОЛАТА', 'СКРИЈ ГО ПОКАЗУВАЧОТ НА ВОЗИЛОТО', 'SAKRIJ POKAZIVAČ AUTA', 'SAKRIJ POKAZIVAČ AUTA', 'SKRIJ KAZALNIK AVTA'],
    ['YOUR CAR WAS STOLEN', 'YOUR CAR WAS STOLEN', 'ВАШУ МАШИНУ УГНАЛИ', 'ВАШЕ АВТО ВИКРАЛИ', 'ТВАЮ МАШЫНУ СКРАЛІ', 'SKRADZIONO TWOJE AUTO', 'TVOJE AUTO BYLO UKRADENO', 'TVOJE AUTO UKRADLI', 'ОТКРАДНАХА КОЛАТА ТИ', 'ТИ ГО УКРАДОА ВОЗИЛОТО', 'UKRALI SU TI AUTO', 'UKRALI SU TI AUTO', 'UKRADLI SO TI AVTO'],
    ['{distance} BLOCKS AWAY', '{distance} BLOCKS AWAY', 'В {distance} КВАРТАЛАХ ОТСЮДА', 'ЗА {distance} КВАРТАЛІВ', 'ЗА {distance} КВАРТАЛАЎ', '{distance} KWARTAŁY DALEJ', '{distance} BLOKŮ ODTUD', '{distance} BLOKOV ODTIAĽTO', '{distance} КВАРТАЛА ОТТУК', 'НА {distance} БЛОКА ОДТУКА', '{distance} BLOKOVA DALJE', '{distance} BLOKA DALJE', '{distance} BLOKOV STRAN'],
    ['YOUR STOLEN CAR', 'YOUR STOLEN CAR', 'ВАША УГНАННАЯ МАШИНА', 'ВАШЕ ВИКРАДЕНЕ АВТО', 'ТВАЯ СКРАДЗЕНАЯ МАШЫНА', 'TWOJE SKRADZIONE AUTO', 'TVOJE UKRADENÉ AUTO', 'TVOJE ODCUDZENÉ AUTO', 'ТВОЯТА ОТКРАДНАТА КОЛА', 'ТВОЕТО УКРАДЕНО ВОЗИЛО', 'TVOJ UKRADENI AUTO', 'TVOJ UKRADENI AUTO', 'TVOJ UKRADENI AVTO'],
    ['FUEL', 'FUEL', 'ТОПЛИВО', 'ПАЛИВО', 'ПАЛІВА', 'PALIWO', 'PALIVO', 'PALIVO', 'ГОРИВО', 'ГОРИВО', 'ГОРИВО', 'GORIVO', 'GORIVO'],
    ['STORE', 'STORE', 'МАГАЗИН', 'КРАМНИЦЯ', 'КРАМА', 'SKLEP', 'OBCHOD', 'OBCHOD', 'МАГАЗИН', 'ПРОДАВНИЦА', 'PRODAVNICA', 'TRGOVINA', 'TRGOVINA'],
    ['LEAVE', 'LEAVE', 'ВЫЙТИ', 'ВИЙТИ', 'ВЫЙСЦІ', 'WYJDŹ', 'ODEJÍT', 'ODÍSŤ', 'ИЗХОД', 'ИЗЛЕЗ', 'ИЗАЂИ', 'IZAĐI', 'ZAPUSTI'],
    ['BUY', 'BUY', 'КУПИТЬ', 'КУПИТИ', 'КУПІЦЬ', 'KUP', 'KOUPIT', 'KÚPIŤ', 'КУПИ', 'КУПИ', 'КУПИ', 'KUPI', 'KUPI'],
    ['REST', 'REST', 'ОТДОХНУТЬ', 'ВІДПОЧИТИ', 'АДПАЧЫЦЬ', 'ODPOCZNIJ', 'ODPOČINOUT SI', 'ODDYCHOVAŤ', 'ПОЧИНИ', 'ОДМОРИ', 'ОДМОРИ', 'ODMORI', 'POČIVAJ'],
    ['FREE', 'FREE', 'БЕСПЛАТНО', 'БЕЗКОШТОВНО', 'БЯСПЛАТНА', 'ZA DARMO', 'ZDARMA', 'ZADARMO', 'БЕЗПЛАТНО', 'БЕСПЛАТНО', 'БЕСПЛАТНО', 'BESPLATNO', 'BREZPLAČNO'],
    ['PRESS ENTER OR ESC TO LEAVE', 'PRESS ENTER OR ESC TO LEAVE', 'ENTER ИЛИ ESC — ВЫЙТИ', 'ENTER АБО ESC — ВИЙТИ', 'ENTER ЦІ ESC — ВЫЙСЦІ', 'ENTER LUB ESC — WYJDŹ', 'ENTER NEBO ESC — ODEJÍT', 'ENTER ALEBO ESC — ODÍSŤ', 'ENTER ИЛИ ESC — ИЗХОД', 'ENTER ИЛИ ESC — ИЗЛЕЗ', 'ENTER ИЛИ ESC — ИЗАЂИ', 'ENTER ILI ESC — IZAĐI', 'ENTER ALI ESC — ZAPUSTI'],
    ['PURCHASE COMPLETE', 'PURCHASE COMPLETE', 'ПОКУПКА СОВЕРШЕНА', 'ПОКУПКУ ЗДІЙСНЕНО', 'ПАКУПОЎКА ЗДЗЕЙСНЕНА', 'ZAKUP ZAKOŃCZONY', 'NÁKUP DOKONČEN', 'NÁKUP DOKONČENÝ', 'ПОКУПКАТА Е УСПЕШНА', 'КУПУВАЊЕТО Е УСПЕШНО', 'КУПОВИНА ЈЕ УСПЕШНА', 'KUPNJA USPJELA', 'NAKUP USPEL'],
    ['NOT ENOUGH CASH', 'NOT ENOUGH CASH', 'НЕДОСТАТОЧНО ДЕНЕГ', 'НЕДОСТАТНЬО ГРОШЕЙ', 'НЕДАСТАТКОВА ГРОШАЙ', 'ZA MAŁO PIENIĘDZY', 'NEDOSTATEK PENĚZ', 'NEDOSTATOK PEŇAZÍ', 'НЕДОСТАТЪЧНО ПАРИ', 'НЕМА ДОВОЛНО ПАРИ', 'НЕМА ДОВОЉНО НОВЦА', 'NEMA DOVOLJNO NOVCA', 'PREMALO DENARJA'],
    ['ITEM UNAVAILABLE', 'ITEM UNAVAILABLE', 'ТОВАР НЕДОСТУПЕН', 'ТОВАР НЕДОСТУПНИЙ', 'ТАВАР НЕДАСТУПНЫ', 'TOWAR NIEDOSTĘPNY', 'ZBOŽÍ NENÍ K DISPOZICI', 'TOVAR NIE JE DOSTUPNÝ', 'АРТИКУЛЪТ Е НЕДОСТЪПЕН', 'ПРОИЗВОДОТ НЕ Е ДОСТАПЕН', 'АРТИКАЛ НИЈЕ ДОСТУПАН', 'PROIZVOD NIJE DOSTUPAN', 'IZDELEK NI NA VOLJO'],
    ['SAFEHOUSE ALREADY OWNED', 'SAFEHOUSE ALREADY OWNED', 'УБЕЖИЩЕ УЖЕ ЕСТЬ', 'СХОВОК ВЖЕ НАЛЕЖИТЬ', 'ПРЫТУЛАК УЖО ЁСЦЬ', 'MASZ JUŻ KRYJÓWKĘ', 'ÚKRYT UŽ VLASTNÍŠ', 'ÚKRYT UŽ VLASTNÍŠ', 'ВЕЧЕ ИМАТЕ УБЕЖИЩЕ', 'ВЕЌЕ ИМАТЕ ЗАСОЛНИШТЕ', 'ВЕЋ ПОСЕДУЈЕШ СКЛОНИШТЕ', 'VEĆ IMAŠ SKLONIŠTE', 'VARNO HIŠO ŽE IMAŠ'],
    ['NO CLEAR DELIVERY SPOT', 'NO CLEAR DELIVERY SPOT', 'НЕТ МЕСТА ДЛЯ ДОСТАВКИ', 'НЕМАЄ ВІЛЬНОГО МІСЦЯ ДЛЯ ДОСТАВКИ', 'НЯМА ВОЛЬНАГА МЕСЦА ДЛЯ ДАСТАЎКІ', 'BRAK WOLNEGO MIEJSCA DOSTAWY', 'NENÍ VOLNÉ MÍSTO PRO DORUČENÍ', 'NIE JE VOĽNÉ MIESTO NA DORUČENIE', 'НЯМА СВОБОДНО МЯСТО ЗА ДОСТАВКА', 'НЕМА СЛОБОДНО МЕСТО ЗА ДОСТАВА', 'НЕМА СЛОБОДНОГ МЕСТА ЗА ИСПОРУКУ', 'NEMA SLOBODNOG MJESTA ZA DOSTAVU', 'NI PROSTEGA MESTA ZA DOSTAVO'],
    ['MARKET', 'MARKET', 'МАГАЗИН', 'КРАМНИЦЯ', 'КРАМА', 'SKLEP', 'OBCHOD', 'OBCHOD', 'ПАЗАР', 'ПАЗАР', 'ПРОДАВНИЦА', 'TRGOVINA', 'TRGOVINA'],
    ['CLINIC', 'CLINIC', 'КЛИНИКА', 'КЛІНІКА', 'ПАЛІКЛІНІКА', 'KLINIKA', 'KLINIKA', 'KLINIKA', 'КЛИНИКА', 'КЛИНИКА', 'КЛИНИКА', 'KLINIKA', 'KLINIKA'],
    ['GUN SHOP', 'GUN SHOP', 'ОРУЖЕЙНЫЙ МАГАЗИН', 'ЗБРОЙНА КРАМНИЦЯ', 'КРАМА ЗБРОІ', 'SKLEP Z BRONIĄ', 'OBCHOD SE ZBRANĚMI', 'OBCHOD SO ZBRAŇAMI', 'ОРЪЖЕЕН МАГАЗИН', 'ПРОДАВНИЦА ЗА ОРУЖЈЕ', 'ПРОДАВНИЦА ОРУЖЈА', 'TRGOVINA ORUŽJEM', 'TRGOVINA Z OROŽJEM'],
    ['CAR DEALER', 'CAR DEALER', 'АВТОСАЛОН', 'АВТОСАЛОН', 'АЎТАСАЛОН', 'SALON SAMOCHODOWY', 'PRODEJNA AUT', 'PREDAJŇA ÁUT', 'АВТОСАЛОН', 'АВТОСАЛОН', 'АУТО-САЛОН', 'AUTOHIŠA', 'AVTOHIŠA'],
    ['SAFEHOUSE', 'SAFEHOUSE', 'УБЕЖИЩЕ', 'СХОВОК', 'ПРЫТУЛАК', 'KRYJÓWKA', 'ÚKRYT', 'ÚKRYT', 'УБЕЖИЩЕ', 'ЗАСОЛНИШТЕ', 'СКЛОНИШТЕ', 'SKLONIŠTE', 'VARNA HIŠA'],
    ['SNACK', 'SNACK', 'ЗАКУСКА', 'ПЕРЕКУС', 'ПЕРАКУС', 'PRZEKĄSKA', 'SVAČINA', 'DESIATA', 'ЗАКУСКА', 'УЖИНКА', 'УЖИНА', 'UŽINA', 'MALICA'],
    ['MEDKIT', 'MEDKIT', 'АПТЕЧКА', 'АПТЕЧКА', 'АПТЭЧКА', 'APTECZKA', 'LÉKÁRNIČKA', 'LEKÁRNIČKA', 'АПТЕЧКА', 'КОМПЛЕТ ЗА ПРВА ПОМОШ', 'KOMPLET PRVE POMOĆI', 'PRVA POMOČ', 'PRVA POMOČ'],
    ['ARMOUR PLATE', 'ARMOUR PLATE', 'БРОНЕПЛИТА', 'БРОНЕПЛИТА', 'БРАНЯПЛІТА', 'PŁYTA PANCERNA', 'PANCÉŘOVÁ DESKA', 'PANCEROVÁ PLATŇA', 'БРОНЕПЛОЧА', 'ОКЛОПНА ПЛОЧА', 'ОКЛОПНА ПЛОЧА', 'OKLOPNA PLOČA', 'OKLEPNA PLOŠČA'],
    ['FIRST AID KIT', 'FIRST AID KIT', 'НАБОР ПЕРВОЙ ПОМОЩИ', 'НАБІР ПЕРШОЇ ДОПОМОГИ', 'НАБОР ПЕРШАЙ ДАПАМОГІ', 'ZESTAW PIERWSZEJ POMOCY', 'SADA PRVNÍ POMOCI', 'SÚPRAVA PRVEJ POMOCI', 'КОМПЛЕКТ ЗА ПЪРВА ПОМОЩ', 'КОМПЛЕТ ЗА ПРВА ПОМОШ', 'KOMPLET PRVE POMOĆI', 'KOMPLET PRVE POMOČI', 'KOMPLET PRVE POMOČI'],
    ['PISTOL AMMO', 'PISTOL AMMO', 'ПАТРОНЫ ДЛЯ ПИСТОЛЕТА', 'НАБОЇ ДЛЯ ПІСТОЛЕТА', 'ПАТРОНЫ ДЛЯ ПІСТАЛЕТА', 'AMUNICJA DO PISTOLETU', 'NÁBOJE DO PISTOLE', 'NÁBOJE DO PIŠTOLE', 'ПАТРОНИ ЗА ПИСТОЛЕТ', 'МУНИЦИЈА ЗА ПИШТОЛ', 'МУНИЦИЈА ЗА ПИШТОЉ', 'STRELJIVO ZA PIŠTOLJ', 'STRELIVO ZA PIŠTOLO'],
    ['DUAL PISTOLS', 'DUAL PISTOLS', 'ДВА ПИСТОЛЕТА', 'ПАРА ПІСТОЛЕТІВ', 'ДВА ПІСТАЛЕТЫ', 'DWA PISTOLETY', 'DVOJITÉ PISTOLE', 'DVOJITÁ PIŠTOĽ', 'ДВА ПИСТОЛЕТА', 'ДВОЈНИ ПИШТОЛИ', 'ДВОСТРУКИ ПИШТОЉ', 'DVOSTRUKI PIŠTOLJI', 'DVOJNI PIŠTOLI'],
    ['COUPE', 'COUPE', 'КУПЕ', 'КУПЕ', 'КУПЭ', 'KUPÉ', 'KUPÉ', 'KUPÉ', 'КУПЕ', 'КУПЕ', 'КУПЕ', 'KUPÉ', 'KUPE'],
    ['SPEEDSTER', 'SPEEDSTER', 'СПИДСТЕР', 'СПІДСТЕР', 'СПІДСТЭР', 'SPORTOWE', 'SPORTOVNÍ VŮZ', 'ŠPORTIAK', 'СПОРТЕН АВТОМОБИЛ', 'СПОРТСКИ АУТОМОБИЛ', 'SPORTSKI AUTO', 'ŠPORTNI AVTO', 'ŠPORTNI AVTO'],
    ['PICKUP', 'PICKUP', 'ПИКАП', 'ПІКАП', 'ПІКАП', 'PICKUP', 'PICK-UP', 'PICKUP', 'ПИКАП', 'ПИКАП', 'PICKUP', 'PICKUP', 'PICKUP'],
    ['APARTMENT', 'APARTMENT', 'КВАРТИРА', 'КВАРТИРА', 'КВАТЭРА', 'MIESZKANIE', 'BYT', 'BYT', 'АПАРТАМЕНТ', 'СТАН', 'STAN', 'STANOVANJE', 'STANOVANJE'],
    ['RESTORE 25 HEALTH', 'RESTORE 25 HEALTH', 'ВОССТАНОВИТЬ 25 ЗДОРОВЬЯ', 'ВІДНОВИТИ 25 ЗДОРОВ’Я', 'АДНАВІЦЬ 25 АДЗІНАК ЗДАРОЎЯ', 'PRZYWRÓĆ 25 ZDROWIA', 'OBNOVIT 25 ZDRAVÍ', 'OBNOVIŤ 25 ZDRAVIA', 'ВЪЗСТАНОВИ 25 ЗДРАВЕ', 'ОБНОВИ 25 ЗДРАВЈЕ', 'ВРАТИ 25 ЗДРАВЉА', 'VRATI 25 ZDRAVLJA', 'OBNOVI 25 ZDRAVJA'],
    ['RESTORE 70 HEALTH', 'RESTORE 70 HEALTH', 'ВОССТАНОВИТЬ 70 ЗДОРОВЬЯ', 'ВІДНОВИТИ 70 ЗДОРОВ’Я', 'АДНАВІЦЬ 70 АДЗІНАК ЗДАРОЎЯ', 'PRZYWRÓĆ 70 ZDROWIA', 'OBNOVIT 70 ZDRAVÍ', 'OBNOVIŤ 70 ZDRAVIA', 'ВЪЗСТАНОВИ 70 ЗДРАВЕ', 'ОБНОВИ 70 ЗДРАВЈЕ', 'ВРАТИ 70 ЗДРАВЉА', 'VRATI 70 ZDRAVLJA', 'OBNOVI 70 ZDRAVJA'],
    ['ADD 40 ARMOUR', 'ADD 40 ARMOUR', 'ДОБАВИТЬ 40 БРОНИ', 'ДОДАТИ 40 БРОНІ', 'ДАДАЦЬ 40 АБАРОНЫ', 'DODAJ 40 PANCERZA', 'PŘIDEJ 40 BRNĚNÍ', 'PRIDAJ 40 BRNENIA', 'ДОБАВИ 40 БРОНЯ', 'ДОДАДИ 40 ОКЛОП', 'ДОДАЈ 40 ОКЛОПА', 'DODAJ 40 OKLOPA', 'DODAJ 40 OKLEPA'],
    ['RESTORE FULL HEALTH', 'RESTORE FULL HEALTH', 'ПОЛНОЕ ВОССТАНОВЛЕНИЕ ЗДОРОВЬЯ', 'ПОВНЕ ВІДНОВЛЕННЯ ЗДОРОВ’Я', 'ПОВНАЕ АДНАЎЛЕННЕ ЗДАРОЎЯ', 'PEŁNE ZDROWIE', 'PLNÉ ZDRAVÍ', 'PLNÉ ZDRAVIE', 'ПЪЛНО ЗДРАВЕ', 'ЦЕЛОСНО ЗДРАВЈЕ', 'ПОТПУНО ЗДРАВЉЕ', 'POLNO ZDRAVJE', 'POLNO ZDRAVJE'],
    ['80 ROUNDS', '80 ROUNDS', '80 ПАТРОНОВ', '80 НАБОЇВ', '80 ПАТРОНАЎ', '80 NABOJÓW', '80 NÁBOJŮ', '80 NÁBOJOV', '80 ПАТРОНА', '80 МУНИЦИЈА', '80 МУНИЦИЈЕ', '80 METKOV', '80 NABOJEV'],
    ['60 ROUNDS', '60 ROUNDS', '60 ПАТРОНОВ', '60 НАБОЇВ', '60 ПАТРОНАЎ', '60 NABOJÓW', '60 NÁBOJŮ', '60 NÁBOJOV', '60 ПАТРОНА', '60 МУНИЦИЈА', '60 МУНИЦИЈЕ', '60 METKOV', '60 NABOJEV'],
    ['120 ROUNDS', '120 ROUNDS', '120 ПАТРОНОВ', '120 НАБОЇВ', '120 ПАТРОНАЎ', '120 NABOJÓW', '120 NÁBOJŮ', '120 NÁBOJOV', '120 ПАТРОНА', '120 МУНИЦИЈА', '120 МУНИЦИЈЕ', '120 METKOV', '120 NABOJEV'],
    ['32 SHELLS', '32 SHELLS', '32 ДРОБОВЫХ ПАТРОНА', '32 ДРОБОВІ НАБОЇ', '32 ДРАБАВЫЯ ПАТРОНЫ', '32 NABOJE STRZELBOWE', '32 BROKOVÝCH NÁBOJŮ', '32 BROKOVÝCH NÁBOJOV', '32 ПАТРОНА ЗА ПУШКА', '32 ПАТРОНИ ЗА САЧМАРКА', '32 ПАТРОНЕ ЗА САЧМАРИЦУ', '32 PATRON ZA SAČMARICO', '32 NABOJEV ZA ŠIBRENICO'],
    ['READY TO DRIVE', 'READY TO DRIVE', 'ГОТОВ К ПОЕЗДКЕ', 'ГОТОВА ДО ПОЇЗДКИ', 'ГАТОВЫ ДА ЕЗДЫ', 'GOTOWY DO JAZDY', 'PŘIPRAVENO K JÍZDĚ', 'PRIPRAVENÉ NA JAZDU', 'ГОТОВ ЗА ШОФИРАНЕ', 'СПРЕМЕН ЗА ВОЗЕЊЕ', 'SPREMAN ZA VOŽNJU', 'PRIPRAVLJEN ZA VOŽNJO', 'PRIPRAVLJEN ZA VOŽNJO'],
    ['FAST CITY CAR', 'FAST CITY CAR', 'БЫСТРАЯ ГОРОДСКАЯ МАШИНА', 'ШВИДКЕ МІСЬКЕ АВТО', 'ХУТКІ ГОРАДСКІ АЎТАМОБІЛЬ', 'SZYBKIE AUTO MIEJSKIE', 'RYCHLÉ MĚSTSKÉ AUTO', 'RÝCHLE MESTSKÉ AUTO', 'БЪРЗ ГРАДСКИ АВТОМОБИЛ', 'БРЗ ГРАДСКИ АВТОМОБИЛ', 'BRZI GRADSKI AUTO', 'HITER MESTNI AVTO', 'HITER MESTNI AVTO'],
    ['UTILITY VEHICLE', 'UTILITY VEHICLE', 'РАБОЧИЙ АВТОМОБИЛЬ', 'УНІВЕРСАЛЬНЕ АВТО', 'ПРАЦОЎНЫ АЎТАМОБІЛЬ', 'UŻYTKOWY POJAZD', 'UŽITKOVÉ VOZIDLO', 'ÚŽITKOVÉ VOZIDLO', 'ПОЛЕЗЕН АВТОМОБИЛ', 'КОРИСНО ВОЗИЛО', 'KORISNO VOZILO', 'UPORABNO VOZILO', 'UPORABNO VOZILO'],
    ['OWN A SAFEHOUSE · RESPAWN HERE', 'OWN A SAFEHOUSE · RESPAWN HERE', 'КУПИ УБЕЖИЩЕ · ВОЗРОЖДАЙСЯ ЗДЕСЬ', 'ВОЛОДІЙ СХОВКОМ · ВІДРОДЖУЙСЯ ТУТ', 'МАЙ ПРЫТУЛАК · АДРАДЖАЙСЯ ТУТ', 'VLASTNÍ KRYJÓWKA · RESPAWNUJ TUTAJ', 'VLASTNÍ ÚKRYT · RESPAWNUJ ZDE', 'VLASTNÝ ÚKRYT · RESPAWNUJ TU', 'ИМАЙ УБЕЖИЩЕ · ВЪЗРАЖДАЙ СЕ ТУК', 'ПОСЕДУЈ ЗАСОЛНИШТЕ · ПОНОВО СЕ ПОЈАВИ ТУ', 'IMAJ SKLONIŠTE · VRATI SE OVDJE', 'IMEJ SKLONIŠČE · PONOVNO SE POJAVI TUKAJ', 'IMEJ VARNO HIŠO · POJAVI SE TUKAJ'],
    ['REST AT HOME', 'REST AT HOME', 'ОТДОХНУТЬ ДОМА', 'ВІДПОЧИТИ ВДОМА', 'АДПАЧЫЦЬ ДОМА', 'ODPOCZNIJ W DOMU', 'ODPOČIŇ SI DOMA', 'ODDYCHUJ DOMA', 'ПОЧИВАЙ ВКЪЩИ', 'ОДМОРИ СЕ ДОМА', 'ODMORI SE KOD KUĆE', 'ODPOČIJ DOMA', 'POČIVAJ DOMA'],
    ['PRESS ENTER TO ENTER', 'PRESS ENTER TO ENTER', 'НАЖМИ ENTER, ЧТОБЫ ВОЙТИ', 'НАТИСНИ ENTER, ЩОБ УВІЙТИ', 'НАЦІСНІ ENTER, КАБ УВАЙСЦІ', 'NACIŚNIJ ENTER, ABY WEJŚĆ', 'STISKNI ENTER PRO VSTUP', 'STLAČ ENTER PRE VSTUP', 'НАТИСНИ ENTER, ЗА ДА ВЛЕЗЕШ', 'ПРИТИСНИ ENTER ЗА УЛАЗ', 'PRITISNI ENTER ZA ULAZ', 'PRITISNI ENTER ZA VSTOP', 'PRITISNI ENTER ZA VSTOP'],
    ['TAP CAR TO ENTER', 'TAP CAR TO ENTER', 'НАЖМИ КНОПКУ МАШИНЫ, ЧТОБЫ ВОЙТИ', 'НАТИСНИ КНОПКУ АВТО, ЩОБ УВІЙТИ', 'НАЦІСНІ КНОПКУ АЎТА, КАБ УВАЙСЦІ', 'DOTKNIJ PRZYCISKU AUTA, ABY WEJŚĆ', 'KLEPNI NA TLAČÍTKO AUTA', 'ŤUKNI NA TLAČIDLO AUTA', 'НАТИСНИ БУТОНА ЗА КОЛА, ЗА ДА ВЛЕЗЕШ', 'ПРИТИСНИ ДУГМЕ ЗА АУТО', 'PRITISNI TIPKU ZA AUTO', 'TAPNI GUMB AVTO', 'TAPNI GUMB AVTO'],
    ['PRESS 1-4 TO BUY · ENTER OR ESC TO LEAVE', 'PRESS 1-4 TO BUY · ENTER OR ESC TO LEAVE', 'НАЖМИ 1-4 ДЛЯ ПОКУПКИ · ENTER ИЛИ ESC — ВЫЙТИ', 'НАТИСНИ 1-4, ЩОБ КУПИТИ · ENTER АБО ESC — ВИЙТИ', 'НАЦІСНІ 1-4 ДЛЯ ПАКУПКІ · ENTER ЦІ ESC — ВЫЙСЦІ', 'KUPUJ KLAWISZAMI 1-4 · ENTER LUB ESC — WYJDŹ', 'KOUPI 1-4 · ENTER NEBO ESC — ODEJÍT', 'KÚP 1-4 · ENTER ALEBO ESC — ODÍSŤ', 'КУПИ С 1-4 · ENTER ИЛИ ESC — ИЗХОД', 'КУПУВАЈ СО 1-4 · ENTER ИЛИ ESC — ИЗЛЕЗ', 'КУПУЈ 1-4 · ENTER ИЛИ ESC — ИЗАЂИ', 'KUPUJ TIPKAMA 1-4 · ENTER ILI ESC — IZAĐI', 'KUPI Z 1-4 · ENTER ALI ESC — ZAPUSTI'],
    ['PRESS 1-9 TO BUY · ENTER OR ESC TO LEAVE', 'PRESS 1-9 TO BUY · ENTER OR ESC TO LEAVE', 'НАЖМИ 1-9 ДЛЯ ПОКУПКИ · ENTER ИЛИ ESC — ВЫЙТИ', 'НАТИСНИ 1-9, ЩОБ КУПИТИ · ENTER АБО ESC — ВИЙТИ', 'НАЦІСНІ 1-9 ДЛЯ ПАКУПКІ · ENTER ЦІ ESC — ВЫЙСЦІ', 'KUPUJ KLAWISZAMI 1-9 · ENTER LUB ESC — WYJDŹ', 'KOUPI 1-9 · ENTER NEBO ESC — ODEJÍT', 'KÚP 1-9 · ENTER ALEBO ESC — ODÍSŤ', 'КУПИ С 1-9 · ENTER ИЛИ ESC — ИЗХОД', 'КУПУВАЈ СО 1-9 · ENTER ИЛИ ESC — ИЗЛЕЗ', 'КУПУЈ 1-9 · ENTER ИЛИ ESC — ИЗАЂИ', 'KUPUJ TIPKAMA 1-9 · ENTER ILI ESC — IZAĐI', 'KUPI Z 1-9 · ENTER ALI ESC — ZAPUSTI'],
    ['160 CHARGES', '160 CHARGES', '160 ЗАРЯДОВ', '160 ЗАРЯДІВ', '160 ЗАРАДАЎ', '160 ŁADUNKÓW', '160 NÁBOJŮ', '160 NÁBOJOV', '160 ЗАРЯДА', '160 ПОЛНЕЊА', '160 ПУЊЕЊА', '160 PUNJENJA', '160 POLNJENJ'],
    ['200 FUEL', '200 FUEL', '200 ЕДИНИЦ ТОПЛИВА', '200 ОДИНИЦЬ ПАЛИВА', '200 АДЗІНАК ПАЛІВА', '200 JEDNOSTEK PALIWA', '200 JEDNOTEK PALIVA', '200 JEDNOTIEK PALIVA', '200 ЕДИНИЦИ ГОРИВО', '200 ЕДИНИЦИ ГОРИВО', '200 ЈЕДИНИЦА ГОРИВА', '200 JEDINICA GORIVA', '200 ENOT GORIVA'],
    ['8 ROCKETS', '8 ROCKETS', '8 РАКЕТ', '8 РАКЕТ', '8 РАКЕТ', '8 RAKIET', '8 RAKET', '8 RAKIET', '8 РАКЕТИ', '8 РАКЕТИ', '8 РАКЕТА', '8 RAKETA', '8 RAKET'],
    ['8 GRENADES', '8 GRENADES', '8 ГРАНАТ', '8 ГРАНАТ', '8 ГРАНАТ', '8 GRANAT', '8 GRANÁTŮ', '8 GRANÁTOV', '8 ГРАНАТИ', '8 ГРАНАТИ', '8 ГРАНАТА', '8 GRANATA', '8 GRANAT'],
    ['8 MOLOTOVS', '8 MOLOTOVS', '8 КОКТЕЙЛЕЙ МОЛОТОВА', '8 КОКТЕЙЛІВ МОЛОТОВА', '8 КАКТЭЙЛЯЎ МАЛОТАВА', '8 KOKTAJLI MOŁOTOWA', '8 MOLOTOVOVÝCH KOKTEJLŮ', '8 MOLOTOVOVÝCH KOKTAILOV', '8 КОКТЕЙЛА МОЛОТОВ', '8 МОЛОТОВИ КОКТЕЛИ', '8 МОЛОТОВЉЕВИХ КОКТЕЛА', '8 MOLOTOVLJEV KOKTELA', '8 MOLOTOVOVIH KOKTAJLOV'],
    ['ARMY BASE', 'ARMY BASE', 'ВОЕННАЯ БАЗА', 'ВІЙСЬКОВА БАЗА', 'ВАЕННАЯ БАЗА', 'BAZA WOJSKOWA', 'VOJENSKÁ ZÁKLADNA', 'VOJENSKÁ ZÁKLADŇA', 'ВОЕННА БАЗА', 'ВОЕНА БАЗА', 'ВОЈНА БАЗА', 'VOJNA BAZA', 'VOJAŠKA BAZA'],
    ['ARMY GUARD', 'ARMY GUARD', 'ВОЕННЫЙ ОХРАННИК', 'ВІЙСЬКОВИЙ ВАРТОВИЙ', 'ВАЕННЫ ВАРТАВЫ', 'STRAŻNIK WOJSKOWY', 'VOJENSKÁ STRÁŽ', 'VOJENSKÁ STRÁŽ', 'ВОЕНЕН ОХРАНИТЕЛ', 'ВОЕНСКИ ЧУВАР', 'ВОЈНИ СТРАЖАР', 'VOJNI ČUVAR', 'VOJAŠKI STRAŽAR'],
    ['ROXTOWN POLICE · CENTRAL HOLDING', 'ROXTOWN POLICE · CENTRAL HOLDING', 'ПОЛИЦИЯ РОКСТАУНА · ИЗОЛЯТОР', 'ПОЛІЦІЯ РОКСТАУНА · ІЗОЛЯТОР', 'ПАЛІЦЫЯ РОКСТАЎНА · ІЗАЛЯТАР', 'POLICJA ROXTOWN · ARESZT', 'POLICIE ROXTOWN · ZÁCHYTKA', 'POLÍCIA ROXTOWN · ZÁCHYTKA', 'ПОЛИЦИЯ ROXTOWN · АРЕСТ', 'ПОЛИЦИЈА ROXTOWN · ПРИТВОР', 'ПОЛИЦИЈА ROXTOWN · ПРИТВОР', 'POLICIJA ROXTOWN · PRITVOR', 'POLICIJA ROXTOWN · PRIDRŽANJE'],
    ['IN CUSTODY', 'IN CUSTODY', 'ПОД СТРАЖЕЙ', 'ПІД ВАРТОЮ', 'ПАД ВАРТАЙ', 'W ARESZCIE', 'VE VAZBĚ', 'VO VÄZBE', 'В АРЕСТА', 'ВО ПРИТВОР', 'У ПРИТВОРУ', 'U PRITVORU', 'V PRIPORU'],
    ['WAIT OUT THE CLOCK OR PAY TO LEAVE EARLY', 'WAIT OUT THE CLOCK OR PAY TO LEAVE EARLY', 'ДОЖДИТЕСЬ КОНЦА СРОКА ИЛИ ЗАПЛАТИТЕ ЗА ДОСРОЧНЫЙ ВЫХОД', 'ДОЧЕКАЙТЕСЯ КІНЦЯ СТРОКУ АБО СПЛАТІТЬ ЗА ДОСТРОКОВИЙ ВИХІД', 'Дачакайся канца тэрміну або заплаці за датэрміновы выхад', 'Poczekaj do końca kary lub zapłać za wcześniejsze wyjście', 'Počkej na konec trestu, nebo zaplať za dřívější propuštění', 'Počkaj na koniec trestu alebo zaplať za skoršie prepustenie', 'Изчакайте края на присъдата или платете за ранно освобождаване', 'Почекај до истекот на казната или плати за предвремено ослободување', 'САЧЕКАЈ ДА ИСТЕКНЕ КАЗНА ИЛИ ПЛАТИ ЗА РАНИЈИ ИЗЛАЗ', 'Sačekaj da kazna istekne ili plati za raniji izlazak', 'Počakaj do konca kazni ali plačaj za predčasni izpust'],
    ['POST BAIL', 'POST BAIL', 'ЗАПЛАТИТЬ ЗАЛОГ', 'СПЛАТИТИ ЗАСТАВУ', 'ЗАПЛАЦІЦЬ ЗАЛОГ', 'WPŁAĆ KAUCJĘ', 'SLOŽIT KAUCI', 'ZLOŽIŤ KAUCIU', 'ПЛАТИ ЗА ГАРАНЦИЯ', 'ПЛАТИ КАУЦИЈА', 'ПЛАТИ КАУЦИЈУ', 'PLATI KAUCIJU', 'PLAČAJ VARŠČINO'],
    ['PRESS B OR ENTER TO POST BAIL', 'PRESS B OR ENTER TO POST BAIL', 'НАЖМИТЕ B ИЛИ ENTER, ЧТОБЫ ВНЕСТИ ЗАЛОГ', 'НАТИСНІТЬ B АБО ENTER, ЩОБ СПЛАТИТИ ЗАСТАВУ', 'НАЦІСНІ B АБО ENTER, КАБ ЗАПЛАЦІЦЬ ЗАЛОГ', 'NACIŚNIJ B LUB ENTER, ABY WPŁACIĆ KAUCJĘ', 'STISKNI B NEBO ENTER PRO SLOŽENÍ KAUCE', 'STLAČ B ALEBO ENTER PRE ZLOŽENIE KAUCIE', 'НАТИСНЕТЕ B ИЛИ ENTER, ЗА ДА ПЛАТИТЕ', 'ПРИТИСНИ B ИЛИ ENTER ЗА ДА ПЛАТИШ КАУЦИЈА', 'ПРИТИСНИ B ИЛИ ENTER ДА ПОЛОЖИШ КАУЦИЈУ', 'PRITISNI B ILI ENTER ZA UPLATU KAUCIJE', 'PRITISNI B ALI ENTER ZA PLAČILO VARŠČINE'],
    ['SENTENCE · {time} SEC', 'SENTENCE · {time} SEC', 'СРОК · {time} СЕК', 'СТРОК · {time} С', 'ТЭРМІН · {time} С', 'KARA · {time} S', 'TREST · {time} S', 'TREST · {time} S', 'ПРИСЪДА · {time} СЕК', 'КАЗНА · {time} СЕК', 'КАЗНА · {time} СЕК', 'KAZNA · {time} SEK', 'KAZEN · {time} S'],
    ['NOT ENOUGH CASH FOR BAIL', 'NOT ENOUGH CASH FOR BAIL', 'НЕДОСТАТОЧНО ДЕНЕГ ДЛЯ ЗАЛОГА', 'НЕДОСТАТНЬО ГРОШЕЙ ДЛЯ ЗАСТАВИ', 'НЕ ХАПАЕ ГРОШАЙ НА ЗАЛОГ', 'ZA MAŁO PIENIĘDZY NA KAUCJĘ', 'NEDOSTATEK PENĚZ NA KAUCI', 'NEDOSTATOK PEŇAZÍ NA KAUCIU', 'НЯМА ДОСТАТЪЧНО ПАРИ ЗА ГАРАНЦИЯ', 'НЕМА ДОВОЛНО ПАРИ ЗА КАУЦИЈА', 'НЕМА ДОВОЉНО НОВЦА ЗА КАУЦИЈУ', 'NEMA DOVOLJNO NOVCA ZA KAUCIJU', 'PREMALO DENARJA ZA VARŠČINO'],
    ['NOT ENOUGH CASH FOR BAIL · ₽{amount}', 'NOT ENOUGH CASH FOR BAIL · ₽{amount}', 'НЕДОСТАТОЧНО ДЕНЕГ ДЛЯ ЗАЛОГА · ₽{amount}', 'НЕДОСТАТНЬО ГРОШЕЙ ДЛЯ ЗАСТАВИ · ₽{amount}', 'НЕ ХАПАЕ ГРОШАЙ НА ЗАЛОГ · ₽{amount}', 'ZA MAŁO PIENIĘDZY NA KAUCJĘ · ₽{amount}', 'NEDOSTATEK PENĚZ NA KAUCI · ₽{amount}', 'NEDOSTATOK PEŇAZÍ NA KAUCIU · ₽{amount}', 'НЯМА ДОСТАТЪЧНО ПАРИ ЗА ГАРАНЦИЯ · ₽{amount}', 'НЕМА ДОВОЛНО ПАРИ ЗА КАУЦИЈА · ₽{amount}', 'НЕМА ДОВОЉНО НОВЦА ЗА КАУЦИЈУ · ₽{amount}', 'NEMA DOVOLJNO NOVCA ZA KAUCIJU · ₽{amount}', 'PREMALO DENARJA ZA VARŠČINO · ₽{amount}'],
    ['POST BAIL · ₽{amount}', 'POST BAIL · ₽{amount}', 'ЗАПЛАТИТЬ ЗАЛОГ · ₽{amount}', 'СПЛАТИТИ ЗАСТАВУ · ₽{amount}', 'ЗАПЛАЦІЦЬ ЗАЛОГ · ₽{amount}', 'WPŁAĆ KAUCJĘ · ₽{amount}', 'SLOŽIT KAUCI · ₽{amount}', 'ZLOŽIŤ KAUCIU · ₽{amount}', 'ПЛАТИ ЗА ГАРАНЦИЯ · ₽{amount}', 'ПЛАТИ КАУЦИЈА · ₽{amount}', 'ПЛАТИ КАУЦИЈУ · ₽{amount}', 'PLATI KAUCIJU · ₽{amount}', 'PLAČAJ VARŠČINO · ₽{amount}'],
    ['YOU HELD UP {name} · +₽{amount}', 'YOU HELD UP {name} · +₽{amount}', 'ВЫ ОГРАБИЛИ ИГРОКА {name} · +₽{amount}', 'ВИ ОГРАБУВАЛИ ГРАВЦЯ {name} · +₽{amount}', 'ТЫ АБРАБАВАЎ ГУЛЬНЯ {name} · +₽{amount}', 'OKRADŁEŚ GRACZA {name} · +₽{amount}', 'PŘEPADL JSI HRÁČE {name} · +₽{amount}', 'PREPADOL SI HRÁČA {name} · +₽{amount}', 'ОГРАБИХТЕ ИГРАЧА {name} · +₽{amount}', 'ОГРАБИ ГО ИГРАЧОТ {name} · +₽{amount}', 'ОПЉАЧКАО СИ ИГРАЧА {name} · +₽{amount}', 'OPLJAČKAO SI IGRAČA {name} · +₽{amount}', 'OROPAL SI IGALCA {name} · +₽{amount}'],
    ['TARGET HAS NO CASH', 'TARGET HAS NO CASH', 'У ЦЕЛИ НЕТ ДЕНЕГ', 'У ЦІЛІ НЕМАЄ ГРОШЕЙ', 'У МЭТЫ НЯМА ГРОШАЙ', 'CEL NIE MA GOTÓWKI', 'CÍL NEMÁ PENÍZE', 'CIEĽ NEMÁ PENIAZE', 'ЦЕЛТА НЯМА ПАРИ', 'ЦЕЛТА НЕМА ПАРИ', 'ЦИЉ НЕМА НОВЦА', 'META NEMA NOVCA', 'TARČA NIMA DENARJA'],
    ['YOUR WALLET IS FULL', 'YOUR WALLET IS FULL', 'ВАШ КОШЕЛЁК ПОЛОН', 'ВАШ ГАМАНЕЦЬ ПОВНИЙ', 'ТВАІ ГАМАНЕЦ ПОВНЫ', 'TWÓJ PORTFEL JEST PEŁNY', 'MÁŠ PLNOU PENĚŽENKU', 'MÁŠ PLNÚ PEŇAŽENKU', 'ПОРТФЕЙЛЪТ ВИ Е ПЪЛЕН', 'ПАРИЧНИКОТ ТИ Е ПОЛН', 'НОВЧАНИК ТИ ЈЕ ПУН', 'NOVČANIK TI JE PUN', 'TVOJA DENARNICA JE POLNA'],
    ['NO ONE TO ROB IN RANGE', 'NO ONE TO ROB IN RANGE', 'РЯДОМ НЕКОГО ОГРАБИТЬ', 'НЕМАЄ КОГО ГРАБУВАТИ ПОРУЧ', 'ПОРУЧ НЯМА КАГО АБРАБАВАЦЬ', 'NIKOGO DO OBRABOWANIA W POBLIŻU', 'V DOSAHU NENÍ NIKDO K OLUPENÍ', 'NABLÍZKU NIE JE NIK, KOHO OKRADNÚŤ', 'НАБЛИЗО НЯМА КОГО ДА ОГРАБИТЕ', 'НЕМА НИКОЈ ЗА ОГРАБУВАЊЕ ВО БЛИЗИНА', 'НЕМА НИКОГА ЗА ПЉАЧКУ У БЛИЗИНИ', 'NEMA NIKOGA ZA PLJAČKU U BLIZINI', 'V BLIŽINI NI NIKOGAR ZA ROP'],
    ['YOU WERE ROBBED · −₽{amount}', 'YOU WERE ROBBED · −₽{amount}', 'ВАС ОГРАБИЛИ · −₽{amount}', 'ВАС ОГРАБУВАЛИ · −₽{amount}', 'ЦЯБЕ АБРАБАВАЛІ · −₽{amount}', 'ZOSTAŁEŚ OKRADZIONY · −₽{amount}', 'BYL JSI OKRADEN · −₽{amount}', 'BOL SI OKRADNUTÝ · −₽{amount}', 'ОГРАБИХА ВИ · −₽{amount}', 'ТЕ ОГРАБИЈА · −₽{amount}', 'ОПЉАЧКАН СИ · −₽{amount}', 'OPLJAČKAN SI · −₽{amount}', 'OROPALI SO TE · −₽{amount}'],
    ['ARRESTED', 'ARRESTED', 'АРЕСТОВАН', 'ЗААРЕШТОВАНО', 'АРЭШТАВАНЫ', 'ARESZTOWANY', 'ZATČEN', 'ZATKNUTÝ', 'АРЕСТУВАН', 'УАПСЕН', 'УХАПШЕН', 'UHAPŠEN', 'ARETIRAN'],
    ['BAIL POSTED · RELEASED', 'BAIL POSTED · RELEASED', 'ЗАЛОГ ВНЕСЁН · ВЫ НА СВОБОДЕ', 'ЗАСТАВУ СПЛАЧЕНО · ВАС ЗВІЛЬНЕНО', 'ЗАЛОГ ЗАПЛАЧАНЫ · ВЫЗВОЛЕНЫ', 'KAUCJA WPŁACONA · ZWOLNIONY', 'KAUCE SLOŽENA · PROPUŠTĚN', 'KAUCIA ZLOŽENÁ · PREPUSTENÝ', 'ГАРАНЦИЯТА Е ПЛАТЕНА · ОСВОБОДЕН', 'КАУЦИЈАТА Е ПЛАТЕНА · ОСЛОБОДЕН', 'КАУЦИЈА УПЛАЋЕНА · ОСЛОБОЂЕН', 'KAUCIJA UPLAĆENA · OSLOBOĐEN', 'VARŠČINA PLAČANA · IZPUŠČEN'],
    ['SENTENCE SERVED · RELEASED', 'SENTENCE SERVED · RELEASED', 'СРОК ОТБЫТ · ВЫ НА СВОБОДЕ', 'СТРОК ВІДБУТО · ВАС ЗВІЛЬНЕНО', 'ТЭРМІН АДБЫТЫ · ВЫЗВОЛЕНЫ', 'KARA ODBYTA · ZWOLNIONY', 'TREST ODSLOUŽEN · PROPUŠTĚN', 'TREST ODSLÚŽENÝ · PREPUSTENÝ', 'ПРИСЪДАТА Е ИЗЛЕЖАНА · ОСВОБОДЕН', 'КАЗНАТА Е ОТСЛУЖЕНА · ОСЛОБОДЕН', 'КАЗНА ИЗДРЖАНА · ОСЛОБОЂЕН', 'KAZNA ODSLUŽENA · OSLOBOĐEN', 'KAZEN ODSLUŽENA · IZPUŠČEN'],
    ['PRESS V TO ROB', 'PRESS V TO ROB', 'НАЖМИТЕ V, ЧТОБЫ ОГРАБИТЬ', 'НАТИСНІТЬ V, ЩОБ ОГРАБУВАТИ', 'НАЦІСНІ V, КАБ АБРАБАВАЦЬ', 'NACIŚNIJ V, ABY OBRABOWAĆ', 'STISKNI V PRO OLOUPENÍ', 'STLAČ V PRE OKRADNUTIE', 'НАТИСНЕТЕ V, ЗА ДА ОГРАБИТЕ', 'ПРИТИСНИ V ЗА ДА ОГРАБИШ', 'ПРИТИСНИ V ЗА ПЉАЧКУ', 'PRITISNI V ZA PLJAČKU', 'PRITISNI V ZA ROP'],
    ['TAP ROB', 'TAP ROB', 'НАЖМИТЕ, ЧТОБЫ ОГРАБИТЬ', 'НАТИСНІТЬ, ЩОБ ОГРАБУВАТИ', 'НАЦІСНІ, КАБ АБРАБАВАЦЬ', 'DOTKNIJ, ABY OBRABOWAĆ', 'KLEPNUTÍM OLOUPÍŠ', 'ŤUKNUTÍM OKRADNEŠ', 'НАТИСНЕТЕ, ЗА ДА ОГРАБИТЕ', 'ДОПРИ ЗА ДА ОГРАБИШ', 'ДОДИРНИ ЗА ПЉАЧКУ', 'DODIRNI ZA PLJAČKU', 'TAPNI ZA ROP'],
    ['ROB', 'ROB', 'ОГРАБИТЬ', 'ОГРАБУВАТИ', 'АБРАБАВАЦЬ', 'NAPAD', 'LOUPIT', 'OKRADNI', 'ОГРАБИ', 'ОГРАБИ', 'ОПЉАЧКАЈ', 'PLJAČKA', 'ROP'],
    ['ROB A NEARBY PLAYER', 'ROB A NEARBY PLAYER', 'ОГРАБЬТЕ ИГРОКА РЯДОМ', 'ОГРАБУЙТЕ ГРАВЦЯ ПОРУЧ', 'АБРАБУЙ ГУЛЬНЯ РЯДОМ', 'NAPADNIJ GRACZA W POBLIŻU', 'OLUP HRÁČE V OKOLÍ', 'OKRADNI HRÁČA V BLÍZKOSTI', 'ОГРАБИ ИГРАЧ НАБЛИЗО', 'ОГРАБИ ГО ИГРАЧОТ ВО БЛИЗИНА', 'ОПЉАЧКАЈ ИГРАЧА У БЛИЗИНИ', 'OPLJAČKAJ IGRAČA U BLIZINI', 'OROPAJ BLIŽNJEGA IGRALCA'],
    ['Rob a nearby player on foot', 'Rob a nearby player on foot', 'Ограбить игрока рядом можно только пешком', 'Ограбити гравця поруч можна лише пішки', 'Абрабуй гульца пабач толькі пешшу', 'Okradaj pobliskich graczy pieszo', 'Okrást hráče v okolí lze jen pěšky', 'Okradnúť hráča v blízkosti možno iba pešo', 'Ограбвай играч наблизо само пеша', 'Ограбувај го играчот во близина само пеш', 'Опљачкај играча у близини само пешке', 'Pljačkaj igrača u blizini samo pješice', 'Oropaj bližnjega igralca le peš'],
  ];
  for (const [key, ...values] of GAME_UI_ROWS) {
    if (values.length !== GAME_UI_LANGUAGES.length) throw new Error(`[RoxTown i18n] bad game UI translation row: ${key}`);
    values.forEach((value, index) => {
      const language = GAME_UI_LANGUAGES[index];
      EXTRA[language] = { ...EXTRA[language], [key]: value };
    });
    EXTRA.bs = { ...EXTRA.bs, [key]: EXTRA.hr[key] };
  }
  for (const [language, base, tweak] of [
    ['sr-Latn', 'sr-Cyrl', toLatin], ['cnr', 'sr-Cyrl', toLatin], ['hsb', 'cs', (s) => s],
    ['dsb', 'pl', (s) => s], ['rue', 'uk', (s) => s], ['csb', 'pl', (s) => s], ['szl', 'pl', (s) => s],
  ]) EXTRA[language] = { ...EXTRA[language], ...Object.fromEntries(GAME_UI_ROWS.map(([key]) => [key, tweak(EXTRA[base][key])])) };

  const CITY_JOB_UI_KEYS = [
    'CITY JOBS', 'MAKE CASH WITH OTHER PLAYERS', 'COURIER RUN', 'TAXI DRIVER', 'ROADSIDE MECHANIC',
    'COURIER RUN · ₽350', 'TAXI DRIVER · ₽500', 'ROADSIDE MECHANIC · ₽600',
    'Choose a shift to earn cash. Taxi and roadside jobs need a car.', 'City jobs are available in free roam.',
    'CANCEL ACTIVE SHIFT', 'END SHIFT', 'CITY JOB', 'WAITING FOR A PASSENGER', 'DELIVER THE PACKAGE',
    'RIDE TO THE DROP-OFF', 'DRIVE YOUR PASSENGER TO THE DROP-OFF', 'REACH THE SERVICE POINT', 'ACTIVE SHIFT',
    'TAXI SHIFT ACTIVE · FIND A PASSENGER', 'SHIFT STARTED · FOLLOW THE CITY MAP TARGET',
    'PASSENGER JOINED · DRIVE TO THE DROP-OFF', 'SHIFT COMPLETE · +₽{amount}', 'SHIFT CANCELLED',
    'CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS', 'COURIER TARGET', 'TAXI DROP-OFF', 'MECHANIC CALL-OUT',
    'WAVE', 'HIGH-FIVE', 'RIDE', 'REQUEST SENT', 'CHALLENGE', 'INTERACT',
    'Someone is asking to ride with you.', 'ACCEPT RIDE', 'DECLINE', 'A player',
    '{name} is asking to ride with you.', 'RIDE REQUEST SENT · WAIT FOR THE DRIVER', 'RIDE ACCEPTED · HOP IN',
    'RIDE REQUEST DECLINED', 'RIDE REQUEST EXPIRED OR UNAVAILABLE', '{name} is riding with you',
    '{name} declined the ride', 'PLAYER IS TOO FAR AWAY OR BUSY', 'HIGH-FIVE WITH {name} · +₽25',
    '{name} HIGH-FIVED YOU · +₽25', 'YOU WAVED AT {name}', '{name} WAVED AT YOU',
  ];
  const CITY_JOB_UI = {
    ru: {
      'CITY JOBS':'РАБОТА В ГОРОДЕ','MAKE CASH WITH OTHER PLAYERS':'ЗАРАБАТЫВАЙТЕ ВМЕСТЕ С ДРУГИМИ',
      'COURIER RUN':'КУРЬЕР','TAXI DRIVER':'ВОДИТЕЛЬ ТАКСИ','ROADSIDE MECHANIC':'ДОРОЖНЫЙ МЕХАНИК',
      'COURIER RUN · ₽350':'КУРЬЕР · ₽350','TAXI DRIVER · ₽500':'ТАКСИСТ · ₽500','ROADSIDE MECHANIC · ₽600':'МЕХАНИК · ₽600',
      'Choose a shift to earn cash. Taxi and roadside jobs need a car.':'Выберите работу, чтобы заработать. Такси и ремонт требуют машину.',
      'City jobs are available in free roam.':'Работы доступны в свободном режиме.','CANCEL ACTIVE SHIFT':'ОТМЕНИТЬ РАБОТУ','END SHIFT':'ЗАВЕРШИТЬ',
      'CITY JOB':'РАБОТА','WAITING FOR A PASSENGER':'ОЖИДАЕМ ПАССАЖИРА','DELIVER THE PACKAGE':'ДОСТАВЬТЕ ПОСЫЛКУ',
      'RIDE TO THE DROP-OFF':'ЕДЬТЕ К МЕСТУ ВЫСАДКИ','DRIVE YOUR PASSENGER TO THE DROP-OFF':'ДОСТАВЬТЕ ПАССАЖИРА',
      'REACH THE SERVICE POINT':'ДОБЕРИТЕСЬ ДО МАСТЕРСКОЙ','ACTIVE SHIFT':'АКТИВНАЯ РАБОТА',
      'TAXI SHIFT ACTIVE · FIND A PASSENGER':'ТАКСИ · НАЙДИТЕ ПАССАЖИРА','SHIFT STARTED · FOLLOW THE CITY MAP TARGET':'РАБОТА НАЧАТА · СМОТРИТЕ ЦЕЛЬ НА КАРТЕ',
      'PASSENGER JOINED · DRIVE TO THE DROP-OFF':'ПАССАЖИР СЕЛ · ВЕЗИТЕ ЕГО К ЦЕЛИ','SHIFT COMPLETE · +₽{amount}':'РАБОТА ВЫПОЛНЕНА · +₽{amount}',
      'SHIFT CANCELLED':'РАБОТА ОТМЕНЕНА','CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS':'НЕЛЬЗЯ НАЧАТЬ · ПРОВЕРЬТЕ УСЛОВИЯ',
      'COURIER TARGET':'ДОСТАВКА','TAXI DROP-OFF':'ВЫСАДКА ТАКСИ','MECHANIC CALL-OUT':'ВЫЗОВ МЕХАНИКА',
      'WAVE':'ПОМАХАТЬ','HIGH-FIVE':'ДАТЬ ПЯТЬ','RIDE':'ПОПРОСИТЬ ПОДВЕЗТИ','REQUEST SENT':'ЗАПРОС ОТПРАВЛЕН','CHALLENGE':'ВЫЗВАТЬ',
      'INTERACT':'ДЕЙСТВИЕ','Someone is asking to ride with you.':'Кто-то просит вас подвезти.','ACCEPT RIDE':'ПОДВЕЗТИ','DECLINE':'ОТКАЗАТЬ','A player':'Игрок',
      '{name} is asking to ride with you.':'{name} просит вас подвезти.','RIDE REQUEST SENT · WAIT FOR THE DRIVER':'ЗАПРОС ОТПРАВЛЕН · ДОЖДИТЕСЬ ВОДИТЕЛЯ',
      'RIDE ACCEPTED · HOP IN':'СОГЛАСИЕ ПОЛУЧЕНО · САДИТЕСЬ','RIDE REQUEST DECLINED':'В ЗАПРОСЕ НА ПОЕЗДКУ ОТКАЗАНО',
      'RIDE REQUEST EXPIRED OR UNAVAILABLE':'ЗАПРОС ИСТЁК ИЛИ ПОЕЗДКА НЕДОСТУПНА','{name} is riding with you':'{name} едет с вами',
      '{name} declined the ride':'{name} отказался вас везти','PLAYER IS TOO FAR AWAY OR BUSY':'ИГРОК ДАЛЕКО ИЛИ ЗАНЯТ',
      'HIGH-FIVE WITH {name} · +₽25':'ДАЙТЕ ПЯТЬ: {name} · +₽25','{name} HIGH-FIVED YOU · +₽25':'{name} ДАЛ ВАМ ПЯТЬ · +₽25',
      'YOU WAVED AT {name}':'ВЫ ПОМАХАЛИ ИГРОКУ {name}','{name} WAVED AT YOU':'{name} ПОМАХАЛ ВАМ',
    },
    uk: {
      'CITY JOBS':'РОБОТА В МІСТІ','MAKE CASH WITH OTHER PLAYERS':'ЗАРОБЛЯЙТЕ РАЗОМ З ІНШИМИ',
      'COURIER RUN':'КУР’ЄР','TAXI DRIVER':'ВОДІЙ ТАКСІ','ROADSIDE MECHANIC':'ДОРОЖНІЙ МЕХАНІК',
      'COURIER RUN · ₽350':'КУР’ЄР · ₽350','TAXI DRIVER · ₽500':'ТАКСИСТ · ₽500','ROADSIDE MECHANIC · ₽600':'МЕХАНІК · ₽600',
      'Choose a shift to earn cash. Taxi and roadside jobs need a car.':'Оберіть роботу, щоб заробити. Таксі й ремонт потребують авто.',
      'City jobs are available in free roam.':'Робота доступна у вільному режимі.','CANCEL ACTIVE SHIFT':'СКАСУВАТИ РОБОТУ','END SHIFT':'ЗАВЕРШИТИ',
      'CITY JOB':'РОБОТА','WAITING FOR A PASSENGER':'ОЧІКУЄМО ПАСАЖИРА','DELIVER THE PACKAGE':'ДОСТАВТЕ ПОСИЛКУ',
      'RIDE TO THE DROP-OFF':'ЇДЬТЕ ДО МІСЦЯ ВИСАДКИ','DRIVE YOUR PASSENGER TO THE DROP-OFF':'ДОСТАВТЕ ПАСАЖИРА',
      'REACH THE SERVICE POINT':'ДОБЕРІТЬСЯ ДО МАЙСТЕРНІ','ACTIVE SHIFT':'АКТИВНА РОБОТА',
      'TAXI SHIFT ACTIVE · FIND A PASSENGER':'ТАКСІ · ЗНАЙДІТЬ ПАСАЖИРА','SHIFT STARTED · FOLLOW THE CITY MAP TARGET':'РОБОТУ РОЗПОЧАТО · ЦІЛЬ НА МАПІ',
      'PASSENGER JOINED · DRIVE TO THE DROP-OFF':'ПАСАЖИР СІВ · ВЕЗІТЬ ЙОГО ДО ЦІЛІ','SHIFT COMPLETE · +₽{amount}':'РОБОТУ ВИКОНАНО · +₽{amount}',
      'SHIFT CANCELLED':'РОБОТУ СКАСОВАНО','CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS':'НЕ МОЖНА ПОЧАТИ · ПЕРЕВІРТЕ УМОВИ',
      'COURIER TARGET':'ДОСТАВКА','TAXI DROP-OFF':'ВИСАДКА ТАКСІ','MECHANIC CALL-OUT':'ВИКЛИК МЕХАНІКА',
      'WAVE':'ПОМАХАТИ','HIGH-FIVE':'ДАТИ П’ЯТЬ','RIDE':'ПОПРОСИТИ ПІДВЕЗТИ','REQUEST SENT':'ЗАПИТ НАДІСЛАНО','CHALLENGE':'ВИКЛИКАТИ',
      'INTERACT':'ДІЯ','Someone is asking to ride with you.':'Хтось просить вас підвезти.','ACCEPT RIDE':'ПІДВЕЗТИ','DECLINE':'ВІДМОВИТИ','A player':'Гравець',
      '{name} is asking to ride with you.':'{name} просить вас підвезти.','RIDE REQUEST SENT · WAIT FOR THE DRIVER':'ЗАПИТ НАДІСЛАНО · ЗАЧЕКАЙТЕ ВОДІЯ',
      'RIDE ACCEPTED · HOP IN':'ВОДІЙ ЗГОДЕН · СІДАЙТЕ','RIDE REQUEST DECLINED':'У ПОЇЗДЦІ ВІДМОВЛЕНО',
      'RIDE REQUEST EXPIRED OR UNAVAILABLE':'ЗАПИТ ЗАКІНЧИВСЯ АБО ПОЇЗДКА НЕДОСТУПНА','{name} is riding with you':'{name} їде з вами',
      '{name} declined the ride':'{name} відмовився підвезти','PLAYER IS TOO FAR AWAY OR BUSY':'ГРАВЕЦЬ ДАЛЕКО АБО ЗАЙНЯТИЙ',
      'HIGH-FIVE WITH {name} · +₽25':'ДАЙТЕ П’ЯТЬ: {name} · +₽25','{name} HIGH-FIVED YOU · +₽25':'{name} ДАВ ВАМ П’ЯТЬ · +₽25',
      'YOU WAVED AT {name}':'ВИ ПОМАХАЛИ ГРАВЦЮ {name}','{name} WAVED AT YOU':'{name} ПОМАХАВ ВАМ',
    },
    be: {
      'CITY JOBS':'ПРАЦА Ў ГОРАДЗЕ','MAKE CASH WITH OTHER PLAYERS':'ЗАРАБЛЯЙЦЕ РАЗАМ З ІНШЫМІ',
      'COURIER RUN':'КУР’ЕР','TAXI DRIVER':'КІРОЎЦА ТАКСІ','ROADSIDE MECHANIC':'ДАРОЖНЫ МЕХАНІК',
      'COURIER RUN · ₽350':'КУР’ЕР · ₽350','TAXI DRIVER · ₽500':'ТАКСІСТ · ₽500','ROADSIDE MECHANIC · ₽600':'МЕХАНІК · ₽600',
      'Choose a shift to earn cash. Taxi and roadside jobs need a car.':'Выберыце працу, каб зарабіць. Таксі і рамонт патрабуюць аўтамабіль.',
      'City jobs are available in free roam.':'Праца даступная ў вольным рэжыме.','CANCEL ACTIVE SHIFT':'СКАСАВАЦЬ ПРАЦУ','END SHIFT':'ЗАВЯРШЫЦЬ',
      'CITY JOB':'ПРАЦА','WAITING FOR A PASSENGER':'ЧАКАЕМ ПАСАЖЫРА','DELIVER THE PACKAGE':'ДАСТАЎЦЕ ПАСЫЛКУ',
      'RIDE TO THE DROP-OFF':'ЕДЗЬЦЕ ДА МЕСЦА ВЫСАДКІ','DRIVE YOUR PASSENGER TO THE DROP-OFF':'ДАСТАЎЦЕ ПАСАЖЫРА',
      'REACH THE SERVICE POINT':'ДАБЯРЫЦЕСЯ ДА МАЙСТЭРНІ','ACTIVE SHIFT':'АКТЫЎНАЯ ПРАЦА',
      'TAXI SHIFT ACTIVE · FIND A PASSENGER':'ТАКСІ · ЗНАЙДЗІЦЕ ПАСАЖЫРА','SHIFT STARTED · FOLLOW THE CITY MAP TARGET':'ПРАЦА ПАЧАЛАСЯ · МЭТА НА КАРЦЕ',
      'PASSENGER JOINED · DRIVE TO THE DROP-OFF':'ПАСАЖЫР СЕЎ · ВЯЗІЦЕ ЯГО ДА МЭТЫ','SHIFT COMPLETE · +₽{amount}':'ПРАЦА ЗРОБЛЕНА · +₽{amount}',
      'SHIFT CANCELLED':'ПРАЦА СКАСАВАНА','CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS':'НЕЛЬГА ПАЧАЦЬ · ПРАВЕРЦЕ ЎМОВЫ',
      'COURIER TARGET':'ДАСТАЎКА','TAXI DROP-OFF':'ВЫСАДКА ТАКСІ','MECHANIC CALL-OUT':'ВЫКЛІК МЕХАНІКА',
      'WAVE':'ПАМАХАЦЬ','HIGH-FIVE':'ДАЦЬ ПЯЦЬ','RIDE':'ПАПРАСІЦЬ ПАДВЕЗЦІ','REQUEST SENT':'ЗАПЫТ АДПРАЎЛЕНЫ','CHALLENGE':'ВЫКЛІКАЦЬ',
      'INTERACT':'ДЗЕЯННЕ','Someone is asking to ride with you.':'Хтосьці просіць вас падвезці.','ACCEPT RIDE':'ПАДВЕЗЦІ','DECLINE':'АДМОВІЦЬ','A player':'Гулец',
      '{name} is asking to ride with you.':'{name} просіць вас падвезці.','RIDE REQUEST SENT · WAIT FOR THE DRIVER':'ЗАПЫТ АДПРАЎЛЕНЫ · ЧАКАЙЦЕ КІРОЎЦУ',
      'RIDE ACCEPTED · HOP IN':'КІРОЎЦА ЗГОДНЫ · СЯДАЙЦЕ','RIDE REQUEST DECLINED':'У ПАЕЗДЦЫ АДМОВІЛІ',
      'RIDE REQUEST EXPIRED OR UNAVAILABLE':'ЗАПЫТ СКОНЧЫЎСЯ АБО ПАЕЗДКА НЕДАСТУПНАЯ','{name} is riding with you':'{name} едзе з вамі',
      '{name} declined the ride':'{name} адмовіўся везці вас','PLAYER IS TOO FAR AWAY OR BUSY':'ГУЛЕЦ ДАЛЁКА АБО ЗАНЯТЫ',
      'HIGH-FIVE WITH {name} · +₽25':'ДАЦЬ ПЯЦЬ: {name} · +₽25','{name} HIGH-FIVED YOU · +₽25':'{name} ДАЎ ВАМ ПЯЦЬ · +₽25',
      'YOU WAVED AT {name}':'ВЫ ПАМАХАЛІ ГУЛЬЦУ {name}','{name} WAVED AT YOU':'{name} ПАМАХАЎ ВАМ',
    },
    pl: {
      'CITY JOBS':'PRACE MIEJSKIE','MAKE CASH WITH OTHER PLAYERS':'ZARABIAJ RAZEM Z INNYMI',
      'COURIER RUN':'KURIER','TAXI DRIVER':'KIEROWCA TAXI','ROADSIDE MECHANIC':'MECHANIK DROGOWY',
      'COURIER RUN · ₽350':'KURIER · ₽350','TAXI DRIVER · ₽500':'TAKSÓWKA · ₽500','ROADSIDE MECHANIC · ₽600':'MECHANIK · ₽600',
      'Choose a shift to earn cash. Taxi and roadside jobs need a car.':'Wybierz pracę, by zarobić. Taxi i naprawy wymagają samochodu.',
      'City jobs are available in free roam.':'Prace są dostępne w trybie swobodnym.','CANCEL ACTIVE SHIFT':'ANULUJ ZLECENIE','END SHIFT':'ZAKOŃCZ',
      'CITY JOB':'ZLECENIE','WAITING FOR A PASSENGER':'OCZEKIWANIE NA PASAŻERA','DELIVER THE PACKAGE':'DOSTARCZ PACZKĘ',
      'RIDE TO THE DROP-OFF':'JEDŹ DO CELU','DRIVE YOUR PASSENGER TO THE DROP-OFF':'DOWIEŹ PASAŻERA DO CELU',
      'REACH THE SERVICE POINT':'JEDŹ DO PUNKTU NAPRAW','ACTIVE SHIFT':'AKTYWNE ZLECENIE',
      'TAXI SHIFT ACTIVE · FIND A PASSENGER':'TAXI · ZNAJDŹ PASAŻERA','SHIFT STARTED · FOLLOW THE CITY MAP TARGET':'ZLECENIE ROZPOCZĘTE · CEL NA MAPIE',
      'PASSENGER JOINED · DRIVE TO THE DROP-OFF':'PASAŻER WSIADŁ · JEDŹ DO CELU','SHIFT COMPLETE · +₽{amount}':'ZLECENIE WYKONANE · +₽{amount}',
      'SHIFT CANCELLED':'ZLECENIE ANULOWANE','CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS':'NIE MOŻNA ZACZĄĆ · SPRAWDŹ WYMAGANIA',
      'COURIER TARGET':'CEL DOSTAWY','TAXI DROP-OFF':'CEL TAXI','MECHANIC CALL-OUT':'WEZWANIE MECHANIKA',
      'WAVE':'POMACHAJ','HIGH-FIVE':'PRZYBIJ PIĄTKĘ','RIDE':'POPROŚ O PODWÓZKĘ','REQUEST SENT':'WYSŁANO PROŚBĘ','CHALLENGE':'WYZWANIE',
      'INTERACT':'AKCJE','Someone is asking to ride with you.':'Ktoś prosi o podwiezienie.','ACCEPT RIDE':'PODWIEŹ','DECLINE':'ODMÓW','A player':'Gracz',
      '{name} is asking to ride with you.':'{name} prosi o podwiezienie.','RIDE REQUEST SENT · WAIT FOR THE DRIVER':'PROŚBA WYSŁANA · POCZEKAJ NA KIEROWCĘ',
      'RIDE ACCEPTED · HOP IN':'KIEROWCA SIĘ ZGODZIŁ · WSIADAJ','RIDE REQUEST DECLINED':'KIEROWCA ODMÓWIŁ',
      'RIDE REQUEST EXPIRED OR UNAVAILABLE':'PROŚBA WYGASŁA LUB PRZEJAZD NIEDOSTĘPNY','{name} is riding with you':'{name} jedzie z tobą',
      '{name} declined the ride':'{name} odmówił podwózki','PLAYER IS TOO FAR AWAY OR BUSY':'GRACZ JEST ZA DALEKO LUB ZAJĘTY',
      'HIGH-FIVE WITH {name} · +₽25':'PRZYBIJ PIĄTKĘ: {name} · +₽25','{name} HIGH-FIVED YOU · +₽25':'{name} PRZYBIŁ CI PIĄTKĘ · +₽25',
      'YOU WAVED AT {name}':'POMACHAŁEŚ DO {name}','{name} WAVED AT YOU':'{name} CI POMACHAŁ',
    },
    cs: {
      'CITY JOBS':'MĚSTSKÉ PRÁCE','MAKE CASH WITH OTHER PLAYERS':'VYDĚLÁVEJTE S OSTATNÍMI',
      'COURIER RUN':'KURÝR','TAXI DRIVER':'TAXIKÁŘ','ROADSIDE MECHANIC':'SILNIČNÍ MECHANIK',
      'COURIER RUN · ₽350':'KURÝR · ₽350','TAXI DRIVER · ₽500':'TAXI · ₽500','ROADSIDE MECHANIC · ₽600':'MECHANIK · ₽600',
      'Choose a shift to earn cash. Taxi and roadside jobs need a car.':'Vyber si práci a vydělej. Taxi a opravy vyžadují auto.',
      'City jobs are available in free roam.':'Práce jsou dostupné ve volné jízdě.','CANCEL ACTIVE SHIFT':'ZRUŠIT SMĚNU','END SHIFT':'UKONČIT',
      'CITY JOB':'PRÁCE','WAITING FOR A PASSENGER':'ČEKÁNÍ NA CESTUJÍCÍHO','DELIVER THE PACKAGE':'DORUČ BALÍČEK',
      'RIDE TO THE DROP-OFF':'JEĎ NA MÍSTO VÝSTUPU','DRIVE YOUR PASSENGER TO THE DROP-OFF':'DOVEZ CESTUJÍCÍHO DO CÍLE',
      'REACH THE SERVICE POINT':'DOJEĎ DO SERVISU','ACTIVE SHIFT':'AKTIVNÍ SMĚNA',
      'TAXI SHIFT ACTIVE · FIND A PASSENGER':'TAXI · NAJDI CESTUJÍCÍHO','SHIFT STARTED · FOLLOW THE CITY MAP TARGET':'SMĚNA ZAČALA · CÍL JE NA MAPĚ',
      'PASSENGER JOINED · DRIVE TO THE DROP-OFF':'CESTUJÍCÍ NASTOUPIL · JEĎ DO CÍLE','SHIFT COMPLETE · +₽{amount}':'SMĚNA DOKONČENA · +₽{amount}',
      'SHIFT CANCELLED':'SMĚNA ZRUŠENA','CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS':'NELZE ZAČÍT · ZKONTROLUJ PODMÍNKY',
      'COURIER TARGET':'DORUČENÍ','TAXI DROP-OFF':'VÝSTUP TAXI','MECHANIC CALL-OUT':'VÝJEZD MECHANIKA',
      'WAVE':'ZAMÁVAT','HIGH-FIVE':'PLACÁK','RIDE':'POŽÁDAT O SVEZENÍ','REQUEST SENT':'ŽÁDOST ODESLÁNA','CHALLENGE':'VYZVAT',
      'INTERACT':'AKCE','Someone is asking to ride with you.':'Někdo tě žádá o svezení.','ACCEPT RIDE':'SVÉZT','DECLINE':'ODMÍTNOUT','A player':'Hráč',
      '{name} is asking to ride with you.':'{name} tě žádá o svezení.','RIDE REQUEST SENT · WAIT FOR THE DRIVER':'ŽÁDOST ODESLÁNA · POČKEJ NA ŘIDIČE',
      'RIDE ACCEPTED · HOP IN':'ŘIDIČ SOUHLASIL · NASTUP','RIDE REQUEST DECLINED':'ŘIDIČ ODMÍTL',
      'RIDE REQUEST EXPIRED OR UNAVAILABLE':'ŽÁDOST VYPRŠELA NEBO SVEZENÍ NENÍ MOŽNÉ','{name} is riding with you':'{name} jede s tebou',
      '{name} declined the ride':'{name} odmítl svezení','PLAYER IS TOO FAR AWAY OR BUSY':'HRÁČ JE DALEKO NEBO ZANEPRÁZDNĚNÝ',
      'HIGH-FIVE WITH {name} · +₽25':'PLACÁK S {name} · +₽25','{name} HIGH-FIVED YOU · +₽25':'{name} TI DAL PLÁCÁKA · +₽25',
      'YOU WAVED AT {name}':'ZAMÁVAL JSI NA {name}','{name} WAVED AT YOU':'{name} TI ZAMÁVAL',
    },
    bg: {
      'CITY JOBS':'РАБОТА В ГРАДА','MAKE CASH WITH OTHER PLAYERS':'ПЕЧЕЛЕТЕ ЗАЕДНО С ДРУГИТЕ',
      'COURIER RUN':'КУРИЕР','TAXI DRIVER':'ТАКСИ ШОФЬОР','ROADSIDE MECHANIC':'ПЪТЕН МЕХАНИК',
      'COURIER RUN · ₽350':'КУРИЕР · ₽350','TAXI DRIVER · ₽500':'ТАКСИ · ₽500','ROADSIDE MECHANIC · ₽600':'МЕХАНИК · ₽600',
      'Choose a shift to earn cash. Taxi and roadside jobs need a car.':'Изберете работа, за да печелите. Таксито и ремонтът изискват кола.',
      'City jobs are available in free roam.':'Работата е достъпна в свободен режим.','CANCEL ACTIVE SHIFT':'ОТМЕНИ РАБОТАТА','END SHIFT':'ПРИКЛЮЧИ',
      'CITY JOB':'РАБОТА','WAITING FOR A PASSENGER':'ЧАКАМЕ ПЪТНИК','DELIVER THE PACKAGE':'ДОСТАВИ ПРАТКАТА',
      'RIDE TO THE DROP-OFF':'КАРАЙ ДО ЦЕЛТА','DRIVE YOUR PASSENGER TO THE DROP-OFF':'ЗАКАРАЙ ПЪТНИКА ДО ЦЕЛТА',
      'REACH THE SERVICE POINT':'СТИГНИ ДО СЕРВИЗА','ACTIVE SHIFT':'АКТИВНА РАБОТА',
      'TAXI SHIFT ACTIVE · FIND A PASSENGER':'ТАКСИ · НАМЕРИ ПЪТНИК','SHIFT STARTED · FOLLOW THE CITY MAP TARGET':'РАБОТАТА ЗАПОЧНА · ЦЕЛТА Е НА КАРТАТА',
      'PASSENGER JOINED · DRIVE TO THE DROP-OFF':'ПЪТНИКЪТ СЕ КАЧИ · КАРАЙ ДО ЦЕЛТА','SHIFT COMPLETE · +₽{amount}':'РАБОТАТА Е ГОТОВА · +₽{amount}',
      'SHIFT CANCELLED':'РАБОТАТА Е ОТМЕНЕНА','CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS':'НЕ МОЖЕ ДА ЗАПОЧНЕ · ПРОВЕРИ УСЛОВИЯТА',
      'COURIER TARGET':'ДОСТАВКА','TAXI DROP-OFF':'СПИРКА НА ТАКСИ','MECHANIC CALL-OUT':'ПОВИКВАНЕ НА МЕХАНИК',
      'WAVE':'МАХНИ','HIGH-FIVE':'ДАЙ ПЕТ','RIDE':'ПОИСКАЙ ПРЕВОЗ','REQUEST SENT':'ЗАЯВКАТА Е ИЗПРАТЕНА','CHALLENGE':'ПРЕДИЗВИКАЙ',
      'INTERACT':'ДЕЙСТВИЕ','Someone is asking to ride with you.':'Някой иска да го превозиш.','ACCEPT RIDE':'ПРЕВОЗИ','DECLINE':'ОТКАЖИ','A player':'Играч',
      '{name} is asking to ride with you.':'{name} иска да го превозиш.','RIDE REQUEST SENT · WAIT FOR THE DRIVER':'ЗАЯВКАТА Е ИЗПРАТЕНА · ИЗЧАКАЙ ШОФЬОРА',
      'RIDE ACCEPTED · HOP IN':'ШОФЬОРЪТ ПРИЕ · КАЧИ СЕ','RIDE REQUEST DECLINED':'ШОФЬОРЪТ ОТКАЗА',
      'RIDE REQUEST EXPIRED OR UNAVAILABLE':'ЗАЯВКАТА ИЗТЕЧЕ ИЛИ ПРЕВОЗЪТ Е НЕВЪЗМОЖЕН','{name} is riding with you':'{name} пътува с теб',
      '{name} declined the ride':'{name} отказа превоза','PLAYER IS TOO FAR AWAY OR BUSY':'ИГРАЧЪТ Е ДАЛЕЧ ИЛИ ЗАЕТ',
      'HIGH-FIVE WITH {name} · +₽25':'ДАЙ ПЕТ НА {name} · +₽25','{name} HIGH-FIVED YOU · +₽25':'{name} ТИ ДАДЕ ПЕТ · +₽25',
      'YOU WAVED AT {name}':'МАХНА НА {name}','{name} WAVED AT YOU':'{name} ТИ МАХНА',
    },
    hr: {
      'CITY JOBS':'GRADSKI POSLOVI','MAKE CASH WITH OTHER PLAYERS':'ZARADI S DRUGIM IGRAČIMA',
      'COURIER RUN':'KURIR','TAXI DRIVER':'TAKSI VOZAČ','ROADSIDE MECHANIC':'CESTOVNI MEHANIČAR',
      'COURIER RUN · ₽350':'KURIR · ₽350','TAXI DRIVER · ₽500':'TAKSI · ₽500','ROADSIDE MECHANIC · ₽600':'MEHANIČAR · ₽600',
      'Choose a shift to earn cash. Taxi and roadside jobs need a car.':'Odaberi posao i zaradi. Taksi i popravak traže automobil.',
      'City jobs are available in free roam.':'Poslovi su dostupni u slobodnoj vožnji.','CANCEL ACTIVE SHIFT':'OTKAŽI POSAO','END SHIFT':'ZAVRŠI',
      'CITY JOB':'POSAO','WAITING FOR A PASSENGER':'ČEKA SE PUTNIK','DELIVER THE PACKAGE':'DOSTAVI PAKET',
      'RIDE TO THE DROP-OFF':'VOZI DO CILJA','DRIVE YOUR PASSENGER TO THE DROP-OFF':'DOVEZI PUTNIKA DO CILJA',
      'REACH THE SERVICE POINT':'STIGNI DO SERVISA','ACTIVE SHIFT':'AKTIVAN POSAO',
      'TAXI SHIFT ACTIVE · FIND A PASSENGER':'TAKSI · PRONAĐI PUTNIKA','SHIFT STARTED · FOLLOW THE CITY MAP TARGET':'POSAO JE POČEO · CILJ JE NA KARTI',
      'PASSENGER JOINED · DRIVE TO THE DROP-OFF':'PUTNIK JE UŠAO · VOZI DO CILJA','SHIFT COMPLETE · +₽{amount}':'POSAO ZAVRŠEN · +₽{amount}',
      'SHIFT CANCELLED':'POSAO OTKAZAN','CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS':'NE MOŽEŠ POČETI · PROVJERI UVJETE',
      'COURIER TARGET':'DOSTAVA','TAXI DROP-OFF':'TAKSI STAJALIŠTE','MECHANIC CALL-OUT':'POZIV MEHANIČARU',
      'WAVE':'MAHNI','HIGH-FIVE':'DAJ PET','RIDE':'ZATRAŽI VOŽNJU','REQUEST SENT':'ZAHTJEV POSLAN','CHALLENGE':'IZAZOVI',
      'INTERACT':'RADNJA','Someone is asking to ride with you.':'Netko traži prijevoz.','ACCEPT RIDE':'POVEZI','DECLINE':'ODBIJ','A player':'Igrač',
      '{name} is asking to ride with you.':'{name} traži prijevoz.','RIDE REQUEST SENT · WAIT FOR THE DRIVER':'ZAHTJEV POSLAN · PRIČEKAJ VOZAČA',
      'RIDE ACCEPTED · HOP IN':'VOZAČ JE PRISTAO · USKOČI','RIDE REQUEST DECLINED':'VOZAČ JE ODBIO',
      'RIDE REQUEST EXPIRED OR UNAVAILABLE':'ZAHTJEV JE ISTEKAO ILI PRIJEVOZ NIJE MOGUĆ','{name} is riding with you':'{name} se vozi s tobom',
      '{name} declined the ride':'{name} je odbio vožnju','PLAYER IS TOO FAR AWAY OR BUSY':'IGRAČ JE PREDALEKO ILI ZAUZET',
      'HIGH-FIVE WITH {name} · +₽25':'DAJ PET S {name} · +₽25','{name} HIGH-FIVED YOU · +₽25':'{name} TI JE DAO PET · +₽25',
      'YOU WAVED AT {name}':'MAHNUO SI {name}','{name} WAVED AT YOU':'{name} TI JE MAHNUO',
    },
    sl: {
      'CITY JOBS':'MESTNA DELA','MAKE CASH WITH OTHER PLAYERS':'ZASLUŽI Z DRUGIMI IGRALCI',
      'COURIER RUN':'KURIR','TAXI DRIVER':'TAKSI VOZNIK','ROADSIDE MECHANIC':'CESTNI MEHANIK',
      'COURIER RUN · ₽350':'KURIR · ₽350','TAXI DRIVER · ₽500':'TAKSI · ₽500','ROADSIDE MECHANIC · ₽600':'MEHANIK · ₽600',
      'Choose a shift to earn cash. Taxi and roadside jobs need a car.':'Izberi delo in zasluži. Taksi in popravila zahtevajo avto.',
      'City jobs are available in free roam.':'Dela so na voljo v prosti vožnji.','CANCEL ACTIVE SHIFT':'PREKLIČI DELO','END SHIFT':'KONČAJ',
      'CITY JOB':'DELO','WAITING FOR A PASSENGER':'ČAKAMO POTNIKA','DELIVER THE PACKAGE':'DOSTAVI PAKET',
      'RIDE TO THE DROP-OFF':'PELEJ DO CILJA','DRIVE YOUR PASSENGER TO THE DROP-OFF':'POTNIKA PELJI DO CILJA',
      'REACH THE SERVICE POINT':'PRIDI DO SERVISA','ACTIVE SHIFT':'AKTIVNO DELO',
      'TAXI SHIFT ACTIVE · FIND A PASSENGER':'TAKSI · POIŠČI POTNIKA','SHIFT STARTED · FOLLOW THE CITY MAP TARGET':'DELO SE JE ZAČELO · CILJ JE NA ZEMLJEVIDU',
      'PASSENGER JOINED · DRIVE TO THE DROP-OFF':'POTNIK JE VSTOPIL · PELJI DO CILJA','SHIFT COMPLETE · +₽{amount}':'DELO OPRAVLJENO · +₽{amount}',
      'SHIFT CANCELLED':'DELO PREKLICANO','CANNOT START THAT SHIFT · CHECK THE REQUIREMENTS':'NE MOREŠ ZAČETI · PREVERI POGOJE',
      'COURIER TARGET':'DOSTAVA','TAXI DROP-OFF':'TAKSI POSTAJALIŠČE','MECHANIC CALL-OUT':'KLIC MEHANIKU',
      'WAVE':'POMAHNI','HIGH-FIVE':'DAJ PETKO','RIDE':'PROSI ZA PREVOZ','REQUEST SENT':'PROŠNJA POSLANA','CHALLENGE':'IZZOVI',
      'INTERACT':'DEJANJE','Someone is asking to ride with you.':'Nekdo prosi za prevoz.','ACCEPT RIDE':'PELJI','DECLINE':'ZAVRNI','A player':'Igralec',
      '{name} is asking to ride with you.':'{name} prosi za prevoz.','RIDE REQUEST SENT · WAIT FOR THE DRIVER':'PROŠNJA POSLANA · POČAKAJ NA VOZNIKA',
      'RIDE ACCEPTED · HOP IN':'VOZNIK JE SPREJEL · VSTOPI','RIDE REQUEST DECLINED':'VOZNIK JE ZAVRNIL',
      'RIDE REQUEST EXPIRED OR UNAVAILABLE':'PROŠNJA JE POTEKLA ALI PREVOZ NI MOGOČ','{name} is riding with you':'{name} se pelje s tabo',
      '{name} declined the ride':'{name} je zavrnil prevoz','PLAYER IS TOO FAR AWAY OR BUSY':'IGRALEC JE PREDALEČ ALI ZASEDEN',
      'HIGH-FIVE WITH {name} · +₽25':'DAJ PETKO Z {name} · +₽25','{name} HIGH-FIVED YOU · +₽25':'{name} TI JE DAL PETKO · +₽25',
      'YOU WAVED AT {name}':'POMAHAL SI {name}','{name} WAVED AT YOU':'{name} TI JE POMAHAL',
    },
  };
  const toCyrillic = (s) => s.replace(/dž/gi, (m) => m === m.toUpperCase() ? 'Џ' : m[0] === 'D' ? 'Џ' : 'џ').replace(/[A-Za-zČĆĐŠŽčćđšž]/g, (ch) => ({
    A:'А', B:'Б', C:'Ц', Č:'Ч', Ć:'Ћ', D:'Д', E:'Е', F:'Ф', G:'Г', H:'Х', I:'И', J:'Ј', K:'К', L:'Л', M:'М', N:'Н', O:'О', P:'П', R:'Р', S:'С', Š:'Ш', T:'Т', U:'У', V:'В', Z:'З', Ž:'Ж', Đ:'Ђ',
    a:'а', b:'б', c:'ц', č:'ч', ć:'ћ', d:'д', e:'е', f:'ф', g:'г', h:'х', i:'и', j:'ј', k:'к', l:'л', m:'м', n:'н', o:'о', p:'п', r:'р', s:'с', š:'ш', t:'т', u:'у', v:'в', z:'з', ž:'ж', đ:'ђ',
  }[ch] || ch));
  const DRIVE_ASSIST_UI = {
    en: { ASSIST: 'ASSIST', 'DRIVING ASSIST: centre on roads and auto-brake': 'DRIVING ASSIST: centre on roads and auto-brake' },
    ru: { ASSIST: 'АССИСТЕНТ', 'DRIVING ASSIST: centre on roads and auto-brake': 'ПОМОЩЬ В УПРАВЛЕНИИ: держитесь дороги и тормозите перед препятствиями' },
    uk: { ASSIST: 'АСИСТ', 'DRIVING ASSIST: centre on roads and auto-brake': 'АСИСТ КЕРУВАННЯ: тримайтеся дороги й гальмуйте перед перешкодами' },
    be: { ASSIST: 'ДАПАМОГА', 'DRIVING ASSIST: centre on roads and auto-brake': 'ДАПАМОГА КІРАВАННЯ: трымайцеся дарогі і тармазіце перад перашкодамі' },
    pl: { ASSIST: 'ASYSTA', 'DRIVING ASSIST: centre on roads and auto-brake': 'ASYSTA JAZDY: trzymaj się drogi i hamuj przed przeszkodami' },
    cs: { ASSIST: 'ASISTENT', 'DRIVING ASSIST: centre on roads and auto-brake': 'ASISTENT ŘÍZENÍ: pomáhá držet vůz na silnici a brzdit před překážkami' },
    sk: { ASSIST: 'ASISTENT', 'DRIVING ASSIST: centre on roads and auto-brake': 'ASISTENT RIADENIA: pomáha držať sa cesty a brzdiť pred prekážkami' },
    bg: { ASSIST: 'АСИСТЕНТ', 'DRIVING ASSIST: centre on roads and auto-brake': 'ПОМОЩ ПРИ ШОФИРАНЕ: държи колата на пътя и спира пред препятствия' },
    mk: { ASSIST: 'АСИСТЕНТ', 'DRIVING ASSIST: centre on roads and auto-brake': 'ПОМОШ ЗА ВОЗЕЊЕ: држи ја колата на патот и сопира пред пречки' },
    hr: { ASSIST: 'ASISTENT', 'DRIVING ASSIST: centre on roads and auto-brake': 'POMOĆ U VOŽNJI: drži auto na cesti i koči pred preprekama' },
    bs: { ASSIST: 'ASISTENT', 'DRIVING ASSIST: centre on roads and auto-brake': 'POMOĆ U VOŽNJI: drži auto na cesti i koči pred preprekama' },
    sl: { ASSIST: 'ASISTENT', 'DRIVING ASSIST: centre on roads and auto-brake': 'POMOČ PRI VOŽNJI: drži avto na cesti in zavira pred ovirami' },
  };
  for (const [language, values] of Object.entries(DRIVE_ASSIST_UI)) EXTRA[language] = { ...EXTRA[language], ...values };
  for (const [language, base, tweak] of [
    ['sr-Cyrl', 'hr', toCyrillic], ['sr-Latn', 'hr', toLatin], ['cnr', 'hr', (s) => s],
    ['hsb', 'cs', (s) => s], ['dsb', 'pl', (s) => s], ['rue', 'uk', (s) => s], ['csb', 'pl', (s) => s], ['szl', 'pl', (s) => s],
  ]) EXTRA[language] = { ...EXTRA[language], ...Object.fromEntries(Object.entries(DRIVE_ASSIST_UI[base]).map(([key, value]) => [key, tweak(value)])) };
  for (const [language, values] of Object.entries(CITY_JOB_UI)) EXTRA[language] = { ...EXTRA[language], ...values };
  for (const [language, base, tweak] of [
    ['sk', 'cs', (s) => s.replace(/práci/g, 'prácu').replace(/cestujícího/g, 'cestujúceho').replace(/ŘIDIČ/g, 'VODIČ')],
    ['mk', 'bg', (s) => s.replace(/работа/g, 'работа').replace(/пътник/g, 'патник').replace(/кола/g, 'автомобил')],
    ['sr-Cyrl', 'hr', toCyrillic], ['bs', 'hr', (s) => s],
    ['sr-Latn', 'hr', (s) => s], ['cnr', 'hr', (s) => s],
    ['hsb', 'cs', (s) => s], ['dsb', 'pl', (s) => s], ['rue', 'uk', (s) => s], ['csb', 'pl', (s) => s], ['szl', 'pl', (s) => s],
  ]) EXTRA[language] = { ...EXTRA[language], ...Object.fromEntries(CITY_JOB_UI_KEYS.map((key) => [key, tweak(CITY_JOB_UI[base][key])])) };

  const LANGUAGES = [
    ['en', 'English'], ['ru', 'Русский'], ['uk', 'Українська'], ['be', 'Беларуская'], ['pl', 'Polski'],
    ['cs', 'Čeština'], ['sk', 'Slovenčina'], ['bg', 'Български'], ['mk', 'Македонски'],
    ['sr-Cyrl', 'Српски · ћирилица'], ['sr-Latn', 'Srpski · latinica'], ['hr', 'Hrvatski'],
    ['bs', 'Bosanski'], ['sl', 'Slovenščina'], ['cnr', 'Crnogorski'], ['hsb', 'Hornjoserbšćina'],
    ['dsb', 'Dolnoserbšćina'], ['rue', 'Русиньскый'], ['csb', 'Kaszëbsczi'], ['szl', 'Ślōnski'],
  ];
  const ALIASES = { 'sr': 'sr-Cyrl', 'sr-latn': 'sr-Latn', 'sr-cyrl': 'sr-Cyrl', 'cnr': 'cnr' };
  const supported = new Set(LANGUAGES.map(([id]) => id));
  const normalize = (value) => {
    const raw = String(value || '').replace('_', '-');
    if (supported.has(raw)) return raw;
    const lower = raw.toLowerCase();
    if (ALIASES[lower]) return ALIASES[lower];
    const primary = lower.split('-')[0];
    return LANGUAGES.some(([id]) => id.toLowerCase() === primary) ? primary : '';
  };
  const stored = (() => { try { return localStorage.getItem('cc_ui_lang') || ''; } catch { return ''; } })();
  const queryLang = (() => { try { return new URLSearchParams(location.search).get('lang') || ''; } catch { return ''; } })();
  const browserLangs = (() => { try { return navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]; } catch { return []; } })();
  let current = normalize(stored) || normalize(queryLang) || browserLangs.map(normalize).find(Boolean) || 'en';
  const sourceByNode = new WeakMap();
  const translate = (key, vars = {}) => {
    const lang = PACKS[current] || {};
    let value = EXTRA[current] && EXTRA[current][key] || lang[key] || key;
    return String(value).replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => vars[name] == null ? '' : String(vars[name]));
  };
  const text = (value) => {
    const source = String(value == null ? '' : value);
    const exact = translate(source);
    if (exact !== source) return exact;
    let m = source.match(/^RESPAWN IN (\d+)$/);
    if (m) return translate('RESPAWN IN {n}', { n: m[1] });
    m = source.match(/^RADIO: (.+)$/);
    if (m) return translate('RADIO: {station}', { station: m[1] });
    m = source.match(/^running at (\d+)% resolution to keep it smooth$/);
    if (m) return translate('running at {percent}% resolution to keep it smooth', { percent: m[1] });
    m = source.match(/^TIME: (DAY|NIGHT|DAY \+ NIGHT)$/);
    if (m) return translate(`TIME: ${m[1]}`);
    m = source.match(/^BOTS (\d+) · SKILL (.+)$/);
    if (m) return translate('BOTS {n} · SKILL {skill}', { n: m[1], skill: m[2] });
    m = source.match(/^GANG MEMBER IN · CREW (\d+)\/3$/);
    if (m) return translate('GANG MEMBER IN · CREW {n}/3', { n: m[1] });
    m = source.match(/^(.+) WANTS A FIGHT$/);
    if (m) return translate('{name} WANTS A FIGHT', { name: m[1] });
    m = source.match(/^(.+) WALKED AWAY$/);
    if (m) return translate('{name} WALKED AWAY', { name: m[1] });
    m = source.match(/^WAITING FOR (.+) TO TAKE ON A (.+)…$/);
    if (m) return translate('WAITING FOR {name} TO TAKE ON A {what}…', { name: m[1], what: m[2] });
    m = source.match(/^(.+) CHALLENGES YOU TO A (.+)!$/);
    if (m) return translate('{name} CHALLENGES YOU TO A {what}!', { name: m[1], what: m[2] });
    m = source.match(/^(.+) WITH (.+)\?$/);
    if (m) return translate('{what} WITH {name}?', { what: m[1], name: m[2] });
    m = source.match(/^NEXT MATCH IN (\d+)$/);
    if (m) return translate('NEXT MATCH IN {n}', { n: m[1] });
    m = source.match(/^(\d{1,2}:\d{2}) LEFT · FIRST TO (\d+) FRAGS$/);
    if (m) return translate('{time} LEFT · FIRST TO {frags} FRAGS', { time: m[1], frags: m[2] });
    m = source.match(/^FRAGS (\d+) \/ (\d+)$/);
    if (m) return translate('FRAGS {score} / {target}', { score: m[1], target: m[2] });
    m = source.match(/^DISCONNECTED \((\d+)\)$/);
    if (m) return translate('DISCONNECTED ({code})', { code: m[1] });
    return source;
  };
  function apply(root = document) {
    if (!root || !document.createTreeWalker) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,textarea,[data-i18n-ignore]')) continue;
      const original = sourceByNode.has(node) ? sourceByNode.get(node) : node.nodeValue;
      sourceByNode.set(node, original);
      const value = original.trim();
      if (!value) continue;
      const replacement = text(value);
      if (replacement !== value) node.nodeValue = original.replace(value, replacement);
      else if (node.nodeValue !== original) node.nodeValue = original;
    }
    for (const input of root.querySelectorAll ? root.querySelectorAll('[data-i18n-placeholder]') : []) {
      input.placeholder = text(input.dataset.i18nPlaceholder);
    }
    for (const el of root.querySelectorAll ? root.querySelectorAll('[data-i18n-aria]') : []) {
      el.setAttribute('aria-label', text(el.dataset.i18nAria));
    }
  }
  function setLanguage(value) {
    const next = normalize(value);
    if (!next) return current;
    current = next;
    try { localStorage.setItem('cc_ui_lang', current); } catch {}
    document.documentElement.lang = current;
    const select = document.getElementById('uilang'); if (select) select.value = current;
    apply(document);
    try { window.dispatchEvent(new CustomEvent('cc-language-change', { detail: { language: current } })); } catch {}
    return current;
  }
  const select = document.getElementById('uilang');
  if (select) {
    select.textContent = '';
    for (const [id, label] of LANGUAGES) { const option = document.createElement('option'); option.value = id; option.textContent = label; select.appendChild(option); }
    select.value = current;
    select.addEventListener('change', () => setLanguage(select.value));
  }
  document.documentElement.lang = current;
  window.CC_I18N = { languages: LANGUAGES.map(([id, label]) => ({ id, label })), language: () => current, setLanguage, t: translate, text, apply };
  apply(document);
})();
