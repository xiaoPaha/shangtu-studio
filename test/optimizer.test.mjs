import test from 'node:test';
import assert from 'node:assert/strict';

import { optimize, OptimizeError, WORKFLOWS } from '../src/optimizer/index.mjs';

const BASE = {
  productName: '轻氧玻尿酸精华液',
  productNameEn: 'AQUALITE Hydrating Serum',
  brandName: 'AQUA LITE',
  category: 'beauty',
  workflow: 'promo',
  platform: 'taobao',
  style: 'clean-luxury',
  sellingPoints: ['48 小时长效保湿', '5 重玻尿酸复配', '敏感肌友好'],
  sellingPointsEn: ['48-hour lasting hydration', 'five-weight hyaluronic complex', 'sensitive-skin friendly'],
  audience: '25–35 岁都市女性',
  audienceEn: 'urban women aged 25–35',
  offer: '双11 到手价 ¥199',
  offerEn: '11.11 price ¥199',
  brandColors: '#0E5B4F, #F2E9DA',
  copyLanguage: 'zh',
  textMode: 'overlay',
  aspect: '1:1',
  size: '2K'
};

function brief(overrides = {}) {
  return { ...BASE, ...overrides };
}

test('all five workflows produce self-contained plans and prompts', () => {
  const expected = { white: 1, promo: 1, scene: 1, series: 3, detail: 6 };
  for (const [workflow, count] of Object.entries(expected)) {
    const result = optimize(brief({ workflow, aspect: workflow === 'detail' ? '3:4' : '1:1' }));
    assert.equal(result.plans.length, count, `${workflow} plan count`);
    assert.equal(result.workflow.id, workflow);
    assert.ok(result.prompts.doubaoZh.includes('【商品锁定】'));
    assert.ok(result.prompts.fluxEn.includes('PRODUCT LOCK'));
    assert.ok(result.prompts.negativeZh.length > 20);
    assert.ok(result.prompts.negativeEn.length > 20);
    assert.ok(result.score.total >= 0 && result.score.total <= 100);
    assert.ok(Array.isArray(result.compliance.flags));
    for (const plan of result.plans) {
      assert.ok(plan.promptZh.length > 120);
      assert.ok(plan.promptEn.length > 120);
      assert.ok(plan.copy.headline.length > 0);
      assert.equal(plan.generation.aspectRatio, result.meta.aspect);
      assert.equal(plan.generation.model, result.recommended.model);
      assert.doesNotMatch(plan.promptZh, /undefined|\[object Object\]/);
      assert.doesNotMatch(plan.promptEn, /undefined|\[object Object\]/);
    }
  }
});

test('series and detail plans repeat a visual DNA block', () => {
  const series = optimize(brief({ workflow: 'series' }));
  for (const plan of series.plans) {
    assert.match(plan.promptZh, /视觉 DNA/);
    assert.match(plan.promptEn, /VISUAL DNA/);
    assert.ok(series.consistency.anchors.length >= 6);
    assert.ok(series.consistency.protocolZh.length >= 4);
  }
  const detail = optimize(brief({ workflow: 'detail', aspect: '3:4' }));
  assert.equal(detail.plans.length, 6);
  for (const plan of detail.plans) {
    assert.match(plan.promptZh, /详情页/);
    assert.match(plan.promptEn, /PDP suite/);
  }
});

test('overlay mode leaves a clean copy field and avoids generated text', () => {
  const result = optimize(brief({ workflow: 'promo', textMode: 'overlay' }));
  assert.match(result.plans[0].promptZh, /不生成任何文字/);
  assert.match(result.plans[0].promptZh, /保留干净负空间/);
  assert.match(result.plans[0].promptEn, /no text/);
  assert.match(result.prompts.negativeZh, /文字/);
});

test('in-image mode includes exact copy and text QA instructions', () => {
  const result = optimize(
    brief({
      workflow: 'promo',
      textMode: 'in-image',
      headline: '双11 限定',
      subheadline: '48 小时保湿',
      badge: '11.11'
    })
  );
  const prompt = result.plans[0].promptZh;
  assert.match(prompt, /只出现以下中文文字/);
  assert.match(prompt, /双11 限定/);
  assert.match(prompt, /48 小时保湿/);
  assert.match(prompt, /逐字准确/);
  assert.match(prompt, /不要出现错字/);
  assert.ok(result.compliance.flags.some((flag) => flag.id === 'text-in-image'));
});

test('white background locks product structure and suppresses text', () => {
  const result = optimize(
    brief({
      workflow: 'white',
      category: 'digital',
      textMode: 'in-image',
      headline: '不应出现的标题'
    })
  );
  const prompt = result.plans[0].promptZh;
  assert.match(prompt, /无缝纯白/);
  assert.match(prompt, /不生成任何文字/);
  assert.doesNotMatch(prompt, /不应出现的标题/);
  assert.match(result.prompts.negativeZh, /彩色背景/);
});

test('English copy mode produces English plan copy and exact English type', () => {
  const result = optimize(
    brief({
      workflow: 'promo',
      copyLanguage: 'en',
      textMode: 'in-image',
      headline: 'The Hydration Edit',
      subheadline: '48-hour hydration'
    })
  );
  assert.match(result.copy.headline, /Hydration/);
  assert.match(result.plans[0].promptEn, /exact English copy/);
  assert.match(result.plans[0].promptEn, /The Hydration Edit/);
  assert.match(result.plans[0].promptZh, /画面中只出现以下英文文字/);
});

test('compliance screens absolute and medical claims without rewriting input', () => {
  const result = optimize(
    brief({
      sellingPoints: ['全网最低价', '100% 治愈敏感肌', '国家级认证'],
      headline: '全网最低',
      textMode: 'overlay'
    })
  );
  assert.equal(result.compliance.status, 'high-risk');
  assert.ok(result.compliance.high >= 2);
  assert.ok(result.compliance.flags.some((flag) => flag.id === 'absolute-superlative'));
  assert.ok(result.compliance.flags.some((flag) => flag.id === 'medical-claim'));
  assert.ok(result.compliance.disclaimer.includes('不构成法律意见'));
});

test('structured prompt JSON is valid and includes the core fields', () => {
  const result = optimize(brief({ workflow: 'detail', aspect: '3:4' }));
  const parsed = JSON.parse(result.prompts.structuredJson);
  assert.equal(parsed.workflow, 'detail');
  assert.equal(parsed.product.name, BASE.productName);
  assert.equal(parsed.output.aspect, '3:4');
  assert.ok(parsed.artDirection.lighting);
  assert.ok(parsed.visualDna);
});

test('reference image switches generation to edit mode', () => {
  const result = optimize(
    brief({ referenceUrl: 'https://cdn.example.com/product.jpg', workflow: 'scene' })
  );
  assert.equal(result.recommended.mode, 'edit');
  assert.deepEqual(result.recommended.imageUrls, ['https://cdn.example.com/product.jpg']);
  assert.equal(result.plans[0].generation.mode, 'edit');
  assert.match(result.plans[0].promptZh, /参考图为唯一商品依据/);
});

test('image-edit instruction is injected into both prompts and gates readiness', () => {
  const result = optimize(
    brief({
      workflow: 'scene',
      referenceUrl: 'https://cdn.example.com/existing.jpg',
      editInstruction: '只把背景换成浅米色摄影棚，保留商品、构图和已有文字。',
      editInstructionEn: 'Replace only the background with a light beige studio sweep; keep the product, composition and existing copy.'
    })
  );
  assert.equal(result.recommended.mode, 'edit');
  assert.equal(result.edit.ready, true);
  assert.equal(result.edit.requested, true);
  assert.equal(result.edit.referenceUrl, 'https://cdn.example.com/existing.jpg');
  assert.match(result.plans[0].promptZh, /【原图修改】/);
  assert.match(result.plans[0].promptZh, /浅米色摄影棚/);
  assert.match(result.plans[0].promptZh, /未提到的区域保持不变/);
  assert.match(result.plans[0].promptEn, /IMAGE EDIT/);
  assert.match(result.plans[0].promptEn, /light beige studio sweep/);
  assert.match(result.plans[0].negativeZh, /改变未指定区域/);
  assert.equal(result.meta.editReady, true);

  const noPublic = optimize(
    brief({
      workflow: 'scene',
      referenceUrl: '',
      editInstruction: '只改背景',
      editInstructionEn: 'Change only the background.'
    })
  );
  assert.equal(noPublic.recommended.mode, 'edit');
  assert.equal(noPublic.edit.ready, false);
  assert.ok(noPublic.score.tips.some((tip) => tip.id === 'edit-no-url'));
});

test('toy category produces toy-specific visual direction and compliance', () => {
  const result = optimize(
    brief({
      category: 'toys',
      workflow: 'promo',
      productName: '森屿木制彩虹叠叠乐',
      productNameEn: 'Forest Isle Wooden Rainbow Stacker',
      brandName: 'FOREST ISLE',
      style: 'playful-craft',
      sellingPoints: ['原木打磨，无毛刺', '6 色渐变叠环'],
      sellingPointsEn: ['smooth sanded natural wood', 'six-colour gradient rings'],
      audience: '年轻家庭',
      offer: '新品首发'
    })
  );
  assert.equal(result.category.id, 'toys');
  assert.equal(result.category.nameZh, '玩具潮玩');
  assert.match(result.plans[0].promptZh, /ABS 积木|原木|短毛绒/);
  assert.ok(result.compliance.flags.some((flag) => flag.id === 'category-note'));
  assert.match(result.plans[0].promptZh, /玩具|叠叠乐/);
});

test('invalid briefs raise OptimizeError with field details', () => {
  assert.throws(() => optimize({}), OptimizeError);
  assert.throws(
    () => optimize(brief({ referenceUrl: 'http://insecure.example.com/x.jpg' })),
    (error) => error instanceof OptimizeError && error.details[0].field === 'referenceUrl'
  );
  assert.throws(() => optimize(brief({ workflow: 'not-a-workflow' })), OptimizeError);
});

test('every workflow template declares bilingual prompts and negatives', () => {
  for (const workflow of Object.values(WORKFLOWS)) {
    assert.ok(workflow.nameZh);
    assert.ok(workflow.nameEn);
    assert.ok(workflow.negativeZh.length >= 4);
    assert.ok(workflow.negativeEn.length >= 4);
    assert.ok(workflow.scripts.length >= 1);
    for (const script of workflow.scripts) {
      assert.ok(script.titleZh);
      assert.ok(script.promptZh === undefined, 'prompt text is built by the engine, not hard-coded');
    }
  }
});
