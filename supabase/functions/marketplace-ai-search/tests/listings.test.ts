import { distinctSearchQueries, parseAi, parseFunpayOffers, parsePlayerokCards, parsePlayerokDetails } from '../index.ts';

Deno.test('Search variants ignore duplicates after normalization and retain likely completions', () => {
  const terms = distinctSearchQueries('fortn', ['fortn', 'Fortnite', 'Fortnite game', 'Fortnite Battle Royale', 'Fortnite Save the World'], 2);
  if (terms.length !== 2 || terms[0] !== 'Fortnite' || terms[1] !== 'Fortnite Battle Royale') throw new Error(`Unexpected unique query variants: ${terms.join(', ')}`);
});

Deno.test('AI query understanding accepts only short string search variants and known Steam IDs', () => {
  const result = parseAi(JSON.stringify({
    category: 'games', productIds: [11, 999, '12'], searchQueries: ['Hollow Knight: Silksong', '  hollow knight  ', 'hollow knight', 42, '', 'x'.repeat(120)], summary: 'Понял опечатку.',
  }), new Set([11]));
  if (result.productIds.length !== 1 || result.productIds[0] !== 11) throw new Error('AI may select only known catalog IDs.');
  if (result.searchQueries.length !== 3 || result.searchQueries[0] !== 'Hollow Knight: Silksong' || result.searchQueries[1] !== 'hollow knight' || result.searchQueries[2].length !== 80) throw new Error('Search variants should be sanitized, deduplicated, and capped.');
});

Deno.test('FunPay parser returns a concrete offer with seller and displayed price', () => {
  const html = `<a class="tc-item" href="/lots/offer?id=123456">
    <div class="tc-desc">Hades Steam key · Global</div>
    <div class="tc-user"><div class="pseudo-a" data-href="/users/99887/"><span class="media-user-name">seller_one</span></div><span class="rating-count">(248)</span></div>
    <div class="tc-price">£4.99</div>
    <img class="tc-image" src="https://sfunpay.com/img/hades.jpg">
  </a>`;
  const offers = parseFunpayOffers(html, 'Hades', 'Hades game key');
  if (offers.length !== 1) throw new Error(`Expected one FunPay listing, got ${offers.length}`);
  const offer = offers[0];
  if (offer.url !== 'https://funpay.com/lots/offer?id=123456') throw new Error('Expected a direct FunPay offer URL.');
  if (offer.price !== '£4.99' || offer.priceCurrency !== 'GBP') throw new Error(`Unexpected offer price: ${offer.price}`);
  if (offer.imageUrl !== 'https://sfunpay.com/img/hades.jpg') throw new Error(`Expected a safe FunPay product image, got ${offer.imageUrl}`);
  if (offer.sellerName !== 'seller_one' || offer.sellerReviews !== 248 || offer.sellerUrl !== 'https://funpay.com/users/99887/') throw new Error('Expected seller name and review count.');
});

Deno.test('FunPay game category does not make unrelated card titles look relevant', () => {
  const html = `<a class="tc-item" href="/lots/offer?id=123456">
    <div class="tc-desc">Unrelated item with no game match</div>
    <span class="media-user-name">seller_one</span><div class="tc-price">£4.99</div>
  </a>`;
  const offers = parseFunpayOffers(html, 'Hades', 'Hades key');
  if (offers.length) throw new Error('An unrelated FunPay title must not pass just because its category matched.');
});

Deno.test('FunPay listing is retained when public seller label is unavailable', () => {
  const html = `<a class="tc-item" href="/lots/offer?id=555">
    <div class="tc-desc">Hades Steam key Global</div><div class="tc-price">£3.50</div>
  </a>`;
  const offers = parseFunpayOffers(html, 'Hades', 'Hades key');
  if (offers.length !== 1 || offers[0].sellerName) throw new Error('Expected a relevant offer even if its seller label is missing.');
});

Deno.test('Playerok parser keeps a larger set of matching listings rather than truncating at five', () => {
  const html = Array.from({ length: 12 }, (_, index) => `<div class="product-card"><a href="/products/hades-key-${index}">Hades Steam key edition ${index}</a><span>${100 + index} ₽</span></div>`).join('');
  const cards = parsePlayerokCards(html, 'Hades Steam key');
  if (cards.length !== 10) throw new Error(`Expected ten matching candidates, got ${cards.length}`);
});

Deno.test('Playerok listing detail includes the public seller, rating and live price', () => {
  const html = `<h1>Hades Deluxe Steam key</h1><meta property="product:price:amount" content="1290">
    <meta property="og:image" content="https://playerok.com/images/hades.jpg">
    <a href="/profile/ExampleSeller/reviews"><span>5.0 1 234 отзывов</span></a>`;
  const offer = parsePlayerokDetails(html, 'hades-deluxe-key', 'Hades Deluxe Steam key', '1 290 ₽');
  if (!offer) throw new Error('Expected a Playerok seller offer.');
  if (offer.price !== '1290 ₽' || offer.priceCurrency !== 'RUB') throw new Error(`Unexpected Playerok price: ${offer.price}`);
  if (offer.imageUrl !== 'https://playerok.com/images/hades.jpg') throw new Error(`Expected a safe Playerok image, got ${offer.imageUrl}`);
  const unsafeImage = parsePlayerokDetails(html.replace('https://playerok.com/images/hades.jpg', 'https://attacker.example/fake.jpg'), 'hades-deluxe-key', 'Hades Deluxe Steam key', '1 290 ₽');
  if (unsafeImage?.imageUrl !== null) throw new Error('Expected off-site image URLs to be rejected.');
  if (offer.sellerName !== 'ExampleSeller' || offer.sellerRating !== 5 || offer.sellerReviews !== 1234 || offer.sellerUrl !== 'https://playerok.com/profile/ExampleSeller/reviews') throw new Error('Expected structured seller profile details.');
});

Deno.test('Playerok detail parser keeps a matching offer when the seller profile is absent', () => {
  const html = `<h1>Hades Deluxe Steam key</h1><meta property="product:price:amount" content="1290">`;
  const offer = parsePlayerokDetails(html, 'hades-deluxe-key', 'Hades Deluxe Steam key', '1 290 ₽');
  if (!offer || offer.title !== 'Hades Deluxe Steam key' || offer.sellerName) throw new Error('Expected a title-and-price offer without requiring seller markup.');
});

Deno.test('Playerok parser extracts only matching individual product cards and prices', () => {
  const html = `<div class="product-card"><a href="/products/hades-deluxe-key">Hades Deluxe Edition Steam key</a><span>1 290 ₽</span></div>
    <div class="product-card"><a href="/products/another-game">Another game key</a><span>99 ₽</span></div>`;
  const cards = parsePlayerokCards(html, 'Hades');
  if (cards.length !== 1 || cards[0].slug !== 'hades-deluxe-key') throw new Error('Expected only the Hades listing.');
  if (!cards[0].price.includes('1 290') || !cards[0].price.includes('₽')) throw new Error(`Unexpected Playerok price: ${cards[0].price}`);
});
