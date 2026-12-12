/**
 * "Loved here": the dishes and drinks people name most in a place's reviews. No extra API calls:
 * it reads the reviews the venue page already has. A dish counts once per review, so one long
 * review can't push something to the top on its own.
 */

// Display name → extra spellings. Longer names are matched first, so "chicken tikka masala" isn't
// also counted as "chicken tikka".
const DISHES = {
  // North Indian / Mughlai
  'Butter chicken': ['murgh makhani'],
  'Dal makhani': ['daal makhani'],
  'Paneer tikka': [],
  'Chicken tikka masala': [],
  'Chicken tikka': [],
  'Malai tikka': ['murgh malai tikka', 'malai chicken'],
  'Tandoori chicken': [],
  'Galouti kebab': ['galouti', 'galawati'],
  'Seekh kebab': ['seekh kabab'],
  Kebabs: ['kebab', 'kabab', 'kababs'],
  'Mutton rogan josh': ['rogan josh'],
  'Laal maas': [],
  Nihari: [],
  Biryani: ['biriyani', 'dum biryani'],
  'Butter naan': ['garlic naan', 'naan'],
  Kulcha: ['amritsari kulcha'],
  'Chole bhature': ['chole bhature', 'chhole bhature'],
  'Pav bhaji': [],
  'Vada pav': ['wada pav'],
  'Pani puri': ['golgappa', 'pani poori'],
  Chaat: ['papdi chaat', 'dahi puri'],
  Thali: [],
  Dosa: ['masala dosa'],
  Idli: [],
  'Filter coffee': [],
  Appam: [],
  'Prawns curry': ['prawn curry'],
  'Fish curry': [],
  'Butter garlic prawns': ['garlic prawns'],
  'Bombil fry': ['bombil'],
  'Pomfret': ['pomfret fry', 'tandoori pomfret'],
  'Crab': ['butter garlic crab', 'chilli crab'],
  'Kheer': [],
  'Gulab jamun': [],
  Rasmalai: ['ras malai'],
  Kulfi: [],
  // Indo-Chinese / Asian
  'Chilli chicken': ['chili chicken'],
  'Chicken lollipop': ['lollipop', 'andhra lollipop'],
  Manchurian: ['gobi manchurian'],
  'Hakka noodles': ['noodles'],
  'Fried rice': ['kimchi rice'],
  'Dim sums': ['dimsum', 'dimsums', 'dim sum', 'dumplings', 'momos', 'momo'],
  Sushi: ['sushi platter', 'maki', 'uramaki', 'nigiri'],
  Ramen: [],
  'Bao': ['baos', 'bao buns'],
  'Pad thai': [],
  'Thai curry': ['green curry', 'red curry'],
  'Korean fried chicken': ['kfc wings'],
  'Peri peri chicken': ['peri peri'],
  'Chicken wings': ['wings', 'buffalo wings'],
  // Continental / cafe
  Pizza: ['pizzas', 'margherita', 'pepperoni'],
  Pasta: ['pastas', 'spaghetti', 'penne', 'carbonara', 'aglio olio', 'alfredo', 'arrabbiata', 'lasagna', 'lasagne'],
  Risotto: [],
  Burger: ['burgers', 'cheeseburger', 'smash burger'],
  'Fish and chips': ['fish & chips'],
  'Fries': ['french fries', 'truffle fries', 'loaded fries', 'peri peri fries'],
  Nachos: [],
  Tacos: ['taco', 'quesadilla', 'burrito'],
  Steak: ['tenderloin', 'ribeye'],
  'Grilled chicken': [],
  Salad: ['caesar salad', 'salads'],
  Sandwich: ['sandwiches', 'club sandwich', 'croissant sandwich'],
  'Eggs benedict': ['eggs benny'],
  Pancakes: ['pancake', 'waffles', 'waffle'],
  'Avocado toast': ['avo toast'],
  Shakshuka: [],
  Hummus: ['falafel', 'mezze platter'],
  'Cheese platter': ['cheese board'],
  'Garlic bread': [],
  Bruschetta: [],
  // Sweets
  Tiramisu: [],
  Cheesecake: ['basque cheesecake', 'blueberry cheesecake'],
  Brownie: ['brownies', 'sizzling brownie'],
  'Chocolate cake': ['chocolate mousse', 'molten lava', 'lava cake'],
  Gelato: ['ice cream'],
  Croissant: ['croissants'],
  // Drinks
  Cocktails: ['cocktail', 'signature cocktails'],
  Mojito: ['mojitos'],
  Margarita: ['margaritas'],
  'Long Island iced tea': ['liit', 'long island'],
  Sangria: [],
  'Old fashioned': [],
  Martini: ['espresso martini'],
  Negroni: [],
  'Whisky sour': ['whiskey sour'],
  Shots: ['tequila shots', 'jager bombs', 'jägerbomb'],
  Mocktails: ['mocktail'],
  'Craft beer': ['beer', 'beers', 'draught', 'pint', 'pints', 'ipa', 'hefeweizen', 'witbier'],
  Wine: ['red wine', 'white wine', 'prosecco'],
  Hookah: ['sheesha', 'shisha'],
  'Cold coffee': ['iced coffee', 'cold brew', 'frappe'],
  Cappuccino: ['latte', 'flat white', 'espresso'],
  Matcha: ['matcha latte'],
  'Hot chocolate': [],
  Smoothie: ['smoothies', 'smoothie bowl', 'acai bowl'],
};

// Bars and clubs: drinks matter more than food; restaurants and cafes the other way round
const DRINKS = new Set(['Cocktails', 'Mojito', 'Margarita', 'Long Island iced tea', 'Sangria', 'Old fashioned', 'Martini', 'Negroni', 'Whisky sour', 'Shots', 'Mocktails', 'Craft beer', 'Wine', 'Hookah', 'Cold coffee', 'Cappuccino', 'Matcha', 'Hot chocolate', 'Smoothie']);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PATTERNS = Object.entries(DISHES)
  .flatMap(([name, alts]) => [name, ...alts].map((spelling) => ({ name, spelling: spelling.toLowerCase() })))
  .sort((a, b) => b.spelling.length - a.spelling.length)
  .map(({ name, spelling }) => ({ name, re: new RegExp(`(^|[^\\p{L}])${escape(spelling)}($|[^\\p{L}])`, 'giu') }));

/** Top dishes named in these review texts: [{ name, mentions, drink }] */
function lovedDishes(texts, { kind = 'restaurant', max = 6 } = {}) {
  const counts = new Map();
  for (const raw of texts) {
    let text = ` ${String(raw ?? '').toLowerCase()} `;
    const inThis = new Set();
    for (const { name, re } of PATTERNS) {
      re.lastIndex = 0;
      if (re.test(text)) {
        inThis.add(name);
        // Blank out what matched so a shorter spelling inside it isn't counted again
        re.lastIndex = 0;
        text = text.replace(re, '$1 $2');
      }
    }
    for (const name of inThis) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const drinksFirst = kind === 'club';
  return [...counts.entries()]
    .map(([name, mentions]) => ({ name, mentions, drink: DRINKS.has(name) }))
    .sort((a, b) => b.mentions - a.mentions || (drinksFirst ? Number(b.drink) - Number(a.drink) : Number(a.drink) - Number(b.drink)))
    .slice(0, max);
}

module.exports = { lovedDishes };
