// Fixed, reviewed building blocks only. IDs, not arbitrary text, cross the wire.
// 5 intents × 20 topics × 16 places = 1,600 distinct selections.
const rows={
ru:['Конструктор фраз|Действие|Тема|Место|Отправить фразу|Предпросмотр','Мне нужно|Я нашёл|Ищу|Опасность|Пойдём к','вода|еда|дерево|камень|железо|золото|уголь|алмазы|инструменты|оружие|дом|пещера|река|горы|лес|ферма|верстак|животные|враги|друзья','без места|здесь|там|рядом|далеко|слева|справа|впереди|позади|наверху|внизу|внутри|снаружи|на севере|на юге|у дома'],
'en-US':['Phrase builder|Action|Topic|Place|Send phrase|Preview','I need|I found|Looking for|Danger|Let’s go to','water|food|wood|stone|iron|gold|coal|diamonds|tools|weapons|home|cave|river|mountains|forest|farm|crafting table|animals|enemies|friends','no place|here|there|nearby|far away|left|right|ahead|behind|above|below|inside|outside|north|south|at home'],
es:['Constructor de frases|Acción|Tema|Lugar|Enviar frase|Vista previa','Necesito|Encontré|Busco|Peligro|Vamos a','agua|comida|madera|piedra|hierro|oro|carbón|diamantes|herramientas|armas|casa|cueva|río|montañas|bosque|granja|mesa de trabajo|animales|enemigos|amigos','sin lugar|aquí|allí|cerca|lejos|izquierda|derecha|delante|detrás|arriba|abajo|dentro|fuera|norte|sur|en casa'],
'pt-BR':['Construtor de frases|Ação|Tema|Lugar|Enviar frase|Prévia','Preciso de|Encontrei|Procurando|Perigo|Vamos para','água|comida|madeira|pedra|ferro|ouro|carvão|diamantes|ferramentas|armas|casa|caverna|rio|montanhas|floresta|fazenda|bancada|animais|inimigos|amigos','sem lugar|aqui|ali|perto|longe|esquerda|direita|à frente|atrás|acima|abaixo|dentro|fora|norte|sul|em casa'],
fr:['Constructeur de phrases|Action|Sujet|Lieu|Envoyer la phrase|Aperçu','Besoin de|J’ai trouvé|Je cherche|Danger|Allons vers','eau|nourriture|bois|pierre|fer|or|charbon|diamants|outils|armes|maison|grotte|rivière|montagnes|forêt|ferme|établi|animaux|ennemis|amis','sans lieu|ici|là|près|loin|à gauche|à droite|devant|derrière|en haut|en bas|dedans|dehors|au nord|au sud|à la maison'],
de:['Satzbaukasten|Aktion|Thema|Ort|Satz senden|Vorschau','Ich brauche|Ich fand|Ich suche|Gefahr|Gehen wir zu','Wasser|Nahrung|Holz|Stein|Eisen|Gold|Kohle|Diamanten|Werkzeugen|Waffen|Haus|Höhle|Fluss|Bergen|Wald|Farm|Werkbank|Tieren|Feinden|Freunden','kein Ort|hier|dort|in der Nähe|weit weg|links|rechts|vorn|hinten|oben|unten|drinnen|draußen|im Norden|im Süden|zu Hause'],
hi:['वाक्य बनाएँ|क्रिया|विषय|स्थान|वाक्य भेजें|पूर्वावलोकन','मुझे चाहिए|मुझे मिला|खोज रहा हूँ|खतरा|चलो चलें','पानी|खाना|लकड़ी|पत्थर|लोहा|सोना|कोयला|हीरे|औज़ार|हथियार|घर|गुफा|नदी|पहाड़|जंगल|खेत|कार्य मेज़|जानवर|दुश्मन|दोस्त','स्थान नहीं|यहाँ|वहाँ|पास|दूर|बाएँ|दाएँ|आगे|पीछे|ऊपर|नीचे|अंदर|बाहर|उत्तर|दक्षिण|घर पर'],
ar:['منشئ العبارات|العمل|الموضوع|المكان|إرسال العبارة|معاينة','أحتاج|وجدت|أبحث عن|خطر|لنذهب إلى','ماء|طعام|خشب|حجر|حديد|ذهب|فحم|ألماس|أدوات|أسلحة|منزل|كهف|نهر|جبال|غابة|مزرعة|طاولة صنع|حيوانات|أعداء|أصدقاء','بدون مكان|هنا|هناك|قريب|بعيد|يسار|يمين|أمام|خلف|أعلى|أسفل|داخل|خارج|شمال|جنوب|في المنزل'],
'zh-CN':['短语组合|动作|主题|地点|发送短语|预览','我需要|我找到了|正在寻找|危险|一起去','水|食物|木头|石头|铁|金|煤|钻石|工具|武器|家|洞穴|河流|山|森林|农场|工作台|动物|敌人|朋友','无地点|这里|那里|附近|远处|左边|右边|前面|后面|上面|下面|里面|外面|北方|南方|家里'],
ja:['定型文を作る|行動|話題|場所|定型文を送信|プレビュー','必要|見つけた|探している|危険|一緒に行こう','水|食料|木|石|鉄|金|石炭|ダイヤ|道具|武器|家|洞窟|川|山|森|農場|作業台|動物|敵|友達','場所なし|ここ|あそこ|近く|遠く|左|右|前|後ろ|上|下|中|外|北|南|家']
};
const data=Object.fromEntries(Object.entries(rows).map(([lang,parts])=>[lang,parts.map(p=>p.split('|'))]));
export const PHRASE_COUNTS=Object.freeze([5,20,16]);
export const PHRASE_COMBINATIONS=PHRASE_COUNTS.reduce((a,b)=>a*b,1);
export function validBuiltPhrase(value){return Array.isArray(value)&&value.length===3&&value.every((v,i)=>Number.isInteger(v)&&v>=0&&v<PHRASE_COUNTS[i]);}
export function phraseBuilderData(lang){return data[lang]||data['en-US'];}
export function formatBuiltPhrase(lang,value){if(!validBuiltPhrase(value))return '';const [,actions,topics,places]=phraseBuilderData(lang);return `${actions[value[0]]}: ${topics[value[1]]}${value[2]?' — '+places[value[2]]:''}.`;}
export function phraseBuilderCoverage(lang){const d=data[lang];return !!d && d.map(x=>x.length).join(',')==='6,5,20,16'&&d.every(part=>part.every(Boolean));}
