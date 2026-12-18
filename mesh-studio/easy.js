/* Небольшой помощник не меняет сцену и всегда доступен повторно. */
(() => {
  const steps = [
    ['Привет! Давай творить', 'Это твоя мастерская. Здесь можно собрать свою первую 3D-модель всего за пару минут.'],
    ['Добавь форму', 'Нажми на любую форму слева. Новая деталь появится в сцене и выберется автоматически.'],
    ['Добавь цвета', 'Выбери объект в списке справа, затем нажми на цвет. Ниже можно выбрать материал и наложить его.'],
    ['Сохрани результат', 'Перетаскивай сцену мышью, чтобы осмотреть модель. Нажми «Скачать» для экспорта в OBJ.']
  ];
  const tutorial = document.getElementById('tutorial');
  let step = 0;
  function render() {
    document.getElementById('tutorial-title').textContent = steps[step][0];
    document.getElementById('tutorial-text').textContent = steps[step][1];
    document.querySelectorAll('.tutorial-dots i').forEach((dot, i) => dot.classList.toggle('active', i === step));
    document.getElementById('tutorial-next').innerHTML = (step === steps.length - 1 ? 'Понятно' : step === 0 ? 'Начать' : 'Дальше') + ' <span>→</span>';
  }
  document.getElementById('tutorial-next').addEventListener('click', () => {
    if (step === steps.length - 1) { tutorial.hidden = true; return; }
    step++; render();
  });
  document.getElementById('tutorial-close').addEventListener('click', () => { tutorial.hidden = true; });
  document.getElementById('help-open').addEventListener('click', () => { step = 0; render(); tutorial.hidden = false; });
  document.getElementById('quick-download').addEventListener('click', () => document.getElementById('btn-export-obj').click());
})();
