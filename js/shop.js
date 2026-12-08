// ============================================
// Каталог: фильтры, сортировка, рендер
// ============================================

const CATEGORY_RU = {
  'gear': 'Экипировка',
  'apparel': 'Одежда',
  'accessories': 'Аксессуары',
  'equipment': 'Оборудование',
};

const collections = {
  'new-arrivals': {
    title: 'Новинки XPODIUM',
    matches: product => [
      'pro-t-shirts', 'girls-t-shirts', '3-4-sleeves-t-shirt', 'xpodium-bandana', 'backpack-2-0',
      'xpodium-sticky-grips', 'elite-sticky-grips', 'knee-sleeves-2-0', 'pr-belt', 'wristband-2-0'
    ].includes(product.id)
  },
  'deep-blue': {
    title: 'Глубокий синий',
    matches: product => Boolean(deepBlueCollectionColor(product))
  },
  rx: {
    title: 'XPODIUM RX-комплект',
    matches: product => Boolean(rxGroupFor(product.id)) && product.in_stock !== false && getMinPrice(product) > 0
  }
};

const state = {
  category: 'all',
  price: 'all',
  sort: 'default',
  gender: 'all',  // 'all' | 'men' | 'women' — фильтр пола для одежды
  equip: 'all',   // 'all' | 'functional' | 'strength' — подкатегория оборудования
  rxGroup: 'all',
};

// Парсим query string
const params = new URLSearchParams(location.search);
const collectionKey = params.get('collection');
const activeCollection = Object.hasOwn(collections, collectionKey) ? collections[collectionKey] : null;
const isRxCollection = collectionKey === 'rx';
if (!isRxCollection && params.get('cat')) state.category = params.get('cat');
if (params.get('gender')) state.gender = params.get('gender');
if (params.get('sub')) state.equip = params.get('sub');

const shopGrid = document.getElementById('shopGrid');
const shopLoadMessage = document.getElementById('shopLoadMessage');
const shopRetry = document.getElementById('shopRetry');
let catalogReady = false;

async function loadCatalog() {
  shopGrid.setAttribute('aria-busy', 'true');
  shopLoadMessage.textContent = 'Загружаем товары…';
  shopRetry.disabled = true;
  let products;
  try {
    products = await loadProducts({ throwOnError: true });
  } catch {
    shopLoadMessage.textContent = 'Не удалось загрузить каталог. Попробуй ещё раз.';
    shopRetry.hidden = false;
    shopRetry.disabled = false;
    return;
  } finally {
    shopGrid.setAttribute('aria-busy', 'false');
  }
  initCatalog(products);
  catalogReady = true;

  const productId = params.get('product');
  if (productId) openProductModal(productId);
}

updateTitle();
shopRetry.addEventListener('click', loadCatalog);
loadCatalog();

// Плашки и комплекты могут появиться позже, когда загрузятся настройки акции.
loadShopSettings().then(() => {
  if (catalogReady && MACHINE_PROMO) render();
});

function initCatalog(products) {
  const collectionProducts = activeCollection ? products.filter(activeCollection.matches) : products;
  const catCounts = {};
  collectionProducts.forEach(p => {
    catCounts[p.category] = (catCounts[p.category] || 0) + 1;
  });

  const catList = document.getElementById('filterCategories');
  if (isRxCollection) {
    catList.closest('.filter-group').hidden = true;
    initRxBuilder();
  }
  let catHtml = `<label><input type="radio" name="cat" value="all" ${state.category === 'all' ? 'checked' : ''}> Все <span class="filter-count">${collectionProducts.length}</span></label>`;
  Object.keys(CATEGORY_RU).forEach(key => {
    if (!catCounts[key]) return;
    catHtml += `<label><input type="radio" name="cat" value="${key}" ${state.category === key ? 'checked' : ''}> ${CATEGORY_RU[key]} <span class="filter-count">${catCounts[key]}</span></label>`;
  });
  catList.innerHTML = catHtml;
  if (activeCollection) {
    document.querySelector(`[data-shop-collection="${collectionKey}"]`)?.setAttribute('aria-current', 'page');
    document.title = activeCollection.title + ' | XPODIUM RUSSIA';
  } else {
    document.querySelector('[data-shop-collection="all"]')?.setAttribute('aria-current', 'page');
  }

  catList.addEventListener('change', e => {
    state.category = e.target.value;
    state.gender = 'all';  // сбрасываем пол при смене категории
    state.equip = 'all';   // и подкатегорию оборудования
    updateGenderTabs();
    updateEquipTabs();
    updateTitle();
    render();
  });
  document.querySelectorAll('input[name="price"]').forEach(el => {
    el.addEventListener('change', e => { state.price = e.target.value; render(); });
  });
  document.getElementById('shopSort').addEventListener('change', e => {
    state.sort = e.target.value;
    render();
  });

  // Кнопки табов пол (мужская / женская)
  document.getElementById('shopGenderTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-gender]');
    if (!btn) return;
    state.gender = btn.dataset.gender;
    updateGenderTabs();
    updateTitle();
    render();
  });

  // Кнопки табов подкатегорий оборудования (тренажёры / силовой тренинг)
  document.getElementById('shopEquipTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-sub]');
    if (!btn) return;
    state.equip = btn.dataset.sub;
    updateEquipTabs();
    updateTitle();
    render();
  });

  updateGenderTabs();
  updateEquipTabs();
  render();
}

function updateTitle() {
  const t = document.getElementById('shopTitle');
  const s = document.getElementById('shopSubtitle');
  if (activeCollection) {
    t.textContent = activeCollection.title;
    s.textContent = isRxCollection ? 'Собери свой комплект и получи скидку 15%' : CATEGORY_RU[state.category] || '';
    return;
  }
  if (state.category === 'all') {
    t.textContent = 'Каталог';
    s.textContent = 'Экипировка для тех, кто тренируется всерьёз';
  } else if (state.category === 'apparel' && state.gender === 'men') {
    t.textContent = 'Мужская одежда';
    s.textContent = '';
  } else if (state.category === 'apparel' && state.gender === 'women') {
    t.textContent = 'Женская одежда';
    s.textContent = '';
  } else if (state.category === 'equipment' && state.equip === 'functional') {
    t.textContent = 'Функциональный тренинг';
    s.textContent = '';
  } else if (state.category === 'equipment' && state.equip === 'strength') {
    t.textContent = 'Силовой тренинг';
    s.textContent = '';
  } else {
    t.textContent = CATEGORY_RU[state.category] || 'Каталог';
    s.textContent = '';
  }
}

function initRxBuilder() {
  const builder = document.getElementById('rxBuilder');
  const groups = document.getElementById('rxGroups');
  const progress = document.getElementById('rxProgress');
  const choices = { all: { label: 'Все товары RX' }, ...RX_GROUPS };
  groups.innerHTML = Object.entries(choices).map(([key, { label }]) =>
    `<button type="button" data-rx-group="${key}" aria-controls="shopGrid">${label}</button>`).join('');

  function updateProgress() {
    const { quantities, discount } = rxCartStatus();
    const filled = Object.values(quantities).filter(quantity => quantity > 0).length;
    groups.querySelectorAll('button').forEach(button => {
      const key = button.dataset.rxGroup;
      const added = quantities[key] > 0;
      button.setAttribute('aria-pressed', String(key === state.rxGroup));
      button.classList.toggle('rx-added', added);
      button.setAttribute('aria-label', `${choices[key].label}${added ? ' · в корзине' : ''}`);
    });
    progress.textContent = discount
      ? `Комплект собран. Экономия ${formatPrice(discount)}`
      : `Собрано ${filled} из ${Object.keys(RX_GROUPS).length} категорий`;
  }

  groups.addEventListener('click', event => {
    const button = event.target.closest('[data-rx-group]');
    if (!button) return;
    state.rxGroup = button.dataset.rxGroup;
    updateProgress();
    render();
  });
  document.getElementById('rxCart').addEventListener('click', openCart);
  document.addEventListener('shop:cart-changed', updateProgress);
  updateProgress();
  builder.hidden = false;
}

// Управление видимостью и состоянием табов "пол"
function updateGenderTabs() {
  const tabs = document.getElementById('shopGenderTabs');
  if (!tabs) return;
  // Показываем только в категории одежды
  tabs.style.display = (state.category === 'apparel') ? 'flex' : 'none';
  // Подсветка активной кнопки
  tabs.querySelectorAll('button[data-gender]').forEach(btn => {
    const isActive = btn.dataset.gender === state.gender;
    btn.style.background = isActive ? '#0a0a0a' : '#ffffff';
    btn.style.color = isActive ? '#ffffff' : '#555555';
    btn.style.borderColor = isActive ? '#0a0a0a' : '#e0e0e0';
  });
}

// Управление видимостью и состоянием табов подкатегорий оборудования
function updateEquipTabs() {
  const tabs = document.getElementById('shopEquipTabs');
  if (!tabs) return;
  // Показываем только в категории оборудования
  tabs.style.display = (state.category === 'equipment') ? 'flex' : 'none';
  // Подсветка активной кнопки
  tabs.querySelectorAll('button[data-sub]').forEach(btn => {
    const isActive = btn.dataset.sub === state.equip;
    btn.style.background = isActive ? '#0a0a0a' : '#ffffff';
    btn.style.color = isActive ? '#ffffff' : '#555555';
    btn.style.borderColor = isActive ? '#0a0a0a' : '#e0e0e0';
  });
}

// Определяет пол товара одежды
function getApparelGender(p) {
  if (p.unisex) return 'unisex';
  if (p.subcategory === 'apparel-men') return 'men';
  if (p.subcategory === 'apparel-women') return 'women';
  return null;
}

// Проверяет соответствует ли товар фильтру пола (только для одежды)
function matchesGender(p) {
  if (state.gender === 'all') return true;
  const g = getApparelGender(p);
  if (state.gender === 'men') return g === 'men' || g === 'unisex';
  if (state.gender === 'women') return g === 'women' || g === 'unisex';
  return true;
}

function matchesFilters(p) {
  if (activeCollection && !activeCollection.matches(p)) return false;
  if (isRxCollection && state.rxGroup !== 'all' && rxGroupFor(p.id) !== state.rxGroup) return false;
  // Категория «Одежда» — особый случай (учитываем унисекс из других категорий)
  if (state.category === 'apparel') {
    if (state.gender === 'all') {
      // Таб «Все» — только товары с category=apparel
      if (p.category !== 'apparel') return false;
    } else {
      // Таб «Мужская» или «Женская» — фильтр по полу.
      // matchesGender() возвращает true для соответствующего пола И для унисекс.
      // Это позволяет унисекс-носкам и др. товарам из accessories попасть в таб.
      if (!matchesGender(p)) return false;
      // Отсеиваем товары без определённого пола (рюкзаки, накладки и пр. не-унисекс)
      if (getApparelGender(p) === null) return false;
    }
  } else if (state.category !== 'all') {
    if (p.category !== state.category) return false;
    // Внутри оборудования — фильтр по подкатегории (тренажёры / силовой тренинг)
    if (state.category === 'equipment' && state.equip !== 'all') {
      if (p.subcategory !== state.equip) return false;
    }
  }

  if (state.price !== 'all') {
    const pr = p.price;
    if (getMinPrice(p) <= 0) return false;
    if (state.price === 'lt1000' && pr >= 1000) return false;
    if (state.price === '1000-3000' && (pr < 1000 || pr > 3000)) return false;
    if (state.price === '3000-7000' && (pr < 3000 || pr > 7000)) return false;
    if (state.price === 'gt7000' && pr < 7000) return false;
  }
  return true;
}

function render() {
  let list = PRODUCTS.filter(matchesFilters);

  if (state.sort === 'price-asc' || state.sort === 'price-desc') {
    const direction = state.sort === 'price-asc' ? 1 : -1;
    list.sort((a, b) => {
      const first = getMinPrice(a), second = getMinPrice(b);
      return Number(first <= 0) - Number(second <= 0) || (first - second) * direction;
    });
  } else {
    list = sortByDefault(list, state.category);
  }

  renderBundles();

  const count = document.getElementById('shopCount');
  count.textContent = `${list.length} ${declOfNum(list.length, ['товар','товара','товаров'])}`;

  if (!list.length) {
    shopGrid.innerHTML = '<div class="shop-empty">По выбранным фильтрам ничего не найдено</div>';
    return;
  }
  shopGrid.innerHTML = list.map(renderProductCard).join('');
}

// ============================================
// Готовые комплекты по акции «N тренажёров → подарок»
// ============================================
function renderBundles() {
  const box = document.getElementById('shopBundles');
  if (!box) return;

  const showHere = !activeCollection && state.category === 'equipment' && (state.equip === 'all' || state.equip === 'functional');
  const promo = (typeof MACHINE_PROMO !== 'undefined') ? MACHINE_PROMO : null;
  if (!showHere || !promo || !promo.bundles.length) { box.innerHTML = ''; return; }

  const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  const cards = promo.bundles.map((b, idx) => {
    const items = b.ids.map(id => PRODUCTS.find(p => p.id === id)).filter(Boolean);
    if (items.length !== b.ids.length) return '';           // какой-то товар пропал из каталога — комплект не показываем
    const total = items.reduce((s, p) => s + (Number(p.price) || 0), 0);

    // Повторы показываем как «Гребной тренажёр XPODIUM × 3»
    const counted = [];
    items.forEach(p => {
      const ex = counted.find(c => c.p.id === p.id);
      ex ? ex.n++ : counted.push({ p, n: 1 });
    });
    // Всегда до трёх миниатюр — по позициям комплекта (у «3 × гребной» будут три гребных)
    const thumbs = items.slice(0, 3).map(p => `
      <div style="flex:1;aspect-ratio:1;background:#fff;border-radius:6px;overflow:hidden;">
        <img src="${productImageUrl(p.images && p.images[0])}" alt="${esc(p.name_ru)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">
      </div>`).join('');
    const list = counted.map(c => `<li style="margin:3px 0;">${esc(c.p.name_ru)}${c.n > 1 ? ` × ${c.n}` : ''}</li>`).join('');

    return `
      <div class="bundle-card" style="display:flex;flex-direction:column;gap:12px;padding:16px;background:var(--soft-bg, #f4f4f4);border-radius:10px;">
        <div style="display:flex;gap:8px;">${thumbs}</div>
        <div style="font-weight:700;font-size:16px;">${esc(b.title)}</div>
        <ul style="margin:0;padding-left:18px;font-size:13px;color:#555;line-height:1.4;">${list}</ul>
        <div style="font-size:13px;color:#0a8a3e;font-weight:600;">🎁 + ${esc(promo.giftLabel)} в подарок</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;">
          <div style="font-weight:700;font-size:18px;">${formatPrice(total)}</div>
          <button type="button" data-bundle="${idx}" style="padding:10px 14px;background:#0a0a0a;color:#fff;border:none;border-radius:6px;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;">В корзину</button>
        </div>
      </div>`;
  }).join('');

  if (!cards.trim()) { box.innerHTML = ''; return; }

  const until = (typeof promoUntilText === 'function') ? promoUntilText() : '';
  box.innerHTML = `
    <div style="margin-bottom:28px;">
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:6px;">
        <h3 style="margin:0;font-size:20px;font-weight:800;">Готовые кардио-зоны</h3>
        ${until ? `<span style="font-size:13px;color:#888;">Акция ${esc(until)}</span>` : ''}
      </div>
      <p style="margin:0 0 14px;font-size:14px;color:#666;">${promo.requiredQty} ${machinesWord(promo.requiredQty)} XPODIUM — ${esc(promo.giftLabel)} в подарок. Добавьте комплект одной кнопкой или соберите свой из каталога ниже.</p>
      <div class="bundles-row">${cards}</div>
    </div>
    <style>
      /* Компьютер: комплекты в один ряд. Телефон: листаются пальцем вбок, чтобы не отодвигать каталог */
      .bundles-row { display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:14px; }
      .shop-main, #shopBundles { min-width:0; }   /* иначе лента на телефоне растягивает страницу вбок */
      @media (max-width:600px) {
        .bundles-row { display:flex; overflow-x:auto; gap:12px; scroll-snap-type:x mandatory;
                       -webkit-overflow-scrolling:touch; scrollbar-width:none; padding-bottom:4px; }
        .bundles-row::-webkit-scrollbar { display:none; }
        .bundles-row > .bundle-card { flex:0 0 82%; scroll-snap-align:start; }
      }
    </style>`;

  box.querySelectorAll('button[data-bundle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const b = promo.bundles[Number(btn.dataset.bundle)];
      if (b) addBundleToCart(b.ids);
    });
  });
}

// ============================================
// Умная сортировка по умолчанию (по группам)
// ============================================

// Жёсткие правила: ID товара → его место в группе. Меньше число = раньше показывается.
// Все ID должны быть в нижнем регистре.
const ORDER_BY_ID = {
  // ===== НАКЛАДКИ =====
  'elite-sticky-grips': 100,
  'xpodium-sticky-grips': 110,
  'xpodium-carbon-grips': 120,
  'xpodium-carbon-grips-with-hole': 121,
  'xpodium-3-0-grip-black': 130,
  'xpodium-3-0-grip-white': 131,
  'suede-grip': 140,
  'suede-grip-with-hole': 141,

  // ===== ОДЕЖДА: МУЖСКОЙ ВЕРХ =====
  'pro-t-shirts': 200,
  'pro-vest': 210,
  'light-fit-t-shirt': 220,
  '3-4-sleeves-t-shirt': 230,
  'oversized-shirts': 240,
  'oversized-shirts-big-logo': 241,
  'oversized-shirts-small-logo': 242,

  // ===== ХУДИ =====
  'hoodie': 300,
  'basic-logo-hoodie': 310,

  // ===== МУЖСКОЙ НИЗ (шорты/штаны) =====
  'shorts-1-0': 400,
  'shorts-2-0': 410,
  'shorts-3-0': 420,
  'compression-shorts': 430,
  'long-pants': 440,

  // ===== ЖЕНСКИЙ ВЕРХ =====
  'sports-bra': 500,
  'girls-vest': 510,
  'girls-t-shirts': 520,
  '3-4-sleeves-t-shirt-shorts': 530,

  // ===== ЖЕНСКИЙ НИЗ =====
  'leggings-short': 600,
  'leggings-long': 610,
  'zhenskiy-kostyum-xpodium': 620,

  // ===== НОСКИ =====
  'basic-logo-socks': 700,
  'lifting-socks': 710,
  'weightlifting-socks': 720,

  // ===== НАКОЛЕННИКИ / НАЛОКОТНИКИ =====
  'knee-sleeves-1-0': 800,
  'knee-sleeves-2-0': 810,
  'knee-sleeves-3-0': 820,
  'ultra-knee-leeves': 830,
  'elbow-sleeves-3-0': 840,

  // ===== РЮКЗАКИ =====
  'backpack-1-0': 900,
  'backpack-2-0': 910,
  'backpack-medium-small': 920,
  'mini-backpack': 930,
  'satchel': 940,

  // ===== СКАКАЛКИ =====
  'jump-rope': 1000,
  'jump-rope-2-0': 1010,

  // ===== ОСТАЛЬНАЯ ЭКИПИРОВКА =====
  'pr-belt': 1100,
  'wristband-1-0': 1110,
  'wristband-2-0': 1120,
  'wristband-2-0-2': 1121,
  'wristband-3-0': 1130,
  'sweat-band': 1140,
  'head-bands': 1150,

  // ===== АКСЕССУАРЫ (мелочи) =====
  'cap-big-logo': 1200,
  'cap-small-logo': 1210,
  'sport-bottle': 1220,
  'chalk': 1230,
  'massage-ball': 1240,
  'montrigger': 1250,
  'lifting-strap': 1260,
  'alluminium-barbell-clips': 1270,
  'plastic-barbell-clips': 1280,
  'plastic-spring-barbell-clips': 1290,
  'plate-velcro': 1300,
  'xpodium-velcro': 1310,
  'xpodium-velcro-2': 1320,
  'panda-velcro': 1330,
  'key-ring': 1340,
  'hookgrip-tape': 1350,

  // ===== ОБОРУДОВАНИЕ: ТРЕНАЖЁРЫ (порядок как в таблице поставщика) =====
  'c2-rower': 1400,
  'c2-skierg': 1410,
  'c2-bike': 1420,
  'xpodium-air-runner': 1430,
  'xpodium-rower': 1440,
  'xpodium-skierg': 1450,
  'xpodium-rig-skierg': 1460,
  'xpodium-echo-bike': 1470,
};

// Вспомогательные множества по группам — для специальных категорий
const GRIPS_IDS = ['elite-sticky-grips', 'xpodium-sticky-grips', 'xpodium-carbon-grips', 'xpodium-carbon-grips-with-hole', 'xpodium-3-0-grip-black', 'xpodium-3-0-grip-white', 'suede-grip', 'suede-grip-with-hole'];
const SLEEVES_IDS = ['knee-sleeves-1-0', 'knee-sleeves-2-0', 'knee-sleeves-3-0', 'ultra-knee-leeves', 'elbow-sleeves-3-0'];
const JUMPROPE_IDS = ['jump-rope', 'jump-rope-2-0'];
const BACKPACK_IDS = ['backpack-1-0', 'backpack-2-0', 'backpack-medium-small', 'mini-backpack', 'satchel'];

function getGroupOrder(id) {
  // Если есть в нашем словаре — берём оттуда
  if (ORDER_BY_ID[id] !== undefined) return ORDER_BY_ID[id];
  // Если нет — кидаем в самый конец (но всё равно стабильно)
  return 99999;
}

// Группировка для табов «Мужская» / «Женская»:
// 1 — товары родного пола (мужские для men-таба, женские для women-таба)
// 2 — унисекс (кроме носков)
// 3 — носки
// 4 — всё остальное
function getGenderSortGroup(p, gender) {
  if (gender === 'men' && p.subcategory === 'apparel-men' && !p.unisex) return 1;
  if (gender === 'women' && p.subcategory === 'apparel-women' && !p.unisex) return 1;
  if (p.unisex && p.subcategory !== 'socks') return 2;
  if (p.subcategory === 'socks') return 3;
  return 4;
}

function sortByDefault(list, category) {
  // Внутри табов пола в одежде — сначала группируем (родное / унисекс / носки), потом по ORDER_BY_ID
  // Иначе — стандартная сортировка по ORDER_BY_ID + sort_index

  const useGenderGrouping = state.category === 'apparel' && state.gender !== 'all';

  const sorted = [...list].sort((a, b) => {
    // Группа по гендеру (только в табах "Мужская"/"Женская")
    if (useGenderGrouping) {
      const aGroup = getGenderSortGroup(a, state.gender);
      const bGroup = getGenderSortGroup(b, state.gender);
      if (aGroup !== bGroup) return aGroup - bGroup;
    }

    // 1) Ручной sort_index из админки (если задан) — приоритет внутри группы
    const aManual = typeof a.sort_index === 'number';
    const bManual = typeof b.sort_index === 'number';
    if (aManual && bManual) return a.sort_index - b.sort_index;
    if (aManual) return -1;
    if (bManual) return 1;

    // 2) Группа из словаря ORDER_BY_ID
    const aOrder = getGroupOrder(a.id);
    const bOrder = getGroupOrder(b.id);
    if (aOrder !== bOrder) return aOrder - bOrder;

    // 3) По name_ru если в одной группе
    return (a.name_ru || '').localeCompare(b.name_ru || '', 'ru');
  });

  return sorted;
}

function declOfNum(n, titles) {
  const cases = [2, 0, 1, 1, 1, 2];
  return titles[(n % 100 > 4 && n % 100 < 20) ? 2 : cases[Math.min(n % 10, 5)]];
}
