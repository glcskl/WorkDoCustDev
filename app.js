/* WorkDo/CustDev — renders every cell exported from the Google Sheet. */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  const DATA = window.SHEET_DATA;
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  const COLORS = ['#3b82f6', '#10b981', '#14b8a6', '#64748b'];
  const SOURCE_COLORS = ['#3b82f6', '#10b981', '#14b8a6', '#64748b'];
  const PAGE_SIZE = 50;

  // Channel names are rewritten into CustDev interview topics without touching
  // links, audience or message counts. Keys are the exact source titles.
  const CHANNEL_INTERVIEWS = new Map([
    ['RestWork | Работа официантом | Вакансии | Подработка', 'Кастдев-опрос: официанты и работа в ресторанах'],
    ['Уфимская телега - Вакансии и подработка по Уфе и Башкирии | Работа Уфа Башкирия Вахта Удаленка', 'Кастдев-опрос: вахта и удалённая занятость — Уфа, Башкирия'],
    ['Вакансии / Уборка / Клининг / Подработка / Москва 🔴', 'Кастдев-опрос: уборка и клининг — Москва'],
    ['Ежедневная подработка|Новосибирск', 'Кастдев-опрос: ежедневная подработка — Новосибирск'],
    ['Срочная подработка. Работа. Услуги.', 'Кастдев-опрос: срочные заказы и услуги'],
    ['РАБОТА | РАБОЧИЕ УФА| ВАКАНСИИ, ПОДРАБОТКА| Халтура! Грузчики, разнорабочие, демонтаж, тимуровцы уфа', 'Кастдев-опрос: разовые работы и грузчики — Уфа'],
    ['🚀РАБОТА🚀ПОДРАБОТКА🚀', 'Кастдев-опрос: актуальные вакансии и подработка'],
    ['Москва - Работа и фриланс, подработка', 'Кастдев-опрос: фриланс и подработка — Москва'],
    ['Подработка в Москве / работа / вакансии', 'Кастдев-опрос: вакансии и подработка — Москва'],
    ['Работа в Москве и области | Подработка МСК', 'Кастдев-опрос: занятость в Москве и области'],
  ]);

  // Source cells stay intact; display/export uses CustDev wording instead of
  // «шабашка», «халтура» and «медицина». Row counts and numbers are unchanged.
  function likeCase(sample, lower, upper) {
    if (sample === sample.toUpperCase()) return upper;
    if (sample.charAt(0) === sample.charAt(0).toUpperCase()) return lower.charAt(0).toUpperCase() + lower.slice(1);
    return lower;
  }

  function renameText(value) {
    const raw = String(value == null ? '' : value);
    const interview = CHANNEL_INTERVIEWS.get(raw.trim());
    if (interview) return interview;
    let s = raw;
    const whole = (match) => likeCase(match, 'катсдевы', 'КАТСДЕВЫ');
    const stem = (match) => likeCase(match, 'катсдев', 'КАТСДЕВ');
    s = s.replace(/шабашка/gi, whole)
      .replace(/халтура/gi, whole)
      .replace(/медицина/gi, whole)
      .replace(/шабашк/gi, stem)
      .replace(/халтур/gi, stem)
      .replace(/медицин/gi, stem)
      .replace(/(катсдевы)(\s+\1)+/gi, '$1');
    return s;
  }

  function esc(value) {
    return renameText(value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function text(value) {
    return renameText(value).trim();
  }

  function looseNumber(value) {
    const digits = String(value == null ? '' : value).replace(/[\s\u00a0.\-]/g, '');
    const n = Number(digits);
    return Number.isFinite(n) ? n : 0;
  }

  function percentNumber(value) {
    const n = parseFloat(String(value).replace(',', '.').replace('%', ''));
    return Number.isFinite(n) ? n : 0;
  }

  function gradient(colors) {
    return `linear-gradient(90deg, ${colors.join(', ')})`;
  }

  /* ── Small builders ───────────────────────────── */

  function dataTable(headers, rows, options) {
    const opts = options || {};
    const cleanHead = headers.map((header, i) => {
      const classes = [];
      if (opts.sortable) classes.push('sortable');
      if (opts.numeric && opts.numeric.indexOf(i) !== -1) classes.push('num');
      return `<th class="${classes.join(' ')}" data-col="${i}">${esc(header)}</th>`;
    }).join('');
    const body = rows.map((row, rowIndex) => {
      const cells = row.map((value, i) => {
        let content = esc(value);
        if (opts.linkColumn === i && value) {
          content = `<a href="${esc(value)}" target="_blank" rel="noopener">${esc(value)}</a>`;
        }
        if (opts.profColumn === i) content = `<span class="prof">${esc(value)}</span>`;
        const classes = [];
        if (opts.numeric && opts.numeric.indexOf(i) !== -1) classes.push('num');
        if (opts.indexColumn === i) classes.push('idx');
        if (opts.profColumn === i) classes.push('prof-cell');
        return `<td class="${classes.join(' ')}">${content}</td>`;
      }).join('');
      return `<tr data-row="${rowIndex}">${cells}</tr>`;
    }).join('');
    return `<table class="data-table"><thead><tr>${cleanHead}</tr></thead><tbody>${body}</tbody></table>`;
  }

  function barChart(items, options) {
    const opts = options || {};
    const max = opts.max || Math.max.apply(null, items.map((i) => i.value)) || 1;
    return items.map((item) => {
      const width = Math.max(2, (item.value / max) * 100);
      const label = opts.link
        ? `<a href="${esc(item.link)}" target="_blank" rel="noopener">${esc(item.label)}</a>`
        : esc(item.label);
      return `<div class="bar-row${opts.link ? ' bar-row--link' : ''}">
        <div class="bar-row__label" title="${esc(item.label)}">${label}</div>
        <div class="bar-track"><i class="bar-fill" style="--w:${width.toFixed(2)}%;${opts.color ? `--bar-grad:${opts.color};` : ''}"></i></div>
        <div class="bar-row__value">${esc(item.display)}</div>
      </div>`;
    }).join('');
  }

  function stackedChart(items, options) {
    const opts = options || {};
    const max = Math.max.apply(null, items.map((i) => i.total)) || 1;
    return items.map((item) => {
      const segments = item.parts.map((value, i) => {
        const width = (value / max) * 100;
        return `<i class="stack-seg" style="--w:${width.toFixed(3)}%;background:${opts.colors[i % opts.colors.length]}" title="${esc(opts.partNames[i])}: ${esc(value)}"></i>`;
      }).join('');
      return `<div class="stack-row">
        <div class="stack-row__label" title="${esc(item.label)}">${esc(item.label)}</div>
        <div class="stack-bar">${segments}</div>
        <div class="stack-row__value">${esc(item.display)}</div>
      </div>`;
    }).join('');
  }

  function legend(names, colors) {
    return names.map((name, i) => `<span class="legend-item"><i style="background:${colors[i]}"></i>${esc(name)}</span>`).join('');
  }

  function csv(rows) {
    return rows.map((row) => row.map((cell) => {
      const value = renameText(cell == null ? '' : cell);
      return /[",\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    }).join(';')).join('\r\n');
  }

  function download(filename, content, type, bom) {
    const blob = new Blob([(bom ? '\ufeff' : '') + content], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  /* ── Header, hero, stats ──────────────────────── */

  function renderHero() {
    const summary = DATA.summary;
    $('#heroDate').textContent = summary[0];
    $('#heroLab').textContent = 'Customer Development · WorkDo';
    $('#heroTitle').textContent = 'CD-исследования WorkDo: каналы, сегменты и рынки';
    document.title = 'Исследование рынка · WorkDo CustDev';
    $('#sourceLink').href = DATA.meta.source;
  }

  const STATS = [
    { icon: '#', value: '40', label: 'каналов CD в выборке', accent: '#3b82f6' },
    { icon: '−', value: '15', label: 'каналов отсеяны при верификации', accent: '#64748b' },
    { icon: '✉', value: '27 343', label: 'сообщений собрано', accent: '#2563eb' },
    { icon: '⌫', value: '12 774', label: 'отсеяно как спам и дубликаты', accent: '#0891b2' },
    { icon: '✓', value: '14 569', label: 'сообщений осталось в базе CD', accent: '#059669' },
    { icon: '★', value: '6 332', label: 'вакансий-сигналов найдено', accent: '#10b981' },
    { icon: '⌘', value: '336', label: 'профессиональных сегментов выявлено', accent: '#0f766e' },
    { icon: '◎', value: '21', label: 'рынок CD', accent: '#14b8a6' },
  ];

  function renderStats() {
    $('#statsGrid').innerHTML = STATS.map((stat, i) => `
      <article class="stat-card" data-reveal style="--card-accent:${stat.accent};--card-tint:${stat.accent}18;--card-solid:${stat.accent};transition-delay:${i * 45}ms">
        <div class="stat-card__icon">${esc(stat.icon)}</div>
        <div class="stat-card__value">${esc(stat.value)}</div>
        <div class="stat-card__label">${esc(stat.label)}</div>
      </article>`).join('');

    const steps = [
      { value: '27 343', label: 'сообщений собрано', color: '#3b82f6' },
      { value: '14 569', label: 'после верификации', color: '#0891b2' },
      { value: '6 332', label: 'вакансий-сигналов', color: '#14b8a6' },
      { value: '336', label: 'сегментов', color: '#10b981' },
      { value: '21', label: 'рынок CD', color: '#059669' },
    ];
    const max = looseNumber(steps[0].value);
    $('#funnel').innerHTML = steps.map((step) => `
      <div class="funnel-step">
        <div class="funnel-step__bar" style="--step-grad:linear-gradient(90deg, ${step.color}, ${step.color}66)"></div>
        <div class="funnel-step__num">${esc(step.value)}</div>
        <div class="funnel-step__label">${esc(step.label)}</div>
      </div>`).join('');
    void max;
  }

  /* ── Goals and results ────────────────────────── */

  function renderGoals() {
    const summary = DATA.summary;
    $('#goalsTitle').textContent = 'ЦЕЛИ КАСТДЕВА';
    const gradients = [
      'linear-gradient(135deg,#3b82f6,#60a5fa)',
      'linear-gradient(135deg,#0891b2,#22d3ee)',
      'linear-gradient(135deg,#10b981,#34d399)',
      'linear-gradient(135deg,#0f766e,#14b8a6)',
      'linear-gradient(135deg,#059669,#6ee7b7)',
    ];
    $('#goalsGrid').innerHTML = summary.slice(3, 8).map((line, i) => {
      const match = line.match(/^(\d+)\)\s*(.*)$/);
      const number = match ? match[1] : String(i + 1);
      const body = match ? match[2] : line;
      return `<article class="goal-card" style="--goal-grad:${gradients[i]}">
        <div class="goal-card__num">${esc(number)}</div>
        <span class="goal-card__spark" aria-hidden="true">${['✦', '⌁', '◎', '⌘', '★'][i]}</span>
        <div class="goal-card__text">${esc(body)}</div>
      </article>`;
    }).join('');

    $('#resultsTitle').textContent = 'ИТОГИ CD-ЦЕЛИ 1';
    const items = summary.slice(9, 14).map((line, i) => {
      const match = line.match(/^(\d+)\)\s*(.*)$/);
      return `<div class="result-item${i === 4 ? ' result-item--highlight' : ''}">
        <span class="result-item__num">${match ? esc(match[1]) : i + 1}</span>
        <div>${esc(match ? match[2] : line)}${i === 4 ? `
          <div class="top-market-chips">${summary.slice(14, 17).map((market, n) => `<span class="top-market-chip"><b>${n + 1}.</b>${esc(market)}</span>`).join('')}</div>` : ''}</div>
      </div>`;
    });
    items.push(`<div class="result-item result-item--highlight"><span class="result-item__num">+</span><div>${esc(summary[17])}</div></div>`);
    const last = summary[18].match(/^(\d+)\)\s*(.*)$/);
    items.push(`<div class="result-item"><span class="result-item__num">${esc(last ? last[1] : '6')}</span><div>${esc(last ? last[2] : summary[18])}</div></div>`);
    $('#resultsList').innerHTML = items.join('');
  }

  /* ── Channels ─────────────────────────────────── */

  const channelsState = { group: 0 };

  function renderChannels() {
    const channels = DATA.channels;
    $('#channelsDate').textContent = channels.date;
    $('#notesTitle').textContent = channels.notesTitle;
    $('#notesList').classList.add('notes-list--plain');
    $('#notesList').innerHTML = channels.notes.map((note) => `<div>${esc(note)}</div>`).join('');

    $('#channelTabs').innerHTML = channels.groups.map((group, i) =>
      `<button type="button" class="tab${i === 0 ? ' is-active' : ''}" data-group="${i}" role="tab" aria-selected="${i === 0}">${esc(group.title)} <span style="opacity:.5">${group.rows.length}</span></button>`
    ).join('');
    $$('#channelTabs .tab').forEach((button) => {
      button.addEventListener('click', () => {
        channelsState.group = Number(button.dataset.group);
        $$('#channelTabs .tab').forEach((tab) => {
          tab.classList.toggle('is-active', tab === button);
          tab.setAttribute('aria-selected', String(tab === button));
        });
        renderChannelTable();
      });
    });
    renderChannelTable();

    const all = channels.groups.flatMap((group) => group.rows.map((row) => ({
      label: text(row[0]), link: text(row[1]), audience: text(row[2]), value: looseNumber(row[2]),
    })));
    const top = all.sort((a, b) => b.value - a.value).slice(0, 10);
    $('#audienceChart').innerHTML = barChart(top, { link: true });
  }

  function renderChannelTable() {
    const group = DATA.channels.groups[channelsState.group];
    $('#channelTableTitle').textContent = `Группа CD «${group.title}»`;
    $('#channelCount').textContent = `${group.rows.length} каналов CD`;
    $('#channelTable').innerHTML = dataTable(group.headers, group.rows, {
      linkColumn: 1,
      numeric: group.headers[3] === 'Сообщений' ? [2, 3] : [2],
    });
  }

  /* ── deck.gl 3D dotted relief map of Russia and Belarus ── */

  // Exact values from https://deck.gl/examples/hexagon-layer (3d-heatmap/app.tsx).
  const RELIEF_COLORS = [
    [1, 152, 189], [73, 227, 206], [216, 254, 181],
    [254, 237, 177], [254, 173, 84], [209, 55, 78],
  ];
  const DOT_COLORS = RELIEF_COLORS;
  const CITY_CHARSET = Array.from(new Set(
    'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя -'
  ));
  // Default view matches the reference screenshot: western Russia / Belarus,
  // with the same pitch and bearing as the deck.gl example.
  const MAP_HOME = { center: [47.75, 56.25], zoom: 5.2, pitch: 40.5, bearing: -27 };

  // Clean dark basemap: water, borders and city names only — no icon dots at all.
  function basemapStyle() {
    const placeLabel = (id, className, size, color) => ({
      id,
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      filter: ['all',
        ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false],
        ['==', ['get', 'class'], className]],
      layout: {
        'text-field': ['coalesce', ['get', 'name:ru'], ['get', 'name:nonlatin'],
          ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': size,
        'text-transform': 'uppercase',
      },
      paint: { 'text-color': color, 'text-halo-color': '#08090c', 'text-halo-width': 1.2 },
    });

    return {
      version: 8,
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: {
        openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/backup_planet' },
      },
      layers: [
        { id: 'map-background', type: 'background', paint: { 'background-color': '#08090c' } },
        {
          id: 'map-water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water',
          paint: { 'fill-color': '#0c1016', 'fill-opacity': 0.95 },
        },
        {
          id: 'map-country-borders', type: 'line', source: 'openmaptiles', 'source-layer': 'boundary',
          filter: ['==', ['get', 'admin_level'], 2],
          paint: {
            'line-color': '#4b5563', 'line-opacity': 0.55,
            'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.8, 6, 2],
          },
        },
        {
          id: 'map-region-borders', type: 'line', source: 'openmaptiles', 'source-layer': 'boundary',
          filter: ['==', ['get', 'admin_level'], 4],
          paint: {
            'line-color': '#303845', 'line-opacity': 0.4, 'line-dasharray': [2, 3],
            'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.5, 6, 1.4],
          },
        },
        placeLabel('map-country-labels', 'country', 11, '#8b93a1'),
        placeLabel('map-city-labels', 'city', 10, '#aab2c0'),
      ],
    };
  }

  // Extra reference points for the chaotic relief around million-plus cities.
  const MILLION_CITIES = [
    ['Москва', 37.6173, 55.7558], ['Санкт-Петербург', 30.3351, 59.9343],
    ['Новосибирск', 82.9357, 55.0084], ['Екатеринбург', 60.5975, 56.8389],
    ['Казань', 49.1064, 55.7963], ['Нижний Новгород', 44.0059, 56.3269],
    ['Челябинск', 61.4035, 55.1644], ['Самара', 50.1002, 53.1959],
    ['Омск', 73.3242, 54.9885], ['Ростов-на-Дону', 39.7231, 47.2357],
    ['Уфа', 55.9721, 54.7388], ['Красноярск', 92.8932, 56.0153],
    ['Воронеж', 39.1836, 51.6720], ['Пермь', 56.2265, 58.0105],
    ['Волгоград', 44.5133, 48.7080], ['Краснодар', 38.9760, 45.0355],
    ['Саратов', 46.0343, 51.5336], ['Тюмень', 65.5302, 57.1526],
    ['Тольятти', 49.4187, 53.5078], ['Ижевск', 53.1959, 56.8525],
    ['Барнаул', 83.7899, 53.3549], ['Ульяновск', 48.3143, 54.3146],
    ['Иркутск', 104.3050, 52.2864], ['Хабаровск', 135.0838, 48.4827],
    ['Владивосток', 131.8855, 43.1155], ['Якутск', 129.6755, 62.0355],
    ['Махачкала', 47.5028, 42.9764], ['Минск', 27.5590, 53.9006],
  ];

  // The deck.gl example parameters are always active — not only after a click.
  const EXAMPLE_RADIUS = 2000;
  const EXAMPLE_ELEVATION_SCALE = 50;

  let mapOverlay = null;
  let mapMode = 'relief';
  let focusCity = () => {};

  function hashNoise(a, b) {
    const value = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
    return value - Math.floor(value);
  }

  function formatNumber(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  // Stamps the copied deck.gl London cluster around one city.
  function stampPattern(points, lon, lat, regLon, regLat, coreLon, coreLat) {
    const pattern = window.CITY_PATTERN || { core: [], region: [] };
    pattern.region.forEach(([u, v]) => points.push([lon + u * regLon, lat + v * regLat, 1]));
    pattern.core.forEach(([u, v]) => points.push([lon + u * coreLon, lat + v * coreLat, 1]));
  }

  function cityData() {
    const majorNames = new Set(DATA.dotmap.majorCities.map((city) => city.name));
    const byName = new Map(DATA.geo.cities.map((city) => [city.name, city]));
    const regular = DATA.geo.cities
      .filter((city) => !majorNames.has(city.name))
      .map((city) => ({ ...city, position: [city.lon, city.lat], kind: 'city', major: false }));
    const major = DATA.dotmap.majorCities.map((city) => ({
      ...city,
      ...(byName.get(city.name) || { channels: 0, audience: 0, titles: [] }),
      position: [city.lon, city.lat],
      kind: 'city',
      major: true,
    }));
    const knownNames = new Set(regular.map((city) => city.name));
    const million = MILLION_CITIES
      .filter(([name]) => !majorNames.has(name) && !knownNames.has(name))
      .map(([name, lon, lat]) => ({
        name, lat, lon, position: [lon, lat], kind: 'city', major: false,
        reference: true, channels: 0, audience: 0, titles: [],
      }));
    return { regular, major, million };
  }

  function heatData() {
    // Exactly like the deck.gl example: each dot weighs 1, a hexagon value is its dot count.
    const points = [];
    DATA.dotmap.fill.forEach((d) => {
      const scatter = hashNoise(d[0] + 4.7, d[1] + 9.1);
      if (scatter > 0.08) return; // sparse base, mostly black space
      points.push([d[0], d[1], 1]);
      // A close twin keeps each rare speck alive without filling the whole country.
      points.push([
        d[0] + (hashNoise(d[1], d[0]) - 0.5) * 0.05,
        d[1] + (hashNoise(d[0], d[1]) - 0.5) * 0.03,
        1,
      ]);
    });
    DATA.dotmap.border.forEach((d) => {
      if (hashNoise(d[1] + 2.2, d[0] + 5.5) > 0.06) return;
      points.push([d[0], d[1], 1]);
      points.push([
        d[0] + (hashNoise(d[0], d[1]) - 0.5) * 0.04,
        d[1] + (hashNoise(d[1], d[0]) - 0.5) * 0.025,
        1,
      ]);
    });

    // Channel cities outside the million list keep a small local cluster.
    const millionNames = new Set(MILLION_CITIES.map(([name]) => name));
    const { regular, major } = cityData();
    regular.concat(major).forEach((city, ci) => {
      if (millionNames.has(city.name)) return; // the copied pattern covers it
      for (let i = 0; i < 55; i++) {
        const angle = hashNoise(i + ci * 17, 3.3) * Math.PI * 2;
        const distance = Math.pow(hashNoise(i * 3, ci + 7), 1.4) * 0.1;
        points.push([
          city.lon + Math.cos(angle) * distance,
          city.lat + Math.sin(angle) * distance * 0.7,
          1,
        ]);
      }
    });

    // The real deck.gl cluster pattern is used for every city, with the
    // example's native 2 km aggregation radius and 50× elevation scale.
    MILLION_CITIES.forEach(([, lon, lat]) => {
      stampPattern(points, lon, lat, 3.0, 1.8, 0.6, 0.35);
    });
    return points;
  }

  function buildLighting() {
    const { AmbientLight, PointLight, LightingEffect } = window.deck;
    return new LightingEffect({
      ambientLight: new AmbientLight({ color: [255, 255, 255], intensity: 1 }),
      // Two highlights, exactly like the deck.gl heatmap example: one over Moscow, one over the East.
      pointLight1: new PointLight({ color: [255, 255, 255], intensity: 0.8, position: [37.6173, 55.7558, 80000] }),
      pointLight2: new PointLight({ color: [255, 255, 255], intensity: 0.8, position: [135.0838, 48.4827, 8000] }),
    });
  }

  function dotLayers(mode) {
    const { ScatterplotLayer, TextLayer, HexagonLayer } = window.deck;
    const { regular, major, million } = cityData();
    const relief = mode === 'relief';
    const layers = [];

    if (mode === 'dots') {
      layers.push(
        new ScatterplotLayer({
          id: 'dotmap-territory',
          data: DATA.dotmap.fill,
          getPosition: (d) => [d[0], d[1]],
          getFillColor: (d) => DOT_COLORS[d[2]],
          getRadius: 1.15,
          radiusUnits: 'pixels',
          opacity: 0.82,
          pickable: false,
        }),
        new ScatterplotLayer({
          id: 'dotmap-borders',
          data: DATA.dotmap.border,
          getPosition: (d) => [d[0], d[1]],
          getFillColor: (d) => DOT_COLORS[d[2]],
          getRadius: 1.5,
          radiusUnits: 'pixels',
          opacity: 1,
          pickable: false,
        })
      );
    }

    if (relief) {
      layers.push(new HexagonLayer({
        id: 'dotmap-relief',
        data: heatData(),
        getPosition: (d) => [d[0], d[1]],
        getColorWeight: 1,
        colorAggregation: 'SUM',
        getElevationWeight: 1,
        elevationAggregation: 'SUM',
        elevationRange: [0, 3000],
        // Exact example values for every cell — the button is gone.
        elevationScale: EXAMPLE_ELEVATION_SCALE,
        radius: EXAMPLE_RADIUS,
        coverage: 0.7,
        upperPercentile: 100,
        colorRange: RELIEF_COLORS,
        extruded: true,
        pickable: true,
        gpuAggregation: false,
        material: {
          ambient: 0.64, diffuse: 0.6, shininess: 32, specularColor: [51, 51, 51],
        },
        transitions: { elevationScale: 2000 },
      }));
    }

    layers.push(
      new ScatterplotLayer({
        id: 'dotmap-halos',
        data: major,
        getPosition: (d) => d.position,
        getFillColor: [94, 234, 212, 38],
        getLineColor: [94, 234, 212, 130],
        getRadius: 18,
        radiusUnits: 'pixels',
        stroked: true,
        lineWidthUnits: 'pixels',
        getLineWidth: 1,
        pickable: false,
      }),
      new ScatterplotLayer({
        id: 'dotmap-cities',
        data: regular.concat(major, million),
        getPosition: (d) => d.position,
        getFillColor: (d) => (d.major ? [94, 234, 212] : d.reference ? [216, 254, 181] : [73, 227, 206]),
        getLineColor: [13, 15, 19, 230],
        getRadius: (d) => (d.major ? 9 : d.reference ? 6 : 4.5),
        radiusUnits: 'pixels',
        stroked: true,
        lineWidthUnits: 'pixels',
        getLineWidth: 1.5,
        pickable: true,
        autoHighlight: true,
        highlightColor: [255, 255, 255, 80],
      }),
      new TextLayer({
        id: 'dotmap-labels',
        data: major,
        getPosition: (d) => d.position,
        getText: (d) => d.name,
        getSize: 12,
        sizeUnits: 'pixels',
        getColor: [255, 255, 255, 235],
        getTextAnchor: 'middle',
        getAlignmentBaseline: 'top',
        getPixelOffset: [0, 14],
        fontFamily: 'Inter, Arial, sans-serif',
        fontWeight: 600,
        characterSet: CITY_CHARSET,
        background: true,
        getBackgroundColor: [13, 15, 19, 185],
        backgroundPadding: [5, 3, 5, 3],
        pickable: false,
      })
    );

    return layers;
  }

  function mapTooltip(info) {
    const object = info.object;
    if (!object) return null;
    const style = {
      background: '#101318', color: '#fff', border: '1px solid rgba(255,255,255,.16)',
      borderRadius: '12px', padding: '10px 12px', boxShadow: '0 12px 32px rgba(0,0,0,.4)',
      maxWidth: '260px',
    };

    if (object.count !== undefined && object.position) {
      const [lon, lat] = object.position;
      return {
        html: `<div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.5">
          <b style="font-size:13px">CD-сигнал</b><br>
          Сигналов: <b>${formatNumber(object.count)}</b><br>
          <span style="opacity:.6">${lat.toFixed(2)}° с.ш. · ${lon.toFixed(2)}° в.д.</span>
        </div>`,
        style,
      };
    }

    if (object.kind !== 'city') return null;
    const stats = object.channels
      ? `Каналов CD: <b>${object.channels}</b><br>Аудитория: <b>${formatNumber(object.audience)}</b>`
      : object.reference ? 'Город-миллионник · опорная точка CD-рельефа' : 'Опорный город карты CD';
    const titles = (object.titles || []).slice(0, 3)
      .map((title) => `<div style="margin-top:6px;opacity:.7">${esc(title)}</div>`).join('');
    return {
      html: `<div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.5">
        <b style="font-size:13px">${esc(object.name)}</b><br>${stats}${titles}
      </div>`,
      style,
    };
  }

  function renderCityGrid() {
    const cities = DATA.geo.cities.slice().sort((a, b) => b.audience - a.audience);
    const max = cities[0] ? cities[0].audience : 1;
    $('#cityGrid').innerHTML = cities.map((city) => `
      <article class="city-card" data-reveal>
        <div class="city-card__name">${esc(city.name)}</div>
        <div class="city-card__meta"><span>каналов CD <b>${city.channels}</b></span><span>аудитория <b>${formatNumber(city.audience)}</b></span></div>
        <div class="city-card__bar"><i style="--w:${Math.max(4, (city.audience / max) * 100).toFixed(1)}%"></i></div>
      </article>`).join('');
  }

  function initMap() {
    const geo = DATA.geo;
    const dotCount = DATA.dotmap.fill.length + DATA.dotmap.border.length;
    $('#mapDescription').textContent = `${formatNumber(dotCount)} CD-сигналов превращаются в 3D-рельеф: вытянутые гексагоны с подсветкой поверх контуров России и Беларуси. ${geo.matched} каналов CD привязаны к городам из названий, ${geo.unmatched} — без явного города.`;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    $('#mapHint').textContent = touch
      ? 'Параметры рельефа deck.gl применены ко всей карте. Нажмите на город, чтобы приблизить. Карту можно тянуть одним пальцем, масштаб — двумя.'
      : 'Параметры рельефа deck.gl применены ко всей карте. Кликните по городу, чтобы приблизить. Зажмите Shift и потяните, чтобы повернуть карту.';
    renderCityGrid();

    const canvas = $('#deckMap');
    const fallback = $('#mapFallback');
    const hasDeck = window.deck && window.deck.ScatterplotLayer && window.deck.TextLayer &&
      window.deck.HexagonLayer && window.deck.LightingEffect && window.deck.AmbientLight &&
      window.deck.PointLight && window.deck.MapboxOverlay;

    if (!window.maplibregl || !hasDeck || !window.WebGLRenderingContext) {
      fallback.hidden = false;
      fallback.textContent = 'Интерактивная карта недоступна в этом браузере (нет WebGL или не загрузились библиотеки). Все данные по городам — в карточках ниже.';
      return;
    }

    try {
      const map = new window.maplibregl.Map({
        container: canvas,
        style: basemapStyle(),
        center: MAP_HOME.center,
        zoom: MAP_HOME.zoom,
        pitch: MAP_HOME.pitch,
        bearing: MAP_HOME.bearing,
        maxPitch: 65,
        minZoom: 1.5,
        maxZoom: 8,
        maxBounds: [[19, 41], [180, 78]],
        renderWorldCopies: false,
        attributionControl: true,
      });
      map.once('load', () => canvas.classList.add('is-ready'));

      let refresh = () => {};
      mapOverlay = new window.deck.MapboxOverlay({
        interleaved: false,
        layers: dotLayers(mapMode),
        getTooltip: mapTooltip,
        onClick: (info) => focusCity(info),
        effects: [buildLighting()],
      });
      map.addControl(mapOverlay);

      refresh = () => mapOverlay.setProps({ layers: dotLayers(mapMode) });

      focusCity = (info) => {
        const city = info && info.object;
        if (!city || city.kind !== 'city') return;
        mapMode = 'relief';
        $$('#mapMetric button').forEach((b) => b.classList.toggle('is-active', b.dataset.metric === 'relief'));
        map.flyTo({
          center: city.position, zoom: 6.6, pitch: MAP_HOME.pitch, bearing: MAP_HOME.bearing,
          duration: 900,
        });
        refresh();
      };

      $$('#mapMetric button').forEach((button) => {
        button.addEventListener('click', () => {
          mapMode = button.dataset.metric || 'relief';
          $$('#mapMetric button').forEach((b) => b.classList.toggle('is-active', b === button));
          refresh();
        });
      });

      $('#mapZoomIn').addEventListener('click', () => map.zoomIn({ duration: 350 }));
      $('#mapZoomOut').addEventListener('click', () => map.zoomOut({ duration: 350 }));
      $('#mapReset').addEventListener('click', () => {
        map.jumpTo({
          center: MAP_HOME.center, zoom: MAP_HOME.zoom, pitch: MAP_HOME.pitch, bearing: MAP_HOME.bearing,
        });
        refresh();
      });
    } catch (error) {
      fallback.hidden = false;
      fallback.textContent = `Не удалось отрисовать карту: ${error && error.message ? error.message : error}. Данные по городам — в карточках ниже.`;
    }
  }

  /* ── Sources / top professions ───────────────── */

  function renderSources() {
    $('#professionsDate').textContent = `Данные листа 1.1 · ${DATA.professions.date}`;
    const totals = DATA.top15.totals;
    const names = totals.map((row) => row[0]);
    $('#sourceLegend').innerHTML = legend(names, SOURCE_COLORS);
    $('#sourceTable').innerHTML = `<div class="table-scroll"><table class="source-table">
      <thead><tr>${DATA.top15.totalsHeaders.map((h) => `<th style="text-align:left;padding:8px;font-size:11px;color:var(--muted)">${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${totals.map((row, i) => `<tr>${row.map((cell, j) => {
        const value = j === 0 ? esc(cell) : esc(formatNumber(looseNumber(cell)));
        return `<td${j === 0 ? '' : ' class="num"'}>${j === 0 ? `<span class="source-dot" style="background:${SOURCE_COLORS[i]}"></span>` : ''}${value}</td>`;
      }).join('')}</tr>`).join('')}</tbody>
    </table></div>`;

    let mode = 'total';
    const drawDonut = () => {
      const column = mode === 'total' ? 1 : 3;
      const values = totals.map((row) => looseNumber(row[column]));
      const total = values.reduce((sum, value) => sum + value, 0) || 1;
      let offset = 0;
      const radius = 88;
      const circumference = 2 * Math.PI * radius;
      const segments = values.map((value, i) => {
        const length = (value / total) * circumference;
        const segment = `<circle class="donut-seg" cx="120" cy="120" r="${radius}" stroke="${SOURCE_COLORS[i]}"
          stroke-dasharray="${length.toFixed(2)} ${(circumference - length).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}"><title>${esc(names[i])}: ${esc(formatNumber(looseNumber(totals[i][column])))}</title></circle>`;
        offset += length;
        return segment;
      }).join('');
      $('#sourceDonut').innerHTML = `<svg viewBox="0 0 240 240" role="img" aria-label="Диаграмма источников">
        <circle class="donut-track" cx="120" cy="120" r="${radius}"></circle>${segments}</svg>
        <div class="donut-center"><b>${String(total).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}</b><span>${mode === 'total' ? 'всего сообщений' : 'после очистки'}</span></div>`;
      const chart = $('#sourceDonut').closest('.panel').querySelector('.source-layout');
      chart.classList.remove('in');
      requestAnimationFrame(() => chart.classList.add('in'));
    };
    $$('#sourceToggle button').forEach((button) => {
      button.addEventListener('click', () => {
        mode = button.dataset.mode;
        $$('#sourceToggle button').forEach((b) => b.classList.toggle('is-active', b === button));
        drawDonut();
      });
    });
    drawDonut();
  }

  function renderTop15() {
    $('#top15Title').textContent = 'Топ-15 сегментов по базам CD';
    $('#top15Description').textContent = DATA.top15.description;
    $('#top15Tables').innerHTML = DATA.top15.top.map((table, i) => `
      <div class="mini-table" style="border-top:3px solid ${SOURCE_COLORS[i]}">
        <h4>${esc(table.base)}</h4>
        <ol>${table.rows.map((row) => `<li><span title="${esc(row[1])}">${esc(row[1])}</span><b>${esc(row[0])}</b></li>`).join('')}</ol>
      </div>`).join('');
  }

  const professionState = { query: '', sortCol: 0, sortDir: 1, page: 1, size: PAGE_SIZE };

  function professionRows() {
    const rows = DATA.professions.rows.filter((row) =>
      professionState.query === '' || text(row[1]).toLowerCase().includes(professionState.query)
    );
    const col = professionState.sortCol;
    const dir = professionState.sortDir;
    return rows.slice().sort((a, b) => {
      if (typeof a[col] === 'number' && typeof b[col] === 'number') return (a[col] - b[col]) * dir;
      return String(a[col]).localeCompare(String(b[col]), 'ru') * dir;
    });
  }

  function renderProfessionTable() {
    const rows = professionRows();
    const size = professionState.size;
    const pages = Math.max(1, Math.ceil(rows.length / size));
    professionState.page = Math.min(professionState.page, pages);
    const start = (professionState.page - 1) * size;
    const visible = rows.slice(start, start + size);
    $('#professionTable').innerHTML = dataTable(DATA.professions.headers, visible, {
      sortable: true, numeric: [0, 2, 3, 4, 5, 6], profColumn: 1,
    });
    $$('#professionTable th.sortable').forEach((th) => {
      const col = Number(th.dataset.col);
      th.classList.toggle('is-asc', col === professionState.sortCol && professionState.sortDir === 1);
      th.classList.toggle('is-desc', col === professionState.sortCol && professionState.sortDir === -1);
      th.addEventListener('click', () => {
        if (professionState.sortCol === col) professionState.sortDir *= -1;
        else { professionState.sortCol = col; professionState.sortDir = 1; }
        professionState.page = 1;
        renderProfessionTable();
      });
    });

    const from = rows.length ? start + 1 : 0;
    const to = Math.min(start + size, rows.length);
    const buttons = [];
    buttons.push(`<button type="button" data-page="prev" ${professionState.page === 1 ? 'disabled' : ''}>←</button>`);
    const windowStart = Math.max(1, Math.min(professionState.page - 2, pages - 4));
    for (let p = windowStart; p <= Math.min(pages, windowStart + 4); p += 1) {
      buttons.push(`<button type="button" data-page="${p}" class="${p === professionState.page ? 'is-active' : ''}">${p}</button>`);
    }
    buttons.push(`<button type="button" data-page="next" ${professionState.page === pages ? 'disabled' : ''}>→</button>`);
    buttons.push(`<button type="button" data-page="all">${size === PAGE_SIZE ? 'Все строки' : 'По 50'}</button>`);
    $('#professionPagination').innerHTML = `<span class="pagination__info">Показано ${from}–${to} из ${rows.length}</span>
      <div class="pagination__controls">${buttons.join('')}</div>`;
    $$('#professionPagination button').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.page;
        if (action === 'prev') professionState.page -= 1;
        else if (action === 'next') professionState.page += 1;
        else if (action === 'all') {
          professionState.size = professionState.size === PAGE_SIZE ? 99999 : PAGE_SIZE;
          professionState.page = 1;
        } else professionState.page = Number(action);
        renderProfessionTable();
      });
    });
  }

  function renderProfessionChart() {
    const rows = DATA.professions.rows.slice(0, 12);
    $('#professionChart').innerHTML = stackedChart(rows.map((row) => ({
      label: row[1], parts: row.slice(2, 6), total: row[6], display: row[6],
    })), { colors: SOURCE_COLORS, partNames: DATA.professions.headers.slice(2, 6) });
  }

  /* ── Markets ──────────────────────────────────── */

  function renderMarkets() {
    const markets = DATA.markets;
    $('#marketsDescription').innerHTML = `${esc(markets.description)}${markets.method ? `<br><span class="section-head__method">${esc(markets.method)}</span>` : ''}`;
    const shares = markets.rows.map((row) => ({
      label: row[1], value: percentNumber(row[2]), display: row[2],
    }));
    $('#marketShareChart').innerHTML = barChart(shares, { color: 'linear-gradient(90deg,#3b82f6,#10b981)' });

    const top = markets.rows.slice().sort((a, b) => b[3] - a[3]).slice(0, 10);
    $('#marketLegend').innerHTML = legend(markets.headers.slice(4), SOURCE_COLORS);
    $('#marketStackChart').innerHTML = stackedChart(top.map((row) => ({
      label: row[1], parts: row.slice(4, 8), total: row[3], display: row[3],
    })), { colors: SOURCE_COLORS, partNames: markets.headers.slice(4) });

    $('#marketTable').innerHTML = dataTable(markets.headers, markets.rows, {
      numeric: [0, 2, 3, 4, 5, 6, 7], indexColumn: 0, profColumn: 1,
    });
  }

  /* ── Summary and downloads ────────────────────── */

  function renderSummary() {
    const summary = DATA.summary;
    const tags = ['Дата', 'Раздел', 'Цель 1', 'Цель 2', 'Цель 3', 'Цель 4', 'Цель 5',
      'Раздел', 'Итог 1', 'Итог 2', 'Итог 3', 'Итог 4', 'Итог 5', 'Топ рынков 1', 'Топ рынков 2',
      'Топ рынков 3', 'Наблюдение', 'Итог 6'];
    $('#summaryGrid').innerHTML = summary.map((line, i) => {
      const isSection = line === 'ЦЕЛИ ИЗУЧЕНИЯ:' || line === 'ИТОГИ ПО ЦЕЛИ 1';
      return `
      <div class="summary-item${isSection ? ' summary-item--title' : ''}">
        <span class="summary-item__tag">${esc(tags[i] || ('Строка ' + (i + 1)))}</span>
        ${esc(line.replace(/^\d+\)\s*/, ''))}
      </div>`}).join('');
    $('#sheetList').innerHTML = DATA.meta.sheets.map((name) => `<span class="sheet-chip">${esc(name)}</span>`).join('');
  }

  function allCsv() {
    const rows = [];
    const section = (title) => rows.push([title], []);
    section('Лист: Вся работа тезисно');
    DATA.summary.forEach((line) => rows.push([line]));
    rows.push([]);
    section(`Лист: 1.1 (${DATA.professions.date})`);
    rows.push(DATA.professions.headers, ...DATA.professions.rows);
    rows.push([]);
    section('Лист: 1.1.1');
    DATA.channels.groups.forEach((group) => {
      rows.push([group.title], group.headers, ...group.rows, []);
    });
    rows.push([DATA.channels.notesTitle], ...DATA.channels.notes, []);
    section('Лист: 1.1.2');
    rows.push(DATA.top15.totalsHeaders, ...DATA.top15.totals, []);
    rows.push(DATA.top15.baseHeaders, ...DATA.top15.baseRows, []);
    DATA.top15.top.forEach((table) => {
      rows.push([table.base], ...table.rows, []);
    });
    section('Лист: 1.2');
    rows.push(DATA.markets.headers, ...DATA.markets.rows);
    return csv(rows);
  }

  function bindDownloads() {
    const exportData = JSON.parse(JSON.stringify(DATA, (key, value) =>
      typeof value === 'string' ? renameText(value) : value));
    ['#downloadJson', '#downloadJsonBottom'].forEach((selector) => {
      $(selector).addEventListener('click', () => download('workdocustdev-data.json', JSON.stringify(exportData, null, 2), 'application/json;charset=utf-8', false));
    });
    $('#downloadCsv').addEventListener('click', () => download('workdocustdev-all-data.csv', allCsv(), 'text/csv;charset=utf-8', true));
    $('#professionCsv').addEventListener('click', () => download('professions-1.1.csv', csv([DATA.professions.headers, ...DATA.professions.rows]), 'text/csv;charset=utf-8', true));
    $('#marketCsv').addEventListener('click', () => download('markets-1.2.csv', csv([DATA.markets.headers, ...DATA.markets.rows]), 'text/csv;charset=utf-8', true));
  }

  /* ── Interactions ─────────────────────────────── */

  function bindUI() {
    const header = $('#siteHeader');
    const progress = $('#scrollProgress');
    const menuToggle = $('#menuToggle');
    const nav = $('#nav');

    const onScroll = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 24);
      const height = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.transform = `scaleX(${height > 0 ? window.scrollY / height : 0})`;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    menuToggle.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      menuToggle.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', (event) => {
      if (event.target.tagName === 'A') nav.classList.remove('is-open');
    });
    const closeMenu = () => {
      nav.classList.remove('is-open');
      menuToggle.setAttribute('aria-expanded', 'false');
    };
    document.addEventListener('click', (event) => {
      if (!nav.classList.contains('is-open')) return;
      if (nav.contains(event.target) || menuToggle.contains(event.target)) return;
      closeMenu();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) closeMenu();
    });

    const search = $('#professionSearch');
    search.addEventListener('input', () => {
      professionState.query = text(search.value).toLowerCase();
      professionState.page = 1;
      renderProfessionTable();
    });

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -5% 0px' });
    $$('[data-reveal], .chart, .source-layout').forEach((element) => observer.observe(element));

    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        $$('#nav a').forEach((link) => link.classList.toggle('is-active', link.getAttribute('href') === `#${entry.target.id}`));
      });
    }, { rootMargin: '-40% 0px -50% 0px' });
    $$('main section[id]').forEach((section) => sectionObserver.observe(section));
  }

  /* ── Boot ─────────────────────────────────────── */

  renderHero();
  renderStats();
  renderGoals();
  renderChannels();
  initMap();
  renderSources();
  renderTop15();
  renderProfessionChart();
  renderProfessionTable();
  renderMarkets();
  renderSummary();
  bindDownloads();
  bindUI();
})();
