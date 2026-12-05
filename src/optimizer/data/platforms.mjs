/** Platform conventions. Always verify current official rules before publishing. */
export const PLATFORMS = {
  taobao: {
    id: 'taobao',
    nameZh: '淘宝 / 天猫',
    nameEn: 'Taobao / Tmall',
    aspect: '1:1',
    detailAspect: '3:4',
    noteZh: '主图优先正方形，信息集中，主体清晰；白底图不要添加多余道具与大面积文字。',
    noteEn: 'Square-first hero images. Keep the subject clear; avoid props and large text on white-background listings.',
    textRuleZh: '主图文字越少越稳，促销信息建议放在第二张或详情页。',
    textRuleEn: 'Less text on the hero is safer; move promotions to frame two or the detail page.'
  },
  jd: {
    id: 'jd',
    nameZh: '京东',
    nameEn: 'JD.com',
    aspect: '1:1',
    detailAspect: '3:4',
    noteZh: '偏好干净、参数清晰、可信的视觉，少用夸张促销元素。',
    noteEn: 'Clean, spec-led and credible visuals; avoid exaggerated promo graphics.',
    textRuleZh: '避免遮挡商品与卖点，参数图需可读。',
    textRuleEn: 'Never cover the product or key benefit; spec graphics must stay readable.'
  },
  douyin: {
    id: 'douyin',
    nameZh: '抖音商城',
    nameEn: 'Douyin Shop',
    aspect: '3:4',
    detailAspect: '3:4',
    noteZh: '竖屏优先，前三秒要有情绪钩子；高对比、近景、人物或手部能提高停留。',
    noteEn: 'Vertical-first. The first three seconds need an emotional hook; contrast, close-ups and hands hold attention.',
    textRuleZh: '文案短、层级少，避免被平台 UI 遮挡。',
    textRuleEn: 'Short copy and few levels; keep clear of platform UI overlays.'
  },
  xiaohongshu: {
    id: 'xiaohongshu',
    nameZh: '小红书',
    nameEn: 'Xiaohongshu',
    aspect: '3:4',
    detailAspect: '3:4',
    noteZh: '像真实分享而不是硬广：自然光、生活痕迹、可模仿的使用场景。',
    noteEn: 'Reads like a real share, not an ad: natural light, lived-in detail, a scene people can copy.',
    textRuleZh: '标题式封面字可以保留，但保持手写感与低广告感。',
    textRuleEn: 'A cover-style title works if it feels handwritten and low-ad.'
  },
  amazon: {
    id: 'amazon',
    nameZh: 'Amazon / 北美',
    nameEn: 'Amazon / North America',
    aspect: '1:1',
    detailAspect: '1:1',
    noteZh: '主图通常要求纯白背景、商品占画面 85%、无文字无道具；详情图再承载场景和信息。',
    noteEn: 'The main image usually needs pure white, product at about 85%, no text or props; use secondary images for story and specs.',
    textRuleZh: '主图不要生成文字或 logo 水印；英文文案需母语级校对。',
    textRuleEn: 'No generated text or watermark on the main image; English copy needs native-level proofreading.'
  },
  shopify: {
    id: 'shopify',
    nameZh: '独立站 / Shopify',
    nameEn: 'DTC / Shopify',
    aspect: '4:5',
    detailAspect: '4:5',
    noteZh: '品牌感优先，可做更大幅度的艺术指导；首屏图需适配移动端裁切。',
    noteEn: 'Brand-led art direction; make sure the first screen survives a mobile crop.',
    textRuleZh: '英文排版注意字距与行宽，避免中文字体回退。',
    textRuleEn: 'Mind tracking and measure; avoid Chinese font fallbacks in English layouts.'
  }
};

export const PLATFORM_LIST = Object.values(PLATFORMS);
