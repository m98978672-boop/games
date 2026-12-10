// Russian localization for RoxTown's spoken dialogue. Extra generated clips are loaded by Audio in client.js.
(() => {
  const script = document.currentScript;
  const baseUrl = script && script.src ? new URL('.', script.src).href : new URL('.', location.href).href;
  window.CC_VOICE_RU = {
    baseUrl,
    clipFiles: {
      raceStart: 'ru-01-race-start.mp3',
      victory: 'ru-02-victory.mp3',
      policeWarning: 'ru-03-police-warning.mp3',
      killstreak: 'ru-04-killstreak.mp3',
      carjacking: 'ru-05-carjacking.mp3',
      panic: 'ru-06-panic.mp3',
      taunt: 'ru-07-taunt.mp3',
      calm: 'ru-08-calm.mp3',
    },
    demo: [
      ['raceStart', 'Старт гонки · азарт'],
      ['victory', 'Победа · торжественно'],
      ['policeWarning', 'Погоня · срочно'],
      ['killstreak', 'Серия · энергично'],
      ['carjacking', 'Угон машины · возмущённо'],
      ['panic', 'Паника · испуганно'],
      ['taunt', 'Поддразнивание · насмешливо'],
      ['calm', 'Передышка · спокойно'],
    ],
    announcerClip: {
      newmatch: 'raceStart', race: 'raceStart', round1: 'raceStart', go: 'raceStart',
      win: 'victory', victory: 'victory', champ: 'victory', flawless: 'victory',
      frag: 'killstreak', roadkill: 'killstreak', combo: 'killstreak',
    },
    peopleClip: { jacked: 'carjacking', panic: 'panic', taunt: 'taunt' },
    copClip: { spot: 'policeWarning' },
    announcer: {
      wasted: 'Ты погиб!', carjacking: 'Угон!', frag: 'Есть!', roadkill: 'Сбил!',
      win: 'Вот это победа! Ты лучший!', newmatch: 'Новый матч! По коням!', busted: 'Попался, дружок!',
      fight: 'Бей!', one: 'Один!', two: 'Два!', three: 'Три!',
      lastlap: 'Последний круг! Не сбавляй скорость!', finish: 'Добивай!', fatality: 'Фаталити!',
      excellent: 'Вот это да!', flawless: 'Победа без единой царапины!', victory: 'Победа!',
      brutal: 'Жестоко!', carcrush: 'Раздавил!', skyhigh: 'Высоко взлетел!',
      firestarter: 'Поджигатель!', combo: 'Комбо!',
      '0': 'Пистолет!', '1': 'Два пистолета!', '2': 'Автомат!', '3': 'Дробовик!', '4': 'Электрошокер!',
      '5': 'Огнемёт!', '6': 'Ракетница!', '7': 'Гранаты!', '8': 'Коктейли Молотова!',
      '20': 'Аптечка!', '21': 'Броня!', '22': 'Урон вдвое!', '23': 'Невидимость!',
      '30': 'Автомобильный пулемёт!', '31': 'Масло на дороге!', '32': 'Автомобильные мины!', '33': 'Прыжок машины!',
      round1: 'Первый раунд!', round2: 'Второй раунд!', round3: 'Финальный раунд!', roundx: 'Следующий раунд!',
      race: 'На старт! Два круга, правил нет!', go: 'Вперёд! Газ в пол!',
      champ: 'Победитель гонки! Можно праздновать!',
    },
    people: {
      hurt: ['Ай! Ты за это ответишь!', 'Вот же гад, больно!', 'Чёрт, попали!'],
      die: ['Нет... Только не так!', 'Мама... Я не готов!', 'Кажется, мне конец...'],
      jacked: ['Эй! Ты угнал мою машину!', 'Верни машину, вор!'],
      jack: ['А ну вылезай из машины!', 'Отойди, теперь я за рулём!'],
      taunt: ['Ха! Слабовато!', 'И это всё, на что ты способен?'],
      panic: ['Бегите! Тут совсем сумасшедший!', 'Помогите! Кто-нибудь, позовите полицию!'],
    },
    cop: {
      spot: ['Стоять! Полиция!', 'Вот он! Не упустить!', 'Стоять, нарушитель!'],
      arrest: ['Вы арестованы! Руки на виду!', 'Руки вверх! Вы задержаны!'],
      lost: ['Куда он делся?', 'Потеряли его...'],
      hurt: ['Офицер ранен!', 'Чёрт, нога!'],
    },
  };
})();
