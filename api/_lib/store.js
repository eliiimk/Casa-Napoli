'use strict';

const crypto = require('crypto');

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';

const DEFAULT_SETTINGS = {
  acceptingOrders: true,
  pauseMessage: 'Commandes en ligne momentanément en pause. Appelez-nous directement.'
};

function isStorageConfigured() {
  return Boolean(REDIS_URL && REDIS_TOKEN);
}

async function redis(command) {
  const response = await fetch(REDIS_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + REDIS_TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command)
  });

  let data;
  try {
    data = await response.json();
  } catch (_) {
    throw new Error('Invalid Redis response');
  }

  if (!response.ok || (data && data.error)) {
    throw new Error((data && data.error) || 'Redis request failed');
  }

  return data.result;
}

function cleanStr(value, maxLen) {
  return String(value == null ? '' : value).trim().slice(0, maxLen);
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch (_) {
      return {};
    }
  }
  return typeof req.body === 'object' ? req.body : {};
}

function isAdminAuthorized(req) {
  const expected = process.env.ADMIN_PASSWORD;
  const provided = req.headers['x-admin-password'];
  if (!expected || typeof provided !== 'string') return false;

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function checkRateLimit(req, scope, maxRequests, windowSeconds) {
  const forwarded = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0];
  const ip = cleanStr(forwarded, 64) || 'unknown';
  const key = 'rl:' + scope + ':' + ip;
  const count = await redis(['INCR', key]);
  if (count === 1) {
    await redis(['EXPIRE', key, windowSeconds]);
  }
  return count <= maxRequests;
}

async function getSettings() {
  try {
    const raw = await redis(['GET', 'settings']);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      acceptingOrders: parsed.acceptingOrders !== false,
      pauseMessage: cleanStr(parsed.pauseMessage, 240) || DEFAULT_SETTINGS.pauseMessage
    };
  } catch (_) {
    return { ...DEFAULT_SETTINGS };
  }
}

async function saveSettings(next) {
  const value = {
    acceptingOrders: next.acceptingOrders !== false,
    pauseMessage: cleanStr(next.pauseMessage, 240) || DEFAULT_SETTINGS.pauseMessage,
    updatedAt: Date.now()
  };
  await redis(['SET', 'settings', JSON.stringify(value)]);
  return value;
}

function formatEur(amount) {
  return Number(amount || 0).toFixed(2).replace('.', ',') + ' €';
}

async function notifyTelegram(order) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  const title = order.type === 'event31'
    ? '🎉 SOIRÉE 31 DÉCEMBRE'
    : (order.type === 'order' ? '🛍 NOUVELLE COMMANDE' : '🍽 NOUVELLE RÉSERVATION');
  const dateFr = order.date ? order.date.split('-').reverse().join('/') : '';
  const lines = [
    title + ' ' + order.ref,
    'Client : ' + order.nom,
    'Tél : ' + order.tel,
    'Pour : ' + dateFr + ' à ' + order.heure
  ];

  if (order.type === 'order' || order.type === 'event31') {
    lines.push('---');
    lines.push(order.text);
    lines.push('Total : ' + formatEur(order.total) + ' (paiement sur place)');
  } else {
    lines.push('Personnes : ' + (order.personnes || '?'));
  }

  if (order.note) {
    lines.push('Remarque : ' + order.note);
  }

  try {
    await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join('\n')
      })
    });
  } catch (_) {
    // Ne jamais bloquer une commande si la notification Telegram échoue
  }
}

function setCommonHeaders(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

module.exports = {
  DEFAULT_SETTINGS,
  isStorageConfigured,
  redis,
  cleanStr,
  parseBody,
  isAdminAuthorized,
  checkRateLimit,
  getSettings,
  saveSettings,
  formatEur,
  notifyTelegram,
  setCommonHeaders
};
