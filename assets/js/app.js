// Mobile menu
(function () {
  var root = document.querySelector('[data-menu-root]') || document.body;
  var burger = document.querySelector('.burger'), menu = document.getElementById('menu');
  if (!burger || !menu) return;
  burger.addEventListener('click', function () { root.classList.toggle('menu-open'); });
  menu.addEventListener('click', function (e) { if (e.target.tagName === 'A') root.classList.remove('menu-open'); });
})();

// Hero slider
(function () {
  var slider = document.querySelector('.slider');
  if (!slider) return;
  var slides = slider.querySelectorAll('.slide'), dots = slider.querySelectorAll('.sl-dots button');
  if (slides.length < 2) return;
  var cur = 0, timer = null, DELAY = 6500;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function go(n) {
    slides[cur].classList.remove('active'); slides[cur].setAttribute('aria-hidden', 'true');
    if (dots[cur]) dots[cur].classList.remove('on');
    cur = (n + slides.length) % slides.length;
    slides[cur].classList.add('active'); slides[cur].setAttribute('aria-hidden', 'false');
    if (dots[cur]) dots[cur].classList.add('on');
    // lazy images: make sure the next one is loading
    var nx = slides[(cur + 1) % slides.length].querySelector('img');
    if (nx) nx.loading = 'eager';
  }
  function play() { if (reduce) return; stop(); timer = setInterval(function () { go(cur + 1); }, DELAY); }
  function stop() { if (timer) clearInterval(timer); timer = null; }
  slider.querySelector('.next').addEventListener('click', function () { go(cur + 1); play(); });
  slider.querySelector('.prev').addEventListener('click', function () { go(cur - 1); play(); });
  dots.forEach(function (d, i) { d.addEventListener('click', function () { go(i); play(); }); });
  slider.addEventListener('mouseenter', stop);
  slider.addEventListener('mouseleave', play);
  // swipe
  var x0 = null;
  slider.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  slider.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) { go(cur + (dx < 0 ? 1 : -1)); play(); }
    x0 = null;
  });
  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : play(); });
  play();
})();

// Calculators: logic mirrors inc/calc.php (keep both in sync)
(function () {
  var D = window.CALC;
  if (!D) return;
  var C = D.cfg;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var byId = function (rows, id) { id = +id; for (var i = 0; i < rows.length; i++) if (rows[i].id === id) return rows[i]; return null; };
  var usd = function (n) { return (n < 0 ? '−$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US').replace(/,/g, ' '); };
  var azn = function (n) { return Math.round(n).toLocaleString('en-US').replace(/,/g, ' ') + ' ₼'; };
  var esc = function (s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; };

  // ---------- Shipping ----------
  var form = $('#shipForm');
  var last = null;

  function priceTier(list, price) {
    list = list || [];
    for (var i = 0; i < list.length; i++) if (price >= list[i].from && price < list[i].to + 0.01) return list[i];
    return null;
  }

  function calcShipping(inp) {
    var a = byId(D.auctions, inp.auction), loc = byId(D.locations, inp.location), t = byId(D.types, inp.type);
    if (!a || !loc) return null;
    var p = byId(D.ports, loc.port_id);
    if (!p) return null;
    var price = Math.max(0, +inp.price || 0);
    var lines = [], ft;
    if (price > 0) {
      if ((ft = priceTier(a.buyer, price))) lines.push([a.name + ' alıcı haqqı', Math.round(ft.fixed + price * ft.pct / 100)]);
      if ((ft = priceTier(a.bid, price)) && (ft.fixed || ft.pct)) lines.push([a.name + ' internet təklif haqqı', Math.round(ft.fixed + price * ft.pct / 100)]);
      if (a.fee_percent > 0) lines.push([a.name + ' əlavə haqq (' + a.fee_percent + '%)', Math.round(price * a.fee_percent / 100)]);
    }
    if (a.fee_fixed > 0) lines.push([a.name + ' sabit haqlar (gate, sənəd)', a.fee_fixed]);
    lines.push(['Quru daşıma: ' + loc.city + ', ' + loc.state + ' → ' + p.name, loc.land_price]);
    lines.push(['Okean daşıması: ' + p.name + ' → Poti', p.ocean_price]);
    lines.push(['Poti → Bakı', C.poti_baku]);
    if (t && t.surcharge !== 0) lines.push(['Nəqliyyat növü: ' + t.name, t.surcharge]);
    if (C.insurance_percent > 0) lines.push(['Sığorta (' + C.insurance_percent + '%)', Math.round(price * C.insurance_percent / 100)]);
    if (C.service_fee > 0) lines.push(['Xidmət haqqı', C.service_fee]);
    var ship = lines.reduce(function (s, l) { return s + l[1]; }, 0);
    return { lines: lines, price: price, shipping_total: ship, total: price + ship, transport: loc.land_price + p.ocean_price + C.poti_baku };
  }

  function readShip() {
    var f = new FormData(form);
    return { auction: f.get('auction'), price: f.get('price'), type: f.get('type'), location: f.get('location') };
  }

  function renderShip() {
    var r = calcShipping(readShip());
    last = r;
    var box = $('#shipResult');
    $('.empty', box).hidden = !!r;
    $('.filled', box).hidden = !r;
    $('#lockOk').hidden = true;
    $('#lockForm').hidden = false;
    if (!r) return;
    var a = byId(D.auctions, readShip().auction);
    $('#shipLines').innerHTML = r.lines.map(function (l) {
      return '<li><span>' + esc(l[0]) + '</span><b>' + usd(l[1]) + '</b></li>';
    }).join('') +
      (r.price > 0 ? '' : '<li class="note"><span>Hərrac alıcı haqqını görmək üçün maşının qiymətini yazın</span></li>') +
      (a && a.checked_at && a.buyer && a.buyer.length ? '<li class="note"><span>' + esc(a.name) + ' haqları ' + esc(a.checked_at.split('-').reverse().join('.')) + ' tarixli rəsmi cədvələ əsasən</span></li>' : '');
    $('#shipTotal').textContent = usd(r.shipping_total);
    $('#grandTotal').textContent = r.price > 0 ? usd(r.total) : '-';
    // feed customs calculator
    var cv = $('#customsForm [name=value]');
    if (cv && r.price > 0 && (!cv.value || cv.dataset.auto === '1')) {
      cv.value = Math.round(r.price + r.transport);
      cv.dataset.auto = '1';
      renderCustoms();
    }
  }

  if (form) {
    form.addEventListener('input', renderShip);
    form.addEventListener('change', renderShip);

    // location search filter
    var search = $('#locSearch'), sel = $('#locSelect');
    search.addEventListener('input', function () {
      var q = search.value.trim().toLowerCase(), first = null;
      sel.querySelectorAll('optgroup').forEach(function (g) {
        var any = false;
        g.querySelectorAll('option').forEach(function (o) {
          var hit = !q || o.textContent.toLowerCase().indexOf(q) !== -1;
          o.hidden = !hit; o.disabled = !hit;
          if (hit) { any = true; if (!first) first = o; }
        });
        g.hidden = !any;
      });
      if (q && first) { sel.value = first.value; renderShip(); }
    });

    // lock the price
    $('#lockForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!last) return;
      var btn = $('button', this), lf = new FormData(this), inp = readShip();
      Object.keys(inp).forEach(function (k) { lf.append(k, inp[k] || ''); });
      btn.disabled = true; btn.textContent = 'Göndərilir...';
      fetch('api/quote.php', { method: 'POST', body: lf })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.error || 'Xəta');
          var url = location.origin + location.pathname.replace(/[^/]*$/, '') + 'quote.php?c=' + res.code;
          var msg = 'Salam! Qiymət təsdiq kodum: ' + res.code + ' (' + usd(res.shipping_total) + ' daşınma). ' + url;
          $('#lockForm').hidden = true;
          var ok = $('#lockOk');
          ok.innerHTML = '<p>✅ Qiymət sabitləndi! Kodunuz: <b class="code">' + esc(res.code) + '</b></p>' +
            '<p>Bu qiymət <b>' + esc(res.valid_until) + '</b> tarixinə qədər qüvvədədir.</p>' +
            '<div class="lock-actions"><a class="btn btn-outline" href="quote.php?c=' + encodeURIComponent(res.code) + '" target="_blank">Təsdiqi aç</a>' +
            (window.WA ? '<a class="btn btn-wa" target="_blank" rel="noopener" href="https://wa.me/' + window.WA + '?text=' + encodeURIComponent(msg) + '">WhatsApp-a göndər</a>' : '') + '</div>';
          ok.hidden = false;
        })
        .catch(function (e) { alert(e.message); })
        .then(function () { btn.disabled = false; btn.textContent = 'Qiyməti sabitlə'; });
    });
  }

  // ---------- Customs ----------
  var cf = $('#customsForm');
  function tierFor(list, cc) { list = list || []; for (var i = 0; i < list.length; i++) if (cc >= list[i].from && cc <= list[i].to) return list[i]; return null; }

  function calcCustoms(valueUsd, cc, year, fuel) {
    var age = Math.max(0, C.year - year), valueAzn = valueUsd * C.usd_azn, duty = 0, excise = 0;
    var dt = tierFor(D.tiers[age <= C.new_car_max_age ? 'duty_new' : 'duty_used'], cc);
    if (dt) duty = dt.base * C.eur_azn + cc * dt.per_cc * C.eur_azn;
    var et = tierFor(D.tiers.excise, cc);
    if (et) excise = et.base + Math.max(0, cc - Math.max(0, et.from - 1)) * et.per_cc;
    if (age > C.old_car_age && C.old_car_excise_extra > 0) excise *= 1 + C.old_car_excise_extra / 100;
    if (fuel === 'hybrid' && C.hybrid_discount > 0) { duty *= 1 - C.hybrid_discount / 100; excise *= 1 - C.hybrid_discount / 100; }
    var vat = (valueAzn + duty + excise) * C.vat_percent / 100;
    if (fuel === 'electric' && C.ev_exempt) { duty = 0; excise = 0; vat = 0; }
    var r = { duty: Math.round(duty), excise: Math.round(excise), vat: Math.round(vat), fixed: Math.round(C.customs_fixed_fee) };
    r.total = r.duty + r.excise + r.vat + r.fixed;
    return r;
  }

  function renderCustoms() {
    var f = new FormData(cf);
    var v = +f.get('value') || 0, cc = +f.get('cc') || 0;
    var r = (v > 0 && cc > 0) ? calcCustoms(v, cc, +f.get('year'), f.get('fuel')) : { duty: 0, excise: 0, vat: 0, fixed: 0, total: 0 };
    $('#cDuty').textContent = azn(r.duty);
    $('#cExcise').textContent = azn(r.excise);
    $('#cVat').textContent = azn(r.vat);
    $('#cFixed').textContent = azn(r.fixed);
    $('#cFixedRow').hidden = !r.fixed;
    $('#cTotal').textContent = azn(r.total);
  }

  if (cf) {
    cf.addEventListener('input', function (e) { if (e.target.name === 'value') e.target.dataset.auto = '0'; renderCustoms(); });
    cf.addEventListener('change', renderCustoms);
  }
})();

// Popup banner: opens after a delay, stays closed for N days once dismissed
(function () {
  var pop = document.querySelector('.ad-pop');
  if (!pop) return;
  var key = 'adpop_' + pop.dataset.id, days = Math.max(0, +pop.dataset.days || 0);
  try { var t = +localStorage.getItem(key); if (t && Date.now() - t < days * 864e5) return; } catch (e) {}
  function close() {
    pop.hidden = true;
    try { localStorage.setItem(key, String(Date.now())); } catch (e) {}
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  setTimeout(function () {
    pop.hidden = false;
    document.addEventListener('keydown', onKey);
  }, Math.max(0, +pop.dataset.delay || 0) * 1000);
  pop.addEventListener('click', function (e) { if (e.target === pop || e.target.closest('.ad-pop-x')) close(); });
  pop.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { setTimeout(close, 50); }); });
})();
