(function () {
  'use strict';

  var CFG = window.CASA_CONFIG || {};
  var LAST_TRACK_KEY = 'casa_napoli_last_track';
  var POLL_MS = 8000;

  var ORDER_STEPS = [
    { key: 'new', label: 'Commande reçue' },
    { key: 'confirmed', label: 'Confirmée · En préparation' },
    { key: 'ready', label: 'Prête à récupérer !' },
    { key: 'done', label: 'Récupérée' }
  ];

  var RESA_STEPS = [
    { key: 'new', label: 'Demande reçue' },
    { key: 'confirmed', label: 'Table confirmée' },
    { key: 'done', label: 'Terminée' }
  ];

  var state = {
    id: '',
    token: '',
    lastStatus: null,
    notifyArmed: false,
    audioCtx: null,
    timer: null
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

  function playReadyChime() {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      state.audioCtx = state.audioCtx || new AudioCtx();
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume();
      var now = state.audioCtx.currentTime;
      [
        { t: 0.00, freq: 659, dur: 0.16 },
        { t: 0.18, freq: 880, dur: 0.16 },
        { t: 0.36, freq: 1175, dur: 0.34 }
      ].forEach(function (note) {
        var osc = state.audioCtx.createOscillator();
        var gain = state.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = note.freq;
        gain.gain.setValueAtTime(0.001, now + note.t);
        gain.gain.exponentialRampToValueAtTime(0.32, now + note.t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + note.t + note.dur);
        osc.connect(gain);
        gain.connect(state.audioCtx.destination);
        osc.start(now + note.t);
        osc.stop(now + note.t + note.dur + 0.02);
      });
    } catch (_) {}

    if (navigator.vibrate) {
      try { navigator.vibrate([250, 120, 250, 120, 400]); } catch (_) {}
    }
  }

  function fireReadyNotification(order) {
    if (!state.notifyArmed) return;
    playReadyChime();
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        var title = order.type === 'event31'
          ? 'Votre place pour le 31 Déc (' + order.ref + ') est confirmée !'
          : (order.type === 'order'
              ? 'Votre commande ' + order.ref + ' est prête !'
              : 'Votre réservation ' + order.ref + ' est confirmée !');
        var body = order.type === 'event31'
          ? 'Rendez-vous le 31 décembre à ' + order.heure + ' chez Casa Napoli !'
          : (order.type === 'order'
              ? 'Vous pouvez venir la récupérer chez Casa Napoli.'
              : 'Nous vous attendons à ' + order.heure + '.');
        new Notification(title, { body: body });
      } catch (_) {}
    }
  }

  function getStatusCopy(order) {
    if (order.status === 'cancelled') {
      return {
        title: order.type === 'order' ? 'Commande annulée' : 'Réservation annulée',
        desc: 'Appelez-nous si vous souhaitez plus d’informations ou passer une nouvelle demande.'
      };
    }

    if (order.type === 'event31') {
      if (order.status === 'new') {
        return {
          title: 'Demande pour le 31 reçue !',
          desc: 'Le restaurant va confirmer vos places très bientôt.'
        };
      }
      if (order.status === 'confirmed' || order.status === 'ready') {
        return {
          title: 'Vos places pour le 31 sont confirmées ! 🎉',
          desc: 'Rendez-vous le 31 décembre (22h – 2h) pour le DJ set, groupe de Reggada & ambiance !'
        };
      }
      return {
        title: 'Merci d’avoir fêté le 31 avec nous !',
        desc: 'À très bientôt chez Casa Napoli Trappes.'
      };
    }

    if (order.type === 'order') {
      if (order.status === 'new') {
        return {
          title: 'Commande reçue',
          desc: 'Le restaurant va la confirmer dans un instant.'
        };
      }
      if (order.status === 'confirmed') {
        return {
          title: 'En préparation 🔥',
          desc: 'Votre commande est confirmée et part bientôt au feu de bois.'
        };
      }
      if (order.status === 'ready') {
        return {
          title: 'Votre commande est prête !',
          desc: 'Vous pouvez venir la récupérer au comptoir. Bon appétit !'
        };
      }
      return {
        title: 'Commande récupérée',
        desc: 'Merci de votre visite chez Casa Napoli !'
      };
    }

    if (order.status === 'new') {
      return {
        title: 'Demande de table reçue',
        desc: 'Le restaurant va confirmer votre réservation très bientôt.'
      };
    }
    if (order.status === 'confirmed' || order.status === 'ready') {
      return {
        title: 'Table confirmée !',
        desc: 'Votre réservation est bien validée. À très bientôt chez Casa Napoli !'
      };
    }
    return {
      title: 'Réservation terminée',
      desc: 'Merci de votre visite chez Casa Napoli !'
    };
  }

  function renderSteps(order) {
    var list = $('steps');
    list.textContent = '';
    if (order.status === 'cancelled') {
      list.hidden = true;
      return;
    }
    list.hidden = false;

    var steps = order.type === 'order' ? ORDER_STEPS : RESA_STEPS;
    var activeStatus = (order.type === 'resa' && order.status === 'ready') ? 'confirmed' : order.status;
    var currentIdx = steps.findIndex(function (s) { return s.key === activeStatus; });
    if (currentIdx === -1) currentIdx = 0;

    steps.forEach(function (step, idx) {
      var li = document.createElement('li');
      var dot = document.createElement('span');
      dot.className = 'step-dot';
      if (idx < currentIdx || (order.status === 'done' && idx === currentIdx)) {
        li.className = 'done';
        dot.textContent = '✓';
      } else if (idx === currentIdx) {
        li.className = 'current';
        dot.textContent = String(idx + 1);
      } else {
        dot.textContent = String(idx + 1);
      }
      var label = document.createElement('span');
      label.textContent = step.label;
      li.appendChild(dot);
      li.appendChild(label);
      list.appendChild(li);
    });
  }

  function renderOrder(order) {
    $('loading').hidden = true;
    $('empty').hidden = true;
    $('tracker').hidden = false;

    var card = $('status-card');
    card.className = 'card hero-status ' + order.status;

    $('order-ref').textContent = order.ref || '';
    var copy = getStatusCopy(order);
    $('status-title').textContent = copy.title;
    $('status-desc').textContent = copy.desc;

    $('order-when').textContent = (order.type === 'order' ? 'Retrait : ' : 'Réservation : ') +
      formatDateFr(order.date) + ' à ' + order.heure;

    renderSteps(order);

    var detailsEl = $('order-details');
    if (order.type === 'event31') {
      var lines = ['Soirée du 31 Décembre (22h – 2h)'];
      if (order.menu1Qty > 0) lines.push(order.menu1Qty + ' x Menu 1 (25 €)');
      if (order.menu2Qty > 0) lines.push(order.menu2Qty + ' x Menu 2 (30 €)');
      lines.push('Total : ' + (order.personnes || (order.menu1Qty + order.menu2Qty)) + ' personne(s)');
      detailsEl.textContent = lines.join('\n');
    } else if (order.type === 'order' && Array.isArray(order.items) && order.items.length) {
      detailsEl.textContent = order.items.map(function (it) {
        return it.qty + ' x ' + it.category + ' ' + it.name;
      }).join('\n');
    } else if (order.type === 'resa') {
      detailsEl.textContent = 'Table pour ' + (order.personnes || '?') +
        (order.personnes > 1 ? ' personnes' : ' personne');
    } else {
      detailsEl.textContent = 'Détails disponibles auprès du restaurant.';
    }

    var totalEl = $('order-total');
    if (order.type === 'order' || order.type === 'event31') {
      totalEl.hidden = false;
      totalEl.textContent = (order.type === 'event31' ? 'Total à payer sur place : ' : 'Total à payer à la caisse : ') + eur(order.total);
    } else {
      totalEl.hidden = true;
    }

    var notifyWrap = $('notify-wrap');
    notifyWrap.hidden = order.status === 'done' || order.status === 'cancelled' ||
      (order.type === 'order' && order.status === 'ready') ||
      ((order.type === 'resa' || order.type === 'event31') && order.status === 'confirmed');

    // Alerte sonore / notification quand la commande passe à "Prête" (ou réservation confirmée)
    if (state.lastStatus !== null && state.lastStatus !== order.status) {
      if ((order.type === 'order' && order.status === 'ready') ||
          ((order.type === 'resa' || order.type === 'event31') && order.status === 'confirmed')) {
        fireReadyNotification(order);
      }
    }
    state.lastStatus = order.status;

    var timeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    var isFinal = order.status === 'done' || order.status === 'cancelled';
    $('live-line').textContent = isFinal
      ? 'Dernière mise à jour à ' + timeStr
      : '● Mise à jour automatique en direct · ' + timeStr;

    if (isFinal && state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  }

  function showEmpty(message) {
    $('loading').hidden = true;
    $('tracker').hidden = true;
    $('empty').hidden = false;
    if (message) {
      var p = $('empty').querySelector('p');
      if (p) p.textContent = message;
    }
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  }

  function fetchStatus() {
    if (!state.id || !state.token) {
      showEmpty();
      return;
    }
    var url = '/api/orders?track=' + encodeURIComponent(state.id) + '&k=' + encodeURIComponent(state.token);
    fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (res.status === 404) {
          throw new Error('NOT_FOUND');
        }
        if (!res.ok) {
          throw new Error('TEMP');
        }
        return res.json();
      })
      .then(function (order) {
        renderOrder(order);
        try {
          localStorage.setItem(LAST_TRACK_KEY, JSON.stringify({
            id: state.id,
            token: state.token,
            ref: order.ref,
            type: order.type,
            status: order.status
          }));
        } catch (_) {}
      })
      .catch(function (err) {
        if (err.message === 'NOT_FOUND') {
          try { localStorage.removeItem(LAST_TRACK_KEY); } catch (_) {}
          showEmpty('Ce lien de suivi n’est plus disponible ou a expiré.');
        } else {
          $('live-line').textContent = 'Connexion instable, nouvelle tentative automatique…';
        }
      });
  }

  // Coordonnées depuis config.js
  if (CFG.phoneDisplay && CFG.phoneHref) {
    $('btn-call').href = 'tel:' + CFG.phoneHref;
    $('btn-call').textContent = 'Appeler le ' + CFG.phoneDisplay;
  }
  if (CFG.addressLine1) {
    $('pickup-address').textContent = CFG.addressLine1 + ', ' + (CFG.addressLine2 || '');
  }

  // Paramètres URL ou dernier suivi sauvegardé
  var params = new URLSearchParams(window.location.search);
  state.id = params.get('id') || '';
  state.token = params.get('k') || '';

  if (!state.id || !state.token) {
    try {
      var saved = JSON.parse(localStorage.getItem(LAST_TRACK_KEY) || 'null');
      if (saved && saved.id && saved.token) {
        state.id = saved.id;
        state.token = saved.token;
      }
    } catch (_) {}
  }

  $('btn-refresh').addEventListener('click', fetchStatus);

  $('btn-notify').addEventListener('click', function () {
    state.notifyArmed = true;
    var btn = $('btn-notify');
    btn.classList.add('active');
    btn.textContent = '🔔 Alerte activée';
    playReadyChime();
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(function (perm) {
        $('notify-state').textContent = perm === 'granted'
          ? 'Gardez cette page ouverte : vous recevrez un bip + une notification.'
          : 'Gardez cette page ouverte : vous entendrez un bip dès que c’est prêt.';
      }).catch(function () {});
    } else {
      $('notify-state').textContent = 'Gardez cette page ouverte : vous entendrez un bip dès que c’est prêt.';
    }
  });

  if (state.id && state.token) {
    fetchStatus();
    state.timer = setInterval(fetchStatus, POLL_MS);
  } else {
    showEmpty();
  }
})();
