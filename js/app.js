function ask(title, fields, values, done) {
  const input = ([k, text, type = 'text']) => {
    const options = Array.isArray(type)
      ? type.map((v) => ({ id: v, name: v }))
      : schema[type] && db[type];
    return `<label>${text}${options ? `<select name="${k}" required>${options.map((o) => `<option value="${o.id}" ${o.id === values[k] ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>` : `<input name="${k}" type="${type}" min="0" value="${esc(values[k])}" required>`}</label>`;
  };
  $('#dialog').innerHTML =
    `<form class="pop"><h2>${title}</h2>${fields.map(input).join('')}<button class="primary">Save</button><button type="button" data-act="close">Cancel</button></form>`;
  $('#dialog form').onsubmit = (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    fields.forEach(([k, , type]) => {
      if (type === 'number') data[k] = Number(data[k]);
    });
    $('#dialog').close();
    done(data);
    toast('Saved');
  };
  if (!$('#dialog').open) $('#dialog').showModal();
}

const actions = {
  filter: (status) =>
    document.querySelectorAll('[data-page="members"] tr + tr').forEach((row) => {
      const cell = row.querySelector('[data-label="Status"]');
      row.hidden = status !== 'All' && cell?.textContent !== status;
    }),
  profile: (id) => {
    const m = find('members', id);
    const paid = db.payments.filter((p) => p.member === id).reverse();
    const visits = db.checkins.filter((c) => c.member === id).sort((a, b) => b.at - a.at);
    $('#dialog').innerHTML = `<div class="avatar">${esc(m.name[0])}</div><h2>${esc(m.name)}</h2>
      <p>${esc(find('plans', m.plan).name)} plan, ${state(m)}<br>Expires: ${m.expires || '-'}<br>${esc(m.phone)} ${esc(m.email)}<br>Emergency: ${esc(m.emergency || '-')}</p>
      <h2>Payments</h2><p>${paid.map((p) => `${p.date}: ${peso(p.amount)} (${p.method})`).join('<br>') || 'None yet'}</p>
      <h2>Visits: ${visits.length}</h2><p>${
        visits
          .slice(0, 5)
          .map((c) => new Date(c.at).toLocaleString())
          .join('<br>') || 'None yet'
      }</p>
      <button data-act="close">Close</button>`;
    $('#dialog').showModal();
  },
  menu: () => $('#nav').classList.toggle('open'),
  sell: (id) => {
    const item = find('products', id);
    if (item.stock < 1) return alert('Out of stock.');
    ask(
      `Sell ${esc(item.name)}`,
      [['method', 'Method', ['Cash', 'GCash', 'Card']]],
      {},
      ({ method }) => {
        item.stock--;
        db.payments.push({ id: uid(), item: item.name, amount: item.price, method, date: day(0) });
        save();
      },
    );
  },
  daypass: () =>
    ask(
      'Walk-in day pass',
      [
        ['name', 'Name'],
        ['amount', 'Amount', 'number'],
        ['method', 'Method', ['Cash', 'GCash', 'Card']],
      ],
      { amount: 100 },
      ({ name, amount, method }) => {
        db.payments.push({ id: uid(), item: `Day pass: ${name}`, amount, method, date: day(0) });
        save();
      },
    ),
  csv: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([['Month,Income,Expenses,Profit', ...monthly()].join('\n')], { type: 'text/csv' }),
    );
    a.download = 'gym-report.csv';
    a.click();
  },
  logout: () => session(false),
  close: () => $('#dialog').close(),
  edit: (ref) => {
    const [key, id] = ref.split(':');
    const old = db[key].find((x) => x.id === id);
    ask(`${old ? 'Edit' : 'Add'} record`, schema[key], old || {}, (data) => {
      if (old) Object.assign(old, data);
      else db[key].push({ id: uid(), ...data });
      save();
      if (!old && key === 'members') actions.renew(db.members.at(-1).id);
    });
  },
  remove: (ref) => {
    const [key, id] = ref.split(':');
    const used =
      (key === 'plans' && db.members.some((m) => m.plan === id)) ||
      (key === 'trainers' && db.classes.some((c) => c.trainer === id));
    if (used) return alert('This record is still in use.');
    $('#dialog').innerHTML =
      `<h2>Delete this record?</h2><p>This cannot be undone.</p><button class="primary" id="yes">Delete</button><button data-act="close">Cancel</button>`;
    $('#yes').onclick = () => {
      db[key] = db[key].filter((x) => x.id !== id);
      $('#dialog').close();
      save();
      toast('Deleted');
    };
    $('#dialog').showModal();
  },
  renew: (id) => {
    const m = find('members', id);
    ask(
      `Payment for ${esc(m.name)}`,
      [
        ['plan', 'Plan', 'plans'],
        ['method', 'Method', ['Cash', 'GCash', 'Card']],
      ],
      m,
      ({ plan, method }) => {
        const p = find('plans', plan);
        const start = active(m) ? new Date(m.expires) : new Date();
        start.setDate(start.getDate() + p.days);
        Object.assign(m, { plan, expires: iso(start) });
        db.payments.push({ id: uid(), member: id, plan, amount: p.price, method, date: day(0) });
        save();
      },
    );
  },
  receipt: (id) => {
    const p = find('payments', id);
    $('#receipt').innerHTML =
      `<h1>N’s Gym</h1><p>Receipt ${p.id}<br>${p.date}<br>${esc(who(p))}<br>${esc(what(p))}: ${peso(p.amount)} (${p.method})</p>`;
    window.print();
  },
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db)]));
    a.download = `gym-membership-${day(0)}.json`;
    a.click();
  },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) actions[b.dataset.act](b.dataset.id);
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'loginForm') return;
  e.preventDefault();
  const { username, password } = e.target;
  const valid = username.value === 'admin' && password.value === 'admin123';
  $('#loginError').hidden = valid;
  if (valid) session(true);
});
document.addEventListener('input', (e) => {
  if (e.target.type === 'search')
    document.querySelectorAll('.page:not([hidden]) tr + tr').forEach((r) => {
      r.hidden = !r.textContent.toLowerCase().includes(e.target.value.toLowerCase());
    });
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'check') return;
  e.preventDefault();
  const name = e.target.who.value.trim().toLowerCase();
  const m = db.members.find((x) => x.name.toLowerCase() === name);
  const ok = m && active(m);
  if (ok && !db.checkins.some((c) => c.member === m.id && iso(new Date(c.at)) === day(0))) {
    db.checkins.push({ member: m.id, at: Date.now() });
    localStorage.setItem(KEY, JSON.stringify(db));
  }
  $('#result').innerHTML =
    `<div class="status ${ok ? 'ok' : 'bad'}">${m ? `${esc(m.name)}: ${state(m)}` : 'Member not found'}</div>`;
  e.target.reset();
});
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'file') return;
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!['members', 'plans', 'payments', 'checkins'].every((k) => Array.isArray(data[k])))
      throw new Error();
    db = { ...sample(), ...data };
    save();
    alert('Backup restored.');
  } catch {
    alert('That file is not a valid backup.');
  }
});
window.onhashchange = () => {
  $('#nav').classList.remove('open');
  draw();
};
draw();
session(sessionStorage.getItem('gym-in') === '1');