(async () => {
  /* The events live in their own project, so they can be updated without touching the site. */
  const EVENTS = 'https://raw.githubusercontent.com/petvicRec/vandaag-events/main/events.json';
  const CITIES = {
    'amsterdam': 'Amsterdam', 'rotterdam': 'Rotterdam', 'den-haag': 'The Hague', 'utrecht': 'Utrecht',
    'groningen': 'Groningen', 'eindhoven': 'Eindhoven', 'maastricht': 'Maastricht',
  };
  const KINDS = {
    music: 'Music', stage: 'On stage', art: 'Art and film', market: 'Markets', outdoors: 'Outdoors',
    kids: 'With kids', night: 'Night out', talks: 'Meet and learn',
  };
  const $ = id => document.getElementById(id);

  let data;
  try {
    const response = await fetch(EVENTS);
    if (!response.ok) throw new Error(response.status);
    data = await response.json();
  } catch {
    $('date').textContent = 'No events loaded';
    $('summary').textContent = 'The event list could not be read. Reload the page to try again.';
    return;
  }

  /* ---------- Dates, always as plain YYYY-MM-DD strings ---------- */
  const format = (iso, options) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });
  const days = [];
  for (let t = Date.parse(data.first + 'T12:00:00Z'); t <= Date.parse(data.last + 'T12:00:00Z'); t += 864e5)
    days.push(new Date(t).toISOString().slice(0, 10));
  const now = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map(p => [p.type, p.value]));
  const today = `${now.year}-${now.month}-${now.day}`;
  const minutes = now.hour * 60 + +now.minute;

  /* ---------- State, kept in the address so a day can be shared ---------- */
  const state = { city: 'amsterdam', day: days.includes(today) ? today : today < days[0] ? days[0] : days.at(-1), kind: null, free: false };
  function readHash() {
    const [city, day] = location.hash.slice(1).split('/');
    if (CITIES[city]) state.city = city;
    if (days.includes(day)) state.day = day;
  }
  readHash();

  const isOn = (e, city, day) => e.city === city && e.start <= day && day <= e.end && !(e.closed || []).includes(day);
  const fits = e => (!state.free || e.price === 0) && (!state.kind || e.cat === state.kind);
  const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

  /* ---------- Controls ---------- */
  const press = (parent, label, action) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.onclick = action;
    parent.append(b);
    return b;
  };
  const cityButtons = Object.entries(CITIES).map(([id, name]) => [id, press($('cities'), name, () => update({ city: id }))]);
  const freeButton = press($('filters'), 'Only free', () => update({ free: !state.free }));
  freeButton.id = 'only-free';
  const kindButtons = [[null, 'Everything'], ...Object.entries(KINDS)]
    .map(([id, name]) => [id, press($('filters'), name, () => update({ kind: id }))]);

  const dayButtons = days.map((day, i) => {
    const b = press($('days'), '', () => { if (!canal.dragged()) update({ day }); });
    b.innerHTML = `<span>${day === today ? 'Today' : format(day, { weekday: 'short' })}<b>${+day.slice(8)}</b></span>`;
    b.onkeydown = e => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step || !days[i + step]) return;
      e.preventDefault();
      update({ day: days[i + step] });
      dayButtons[i + step].focus({ preventScroll: true });
    };
    return b;
  });

  const canal = Canal({ hero: $('hero'), canvas: $('canal'), street: $('street'), strip: $('days'), buttons: dayButtons });

  /* ---------- List ---------- */
  const node = (tag, props = {}, ...children) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...children.filter(c => c != null && c !== ''));
    return n;
  };
  const euro = n => '€' + (Number.isInteger(n) ? n : n.toFixed(2));
  const timeOf = e => (e.timeBy && e.timeBy[state.day]) || e.time;
  const startsAt = e => { const m = /^(?:\w+ )?(\d\d):(\d\d)/.exec(timeOf(e)); return m ? m[1] * 60 + +m[2] : 1440; };

  function row(e) {
    const single = e.start === e.end;
    const past = single && state.day === today && startsAt(e) + 60 < minutes;
    const left = (Date.parse(e.end) - Date.parse(state.day)) / 864e5;
    const flag = past ? 'Already started. ' : single ? '' : left === 0 ? 'Last day. ' : '';
    const until = single || left === 0 ? '' : ` until ${format(e.end, { day: 'numeric', month: 'long' })}`;
    const price = e.price === 0 ? 'Free' : e.price == null ? 'See price' : 'from ' + euro(e.price);
    return node('a', { className: 'row' + (e.price === 0 ? ' free' : '') + (past ? ' past' : ''), href: e.url, target: '_blank', rel: 'noopener' },
      node('time', {}, timeOf(e)),
      node('div', {}, node('strong', {}, e.title),
        node('small', {}, e.venue + (until ? ',' + until : '')),
        flag || e.note ? node('small', {}, flag && node('em', {}, flag), e.note || '') : null),
      node('span', { className: 'price' }, node('i', { className: 'win' }), price));
  }

  function drawList() {
    const all = data.events.filter(e => isOn(e, state.city, state.day));
    const shown = all.filter(fits).sort((a, b) => startsAt(a) - startsAt(b));
    const once = shown.filter(e => e.start === e.end), running = shown.filter(e => e.start !== e.end);
    const name = format(state.day, { weekday: 'long' });
    const free = all.filter(e => e.price === 0).length;

    $('date').textContent = format(state.day, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
    $('summary').textContent = all.length
      ? `${count(all.length, 'thing')} to do in ${CITIES[state.city]}, ${free || 'none'} of them free`
      : `Nothing listed in ${CITIES[state.city]}`;
    if (today > data.last) $('summary').textContent += `. This list ended on ${format(data.last, { day: 'numeric', month: 'long' })} and needs an update.`;

    const list = $('list');
    list.replaceChildren();
    if (once.length) list.append(node('section', { className: 'today' }, node('h2', {}, `Only this ${name}`), ...once.map(row)));
    if (running.length) list.append(node('section', {}, node('h2', {}, 'On for longer'), ...running.map(row)));
    if (!shown.length) {
      const p = node('p', { className: 'empty' });
      if (all.length) {
        p.append(`Nothing matches this filter on ${name}. `);
        press(p, `Show all ${all.length}`, () => update({ kind: null, free: false }));
      } else {
        const [other, n] = Object.keys(CITIES).map(c => [c, data.events.filter(e => isOn(e, c, state.day)).length]).sort((a, b) => b[1] - a[1])[0];
        p.append(`We have nothing for ${CITIES[state.city]} on this day. `);
        press(p, `See ${n} in ${CITIES[other]}`, () => update({ city: other }));
      }
      list.append(p);
    }
  }

  function update(change = {}, instant = false) {
    const newCity = change.city && change.city !== state.city;
    Object.assign(state, change);
    history.replaceState(null, '', `#${state.city}/${state.day}`);
    cityButtons.forEach(([id, b]) => b.setAttribute('aria-pressed', id === state.city));
    kindButtons.forEach(([id, b]) => b.setAttribute('aria-pressed', id === state.kind));
    freeButton.setAttribute('aria-pressed', state.free);
    const houses = days.map((day, i) => {
      const all = data.events.filter(e => isOn(e, state.city, day)), lit = all.filter(fits);
      dayButtons[i].setAttribute('aria-pressed', day === state.day);
      dayButtons[i].setAttribute('aria-label',
        `${format(day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${count(all.length, 'event')}, ${all.filter(e => e.price === 0).length} free`);
      return { total: all.length, free: lit.filter(e => e.price === 0).length, paid: lit.filter(e => e.price !== 0).length };
    });
    canal.show({ city: state.city, houses, selected: days.indexOf(state.day), relight: newCity || instant, instant });
    if (newCity || instant) cityButtons.find(([id]) => id === state.city)[1].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    document.title = `${CITIES[state.city]}, ${format(state.day, { day: 'numeric', month: 'long' })}: Vandaag`;
    drawList();
  }

  addEventListener('hashchange', () => { readHash(); update(); });
  $('checked').textContent = `Listings checked on ${format(data.checked, { day: 'numeric', month: 'long', year: 'numeric' })}, covering ${format(data.first, { day: 'numeric', month: 'long' })} to ${format(data.last, { day: 'numeric', month: 'long' })}.`;
  update({}, true);
})();
