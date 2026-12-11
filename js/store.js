const KEY = 'gym-membership';
const $ = (s) => document.querySelector(s);
const iso = (d) => d.toLocaleDateString('en-CA');
const day = (n) => iso(new Date(Date.now() + n * 864e5));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const peso = (n) => '₱' + Number(n).toLocaleString();
const uid = () => Math.random().toString(36).slice(2, 9);

const schema = {
  products: [
    ['name', 'Product'],
    ['price', 'Price', 'number'],
    ['stock', 'Stock', 'number'],
  ],
  expenses: [
    ['name', 'Description'],
    ['amount', 'Amount', 'number'],
    ['date', 'Date', 'date'],
  ],
  members: [
    ['name', 'Name'],
    ['phone', 'Phone'],
    ['plan', 'Plan', 'plans'],
    ['email', 'Email', 'email'],
    ['emergency', 'Emergency contact'],
  ],
  plans: [
    ['name', 'Name'],
    ['price', 'Price', 'number'],
    ['days', 'Days', 'number'],
    ['perks', 'Perks'],
  ],
  trainers: [
    ['name', 'Name'],
    ['specialty', 'Specialty'],
    ['phone', 'Phone'],
  ],
  classes: [
    ['name', 'Class'],
    ['trainer', 'Trainer', 'trainers'],
    ['day', 'Day', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']],
    ['time', 'Time', 'time'],
  ],
  equipment: [
    ['name', 'Equipment'],
    ['qty', 'Quantity', 'number'],
    ['status', 'Status', ['Working', 'Needs repair', 'Out of order']],
    ['check', 'Next check', 'date'],
  ],
};

function sample() {
  const names = ['Creeper', 'Enderman', 'Steve', 'Alex', 'Skeleton', 'Zombie'];
  const left = [25, 4, 60, -3, 18, 2];
  const history = [150, 120, 90, 60].map((ago, i) => ({
    id: 'h' + i,
    member: 'm' + i,
    plan: 'p1',
    amount: [3000, 4500, 3800, 5300][i],
    method: 'Cash',
    date: day(-ago),
  }));
  return {
    products: [
      { id: 'g0', name: 'Bottled water', price: 25, stock: 40 },
      { id: 'g1', name: 'Whey sachet', price: 90, stock: 15 },
    ],
    expenses: [{ id: 'x0', name: 'Electricity', amount: 3500, date: day(0) }],
    members: names.map((name, i) => ({
      id: 'm' + i,
      name,
      phone: '0900 000 000' + i,
      plan: 'p' + (i % 3),
      expires: day(left[i]),
    })),
    plans: [
      ['Basic', 800, 30, 'Gym floor'],
      ['Premium', 1500, 30, 'Gym floor and classes'],
      ['VIP', 3000, 30, 'Classes and personal trainer'],
    ].map(([name, price, days, perks], i) => ({ id: 'p' + i, name, price, days, perks })),
    trainers: [{ id: 't0', name: 'Sample Coach', specialty: 'Strength', phone: '0900 000 0100' }],
    classes: [{ id: 'k0', name: 'HIIT', trainer: 't0', day: 'Mon', time: '18:00' }],
    equipment: [
      { id: 'e0', name: 'Treadmill', qty: 4, status: 'Working', check: day(20) },
      { id: 'e1', name: 'Cable machine', qty: 1, status: 'Needs repair', check: day(2) },
    ],
    payments: history.concat(
      names.map((_, i) => ({
        id: 'y' + i,
        member: 'm' + i,
        plan: 'p' + (i % 3),
        amount: [800, 1500, 3000][i % 3],
        method: 'Cash',
        date: day(left[i] - 30),
      })),
    ),
    checkins: [...Array(90)].map((_, i) => {
      const d = new Date(Date.now() - (1 + (i % 12)) * 864e5);
      d.setHours([6, 7, 12, 17, 18, 18, 19, 20][(i * 5) % 8]);
      return { member: 'm' + (i % 4), at: d.getTime() };
    }),
  };
}

let db;
try {
  db = JSON.parse(localStorage.getItem(KEY)) || sample();
} catch {
  db = sample();
}
db = { ...sample(), ...db };
const who = (p) => (p.member ? find('members', p.member).name : 'Walk-in');
const what = (p) => p.item || find('plans', p.plan).name;
const save = () => {
  localStorage.setItem(KEY, JSON.stringify(db));
  draw();
};
const find = (list, id) => db[list].find((x) => x.id === id) || { name: '(removed)' };
const active = (m) => m.expires >= day(0);
function state(member) {
  if (!member.expires) return 'No payment yet';
  if (!active(member)) return 'Expired';
  return member.expires <= day(7) ? 'Expiring soon' : 'Active';
}