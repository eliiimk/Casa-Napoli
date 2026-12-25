(function () {
  'use strict';

  var STORAGE_KEY = 'casa_napoli_admin_pw';
  var SOUND_KEY = 'casa_napoli_admin_sound';
  var REFRESH_MS = 12000;
  var ALARM_INTERVAL_MS = 2200;

  var TABS = [
    ['new', 'À traiter'],
    ['confirmed', 'En préparation'],
    ['ready', 'Prêtes'],
    ['event31', '🎉 31 Déc'],
    ['done', 'Terminées']
  ];

  var FILTERS = [
    ['all', 'Tout'],
    ['order', 'Commandes'],
    ['resa', 'Réservations']
  ];

  var state = {
    pw: localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY) || '',
    tab: 'new',
    filter: 'all',
    orders: [],
    event31: {
      capacity: 70,
      booked: 0,
      remaining: 70,
      menu1Count: 0,
      menu2Count: 0,
      totalRevenue: 0,
      reservations: []
    },
    acceptingOrders: true,
    seenNewIds: null,
    soundEnabled: localStorage.getItem(SOUND_KEY) !== '0',
    wakeLock: null,
    audioCtx: null,
    alarmTimer: null,
    activeOscillators: [],
    loading: false,
    busyIds: {}
  };

  function $(id) {
    return document.getElementById(id);
  }

  function eur(amount) {
    return Number(amount || 0).toFixed(2).replace('.', ',') + ' €';
  }

  function formatDateFr(dateStr) {
    if (!dateStr) return '';
    return dateStr.split('-').reverse().join('/');
  }

  function todayParisStr() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  }

  function normalizePhoneDigits(tel) {
    return String(tel || '').replace(/[^\d+]/g, '');
  }

  function toWhatsAppNumber(tel) {
    var digits = String(tel || '').replace(/\D/g, '');
    if (digits.startsWith('0') && digits.length === 10) {
      return '33' + digits.slice(1);
    }
    if (digits.startsWith('33') && digits.length >= 11) {
      return digits;
    }
    return '';
  }

  function buildTrackUrl(order) {
    if (!order.id || !order.trackToken) return '';
    return window.location.origin + '/suivi?id=' + encodeURIComponent(order.id) +
      '&k=' + encodeURIComponent(order.trackToken);
  }

  function buildConfirmMessage(order) {
    var ref = order.ref ? ' ' + order.ref : '';
    var dateFr = formatDateFr(order.date);
    var trackUrl = buildTrackUrl(order);
    if (order.type === 'event31') {
      return 'Bonjour ' + order.nom + ', Casa Napoli confirme vos places' + ref +
        ' pour la Soirée du 31 Décembre (22h–2h, arrivée ' + order.heure + ') : ' +
        (order.personnes || '?') + ' pers. (' + eur(order.total) + ' sur place).' +
        (trackUrl ? ' Suivi : ' + trackUrl : '') + ' À très vite !';
    }
    if (order.type === 'order') {
      return 'Bonjour ' + order.nom + ', Casa Napoli confirme votre commande' + ref +
        ' pour le ' + dateFr + ' à ' + order.heure + ' (' + eur(order.total) + ' à la caisse).' +
        (trackUrl ? ' Suivi en direct : ' + trackUrl : '') + ' À tout à l’heure !';
    }
    return 'Bonjour ' + order.nom + ', Casa Napoli confirme votre réservation' + ref +
      ' pour ' + (order.personnes || '?') + ' pers. le ' + dateFr + ' à ' + order.heure + '. À bientôt !';
  }

  function buildReadyMessage(order) {
    var ref = order.ref ? ' ' + order.ref : '';
    return 'Bonjour ' + order.nom + ', votre commande' + ref +
      ' chez Casa Napoli est prête ! Vous pouvez venir la récupérer au 71 Av. Paul Vaillant-Couturier (' +
      eur(order.total) + ' à la caisse). À tout de suite !';
  }

  // Alarme continue façon Uber Eats (sonne en boucle jusqu'à confirmation)
  function ensureAudioContext(tryResume) {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!state.audioCtx) state.audioCtx = new AudioCtx();
      if (tryResume && state.audioCtx.state === 'suspended') {
        state.audioCtx.resume().then(function () {
          syncAlarm();
        }).catch(function () {});
      }
      return state.audioCtx;
    } catch (_) {
      return null;
    }
  }

  function isAudioReady() {
    return Boolean(state.audioCtx && state.audioCtx.state === 'running');
  }

  function stopActiveOscillators() {
    state.activeOscillators.forEach(function (osc) {
      try { osc.stop(); } catch (_) {}
      try { osc.disconnect(); } catch (_) {}
    });
    state.activeOscillators = [];
  }

  function playRingCycle() {
    var ctx = ensureAudioContext(false);
    if (!ctx || ctx.state !== 'running') return;
    try {
      var now = ctx.currentTime;
      // Double sonnerie claire et reconnaissable façon tablette restaurant
      [
        { t: 0.00, freq: 988, dur: 0.16 },
        { t: 0.18, freq: 1319, dur: 0.16 },
        { t: 0.42, freq: 988, dur: 0.16 },
        { t: 0.60, freq: 1319, dur: 0.24 }
      ].forEach(function (note) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = note.freq;
        gain.gain.setValueAtTime(0.001, now + note.t);
        gain.gain.exponentialRampToValueAtTime(0.38, now + note.t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + note.t + note.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + note.t);
        osc.stop(now + note.t + note.dur + 0.02);
        state.activeOscillators.push(osc);
        osc.onended = function () {
          state.activeOscillators = state.activeOscillators.filter(function (o) { return o !== osc; });
        };
      });
    } catch (_) {}

    if (navigator.vibrate) {
      try { navigator.vibrate([260, 120, 260]); } catch (_) {}
    }
  }

  function startAlarm() {
    if (state.alarmTimer) return;
    playRingCycle();
    state.alarmTimer = setInterval(function () {
      if ($('app').hidden || !state.soundEnabled) {
        stopAlarm();
        return;
      }
      playRingCycle();
    }, ALARM_INTERVAL_MS);
  }

  function stopAlarm() {
    if (state.alarmTimer) {
      clearInterval(state.alarmTimer);
      state.alarmTimer = null;
    }
    stopActiveOscillators();
    if (navigator.vibrate) {
      try { navigator.vibrate(0); } catch (_) {}
    }
  }

  function syncAlarm() {
    var banner = $('alarm-banner');
    var textEl = $('alarm-text');
    var unlockBtn = $('btn-unlock-audio');
    var appVisible = !$('app').hidden;
    var newCount = state.orders.filter(function (o) { return o.status === 'new'; }).length;

    if (!appVisible || newCount === 0) {
      stopAlarm();
      if (banner) banner.hidden = true;
      return;
    }

    if (banner && textEl) {
      banner.hidden = false;
      textEl.textContent = newCount === 1
        ? '🔔 1 nouvelle demande en attente — cliquez sur Confirmer pour arrêter la sonnerie.'
        : '🔔 ' + newCount + ' nouvelles demandes en attente — confirmez-les pour arrêter la sonnerie.';
    }

    if (!state.soundEnabled) {
      stopAlarm();
      if (unlockBtn) {
        unlockBtn.hidden = false;
        unlockBtn.textContent = '🔔 Réactiver la sonnerie';
      }
      return;
    }

    ensureAudioContext(false);
    if (!isAudioReady()) {
      stopAlarm();
      if (unlockBtn) {
        unlockBtn.hidden = false;
        unlockBtn.textContent = '🔊 Activer la sonnerie';
      }
      return;
    }

    if (unlockBtn) unlockBtn.hidden = true;
    startAlarm();
  }

  function alertNewOrder(order) {
    if ('Notification' in window && Notification.permission === 'granted' && order) {
      try {
        var title = order.type === 'order' ? 'Nouvelle commande ' + (order.ref || '') : 'Nouvelle réservation';
        new Notification(title, {
          body: order.nom + ' · ' + formatDateFr(order.date) + ' à ' + order.heure
        });
      } catch (_) {}
    }
  }

  // Wake Lock pour garder la tablette / le téléphone allumé au comptoir
  function updateWakeButton() {
    var btn = $('btn-wake');
    if (!btn) return;
    if (!('wakeLock' in navigator)) {
      btn.hidden = true;
      return;
    }
    var active = Boolean(state.wakeLock);
    btn.classList.toggle('active', active);
    btn.textContent = active ? '☀ Écran verrouillé actif' : '☀ Garder allumé';
  }

  function toggleWakeLock() {
    if (!('wakeLock' in navigator)) return;
    if (state.wakeLock) {
      state.wakeLock.release().catch(function () {});
      state.wakeLock = null;
      updateWakeButton();
      return;
    }
    navigator.wakeLock.request('screen')
      .then(function (lock) {
        state.wakeLock = lock;
        lock.addEventListener('release', function () {
          state.wakeLock = null;
          updateWakeButton();
        });
        updateWakeButton();
      })
      .catch(function () {
        showBanner('Impossible de garder l’écran allumé sur cet appareil.', 'warn');
      });
  }

  function updateSoundButton() {
    var btn = $('btn-sound');
    if (!btn) return;
    btn.classList.toggle('active', state.soundEnabled);
    btn.textContent = state.soundEnabled ? '🔔 Son activé' : '🔕 Activer le son';
  }

  function updatePauseButton() {
    var btn = $('btn-pause');
    if (!btn) return;
    if (state.acceptingOrders) {
      btn.classList.remove('paused');
      btn.textContent = '⏸ Pause commandes';
    } else {
      btn.classList.add('paused');
      btn.textContent = '▶ Reprendre commandes';
    }
    var pauseBanner = $('pause-banner');
    if (pauseBanner) pauseBanner.hidden = state.acceptingOrders;
  }

  function setLiveStatus(ok, text) {
    var dot = $('live-dot');
    var label = $('live-text');
    if (dot) {
      dot.className = 'dot ' + (ok ? 'ok' : 'err');
    }
    if (label) label.textContent = text;
  }

  function showBanner(msg, kind) {
    var el = $('app-banner');
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.className = 'banner ' + (kind || 'err');
    el.textContent = msg;
    el.hidden = false;
  }

  function api(path, method, body) {
    return fetch(path, {
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'x-admin-password': state.pw
      },
      body: body ? JSON.stringify(body) : undefined
    });
  }

  function savePassword(pw, remember) {
    state.pw = pw;
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (remember) {
      localStorage.setItem(STORAGE_KEY, pw);
    } else {
      sessionStorage.setItem(STORAGE_KEY, pw);
    }
  }

  function clearPassword() {
    state.pw = '';
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  }

  function showLogin(errMsg) {
    $('login').hidden = false;
    $('app').hidden = true;
    $('err').textContent = errMsg || '';
  }

  function showApp() {
    $('login').hidden = true;
    $('app').hidden = false;
  }

  function matchesTab(order, tab) {
    if (tab === 'done') return order.status === 'done' || order.status === 'cancelled';
    return order.status === tab;
  }

  function matchesFilter(order) {
    if (state.filter === 'all') return true;
    return order.type === state.filter;
  }

  function printOrder(order) {
    var box = $('print-ticket');
    if (!box) return;
    box.textContent = '';

    var title = document.createElement('h2');
    title.textContent = 'CASA NAPOLI TRAPPES';
    box.appendChild(title);

    var sub = document.createElement('div');
    sub.className = 'p-sub';
    sub.textContent = (order.type === 'order' ? 'COMMANDE' : 'RÉSERVATION') +
      (order.ref ? ' ' + order.ref : '') +
      '\nPour : ' + formatDateFr(order.date) + ' à ' + order.heure;
    box.appendChild(sub);

    var client = document.createElement('div');
    client.textContent = 'Client : ' + order.nom + '\nTél : ' + order.tel;
    client.style.whiteSpace = 'pre-wrap';
    box.appendChild(client);

    var pre = document.createElement('pre');
    pre.textContent = order.text + (order.note ? '\n\nRemarque : ' + order.note : '');
    box.appendChild(pre);

    if (order.type === 'order') {
      var tot = document.createElement('div');
      tot.className = 'p-total';
      tot.textContent = 'TOTAL : ' + eur(order.total) + ' (caisse)';
      box.appendChild(tot);
    }

    var foot = document.createElement('div');
    foot.style.fontSize = '12px';
    foot.textContent = 'Reçu le ' + new Date(order.t).toLocaleString('fr-FR');
    box.appendChild(foot);

    window.print();
  }

  function setStatus(id, nextStatus) {
    state.busyIds[id] = true;
    renderList();
    api('/api/orders', 'PATCH', { id: id, status: nextStatus })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.message || 'Impossible de modifier le statut.');
          return data;
        });
      })
      .then(function () {
        // Arrêt instantané de la sonnerie dès que le statut quitte "À traiter"
        state.orders.forEach(function (o) {
          if (o.id === id) o.status = nextStatus;
        });
        state.event31.reservations.forEach(function (o) {
          if (o.id === id) o.status = nextStatus;
        });
        renderAll();
        showBanner('');
        loadOrders();
        loadEvent31();
      })
      .catch(function (err) {
        showBanner(err.message || 'Erreur lors de la mise à jour.', 'err');
      })
      .finally(function () {
        delete state.busyIds[id];
        renderList();
      });
  }

  function deleteOrder(id) {
    if (!window.confirm('Supprimer définitivement cette fiche ?')) return;
    state.busyIds[id] = true;
    renderList();
    api('/api/orders', 'DELETE', { id: id })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.message || 'Suppression impossible.');
          return data;
        });
      })
      .then(function () {
        state.orders = state.orders.filter(function (o) { return o.id !== id; });
        state.event31.reservations = state.event31.reservations.filter(function (o) { return o.id !== id; });
        renderAll();
        showBanner('');
        loadOrders();
        loadEvent31();
      })
      .catch(function (err) {
        showBanner(err.message || 'Erreur lors de la suppression.', 'err');
      })
      .finally(function () {
        delete state.busyIds[id];
        renderList();
      });
  }

  function makeBtn(label, opts) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    if (opts && opts.className) btn.className = opts.className;
    if (opts && opts.disabled) btn.disabled = true;
    if (opts && opts.onClick) btn.addEventListener('click', opts.onClick);
    return btn;
  }

  function renderCard(order) {
    var isBusy = Boolean(state.busyIds[order.id]);
    var card = document.createElement('article');
    card.className = 'card ' + order.status + (order.type === 'event31' ? ' event31' : '');

    var head = document.createElement('div');
    head.className = 'card-head';

    var title = document.createElement('div');
    title.className = 'card-title';
    if (order.ref) {
      var ref = document.createElement('span');
      ref.className = 'ref';
      ref.textContent = order.ref;
      title.appendChild(ref);
    }
    var prefix = order.type === 'event31'
      ? '🎉 31 Déc · '
      : (order.type === 'order' ? '🛍 Commande · ' : '🍽 Réservation · ');
    title.append(prefix + order.nom);

    var when = document.createElement('div');
    when.className = 'when';
    when.textContent = formatDateFr(order.date) + ' à ' + order.heure;

    head.appendChild(title);
    head.appendChild(when);
    card.appendChild(head);

    var body = document.createElement('pre');
    body.className = 'card-body';
    body.textContent = order.text;
    card.appendChild(body);

    if (order.note) {
      var note = document.createElement('div');
      note.className = 'note-line';
      note.textContent = 'Remarque : ' + order.note;
      card.appendChild(note);
    }

    if (order.type === 'order' || order.type === 'event31') {
      var total = document.createElement('div');
      total.className = 'total';
      total.textContent = 'Total : ' + eur(order.total) +
        (order.type === 'event31' ? ' (à payer sur place le 31)' : ' (à payer à la caisse)');
      card.appendChild(total);
    }

    var meta = document.createElement('div');
    meta.className = 'meta';
    var recTime = new Date(order.t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    meta.textContent = 'Reçu à ' + recTime + (order.status === 'cancelled' ? ' · annulée' : '');
    card.appendChild(meta);

    // Contacts rapides client
    var contacts = document.createElement('div');
    contacts.className = 'contact-row';

    var telHref = 'tel:' + normalizePhoneDigits(order.tel);
    var callLink = document.createElement('a');
    callLink.className = 'btn small';
    callLink.href = telHref;
    callLink.textContent = '📞 ' + order.tel;
    contacts.appendChild(callLink);

    var confirmMsg = buildConfirmMessage(order);
    var smsLabel = order.status === 'ready' ? '💬 SMS « Prête »' : '💬 SMS confirmation';
    var activeMsg = order.status === 'ready' ? buildReadyMessage(order) : confirmMsg;
    var smsLink = document.createElement('a');
    smsLink.className = order.status === 'ready' ? 'btn small ready-btn' : 'btn small';
    smsLink.href = 'sms:' + normalizePhoneDigits(order.tel) + '?body=' + encodeURIComponent(activeMsg);
    smsLink.textContent = smsLabel;
    contacts.appendChild(smsLink);

    var waNum = toWhatsAppNumber(order.tel);
    if (waNum) {
      var waLink = document.createElement('a');
      waLink.className = order.status === 'ready' ? 'btn small ready-btn' : 'btn small';
      waLink.href = 'https://wa.me/' + waNum + '?text=' + encodeURIComponent(activeMsg);
      waLink.target = '_blank';
      waLink.rel = 'noopener';
      waLink.textContent = order.status === 'ready' ? 'WhatsApp « Prête »' : 'WhatsApp';
      contacts.appendChild(waLink);
    }

    var trackUrl = buildTrackUrl(order);
    if (trackUrl) {
      var copyTrackBtn = makeBtn('🔗 Lien suivi', {
        className: 'small',
        onClick: function () {
          if (navigator.clipboard) {
            navigator.clipboard.writeText(trackUrl).then(function () {
              copyTrackBtn.textContent = '✓ Lien copié';
              setTimeout(function () { copyTrackBtn.textContent = '🔗 Lien suivi'; }, 1800);
            }).catch(function () {});
          }
        }
      });
      contacts.appendChild(copyTrackBtn);
    }

    contacts.appendChild(makeBtn('🖨 Imprimer', {
      className: 'small',
      onClick: function () { printOrder(order); }
    }));

    card.appendChild(contacts);

    // Actions de statut
    var actions = document.createElement('div');
    actions.className = 'actions-row';

    if (order.status === 'new') {
      actions.appendChild(makeBtn('✓ Confirmer', {
        className: 'primary',
        disabled: isBusy,
        onClick: function () { setStatus(order.id, 'confirmed'); }
      }));
      actions.appendChild(makeBtn('Annuler', {
        className: 'danger',
        disabled: isBusy,
        onClick: function () { setStatus(order.id, 'cancelled'); }
      }));
    } else if (order.status === 'confirmed') {
      if (order.type === 'order') {
        actions.appendChild(makeBtn('📣 Commande prête', {
          className: 'ready-action',
          disabled: isBusy,
          onClick: function () { setStatus(order.id, 'ready'); }
        }));
        actions.appendChild(makeBtn('✓ Récupérée', {
          disabled: isBusy,
          onClick: function () { setStatus(order.id, 'done'); }
        }));
      } else {
        actions.appendChild(makeBtn('✓ Terminé', {
          className: 'primary',
          disabled: isBusy,
          onClick: function () { setStatus(order.id, 'done'); }
        }));
      }
      actions.appendChild(makeBtn('Annuler', {
        className: 'danger',
        disabled: isBusy,
        onClick: function () { setStatus(order.id, 'cancelled'); }
      }));
    } else if (order.status === 'ready') {
      actions.appendChild(makeBtn('✓ Récupérée', {
        className: 'primary',
        disabled: isBusy,
        onClick: function () { setStatus(order.id, 'done'); }
      }));
      actions.appendChild(makeBtn('Retour préparation', {
        disabled: isBusy,
        onClick: function () { setStatus(order.id, 'confirmed'); }
      }));
    } else {
      actions.appendChild(makeBtn('Remettre à traiter', {
        disabled: isBusy,
        onClick: function () { setStatus(order.id, 'new'); }
      }));
      actions.appendChild(makeBtn('Supprimer', {
        className: 'danger',
        disabled: isBusy,
        onClick: function () { deleteOrder(order.id); }
      }));
    }

    card.appendChild(actions);
    return card;
  }

  function renderStats() {
    var today = todayParisStr();
    var newCount = state.orders.filter(function (o) { return o.status === 'new'; }).length;
    var confirmedToday = state.orders.filter(function (o) {
      return (o.status === 'confirmed' || o.status === 'ready') && o.date === today;
    }).length;
    var revenueToday = state.orders
      .filter(function (o) {
        return o.type === 'order' && o.status !== 'cancelled' && o.date === today;
      })
      .reduce(function (sum, o) { return sum + Number(o.total || 0); }, 0);

    $('stat-new').textContent = String(newCount);
    $('stat-new-box').classList.toggle('alert', newCount > 0);
    $('stat-confirmed').textContent = String(confirmedToday);
    $('stat-revenue').textContent = eur(revenueToday);
  }

  function renderEvent31Panel() {
    var panel = $('event31-panel');
    if (!panel) return;
    var isEvTab = state.tab === 'event31';
    panel.hidden = !isEvTab;
    $('filters').hidden = isEvTab;
    if (!isEvTab) return;

    var ev = state.event31;
    var cap = Number(ev.capacity) || 70;
    var booked = Number(ev.booked) || 0;
    var rem = Number(ev.remaining) || 0;
    var pct = Math.min(100, Math.round((booked / cap) * 100));

    $('ev-admin-booked').textContent = booked + ' / ' + cap + ' places réservées';
    $('ev-admin-remaining').textContent = rem === 0 ? 'COMPLET' : rem + (rem > 1 ? ' restantes' : ' restante');
    $('ev-admin-fill').style.width = pct + '%';
    $('ev-admin-m1').textContent = String(ev.menu1Count || 0);
    $('ev-admin-m2').textContent = String(ev.menu2Count || 0);
    $('ev-admin-rev').textContent = eur(ev.totalRevenue || 0);
  }

  function exportEvent31Csv() {
    var rows = state.event31.reservations || [];
    var header = ['Ref', 'Statut', 'Nom', 'Telephone', 'Heure', 'Personnes', 'Menu 1 (25€)', 'Menu 2 (30€)', 'Total (€)', 'Remarque', 'Enregistre le'];
    function esc(v) {
      return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    }
    var statusLabels = { new: 'A traiter', confirmed: 'Confirmee', ready: 'Confirmee', done: 'Terminee', cancelled: 'Annulee' };
    var lines = [header.map(esc).join(';')];
    rows.forEach(function (r) {
      lines.push([
        r.ref || '',
        statusLabels[r.status] || r.status,
        r.nom || '',
        r.tel || '',
        r.heure || '',
        r.personnes || 0,
        r.menu1Qty || 0,
        r.menu2Qty || 0,
        Number(r.total || 0).toFixed(2).replace('.', ','),
        r.note || '',
        r.t ? new Date(r.t).toLocaleString('fr-FR') : ''
      ].map(esc).join(';'));
    });

    var csv = '\uFEFF' + lines.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'reservations-31-decembre-casa-napoli.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function printEvent31List() {
    var box = $('print-ticket');
    if (!box) return;
    box.className = 'wide';
    box.textContent = '';

    var h = document.createElement('h2');
    h.textContent = 'CASA NAPOLI — SOIRÉE DU 31 DÉCEMBRE';
    box.appendChild(h);

    var ev = state.event31;
    var sub = document.createElement('div');
    sub.className = 'p-sub';
    sub.textContent = ev.booked + ' / ' + ev.capacity + ' places · Menu 1 : ' + ev.menu1Count +
      ' · Menu 2 : ' + ev.menu2Count + ' · Total : ' + eur(ev.totalRevenue);
    box.appendChild(sub);

    var table = document.createElement('table');
    table.className = 'ev-print-table';
    var thead = document.createElement('thead');
    var hrow = document.createElement('tr');
    ['✓', 'Réf', 'Nom', 'Tél', 'Heure', 'Pers.', 'M1', 'M2', 'Total', 'Remarque'].forEach(function (label) {
      var th = document.createElement('th');
      th.textContent = label;
      hrow.appendChild(th);
    });
    thead.appendChild(hrow);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    var active = (ev.reservations || []).filter(function (r) { return r.status !== 'cancelled'; });
    active.sort(function (a, b) { return String(a.heure || '').localeCompare(String(b.heure || '')); });
    active.forEach(function (r) {
      var tr = document.createElement('tr');
      ['☐', r.ref || '', r.nom || '', r.tel || '', r.heure || '', r.personnes || 0, r.menu1Qty || 0, r.menu2Qty || 0, eur(r.total), r.note || ''].forEach(function (val) {
        var td = document.createElement('td');
        td.textContent = String(val);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    box.appendChild(table);

    window.print();
    box.className = '';
  }

  function renderTabs() {
    var tabsEl = $('tabs');
    tabsEl.textContent = '';
    TABS.forEach(function (pair) {
      var id = pair[0];
      var label = pair[1];
      var count = id === 'event31'
        ? (state.event31.booked || 0)
        : state.orders.filter(function (o) {
            return matchesTab(o, id) && matchesFilter(o);
          }).length;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = id === 'event31'
        ? label + ' (' + count + '/' + (state.event31.capacity || 70) + ')'
        : label + ' (' + count + ')';
      btn.setAttribute('aria-pressed', state.tab === id ? 'true' : 'false');
      btn.addEventListener('click', function () {
        state.tab = id;
        renderTabs();
        renderEvent31Panel();
        renderList();
      });
      tabsEl.appendChild(btn);
    });

    var filtersEl = $('filters');
    filtersEl.textContent = '';
    FILTERS.forEach(function (pair) {
      var id = pair[0];
      var label = pair[1];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'small';
      btn.textContent = label;
      btn.setAttribute('aria-pressed', state.filter === id ? 'true' : 'false');
      btn.addEventListener('click', function () {
        state.filter = id;
        renderTabs();
        renderList();
      });
      filtersEl.appendChild(btn);
    });
  }

  function renderList() {
    var listEl = $('list');
    listEl.textContent = '';
    var filtered = state.tab === 'event31'
      ? (state.event31.reservations || [])
      : state.orders.filter(function (o) {
          return matchesTab(o, state.tab) && matchesFilter(o);
        });

    if (!filtered.length) {
      var empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = state.tab === 'event31'
        ? 'Aucune réservation pour la soirée du 31 décembre pour le moment.'
        : 'Rien ici pour le moment.';
      listEl.appendChild(empty);
      return;
    }

    filtered.forEach(function (order) {
      listEl.appendChild(renderCard(order));
    });
  }

  function renderAll() {
    renderStats();
    renderTabs();
    renderEvent31Panel();
    renderList();
    updatePauseButton();
    syncAlarm();
    var newCount = state.orders.filter(function (o) { return o.status === 'new'; }).length;
    document.title = (newCount ? '(' + newCount + ') ' : '') + 'Casa Napoli – Admin';
  }

  function loadEvent31() {
    if (!state.pw) return;
    api('/api/event31?admin=1', 'GET')
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data) return;
        state.event31 = data;
        renderTabs();
        renderEvent31Panel();
        if (state.tab === 'event31') renderList();
      })
      .catch(function () {});
  }

  function loadSettings() {
    return api('/api/settings', 'GET')
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data) return;
        state.acceptingOrders = data.acceptingOrders !== false;
        updatePauseButton();
      })
      .catch(function () {});
  }

  function togglePauseOrders() {
    var next = !state.acceptingOrders;
    var btn = $('btn-pause');
    btn.disabled = true;
    api('/api/settings', 'PATCH', { acceptingOrders: next })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.message || 'Impossible de modifier le mode pause.');
          return data;
        });
      })
      .then(function (data) {
        state.acceptingOrders = data.acceptingOrders !== false;
        updatePauseButton();
        showBanner('');
      })
      .catch(function (err) {
        showBanner(err.message || 'Erreur lors du changement de statut.', 'err');
      })
      .finally(function () {
        btn.disabled = false;
      });
  }

  function loadOrders() {
    if (!state.pw || state.loading) return;
    state.loading = true;

    api('/api/orders', 'GET')
      .then(function (res) {
        if (res.status === 401) {
          clearPassword();
          showLogin('Mot de passe incorrect.');
          return null;
        }
        return res.json().catch(function () { return null; }).then(function (data) {
          if (!res.ok) {
            throw new Error((data && data.message) || 'Erreur serveur (' + res.status + ').');
          }
          return data;
        });
      })
      .then(function (data) {
        if (!data) return;
        showApp();
        showBanner('');

        var currentNewIds = new Set();
        var newlyArrived = null;
        data.forEach(function (order) {
          if (order.status === 'new') {
            currentNewIds.add(order.id);
            if (state.seenNewIds && !state.seenNewIds.has(order.id)) {
              newlyArrived = order;
            }
          }
        });
        if (newlyArrived) alertNewOrder(newlyArrived);
        state.seenNewIds = currentNewIds;

        state.orders = data;
        renderAll();

        var timeLabel = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLiveStatus(true, 'En direct · ' + timeLabel);
      })
      .catch(function (err) {
        var msg = (err && err.message) || 'Connexion impossible au serveur.';
        if ($('app').hidden) {
          $('err').textContent = msg;
        } else {
          showBanner(msg, 'err');
        }
        setLiveStatus(false, 'Hors ligne / erreur');
      })
      .finally(function () {
        state.loading = false;
      });
  }

  // Événements UI
  $('login-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var value = $('pw').value;
    if (!value) return;
    ensureAudioContext(true);
    savePassword(value, $('remember').checked);
    $('err').textContent = '';
    loadOrders();
    loadEvent31();
    loadSettings();
  });

  $('btn-refresh').addEventListener('click', function () {
    loadOrders();
    loadEvent31();
    loadSettings();
  });

  $('btn-ev-csv').addEventListener('click', exportEvent31Csv);
  $('btn-ev-print').addEventListener('click', printEvent31List);

  $('btn-sound').addEventListener('click', function () {
    state.soundEnabled = !state.soundEnabled;
    localStorage.setItem(SOUND_KEY, state.soundEnabled ? '1' : '0');
    updateSoundButton();
    if (state.soundEnabled) {
      ensureAudioContext(true);
      playRingCycle();
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(function () {});
      }
    }
    syncAlarm();
  });

  $('btn-unlock-audio').addEventListener('click', function () {
    state.soundEnabled = true;
    localStorage.setItem(SOUND_KEY, '1');
    updateSoundButton();
    ensureAudioContext(true);
    syncAlarm();
  });

  // Débloque l'audio au premier geste si la session était mémorisée
  document.addEventListener('pointerdown', function () {
    if (!$('app').hidden && state.soundEnabled && !isAudioReady()) {
      ensureAudioContext(true);
    }
  }, { passive: true });

  $('btn-wake').addEventListener('click', toggleWakeLock);
  $('btn-pause').addEventListener('click', togglePauseOrders);

  $('btn-logout').addEventListener('click', function () {
    stopAlarm();
    clearPassword();
    state.orders = [];
    state.seenNewIds = null;
    $('pw').value = '';
    showLogin('');
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !$('app').hidden) {
      loadOrders();
      if (state.wakeLock === null && $('btn-wake').classList.contains('active')) {
        toggleWakeLock();
      }
    }
  });

  updateSoundButton();
  updateWakeButton();

  if (state.pw) {
    loadOrders();
    loadEvent31();
    loadSettings();
  } else {
    showLogin('');
  }

  // Actualisation automatique toutes les 12 secondes
  setInterval(function () {
    if (!$('app').hidden) {
      loadOrders();
      loadEvent31();
    }
  }, REFRESH_MS);
})();
