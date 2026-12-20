# Casa Napoli Trappes

Site vitrine, prise de commandes à emporter, réservations de table et interface d'administration cuisine pour **Casa Napoli Trappes**.

## Architecture

```text
Casa-Napoli/
├── index.html                  # Site public client
├── admin.html                  # Tableau de bord équipe (/admin)
├── sitemap.xml                 # SEO
├── vercel.json                 # cleanUrls et en-têtes de sécurité Vercel
├── .env.example                # Variables d'environnement à configurer
├── api/
│   ├── _lib/
│   │   └── store.js            # Client Redis, auth sécurisée, rate-limit, Telegram
│   ├── orders.js               # API commandes & réservations (POST, GET, PATCH, DELETE)
│   └── settings.js             # API pause/reprise des commandes en ligne
└── assets/
    ├── css/
    │   ├── styles.css          # Styles site client
    │   └── admin.css           # Styles admin + impression ticket (@media print)
    └── js/
        ├── config.js           # Infos resto (téléphone, adresse, horaires, réseaux)
        ├── menu-data.js        # Carte unique (partagée front + calcul serveur)
        ├── app.js              # Logique client (carte, créneaux, panier, envoi API)
        └── admin.js            # Logique admin (alertes sonores, Wake Lock, SMS/WhatsApp)
```

## Variables d'environnement Vercel

À configurer dans **Vercel → Project Settings → Environment Variables** :

- `UPSTASH_REDIS_REST_URL` (ou `KV_REST_API_URL`) : URL REST Upstash Redis
- `UPSTASH_REDIS_REST_TOKEN` (ou `KV_REST_API_TOKEN`) : Token Upstash Redis
- `ADMIN_PASSWORD` : Mot de passe pour accéder à `/admin`

### Optionnel : alertes instantanées Telegram (gratuit)

Si vous ajoutez ces deux variables, chaque nouvelle commande ou réservation envoie aussitôt un message sur Telegram (pratique même téléphone verrouillé, sans laisser la page ouverte) :

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`

## Utilisation au comptoir

- **Sans tablette** : ouvrez `https://casanapoli78.vercel.app/admin` sur un téléphone (4G/5G), ajoutez-le à l'écran d'accueil, puis activez **Son activé** et **Garder allumé**.
- **Avec tablette** : laissez `/admin` ouvert en plein écran (4G ou partage de connexion). En cas de rush, le bouton **Pause commandes** suspend immédiatement les nouvelles demandes côté clients.
- **Impression ticket** : chaque commande dispose d'un bouton **Imprimer** formaté pour les tickets 58/80 mm ou imprimante classique.
