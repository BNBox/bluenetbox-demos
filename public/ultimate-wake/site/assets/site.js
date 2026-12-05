// Ultimate Wake site script: prices (display only), header, price cards, booking widget.
// Prices are for display; the booking server must recalculate them. Source: ultimate-wake.com/book-now (Nov 2026).
const UW = {
  PHONE: '971522028011',
  RATES: {
    peak: {30: 400, 60: 650, 90: 975, 120: 1300, 180: 1750},
    off:  {30: 380, 60: 600, 90: 900, 120: 1200, 180: 1600},
  },
  LABEL: {30: '30 min', 60: '1 hour', 90: '1.5 hours', 120: '2 hours', 180: '3 hours'},
  OPEN: 360, CLOSE: 1080, NOON: 720,
  // Peak = Sat/Sun all day, or a weekday start before noon.
  // ponytail: by start time only; a weekday session straddling noon is priced by its start.
  isPeak: (d, m) => [0, 6].includes(d.getDay()) || m < 720,
  quote(d, m, mins) {
    const peak = UW.isPeak(d, m);
    return {peak, price: UW.RATES[peak ? 'peak' : 'off'][mins], fits: m + mins <= UW.CLOSE};
  },
  clock: m => `${(Math.floor(m / 60) + 11) % 12 + 1}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''} ${m < 720 ? 'AM' : 'PM'}`,
  hhmm: m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
  mins: s => +s.slice(0, 2) * 60 + +s.slice(3, 5),
  suggest: n => [30, 60, 90, 120, 180].find(m => m >= n * 30) || 180,
  iso: d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
  wa: text => `https://wa.me/${UW.PHONE}?text=${encodeURIComponent(text)}`,
  fmt: n => n.toLocaleString('en'),
};

(() => {
  const tue = new Date(2026, 10, 17), sat = new Date(2026, 10, 21);
  console.assert(UW.quote(tue, 780, 60).price === 600, 'weekday afternoon non-peak');
  console.assert(UW.quote(tue, 540, 60).price === 650, 'weekday morning peak');
  console.assert(UW.quote(sat, 900, 180).price === 1750, 'weekend peak');
  console.assert(UW.quote(tue, 1020, 120).fits === false, 'ends by 6 PM');
  console.assert(UW.clock(750) === '12:30 PM' && UW.hhmm(390) === '06:30' && UW.mins('16:30') === 990, 'clock');
})();

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// Header: solid once scrolled (home hero only; inner pages start solid).
const nav = $('.nav');
if (nav && !nav.classList.contains('always')) {
  const solid = () => nav.classList.toggle('solid', scrollY > 40);
  addEventListener('scroll', solid, {passive: true}); solid();
}
// Header slides away while scrolling down and returns on scroll up (CSS only moves it when motion is welcome).
if (nav) {
  let last = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (Math.abs(y - last) < 8) return;
    nav.classList.toggle('away', y > last && y > 320 && !$('.menu[open]', nav));
    last = y;
  }, {passive: true});
}
const MOTION = matchMedia('(prefers-reduced-motion: no-preference)');

// Rate tables
$$('[data-rates]').forEach(tb => {
  tb.innerHTML = Object.keys(UW.LABEL).map(m => `<tr><th scope="row">${UW.LABEL[m]}</th><td><b>${UW.fmt(UW.RATES.off[m])}</b></td><td><b>${UW.fmt(UW.RATES.peak[m])}</b></td><td>${Math.min(6, m / 30)}</td></tr>`).join('');
});

// Price cards with weekday / weekend switch
const cardsEl = $('#cards');
if (cardsEl) {
  const book = cardsEl.dataset.book;
  let peak = false;
  const draw = () => {
    const set = UW.RATES[peak ? 'peak' : 'off'];
    cardsEl.innerHTML = Object.keys(UW.LABEL).map(m => {
      const n = Math.min(6, m / 30);
      return `<a class="card" href="${book}?mins=${m}"><span class="dur">${UW.LABEL[m]}</span><span class="amt"><small>AED</small>${UW.fmt(set[m])}</span><span class="fit">Suits ${n === 1 ? '1 rider' : `up to ${n} riders`}</span><span class="go">Book this</span></a>`;
    }).join('');
    $('#sw-off').setAttribute('aria-pressed', !peak); $('#sw-peak').setAttribute('aria-pressed', peak);
  };
  // New prices drop in one card after another
  const swap = p => { peak = p; draw(); if (MOTION.matches) [...cardsEl.children].forEach((c, i) => c.animate([{opacity: 0, translate: '0 18px'}, {opacity: 1, translate: '0 0'}], {duration: 450, delay: i * 55, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards'})); };
  $('#sw-off').onclick = () => swap(false);
  $('#sw-peak').onclick = () => swap(true);
  draw();
}

// Booking widget
const f = $('#booker');
if (f) {
  const API = document.documentElement.dataset.api || '';   // set at build time; empty = hand off to the current booking page
  const FALLBACK = f.dataset.fallback;
  const t = new Date(), tomorrow = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
  f.date.min = UW.iso(t); f.date.value = UW.iso(tomorrow);
  const q = new URLSearchParams(location.search);
  const pick = (name, v) => { const el = f.querySelector(`[name=${name}][value="${v}"]`); if (el) el.checked = true; };
  if (q.get('mins')) pick('mins', q.get('mins'));
  if (q.get('place')) pick('place', q.get('place'));
  if (q.get('ride')) pick('ride', q.get('ride'));

  const slotsEl = $('#slots'), msg = $('#b-msg'), go = $('#b-go'), details = $('#b-details');
  const val = n => { const el = f.elements[n]; return el ? el.value : ''; };
  const label = n => { const el = f.querySelector(`[name=${n}]:checked`); return el ? el.dataset.label || el.value : ''; };
  let busy = false;


  async function loadSlots() {
    if (!API) return;
    slotsEl.innerHTML = '<p class="empty">Checking the boats…</p>';
    try {
      const r = await fetch(`${API}/slots?` + new URLSearchParams({date: val('date'), mins: f.querySelector('[name=mins]:checked').value, place: f.querySelector('[name=place]:checked').value}));
      if (!r.ok) throw new Error(r.status);
      const {slots = []} = await r.json();
      slotsEl.innerHTML = slots.length ? slots.map(s => `<label><input type="radio" name="start" value="${s.start}"><span>${UW.clock(UW.mins(s.start))}</span></label>`).join('')
        : '<p class="empty">No boat is free for that length on this day. Try another day or a shorter session.</p>';
    } catch (e) {
      slotsEl.innerHTML = `<p class="empty">We couldn't load live availability. <a class="link" href="${FALLBACK}">Book on our booking page</a>.</p>`;
    }
    render();
  }

  function render() {
    const riders = +val('riders') || 2;
    const mins = +f.querySelector('[name=mins]:checked').value;
    const date = new Date((val('date') || UW.iso(tomorrow)) + 'T00:00');
    const startEl = f.querySelector('[name=start]:checked');
    const start = startEl ? UW.mins(startEl.value) : null;
    const day = date.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'});
    $('#b-riders').textContent = riders;

    if (start === null) {
      const lo = UW.quote(date, 780, mins), hi = UW.quote(date, 540, mins);
      $('#b-rate').textContent = API ? 'Pick a start time' : lo.price === hi.price ? 'Peak rate (weekend)' : 'Non-peak to peak';
      $('#b-price').textContent = lo.price === hi.price ? UW.fmt(hi.price) : `${UW.fmt(lo.price)}–${UW.fmt(hi.price)}`;
      $('#b-each').textContent = 'Per boat, for up to 6 riders';
    } else {
      const qt = UW.quote(date, start, mins);
      $('#b-rate').textContent = qt.peak ? 'Peak rate' : 'Non-peak rate';
      $('#b-price').textContent = UW.fmt(qt.price);
      $('#b-each').textContent = riders > 1 ? `About AED ${Math.ceil(qt.price / riders)} each for ${riders} riders` : 'The whole boat to yourself';
      msg.textContent = !qt.fits ? 'Sessions finish by 6 PM. Pick an earlier start or a shorter session.'
        : mins < riders * 30 ? `Tip: ${riders} riders usually book ${UW.LABEL[UW.suggest(riders)]} (about 30 min each).` : '';
    }
    $('#b-summary').innerHTML = [label('ride'), label('place'), start === null ? day : `${day}, ${UW.clock(start)}`, UW.LABEL[mins], `${riders} rider${riders > 1 ? 's' : ''}`].map(x => `<li>${x}</li>`).join('');

    if (API) {
      details.hidden = start === null;
      go.textContent = start === null ? 'Choose a start time' : 'Continue to payment';
      go.disabled = start === null || busy;
    } else {
      go.textContent = 'Continue to booking';
      go.disabled = false;
    }
  }

  f.addEventListener('input', e => {
    if (e.target.name === 'riders') pick('mins', UW.suggest(+e.target.value));
    if (API && ['date', 'mins', 'place'].includes(e.target.name)) loadSlots();
    render();
  });

  f.addEventListener('submit', async e => {
    e.preventDefault();
    const start = f.querySelector('[name=start]:checked');
    const mins = f.querySelector('[name=mins]:checked').value;
    if (!API) { location.href = FALLBACK; return; }   // ponytail: no deep link; Amelia's page has its own selectors
    if (!f.reportValidity() || !start) return;
    busy = true; render(); msg.textContent = 'Holding your slot…';
    try {
      const body = {ride: f.querySelector('[name=ride]:checked').value, place: f.querySelector('[name=place]:checked').value, date: val('date'), start: start.value, mins: +mins, riders: +val('riders'), name: val('name'), email: val('email'), phone: val('phone'), notes: val('notes')};
      const r = await fetch(`${API}/book`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.checkoutUrl) throw new Error(data.error || 'That slot was just taken. Please pick another time.');
      location.href = data.checkoutUrl;   // Stripe Checkout
    } catch (err) {
      msg.textContent = err.message; busy = false; loadSlots();
    }
  });

  loadSlots(); render();
}
