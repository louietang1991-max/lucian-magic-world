/* =========================================================================
 *  動物資料 — 奇趣農場＆人氣明星 farm（16 種：含熊貓、水豚、樹熊、寵物等）
 * ========================================================================= */
window.ANIMAL_DATA.push(
  {
    id: 'panda', emoji: '🐼', loc: 'farm', family: 'bear', rarity: 4, size: 1.4,
    zh: '大熊貓', py: 'dà xióng māo', yue: '大熊貓', en: 'Giant Panda',
    facts: [
      '大熊貓有黑白兩色毛毛，仲有好似太陽眼鏡咁嘅黑眼圈！',
      '佢最鍾意食竹子，一日可以食十二個鐘頭。',
      '大熊貓BB出世嗰陣好細隻，成隻老鼠仔咁大。',
      '佢雖然圓碌碌，但其實好叻爬樹㗎！',
    ],
  },
  {
    id: 'redpanda', emoji: '🦊', loc: 'farm', family: 'bear', rarity: 3, size: 1.0,
    zh: '小熊貓', py: 'xiǎo xióng māo', yue: '小熊貓', en: 'Red Panda',
    facts: [
      '小熊貓有紅褐色嘅毛毛同埋一條毛茸茸嘅條紋大尾巴。',
      '佢同大熊貓一樣，都好鍾意食鮮嫩嘅竹葉。',
      '小熊貓覺得凍嗰陣，會用大尾巴冚住塊面瞓覺！',
      '佢最叻喺高高嘅樹枝上面行鋼線。',
    ],
  },
  {
    id: 'capybara', emoji: '🥔', loc: 'farm', family: 'rodent', rarity: 3, size: 1.25,
    zh: '水豚', py: 'shuǐ tún', yue: '水豚', en: 'Capybara',
    facts: [
      '水豚係世界上最大隻嘅老鼠親戚，性格超級溫柔。',
      '佢最鍾意浸溫泉，仲會頭頂住個橙放鬆！',
      '好多小鳥同動物都鍾意企喺水豚背脊上面做朋友。',
      '水豚嘅腳趾有蹼，游水好輕鬆。',
    ],
  },
  {
    id: 'koala', emoji: '🐨', loc: 'farm', family: 'marsupial', rarity: 3, size: 1.05,
    zh: '樹熊', py: 'shù xióng', yue: '樹熊', en: 'Koala',
    facts: [
      '樹熊成日都攬住桉樹瞓覺，一日可以瞓成十八個鐘！',
      '佢有一個大大粒黑色嘅扁鼻子，似軟軟嘅豆。',
      '樹熊媽媽個肚有育兒袋，裝住樹熊BB。',
      '佢淨係鍾意食香噴噴嘅尤加利樹葉。',
    ],
  },
  {
    id: 'kangaroo', emoji: '🦘', loc: 'farm', family: 'marsupial', rarity: 2, size: 1.5,
    zh: '袋鼠', py: 'dài shǔ', yue: '袋鼠', en: 'Kangaroo',
    facts: [
      '袋鼠有一對好強壯嘅後腳，一跳可以跳好遠好高！',
      '袋鼠媽媽個肚前面有個袋，BB會喺入面探頭望出嚟。',
      '佢條粗粗嘅尾巴可以用嚟企穩同保持平衡。',
      '袋鼠唔識得倒後行㗎！',
    ],
  },
  {
    id: 'kitty', emoji: '🐱', loc: 'farm', family: 'cat', rarity: 1, size: 0.9,
    zh: '小貓', py: 'xiǎo māo', yue: '貓仔', en: 'Kitten',
    facts: [
      '小貓開心嗰陣，喉嚨會發出「咕嚕咕嚕」聲。',
      '佢啲鬍鬚可以幫佢量度個窿夠唔夠位行過去。',
      '小貓由高處跌落嚟，好叻轉身用軟綿綿嘅肉球落地。',
      '小貓最鍾意用舌頭幫自己洗面清潔。',
    ],
  },
  {
    id: 'corgi', emoji: '🐶', loc: 'farm', family: 'dog', rarity: 1, size: 0.95,
    zh: '柯基犬', py: 'kē jī quǎn', yue: '哥基', en: 'Corgi',
    facts: [
      '柯基犬有短短嘅小腿同埋一對大大的尖耳朵！',
      '佢行起路嚟個屁股會左右搖擺，好似會行路嘅麵包。',
      '柯基犬好聰明又友善，好鍾意同小朋友玩拋波。',
      '佢以前係幫農場趕綿羊嘅小幫手。',
    ],
  },
  {
    id: 'piglet', emoji: '🐷', loc: 'farm', family: 'pig', rarity: 1, size: 1.0,
    zh: '小豬', py: 'xiǎo zhū', yue: '豬仔', en: 'Piglet',
    facts: [
      '小豬有一個圓圓粉紅色嘅鼻頭，聞嘢好靈敏。',
      '佢其實係好聰明同埋好乾淨嘅動物！',
      '夏天熱嗰陣，小豬鍾意碌泥漿降溫防曬。',
      '佢嘅叫聲係「哼哼」或者「喔喔」。',
    ],
  },
  {
    id: 'cow', emoji: '🐮', loc: 'farm', family: 'bovine', rarity: 1, size: 1.5,
    zh: '乳牛', py: 'rǔ niú', yue: '乳牛', en: 'Dairy Cow',
    facts: [
      '每隻乳牛身上嘅黑白斑點都獨一無二，唔會一樣！',
      '乳牛會產出營養豐富嘅牛奶，可以整芝士同乳酪。',
      '佢食草嗰陣會慢慢咀嚼好耐。',
      '乳牛好鍾意同最好嘅朋友企埋一齊。',
    ],
  },
  {
    id: 'sheep', emoji: '🐑', loc: 'farm', family: 'sheep', rarity: 1, size: 1.2,
    zh: '綿羊', py: 'mián yáng', yue: '綿羊', en: 'Sheep',
    facts: [
      '綿羊身上嘅毛軟綿綿，好似一舊會行路嘅白雲。',
      '農場叔叔會幫綿羊剪毛，整成暖笠笠嘅毛衣。',
      '綿羊認得朋友嘅面孔，記性好好！',
      '佢嘅叫聲係「咩咩咩」。',
    ],
  },
  {
    id: 'chick', emoji: '🐥', loc: 'farm', family: 'bird', rarity: 1, size: 0.75,
    zh: '小雞', py: 'xiǎo jī', yue: '雞仔', en: 'Chick',
    facts: [
      '小雞全身毛茸茸黃澄澄，啱啱喺蛋殼孵出嚟。',
      '佢會緊緊跟住雞媽媽，行路「嘰嘰嘰」。',
      '小雞鍾意用尖尖嘅小嘴啄粟米碎同穀粒食。',
      '大個咗之後會長出靚靚嘅羽毛。',
    ],
  },
  {
    id: 'pony', emoji: '🐴', loc: 'farm', family: 'horse', rarity: 2, size: 1.35,
    zh: '小馬', py: 'xiǎo mǎ', yue: '小馬', en: 'Pony',
    facts: [
      '小馬比普通馬仔細隻同圓潤，腳仔亦短少少。',
      '佢頭頂同條頸有飄逸嘅長鬃毛。',
      '小馬最鍾意食脆卜卜嘅蘋果同紅蘿蔔！',
      '小馬好多時企喺度都可以瞓覺。',
    ],
  },
  {
    id: 'alpaca', emoji: '🦙', loc: 'farm', family: 'camel', rarity: 2, size: 1.35,
    zh: '草泥馬', py: 'cǎo ní mǎ', yue: '羊駝', en: 'Alpaca',
    facts: [
      '草泥馬（羊駝）有一條長頸同埋超蓬鬆嘅毛，似公仔！',
      '佢嘅毛非常柔軟保暖，唔會吉肉。',
      '草泥馬開心嗰陣會輕輕發出「嗯嗯」哼唱聲。',
      '佢性格溫和，好多時成雙成對企埋一齊。',
    ],
  },
  {
    id: 'hamster', emoji: '🐹', loc: 'farm', family: 'rodent', rarity: 1, size: 0.75,
    zh: '倉鼠', py: 'cāng shǔ', yue: '倉鼠', en: 'Hamster',
    facts: [
      '倉鼠兩邊面頰好似兩個大袋，可以塞滿好多堅果！',
      '佢好鍾意夜晚喺小輪上面跑嚟跑去做運動。',
      '倉鼠細細粒毛茸茸，兩隻前腳會捧住嘢食。',
      '佢日頭多數蜷埋喺木屑堆入面瞓覺。',
    ],
  },
  {
    id: 'flamingo', emoji: '🦩', loc: 'farm', family: 'bird', rarity: 3, size: 1.4,
    zh: '火烈鳥', py: 'huǒ liè niǎo', yue: '火烈鳥', en: 'Flamingo',
    facts: [
      '火烈鳥有一身粉紅色嘅羽毛，因為佢食好多小蝦！',
      '佢成日單腳企喺水入面休息同瞓覺。',
      '火烈鳥BB出世嗰陣其實係灰白色毛毛。',
      '佢嘅長嘴可以好似隔篩咁濾出小食物。',
    ],
  },
  {
    id: 'peacock', emoji: '🦚', loc: 'farm', family: 'bird', rarity: 3, size: 1.35,
    zh: '孔雀', py: 'kǒng què', yue: '孔雀', en: 'Peacock',
    facts: [
      '孔雀開屏嗰陣，尾巴會展開好似一把七彩大扇！',
      '尾巴上面有好多亮閃閃好似眼睛咁嘅花紋。',
      '雄性孔雀有好長嘅尾羽，平時會摺埋拖喺後面。',
      '孔雀識得跳上大樹枝上面休息。',
    ],
  }
);
