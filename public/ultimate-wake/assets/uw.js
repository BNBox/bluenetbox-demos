// Shared facts + booking logic for all three approaches. One source of truth so the pages can't drift.
// Prices and peak hours: ultimate-wake.com/book-now (live site, confirmed by JM 27 Nov 2026). AED per boat.
const UW = {
  PHONE: '971522028011',
  RATES: {
    peak: {30: 400, 60: 650, 90: 975, 120: 1300, 180: 1750},
    off:  {30: 380, 60: 600, 90: 900, 120: 1200, 180: 1600},
  },
  LABEL: {30: '30 min', 60: '1 hour', 90: '1.5 hours', 120: '2 hours', 180: '3 hours'},
  OPEN: 360, CLOSE: 1080, NOON: 720,
  // Peak = Sat/Sun all day, or a weekday start before noon.
  // ponytail: decided by start time only; a weekday session straddling noon is confirmed by the crew.
  isPeak: (d, m) => [0, 6].includes(d.getDay()) || m < 720,
  quote(d, m, mins) {
    const peak = UW.isPeak(d, m);
    return {peak, price: UW.RATES[peak ? 'peak' : 'off'][mins], fits: m + mins <= UW.CLOSE};
  },
  clock: m => `${(Math.floor(m / 60) + 11) % 12 + 1}${m % 60 ? ':30' : ''} ${m < 720 ? 'AM' : 'PM'}`,
  // 30 min per rider is the guidance on both existing sites.
  suggest: riders => [30, 60, 90, 120, 180].find(m => m >= riders * 30) || 180,
  iso: d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
  wa: text => `https://wa.me/${UW.PHONE}?text=${encodeURIComponent(text)}`,
  fmt: n => n.toLocaleString('en'),

  // Fill a <tbody> with the full rate list.
  rows(tbody, perHead = true) {
    tbody.innerHTML = Object.keys(UW.LABEL).map(m => `<tr><th scope="row">${UW.LABEL[m]}</th><td>${UW.fmt(UW.RATES.off[m])}</td><td>${UW.fmt(UW.RATES.peak[m])}</td>${perHead ? `<td>${Math.ceil(UW.RATES.off[m] / 6)}</td>` : ''}</tr>`).join('');
  },

  // Wire a booking form. Form fields (all optional except mins): ride, place, date, start, mins, riders.
  // out: element refs, any may be missing: price, each, rate, summary, note, wa, riders.
  bind(f, out, {autoDuration = false} = {}) {
    const $ = k => out[k];
    if (f.start && !f.start.options.length) {
      for (let m = UW.OPEN; m < UW.CLOSE; m += 30) f.start.add(new Option(UW.clock(m), m));
      f.start.value = 960;
    }
    const t = new Date(), tomorrow = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
    if (f.date) { f.date.min = UW.iso(t); f.date.value ||= UW.iso(tomorrow); }
    const val = n => f.elements[n] ? f.elements[n].value : '';
    const render = e => {
      const riders = +val('riders') || 2;
      if (autoDuration && e && e.target.name === 'riders') {
        const s = f.querySelector(`[name=mins][value="${UW.suggest(riders)}"]`); if (s) s.checked = true;
      }
      const date = new Date((val('date') || UW.iso(tomorrow)) + 'T00:00');
      const start = +val('start') || 960, mins = +val('mins') || 60;
      const q = UW.quote(date, start, mins);
      const day = date.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'});
      if ($('riders')) $('riders').textContent = riders;
      if ($('rate')) $('rate').textContent = q.peak ? 'Peak rate' : 'Non-peak rate';
      if ($('price')) $('price').textContent = UW.fmt(q.price);
      if ($('each')) $('each').textContent = riders > 1 ? `About AED ${Math.ceil(q.price / riders)} each for ${riders} riders` : 'The whole boat to yourself';
      const bits = [val('ride'), val('place'), `${day}, ${UW.clock(start)}`, UW.LABEL[mins]].filter(Boolean);
      if ($('summary')) $('summary').innerHTML = bits.map(b => `<li>${b}</li>`).join('');
      if ($('note')) $('note').textContent = !q.fits ? 'Sessions finish by 6 PM. Pick an earlier start or a shorter session.'
        : mins < riders * 30 ? `Tip: ${riders} riders usually want ${UW.LABEL[UW.suggest(riders)]} (about 30 min each).` : '';
      if ($('wa')) $('wa').href = UW.wa(`Hi Ultimate Wake! I'd like to book:\n${bits.join('\n')}\n${riders} rider${riders > 1 ? 's' : ''}\nWebsite quote: AED ${q.price} (${q.peak ? 'peak' : 'non-peak'})`);
    };
    f.addEventListener('input', render);
    f.addEventListener('submit', e => e.preventDefault());
    render();
  },
};

// Self-check: fails loudly in the console if pricing breaks.
(() => {
  const tue = new Date(2026, 10, 17), sat = new Date(2026, 10, 21);
  console.assert(UW.quote(tue, 780, 60).price === 600, 'weekday afternoon non-peak');
  console.assert(UW.quote(tue, 540, 60).price === 650, 'weekday morning peak');
  console.assert(UW.quote(sat, 900, 180).price === 1750, 'weekend peak');
  console.assert(UW.quote(tue, 1020, 120).fits === false, 'ends by 6 PM');
  console.assert(UW.suggest(4) === 120 && UW.suggest(3) === 90 && UW.suggest(6) === 180, 'duration suggestion');
  console.assert(UW.clock(750) === '12:30 PM' && UW.clock(360) === '6 AM', 'clock');
})();
