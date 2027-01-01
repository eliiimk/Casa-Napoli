(function (root) {
  'use strict';

  var MENU = {
    order: ['pizza', 'panuozzo', 'antipasti', 'calzone', 'pasta', 'bibite', 'dolci'],
    categories: {
      pizza: {
        id: 'pizza',
        label: 'Pizza',
        orderable: true,
        items: [
          { id: 'pizza-0', name: 'Marinara', price: 9.00, desc: 'Base tomate San Marzano D.O.P, ail, origan, huile d’olive et basilic frais' },
          { id: 'pizza-1', name: 'Margherita', price: 11.00, desc: 'Base tomate San Marzano D.O.P, mozzarella fior di latte, parmesan Grana Padano D.O.P, huile d’olive et basilic frais' },
          { id: 'pizza-2', name: 'Chèvre Miel', price: 12.50, desc: 'Base crème fraîche, fromage de chèvre, miel' },
          { id: 'pizza-3', name: 'Bufala', price: 13.00, desc: 'Base pomodoro San Marzano, mozzarella bufflone, pecorino, huile d’olive et basilic' },
          { id: 'pizza-4', name: 'Tonnara', price: 13.50, desc: 'Base nature, provola fumée, oignons rouges, tomates cerises, thon, huile d’olive et basilic frais' },
          { id: 'pizza-5', name: 'Ortolana', price: 13.50, desc: 'Crème de courgette, mozzarella fior di latte, légumes grillés, noix grillées et copeaux de parmesan Grana Padano' },
          { id: 'pizza-6', name: '4 Formaggi', price: 14.00, desc: 'Fondue de parmesan Grana Padano, provola fumée, gorgonzola, taleggio, tuiles de parmesan' },
          { id: 'pizza-7', name: 'Pollo e Funghi', price: 14.00, desc: 'Base crème fraîche, champignons frais, poulet, huile aromatisée au persil et à l’ail, basilic' },
          { id: 'pizza-8', name: 'Noix de Bœuf', price: 14.00, desc: 'Base blanche, poire, gorgonzola, provola fumée, noix, speck de bœuf' },
          { id: 'pizza-9', name: 'Regina', price: 14.50, desc: 'Base tomate San Marzano D.O.P, mozzarella fior di latte, jambon de veau, champignons, persil, basilic, parmesan' },
          { id: 'pizza-10', name: 'Salmone', price: 16.90, desc: 'Base crème fraîche, provola fumée, saumon fumé et zeste de citron, basilic et huile d’olive' },
          { id: 'pizza-11', name: 'Primavera', price: 16.90, desc: 'Crème de courgette, provola fumée, tomate demi-séchée, pistaches, burrata, pancetta de bœuf, basilic, Grana Padano' },
          { id: 'pizza-12', name: 'Pastrami', price: 17.90, desc: 'Base blanche, provola fumée, pastrami, burrata, roquette, tomates cerises, parmesan Grana Padano' }
        ]
      },
      panuozzo: {
        id: 'panuozzo',
        label: 'Panuozzo',
        orderable: true,
        items: [
          { id: 'panuozzo-0', name: 'Salsiccia et Friarielli', price: 12.00, desc: 'Merguez de veau et friarielli (pousses de brocoli à l’italienne), provola fumée' },
          { id: 'panuozzo-1', name: 'Veggie', price: 12.50, desc: 'Crème de courgette, mozzarella fior di latte, roquette, légumes grillés, noix grillées, copeaux de parmesan Grana Padano' },
          { id: 'panuozzo-2', name: 'Pollo e Peperoni', price: 12.50, desc: 'Crème de pommes de terre, provola fumée, poulet et poivrons' },
          { id: 'panuozzo-3', name: 'Pistacchio', price: 12.50, desc: 'Crème de tomates séchées, jambon de veau, ricotta, éclats de pistaches' },
          { id: 'panuozzo-4', name: 'Burrata e Pollo', price: 13.00, desc: 'Crème de pomme de terre, burrata, tomates cerises, poivrons grillés, charcuterie de poulet' },
          { id: 'panuozzo-5', name: 'Bufala e Pastrami', price: 13.50, desc: 'Mozzarella bufflone, tomates cerises, pastrami, copeaux de parmesan Grana Padano' },
          { id: 'panuozzo-6', name: 'Salmone', price: 14.50, desc: 'Saumon fumé, roquette, tomates cerises, crème d’avocat et crème de vinaigre balsamique' }
        ]
      },
      antipasti: {
        id: 'antipasti',
        label: 'Antipasti',
        orderable: true,
        items: [
          { id: 'antipasti-0', name: 'Burrata', price: 9.50, desc: 'Salade roquette, tomates cerise, burrata' },
          { id: 'antipasti-2', name: 'Burrata al Forno', price: 10.50, desc: 'Burrata, roquette, tomate cerise, huile d’olive' },
          { id: 'antipasti-3', name: 'Burrata Bologna', price: 10.50, desc: 'Mortadelle, burrata, pistache, huile d’olive, basilic' },
          { id: 'antipasti-4', name: 'Focaccia Neapolis', price: 10.50, desc: 'Tomate San Marzano D.O.P, ail, origan, huile d’olive et basilic frais' },
          { id: 'antipasti-5', name: 'Nizzarda', price: 12.00, desc: 'Salade verte, thon, oignons rouges, olives et tomates cerises' }
        ]
      },
      calzone: {
        id: 'calzone',
        label: 'Calzone',
        orderable: true,
        items: [
          { id: 'calzone-0', name: 'Sciue Sciue', price: 11.00, desc: 'Base tomate San Marzano D.O.P, mozzarella fior di latte, parmesan Grana Padano D.O.P, huile d’olive et basilic frais' },
          { id: 'calzone-1', name: 'Ortolano', price: 12.50, desc: 'Sauce tomate San Marzano D.O.P, mozzarella fior di latte, aubergine, poivrons, parmesan Grana Padano' },
          { id: 'calzone-2', name: 'Paesano', price: 14.00, desc: 'Base tomate San Marzano, provola fumée, merguez de veau, aubergines frites, basilic, parmesan' },
          { id: 'calzone-3', name: 'Prosciutto', price: 14.00, desc: 'Provola fumée, ricotta, jambon de veau, poivre noir, parmesan Grana Padano, huile d’olive et basilic' }
        ]
      },
      pasta: {
        id: 'pasta',
        label: 'Pasta',
        orderable: true,
        items: [
          { id: 'pasta-1', name: 'Scarpariello', price: 13.50, desc: 'Spaghetti, sauce tomates cerises, ail, basilic frais et pecorino' },
          { id: 'pasta-2', name: 'Pollo', price: 13.90, desc: 'Penne, crème fraîche, poulet, champignons frais, parmesan' },
          { id: 'pasta-3', name: 'Salmone', price: 14.90, desc: 'Farfalle, crème fraîche, saumon, parmesan' }
        ]
      },
      bibite: {
        id: 'bibite',
        label: 'Bibite',
        orderable: true,
        items: [
          { id: 'bibite-0', name: 'Spuma', price: 3.50, desc: 'Aux extraits et arômes naturels · 27,5cl' },
          { id: 'bibite-1', name: 'Cedrata', price: 3.50, desc: 'À l’extrait naturel de cédrat · 27,5cl' },
          { id: 'bibite-2', name: 'Gassosa', price: 3.50, desc: 'À l’extrait de citron de Sicile · 27,5cl' },
          { id: 'bibite-3', name: 'Limone e Zenzero', price: 3.50, desc: 'Avec du jus de citron de Sicile et de l’extrait de gingembre · 27,5cl' },
          { id: 'bibite-4', name: 'Melograno', price: 3.50, desc: 'Avec 15% de jus de grenade · 27,5cl' },
          { id: 'bibite-5', name: 'Limonata', price: 3.50, desc: 'Avec 15% de jus de citron de Sicile · 27,5cl' },
          { id: 'bibite-6', name: 'Mandarino verde', price: 3.50, desc: 'Avec 15% de jus de mandarines de Sicile · 27,5cl' },
          { id: 'bibite-7', name: 'Mandarino al Limone', price: 3.50, desc: 'Avec 17% de jus de mandarine et de citron de Sicile · 27,5cl' },
          { id: 'bibite-8', name: 'Arancia rossa', price: 3.50, desc: 'Avec 22% de jus d’oranges rouges de Sicile · 27,5cl' },
          { id: 'bibite-9', name: 'Aranciata', price: 3.50, desc: 'Avec 22% de jus d’orange de Sicile · 27,5cl' },
          { id: 'bibite-10', name: 'Thé pesca', price: 3.50, desc: 'Avec infusion de thé noir · 27,5cl' },
          { id: 'bibite-11', name: 'Thé limone', price: 3.50, desc: 'Avec infusion de thé noir · 27,5cl' },
          { id: 'bibite-12', name: 'Chinotto', price: 3.50, desc: 'À l’extrait naturel de chinotto · 27,5cl' },
          { id: 'bibite-13', name: 'Cola', price: 3.50, desc: 'Boisson sans alcool · 27,5cl' }
        ]
      },
      dolci: {
        id: 'dolci',
        label: 'Dolci',
        orderable: true,
        items: [
          { id: 'dolci-0', name: 'Tiramisu Lotus', price: 4.50, desc: 'Tiramisu au spéculoos Lotus' },
          { id: 'dolci-1', name: 'Tiramisu Oreo', price: 4.50, desc: 'Tiramisu à l’Oreo' }
        ]
      }
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MENU;
  } else {
    root.CASA_MENU = MENU;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
