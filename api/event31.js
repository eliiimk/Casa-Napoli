'use strict';

const CONFIG = require('../assets/js/config.js');
const {
  isStorageConfigured,
  redis,
  isAdminAuthorized,
  setCommonHeaders
} = require('./_lib/store');

const EVENT_HASH = 'event31_reservations';

async function loadEventReservations() {
  const raw = await redis(['HGETALL', EVENT_HASH]);
  const list = [];
  if (Array.isArray(raw)) {
    for (let i = 1; i < raw.length; i += 2) {
      try {
        const parsed = JSON.parse(raw[i]);
        if (parsed && parsed.id) list.push(parsed);
      } catch (_) {
        // Ignorer une entrée corrompue
      }
    }
  }
  list.sort((a, b) => (b.t || 0) - (a.t || 0));
  return list;
}

function summarizeEvent(list) {
  const ev = CONFIG.event31 || { capacity: 70 };
  const capacity = Number(ev.capacity) || 70;
  let booked = 0;
  let menu1Count = 0;
  let menu2Count = 0;
  let totalRevenue = 0;

  list.forEach((r) => {
    if (r.status === 'cancelled') return;
    const m1 = Math.max(0, Number(r.menu1Qty) || 0);
    const m2 = Math.max(0, Number(r.menu2Qty) || 0);
    const people = Number(r.personnes) || (m1 + m2);
    booked += people;
    menu1Count += m1;
    menu2Count += m2;
    totalRevenue += Number(r.total) || 0;
  });

  const remaining = Math.max(0, capacity - booked);
  return {
    capacity,
    booked,
    remaining,
    full: remaining === 0,
    menu1Count,
    menu2Count,
    totalRevenue: Math.round(totalRevenue * 100) / 100
  };
}

module.exports = async (req, res) => {
  setCommonHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'method', message: 'Méthode non autorisée.' });
  }

  const ev = CONFIG.event31 || { enabled: false, capacity: 70 };
  const isAdminReq = Boolean(req.query && req.query.admin === '1');

  if (!isStorageConfigured()) {
    if (isAdminReq) {
      return res.status(500).json({ error: 'storage', message: 'Stockage non configuré.' });
    }
    return res.status(200).json({
      enabled: Boolean(ev.enabled),
      capacity: ev.capacity || 70,
      booked: 0,
      remaining: ev.capacity || 70,
      full: false
    });
  }

  try {
    const list = await loadEventReservations();
    const summary = summarizeEvent(list);

    if (isAdminReq) {
      if (!process.env.ADMIN_PASSWORD) {
        return res.status(500).json({ error: 'config', message: 'ADMIN_PASSWORD manquant.' });
      }
      if (!isAdminAuthorized(req)) {
        return res.status(401).json({ error: 'auth', message: 'Mot de passe incorrect.' });
      }
      return res.status(200).json({
        enabled: Boolean(ev.enabled),
        capacity: summary.capacity,
        booked: summary.booked,
        remaining: summary.remaining,
        full: summary.full,
        menu1Count: summary.menu1Count,
        menu2Count: summary.menu2Count,
        totalRevenue: summary.totalRevenue,
        reservations: list
      });
    }

    return res.status(200).json({
      enabled: Boolean(ev.enabled),
      id: ev.id,
      title: ev.title,
      date: ev.date,
      timeLabel: ev.timeLabel,
      capacity: summary.capacity,
      booked: summary.booked,
      remaining: summary.remaining,
      full: summary.full
    });
  } catch (err) {
    console.error('api/event31 error:', err);
    return res.status(500).json({ error: 'server', message: 'Erreur serveur temporaire.' });
  }
};

module.exports.EVENT_HASH = EVENT_HASH;
module.exports.loadEventReservations = loadEventReservations;
module.exports.summarizeEvent = summarizeEvent;
