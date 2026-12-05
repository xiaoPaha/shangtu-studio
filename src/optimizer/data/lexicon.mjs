/**
 * Small, deterministic benefit lexicon. It is intentionally conservative:
 * image models need visual direction, not a translated spec sheet.
 */
export const BENEFIT_LEXICON = [
  { re: /保湿|补水|水润|锁水/, en: 'deep, lasting hydration' },
  { re: /修护|修复|屏障/, en: 'skin-barrier support' },
  { re: /提亮|焕亮|光泽|透亮/, en: 'a luminous, even-looking finish' },
  { re: /紧致|弹润|抗皱|淡纹/, en: 'firmer, smoother-looking skin' },
  { re: /控油|清爽|不粘腻|不黏腻/, en: 'a light, non-greasy finish' },
  { re: /温和|敏感肌|低刺激|不刺激/, en: 'a gentle, low-irritation formula' },
  { re: /防晒|紫外线|SPF|PA/i, en: 'daily UV protection' },
  { re: /留香|香氛|香气|前调|后调/, en: 'a layered, long-wearing scent' },
  { re: /速干|快干|透气|排汗/, en: 'quick-drying, breathable comfort' },
  { re: /轻盈|轻量|轻便|便携/, en: 'a light, portable build' },
  { re: /长续航|续航|大电量/, en: 'long battery life' },
  { re: /快充|闪充|充电快/, en: 'fast charging' },
  { re: /降噪|静音|安静/, en: 'effective noise reduction' },
  { re: /高清|4K|HDR|清晰/, en: 'sharp high-definition detail' },
  { re: /低延迟|稳定连接|蓝牙/, en: 'low-latency, stable connectivity' },
  { re: /防水|防泼|防雨/, en: 'water resistance' },
  { re: /防滑|抓地|耐磨/, en: 'reliable grip and durability' },
  { re: /保暖|蓄热|加绒|锁温/, en: 'warm, heat-retaining comfort' },
  { re: /显瘦|修身|收腰/, en: 'a flattering, close-to-body cut' },
  { re: /舒适|柔软|亲肤|不勒/, en: 'soft, comfortable wear' },
  { re: /低糖|0糖|无糖|少糖/, en: 'a low-sugar profile' },
  { re: /高蛋白|蛋白|营养/, en: 'a high-protein nutritional profile' },
  { re: /新鲜|冷链|现采|当季/, en: 'freshness you can see' },
  { re: /手工|手作|匠人|工艺/, en: 'hand-finished craftsmanship' },
  { re: /天然|植物|草本|植萃/, en: 'botanical ingredients' },
  { re: /环保|可降解|再生|可持续/, en: 'a more sustainable material choice' },
  { re: /大容量|容量大|全家/, en: 'generous capacity' },
  { re: /易清洁|可拆洗|免手洗/, en: 'easy-clean convenience' },
  { re: /省电|节能|低功耗/, en: 'energy-efficient operation' },
  { re: /智能|APP|联动|自动/, en: 'smart, automatic control' },
  { re: /不粘|易脱模|易清洗/, en: 'a reliable non-stick surface' },
  { re: /护脊|人体工学|支撑/, en: 'ergonomic support' },
  { re: /纯棉|全棉|真丝|羊绒|羊毛/, en: 'a premium natural fibre' },
  { re: /显白|衬肤|提气色/, en: 'a complexion-flattering tone' },
  { re: /百搭|通勤|日常/, en: 'everyday versatility' },
  { re: /收藏|礼赠|送礼|心意/, en: 'a gift-worthy, collectible presentation' }
];

/** Common Chinese benefit words that need a cautious English fallback. */
export const UNTRANSLATED_HINT_ZH = '其余卖点请用画面线索表达，不要直接堆叠中文文字';

export const COPY_LINES = {
  beauty: {
    sceneZh: '把光，留在脸上',
    sceneEn: 'Keep the glow.',
    seriesZh: '同一束光，三种状态',
    seriesEn: 'One light, three moments.',
    detailZh: '好状态，从这一滴开始',
    detailEn: 'A better day starts here.'
  },
  food: {
    sceneZh: '一口，刚刚好',
    sceneEn: 'Just the right bite.',
    seriesZh: '从原料，到入口',
    seriesEn: 'From origin to first taste.',
    detailZh: '把新鲜，吃进日常',
    detailEn: 'Freshness, every day.'
  },
  fashion: {
    sceneZh: '今天，穿得自在',
    sceneEn: 'Dress at ease.',
    seriesZh: '一件衣服，三种自在',
    seriesEn: 'One piece, three ways to feel.',
    detailZh: '好版型，会替你说话',
    detailEn: 'A good cut speaks for you.'
  },
  digital: {
    sceneZh: '轻一点，快一点',
    sceneEn: 'Lighter. Faster.',
    seriesZh: '同一种精密，三种体验',
    seriesEn: 'One precision, three experiences.',
    detailZh: '把复杂，留给自己',
    detailEn: 'Complex inside. Simple outside.'
  },
  home: {
    sceneZh: '把日子，过得柔软',
    sceneEn: 'Make room to soften.',
    seriesZh: '同一屋檐下，三种松弛',
    seriesEn: 'Three ways to slow down at home.',
    detailZh: '生活的质感，在细节里',
    detailEn: 'The texture of a life.'
  },
  maternal: {
    sceneZh: '温柔守护，每一次成长',
    sceneEn: 'Gentle care, every little step.',
    seriesZh: '同一个拥抱，三种安心',
    seriesEn: 'One embrace, three kinds of calm.',
    detailZh: '把安心，做成日常',
    detailEn: 'Everyday reassurance.'
  },
  jewelry: {
    sceneZh: '为日常，添一点光',
    sceneEn: 'A little light for every day.',
    seriesZh: '同一束光，三种切面',
    seriesEn: 'One light, three facets.',
    detailZh: '值得被记住的光',
    detailEn: 'Light worth remembering.'
  },
  sports: {
    sceneZh: '去更远的地方',
    sceneEn: 'Go further.',
    seriesZh: '同一股劲，三种节奏',
    seriesEn: 'One drive, three rhythms.',
    detailZh: '每一步，都算数',
    detailEn: 'Every step counts.'
  },
  health: {
    sceneZh: '把状态，养回来',
    sceneEn: 'Find your balance.',
    seriesZh: '同一种节奏，三种状态',
    seriesEn: 'One rhythm, three states.',
    detailZh: '日常的底气，慢慢积累',
    detailEn: 'Build your everyday strength.'
  },
  gift: {
    sceneZh: '把心意，送到心里',
    sceneEn: 'A gift that lands.',
    seriesZh: '同一份心意，三种表达',
    seriesEn: 'One thought, three ways to give.',
    detailZh: '值得被收藏的心意',
    detailEn: 'A thought worth keeping.'
  },
  appliance: {
    sceneZh: '家务少一点，生活多一点',
    sceneEn: 'Less chore, more life.',
    seriesZh: '同一套动线，三种轻松',
    seriesEn: 'One routine, three easier moments.',
    detailZh: '把时间，还给你',
    detailEn: 'Give time back to you.'
  },
  general: {
    sceneZh: '好物，值得被看见',
    sceneEn: 'Good things deserve to be seen.',
    seriesZh: '同一种品质，三种表达',
    seriesEn: 'One quality, three expressions.',
    detailZh: '把选择，变得简单',
    detailEn: 'Make the choice simple.'
  }
};

export const OFFER_LINES = {
  double11: { re: /双11|双十一|11\.11/i, zh: '双11 限定', en: '11.11 Edit' },
  double12: { re: /双12|双十二|12\.12/i, zh: '双12 加场', en: '12.12 Edit' },
  six18: { re: /618|六一八/i, zh: '618 抢先购', en: '618 Preview' },
  new: { re: /新品|首发|上新/, zh: '新品首发', en: 'New Arrival' },
  bogo: { re: /买一送一|买赠|赠品/, zh: '买一送一', en: 'Buy One, Get One' },
  discount: { re: /折|直降|立减|券/, zh: '限时好价', en: 'Limited Offer' },
  price: { re: /到手价|¥|￥|元|价格/, zh: '限时到手价', en: 'Limited Price' },
  live: { re: /直播|直播间/, zh: '直播专享', en: 'Live Exclusive' }
};

export const CTA_LINES = {
  zh: '立即选购',
  en: 'SHOP NOW'
};
