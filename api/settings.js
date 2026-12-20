'use strict';

const {
  isStorageConfigured,
  parseBody,
  isAdminAuthorized,
  getSettings,
  saveSettings,
  setCommonHeaders
} = require('./_lib/store');

module.exports = async (req, res) => {
  setCommonHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (!isStorageConfigured()) {
    return res.status(200).json({
      acceptingOrders: true,
      pauseMessage: '',
      storageConfigured: false
    });
  }

  try {
    if (req.method === 'GET') {
      const settings = await getSettings();
      return res.status(200).json({
        acceptingOrders: settings.acceptingOrders,
        pauseMessage: settings.pauseMessage,
        storageConfigured: true
      });
    }

    if (req.method === 'PATCH') {
      if (!process.env.ADMIN_PASSWORD) {
        return res.status(500).json({ error: 'config', message: 'ADMIN_PASSWORD manquant.' });
      }
      if (!isAdminAuthorized(req)) {
        return res.status(401).json({ error: 'auth', message: 'Mot de passe incorrect.' });
      }

      const body = parseBody(req);
      const current = await getSettings();
      const updated = await saveSettings({
        acceptingOrders: typeof body.acceptingOrders === 'boolean' ? body.acceptingOrders : current.acceptingOrders,
        pauseMessage: typeof body.pauseMessage === 'string' ? body.pauseMessage : current.pauseMessage
      });
      return res.status(200).json(updated);
    }

    return res.status(405).json({ error: 'method', message: 'Méthode non autorisée.' });
  } catch (err) {
    console.error('api/settings error:', err);
    return res.status(500).json({ error: 'server', message: 'Erreur serveur temporaire.' });
  }
};
