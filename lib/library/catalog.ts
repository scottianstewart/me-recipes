/**
 * Every ingredient the planner understands, with the package it is actually sold in.
 *
 * One line each:
 *   key | name | aisle | unit | units per package | package | price | colour | keeps | aliases | conversions
 *
 * keeps: 0 = use it this week, 1 = lasts in the fridge or cupboard, 2 = freeze the rest
 * conversions: other units people write, expressed in this ingredient's unit (cup=4 means 1 cup is 4 units)
 *
 * Prices come from Trader Joe's price lists, December 2026 (clubtraderjoes.com and grocerydetective.com,
 * mostly a Los Angeles store). A ~ marks a guess for something not on those lists. Correct prices from
 * your receipts, and take the ~ off when you do.
 * Eggs, butter, cheese, meat, sauce, bread, tortillas, shrimp, rice and short pasta are Costco packs (see COSTCO below), priced from
 * warehouserunner.com and other 2026 reports. Long pasta is the bronze-cut kind at about $3 a pound.
 */
const RAW = `
onion|yellow onion|produce|each|1|1 onion|1.19|#E9C46A|1|onion,onions,white onion|cup=1
red-onion|red onion|produce|each|1|1 onion|~1.29|#8E3B63|0||cup=1
green-onion|green onions|produce|stalk|8|1 bunch|1.29|#5FA052|0|scallion,scallions,green onion|cup=8,bunch=8
garlic|garlic|produce|clove|10|1 head|~0.79|#EFE6CF|1|garlic cloves|head=10,tsp=1,tbsp=3
ginger|ginger|produce|inch|8|4 oz pack, peeled|3.49|#D9B36C|1|fresh ginger|tbsp=1
potato|potatoes|produce|lb|5|5 lb bag|4.99|#D8B26A|1|potato,russet potatoes,yukon gold potatoes|each=0.5,oz=0.0625
red-potato|petite red potatoes|produce|lb|1.5|24 oz bag|3.79|#B5534F|1|red potatoes,baby potatoes|oz=0.0625
sweet-potato|sweet potatoes|produce|lb|0.6|1 sweet potato|0.99|#E07A2F|1|sweet potato|each=0.6,oz=0.0625
carrot|carrots|produce|each|10|2 lb bag|1.99|#F08A24|1|carrot|cup=2,lb=5
celery|celery|produce|rib|8|1 bunch|~2.49|#A9C77B|0||stalk=1,stalks=1,cup=2,each=1
cabbage|green cabbage|produce|head|1|1 head|~4.49|#B9D48B|1|cabbage|cup=0.125,each=1
coleslaw|coleslaw mix|produce|oz|9|9 oz bag|2.49|#B9D48B|0|coleslaw|cup=2.5
broccoli|broccoli|produce|head|1|1 head|~2.49|#3F7D3A|0|broccoli florets|cup=0.4,lb=1.2,each=1
cauliflower|cauliflower|produce|head|1|1 head|~4.49|#EDE7D3|0|cauliflower florets|cup=0.2,each=1
bok-choy|baby bok choy|produce|each|4|1 bag|~2.99|#7FA65A|0|bok choy|
spinach|baby spinach|produce|oz|6|6 oz bag|1.99|#2F7A45|0|spinach|cup=1
kale|kale|produce|bunch|1|1 bunch|~1.99|#2C5E3F|0||cup=0.2
romaine|romaine|produce|head|3|3 pack|2.99|#8CB85C|0|lettuce,romaine lettuce|cup=0.2,each=1
bell-pepper|bell peppers|produce|each|3|3 pack|3.99|#D8392B|0|bell pepper,red bell pepper,green bell pepper|cup=1
jalapeno|jalapeño|produce|each|1|1 pepper|~0.49|#4B8B3B|0|jalapeno,jalapenos,jalapeños|
tomato|tomatoes|produce|each|1|1 tomato|~0.99|#E0412F|0|tomato,roma tomatoes|cup=1.5
cherry-tomato|cherry tomatoes|produce|cup|2|12 oz pack|4.99|#E8503A|0|grape tomatoes|pint=2
cucumber|cucumber|produce|each|1|1 cucumber|~1.49|#7DB36A|0||cup=0.5
zucchini|zucchini|produce|each|3|1.5 lb pack|2.49|#5C9447|0||cup=0.6
shiitake|shiitake mushrooms|produce|oz|3.5|3.5 oz pack|~4.49|#A88460|0||cup=2.3,lb=16
mushroom|mushrooms|produce|oz|8|8 oz pack|2.69|#C9AE8C|0|mushroom,cremini mushrooms|cup=3,lb=16
avocado|avocado|produce|each|1|1 avocado|~1.49|#7E9F3A|0|avocados|
lime|limes|produce|each|1|1 lime|~0.69|#A4C93F|0|lime,lime juice|tbsp=0.5,cup=8
lemon|lemons|produce|each|1|1 lemon|~0.79|#F7D94C|0|lemon,lemon juice|tbsp=0.35,cup=5.6
cilantro|cilantro|produce|bunch|1|1 bunch|~1.49|#4F9A4A|0|fresh cilantro|cup=0.5,tbsp=0.03
asparagus|asparagus|produce|lb|1|1 bunch|~4.49|#6F9A45|0||oz=0.0625
rosemary|fresh rosemary|produce|tbsp|4|1 small pack|~2.99|#5B7F55|0|rosemary|tsp=0.333
fresh-basil|fresh basil|produce|cup|0.75|1 small pack|~2.99|#3F8A46|0||tbsp=0.0625
parsley|parsley|produce|bunch|1|1 bunch|~1.49|#3E8646|0|fresh parsley|cup=0.5,tbsp=0.03
apple|apples|produce|each|9|4 lb bag of Fuji|5.97|#D64545|1|apple|
banana|bananas|produce|each|8|3 lb bunch|1.65|#F3D250|0|banana|
orange|oranges|produce|each|8|3 lb bag|~5.49|#F6962B|1|orange,mandarins|
green-bean|green beans|produce|oz|12|12 oz bag|~3.49|#5E9E4C|0||lb=16,cup=4
squash|butternut squash|produce|each|1|1 squash|~4.49|#EBA13C|1||

chicken-thigh|boneless chicken thighs|meat|lb|5|5 lb organic at $5.99 a lb|~29.95|#E9B79A|2|chicken thighs|oz=0.0625,each=0.25
chicken-breast|chicken breasts|meat|lb|5|5 lb organic at $5.99 a lb|~29.95|#F0C7B0|2|chicken breast,chicken|oz=0.0625,each=0.6,cup=0.35
bone-in-chicken-thigh|bone-in chicken thighs|meat|lb|6|6 lb at $1.79 a lb|~10.74|#DDA27E|2||oz=0.0625,each=0.33
rotisserie-chicken|rotisserie chicken|meat|cup|4|1 chicken, about 3 lb|4.99|#C98A50|2||each=4
chicken-sausage|cooked chicken sausage|meat|oz|12|12 oz pack|4.29|#B9674A|2|chicken sausage|lb=16,each=3
pork-tenderloin|pork tenderloin|meat|lb|1.25|1 tenderloin|~8.49|#D08A7C|2||oz=0.0625,each=1.25
whole-chicken|whole chicken|meat|each|1|1 chicken, about 4 lb|~11.99|#DFA06F|0||lb=0.2
drumstick|chicken drumsticks|meat|lb|6|6 lb organic at $1.99 a lb|11.94|#D99B6C|2|drumsticks|each=0.27
ground-beef|ground beef|meat|lb|6|6 lb at $5.99 a lb|35.94|#A33B34|2|lean ground beef|oz=0.0625
ground-turkey|ground turkey|meat|lb|6.8|4 packs, 1.7 lb each|23.00|#D9A08E|2||oz=0.0625
pork-shoulder|pork shoulder|meat|lb|4|4 lb roast|~13.49|#C9796B|2|pork butt|
pork-chop|boneless pork chops|meat|lb|1.5|1.5 lb pack|~7.49|#D98F80|2|pork chops,pork chop|each=0.375
italian-sausage|Italian sausage|meat|lb|1|1 lb pack|6.99|#B5523F|2|sausage|oz=0.0625,each=0.2
pepperoni|pepperoni|meat|oz|5|5 oz pack|3.99|#A8322A|1||cup=6
smoked-sausage|smoked sausage|meat|oz|13|13 oz rope|~5.49|#9C4632|1|kielbasa,andouille|lb=16
bacon|bacon|meat|slice|64|4 x 1 lb packs|~21.49|#C2553F|2||oz=1
deli-turkey|sliced deli turkey|meat|oz|8|1 pack|5.99|#D9A08E|0||lb=16
salami|salami|meat|oz|8|8 oz pack|~5.99|#A33B3B|2|genoa salami,hard salami|lb=16
deli-ham|sliced deli ham|meat|oz|8|1 pack|4.99|#E58F8B|0||lb=16
ham|ham steak|meat|oz|8|8 oz steak|~4.99|#E58F8B|1|ham|cup=5,lb=16
beef-chuck|beef chuck|meat|lb|3|3 lb roast at $7.95 a lb|~23.85|#8E2F2B|2|stew beef,stewing beef,chuck roast|oz=0.0625
sirloin|sirloin steak|meat|lb|1|1 lb steak|~11.49|#8E2F2B|2|steak,flank steak|oz=0.0625
salmon|frozen wild salmon fillets|meat|lb|3|3 lb bag|42.84|#E9805F|2|salmon|each=0.375,oz=0.0625
tilapia|frozen tilapia fillets|meat|lb|2|2 lb bag|~12.49|#D7DEE0|2|tilapia,white fish,cod|each=0.25,oz=0.0625
shrimp|frozen shrimp|meat|lb|2|2 lb bag, raw, tail off|14.16|#F4A08A|2|shrimp|oz=0.0625

egg|eggs|dairy|each|24|2 dozen|~5.49|#F6C445|1|egg,large eggs|
milk|milk|dairy|cup|8|half gallon|~2.99|#F2F2EC|0|whole milk|tbsp=0.0625
butter|butter|dairy|tbsp|64|4 x 8 oz grass-fed|10.99|#F9E08A|2|unsalted butter|cup=16,stick=8
cheddar|cheddar|dairy|oz|32|2 lb block, sharp|~6.49|#F5A623|1|cheddar cheese,mexican cheese|cup=4,lb=16
monterey-jack|Monterey Jack|dairy|oz|12|12 oz bag, shredded pepper jack|3.99|#F6E3A8|1|monterey jack cheese|cup=4,lb=16
italian-cheese|shredded Italian cheese blend|dairy|oz|12|12 oz bag|4.29|#F2E6BE|2|italian cheese blend|cup=4,lb=16
tortellini|refrigerated tortellini|dairy|oz|10|10 oz pack|3.29|#EFD79A|2|tortellini|
ricotta|ricotta|dairy|oz|16|16 oz tub|3.99|#FAF6EA|0|ricotta cheese|cup=8
cottage-cheese|cottage cheese|dairy|oz|16|16 oz tub|2.99|#F8F5EC|0||cup=8
mozzarella|mozzarella|dairy|oz|80|2 bags, 2.5 lb each, shredded|12.14|#F4EEDD|2|mozzarella cheese|cup=4,lb=16
parmesan|parmesan|dairy|oz|16|1 lb Parmigiano Reggiano, shredded|17.99|#EBD595|1|parmesan cheese,pecorino romano,pecorino|cup=3,tbsp=0.2
feta|feta|dairy|oz|6|6 oz tub|3.29|#F3F0E6|0|feta cheese|cup=5
sour-cream|sour cream|dairy|cup|2|16 oz tub|2.49|#F5F1E8|0||tbsp=0.0625
yogurt|plain Greek yogurt|dairy|cup|4|32 oz tub|5.49|#EFF1EC|0|greek yogurt,plain yogurt|tbsp=0.0625
cream-cheese|cream cheese|dairy|oz|8|8 oz block|1.99|#F7F0E0|1||tbsp=0.5
cream|heavy cream|dairy|cup|2|16 oz carton|4.99|#F8EFDA|0|whipping cream|tbsp=0.0625
tofu|extra-firm tofu|dairy|oz|14|14 oz block|~2.99|#F1E9D6|0|tofu,firm tofu|lb=16

corn-tortilla|corn tortillas|bakery|each|12|10 oz pack|1.99|#EBCB74|1||
flour-tortilla|flour tortillas|bakery|each|40|2 packs of 20, 8 inch|5.93|#EFD9B0|2|tortillas|
bread|sandwich bread|bakery|slice|34|2 loaves of Dave's Killer Bread|9.54|#D9A864|2|bread|each=1
bun|burger buns|bakery|each|8|8 pack|2.99|#DDA45A|2|buns,hamburger buns|
french-bread|French bread|bakery|loaf|1|1 baguette|1.99|#D9A864|2|baguette|each=1
naan|naan|bakery|each|4|4 pack|~4.49|#E8C48F|2||
pita|pita|bakery|each|6|6 pack|~3.49|#E9CFA0|2|pita bread|
pizza-dough|pizza dough|bakery|lb|1|1 lb bag|~1.99|#EED9B5|2||oz=0.0625

black-bean|black beans|cans|can|1|15.5 oz can|0.99|#3A2A35|2||cup=0.65
pinto-bean|pinto beans|cans|can|1|15.5 oz can|~1.19|#B98563|2||cup=0.65
white-bean|white beans|cans|can|1|15.5 oz can|~1.19|#EBE0C6|2|cannellini beans,great northern beans|cup=0.65
kidney-bean|kidney beans|cans|can|1|15.5 oz can|1.19|#7B2430|2||cup=0.65
chickpea|chickpeas|cans|can|1|15.5 oz can|1.19|#DDBB7D|2|garbanzo beans|cup=0.65
diced-tomato|diced tomatoes|cans|can|8|8 x 14.5 oz cans, organic|6.97|#D94B36|2||
whole-tomato|whole peeled tomatoes|cans|can|6|3 x 28 oz San Marzano|~12.99|#D2432F|2|whole tomatoes,san marzano tomatoes|
rotel|diced tomatoes with green chiles|cans|can|1|14.5 oz can|1.99|#D9583A|2|rotel|
japanese-bbq|Japanese barbecue sauce|cans|cup|2|17 oz bottle|~7.99|#5A2E1B|1|japanese bbq sauce|tbsp=0.0625
pizza-sauce|pizza sauce|cans|jar|1|1 jar|1.99|#C23B28|2||
miso|white miso paste|cans|tbsp|8.5|5.3 oz tub|2.99|#D8B36A|1|miso,miso paste|cup=16
oyster-sauce|oyster sauce|cans|tbsp|17|9 oz bottle|~3.99|#3E2A20|1||cup=16
teriyaki|teriyaki sauce|cans|cup|2.3|21 oz bottle of Soyaki|3.99|#4A2A1C|1||tbsp=0.0625
pickled-jalapeno|pickled jalapeños|cans|cup|1.5|12 oz jar|~2.49|#8FA04A|1|pickled jalapenos|
vodka|vodka|cans|tbsp|3.4|50 ml mini bottle|~2.49|#E8EEF0|1||cup=16
wine|red or white wine|cans|cup|0.8|187 ml mini bottle|~2.99|#6E1F35|1|red wine,white wine,dry white wine|
curry-roux|Japanese curry blocks|cans|box|1|1 box|~4.99|#8A5A24|2|curry roux,japanese curry roux,curry blocks|
mirin|mirin|cans|tbsp|20|10 oz bottle|~4.49|#D8A54A|1||cup=16
sake|cooking sake|cans|tbsp|20|10 oz bottle|~5.99|#E9E4D2|1|sake|cup=16
tomato-sauce|plain tomato sauce|cans|can|1|8 oz can|~0.99|#C8402E|2|tomato sauce|cup=1
sherry|sherry cooking wine|cans|tbsp|25|13 oz bottle|~4.49|#B98A4E|1||cup=16
crushed-tomato|crushed tomatoes|cans|can|1|28 oz can, San Marzano|~4.99|#C93A2B|2||
tomato-paste|tomato paste|cans|tbsp|10|6 oz can|0.99|#A92A22|2||can=10
vodka-sauce|jarred vodka sauce|cans|cup|3|24 oz jar of Rao's|~8.99|#D9785A|0|vodka sauce|
alfredo|jarred alfredo sauce|cans|cup|1.75|15 oz jar of Rao's|~8.99|#F3EBD3|0|alfredo sauce|
marinara|marinara sauce|cans|cup|7|2 x 28 oz jars of Rao's|11.93|#C8432C|1|pasta sauce|
coconut-milk|coconut milk|cans|can|1|13.5 oz can|~2.49|#F3F1EA|2||
tuna|canned tuna|cans|can|1|5 oz can|1.99|#CFA58F|2|tuna|
canned-salmon|canned salmon|cans|can|1|14.75 oz can|~5.49|#EE8F72|2||
salsa-verde|salsa verde|cans|cup|2|16 oz jar|~3.49|#8FA646|1|green salsa|tbsp=0.0625
salsa|salsa|cans|cup|1.5|12 oz jar|2.99|#CF3F2A|1||tbsp=0.0625
enchilada-sauce|red enchilada sauce|cans|can|1.2|12 oz bottle|~2.99|#B2331F|2|enchilada sauce|cup=0.8
green-chile|diced green chiles|cans|can|1|4 oz can|~1.49|#86A64A|2|green chiles|
olive|black or kalamata olives|cans|cup|1|1 jar|~2.49|#443248|1|olives,kalamata olives|
jam|jam|cans|cup|4.25|2 jars, 24 oz each, strawberry|8.69|#7A2342|1|jelly,strawberry jam,grape jelly|tbsp=0.0625
peanut-butter|peanut butter|cans|cup|1.75|16 oz jar|2.49|#C68A45|1||tbsp=0.0625
ranch-mix|ranch seasoning mix|cans|packet|1|1 packet|~1.49|#C9CDA0|2|ranch seasoning,ranch dressing mix|
au-jus|au jus gravy mix|cans|packet|1|1 packet|~1.49|#7A4B2A|2|brown gravy mix|
pepperoncini|pepperoncini|cans|each|20|16 oz jar|~3.49|#B9BE4A|1|pepperoncini peppers|
hummus|hummus|dairy|oz|10|10 oz tub|~3.99|#E3CC9E|0||cup=8,tbsp=0.5
pesto|pesto|cans|tbsp|16|8 oz tub|3.99|#6E8F2F|1||cup=16
bbq-sauce|barbecue sauce|cans|cup|1.75|18 oz bottle|2.99|#7C2B1B|1|bbq sauce|tbsp=0.0625
curry-paste|red curry paste|cans|tbsp|8|4 oz jar|~4.49|#C4401F|1||
refried-bean|refried beans|cans|can|1|16 oz can|1.19|#A9785A|2|refried pinto beans|
taco-seasoning|taco seasoning|cans|tbsp|4|1.3 oz packet|1.19|#B5532A|1||
baked-bean|baked beans|cans|can|1|28 oz can|~2.99|#8A4A25|2||

rice|long-grain white rice|dry|cup|56.25|25 lb bag of jasmine|27.00|#F4EFE2|1|white rice,rice,jasmine rice|
short-rice|Japanese short-grain rice|dry|cup|4.5|2 lb bag|~2.99|#F6F1E4|1|short grain rice,sushi rice|
brown-rice|brown rice|dry|cup|4.5|2 lb bag|~2.99|#CDB48A|1||
short-pasta|short pasta|dry|oz|105.6|6 bags of Garofalo, mixed shapes|11.59|#F2D27E|1|short pasta,casarecce,gemelli|lb=16
shells|medium shell pasta|dry|oz|17.6|1 bag|1.93|#F2D27E|1|shell pasta,shells|lb=16
rigatoni|rigatoni|dry|oz|17.6|1 bag|1.93|#F0CC74|1||lb=16
ziti|ziti|dry|oz|17.6|1 bag|1.93|#F2D27E|1||lb=16
fettuccine|fettuccine|dry|oz|16|1 lb bronze-cut|3.00|#F2D27E|1||lb=16
rotini|rotini|dry|oz|17.6|1 bag|1.93|#F2D27E|1||lb=16
jumbo-shells|jumbo pasta shells|dry|oz|12|12 oz box|~3.49|#F2D27E|1|jumbo shells|lb=16
lasagna-noodle|lasagna noodles|dry|each|18|1 lb box|~2.99|#F2D27E|1||
yeast|instant yeast|dry|tsp|6.75|3 packets|~1.99|#C9AE84|1||
spaghetti|spaghetti|dry|oz|16|1 lb bronze-cut|3.00|#F2D27E|1|spaghetti or tonnarelli,linguine|lb=16
penne|penne|dry|oz|17.6|1 bag|1.93|#F0CC74|1|pasta|lb=16
elbow|elbow macaroni|dry|oz|17.6|1 bag|1.93|#F3CF70|1|macaroni|lb=16,cup=4
egg-noodle|egg noodles|dry|oz|12|12 oz bag|~2.49|#F2CF66|1||lb=16
orzo|orzo|dry|oz|16|1 lb bronze-cut|3.00|#F1DDA0|1||cup=7,lb=16
udon|udon noodles|dry|oz|9.5|9.5 oz pack|~3.49|#EFE3C8|1|udon|
buldak|Buldak ramen|dry|pack|5|5 packs|~7.99|#E58A8A|1|buldak,spicy ramen|each=1
ramen|rice ramen noodles|dry|cake|12|12 cakes, Lotus Foods|9.34|#F0D68C|1|ramen noodles,instant ramen noodles|each=1,pack=1
seaweed|seaweed snacks|dry|pack|20|20 small packs, gimMe|11.24|#3F5B45|1|roasted seaweed,seaweed snack|each=1
cracker|crackers|dry|oz|61|18 sleeves of Ritz|9.51|#DDB06B|1|ritz crackers|
pb-pretzel|peanut butter pretzels|dry|oz|55|55 oz tub|9.78|#A9713C|1|peanut butter filled pretzels|
rice-noodle|rice noodles|dry|oz|14|14 oz box|~3.99|#F1ECDF|1||
lentil|brown lentils|dry|cup|2.25|16 oz bag|1.99|#8B6B3E|1|lentils,green lentils|
red-lentil|red lentils|dry|cup|2.25|1 lb bag|~3.49|#EE8B52|1||
couscous|couscous|dry|cup|1.5|1 box|1.99|#EBCF8D|1||
oat|rolled oats|dry|cup|13|42 oz tub|~4.99|#D8C29A|1|oats,old-fashioned oats|
cereal|Honey Bunches of Oats|dry|oz|50|50 oz box, 2 bags|7.93|#D9A441|1|cereal|cup=1.5
breadcrumb|breadcrumbs|dry|cup|3.5|7 oz box of panko|2.19|#D4A35E|1|panko|tbsp=0.0625
cornbread-mix|cornbread mix|dry|box|1|8.5 oz box|~0.99|#F0BE45|1||
tortilla-chip|tortilla chips|dry|oz|11|11 oz bag|~3.49|#E9B949|1||
peanut|roasted peanuts|dry|oz|16|16 oz jar|~3.49|#C99558|1|peanuts|cup=5

breakfast-sausage|Applegate breakfast sausage|frozen|link|10|7 oz box, 10 links|6.99|#A8623F|2|breakfast sausage,breakfast sausage links|each=1
orange-chicken|Trader Joe's orange chicken|frozen|oz|22|22 oz bag|~5.49|#E8862E|2|orange chicken,mandarin orange chicken|lb=16
taquito|frozen taquitos|frozen|each|12|16 oz box|4.49|#D9A24E|2|taquitos|
pepper-onion|frozen peppers and onions|frozen|oz|14|14 oz bag|~2.99|#D05A3A|2||lb=16
ravioli|cheese ravioli|dairy|oz|10|10 oz pack|3.29|#F0D9A0|2|cheese ravioli,ravioli|lb=16
meatballs|frozen meatballs|frozen|oz|16|16 oz bag|6.49|#8A4B38|2|meatballs|lb=16
pea|frozen peas|frozen|cup|3.5|16 oz bag|1.99|#6DB04E|2|peas|
corn|frozen corn|frozen|cup|3.5|16 oz bag|2.29|#F8CC3A|2|corn,corn kernels|can=1.5
frozen-broccoli|frozen broccoli florets|frozen|oz|12|12 oz bag|~2.49|#3F7D3A|2|frozen broccoli|lb=16
frozen-green-bean|frozen green beans|frozen|oz|24|24 oz bag|2.49|#5E9E4C|2||lb=16
frozen-udon|frozen sanuki udon|frozen|each|5|5 pack, from an Asian market|~5.99|#EFE3C8|2|frozen udon,sanuki udon|
frozen-veg|frozen mixed vegetables|frozen|oz|12|12 oz bag|~2.49|#8FA94A|2|frozen vegetables,mixed vegetables|lb=16
pea-carrot|frozen peas and carrots|frozen|oz|12|12 oz bag|~2.49|#C99A3A|2|peas and carrots|lb=16
edamame|frozen shelled edamame|frozen|cup|2|10 oz bag|~2.99|#86BF5A|2||

oil|olive oil|staple|tbsp|0||0||1|extra virgin olive oil|
veg-oil|neutral oil|staple|tbsp|0||0||1|vegetable oil,canola oil|
sesame-oil|sesame oil|staple|tsp|0||0||1||
salt|salt|staple|tsp|0||0||1|kosher salt,salt and pepper,sea salt|
pepper|black pepper|staple|tsp|0||0||1|ground black pepper|
cumin|ground cumin|staple|tsp|0||0||1|cumin|
chili-powder|chili powder|staple|tsp|0||0||1||
paprika|smoked paprika|staple|tsp|0||0||1|paprika|
oregano|dried oregano|staple|tsp|0||0||1|oregano|
italian|Italian seasoning|staple|tsp|0||0||1||
thyme|dried thyme|staple|tsp|0||0||1|thyme|
curry|curry powder|staple|tsp|0||0||1||
turmeric|ground turmeric|staple|tsp|0||0||1|turmeric|
garam|garam masala|staple|tsp|0||0||1||
cinnamon|ground cinnamon|staple|tsp|0||0||1|cinnamon|
flakes|red pepper flakes|staple|tsp|0||0||1||
garlic-powder|garlic powder|staple|tsp|0||0||1||
onion-powder|onion powder|staple|tsp|0||0||1||
cayenne|cayenne pepper|staple|tsp|0||0||1|cayenne|
sage|dried sage|staple|tsp|0||0||1|sage|
ginger-powder|ground ginger|staple|tsp|0||0||1|ginger powder|
steak-seasoning|steak seasoning|staple|tsp|0||0||1||
seasoning-salt|seasoning salt|staple|tsp|0||0||1|seasoned salt|
baking-soda|baking soda|staple|tsp|0||0||1||
water|water|staple|cup|0||0||1||tbsp=0.0625
basil|dried basil|staple|tsp|0||0||1|basil|
dried-parsley|dried parsley|staple|tsp|0||0||1||
cornmeal|cornmeal|staple|tbsp|0||0||1||
broth|broth (Better Than Bouillon)|staple|cup|0||0||1|broth,chicken or vegetable broth,chicken broth,vegetable broth,beef broth,chicken stock,vegetable stock,beef stock|
worcestershire|Worcestershire sauce|staple|tsp|0||0||1||tbsp=3
soy|soy sauce|staple|tbsp|0||0||1||
balsamic|balsamic vinegar|staple|tbsp|0||0||1||
vinegar|rice or cider vinegar|staple|tbsp|0||0||1|vinegar,rice vinegar,cider vinegar,red wine vinegar|
honey|honey|staple|tbsp|0||0||1||
sugar|sugar|staple|tbsp|0||0||1|white sugar,granulated sugar|
brown-sugar|brown sugar|staple|tbsp|0||0||1||
cornstarch|cornstarch|staple|tbsp|0||0||1||
flour|flour|staple|tbsp|0||0||1|all-purpose flour|
baking-powder|baking powder|staple|tsp|0||0||1||
mayo|mayonnaise|staple|tbsp|0||0||1|mayo|
mustard|Dijon mustard|staple|tsp|0||0||1|mustard|
ketchup|ketchup|staple|tbsp|0||0||1||
hot-sauce|hot sauce|staple|tsp|0||0||1|sriracha|
`;

/** What comes from Costco: things that keep, or that freeze. */
export const COSTCO = new Set([
  "egg", "butter", "parmesan", "cheddar", "marinara", "whole-tomato", "diced-tomato", "short-pasta", "bacon",
  "chicken-breast", "chicken-thigh", "drumstick", "bone-in-chicken-thigh", "ground-beef", "bread",
  "mozzarella", "flour-tortilla", "shrimp", "beef-chuck", "ground-turkey", "rice",
  "ramen", "seaweed", "cracker", "pb-pretzel", "jam",
  "apple", "banana", "cereal", "rotisserie-chicken", "salmon",
]);

/** Shapes that all come out of the same Costco box. */
const FROM_BOX: Record<string, string> = Object.fromEntries(
  ["shells", "rigatoni", "ziti", "rotini", "penne", "elbow"].map((k) => [k, "short-pasta"])
);

export type Aisle = "produce" | "meat" | "dairy" | "bakery" | "cans" | "dry" | "frozen" | "staple";

export interface CatalogItem {
  key: string;
  name: string;
  aisle: Aisle;
  unit: string;
  packSize: number;
  packLabel: string;
  price: number;
  /** True when the price is a guess, not from a store list. */
  guess: boolean;
  /** Sold in warehouse packs that last for weeks. */
  bulk: boolean;
  /** The package this comes out of, when that's a different item. */
  stock: string;
  color: string;
  keeps: 0 | 1 | 2;
  aliases: string[];
  convert: Record<string, number>;
}

export const AISLES: { key: Aisle; label: string }[] = [
  { key: "produce", label: "Produce" },
  { key: "meat", label: "Meat and fish" },
  { key: "dairy", label: "Dairy and eggs" },
  { key: "bakery", label: "Bread and tortillas" },
  { key: "cans", label: "Cans and jars" },
  { key: "dry", label: "Pasta, rice and dry goods" },
  { key: "frozen", label: "Frozen" },
];

export const CATALOG: Record<string, CatalogItem> = {};

for (const line of RAW.split("\n")) {
  if (!line.trim()) continue;
  const [key, name, aisle, unit, size, label, price, color, keeps, aliases, conv] = line.split("|");
  const convert: Record<string, number> = {};
  for (const c of (conv || "").split(",").filter(Boolean)) {
    const [u, n] = c.split("=");
    convert[u] = Number(n);
  }
  CATALOG[key] = {
    key,
    name,
    aisle: aisle as Aisle,
    unit,
    packSize: Number(size),
    packLabel: label,
    price: Number(price.replace("~", "")),
    guess: price.startsWith("~"),
    bulk: COSTCO.has(key),
    stock: FROM_BOX[key] ?? key,
    color: color || "#CFC9D1",
    keeps: Number(keeps) as 0 | 1 | 2,
    aliases: [name.toLowerCase(), ...(aliases || "").split(",").filter(Boolean)],
    convert,
  };
}
