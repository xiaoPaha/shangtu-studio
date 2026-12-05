/**
 * A conservative first-pass copy check for China e-commerce visuals.
 * This is not legal advice and cannot replace review by a qualified reviewer.
 */

const RULES = [
  {
    id: 'absolute-superlative',
    re: /(最好|最佳|最强|最高级|最低价|最便宜|最先进|最安全|最有效|顶级|极致|唯一|销量第一|行业第一|排名第一|全网第一|全国第一|世界第一|第一品牌)/i,
    severity: 'high',
    labelZh: '绝对化用语',
    messageZh: '《广告法》通常禁止使用“国家级”“最高级”“最佳”等绝对化用语。',
    suggestionZh: '改为可验证的事实，例如“累计服务 12 万用户（数据来源：品牌后台，2026）”。'
  },
  {
    id: 'hundred-percent',
    re: /(100%|百分百|百分之百)/i,
    severity: 'high',
    labelZh: '绝对化比例',
    messageZh: '“100%”属于高风险绝对化表述，除非有明确、可验证且适用范围清晰的依据。',
    suggestionZh: '改为具体测试条件，例如“在第三方测试条件下，受试者满意度 92%”。'
  },
  {
    id: 'official-endorsement',
    re: /(国家级|央视推荐|央视上榜|国家免检|驰名商标|官方指定|官方认证|权威认证|诺贝尔)/,
    severity: 'high',
    labelZh: '无依据权威背书',
    messageZh: '这类背书需要真实授权或认定文件，不能由 AI 画面或文案虚构。',
    suggestionZh: '删除背书；如确有资质，改为准确名称并标注证书编号与适用范围。'
  },
  {
    id: 'medical-claim',
    re: /(治疗|治愈|根治|消炎|抗炎|抗癌|降血压|降血糖|降糖|减肥|瘦身|排毒|无副作用|药妆|处方)/,
    severity: 'high',
    labelZh: '医疗化功效',
    messageZh: '普通商品不得宣称疾病治疗功能；保健食品也不得代替药物。',
    suggestionZh: '改为体验性、非医疗表述，并保留“不能代替药物”等必要提示。'
  },
  {
    id: 'food-natural',
    re: /(纯天然|全天然|零添加|0添加|无添加|有机|绿色食品|0糖|0脂|无糖)/i,
    severity: 'medium',
    labelZh: '食品/成分宣称',
    messageZh: '“零添加”“有机”等表述通常需要对应认证、检测或标准依据。',
    suggestionZh: '改为“配方不含××（以配料表为准）”或标注认证名称与编号。'
  },
  {
    id: 'beauty-special',
    re: /(美白|祛斑|防晒|防脱|生发|丰胸|除螨|抗菌)/,
    severity: 'medium',
    labelZh: '特殊功效/检测',
    messageZh: '特殊化妆品功效、抗菌除螨等宣称通常需要注册备案或检测报告。',
    suggestionZh: '核对资质后再使用，并保留检测方法与适用条件。'
  },
  {
    id: 'maternal-claim',
    re: /(益智|提高免疫力|长高|无激素|绝对安全|医用级)/,
    severity: 'high',
    labelZh: '母婴/安全类高风险宣称',
    messageZh: '涉及儿童发育、免疫或绝对安全的宣称风险高，且需要充分依据。',
    suggestionZh: '改为可验证的材料与检测事实，避免效果承诺。'
  },
  {
    id: 'urgency',
    re: /(全网最低|史上最低|仅此一天|最后一天|亏本|赔本|限时秒杀)/,
    severity: 'medium',
    labelZh: '虚假紧迫/价格比较',
    messageZh: '限时、最低价等促销表述必须真实，价格比较需要有依据。',
    suggestionZh: '写明活动起止时间、适用范围与真实原价。'
  },
  {
    id: 'patent',
    re: /(专利|独家配方|专研)/,
    severity: 'info',
    labelZh: '专利/专研表述',
    messageZh: '专利与独家配方需要专利号或可核验的研发依据。',
    suggestionZh: '补充专利类型与号码，或改为“品牌自研配方”。'
  },
  {
    id: 'authority',
    re: /(专家推荐|医生推荐|权威|检测认证|质检合格)/,
    severity: 'info',
    labelZh: '权威/专家背书',
    messageZh: '推荐与检测结论需要可核验的主体、时间和范围。',
    suggestionZh: '标注机构全称、报告编号与测试日期。'
  },
  {
    id: 'numeric-proof',
    re: /\d+(\.\d+)?\s*(%|倍|小时|天|万|亿)/,
    severity: 'info',
    labelZh: '数字依据',
    messageZh: '画面或文案中的数字需要标注来源、测试条件或统计口径。',
    suggestionZh: '在详情页补充“数据来源”和测试条件，避免断章取义。'
  },
  {
    id: 'price-reference',
    re: /(原价|划线价|日常价|专柜价)/,
    severity: 'info',
    labelZh: '价格比较',
    messageZh: '原价/划线价必须真实存在且有成交依据。',
    suggestionZh: '保留价格记录，明确活动时间与适用范围。'
  }
];

function collectText(brief, copy) {
  return [
    brief.productName,
    brief.brandName,
    ...(brief.sellingPoints || []),
    brief.audience,
    brief.offer,
    brief.headline,
    brief.subheadline,
    brief.badge,
    brief.cta,
    copy?.headline,
    copy?.subheadline,
    copy?.badge,
    copy?.cta
  ]
    .filter(Boolean)
    .join('\n');
}

function severityRank(severity) {
  return { high: 0, medium: 1, info: 2 }[severity] ?? 3;
}

/**
 * @param {object} brief normalized brief
 * @param {string} workflowId
 * @param {object} copy generated copy
 * @param {object} category category preset
 */
export function reviewCompliance(brief, workflowId, copy, category) {
  const text = collectText(brief, copy);
  const flags = [];
  const seen = new Set();

  for (const rule of RULES) {
    const match = text.match(rule.re);
    if (!match) continue;
    if (seen.has(rule.id)) continue;
    seen.add(rule.id);
    flags.push({
      id: rule.id,
      severity: rule.severity,
      labelZh: rule.labelZh,
      match: match[0],
      messageZh: rule.messageZh,
      suggestionZh: rule.suggestionZh
    });
  }

  if (brief.textMode === 'in-image') {
    flags.push({
      id: 'text-in-image',
      severity: 'info',
      labelZh: '画面内文字',
      match: 'in-image',
      messageZh: '图片模型生成中文仍可能错字、漏字或变形，商业交付前必须逐字校对。',
      suggestionZh: '更稳的做法是生成无文字画面，再用本工具的海报合成器叠加文案。'
    });
  }

  if (workflowId === 'white' && brief.textMode !== 'none') {
    flags.push({
      id: 'white-main-text',
      severity: 'info',
      labelZh: '白底主图规范',
      match: 'white-main',
      messageZh: '部分平台的主图不允许叠加促销文字或水印，发布前请核对当前规则。',
      suggestionZh: '主图保持干净，把文案放到第二张图或详情页。'
    });
  }

  if (copy?.headline && copy.headline.length > 14) {
    flags.push({
      id: 'headline-long',
      severity: 'info',
      labelZh: '标题偏长',
      match: `${copy.headline.length} 字`,
      messageZh: '移动端首屏的标题超过约 12–14 个汉字时，字号会被迫缩小。',
      suggestionZh: '压缩到 4–10 个字，把补充信息放到副标题。'
    });
  }

  if (workflowId === 'detail' && brief.copyLanguage === 'en') {
    flags.push({
      id: 'english-proofread',
      severity: 'info',
      labelZh: '英文校对',
      match: 'en',
      messageZh: '非母语英文文案在正式投放前需要母语级校对，尤其是功效与合规表述。',
      suggestionZh: '请品牌方或本地化审校确认，再进入设计定稿。'
    });
  }

  if (category?.complianceZh) {
    flags.push({
      id: 'category-note',
      severity: 'info',
      labelZh: `${category.nameZh}提示`,
      match: category.id,
      messageZh: category.complianceZh,
      suggestionZh: '把该提示交给品牌法务或平台审核确认。'
    });
  }

  const sorted = flags.sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
  const high = sorted.filter((flag) => flag.severity === 'high').length;
  const medium = sorted.filter((flag) => flag.severity === 'medium').length;

  return {
    status: high > 0 ? 'high-risk' : medium > 0 ? 'review' : 'pass',
    high,
    medium,
    flags: sorted,
    disclaimer: '自动初筛仅覆盖常见风险词，不构成法律意见；发布前请由品牌方与平台规则复核。'
  };
}
