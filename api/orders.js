'use strict';

const crypto = require('crypto');
const MENU = require('../assets/js/menu-data.js');
const {
  isStorageConfigured,
  redis,
  cleanStr,
  parseBody,
  isAdminAuthorized,
  checkRateLimit,
  getSettings,
  formatEur,
  notifyTelegram,
  setCommonHeaders
} = require('./_lib/store');

const VALID_STATUSES = ['new', 'confirmed', 'ready', 'done', 'cancelled'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

function tokensMatch(expected, provided) {
  if (!expected || !provided || typeof expected !== 'string' || typeof provided !== 'string') {
    return false;
  }
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Index des plats commandables pour recalculer le total côté serveur
const MENU_INDEX = new Map();
MENU.order.forEach((catId) => {
  const cat = MENU.categories[catId];
  if (!cat || !cat.orderable) return;
  cat.items.forEach((item) => {
    MENU_INDEX.set(item.id, {
      id: item.id,
      category: cat.label,
      name: item.name,
      price: Number(item.price)
    });
  });
});

function buildOrderFromItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return null;
  const items = [];
  let totalCents = 0;

  for (const entry of rawItems.slice(0, 50)) {
    if (!entry || typeof entry !== 'object') continue;
    const itemId = cleanStr(entry.id, 40);
    const catalogItem = MENU_INDEX.get(itemId);
    const qty = Math.floor(Number(entry.qty));
    if (!catalogItem || !Number.isFinite(qty) || qty <= 0 || qty > 30) continue;

    const lineCents = Math.round(catalogItem.price * 100) * qty;
    totalCents += lineCents;
    items.push({
      id: catalogItem.id,
      category: catalogItem.category,
      name: catalogItem.name,
      qty,
      unitPrice: catalogItem.price,
      lineTotal: lineCents / 100
    });
  }

  if (!items.length) return null;
  const lines = items.map(
    (it) => it.qty + ' x ' + it.category + ' ' + it.name + ' (' + formatEur(it.lineTotal) + ')'
  );
  return {
    items,
    text: lines.join('\n'),
    total: totalCents / 100
  };
}

function generateFallbackId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

module.exports = async (req, res) => {
  setCommonHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (!isStorageConfigured()) {
    return res.status(500).json({
      error: 'storage',
      message: 'Stockage non configuré. Vérifiez UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN sur Vercel.'
    });
  }

  try {
    // Création publique d'une commande ou réservation
    if (req.method === 'POST') {
      const allowed = await checkRateLimit(req, 'orders', 20, 3600);
      if (!allowed) {
        return res.status(429).json({
          error: 'rate',
          message: 'Trop de demandes envoyées. Merci de réessayer plus tard ou de nous appeler.'
        });
      }

      const settings = await getSettings();
      if (!settings.acceptingOrders) {
        return res.status(503).json({
          error: 'paused',
          message: settings.pauseMessage
        });
      }

      const body = parseBody(req);
      const type = body.type === 'order' ? 'order' : 'resa';
      const nom = cleanStr(body.nom, 60);
      const tel = cleanStr(body.tel, 25);
      const date = cleanStr(body.date, 10);
      const heure = cleanStr(body.heure, 5);
      const note = cleanStr(body.note, 300);

      const digits = tel.replace(/\D/g, '');
      if (!nom || digits.length < 8 || !DATE_RE.test(date) || !TIME_RE.test(heure)) {
        return res.status(400).json({
          error: 'invalid',
          message: 'Merci de vérifier vos coordonnées, la date et l’heure.'
        });
      }

      let orderPayload;
      if (type === 'order') {
        const computed = buildOrderFromItems(body.items);
        if (!computed) {
          return res.status(400).json({
            error: 'empty_cart',
            message: 'Ajoutez au moins un plat valide à votre commande.'
          });
        }
        orderPayload = {
          items: computed.items,
          text: computed.text,
          total: computed.total,
          personnes: null
        };
      } else {
        const personnes = Math.min(20, Math.max(1, Math.floor(Number(body.personnes)) || 1));
        orderPayload = {
          items: [],
          text: 'Table pour ' + personnes + (personnes > 1 ? ' personnes' : ' personne'),
          total: 0,
          personnes
        };
      }

      const id = generateFallbackId();
      const trackToken = crypto.randomBytes(6).toString('hex');
      const seq = await redis(['INCR', 'order_seq']);
      const ref = '#CN-' + (100 + Number(seq || 0));

      const record = {
        id,
        ref,
        trackToken,
        t: Date.now(),
        updatedAt: Date.now(),
        status: 'new',
        type,
        nom,
        tel,
        date,
        heure,
        note,
        personnes: orderPayload.personnes,
        items: orderPayload.items,
        text: orderPayload.text,
        total: orderPayload.total
      };

      await redis(['HSET', 'orders', id, JSON.stringify(record)]);
      await notifyTelegram(record);

      return res.status(200).json({
        ok: true,
        id: record.id,
        ref: record.ref,
        trackToken: record.trackToken,
        total: record.total,
        type: record.type
      });
    }

    // Suivi client public et sécurisé par jeton (sans exposer nom ni téléphone)
    if (req.method === 'GET' && req.query && req.query.track) {
      const trackId = cleanStr(req.query.track, 40);
      const token = cleanStr(req.query.k, 40);
      if (!trackId || !token) {
        return res.status(404).json({ error: 'notfound', message: 'Suivi introuvable.' });
      }
      const raw = await redis(['HGET', 'orders', trackId]);
      if (!raw) {
        return res.status(404).json({ error: 'notfound', message: 'Suivi introuvable.' });
      }
      const order = JSON.parse(raw);
      if (!tokensMatch(order.trackToken, token)) {
        return res.status(404).json({ error: 'notfound', message: 'Suivi introuvable.' });
      }
      return res.status(200).json({
        ref: order.ref,
        type: order.type,
        status: order.status,
        date: order.date,
        heure: order.heure,
        personnes: order.personnes || null,
        total: Number(order.total || 0),
        items: Array.isArray(order.items)
          ? order.items.map((it) => ({
              category: it.category,
              name: it.name,
              qty: it.qty
            }))
          : [],
        createdAt: order.t,
        updatedAt: order.updatedAt || order.t
      });
    }

    // Toutes les autres routes nécessitent le mot de passe admin
    if (!process.env.ADMIN_PASSWORD) {
      return res.status(500).json({
        error: 'config',
        message: 'Variable ADMIN_PASSWORD manquante sur Vercel.'
      });
    }

    if (!isAdminAuthorized(req)) {
      return res.status(401).json({
        error: 'auth',
        message: 'Mot de passe incorrect.'
      });
    }

    if (req.method === 'GET') {
      const raw = await redis(['HGETALL', 'orders']);
      const list = [];
      if (Array.isArray(raw)) {
        for (let i = 1; i < raw.length; i += 2) {
          try {
            const parsed = JSON.parse(raw[i]);
            if (parsed && parsed.id) list.push(parsed);
          } catch (_) {
            // Ignorer une entrée corrompue sans bloquer tout le tableau de bord
          }
        }
      }
      list.sort((a, b) => (b.t || 0) - (a.t || 0));
      return res.status(200).json(list.slice(0, 300));
    }

    if (req.method === 'PATCH') {
      const body = parseBody(req);
      const id = cleanStr(body.id, 40);
      const status = cleanStr(body.status, 20);
      if (!id || !VALID_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'invalid', message: 'Statut invalide.' });
      }

      const raw = await redis(['HGET', 'orders', id]);
      if (!raw) {
        return res.status(404).json({ error: 'notfound', message: 'Commande introuvable.' });
      }

      const order = JSON.parse(raw);
      order.status = status;
      order.updatedAt = Date.now();
      await redis(['HSET', 'orders', order.id, JSON.stringify(order)]);
      return res.status(200).json({ ok: true, status: order.status });
    }

    if (req.method === 'DELETE') {
      const body = parseBody(req);
      const id = cleanStr(body.id || (req.query && req.query.id), 40);
      if (!id) {
        return res.status(400).json({ error: 'invalid', message: 'Identifiant manquant.' });
      }
      const deleted = await redis(['HDEL', 'orders', id]);
      if (!deleted) {
        return res.status(404).json({ error: 'notfound', message: 'Commande introuvable.' });
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'method', message: 'Méthode non autorisée.' });
  } catch (err) {
    console.error('api/orders error:', err);
    return res.status(500).json({
      error: 'server',
      message: 'Erreur serveur temporaire.'
    });
  }
};
