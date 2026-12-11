const btn = (act, text, id = '', cls = '') =>
  `<button data-act="${act}" data-id="${id}" class="${cls}">${text}</button>`;
const table = (head, rows) =>
  `<div class="scroll"><table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${head[i]}">${c}</td>`).join('')}</tr>`).join('') || '<tr><td>No records yet.</td></tr>'}</table></div>`;
const card = (title, body) => `<div class="card"><h2>${title}</h2>${body}</div>`;

function heatmap() {
  const counts = {};
  db.checkins.forEach((c) => {
    const d = new Date(c.at),
      k = d.getDay() + '-' + d.getHours();
    counts[k] = (counts[k] || 0) + 1;
  });
  const max = Math.max(1, ...Object.values(counts));
  const hours = [...Array(17)].map((_, i) => i + 6);
  const heat =
    '<span></span>' +
    hours.map((h) => `<span>${h}</span>`).join('') +
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      .map(
        (n, d) =>
          `<span>${n}</span>` +
          hours
            .map(
              (h) =>
                `<i title="${counts[d + '-' + h] || 0} check-ins" style="background:rgb(194 65 12 / ${0.07 + ((counts[d + '-' + h] || 0) / max) * 0.93})"></i>`,
            )
            .join(''),
      )
      .join('');
  return heat;
}

function charts() {
  const revenue = monthly()
    .reverse()
    .map(([m, income]) => [new Date(m + '-01').toLocaleString('en', { month: 'short' }), income]);
  const visits = [...Array(7)].map((_, i) => [
    day(i - 6).slice(5),
    db.checkins.filter((c) => iso(new Date(c.at)) === day(i - 6)).length,
  ]);
  return `<div class="cards wide">${bars('Revenue, last 6 months', revenue, peso)}${bars('Visits, last 7 days', visits, String)}</div>`;
}

function dashboard() {
  const stats = [
    ['Active members', db.members.filter(active).length],
    [
      'Revenue this month',
      peso(
        db.payments
          .filter((p) => p.date.startsWith(day(0).slice(0, 7)))
          .reduce((s, p) => s + p.amount, 0),
      ),
    ],
    ['Check-ins today', db.checkins.filter((c) => iso(new Date(c.at)) === day(0)).length],
    ['Equipment issues', db.equipment.filter((e) => e.status !== 'Working').length],
  ];
  const names = (list) => list.map((m) => `${esc(m.name)} (${m.expires})`).join('<br>') || 'None';
  const recent = Date.now() - 14 * 864e5;
  return `<div class="cards">${stats.map(([k, v]) => `<div class="card">${k}<b class="big">${v}</b></div>`).join('')}</div>
  ${charts()}
  ${card('Peak hours', `<div class="scroll"><div class="heat">${heatmap()}</div></div>`)}
  <div class="cards">${card('Expiring within 7 days', names(db.members.filter((m) => state(m) === 'Expiring soon')))}${card('At risk: no visit in 14 days', names(db.members.filter((m) => active(m) && !db.checkins.some((c) => c.member === m.id && c.at > recent))))}</div>`;
}

function crud(key) {
  const show = (x, [k, , type]) =>
    schema[type]
      ? esc(find(type, x[k]).name)
      : k === 'price' || k === 'amount'
        ? peso(x[k])
        : esc(x[k]);
  const extra = key === 'members';
  const badge = (m) => `<span class="badge ${active(m) ? 'good' : 'warn'}">${state(m)}</span>`;
  const first = (x) =>
    extra
      ? btn('profile', 'View', x.id) + btn('renew', 'Renew', x.id)
      : key === 'products'
        ? btn('sell', 'Sell', x.id)
        : '';
  return table(
    [...schema[key].map((f) => f[1]), ...(extra ? ['Expires', 'Status'] : []), 'Actions'],
    db[key].map((x) => [
      ...schema[key].map((f) => show(x, f)),
      ...(extra ? [x.expires || '-', badge(x)] : []),
      first(x) + btn('edit', 'Edit', `${key}:${x.id}`) + btn('remove', 'Delete', `${key}:${x.id}`),
    ]),
  );
}

const payments = () =>
  table(
    ['Date', 'Customer', 'Item', 'Amount', 'Method', 'Receipt'],
    [...db.payments]
      .reverse()
      .map((p) => [
        p.date,
        esc(who(p)),
        esc(what(p)),
        peso(p.amount),
        p.method,
        btn('receipt', 'Print', p.id),
      ]),
  );

const attendance = () =>
  table(
    ['Date and time', 'Member'],
    [...db.checkins]
      .sort((a, b) => b.at - a.at)
      .slice(0, 200)
      .map((c) => [new Date(c.at).toLocaleString(), esc(find('members', c.member).name)]),
  );

function monthly() {
  return [...Array(6)].map((_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    const month = iso(d).slice(0, 7);
    const total = (list) =>
      list.filter((x) => x.date.startsWith(month)).reduce((n, x) => n + x.amount, 0);
    const income = total(db.payments);
    const cost = total(db.expenses);
    return [month, income, cost, income - cost];
  });
}
const reports = () =>
  table(
    ['Month', 'Income', 'Expenses', 'Profit'],
    monthly().map(([m, ...n]) => [m, ...n.map(peso)]),
  );

const views = { dashboard, payments, attendance, reports };
['members', 'plans', 'trainers', 'classes', 'equipment', 'products', 'expenses'].forEach(
  (k) => (views[k] = () => crud(k)),
);

function bars(title, data, format) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return card(
    title,
    `<div class="bars">${data.map(([label, v]) => `<div><small>${format(v)}</small><i style="height:${(v / max) * 130}px"></i><small>${label}</small></div>`).join('')}</div>`,
  );
}
function toast(text) {
  const box = Object.assign(document.createElement('div'), {
    className: 'toast',
    textContent: text,
  });
  box.setAttribute('role', 'status');
  document.body.append(box);
  setTimeout(() => box.remove(), 2500);
}

const icons = {
  dashboard: 'M3 3h8v8H3zM13 3h8v5h-8zM13 12h8v9h-8zM3 15h8v6H3z',
  checkin: 'M4 12l5 5L20 6',
  members: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c0-8 16-8 16 0',
  payments: 'M3 6h18v12H3zM3 10h18',
  plans: 'M12 3l3 6 6 1-4 4 1 7-6-3-6 3 1-7-4-4 6-1z',
  trainers: 'M9 5a3 3 0 100 6 3 3 0 000-6zM3 20c0-7 12-7 12 0M17 8v6M14 11h6',
  classes: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
  equipment: 'M3 9v6M7 6v12M17 6v12M21 9v6M7 12h10',
  attendance: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l4 2',
  products: 'M5 8h14l-1 13H6zM9 8a3 3 0 016 0',
  expenses: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  reports: 'M4 20V10M10 20V4M16 20v-7M3 20h18',
  backup: 'M12 4v11M7 10l5 5 5-5M4 20h16',
};
document
  .querySelectorAll('#nav a')
  .forEach((a) =>
    a.insertAdjacentHTML(
      'afterbegin',
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[a.hash.slice(1)]}"/></svg>`,
    ),
  );

function draw() {
  const hash = location.hash.slice(1);
  const page = document.querySelector(`[data-page="${hash}"]`) ? hash : 'dashboard';
  document.querySelectorAll('.page').forEach((s) => (s.hidden = s.dataset.page !== page));
  document
    .querySelectorAll('#nav a')
    .forEach((a) => a.classList.toggle('on', a.hash === '#' + page));
  if (views[page]) $('#view-' + page).innerHTML = views[page]();
  $('#names').innerHTML = db.members.map((m) => `<option value="${esc(m.name)}">`).join('');
  document.querySelectorAll('input[type=search]').forEach((i) => (i.value = ''));
}

function session(on) {
  try {
    sessionStorage.setItem('gym-in', on ? '1' : '');
  } catch {}
  $('#login').hidden = on;
  $('#app').hidden = !on;
}