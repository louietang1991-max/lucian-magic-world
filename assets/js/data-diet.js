/* =========================================================================
 *  data-diet.js — v2.0 資料：129 隻動物食性/至愛/拋接手感/親密度配件/絕技
 *               + 食物圖鑑 + 小小魔法料理機食譜 + Mode F 量詞小火車題庫
 *               + 動物島 6 款互動玩具
 * ========================================================================= */
(function () {
  'use strict';

  /* 食物項目（v3.0：附 3D 軟膠 WebP 圖示路徑，保留 Emoji 後備） */
  const FOODS = {
    carrot:     { id: 'carrot',     emoji: '🥕', img: 'assets/img/foods/carrot.webp',     zh: '紅蘿蔔', en: 'Carrot',       yue: '紅蘿蔔' },
    leaf:       { id: 'leaf',       emoji: '🥬', img: 'assets/img/foods/leaf.webp',       zh: '嫩菜葉', en: 'Leafy Greens', yue: '菜葉' },
    grass:      { id: 'grass',      emoji: '🌿', img: 'assets/img/foods/grass.webp',      zh: '青草',   en: 'Grass',        yue: '青草' },
    bamboo:     { id: 'bamboo',     emoji: '🎋', img: 'assets/img/foods/bamboo.webp',     zh: '竹葉',   en: 'Bamboo',       yue: '竹葉' },
    fish:       { id: 'fish',       emoji: '🐟', img: 'assets/img/foods/fish.webp',       zh: '鮮魚',   en: 'Fish',         yue: '魚仔' },
    shrimp:     { id: 'shrimp',     emoji: '🦐', img: 'assets/img/foods/shrimp.webp',     zh: '小蝦',   en: 'Shrimp',       yue: '蝦仔' },
    squid:      { id: 'squid',      emoji: '🦑', img: 'assets/img/foods/squid.webp',      zh: '魷魚',   en: 'Squid',        yue: '魷魚' },
    clam:       { id: 'clam',       emoji: '🦪', img: 'assets/img/foods/clam.webp',       zh: '小蜆',   en: 'Clam',         yue: '蜆仔' },
    seaweed:    { id: 'seaweed',    emoji: '🪸', img: 'assets/img/foods/seaweed.webp',    zh: '海藻',   en: 'Seaweed',      yue: '海藻' },
    meat:       { id: 'meat',       emoji: '🥩', img: 'assets/img/foods/meat.webp',       zh: '大塊肉', en: 'Meat',         yue: '大舊肉' },
    bone:       { id: 'bone',       emoji: '🍖', img: 'assets/img/foods/bone.webp',       zh: '肉骨頭', en: 'Drumstick',    yue: '肉骨' },
    banana:     { id: 'banana',     emoji: '🍌', img: 'assets/img/foods/banana.webp',     zh: '香蕉',   en: 'Banana',       yue: '香蕉' },
    watermelon: { id: 'watermelon', emoji: '🍉', img: 'assets/img/foods/watermelon.webp', zh: '西瓜',   en: 'Watermelon',   yue: '西瓜' },
    apple:      { id: 'apple',      emoji: '🍎', img: 'assets/img/foods/apple.webp',      zh: '蘋果',   en: 'Apple',        yue: '蘋果' },
    berry:      { id: 'berry',      emoji: '🍓', img: 'assets/img/foods/berry.webp',      zh: '草莓',   en: 'Strawberry',   yue: '士多啤梨' },
    honey:      { id: 'honey',      emoji: '🍯', img: 'assets/img/foods/honey.webp',      zh: '蜂蜜',   en: 'Honey',        yue: '蜂蜜' },
    acorn:      { id: 'acorn',      emoji: '🌰', img: 'assets/img/foods/acorn.webp',      zh: '堅果',   en: 'Acorn',        yue: '堅果' },
    corn:       { id: 'corn',       emoji: '🌽', img: 'assets/img/foods/corn.webp',       zh: '玉米',   en: 'Corn',         yue: '粟米' },
    bug:        { id: 'bug',        emoji: '🐛', img: 'assets/img/foods/bug.webp',        zh: '小蟲',   en: 'Bug',          yue: '蟲仔' },
    cricket:    { id: 'cricket',    emoji: '🦗', img: 'assets/img/foods/cricket.webp',    zh: '蟋蟀',   en: 'Cricket',      yue: '蟋蟀' },
    flower:     { id: 'flower',     emoji: '🌸', img: 'assets/img/foods/flower.webp',     zh: '花蜜',   en: 'Nectar',       yue: '花蜜' },
    egg:        { id: 'egg',        emoji: '🥚', img: 'assets/img/foods/egg.webp',        zh: '雞蛋',   en: 'Egg',          yue: '蛋' },
    melon:      { id: 'melon',      emoji: '🍈', img: 'assets/img/foods/melon.webp',      zh: '蜜瓜',   en: 'Melon',        yue: '蜜瓜' },
    cactus:     { id: 'cactus',     emoji: '🌵', img: 'assets/img/foods/cactus.webp',     zh: '仙人掌', en: 'Cactus',       yue: '仙人掌' },
    lemon:      { id: 'lemon',      emoji: '🍋', img: 'assets/img/foods/lemon.webp',      zh: '酸檸檬', en: 'Sour Lemon',   yue: '酸檸檬' },
    chili:      { id: 'chili',      emoji: '🌶️', img: 'assets/img/foods/chili.webp',      zh: '辣椒',   en: 'Chili',        yue: '辣椒' },
    onion:      { id: 'onion',      emoji: '🧅', img: 'assets/img/foods/onion.webp',      zh: '洋蔥',   en: 'Onion',        yue: '洋蔥' },
    ice:        { id: 'ice',        emoji: '🧊', img: 'assets/img/foods/ice.webp',        zh: '冰塊',   en: 'Ice Cube',     yue: '冰粒' },
  };

  /* 10 種食性範本（ok / dislike / 預設餵食手感 / 預設絕技） */
  const DIET_PROFILES = {
    herb:     { ok: ['leaf', 'grass', 'apple', 'carrot', 'corn', 'watermelon'], dislikes: ['meat', 'fish', 'chili', 'lemon'], style: 'hand' },
    browser:  { ok: ['leaf', 'apple', 'banana', 'melon', 'carrot'], dislikes: ['fish', 'shrimp', 'chili'], style: 'toss' },
    fruit:    { ok: ['banana', 'apple', 'watermelon', 'berry', 'melon', 'honey'], dislikes: ['onion', 'chili', 'lemon', 'seaweed'], style: 'hand' },
    nutHoney: { ok: ['acorn', 'honey', 'berry', 'apple', 'corn'], dislikes: ['lemon', 'chili', 'onion'], style: 'hand' },
    nectar:   { ok: ['flower', 'honey', 'berry', 'apple'], dislikes: ['meat', 'onion', 'chili'], style: 'toss' },
    carnivore:{ ok: ['meat', 'bone', 'egg'], dislikes: ['grass', 'leaf', 'carrot', 'lemon'], style: 'hand' },
    piscivore:{ ok: ['fish', 'shrimp', 'squid', 'clam'], dislikes: ['grass', 'carrot', 'lemon', 'chili'], style: 'toss' },
    marineHerb:{ ok: ['seaweed', 'clam', 'shrimp', 'leaf'], dislikes: ['meat', 'chili', 'lemon', 'bone'], style: 'toss' },
    insect:   { ok: ['bug', 'cricket', 'berry', 'apple'], dislikes: ['onion', 'lemon', 'chili'], style: 'toss' },
    omnivore: { ok: ['apple', 'berry', 'fish', 'corn', 'egg', 'honey', 'acorn'], dislikes: ['lemon', 'chili', 'onion'], style: 'hand' },
    desertHerb:{ ok: ['cactus', 'grass', 'leaf', 'melon', 'carrot'], dislikes: ['fish', 'shrimp', 'chili'], style: 'hand' },
  };

  /* 全部 129 隻動物精準食性映射：
   * [diet, fav, style?, stunt?, acc?]
   * style: 'hand' 親手拖到嘴邊 / 'toss' 遠距離拋物線拋接
   * stunt: 'flip' 翻跟斗 / 'spin' 轉圈跳舞 / 'splash' 噴水花
   * acc:   'crown' 小皇冠 / 'bow' 蝴蝶結 / 'shades' 墨鏡
   */
  const RAW_MAP = {
    /* ---------------- 沙灘 beach (16) ---------------- */
    crab:         ['marineHerb', 'shrimp',  'hand', 'spin',   'shades'],
    starfish:     ['marineHerb', 'clam',    'toss', 'spin',   'bow'],
    seagull:      ['piscivore',  'fish',    'toss', 'flip',   'shades'],
    turtle:       ['marineHerb', 'seaweed', 'toss', 'splash', 'crown'],
    fiddlercrab:  ['marineHerb', 'seaweed', 'hand', 'spin',   'bow'],
    hermitcrab:   ['marineHerb', 'seaweed', 'hand', 'spin',   'bow'],
    clam:         ['marineHerb', 'seaweed', 'toss', 'splash', 'bow'],
    seasnail:     ['marineHerb', 'seaweed', 'hand', 'spin',   'bow'],
    pelican:      ['piscivore',  'fish',    'toss', 'splash', 'shades'],
    sandpiper:    ['insect',     'bug',     'hand', 'flip',   'bow'],
    urchin:       ['marineHerb', 'seaweed', 'toss', 'spin',   'shades'],
    sanddollar:   ['marineHerb', 'seaweed', 'toss', 'spin',   'crown'],
    horseshoecrab:['marineHerb', 'clam',    'hand', 'flip',   'crown'],
    shrimp:       ['marineHerb', 'seaweed', 'toss', 'splash', 'bow'],
    mussel:       ['marineHerb', 'seaweed', 'toss', 'splash', 'bow'],
    sandcrab:     ['marineHerb', 'clam',    'hand', 'spin',   'shades'],

    /* ---------------- 海面 sea (16) ---------------- */
    dolphin:      ['piscivore',  'fish',    'toss', 'splash', 'crown'],
    whale:        ['piscivore',  'shrimp',  'toss', 'splash', 'crown'],
    seal:         ['piscivore',  'fish',    'toss', 'splash', 'bow'],
    flyingfish:   ['marineHerb', 'seaweed', 'toss', 'splash', 'shades'],
    orca:         ['piscivore',  'fish',    'toss', 'splash', 'crown'],
    swordfish:    ['piscivore',  'squid',   'toss', 'splash', 'shades'],
    sailfish:     ['piscivore',  'fish',    'toss', 'splash', 'shades'],
    mantaray:     ['marineHerb', 'shrimp',  'toss', 'splash', 'crown'],
    sunfish:      ['marineHerb', 'seaweed', 'toss', 'splash', 'bow'],
    tuna:         ['piscivore',  'fish',    'toss', 'splash', 'shades'],
    albatross:    ['piscivore',  'squid',   'toss', 'flip',   'crown'],
    hammerhead:   ['piscivore',  'squid',   'toss', 'splash', 'shades'],
    stingray:     ['piscivore',  'clam',    'toss', 'splash', 'bow'],
    marlin:       ['piscivore',  'fish',    'toss', 'splash', 'shades'],
    barracuda:    ['piscivore',  'fish',    'toss', 'splash', 'shades'],
    squid:        ['piscivore',  'shrimp',  'toss', 'splash', 'bow'],

    /* ---------------- 海底 underwater (16) ---------------- */
    octopus:      ['piscivore',  'shrimp',  'toss', 'splash', 'crown'],
    clownfish:    ['marineHerb', 'seaweed', 'toss', 'splash', 'bow'],
    jellyfish:    ['marineHerb', 'shrimp',  'toss', 'splash', 'bow'],
    seahorse:     ['marineHerb', 'shrimp',  'toss', 'splash', 'crown'],
    shark:        ['piscivore',  'fish',    'toss', 'splash', 'shades'],
    morayeel:     ['piscivore',  'fish',    'toss', 'splash', 'shades'],
    pufferfish:   ['marineHerb', 'clam',    'toss', 'splash', 'bow'],
    angelfish:    ['marineHerb', 'seaweed', 'toss', 'splash', 'crown'],
    butterflyfish:['marineHerb', 'seaweed', 'toss', 'splash', 'bow'],
    seadragon:    ['marineHerb', 'shrimp',  'toss', 'splash', 'crown'],
    cuttlefish:   ['piscivore',  'shrimp',  'toss', 'splash', 'shades'],
    lobster:      ['piscivore',  'clam',    'toss', 'splash', 'shades'],
    lionfish:     ['piscivore',  'shrimp',  'toss', 'splash', 'crown'],
    parrotfish:   ['marineHerb', 'seaweed', 'toss', 'splash', 'bow'],
    seaanemone:   ['marineHerb', 'shrimp',  'toss', 'splash', 'bow'],
    nautilus:     ['piscivore',  'shrimp',  'toss', 'splash', 'crown'],

    /* ---------------- 河流 river (16) ---------------- */
    duck:         ['omnivore',   'corn',    'toss', 'splash', 'bow'],
    frog:         ['insect',     'bug',     'toss', 'flip',   'bow'],
    crocodile:    ['carnivore',  'meat',    'toss', 'splash', 'shades'],
    salmon:       ['piscivore',  'shrimp',  'toss', 'splash', 'shades'],
    otter:        ['piscivore',  'clam',    'toss', 'splash', 'bow'],
    beaver:       ['herb',       'leaf',    'hand', 'spin',   'shades'],
    catfish:      ['piscivore',  'shrimp',  'toss', 'splash', 'shades'],
    koi:          ['omnivore',   'corn',    'toss', 'splash', 'crown'],
    dragonfly:    ['insect',     'bug',     'toss', 'flip',   'bow'],
    heron:        ['piscivore',  'fish',    'toss', 'flip',   'crown'],
    watersnake:   ['piscivore',  'fish',    'toss', 'splash', 'shades'],
    crayfish:     ['marineHerb', 'clam',    'hand', 'spin',   'shades'],
    riverturtle:  ['marineHerb', 'leaf',    'toss', 'splash', 'bow'],
    minnow:       ['marineHerb', 'seaweed', 'toss', 'splash', 'bow'],
    eel:          ['piscivore',  'shrimp',  'toss', 'splash', 'shades'],
    toad:         ['insect',     'cricket', 'toss', 'flip',   'shades'],

    /* ---------------- 森林 forest (16) ---------------- */
    bear:         ['nutHoney',   'honey',   'hand', 'spin',   'crown'],
    fox:          ['omnivore',   'berry',   'hand', 'flip',   'bow'],
    squirrel:     ['nutHoney',   'acorn',   'hand', 'flip',   'bow'],
    owl:          ['carnivore',  'meat',    'toss', 'flip',   'shades'],
    bee:          ['nectar',     'flower',  'toss', 'spin',   'crown'],
    deer:         ['herb',       'leaf',    'hand', 'flip',   'crown'],
    wolf:         ['carnivore',  'meat',    'hand', 'flip',   'shades'],
    raccoon:      ['omnivore',   'apple',   'hand', 'spin',   'shades'],
    hedgehog:     ['insect',     'berry',   'hand', 'spin',   'bow'],
    boar:         ['omnivore',   'acorn',   'hand', 'flip',   'shades'],
    woodpecker:   ['insect',     'bug',     'toss', 'flip',   'crown'],
    butterfly:    ['nectar',     'flower',  'toss', 'spin',   'bow'],
    rabbit:       ['herb',       'carrot',  'hand', 'flip',   'bow'],
    forestsnake:  ['carnivore',  'egg',     'hand', 'spin',   'shades'],
    badger:       ['omnivore',   'honey',   'hand', 'spin',   'shades'],
    chipmunk:     ['nutHoney',   'acorn',   'hand', 'flip',   'bow'],

    /* ---------------- 草原 grass (17) ---------------- */
    lion:         ['carnivore',  'meat',    'hand', 'flip',   'crown'],
    zebra:        ['herb',       'grass',   'hand', 'spin',   'shades'],
    giraffe:      ['browser',    'leaf',    'toss', 'spin',   'crown'],
    elephant:     ['herb',       'watermelon','hand','splash', 'crown'],
    monkey:       ['fruit',      'banana',  'toss', 'flip',   'shades'],
    cheetah:      ['carnivore',  'meat',    'hand', 'flip',   'shades'],
    hyena:        ['carnivore',  'bone',    'hand', 'spin',   'shades'],
    rhino:        ['herb',       'grass',   'hand', 'flip',   'shades'],
    hippo:        ['herb',       'watermelon','toss','splash', 'bow'],
    warthog:      ['omnivore',   'acorn',   'hand', 'spin',   'shades'],
    ostrich:      ['herb',       'corn',    'toss', 'spin',   'bow'],
    meerkat:      ['insect',     'cricket', 'hand', 'flip',   'shades'],
    antelope:     ['herb',       'grass',   'hand', 'flip',   'crown'],
    buffalo:      ['herb',       'grass',   'hand', 'spin',   'shades'],
    gazelle:      ['herb',       'leaf',    'hand', 'flip',   'bow'],
    baboon:       ['fruit',      'banana',  'toss', 'flip',   'shades'],
    vulture:      ['carnivore',  'bone',    'toss', 'spin',   'shades'],

    /* ---------------- 沙漠 desert (16) ---------------- */
    camel:        ['desertHerb', 'cactus',  'hand', 'spin',   'shades'],
    fennec:       ['insect',     'cricket', 'hand', 'flip',   'bow'],
    scorpion:     ['insect',     'cricket', 'hand', 'spin',   'shades'],
    rattlesnake:  ['carnivore',  'egg',     'hand', 'spin',   'shades'],
    gecko:        ['insect',     'bug',     'toss', 'flip',   'bow'],
    oryx:         ['desertHerb', 'grass',   'hand', 'flip',   'crown'],
    jerboa:       ['nutHoney',   'corn',    'hand', 'flip',   'bow'],
    cobra:        ['carnivore',  'egg',     'hand', 'spin',   'crown'],
    tortoise:     ['desertHerb', 'leaf',    'hand', 'spin',   'bow'],
    jackrabbit:   ['desertHerb', 'carrot',  'hand', 'flip',   'bow'],
    roadrunner:   ['insect',     'cricket', 'toss', 'flip',   'shades'],
    armadillo:    ['insect',     'bug',     'hand', 'flip',   'shades'],
    tarantula:    ['insect',     'bug',     'hand', 'spin',   'shades'],
    dungbeetle:   ['herb',       'apple',   'hand', 'flip',   'shades'],
    sandcat:      ['carnivore',  'meat',    'hand', 'flip',   'bow'],
    hornedlizard: ['insect',     'bug',     'hand', 'spin',   'crown'],

    /* ---------------- 雪地 snow (16) ---------------- */
    penguin:      ['piscivore',  'fish',    'toss', 'splash', 'bow'],
    polarbear:    ['piscivore',  'fish',    'hand', 'splash', 'crown'],
    snowyowl:     ['carnivore',  'meat',    'toss', 'flip',   'crown'],
    arcticfox:    ['omnivore',   'berry',   'hand', 'flip',   'bow'],
    walrus:       ['piscivore',  'clam',    'toss', 'splash', 'shades'],
    reindeer:     ['herb',       'apple',   'hand', 'flip',   'crown'],
    narwhal:      ['piscivore',  'fish',    'toss', 'splash', 'crown'],
    beluga:       ['piscivore',  'squid',   'toss', 'splash', 'bow'],
    husky:        ['carnivore',  'bone',    'hand', 'flip',   'shades'],
    snowleopard:  ['carnivore',  'meat',    'hand', 'flip',   'crown'],
    marmot:       ['herb',       'carrot',  'hand', 'spin',   'bow'],
    puffin:       ['piscivore',  'fish',    'toss', 'splash', 'bow'],
    arctichare:   ['herb',       'carrot',  'hand', 'flip',   'bow'],
    lynx:         ['carnivore',  'meat',    'hand', 'flip',   'shades'],
    yak:          ['herb',       'grass',   'hand', 'spin',   'crown'],
    ermine:       ['omnivore',   'egg',     'hand', 'flip',   'bow'],

    /* ---------------- 恐龍世界 dino (16) ---------------- */
    trex:               ['carnivore', 'meat',   'hand', 'flip',   'crown'],
    triceratops:        ['herb',      'leaf',   'hand', 'spin',   'crown'],
    stegosaurus:        ['herb',      'leaf',   'hand', 'spin',   'shades'],
    brachiosaurus:      ['browser',   'leaf',   'toss', 'spin',   'crown'],
    pterosaur:          ['piscivore', 'fish',   'toss', 'flip',   'shades'],
    ankylosaurus:       ['herb',      'grass',  'hand', 'spin',   'shades'],
    velociraptor:       ['carnivore', 'meat',   'hand', 'flip',   'shades'],
    parasaurolophus:    ['herb',      'melon',  'hand', 'spin',   'bow'],
    spinosaurus:        ['piscivore', 'fish',   'toss', 'splash', 'crown'],
    plesiosaur:         ['piscivore', 'fish',   'toss', 'splash', 'crown'],
    diplodocus:         ['browser',   'leaf',   'toss', 'spin',   'bow'],
    pachycephalosaurus: ['herb',      'apple',  'hand', 'flip',   'shades'],
    iguanodon:          ['herb',      'leaf',   'hand', 'spin',   'bow'],
    allosaurus:         ['carnivore', 'bone',   'hand', 'flip',   'shades'],
    carnotaurus:        ['carnivore', 'meat',   'hand', 'flip',   'crown'],
    babyrex:            ['carnivore', 'bone',   'hand', 'flip',   'bow'],

    /* ---------------- 奇趣農場＆人氣明星 farm (16) ---------------- */
    panda:    ['herb',       'bamboo',     'hand', 'spin',   'crown'],
    redpanda: ['nutHoney',   'bamboo',     'hand', 'flip',   'bow'],
    capybara: ['herb',       'watermelon', 'hand', 'splash', 'crown'],
    koala:    ['herb',       'leaf',       'hand', 'spin',   'bow'],
    kangaroo: ['herb',       'apple',      'toss', 'flip',   'shades'],
    kitty:    ['piscivore',  'fish',       'hand', 'flip',   'bow'],
    corgi:    ['carnivore',  'bone',       'hand', 'flip',   'shades'],
    piglet:   ['omnivore',   'apple',      'hand', 'spin',   'bow'],
    cow:      ['herb',       'grass',      'hand', 'spin',   'crown'],
    sheep:    ['herb',       'grass',      'hand', 'spin',   'bow'],
    chick:    ['omnivore',   'corn',       'hand', 'flip',   'bow'],
    pony:     ['herb',       'carrot',     'hand', 'flip',   'crown'],
    alpaca:   ['herb',       'grass',      'hand', 'spin',   'bow'],
    hamster:  ['nutHoney',   'acorn',      'hand', 'spin',   'bow'],
    flamingo: ['piscivore',  'shrimp',     'toss', 'splash', 'crown'],
    peacock:  ['omnivore',   'berry',      'hand', 'spin',   'crown'],
  };

  /* 特別修正：熊貓唔喺舊名單，若日後加咗會自動用 bamboo；而竹葉亦放喺ok或特殊動物 */
  function getDiet(animalId) {
    const raw = RAW_MAP[animalId];
    if (!raw) {
      return {
        diet: 'omnivore',
        fav: FOODS.apple,
        ok: [FOODS.banana, FOODS.berry],
        dislike: FOODS.lemon,
        style: 'hand',
        stunt: 'spin',
        acc: 'bow',
      };
    }
    const [diet, favId, style, stunt, acc] = raw;
    const prof = DIET_PROFILES[diet] || DIET_PROFILES.omnivore;
    const fav = FOODS[favId] || FOODS.apple;
    const okIds = prof.ok.filter((id) => id !== fav.id);
    const ok = okIds.map((id) => FOODS[id]).filter(Boolean);
    const dislikeIds = prof.dislikes.filter((id) => id !== fav.id && !okIds.includes(id));
    const dislikePool = dislikeIds.length ? dislikeIds : ['lemon', 'chili', 'onion'];
    const dislike = FOODS[dislikePool[Math.floor(Math.random() * dislikePool.length)]] || FOODS.lemon;
    return {
      diet,
      fav,
      ok,
      dislike,
      dislikePool: dislikePool.map((id) => FOODS[id]).filter(Boolean),
      style: style || prof.style || 'hand',
      stunt: stunt || 'spin',
      acc: acc || 'bow',
    };
  }

  /* 餵食時組裝 3 款餐盤：必含 1 至愛 + 1 普通可食 + 1 趣味唔啱食 */
  function buildTray(animalId) {
    const d = getDiet(animalId);
    const okPick = d.ok[Math.floor(Math.random() * d.ok.length)] || FOODS.apple;
    const badPick = d.dislikePool[Math.floor(Math.random() * d.dislikePool.length)] || FOODS.lemon;
    const arr = [
      { ...d.fav, kind: 'fav' },
      { ...okPick, kind: 'ok' },
      { ...badPick, kind: 'bad' },
    ];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return { items: arr, diet: d };
  }

  /* ---------------- 小小魔法料理機 ---------------- */
  const KITCHEN_INGREDIENTS = [
    { id: 'strawberry', emoji: '🍓', zh: '草莓',     yue: '士多啤梨', en: 'Strawberry' },
    { id: 'milk',       emoji: '🥛', zh: '牛奶',     yue: '牛奶',     en: 'Milk' },
    { id: 'fish',       emoji: '🐟', zh: '鮮魚',     yue: '魚仔',     en: 'Fish' },
    { id: 'rice',       emoji: '🍚', zh: '白飯',     yue: '白飯',     en: 'Rice' },
    { id: 'banana',     emoji: '🍌', zh: '香蕉',     yue: '香蕉',     en: 'Banana' },
    { id: 'honey',      emoji: '🍯', zh: '蜂蜜',     yue: '蜂蜜',     en: 'Honey' },
    { id: 'watermelon', emoji: '🍉', zh: '西瓜',     yue: '西瓜',     en: 'Watermelon' },
    { id: 'ice',        emoji: '🧊', zh: '冰塊',     yue: '冰粒',     en: 'Ice' },
  ];

  const KITCHEN_RECIPES = {
    'milk+strawberry':  { emoji: '🥤', zh: '草莓奶昔',     yue: '士多啤梨奶昔', en: 'Strawberry Milkshake' },
    'fish+rice':        { emoji: '🍙', zh: '貓咪飯糰',     yue: '貓咪飯糰',     en: 'Kitty Onigiri' },
    'banana+honey':     { emoji: '🥞', zh: '蜂蜜香蕉鬆餅', yue: '蜂蜜香蕉班戟', en: 'Honey Banana Pancake' },
    'ice+watermelon':   { emoji: '🍧', zh: '西瓜沙冰',     yue: '西瓜沙冰',     en: 'Watermelon Slushie' },
    'honey+strawberry': { emoji: '🧇', zh: '莓果蜂蜜華夫餅', yue: '莓果蜜糖窩夫', en: 'Berry Honey Waffle' },
    'banana+milk':      { emoji: '🍮', zh: '香蕉牛奶布丁', yue: '香蕉牛奶布甸', en: 'Banana Milk Pudding' },
    'fish+honey':       { emoji: '🍣', zh: '魔法蜜魚壽司', yue: '魔法蜜魚壽司', en: 'Magic Honey Sushi' },
    'milk+watermelon':  { emoji: '🍡', zh: '粉紅西瓜麻糬', yue: '粉紅西瓜波波', en: 'Pink Melon Mochi' },
    'banana+ice':       { emoji: '🍦', zh: '香蕉冰淇淋',   yue: '香蕉雪糕筒',   en: 'Banana Ice Cream' },
    'honey+ice':        { emoji: '🍭', zh: '彩虹蜂蜜冰棒', yue: '彩虹蜂蜜雪條', en: 'Honey Popsicle' },
    'rice+strawberry':  { emoji: '🧁', zh: '甜心莓果大福', yue: '甜心莓果大福', en: 'Berry Mochi Cake' },
    'fish+ice':         { emoji: '🍱', zh: '企鵝鮮魚便當', yue: '企鵝鮮魚便當', en: 'Penguin Bento' },
  };

  function cookRecipe(idA, idB) {
    const key = [idA, idB].sort().join('+');
    return KITCHEN_RECIPES[key] || { emoji: '🌈', zh: '超級彩虹大餐', yue: '超級彩虹大餐', en: 'Super Rainbow Feast' };
  }

  /* ---------------- 動物島 6 款互動玩具商店 ---------------- */
  const ISLAND_TOYS = [
    { id: 'picnic',   emoji: '🧺', img: 'assets/img/toys/picnic.webp',   zh: '野餐墊',   en: 'Picnic Mat',       cost: 10, desc: '請動物過嚟一齊開茶會！', descMan: '請小動物過來一起開茶會！', descEn: 'Invite animals over for a tea party!', defaultPos: { x: 24, y: 74 } },
    { id: 'slide',    emoji: '🛝', img: 'assets/img/toys/slide.webp',    zh: '彩虹滑梯', en: 'Rainbow Slide',    cost: 15, desc: '瀡滑梯啦，動物開心跳起！', descMan: '滑滑梯囉，小動物開心跳起！', descEn: 'Slide down and watch everyone jump!', defaultPos: { x: 76, y: 54 } },
    { id: 'bubbles',  emoji: '🫧', img: 'assets/img/toys/bubbles.webp',  zh: '泡泡機',   en: 'Bubble Machine',   cost: 15, desc: '噴成個畫面都係嘅彩虹泡泡！', descMan: '噴滿屏可以戳破的彩虹泡泡！', descEn: 'Pop rainbow bubbles all over the island!', defaultPos: { x: 22, y: 48 } },
    { id: 'lights',   emoji: '✨', img: 'assets/img/toys/lights.webp',   zh: '星星燈串', en: 'Starry Lights',    cost: 20, desc: '點亮成座島嘅閃閃星星燈！', descMan: '點亮整座島的閃閃星星燈！', descEn: 'Light up the island with starry fairy lights!', defaultPos: { x: 50, y: 30 } },
    { id: 'train',    emoji: '🚂', img: 'assets/img/toys/train.webp',    zh: '小火車',   en: 'Mini Train',       cost: 25, desc: '嘟嘟！小火車繞住動物島開！', descMan: '嘟嘟！小火車繞著動物島開！', descEn: 'Choo-choo! Mini train rides around the island!', defaultPos: { x: 74, y: 76 } },
    { id: 'fountain', emoji: '⛲', img: 'assets/img/toys/fountain.webp', zh: '彩虹噴泉', en: 'Rainbow Fountain', cost: 25, desc: '噴出閃亮亮嘅七彩水花！', descMan: '噴出閃亮亮的七彩水花！', descEn: 'Splash sparkling rainbow water drops!', defaultPos: { x: 50, y: 58 } },
  ];

  /* ---------------- Mode F 量詞／短句小火車題庫 ---------------- */
  const MEASURE_TRAIN_PAIRS = [
    { num: '一', mw: '輛', yueMw: '架', noun: '巴士',   manNoun: '巴士',   en: 'a bus',        topicId: 'vehicle', index: 1, distract: ['隻', '朵'], yueDistract: ['隻', '朵'] },
    { num: '一', mw: '列', yueMw: '架', noun: '火車',   manNoun: '火車',   en: 'a train',      topicId: 'vehicle', index: 0, distract: ['本', '片'], yueDistract: ['本', '塊'] },
    { num: '一', mw: '輛', yueMw: '架', noun: '單車',   manNoun: '自行車', en: 'a bicycle',    topicId: 'vehicle', index: 2, distract: ['隻', '顆'], yueDistract: ['隻', '粒'] },
    { num: '一', mw: '輛', yueMw: '架', noun: '的士',   manNoun: '出租車', en: 'a taxi',       topicId: 'vehicle', index: 7, distract: ['位', '朵'], yueDistract: ['位', '朵'] },
    { num: '一', mw: '隻', yueMw: '隻', noun: '貓咪',   manNoun: '貓咪',   en: 'a cat',        topicId: 'animal',  index: 5, distract: ['輛', '本'], yueDistract: ['架', '本'] },
    { num: '一', mw: '隻', yueMw: '隻', noun: '小狗',   manNoun: '小狗',   en: 'a dog',        topicId: 'animal',  index: 6, distract: ['朵', '輛'], yueDistract: ['朵', '架'] },
    { num: '一', mw: '隻', yueMw: '隻', noun: '兔仔',   manNoun: '兔子',   en: 'a rabbit',     topicId: 'animal',  index: 4, distract: ['片', '本'], yueDistract: ['塊', '本'] },
    { num: '一', mw: '條', yueMw: '條', noun: '小魚',   manNoun: '小魚',   en: 'a fish',       topicId: 'animal',  index: 2, distract: ['輛', '位'], yueDistract: ['架', '位'] },
    { num: '一', mw: '隻', yueMw: '隻', noun: '青蛙',   manNoun: '青蛙',   en: 'a frog',       topicId: 'animal',  index: 9, distract: ['朵', '本'], yueDistract: ['朵', '本'] },
    { num: '一', mw: '隻', yueMw: '隻', noun: '雀仔',   manNoun: '小鳥',   en: 'a bird',       topicId: 'animal',  index: 7, distract: ['顆', '輛'], yueDistract: ['粒', '架'] },
    { num: '一', mw: '朵', yueMw: '朵', noun: '花',     manNoun: '花',     en: 'a flower',     topicId: 'nature',  index: 10, distract: ['隻', '輛'], yueDistract: ['隻', '架'] },
    { num: '一', mw: '朵', yueMw: '朵', noun: '雲',     manNoun: '雲',     en: 'a cloud',      topicId: 'nature',  index: 4, distract: ['本', '位'], yueDistract: ['本', '位'] },
    { num: '一', mw: '本', yueMw: '本', noun: '書',     manNoun: '書',     en: 'a book',       topicId: 'item',    index: 2, distract: ['隻', '朵'], yueDistract: ['隻', '朵'] },
    { num: '一', mw: '顆', yueMw: '粒', noun: '星星',   manNoun: '星星',   en: 'a star',       topicId: 'nature',  index: 3, distract: ['輛', '本'], yueDistract: ['架', '本'] },
    { num: '一', mw: '顆', yueMw: '粒', noun: '士多啤梨', manNoun: '草莓', en: 'a strawberry', topicId: 'fruit',   index: 6, distract: ['位', '輛'], yueDistract: ['位', '架'] },
    { num: '一', mw: '個', yueMw: '個', noun: '蘋果',   manNoun: '蘋果',   en: 'an apple',     topicId: 'fruit',   index: 0, distract: ['輛', '位'], yueDistract: ['架', '位'] },
    { num: '一', mw: '個', yueMw: '個', noun: '橙',     manNoun: '橙子',   en: 'an orange',    topicId: 'fruit',   index: 2, distract: ['本', '朵'], yueDistract: ['本', '朵'] },
    { num: '一', mw: '個', yueMw: '個', noun: '波',     manNoun: '皮球',   en: 'a ball',       topicId: 'item',    index: 5, distract: ['位', '隻'], yueDistract: ['位', '隻'] },
    { num: '一', mw: '個', yueMw: '個', noun: '蛋糕',   manNoun: '蛋糕',   en: 'a cake',       topicId: 'food',    index: 8, distract: ['輛', '朵'], yueDistract: ['架', '朵'] },
    { num: '一', mw: '片', yueMw: '塊', noun: '西瓜',   manNoun: '西瓜',   en: 'a slice of watermelon', topicId: 'fruit', index: 4, distract: ['位', '輛'], yueDistract: ['位', '架'] },
    { num: '一', mw: '位', yueMw: '位', noun: '媽媽',   manNoun: '媽媽',   en: 'a mum',        topicId: 'people',  index: 1, distract: ['隻', '輛'], yueDistract: ['隻', '架'] },
    { num: '一', mw: '位', yueMw: '位', noun: '爸爸',   manNoun: '爸爸',   en: 'a dad',        topicId: 'people',  index: 0, distract: ['朵', '本'], yueDistract: ['朵', '本'] },
    { num: '一', mw: '位', yueMw: '位', noun: '小朋友', manNoun: '小朋友', en: 'a child',      topicId: 'people',  index: 9, distract: ['輛', '片'], yueDistract: ['架', '塊'] },
  ];

  /* 親密度等級設定 */
  function calcBond(rec) {
    const times = (rec && rec.times) || 0;
    const rawXp = (rec && rec.bondXp != null) ? Number(rec.bondXp) : times * 2;
    const xp = Math.max(0, Math.round(rawXp));
    let lv = 1, title = '新朋友', nextXp = 3, pct = Math.min(100, Math.round((xp / 3) * 100));
    if (xp >= 8) {
      lv = 3; title = '超級死黨'; nextXp = 8; pct = 100;
    } else if (xp >= 3) {
      lv = 2; title = '好朋友'; nextXp = 8; pct = Math.min(100, Math.round(((xp - 3) / 5) * 100));
    }
    return { xp, lv, title, nextXp, pct };
  }

  window.DietData = {
    FOODS,
    DIET_PROFILES,
    RAW_MAP,
    getDiet,
    buildTray,
    KITCHEN_INGREDIENTS,
    KITCHEN_RECIPES,
    cookRecipe,
    ISLAND_TOYS,
    MEASURE_TRAIN_PAIRS,
    calcBond,
  };
})();
