/* lib/company-env.js — شرکت‌ها و محیط‌های هلدینگ سامان v2.60
 * MOBO اطلاعات هر شرکت را می‌داند و به طراح (مغز طراحی + پرامپت AI) می‌دهد.
 * منبع حقیقت انتخاب محیط: شرکت ← کاربرد/محیط ← سطح و عکس واقعی موجود.
 * عکس جعلی ساخته نمی‌شود؛ محیط بدون عکس واقعی photo:null و «عکس در راه» است. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.kcCompanyEnv = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const COMPANIES = [
    { id:'setareh', name:'ستاره', note:'کف، بدنه و سرویس بهداشتی', main:true, catalog:true,
      infoFa:'ستاره میبد؛ کاشی کف، بدنه و سرویس بهداشتی. عکس‌های کاتالوگش در برنامه بر اساس سایز دسته‌بندی شده‌اند.',
      useEn:'Setareh Meybod ceramic tile for floors, walls and bathrooms',
      envs:['living-floor','room-wall','bath-wall','bath-floor','kitchen','yard-outdoor','facade'] },
    { id:'amin', name:'امین', note:'کف، بدنه و سرویس بهداشتی', main:true, catalog:false,
      infoFa:'امین میبد؛ کاشی کف، بدنه و سرویس بهداشتی. عکس کاتالوگش هنوز در راه است، عکس طرح را بده.',
      useEn:'Amin Meybod ceramic tile for floors, walls and bathrooms',
      envs:['living-floor','room-wall','bath-wall','bath-floor','kitchen','yard-outdoor','facade'] },
    { id:'hafez', name:'حافظ', note:'سایزهای بزرگ‌تر، کف و بدنه', main:true, catalog:false,
      infoFa:'حافظ؛ سایزهای بزرگ‌تر هم دارد، برای کف و بدنه. عکس کاتالوگش هنوز در راه است، عکس طرح را بده.',
      useEn:'Hafez large-format ceramic tile for floors and walls',
      envs:['living-floor','room-wall','bath-wall','bath-floor','kitchen','yard-outdoor','facade'] },
    { id:'goharfam', name:'گهرفام', note:'استخری و سایز کوچک', main:false, catalog:false,
      infoFa:'گهرفام؛ کاشی استخری و سایز کوچک. عکس کاتالوگش هنوز در راه است، عکس طرح را بده.',
      useEn:'Goharfam small-format and swimming-pool mosaic tile',
      envs:['pool-inside','pool-around','bath-wall','bath-floor','yard-outdoor'] },
    { id:'nano', name:'نانو سرامیک', note:'تزئینی و سایز کوچک', main:false, catalog:false,
      infoFa:'نانو سرامیک؛ کاشی تزئینی و سایز کوچک. عکس کاتالوگش هنوز در راه است، عکس طرح را بده.',
      useEn:'Nano Ceramic small decorative ceramic tile',
      envs:['room-wall','bath-wall','kitchen','facade','traditional'] },
  ];
  const P = n => 'tiles/img/ali/spaces/g' + n + '.jpg';
  const ENVS = [
    { id:'living-floor', name:'کف پذیرایی، لابی و اتاق', surface:'floor', room:'living',
      sceneId:'ls-living-cream', photo:P('21'), prompt:'luxury living room lobby floor' },
    { id:'room-wall', name:'دیوار اتاق', surface:'wall', room:'living',
      sceneId:P('16'), photo:P('16'), prompt:'elegant room feature wall' },
    { id:'bath-wall', name:'دیوار سرویس و حمام', surface:'wall', room:'bath',
      sceneId:'ls-bath-dark', photo:P('19'), prompt:'bathroom wall' },
    { id:'bath-floor', name:'کف سرویس و حمام', surface:'floor', room:'bath',
      sceneId:'ls-bath-oval', photo:P('22'), prompt:'bathroom floor' },
    { id:'kitchen', name:'آشپزخانه', surface:'both', room:'kitchen',
      sceneId:P('13'), photo:P('13'), prompt:'modern kitchen floor and backsplash wall' },
    { id:'yard-outdoor', name:'حیاط، ویلا و روف‌گاردن', surface:'floor', room:'yard',
      sceneId:null, photo:null, prompt:'villa yard outdoor roof garden floor' },
    { id:'pool-inside', name:'داخل استخر — کف و دیوار', surface:'both', room:'pool',
      sceneId:null, photo:null, prompt:'inside swimming pool floor and walls underwater' },
    { id:'pool-around', name:'اطراف استخر — کف و دیوار', surface:'both', room:'pool',
      sceneId:null, photo:null, prompt:'swimming pool surrounding deck floor and wall' },
    { id:'facade', name:'دیوار حیاط و نمای ساختمان', surface:'wall', room:'facade',
      sceneId:null, photo:null, prompt:'building facade and yard wall' },
    { id:'traditional', name:'خانه سنتی — آجر و سرامیک', surface:'both', room:'traditional',
      sceneId:null, photo:null, prompt:'traditional Persian house brick and ceramic tile' },
  ];
  const company = id => COMPANIES.find(c => c.id === id) || null;
  const env = id => ENVS.find(e => e.id === id) || null;
  function envsFor(companyId) {
    if (!companyId || companyId === 'all') return ENVS.slice();
    const c = company(companyId);
    return c ? c.envs.map(env).filter(Boolean) : [];
  }
  function companiesFor(envId) {
    return COMPANIES.filter(c => c.envs.includes(envId));
  }
  /* اطلاعاتی که MOBO از شرکت می‌داند و به طراح می‌دهد؛ فقط از فهرست سفید */
  function designerInfo(companyId) {
    const c = company(companyId);
    if (!c) return null;
    return { id: c.id, name: c.name, note: c.note, infoFa: c.infoFa,
      useEn: c.useEn, catalog: !!c.catalog, main: !!c.main };
  }
  return { COMPANIES, ENVS, company, env, envsFor, companiesFor, designerInfo };
});
