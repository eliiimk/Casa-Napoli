(function () {
  'use strict';

  var CFG = window.CASA_CONFIG;
  var MENU = window.CASA_MENU;
  if (!CFG || !MENU) return;

  var cart = {};
  var prices = {};
  var acceptingOrders = true;
  var activeOrderCat = 'pizza';
  var isOrderMode = false;

  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function eur(amount) {
    return Number(amount || 0).toFixed(2).replace('.', ',') + ' €';
  }

  function parisNow() {
    var parts = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: CFG.timezone,
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false
    }).formatToParts(new Date()).forEach(function (part) {
      parts[part.type] = part.value;
    });

    var dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return {
      d: dayMap[parts.weekday],
      m: (Number(parts.hour) % 24) * 60 + Number(parts.minute)
    };
  }

  function todayStr() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: CFG.timezone }).format(new Date());
  }

  function isOpenNow() {
    var now = parisNow();
    var todayWindows = CFG.hours[now.d] || [];
    var prevWindows = CFG.hours[(now.d + 6) % 7] || [];
    var i;

    for (i = 0; i < todayWindows.length; i++) {
      if (now.m >= todayWindows[i][0] && now.m < todayWindows[i][1]) return true;
    }
    for (i = 0; i < prevWindows.length; i++) {
      if (prevWindows[i][1] > 1440 && now.m < prevWindows[i][1] - 1440) return true;
    }
    return false;
  }

  function updateStatusPill() {
    var el = document.getElementById('status');
    if (!el) return;
    var now = Date.now();
    if (now < CFG.openTimestampUtc) {
      var diff = Math.floor((CFG.openTimestampUtc - now) / 60000);
      var d = Math.floor(diff / 1440);
      var h = Math.floor((diff % 1440) / 60);
      var m = diff % 60;
      el.textContent = 'Ouverture vendredi à 14h, dans ' + d + ' j ' + h + ' h ' + m + ' min';
    } else {
      el.textContent = isOpenNow() ? 'Ouvert maintenant' : 'Fermé pour le moment';
    }
  }

  function highlightTodayRow() {
    var todayDay = String(parisNow().d);
    document.querySelectorAll('tr[data-d]').forEach(function (row) {
      if (row.dataset.d.split(',').indexOf(todayDay) > -1) {
        row.className = 'today';
      }
    });
  }

  // Construction de la carte
  function renderMenu() {
    var tabsEl = document.getElementById('tabs');
    var listsEl = document.getElementById('lists');
    if (!tabsEl || !listsEl) return;

    function showCategory(catId) {
      MENU.order.forEach(function (id) {
        var list = document.getElementById('l-' + id);
        if (list) list.hidden = id !== catId;
      });
      tabsEl.querySelectorAll('button').forEach(function (btn) {
        btn.setAttribute('aria-selected', btn.dataset.id === catId ? 'true' : 'false');
      });
    }

    MENU.order.forEach(function (catId) {
      var cat = MENU.categories[catId];
      if (!cat) return;

      var tab = document.createElement('button');
      tab.type = 'button';
      tab.textContent = cat.label;
      tab.setAttribute('role', 'tab');
      tab.dataset.id = cat.id;
      tabsEl.appendChild(tab);

      var ul = document.createElement('ul');
      ul.id = 'l-' + cat.id;

      cat.items.forEach(function (item) {
        var li = document.createElement('li');
        var row = document.createElement('div');
        row.className = 'r';

        var nameEl = document.createElement('span');
        nameEl.className = 'n';
        nameEl.textContent = item.name;

        var dotsEl = document.createElement('span');
        dotsEl.className = 'dt';

        var priceEl = document.createElement('span');
        priceEl.className = 'p';
        priceEl.textContent = eur(item.price);

        row.appendChild(nameEl);
        row.appendChild(dotsEl);
        row.appendChild(priceEl);

        var descEl = document.createElement('p');
        descEl.textContent = item.desc;

        li.appendChild(row);
        li.appendChild(descEl);
        ul.appendChild(li);
      });

      listsEl.appendChild(ul);
    });

    tabsEl.addEventListener('click', function (event) {
      var btn = event.target.closest('button');
      if (btn && btn.dataset.id) showCategory(btn.dataset.id);
    });

    showCategory('pizza');
  }

  // Créneaux horaires selon la date choisie
  function getTimeSlots(dateStr) {
    if (!dateStr || dateStr < CFG.firstOrderDate) return [];
    var parts = dateStr.split('-');
    var day = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))).getUTCDay();
    var windows = CFG.hours[day] || [];
    var now = parisNow();
    var today = todayStr();
    var out = [];

    windows.forEach(function (win) {
      var start = win[0];
      var end = win[1] - 30;
      if (dateStr === CFG.firstOrderDate) start = Math.max(start, 840);
      for (var t = start; t <= end; t += CFG.slotStepMinutes) {
        if (dateStr === today && t < now.m + CFG.minLeadMinutes) continue;
        out.push(pad(Math.floor(t / 60) % 24) + ':' + pad(t % 60));
      }
    });

    return out;
  }

  function wireDateAndTime(form) {
    var dateInput = form.elements.date;
    var timeSelect = form.elements.heure;
    var minDate = todayStr() < CFG.firstOrderDate ? CFG.firstOrderDate : todayStr();

    dateInput.min = minDate;
    dateInput.value = minDate;

    function fillSlots() {
      var list = getTimeSlots(dateInput.value);
      timeSelect.textContent = '';
      if (!list.length) {
        var emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.textContent = 'Fermé ce jour-là';
        timeSelect.appendChild(emptyOpt);
        return;
      }
      list.forEach(function (slot) {
        var opt = document.createElement('option');
        opt.value = slot;
        opt.textContent = slot;
        timeSelect.appendChild(opt);
      });
    }

    dateInput.addEventListener('change', fillSlots);
    fillSlots();
  }

  // Panier à emporter
  function getCartTotal() {
    var total = 0;
    Object.keys(cart).forEach(function (itemId) {
      if (cart[itemId] > 0) total += cart[itemId] * prices[itemId];
    });
    return total;
  }

  function getCartCount() {
    var count = 0;
    Object.keys(cart).forEach(function (itemId) {
      count += cart[itemId] || 0;
    });
    return count;
  }

  function getCartItemsPayload() {
    var list = [];
    Object.keys(cart).forEach(function (itemId) {
      if (cart[itemId] > 0) {
        list.push({ id: itemId, qty: cart[itemId] });
      }
    });
    return list;
  }

  function getCategoryCount(catId) {
    var cat = MENU.categories[catId];
    if (!cat) return 0;
    return cat.items.reduce(function (sum, item) {
      return sum + (cart[item.id] || 0);
    }, 0);
  }

  function updateOrderCategoryBadges() {
    var tabsEl = document.getElementById('order-cats');
    if (!tabsEl) return;
    tabsEl.querySelectorAll('button').forEach(function (btn) {
      var catId = btn.dataset.cat;
      var cat = MENU.categories[catId];
      var count = getCategoryCount(catId);
      btn.textContent = cat ? cat.label : catId;
      if (count > 0) {
        var badge = document.createElement('span');
        badge.className = 'cat-badge';
        badge.textContent = String(count);
        btn.appendChild(badge);
      }
      btn.setAttribute('aria-selected', catId === activeOrderCat ? 'true' : 'false');
    });
  }

  function updateCartSummaryList() {
    var itemsEl = document.getElementById('cart-items');
    var clearBtn = document.getElementById('btn-clear-cart');
    if (!itemsEl) return;
    itemsEl.textContent = '';

    var lines = [];
    MENU.order.forEach(function (catId) {
      var cat = MENU.categories[catId];
      if (!cat || !cat.orderable) return;
      cat.items.forEach(function (item) {
        var qty = cart[item.id] || 0;
        if (qty > 0) {
          lines.push({ label: cat.label + ' ' + item.name, qty: qty, total: qty * item.price });
        }
      });
    });

    if (clearBtn) clearBtn.hidden = lines.length === 0;

    if (!lines.length) {
      var empty = document.createElement('p');
      empty.className = 'cart-empty';
      empty.textContent = 'Ajoutez un ou plusieurs plats ci-dessus pour composer votre commande.';
      itemsEl.appendChild(empty);
      return;
    }

    lines.forEach(function (entry) {
      var row = document.createElement('div');
      row.className = 'cart-line';

      var left = document.createElement('span');
      left.className = 'cart-line-name';
      var q = document.createElement('span');
      q.className = 'cart-line-qty';
      q.textContent = entry.qty + '×';
      left.appendChild(q);
      left.append(' ' + entry.label);

      var right = document.createElement('span');
      right.className = 'cart-line-price';
      right.textContent = eur(entry.total);

      row.appendChild(left);
      row.appendChild(right);
      itemsEl.appendChild(row);
    });
  }

  function updateMiniCart() {
    var bar = document.getElementById('mini-cart');
    if (!bar) return;
    var count = getCartCount();
    if (!isOrderMode || count === 0) {
      bar.hidden = true;
      return;
    }
    var summary = document.getElementById('cart-summary-step');
    if (summary) {
      var rect = summary.getBoundingClientRect();
      if (rect.top < window.innerHeight - 60 && rect.bottom > 0) {
        bar.hidden = true;
        return;
      }
    }
    bar.hidden = false;
    var countEl = document.getElementById('mini-cart-count');
    var totEl = document.getElementById('mini-cart-total');
    if (countEl) countEl.textContent = count + (count > 1 ? ' articles' : ' article');
    if (totEl) totEl.textContent = eur(getCartTotal());
  }

  function updateCartDisplays() {
    var total = getCartTotal();
    var count = getCartCount();
    var totalEl = document.getElementById('tot');
    if (totalEl) totalEl.textContent = eur(total);

    var ordTab = document.querySelector('#mode button[data-m="o"]');
    if (ordTab) {
      ordTab.textContent = count > 0
        ? 'Commander à emporter (' + count + ')'
        : 'Commander à emporter';
    }

    var submitBtn = document.getElementById('ford-submit');
    if (submitBtn && !submitBtn.disabled) {
      submitBtn.textContent = count > 0
        ? 'Envoyer la commande · ' + eur(total)
        : 'Envoyer la commande';
    }

    updateOrderCategoryBadges();
    updateCartSummaryList();
    updateMiniCart();
  }

  function resetCart() {
    Object.keys(cart).forEach(function (itemId) {
      cart[itemId] = 0;
      var out = document.getElementById('q-' + itemId);
      if (out) out.textContent = '0';
      var card = document.getElementById('oi-' + itemId);
      if (card) card.classList.remove('is-selected');
    });
    updateCartDisplays();
  }

  function showOrderCategory(catId) {
    activeOrderCat = catId;
    var container = document.getElementById('ol');
    if (container) {
      container.querySelectorAll('.order-cat-list').forEach(function (list) {
        list.hidden = list.dataset.cat !== catId;
      });
    }
    updateOrderCategoryBadges();
  }

  function renderOrderMenu() {
    var tabsEl = document.getElementById('order-cats');
    var container = document.getElementById('ol');
    if (!container) return;
    container.textContent = '';
    if (tabsEl) tabsEl.textContent = '';

    var orderableCats = MENU.order.filter(function (id) {
      return MENU.categories[id] && MENU.categories[id].orderable;
    });

    if (orderableCats.length && orderableCats.indexOf(activeOrderCat) === -1) {
      activeOrderCat = orderableCats[0];
    }

    orderableCats.forEach(function (catId) {
      var cat = MENU.categories[catId];

      if (tabsEl) {
        var tabBtn = document.createElement('button');
        tabBtn.type = 'button';
        tabBtn.setAttribute('role', 'tab');
        tabBtn.dataset.cat = cat.id;
        tabBtn.textContent = cat.label;
        tabsEl.appendChild(tabBtn);
      }

      var list = document.createElement('div');
      list.className = 'order-cat-list';
      list.dataset.cat = cat.id;
      list.hidden = cat.id !== activeOrderCat;

      cat.items.forEach(function (item) {
        prices[item.id] = item.price;

        var row = document.createElement('div');
        row.className = 'oi';
        row.id = 'oi-' + item.id;

        var main = document.createElement('div');
        main.className = 'oi-main';

        var titleRow = document.createElement('div');
        titleRow.className = 'oi-title';
        var nameEl = document.createElement('span');
        nameEl.className = 'oi-name';
        nameEl.textContent = item.name;
        var priceEl = document.createElement('span');
        priceEl.className = 'oi-price';
        priceEl.textContent = eur(item.price);
        titleRow.appendChild(nameEl);
        titleRow.appendChild(priceEl);
        main.appendChild(titleRow);

        if (item.desc) {
          var descEl = document.createElement('p');
          descEl.className = 'oi-desc';
          descEl.textContent = item.desc;
          main.appendChild(descEl);
        }

        var qtyWrap = document.createElement('span');
        qtyWrap.className = 'q';

        var minusBtn = document.createElement('button');
        minusBtn.type = 'button';
        minusBtn.dataset.id = item.id;
        minusBtn.dataset.delta = '-1';
        minusBtn.setAttribute('aria-label', 'Retirer ' + item.name);
        minusBtn.textContent = '−';

        var out = document.createElement('output');
        out.id = 'q-' + item.id;
        out.textContent = '0';

        var plusBtn = document.createElement('button');
        plusBtn.type = 'button';
        plusBtn.dataset.id = item.id;
        plusBtn.dataset.delta = '1';
        plusBtn.setAttribute('aria-label', 'Ajouter ' + item.name);
        plusBtn.textContent = '+';

        qtyWrap.appendChild(minusBtn);
        qtyWrap.appendChild(out);
        qtyWrap.appendChild(plusBtn);

        row.appendChild(main);
        row.appendChild(qtyWrap);
        list.appendChild(row);
      });

      container.appendChild(list);
    });

    if (tabsEl) {
      tabsEl.addEventListener('click', function (event) {
        var btn = event.target.closest('button');
        if (btn && btn.dataset.cat) showOrderCategory(btn.dataset.cat);
      });
    }

    container.addEventListener('click', function (event) {
      var btn = event.target.closest('button');
      if (!btn || !btn.dataset.id) return;
      var itemId = btn.dataset.id;
      var nextQty = Math.max(0, Math.min(30, (cart[itemId] || 0) + Number(btn.dataset.delta)));
      cart[itemId] = nextQty;
      var out = document.getElementById('q-' + itemId);
      if (out) out.textContent = String(nextQty);
      var card = document.getElementById('oi-' + itemId);
      if (card) card.classList.toggle('is-selected', nextQty > 0);
      updateCartDisplays();
    });

    var clearBtn = document.getElementById('btn-clear-cart');
    if (clearBtn) {
      clearBtn.addEventListener('click', resetCart);
    }

    var miniGo = document.getElementById('mini-cart-go');
    if (miniGo) {
      miniGo.addEventListener('click', function () {
        var target = document.getElementById('cart-summary-step');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    window.addEventListener('scroll', updateMiniCart, { passive: true });
    updateCartDisplays();
  }

  // Affichage des retours (confirmation ou erreur)
  function buildTrackUrl(id, token) {
    return '/suivi?id=' + encodeURIComponent(id) + '&k=' + encodeURIComponent(token);
  }

  function showSuccess(form, data, heading, lines) {
    var box = form.querySelector('.st');
    box.textContent = '';

    var card = document.createElement('div');
    card.className = 'feedback ok';

    var title = document.createElement('div');
    title.className = 'feedback-title';
    title.textContent = heading;
    card.appendChild(title);

    if (data && data.ref) {
      var badge = document.createElement('div');
      badge.className = 'feedback-ref';
      badge.textContent = 'Référence : ' + data.ref;
      card.appendChild(badge);
    }

    var info = document.createElement('p');
    info.style.margin = '4px 0 8px';
    info.textContent = data && data.type === 'order'
      ? 'Suivez la préparation de votre commande en direct ci-dessous pour savoir dès qu’elle est prête.'
      : 'Votre demande a bien été transmise au restaurant. Suivez sa confirmation en direct ci-dessous.';
    card.appendChild(info);

    var pre = document.createElement('pre');
    pre.textContent = lines.join('\n');
    card.appendChild(pre);

    var actions = document.createElement('div');
    actions.className = 'feedback-actions';

    if (data && data.id && data.trackToken) {
      var trackUrl = buildTrackUrl(data.id, data.trackToken);
      var trackLink = document.createElement('a');
      trackLink.className = 'btn-link primary';
      trackLink.href = trackUrl;
      trackLink.textContent = data.type === 'order' ? '📍 Suivre ma commande en direct' : '📍 Suivre ma réservation';
      actions.appendChild(trackLink);

      try {
        localStorage.setItem('casa_napoli_last_track', JSON.stringify({
          id: data.id,
          token: data.trackToken,
          ref: data.ref,
          type: data.type
        }));
      } catch (_) {}
    }

    var callLink = document.createElement('a');
    callLink.className = 'btn-link';
    callLink.href = 'tel:' + CFG.phoneHref;
    callLink.textContent = 'Appeler le ' + CFG.phoneDisplay;
    actions.appendChild(callLink);

    card.appendChild(actions);
    box.appendChild(card);
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function showError(form, message, summaryLines) {
    var box = form.querySelector('.st');
    box.textContent = '';

    var card = document.createElement('div');
    card.className = 'feedback err';

    var title = document.createElement('div');
    title.className = 'feedback-title';
    title.textContent = 'Envoi impossible pour le moment';
    card.appendChild(title);

    var info = document.createElement('p');
    info.style.margin = '4px 0 8px';
    info.textContent = message || 'Une erreur technique est survenue. Vous pouvez nous appeler directement.';
    card.appendChild(info);

    var actions = document.createElement('div');
    actions.className = 'feedback-actions';

    var callLink = document.createElement('a');
    callLink.className = 'btn-link';
    callLink.href = 'tel:' + CFG.phoneHref;
    callLink.textContent = 'Appeler le ' + CFG.phoneDisplay;
    actions.appendChild(callLink);

    if (summaryLines && summaryLines.length) {
      var pre = document.createElement('pre');
      pre.textContent = summaryLines.join('\n');
      card.appendChild(pre);

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn-secondary';
      copyBtn.textContent = 'Copier le récapitulatif';
      copyBtn.addEventListener('click', function () {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(summaryLines.join('\n')).then(function () {
            copyBtn.textContent = 'Copié !';
          });
        }
      });
      actions.appendChild(copyBtn);
    }

    card.appendChild(actions);
    box.appendChild(card);
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function submitToApi(form, payload, successTitle, summaryLines, onSuccess) {
    var btn = form.querySelector('.go');
    var originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Envoi en cours…';

    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) {
            throw new Error(data.message || 'Impossible d’enregistrer votre demande.');
          }
          return data;
        });
      })
      .then(function (data) {
        showSuccess(form, data, successTitle, summaryLines);
        if (typeof onSuccess === 'function') onSuccess(data);
      })
      .catch(function (err) {
        showError(form, err.message, summaryLines);
      })
      .finally(function () {
        btn.disabled = !acceptingOrders;
        btn.textContent = originalText;
        updateCartDisplays();
      });
  }

  function checkPublicSettings() {
    fetch('/api/settings')
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data) return;
        acceptingOrders = data.acceptingOrders !== false;
        var banner = document.getElementById('pause-banner');
        var buttons = document.querySelectorAll('#commande .go');
        if (!acceptingOrders) {
          if (banner) {
            banner.hidden = false;
            var msgEl = document.getElementById('pause-message');
            if (msgEl) {
              msgEl.textContent = (data.pauseMessage || 'Commandes en ligne momentanément en pause.') +
                ' Appelez-nous au ' + CFG.phoneDisplay + '.';
            }
          }
          buttons.forEach(function (b) { b.disabled = true; });
        }
      })
      .catch(function () {
        // Silencieux : ne pas bloquer l'affichage du site si hors-ligne
      });
  }

  function initForms() {
    var fr = document.getElementById('fres');
    var fo = document.getElementById('ford');
    if (!fr || !fo) return;

    wireDateAndTime(fr);
    wireDateAndTime(fo);
    renderOrderMenu();

    fr.addEventListener('submit', function (event) {
      event.preventDefault();
      var v = fr.elements;
      if (!v.heure.value) {
        showError(fr, 'Le restaurant est fermé sur le créneau choisi. Merci de sélectionner une autre date.', []);
        return;
      }

      var summary = [
        'Demande de réservation',
        'Nom : ' + v.nom.value.trim(),
        'Téléphone : ' + v.tel.value.trim(),
        'Date : ' + v.date.value.split('-').reverse().join('/') + ' à ' + v.heure.value,
        'Personnes : ' + v.n.value
      ];
      if (v.note.value.trim()) summary.push('Remarque : ' + v.note.value.trim());

      submitToApi(
        fr,
        {
          type: 'resa',
          nom: v.nom.value.trim(),
          tel: v.tel.value.trim(),
          date: v.date.value,
          heure: v.heure.value,
          personnes: Number(v.n.value),
          note: v.note.value.trim()
        },
        'Réservation enregistrée !',
        summary,
        function () {
          v.note.value = '';
        }
      );
    });

    fo.addEventListener('submit', function (event) {
      event.preventDefault();
      var v = fo.elements;
      if (!v.heure.value) {
        showError(fo, 'Le restaurant est fermé sur le créneau choisi. Merci de sélectionner une autre date.', []);
        return;
      }

      var itemsPayload = getCartItemsPayload();
      if (!itemsPayload.length) {
        showError(fo, 'Ajoutez au moins un plat à votre commande avant d’envoyer.', []);
        return;
      }
      if (!fo.reportValidity()) return;

      var lines = [];
      MENU.order.forEach(function (catId) {
        var cat = MENU.categories[catId];
        if (!cat || !cat.orderable) return;
        cat.items.forEach(function (item) {
          var q = cart[item.id] || 0;
          if (q > 0) {
            lines.push(q + ' x ' + cat.label + ' ' + item.name + ' (' + eur(q * item.price) + ')');
          }
        });
      });

      var summary = lines.concat([
        'Total : ' + eur(getCartTotal()) + ' (paiement à la caisse)',
        'Nom : ' + v.nom.value.trim(),
        'Téléphone : ' + v.tel.value.trim(),
        'Retrait : ' + v.date.value.split('-').reverse().join('/') + ' à ' + v.heure.value
      ]);
      if (v.note.value.trim()) summary.push('Remarque : ' + v.note.value.trim());

      submitToApi(
        fo,
        {
          type: 'order',
          nom: v.nom.value.trim(),
          tel: v.tel.value.trim(),
          date: v.date.value,
          heure: v.heure.value,
          note: v.note.value.trim(),
          items: itemsPayload
        },
        'Commande enregistrée !',
        summary,
        function () {
          resetCart();
          v.note.value = '';
        }
      );
    });

    var modeEl = document.getElementById('mode');
    if (modeEl) {
      modeEl.addEventListener('click', function (event) {
        var btn = event.target.closest('button');
        if (!btn) return;
        var isResa = btn.dataset.m === 'r';
        isOrderMode = !isResa;
        fr.hidden = !isResa;
        fo.hidden = isResa;
        modeEl.querySelectorAll('button').forEach(function (x) {
          x.setAttribute('aria-selected', x === btn ? 'true' : 'false');
        });
        updateMiniCart();
      });
    }
  }

  // Initialisation
  try {
    updateStatusPill();
    setInterval(updateStatusPill, 30000);
    highlightTodayRow();
  } catch (_) {}

  function showLastTrackBanner() {
    var banner = document.getElementById('last-track-banner');
    var link = document.getElementById('last-track-link');
    if (!banner || !link) return;
    try {
      var saved = JSON.parse(localStorage.getItem('casa_napoli_last_track') || 'null');
      if (saved && saved.id && saved.token && saved.status !== 'done' && saved.status !== 'cancelled' && saved.type !== 'event31') {
        banner.hidden = false;
        link.href = buildTrackUrl(saved.id, saved.token);
        link.textContent = (saved.type === 'order' ? '📍 Suivre ma commande ' : '📍 Suivre ma réservation ') + (saved.ref || '');
      }
    } catch (_) {}
  }

  renderMenu();
  initForms();
  showLastTrackBanner();
  checkPublicSettings();
})();
