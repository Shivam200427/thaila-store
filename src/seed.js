'use strict';
const { nowIso, hashPassword } = require('./db');
const IMG = require('./image-index.json');

const P = (i) => `/img/p/${IMG[i]}`;

const CATEGORIES = [
  {
    slug: 'office-backpacks', name: 'Office Backpacks', short_name: 'Office',
    blurb: 'Quiet, structured bags for people who carry a laptop and a lunch box to work.',
    image: P(24), position: 1,
  },
  {
    slug: 'school-backpacks', name: 'School Backpacks', short_name: 'School',
    blurb: 'Small frames, wide straps, and fabric that survives being dragged on the floor.',
    image: P(3), position: 2,
  },
  {
    slug: 'laptop-backpacks', name: 'Laptop Backpacks', short_name: 'Laptop',
    blurb: 'Padded sleeves from 13 to 16 inches, with enough room left over for a charger and a folder.',
    image: P(15), position: 3,
  },
  {
    slug: 'student-backpacks', name: 'Student Backpacks', short_name: 'College',
    blurb: 'For hostel runs, library days and the 6 pm train home.',
    image: P(74), position: 4,
  },
  {
    slug: 'ladies-purses', name: 'Ladies Purses', short_name: 'Purses',
    blurb: 'Totes, slings and box bags in real leather and heavy canvas.',
    image: P(34), position: 5,
  },
  {
    slug: 'mens-purses', name: 'Men’s Purses', short_name: 'Wallets',
    blurb: 'Bifolds, card holders and slim slings. Nothing that bulges in a pocket.',
    image: P(80), position: 6,
  },
  {
    slug: 'tiffins', name: 'Tiffins', short_name: 'Tiffins',
    blurb: 'Steel, glass and insulated dabbas that do not leak into a bag.',
    image: P(111), position: 7,
  },
  {
    slug: 'water-bottles', name: 'Water Bottles', short_name: 'Bottles',
    blurb: 'Everyday steel and copper, sized for a school bag or a desk.',
    image: P(46), position: 8,
  },
];

const PRODUCTS = [
  // ---------- Office backpacks ----------
  {
    slug: 'bhandar-24l-office-backpack', name: 'Bhandar 24L', cat: 'office-backpacks',
    subtitle: 'Office backpack with a flat-opening front pocket',
    price: 2699, mrp: 3599, stock: 34, badge: 'Bestseller', rating: 4.6, reviews: 128, featured: 1,
    colors: ['Charcoal', 'Olive', 'Sand'],
    description: 'Two main compartments, a padded sleeve for a 15-inch laptop, and a front pocket that opens flat so you can find a charger without emptying the bag. The back panel is ventilated and the shoulder straps are cut wide, which matters on a two-km walk to the metro.',
    specs: [['Capacity', '24 litres'], ['Laptop sleeve', 'Up to 15 inch'], ['Fabric', '600D water-resistant polyester'], ['Zips', 'YKK, two-way'], ['Weight', '780 g'], ['Warranty', '1 year on stitching and zips']],
    images: [24, 25, 16, 29],
  },
  {
    slug: 'ledger-18l-slim-daypack', name: 'Ledger 18L', cat: 'office-backpacks',
    subtitle: 'Slim daypack that does not look like a laptop bag',
    price: 2199, mrp: 2799, stock: 41, badge: null, rating: 4.4, reviews: 76, featured: 1,
    colors: ['Black', 'Slate', 'Rust'],
    description: 'A narrow profile for people who carry a 14-inch laptop, a notebook and not much else. The sleeve sits against your back so the bag keeps its shape when it is half empty, and there is one hidden pocket for a passport or a spare key.',
    specs: [['Capacity', '18 litres'], ['Laptop sleeve', 'Up to 14 inch'], ['Fabric', 'Recycled 500D polyester'], ['Zips', 'SBS'], ['Weight', '610 g'], ['Warranty', '1 year on stitching and zips']],
    images: [23, 21, 28, 11],
  },
  {
    slug: 'chambal-26l-commuter-pack', name: 'Chambal 26L', cat: 'office-backpacks',
    subtitle: 'Commuter pack with a separate shoe compartment',
    price: 3199, mrp: 4299, stock: 22, badge: 'New', rating: 4.5, reviews: 41, featured: 0,
    colors: ['Charcoal', 'Moss'],
    description: 'Built for the office-to-gym run. A ventilated bottom compartment takes a pair of shoes or a wet towel, and the main section is wide enough for a change of clothes. The top handle is webbing, not plastic, so it does not crack in a year.',
    specs: [['Capacity', '26 litres'], ['Laptop sleeve', 'Up to 15.6 inch'], ['Fabric', '900D polyester, PU coated'], ['Zips', 'YKK'], ['Weight', '910 g'], ['Warranty', '1 year on stitching and zips']],
    images: [19, 18, 17, 7],
  },
  {
    slug: 'kalyan-22l-daypack', name: 'Kalyan 22L', cat: 'office-backpacks',
    subtitle: 'Everyday pack with a magnetic top flap',
    price: 2499, mrp: 3199, stock: 18, badge: null, rating: 4.3, reviews: 52, featured: 0,
    colors: ['Ink', 'Stone'],
    description: 'The top flap closes on two magnets instead of a buckle, which is the sort of thing you notice at a security check. Inside there is one padded sleeve, one zip pocket and a key clip. Nothing else, on purpose.',
    specs: [['Capacity', '22 litres'], ['Laptop sleeve', 'Up to 15 inch'], ['Fabric', 'Waxed canvas with leather trim'], ['Zips', 'YKK'], ['Weight', '840 g'], ['Warranty', '1 year on stitching and zips']],
    images: [15, 16, 26, 29],
  },
  {
    slug: 'post-16l-minimal-pack', name: 'Post 16L', cat: 'office-backpacks',
    subtitle: 'Minimal pack for a laptop and a folder',
    price: 1999, mrp: 2499, stock: 47, badge: null, rating: 4.2, reviews: 33, featured: 0,
    colors: ['Black', 'Olive'],
    description: 'The smallest bag we make for work. A 13-inch sleeve, a document pocket that takes an A4 folder without bending it, and a bottle pocket on the side. If you carry more than this, buy the Ledger instead.',
    specs: [['Capacity', '16 litres'], ['Laptop sleeve', 'Up to 13 inch'], ['Fabric', '600D polyester'], ['Zips', 'SBS'], ['Weight', '540 g'], ['Warranty', '1 year on stitching and zips']],
    images: [26, 19, 25, 28],
  },
  {
    slug: 'aravali-28l-weekender', name: 'Aravali 28L', cat: 'office-backpacks',
    subtitle: 'Cabin-sized weekender that fits under a seat',
    price: 3499, mrp: 4599, stock: 12, badge: null, rating: 4.7, reviews: 64, featured: 0,
    colors: ['Grey', 'Black'],
    description: 'Sized to the cabin limit of the cheap airlines, with a clamshell opening so you pack it like a suitcase rather than digging from the top. Compression straps on the sides pull it flat when it is half full.',
    specs: [['Capacity', '28 litres'], ['Laptop sleeve', 'Up to 15 inch'], ['Fabric', '420D ripstop nylon'], ['Zips', 'YKK'], ['Weight', '880 g'], ['Warranty', '1 year on stitching and zips']],
    images: [7, 12, 10, 8],
  },

  // ---------- Laptop backpacks ----------
  {
    slug: 'ridge-156-laptop-backpack', name: 'Ridge 15.6', cat: 'laptop-backpacks',
    subtitle: 'Hard-wearing laptop pack with a rigid front panel',
    price: 2899, mrp: 3799, stock: 29, badge: 'Bestseller', rating: 4.6, reviews: 211, featured: 1,
    colors: ['Black', 'Grey'],
    description: 'The front panel has a moulded shell, so a crowded metro does not press into the laptop screen. The sleeve is suspended an inch above the base, which is the detail that saves a laptop when the bag is put down hard.',
    specs: [['Capacity', '24 litres'], ['Laptop sleeve', 'Up to 15.6 inch'], ['Fabric', '600D polyester with moulded EVA panel'], ['Zips', 'YKK'], ['Weight', '1.02 kg'], ['Warranty', '1 year on stitching and zips']],
    images: [15, 25, 16, 29],
  },
  {
    slug: 'tapti-14-laptop-bag', name: 'Tapti 14', cat: 'laptop-backpacks',
    subtitle: 'Compact laptop bag for 13 and 14 inch machines',
    price: 2499, mrp: 3199, stock: 36, badge: null, rating: 4.4, reviews: 88, featured: 0,
    colors: ['Slate', 'Sand'],
    description: 'Made for the 13-inch crowd. The sleeve is fleece-lined and the bag sits high on the back, so it does not swing when you cycle. A single side pocket takes a 750 ml bottle and nothing wider.',
    specs: [['Capacity', '19 litres'], ['Laptop sleeve', 'Up to 14 inch'], ['Fabric', 'Recycled 500D polyester'], ['Zips', 'SBS'], ['Weight', '640 g'], ['Warranty', '1 year on stitching and zips']],
    images: [23, 24, 21, 28],
  },
  {
    slug: 'commuter-15-tech-pack', name: 'Commuter 15', cat: 'laptop-backpacks',
    subtitle: 'Tech pack with an organiser panel',
    price: 3299, mrp: 4199, stock: 16, badge: null, rating: 4.5, reviews: 57, featured: 1,
    colors: ['Black'],
    description: 'An organiser panel at the top holds a mouse, two cables, a power bank and a pen without any of it settling at the bottom. The laptop compartment opens flat at security checks, and there is a pass-through for a trolley handle.',
    specs: [['Capacity', '25 litres'], ['Laptop sleeve', 'Up to 15 inch'], ['Fabric', '840D ballistic nylon'], ['Zips', 'YKK'], ['Weight', '1.1 kg'], ['Warranty', '1 year on stitching and zips']],
    images: [25, 15, 17, 11],
  },
  {
    slug: 'nilgiri-16-laptop-pack', name: 'Nilgiri 16', cat: 'laptop-backpacks',
    subtitle: 'Roomier sleeve for 16 inch laptops',
    price: 2199, mrp: 2999, stock: 25, badge: null, rating: 4.1, reviews: 39, featured: 0,
    colors: ['Charcoal', 'Olive'],
    description: 'Sixteen-inch laptops are awkward in most bags, so this sleeve is cut two centimetres wider and padded on all four sides. The rest of the bag is ordinary in a good way: two pockets, a bottle sleeve, and a strap that adjusts without slipping.',
    specs: [['Capacity', '23 litres'], ['Laptop sleeve', 'Up to 16 inch'], ['Fabric', '600D polyester'], ['Zips', 'SBS'], ['Weight', '790 g'], ['Warranty', '1 year on stitching and zips']],
    images: [24, 23, 19, 29],
  },
  {
    slug: 'hardshell-15-laptop-pack', name: 'Hardshell 15', cat: 'laptop-backpacks',
    subtitle: 'Semi-rigid shell for daily travel',
    price: 4299, mrp: 5499, stock: 9, badge: null, rating: 4.8, reviews: 44, featured: 0,
    colors: ['Black', 'Graphite'],
    description: 'A moulded back shell keeps the bag upright when you set it down, and the laptop section is sealed off from the rest with a zip divider. Heavier than the Ridge, and meant for people who travel with two machines.',
    specs: [['Capacity', '26 litres'], ['Laptop sleeve', 'Up to 15 inch, two compartments'], ['Fabric', 'Polycarbonate shell with 600D panels'], ['Zips', 'YKK'], ['Weight', '1.35 kg'], ['Warranty', '2 years on shell and zips']],
    images: [17, 21, 23, 28],
  },
  {
    slug: 'fold-13-sleeve-pack', name: 'Fold 13', cat: 'laptop-backpacks',
    subtitle: 'Fold-flat sleeve pack for a 13 inch laptop',
    price: 1899, mrp: 2399, stock: 33, badge: null, rating: 4.0, reviews: 26, featured: 0,
    colors: ['Black', 'Stone'],
    description: 'A sleeve with straps. It folds flat into a laptop bag when you do not need it, and takes a 13-inch machine, a charger and a notebook when you do. Not the bag for a heavy day.',
    specs: [['Capacity', '12 litres'], ['Laptop sleeve', 'Up to 13 inch'], ['Fabric', 'Ripstop nylon'], ['Zips', 'SBS'], ['Weight', '380 g'], ['Warranty', '1 year on stitching and zips']],
    images: [21, 17, 19, 16],
  },

  // ---------- School backpacks ----------
  {
    slug: 'bachpan-18l-school-bag', name: 'Bachpan 18L', cat: 'school-backpacks',
    subtitle: 'School bag with a padded, shaped back',
    price: 999, mrp: 1499, stock: 64, badge: 'Bestseller', rating: 4.5, reviews: 302, featured: 1,
    colors: ['Blue', 'Red', 'Green'],
    description: 'Shaped back panels and wide straps so the weight sits on the shoulders rather than the lower back. Two bottle pockets, a tiffin compartment at the bottom, and reflective piping on the sides for early-morning walks.',
    specs: [['Capacity', '18 litres'], ['For', 'Classes 3 to 8'], ['Fabric', '600D polyester'], ['Zips', 'SBS, with pull tabs'], ['Weight', '520 g'], ['Warranty', '1 year on stitching and zips']],
    images: [3, 1, 14, 9],
  },
  {
    slug: 'chhota-14l-school-bag', name: 'Chhota 14L', cat: 'school-backpacks',
    subtitle: 'First school bag for smaller children',
    price: 899, mrp: 1299, stock: 51, badge: null, rating: 4.3, reviews: 147, featured: 0,
    colors: ['Yellow', 'Pink', 'Blue'],
    description: 'Light enough for a six-year-old to carry on their own, with a chest strap that stops the bag sliding off. The base is reinforced because this is the bag that gets put down on wet ground.',
    specs: [['Capacity', '14 litres'], ['For', 'Classes 1 to 3'], ['Fabric', '420D polyester'], ['Zips', 'SBS'], ['Weight', '380 g'], ['Warranty', '1 year on stitching and zips']],
    images: [5, 3, 13, 1],
  },
  {
    slug: 'rainbow-20l-school-bag', name: 'Rainbow 20L', cat: 'school-backpacks',
    subtitle: 'Colour-blocked school bag',
    price: 1299, mrp: 1799, stock: 38, badge: null, rating: 4.4, reviews: 96, featured: 1,
    colors: ['Multi', 'Navy'],
    description: 'The colour blocking is stitched from separate panels rather than printed, so it does not peel after a wash. Three compartments, a name tag inside the flap, and a water-resistant coating on the outside.',
    specs: [['Capacity', '20 litres'], ['For', 'Classes 5 to 10'], ['Fabric', '600D polyester, water resistant'], ['Zips', 'SBS'], ['Weight', '560 g'], ['Warranty', '1 year on stitching and zips']],
    images: [1, 3, 9, 14],
  },
  {
    slug: 'sketch-22l-school-bag', name: 'Sketch 22L', cat: 'school-backpacks',
    subtitle: 'School bag with an art-board sleeve',
    price: 1499, mrp: 1999, stock: 27, badge: null, rating: 4.2, reviews: 61, featured: 0,
    colors: ['Grey', 'Navy'],
    description: 'A side sleeve takes an A3 drawing board or a rolled chart, which is the one thing most school bags get wrong. The rest is standard: two compartments, two bottle pockets, and a tiffin pocket that opens from the front.',
    specs: [['Capacity', '22 litres'], ['For', 'Classes 6 to 12'], ['Fabric', '600D polyester'], ['Zips', 'SBS'], ['Weight', '620 g'], ['Warranty', '1 year on stitching and zips']],
    images: [9, 12, 3, 1],
  },
  {
    slug: 'junior-12l-school-pack', name: 'Junior 12L', cat: 'school-backpacks',
    subtitle: 'Small pack for pre-school',
    price: 799, mrp: 1099, stock: 44, badge: null, rating: 4.1, reviews: 73, featured: 0,
    colors: ['Red', 'Blue'],
    description: 'One main pocket, one front pocket, one bottle sleeve. Sized for a change of clothes and a snack box. The zip pulls are large enough for small hands.',
    specs: [['Capacity', '12 litres'], ['For', 'Pre-school to Class 2'], ['Fabric', '420D polyester'], ['Zips', 'SBS, large pulls'], ['Weight', '310 g'], ['Warranty', '1 year on stitching and zips']],
    images: [14, 5, 13, 3],
  },
  {
    slug: 'dino-16l-school-bag', name: 'Dino 16L', cat: 'school-backpacks',
    subtitle: 'Printed school bag, Classes 1 to 4',
    price: 1199, mrp: 1599, stock: 30, badge: null, rating: 4.3, reviews: 118, featured: 0,
    colors: ['Green', 'Blue'],
    description: 'A print that was drawn in-house rather than licensed from a cartoon, so it will not be dated in two years. Padded straps, a bottle pocket on each side, and a base that wipes clean.',
    specs: [['Capacity', '16 litres'], ['For', 'Classes 1 to 4'], ['Fabric', '600D polyester'], ['Zips', 'SBS'], ['Weight', '470 g'], ['Warranty', '1 year on stitching and zips']],
    images: [4, 0, 14, 13],
  },

  // ---------- Student / college ----------
  {
    slug: 'hostel-30l-backpack', name: 'Hostel 30L', cat: 'student-backpacks',
    subtitle: 'Big pack for weekend trips home',
    price: 2399, mrp: 3199, stock: 21, badge: 'Bestseller', rating: 4.6, reviews: 154, featured: 1,
    colors: ['Maroon', 'Black', 'Olive'],
    description: 'Thirty litres with a wide U-shaped opening, so you can pack it flat on a bed instead of stuffing it upright. A separate bottom compartment takes footwear, and the straps tuck away if you would rather carry it by the handle.',
    specs: [['Capacity', '30 litres'], ['Laptop sleeve', 'Up to 15 inch'], ['Fabric', '600D polyester, PU coated'], ['Zips', 'YKK'], ['Weight', '950 g'], ['Warranty', '1 year on stitching and zips']],
    images: [74, 76, 75, 104],
  },
  {
    slug: 'campus-24l-backpack', name: 'Campus 24L', cat: 'student-backpacks',
    subtitle: 'Everyday college pack',
    price: 1899, mrp: 2499, stock: 58, badge: null, rating: 4.3, reviews: 187, featured: 1,
    colors: ['Black', 'Navy', 'Olive'],
    description: 'The bag for a day of lectures: a laptop sleeve, a folder pocket, a bottle pocket, and a small zip pocket on the strap for a metro card. It is not trying to be a travel bag.',
    specs: [['Capacity', '24 litres'], ['Laptop sleeve', 'Up to 15 inch'], ['Fabric', '600D polyester'], ['Zips', 'SBS'], ['Weight', '720 g'], ['Warranty', '1 year on stitching and zips']],
    images: [76, 74, 20, 2],
  },
  {
    slug: 'trek-32l-backpack', name: 'Trek 32L', cat: 'student-backpacks',
    subtitle: 'Trekking pack with a rain cover',
    price: 2799, mrp: 3699, stock: 14, badge: null, rating: 4.5, reviews: 68, featured: 0,
    colors: ['Grey', 'Green'],
    description: 'A proper load-bearing waist belt, which is the difference between a trekking pack and a school bag with big pockets. Comes with a rain cover in a base pocket, and the back panel is a mesh frame rather than foam.',
    specs: [['Capacity', '32 litres'], ['Laptop sleeve', 'None'], ['Fabric', '420D ripstop nylon'], ['Zips', 'YKK'], ['Weight', '1.15 kg'], ['Warranty', '1 year on stitching and zips']],
    images: [7, 10, 8, 12],
  },
  {
    slug: 'canvas-20l-tote-pack', name: 'Canvas 20L', cat: 'student-backpacks',
    subtitle: 'Canvas tote pack with a laptop sleeve',
    price: 1599, mrp: 2099, stock: 35, badge: null, rating: 4.2, reviews: 71, featured: 0,
    colors: ['Natural', 'Black'],
    description: 'Heavy cotton canvas, unlined, with a padded sleeve sewn inside. It creases and softens with use, which is either the point or a problem depending on what you want. Machine washable, cold.',
    specs: [['Capacity', '20 litres'], ['Laptop sleeve', 'Up to 14 inch'], ['Fabric', '16 oz cotton canvas'], ['Zips', 'None, drawstring top'], ['Weight', '690 g'], ['Warranty', '6 months on stitching']],
    images: [75, 104, 2, 74],
  },
  {
    slug: 'nightout-26l-rolltop', name: 'Nightout 26L', cat: 'student-backpacks',
    subtitle: 'Rolltop with a side zip',
    price: 2199, mrp: 2899, stock: 19, badge: 'New', rating: 4.4, reviews: 35, featured: 0,
    colors: ['Black', 'Sand'],
    description: 'A rolltop that you can get into from the side without unrolling the whole thing, which is the reason most rolltops get abandoned. Twenty-six litres expanding to thirty when you need it.',
    specs: [['Capacity', '26 to 30 litres'], ['Laptop sleeve', 'Up to 15 inch'], ['Fabric', '600D polyester with TPU coating'], ['Zips', 'YKK Aquaguard'], ['Weight', '860 g'], ['Warranty', '1 year on stitching and zips']],
    images: [20, 2, 76, 28],
  },
  {
    slug: 'daypack-18l-college', name: 'Daypack 18L', cat: 'student-backpacks',
    subtitle: 'Light pack for a short day',
    price: 1399, mrp: 1799, stock: 42, badge: null, rating: 4.0, reviews: 44, featured: 0,
    colors: ['Black', 'Grey'],
    description: 'A simple pack for days when you are carrying a notebook and a bottle. No laptop sleeve, no organiser, nothing to add weight. Packs down into its own pocket for storage.',
    specs: [['Capacity', '18 litres'], ['Laptop sleeve', 'None'], ['Fabric', '210D ripstop nylon'], ['Zips', 'SBS'], ['Weight', '340 g'], ['Warranty', '1 year on stitching and zips']],
    images: [2, 20, 28, 76],
  },

  // ---------- Ladies purses ----------
  {
    slug: 'anarkali-tote', name: 'Anarkali Tote', cat: 'ladies-purses',
    subtitle: 'Full-grain leather tote with a zip top',
    price: 2899, mrp: 3999, stock: 17, badge: 'Bestseller', rating: 4.7, reviews: 163, featured: 1,
    colors: ['Tan', 'Black', 'Oxblood'],
    description: 'Cut from full-grain leather that will darken where you hold it. Fits a 13-inch laptop, a folder and a water bottle, with a zip top so nothing falls out in an auto. Lined in cotton, with two slip pockets inside.',
    specs: [['Material', 'Full-grain buffalo leather'], ['Dimensions', '38 × 28 × 12 cm'], ['Lining', 'Cotton twill'], ['Closure', 'Zip top'], ['Strap', 'Fixed, 60 cm drop'], ['Warranty', '1 year on hardware and stitching']],
    images: [34, 43, 92, 97],
  },
  {
    slug: 'meena-sling', name: 'Meena Sling', cat: 'ladies-purses',
    subtitle: 'Small leather sling for evenings',
    price: 1699, mrp: 2299, stock: 31, badge: null, rating: 4.4, reviews: 89, featured: 1,
    colors: ['Black', 'Tan', 'Red'],
    description: 'A phone, a card holder, keys and a lipstick. That is the whole brief. The strap is adjustable down to a short shoulder length, and the flap closes on a hidden magnet rather than a buckle.',
    specs: [['Material', 'Pebbled leather'], ['Dimensions', '22 × 15 × 7 cm'], ['Lining', 'Polyester'], ['Closure', 'Magnetic flap'], ['Strap', 'Adjustable, 45 to 60 cm'], ['Warranty', '1 year on hardware and stitching']],
    images: [96, 93, 41, 95],
  },
  {
    slug: 'kantha-satchel', name: 'Kantha Satchel', cat: 'ladies-purses',
    subtitle: 'Hand-stitched satchel with a shoulder strap',
    price: 3499, mrp: 4799, stock: 8, badge: null, rating: 4.8, reviews: 47, featured: 0,
    colors: ['Brown', 'Grey'],
    description: 'The front panel is stitched by hand in the kantha style, so no two are identical. Under it is a structured satchel that holds a small laptop and a folder. Made in a partner workshop in Indirapuram that has been doing this since the eighties.',
    specs: [['Material', 'Vegetable-tanned leather'], ['Dimensions', '30 × 24 × 11 cm'], ['Lining', 'Handloom cotton'], ['Closure', 'Buckle flap'], ['Strap', 'Detachable, adjustable'], ['Warranty', '1 year on hardware and stitching']],
    images: [35, 30, 39, 36],
  },
  {
    slug: 'bandhani-mini', name: 'Bandhani Mini', cat: 'ladies-purses',
    subtitle: 'Small box bag in printed canvas',
    price: 1299, mrp: 1799, stock: 39, badge: null, rating: 4.2, reviews: 58, featured: 0,
    colors: ['Pink', 'Blue'],
    description: 'A boxy little bag with a printed canvas body and leather corners that take the wear. Holds a phone, a wallet and keys, with a top handle and a detachable sling strap.',
    specs: [['Material', 'Printed canvas with leather trim'], ['Dimensions', '20 × 14 × 8 cm'], ['Lining', 'Polyester'], ['Closure', 'Zip'], ['Strap', 'Top handle plus detachable sling'], ['Warranty', '6 months on hardware']],
    images: [100, 95, 93, 34],
  },
  {
    slug: 'kolhapuri-hobo', name: 'Kolhapuri Hobo', cat: 'ladies-purses',
    subtitle: 'Slouchy leather hobo',
    price: 2199, mrp: 2999, stock: 23, badge: null, rating: 4.3, reviews: 66, featured: 0,
    colors: ['Tan', 'Black'],
    description: 'A soft hobo that folds flat when empty and holds a surprising amount when full. The single strap sits on the shoulder without slipping, and the inside has one zip pocket and two slips.',
    specs: [['Material', 'Soft milled leather'], ['Dimensions', '34 × 26 × 10 cm'], ['Lining', 'Cotton twill'], ['Closure', 'Zip top'], ['Strap', 'Single, 55 cm drop'], ['Warranty', '1 year on hardware and stitching']],
    images: [92, 98, 34, 44],
  },
  {
    slug: 'ikkat-box-bag', name: 'Ikkat Box Bag', cat: 'ladies-purses',
    subtitle: 'Structured box bag with a top handle',
    price: 2499, mrp: 3299, stock: 15, badge: 'New', rating: 4.5, reviews: 29, featured: 0,
    colors: ['Red', 'Black'],
    description: 'A structured bag with a woven ikkat panel and a leather frame, for weddings and for the office. Holds a phone, a wallet, keys and a small pouch. Comes with a detachable shoulder strap.',
    specs: [['Material', 'Handwoven ikkat with leather frame'], ['Dimensions', '24 × 18 × 10 cm'], ['Lining', 'Cotton'], ['Closure', 'Turn lock'], ['Strap', 'Top handle plus detachable shoulder strap'], ['Warranty', '1 year on hardware and stitching']],
    images: [93, 97, 101, 100],
  },

  // ---------- Men's purses ----------
  {
    slug: 'bifold-classic-wallet', name: 'Bifold Classic', cat: 'mens-purses',
    subtitle: 'Six-card bifold in buffalo leather',
    price: 899, mrp: 1299, stock: 72, badge: 'Bestseller', rating: 4.6, reviews: 412, featured: 1,
    colors: ['Brown', 'Black', 'Tan'],
    description: 'Six card slots, two note compartments and a coin pocket that actually opens wide. Cut from the same buffalo leather as our bags, and it will take about a month to stop being stiff.',
    specs: [['Material', 'Buffalo leather'], ['Dimensions', '11 × 9 cm, folded'], ['Card slots', '6'], ['Note compartments', '2'], ['RFID', 'No'], ['Warranty', '1 year on stitching']],
    images: [80, 85, 82, 91],
  },
  {
    slug: 'ridge-card-holder', name: 'Ridge Card Holder', cat: 'mens-purses',
    subtitle: 'Slim card holder for four cards',
    price: 599, mrp: 899, stock: 88, badge: null, rating: 4.4, reviews: 233, featured: 1,
    colors: ['Black', 'Tan'],
    description: 'Four cards, a folded note, and nothing else. It sits flat in a front pocket, which is the whole reason to own one. The edges are burnished and stitched by hand.',
    specs: [['Material', 'Full-grain leather'], ['Dimensions', '10 × 7 cm'], ['Card slots', '4 plus centre pocket'], ['Note compartment', '1, centre'], ['RFID', 'No'], ['Warranty', '1 year on stitching']],
    images: [79, 87, 80, 88],
  },
  {
    slug: 'traveller-zip-wallet', name: 'Traveller Zip Wallet', cat: 'mens-purses',
    subtitle: 'Zip-around wallet with a passport slot',
    price: 1199, mrp: 1699, stock: 41, badge: null, rating: 4.5, reviews: 97, featured: 0,
    colors: ['Brown', 'Black'],
    description: 'A zip-around that takes a passport, boarding pass and cards in one place, so you are not hunting through a bag at the counter. Holds Indian and most international passports.',
    specs: [['Material', 'Buffalo leather'], ['Dimensions', '19 × 10 cm, open'], ['Card slots', '8'], ['Note compartments', '2'], ['RFID', 'No'], ['Warranty', '1 year on stitching and zips']],
    images: [85, 91, 80, 77],
  },
  {
    slug: 'sling-mini-leather', name: 'Sling Mini', cat: 'mens-purses',
    subtitle: 'Small leather sling for phone and keys',
    price: 1499, mrp: 1999, stock: 26, badge: null, rating: 4.3, reviews: 54, featured: 0,
    colors: ['Black', 'Brown'],
    description: 'A crossbody for days when a wallet and a phone are all you are carrying. One zip pocket, one slip pocket, and a strap that adjusts from chest to waist.',
    specs: [['Material', 'Pebbled leather'], ['Dimensions', '20 × 12 × 5 cm'], ['Card slots', '3'], ['Note compartments', '1'], ['Strap', 'Adjustable, 90 to 130 cm'], ['Warranty', '1 year on hardware and stitching']],
    images: [40, 42, 90, 88],
  },
  {
    slug: 'long-wallet-zip', name: 'Long Wallet', cat: 'mens-purses',
    subtitle: 'Long wallet that takes Indian notes unfolded',
    price: 1299, mrp: 1799, stock: 33, badge: null, rating: 4.2, reviews: 61, featured: 0,
    colors: ['Black', 'Brown'],
    description: 'Two thousand rupee notes fit without folding, which is not true of most wallets. Twelve card slots, a zip pocket for coins, and a slim enough profile to sit in an inside jacket pocket.',
    specs: [['Material', 'Buffalo leather'], ['Dimensions', '19 × 10 cm, folded'], ['Card slots', '12'], ['Note compartments', '2'], ['RFID', 'No'], ['Warranty', '1 year on stitching and zips']],
    images: [91, 85, 87, 82],
  },
  {
    slug: 'weekender-pouch', name: 'Weekender Pouch', cat: 'mens-purses',
    subtitle: 'Zip pouch for cables and travel papers',
    price: 1699, mrp: 2299, stock: 20, badge: null, rating: 4.1, reviews: 38, featured: 0,
    colors: ['Brown', 'Black'],
    description: 'A leather pouch that holds a charger, two cables, a passport and a pen. It goes in a backpack on weekdays and gets carried on its own at the weekend.',
    specs: [['Material', 'Buffalo leather'], ['Dimensions', '24 × 14 × 6 cm'], ['Card slots', '2'], ['Note compartments', '1'], ['Closure', 'Zip'], ['Warranty', '1 year on stitching and zips']],
    images: [42, 88, 40, 87],
  },

  // ---------- Tiffins ----------
  {
    slug: 'dabba-3-tier-steel', name: 'Dabba 3-Tier Steel', cat: 'tiffins',
    subtitle: 'Three stacked steel containers with a clip frame',
    price: 899, mrp: 1299, stock: 56, badge: 'Bestseller', rating: 4.5, reviews: 268, featured: 1,
    colors: ['Steel'],
    description: 'Three 350 ml containers in a stainless frame with a locking clip, so the whole thing lifts out as one piece. The seal is silicone, replaceable, and does not hold onto the smell of last night’s sabzi.',
    specs: [['Capacity', '3 × 350 ml'], ['Material', '304 stainless steel'], ['Leak resistance', 'Silicone gasket, not for liquids'], ['Microwave', 'No'], ['Dishwasher', 'Yes, top rack'], ['Warranty', '6 months on the clip frame']],
    images: [111, 109, 118, 115],
  },
  {
    slug: 'dabba-glass-2-tier', name: 'Dabba Glass 2-Tier', cat: 'tiffins',
    subtitle: 'Two glass containers in a canvas sleeve',
    price: 1199, mrp: 1599, stock: 34, badge: null, rating: 4.4, reviews: 121, featured: 1,
    colors: ['Natural'],
    description: 'Two 500 ml borosilicate containers with clip lids, in a canvas sleeve with a handle. Microwave safe, freezer safe, and you can see what is inside without opening it. Heavier than steel, and it does not take on colour.',
    specs: [['Capacity', '2 × 500 ml'], ['Material', 'Borosilicate glass, bamboo lids'], ['Leak resistance', 'Yes, silicone seal'], ['Microwave', 'Yes, without the lid'], ['Dishwasher', 'Yes'], ['Warranty', '6 months on lids']],
    images: [115, 111, 123, 128],
  },
  {
    slug: 'bento-square', name: 'Bento Square', cat: 'tiffins',
    subtitle: 'Single box with a divider',
    price: 749, mrp: 999, stock: 62, badge: null, rating: 4.2, reviews: 89, featured: 0,
    colors: ['Grey', 'Blue'],
    description: 'One box, one removable divider, one clip lid. Enough for a roti and a sabzi, or a salad and a side. Fits in a school bag sideways without leaking, which we tested with dal.',
    specs: [['Capacity', '800 ml'], ['Material', 'Food-grade PP with steel inner'], ['Leak resistance', 'Yes'], ['Microwave', 'Yes, lid off'], ['Dishwasher', 'Yes'], ['Warranty', '6 months']],
    images: [128, 116, 112, 111],
  },
  {
    slug: 'dabba-insulated', name: 'Dabba Insulated', cat: 'tiffins',
    subtitle: 'Insulated box that keeps food warm till lunch',
    price: 1499, mrp: 1999, stock: 18, badge: 'New', rating: 4.6, reviews: 42, featured: 0,
    colors: ['Steel', 'Black'],
    description: 'Double-walled steel that holds heat for about four hours, which is the gap between leaving home and lunch. Two 400 ml tiers, a carry handle, and a strap that clips onto a backpack.',
    specs: [['Capacity', '2 × 400 ml'], ['Material', 'Double-walled 304 steel'], ['Heat retention', 'About 4 hours'], ['Microwave', 'No'], ['Dishwasher', 'Hand wash only'], ['Warranty', '1 year on the body']],
    images: [109, 118, 128, 115],
  },
  {
    slug: 'snack-box-trio', name: 'Snack Box Trio', cat: 'tiffins',
    subtitle: 'Three small boxes in one sleeve',
    price: 699, mrp: 949, stock: 47, badge: null, rating: 4.0, reviews: 57, featured: 0,
    colors: ['Multi'],
    description: 'Three 250 ml boxes for fruit, nuts and a sandwich, in a sleeve that keeps them together. The lids are colour-coded so you can tell them apart without opening them.',
    specs: [['Capacity', '3 × 250 ml'], ['Material', 'Food-grade PP'], ['Leak resistance', 'Yes'], ['Microwave', 'Yes, lid off'], ['Dishwasher', 'Yes'], ['Warranty', '6 months']],
    images: [116, 112, 111, 123],
  },
  {
    slug: 'steel-tiffin-4-tier', name: 'Steel Tiffin 4-Tier', cat: 'tiffins',
    subtitle: 'Four-tier tiffin for a full lunch',
    price: 1099, mrp: 1499, stock: 29, badge: null, rating: 4.3, reviews: 74, featured: 0,
    colors: ['Steel'],
    description: 'Four 300 ml tiers with a folding handle, for people who take dal, sabzi, roti and something sweet separately. The tiers stack in any order and the handle folds flat for storage.',
    specs: [['Capacity', '4 × 300 ml'], ['Material', '304 stainless steel'], ['Leak resistance', 'Silicone gasket'], ['Microwave', 'No'], ['Dishwasher', 'Yes, top rack'], ['Warranty', '6 months on the handle']],
    images: [118, 111, 109, 128],
  },

  // ---------- Water bottles ----------
  {
    slug: 'jal-750-steel-bottle', name: 'Jal 750 Steel', cat: 'water-bottles',
    subtitle: 'Single-wall steel bottle with a screw cap',
    price: 649, mrp: 899, stock: 84, badge: 'Bestseller', rating: 4.5, reviews: 341, featured: 1,
    colors: ['Steel', 'Black', 'Green'],
    description: 'A plain single-wall bottle that fits a school bag pocket and a car cup holder. The cap has a silicone ring that does not come loose, and the mouth is wide enough to put ice in.',
    specs: [['Capacity', '750 ml'], ['Material', '304 stainless steel'], ['Insulation', 'None'], ['Weight', '240 g'], ['Dishwasher', 'Yes'], ['Warranty', '6 months']],
    images: [46, 56, 50, 52],
  },
  {
    slug: 'jal-1l-insulated', name: 'Jal 1L Insulated', cat: 'water-bottles',
    subtitle: 'Double-walled bottle, cold for 24 hours',
    price: 1299, mrp: 1799, stock: 37, badge: null, rating: 4.6, reviews: 158, featured: 1,
    colors: ['Black', 'Blue', 'Sand'],
    description: 'Holds cold water for a full day and hot chai for six hours. Double-walled steel, powder-coated so it does not slip in a wet hand, and a lid that opens one-handed.',
    specs: [['Capacity', '1 litre'], ['Material', 'Double-walled 304 steel'], ['Insulation', 'Cold 24 h, hot 6 h'], ['Weight', '520 g'], ['Dishwasher', 'Hand wash only'], ['Warranty', '1 year']],
    images: [50, 46, 55, 140],
  },
  {
    slug: 'pahadi-flask-500', name: 'Pahadi Flask 500', cat: 'water-bottles',
    subtitle: 'Compact insulated flask for a commute',
    price: 899, mrp: 1299, stock: 45, badge: null, rating: 4.3, reviews: 96, featured: 0,
    colors: ['Green', 'Steel'],
    description: 'Five hundred millilitres, insulated, with a cup lid that doubles as a tumbler. Small enough for a laptop bag side pocket, which is where most flasks fail to fit.',
    specs: [['Capacity', '500 ml'], ['Material', 'Double-walled 304 steel'], ['Insulation', 'Cold 18 h, hot 5 h'], ['Weight', '340 g'], ['Dishwasher', 'Hand wash only'], ['Warranty', '1 year']],
    images: [133, 134, 52, 48],
  },
  {
    slug: 'neel-copper-1l', name: 'Neel Copper 1L', cat: 'water-bottles',
    subtitle: 'Copper bottle, 1 litre',
    price: 749, mrp: 999, stock: 52, badge: null, rating: 4.1, reviews: 112, featured: 0,
    colors: ['Copper'],
    description: 'Copper, unlined, with a lacquer finish on the outside only. It will develop a patina, which is normal. Hand wash with lemon and salt when the inside darkens.',
    specs: [['Capacity', '1 litre'], ['Material', '99.7% copper'], ['Insulation', 'None'], ['Weight', '310 g'], ['Dishwasher', 'No'], ['Warranty', '6 months']],
    images: [55, 48, 53, 58],
  },
  {
    slug: 'sprint-700-bottle', name: 'Sprint 700', cat: 'water-bottles',
    subtitle: 'Light bottle for school and sport',
    price: 549, mrp: 799, stock: 66, badge: null, rating: 4.0, reviews: 78, featured: 0,
    colors: ['Blue', 'Red', 'Green'],
    description: 'Light enough that a child will actually carry it. Pull-top cap, one-hand opening, and a loop that clips onto a bag strap. Not insulated.',
    specs: [['Capacity', '700 ml'], ['Material', 'Tritan, BPA free'], ['Insulation', 'None'], ['Weight', '150 g'], ['Dishwasher', 'Yes, top rack'], ['Warranty', '6 months']],
    images: [48, 45, 53, 58],
  },
  {
    slug: 'termos-1l-flask', name: 'Termos 1L', cat: 'water-bottles',
    subtitle: 'Vacuum flask with a cup lid',
    price: 1099, mrp: 1499, stock: 24, badge: null, rating: 4.4, reviews: 63, featured: 0,
    colors: ['Steel', 'Black'],
    description: 'The old-fashioned kind: a vacuum flask with a screw cup on top, for tea on a long drive or hot water at a site. Holds heat for eight hours, which is more than the double-walled bottles manage.',
    specs: [['Capacity', '1 litre'], ['Material', 'Double-walled 304 steel'], ['Insulation', 'Hot 8 h, cold 24 h'], ['Weight', '620 g'], ['Dishwasher', 'Hand wash only'], ['Warranty', '1 year']],
    images: [134, 132, 140, 137],
  },
];

const REVIEW_TEXTS = [
  ['Aditi R.', 5, 'Used it daily for three months. The zip still runs smooth and the straps have not flattened.'],
  ['Rohit M.', 4, 'Good bag for the price. The bottle pocket is tight for a 1 litre bottle, so keep that in mind.'],
  ['Sneha K.', 5, 'Ordered on a Tuesday, got it on Thursday in Pune. Packaging was plain cardboard, no plastic.'],
  ['Vikram S.', 4, 'Stitching is neat. I wish the laptop sleeve was a little deeper, my 15.6 inch sits high.'],
  ['Priya N.', 5, 'Bought it for my brother. He carries it to coaching and back and it still looks new.'],
  ['Arjun T.', 3, 'Decent, but the colour is darker than the photo. Charcoal is nearly black.'],
  ['Meera J.', 5, 'Second one I have bought. The first is still going after two years.'],
  ['Karan B.', 4, 'Does what it says. Nothing fancy, which is what I wanted.'],
  ['Farah A.', 5, 'The flat front pocket is the reason I bought it and it is genuinely useful.'],
  ['Deepak V.', 4, 'Holds a lot more than it looks like it would.'],
];

function seededRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function iso(daysAgo, hour) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour == null ? 11 : hour, Math.floor((daysAgo * 37) % 60), 0, 0);
  return d.toISOString();
}

function seed(db) {
  const existing = db.prepare('SELECT COUNT(*) AS c FROM products').get();
  if (existing.c > 0) return { skipped: true };

  const now = nowIso();
  const insertCat = db.prepare('INSERT INTO categories (slug,name,short_name,blurb,image,position) VALUES (?,?,?,?,?,?)');
  const catIds = {};
  for (const c of CATEGORIES) {
    const r = insertCat.run(c.slug, c.name, c.short_name, c.blurb, c.image, c.position);
    catIds[c.slug] = Number(r.lastInsertRowid);
  }

  const insertProduct = db.prepare(`INSERT INTO products
    (slug,name,category_id,subtitle,description,price,mrp,stock,badge,rating,review_count,colors,sizes,specs,featured,active,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)`);
  const insertImage = db.prepare('INSERT INTO product_images (product_id,path,alt,position) VALUES (?,?,?,?)');

  const productIds = [];
  PRODUCTS.forEach((p, i) => {
    const created = iso(90 - i, 10);
    const r = insertProduct.run(
      p.slug, p.name, catIds[p.cat], p.subtitle, p.description, p.price, p.mrp, p.stock,
      p.badge || null, p.rating, p.reviews, JSON.stringify(p.colors || []), JSON.stringify(p.sizes || []),
      JSON.stringify(p.specs || []), p.featured ? 1 : 0, created
    );
    const pid = Number(r.lastInsertRowid);
    productIds.push({ id: pid, ...p });
    p.images.forEach((idx, pos) => {
      insertImage.run(pid, P(idx), `${p.name} — view ${pos + 1}`, pos);
    });
  });

  // reviews
  const insertReview = db.prepare('INSERT INTO reviews (product_id,user_id,name,rating,body,status,created_at) VALUES (?,?,?,?,?,?,?)');
  const rnd = seededRandom(42);
  productIds.forEach((p, i) => {
    const n = 4 + Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) {
      const [name, rating, body] = REVIEW_TEXTS[Math.floor(rnd() * REVIEW_TEXTS.length)];
      insertReview.run(p.id, null, name, rating, body, 'published', iso(Math.floor(rnd() * 60) + 1, 15));
    }
  });

  db.exec('UPDATE products SET review_count = (SELECT COUNT(*) FROM reviews WHERE reviews.product_id = products.id)');

  // admin + demo customer
  const insertAdmin = db.prepare('INSERT INTO admin_users (email,name,password_hash,role,created_at) VALUES (?,?,?,?,?)');
  insertAdmin.run('admin@thaila.in', 'Ritika Bansal', hashPassword(process.env.ADMIN_PASSWORD || 'Admin@12345'), 'owner', now);
  insertAdmin.run('ops@thaila.in', 'Suresh Yadav', hashPassword('Ops@12345'), 'staff', now);

  const insertUser = db.prepare('INSERT INTO users (email,name,phone,password_hash,created_at) VALUES (?,?,?,?,?)');
  const ur = insertUser.run('demo@thaila.in', 'Shivam Jain', '+91 82609 73845', hashPassword('Demo@12345'), iso(120, 9));
  const userId = Number(ur.lastInsertRowid);
  db.prepare('INSERT INTO addresses (user_id,label,name,phone,line1,line2,city,state,pincode,is_default) VALUES (?,?,?,?,?,?,?,?,?,1)')
    .run(userId, 'Home', 'Shivam Jain', '+91 82609 73845', 'B-42, Sector 62', 'Near Metro Gate 2', 'Noida', 'Uttar Pradesh', '201309');

  // extra customers for admin
  const extraUsers = [
    ['ananya.rao@example.com', 'Ananya Rao', 'Bengaluru', 'Karnataka', '560095'],
    ['rahul.mehta@example.com', 'Rahul Mehta', 'Mumbai', 'Maharashtra', '400058'],
    ['sana.qureshi@example.com', 'Sana Qureshi', 'Hyderabad', 'Telangana', '500081'],
    ['joseph.mathew@example.com', 'Joseph Mathew', 'Kochi', 'Kerala', '682024'],
    ['nikhil.desai@example.com', 'Nikhil Desai', 'Ahmedabad', 'Gujarat', '380015'],
    ['pooja.verma@example.com', 'Pooja Verma', 'Jaipur', 'Rajasthan', '302017'],
  ];
  const customerIds = [userId];
  for (const [email, name, city, state, pin] of extraUsers) {
    const r = insertUser.run(email, name, null, hashPassword('Customer@123'), iso(80, 12));
    customerIds.push(Number(r.lastInsertRowid));
    db.prepare('INSERT INTO addresses (user_id,label,name,phone,line1,line2,city,state,pincode,is_default) VALUES (?,?,?,?,?,?,?,?,?,1)')
      .run(Number(r.lastInsertRowid), 'Home', name, '+91 90000 00000', '12, MG Road', '', city, state, pin);
  }

  // coupons
  const insertCoupon = db.prepare('INSERT INTO coupons (code,type,value,min_cart,expires_at,usage_limit,used_count,active,note) VALUES (?,?,?,?,?,?,?,?,?)');
  const future = new Date(Date.now() + 30 * 864e5).toISOString();
  insertCoupon.run('WELCOME10', 'percent', 10, 999, future, 500, 37, 1, 'First order discount');
  insertCoupon.run('DABBA150', 'flat', 150, 1499, future, 200, 12, 1, 'Tiffin and bottle orders');
  insertCoupon.run('DIWALI25', 'percent', 25, 2499, new Date(Date.now() - 20 * 864e5).toISOString(), 300, 214, 1, 'Expired festival coupon');

  // historical orders
  const insertOrder = db.prepare(`INSERT INTO orders
    (number,user_id,email,name,phone,line1,line2,city,state,pincode,subtotal,discount,shipping,total,status,payment_status,payment_method,coupon_code,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insertItem = db.prepare('INSERT INTO order_items (order_id,product_id,name,variant,unit_price,qty,line_total,image) VALUES (?,?,?,?,?,?,?,?)');
  const insertEvent = db.prepare('INSERT INTO order_events (order_id,status,note,actor,at) VALUES (?,?,?,?,?)');

  const cities = [
    ['Noida', 'Uttar Pradesh', '201301'], ['New Delhi', 'Delhi', '110024'], ['Gurugram', 'Haryana', '122001'],
    ['Lucknow', 'Uttar Pradesh', '226010'], ['Pune', 'Maharashtra', '411038'], ['Bengaluru', 'Karnataka', '560034'],
    ['Mumbai', 'Maharashtra', '400058'], ['Hyderabad', 'Telangana', '500081'], ['Jaipur', 'Rajasthan', '302017'],
    ['Chennai', 'Tamil Nadu', '600042'], ['Kolkata', 'West Bengal', '700019'], ['Indore', 'Madhya Pradesh', '452010'],
  ];
  const statuses = ['delivered', 'delivered', 'delivered', 'shipped', 'processing', 'pending', 'cancelled', 'returned'];
  const names = ['Ananya Rao', 'Rahul Mehta', 'Sana Qureshi', 'Joseph Mathew', 'Nikhil Desai', 'Pooja Verma', 'Shivam Jain', 'Kavya Iyer', 'Aman Gupta', 'Ritu Sharma'];

  let orderSeq = 1;
  const totalOrders = 96;
  for (let i = 0; i < totalOrders; i++) {
    const daysAgo = Math.floor(Math.pow(rnd(), 0.8) * 89) + 1;
    const created = iso(daysAgo, 9 + Math.floor(rnd() * 12));
    const status = statuses[Math.floor(rnd() * statuses.length)];
    const itemCount = 1 + Math.floor(rnd() * 2);
    const picked = [];
    let subtotal = 0;
    for (let k = 0; k < itemCount; k++) {
      const p = productIds[Math.floor(rnd() * productIds.length)];
      if (picked.find((x) => x.id === p.id)) continue;
      const qty = 1 + (rnd() > 0.82 ? 1 : 0);
      picked.push({ ...p, qty });
      subtotal += p.price * qty;
    }
    const useCoupon = rnd() > 0.78 && subtotal >= 999;
    const discount = useCoupon ? Math.min(Math.round(subtotal * 0.1), 400) : 0;
    const shipping = subtotal - discount >= 1499 ? 0 : 79;
    const total = subtotal - discount + shipping;
    const city = cities[Math.floor(rnd() * cities.length)];
    const name = names[Math.floor(rnd() * names.length)];
    const number = 'THL-' + String(24100 + orderSeq).padStart(5, '0');
    orderSeq++;
    const paymentStatus = status === 'cancelled' ? (rnd() > 0.5 ? 'refunded' : 'unpaid') : 'paid';
    const or = insertOrder.run(
      number, customerIds[Math.floor(rnd() * customerIds.length)], `${name.split(' ')[0].toLowerCase()}${i}@example.com`,
      name, '+91 98' + String(10000000 + Math.floor(rnd() * 89999999)), 'House 12, Sector 4', 'Near park',
      city[0], city[1], city[2], subtotal, discount, shipping, total, status, paymentStatus,
      rnd() > 0.35 ? 'upi' : 'card', useCoupon ? 'WELCOME10' : null, created, created
    );
    const oid = Number(or.lastInsertRowid);
    for (const it of picked) {
      insertItem.run(oid, it.id, it.name, it.colors && it.colors[0] ? it.colors[0] : null, it.price, it.qty, it.price * it.qty, P(it.images[0]));
    }
    insertEvent.run(oid, 'placed', 'Order placed', 'storefront', created);
    if (['processing', 'shipped', 'delivered', 'returned'].includes(status)) insertEvent.run(oid, 'processing', 'Packed at Indirapuram warehouse', 'ops', created);
    if (['shipped', 'delivered', 'returned'].includes(status)) insertEvent.run(oid, 'shipped', 'Handed to Delhivery', 'ops', created);
    if (['delivered', 'returned'].includes(status)) insertEvent.run(oid, 'delivered', 'Delivered', 'system', created);
    if (status === 'returned') insertEvent.run(oid, 'returned', 'Return received at warehouse', 'ops', created);
    if (status === 'cancelled') insertEvent.run(oid, 'cancelled', 'Cancelled by customer before dispatch', 'customer', created);
  }

  const settings = db.prepare('INSERT INTO settings (key,value) VALUES (?,?)');
  settings.run('store_name', 'Thaila');
  settings.run('support_email', 'help@thaila.in');
  settings.run('support_phone', '+91 120 400 1188');
  settings.run('free_shipping_threshold', '1499');
  settings.run('shipping_fee', '79');
  settings.run('razorpay_mode', 'test');

  return { skipped: false, products: productIds.length, orders: totalOrders };
}

module.exports = { seed, CATEGORIES, PRODUCTS };
