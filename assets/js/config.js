(function (root) {
  'use strict';

  var CONFIG = {
    name: 'Casa Napoli',
    city: 'Trappes',
    phoneDisplay: '01 88 29 77 01',
    phoneHref: '+33188297701',
    email: 'casanapoli78@gmail.com',
    addressLine1: '71 Av. Paul Vaillant-Couturier',
    addressLine2: '78190 Trappes',
    timezone: 'Europe/Paris',
    // Date d'ouverture (UTC) : 20 novembre 2026 à 14h CET (13h UTC)
    openTimestampUtc: Date.UTC(2026, 10, 20, 13, 0),
    firstOrderDate: '2026-11-20',
    minLeadMinutes: 20,
    slotStepMinutes: 30,
    // Plages horaires en minutes depuis minuit (ex: 660 = 11h00, 1500 = 01h00 J+1)
    hours: {
      0: [[660, 1440]],             // Dimanche : 11h-00h
      1: [],                        // Lundi : Fermé
      2: [[660, 900], [1080, 1440]], // Mardi : 11h-15h, 18h-00h
      3: [[660, 900], [1080, 1440]], // Mercredi : 11h-15h, 18h-00h
      4: [[660, 900], [1080, 1440]], // Jeudi : 11h-15h, 18h-00h
      5: [[660, 1500]],             // Vendredi : 11h-01h
      6: [[660, 1500]]              // Samedi : 11h-01h
    },
    social: {
      instagram: 'https://www.instagram.com/casanapolii78/',
      tiktok: 'https://www.tiktok.com/@casanapoli78'
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CONFIG;
  } else {
    root.CASA_CONFIG = CONFIG;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
