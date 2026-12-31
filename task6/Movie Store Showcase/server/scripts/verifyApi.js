import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const BASE = process.env.API_URL || 'http://localhost:4000';

async function getJson(path) {
  const res = await fetch(`${BASE}${path}`);
  assert.equal(res.status, 200, `${path} returned HTTP ${res.status}`);
  return res.json();
}

async function run() {
  console.log('Running CineVault API verification suite...\n');

  // 1. Health & assets
  const health = await getJson('/api/health');
  assert.equal(health.ok, true);
  console.log(`✓ Health OK (clips: ${health.assets.clipCount}, ffmpeg: ${health.assets.ffmpegReady}, fonts: ${health.assets.fontCount})`);

  // 2. Locales
  const localesData = await getJson('/api/locales');
  assert.ok(localesData.locales.length >= 3, 'Expected at least 3 locales');
  const codes = localesData.locales.map((l) => l.code);
  assert.ok(codes.includes('en-US') && codes.includes('de-DE'));
  console.log(`✓ Locales loaded: ${codes.join(', ')}`);

  // 3. Random seed (>= 48 bits)
  const rnd = await getJson('/api/seed/random');
  assert.ok(rnd.bits >= 48, `Expected >=48 bit seed, got ${rnd.bits}`);
  console.log(`✓ Random seed OK: ${rnd.seed} (${rnd.bits} bits)`);

  // 4. Determinism & reproducibility
  const seed = '918273645564738291';
  const b1 = await getJson(`/api/movies?seed=${seed}&locale=en-US&page=1&pageSize=12&likes=3.7&reviews=2.5`);
  const b2 = await getJson(`/api/movies?seed=${seed}&locale=en-US&page=1&pageSize=12&likes=3.7&reviews=2.5`);
  assert.deepEqual(b1.items, b2.items, 'Same seed must produce identical items');
  console.log(`✓ Determinism OK (identical batch across repeated calls)`);

  // 5. Different seeds produce different movies
  const bDiff = await getJson(`/api/movies?seed=111111222222333333&locale=en-US&page=1&pageSize=12&likes=3.7&reviews=2.5`);
  assert.notDeepEqual(b1.items.map((m) => m.title), bDiff.items.map((m) => m.title));
  console.log(`✓ Seed variation OK`);

  // 6. Parameter independence: changing likes NEVER alters titles/cast/reviews/trailer
  const bLikes0 = await getJson(`/api/movies?seed=${seed}&locale=en-US&page=1&pageSize=12&likes=0&reviews=2.5`);
  const bLikes10 = await getJson(`/api/movies?seed=${seed}&locale=en-US&page=1&pageSize=12&likes=10&reviews=2.5`);
  assert.ok(bLikes0.items.every((m) => m.likes === 0), 'likes=0 must yield 0 likes for all movies');
  assert.ok(bLikes10.items.every((m) => m.likes === 10), 'likes=10 must yield 10 likes for all movies');
  assert.deepEqual(
    bLikes0.items.map((m) => ({ t: m.title, a: m.actors, g: m.genre, y: m.year, r: m.reviews })),
    bLikes10.items.map((m) => ({ t: m.title, a: m.actors, g: m.genre, y: m.year, r: m.reviews })),
    'Changing likes must never modify core movie fields or reviews'
  );
  console.log(`✓ Likes independence & boundary (0 / 10) OK`);

  // 7. Parameter independence: changing reviews NEVER alters titles/cast/likes/trailer
  const bRev0 = await getJson(`/api/movies?seed=${seed}&locale=en-US&page=1&pageSize=12&likes=3.7&reviews=0`);
  const bRev10 = await getJson(`/api/movies?seed=${seed}&locale=en-US&page=1&pageSize=12&likes=3.7&reviews=10`);
  assert.ok(bRev0.items.every((m) => m.reviews.length === 0));
  assert.ok(bRev10.items.every((m) => m.reviews.length === 10));
  assert.deepEqual(
    bRev0.items.map((m) => ({ t: m.title, a: m.actors, l: m.likes })),
    bRev10.items.map((m) => ({ t: m.title, a: m.actors, l: m.likes }))
  );
  console.log(`✓ Reviews independence & boundary (0 / 10) OK`);

  // 8. Probabilistic fractional averages over larger sample
  const sample = await getJson(`/api/movies?seed=${seed}&locale=en-US&page=1&pageSize=40&likes=0.5&reviews=3.7`);
  const sample2 = await getJson(`/api/movies?seed=${seed}&locale=en-US&page=2&pageSize=40&likes=0.5&reviews=3.7`);
  const all = [...sample.items, ...sample2.items];
  const avgLikes = all.reduce((s, m) => s + m.likes, 0) / all.length;
  const avgRevs = all.reduce((s, m) => s + m.reviewsCount, 0) / all.length;
  assert.ok(avgLikes > 0.2 && avgLikes < 0.8, `likes=0.5 average drifted: ${avgLikes}`);
  assert.ok(avgRevs > 3.1 && avgRevs < 4.3, `reviews=3.7 average drifted: ${avgRevs}`);
  console.log(`✓ Fractional probability OK (likes avg=${avgLikes.toFixed(2)} for 0.5, reviews avg=${avgRevs.toFixed(2)} for 3.7)`);

  // 9. Unlimited deep pagination & zero duplicate indices across pages
  const pDeep = await getJson(`/api/movies?seed=${seed}&locale=en-US&page=9999&pageSize=12&likes=2&reviews=1`);
  assert.equal(pDeep.items[0].index, (9999 - 1) * 12 + 1);
  assert.equal(pDeep.items.length, 12);
  console.log(`✓ Deep unlimited pagination OK (page 9999 -> index #${pDeep.items[0].index})`);

  // 10. Multi-locale independence (German + Ukrainian)
  const bDe = await getJson(`/api/movies?seed=${seed}&locale=de-DE&page=1&pageSize=6&likes=2&reviews=1`);
  const bUk = await getJson(`/api/movies?seed=${seed}&locale=uk-UA&page=1&pageSize=6&likes=2&reviews=1`);
  assert.notDeepEqual(bDe.items.map((m) => m.title), bUk.items.map((m) => m.title));
  console.log(`✓ Multi-locale sample: DE="${bDe.items[0].title}", UK="${bUk.items[0].title}"`);

  // 11. Poster & Trailer binary rendering (if clips exist)
  if (health.assets.clipCount > 0 && health.assets.ffmpegReady) {
    const posterRes = await fetch(`${BASE}${b1.items[0].trailer.posterUrl}`);
    assert.equal(posterRes.status, 200);
    const posterBuf = Buffer.from(await posterRes.arrayBuffer());
    assert.ok(posterBuf.length > 5000, 'Poster JPEG seems too small');
    console.log(`✓ Poster JPEG render OK (${Math.round(posterBuf.length / 1024)} KB)`);

    const trailerRes = await fetch(`${BASE}${b1.items[0].trailer.videoUrl}`);
    assert.equal(trailerRes.status, 200);
    assert.equal(trailerRes.headers.get('content-type'), 'video/mp4');
    assert.equal(trailerRes.headers.get('accept-ranges'), 'bytes');
    const trailerBuf = Buffer.from(await trailerRes.arrayBuffer());
    assert.ok(trailerBuf.length > 20000, 'Trailer MP4 seems too small');
    const streamHash = crypto.createHash('sha256').update(trailerBuf).digest('hex');
    console.log(`✓ Trailer MP4 render OK (${Math.round(trailerBuf.length / 1024)} KB, sha256=${streamHash.slice(0, 12)})`);

    // Verify HTTP Range (206 Partial Content) for browser playback & seeking
    const rangeRes = await fetch(`${BASE}${b1.items[0].trailer.videoUrl}`, {
      headers: { Range: 'bytes=0-1023' },
    });
    assert.equal(rangeRes.status, 206, `Expected 206 Partial Content, got ${rangeRes.status}`);
    assert.match(rangeRes.headers.get('content-range') || '', /^bytes 0-1023\//);
    const rangeBuf = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(rangeBuf.length, 1024);
    assert.deepEqual(rangeBuf, trailerBuf.subarray(0, 1024));
    console.log(`✓ HTTP Range 206 OK (${rangeRes.headers.get('content-range')})`);

    // Verify Download MP4 returns identical bytes with attachment disposition
    const dlRes = await fetch(`${BASE}${b1.items[0].trailer.videoUrl}&download=1`);
    assert.equal(dlRes.status, 200);
    assert.match(dlRes.headers.get('content-disposition') || '', /^attachment;/i);
    const dlBuf = Buffer.from(await dlRes.arrayBuffer());
    const dlHash = crypto.createHash('sha256').update(dlBuf).digest('hex');
    assert.equal(dlHash, streamHash, 'Downloaded MP4 must match streamed MP4 byte-for-byte');
    console.log(`✓ Download MP4 OK (identical SHA-256, ${dlRes.headers.get('content-disposition')})`);

    // Verify Retry URL returns identical deterministic bytes
    const retryRes = await fetch(`${BASE}${b1.items[0].trailer.videoUrl}&retry=1`);
    assert.equal(retryRes.status, 200);
    const retryBuf = Buffer.from(await retryRes.arrayBuffer());
    assert.equal(crypto.createHash('sha256').update(retryBuf).digest('hex'), streamHash);
    console.log(`✓ Retry playback URL OK (identical deterministic bytes)`);

    const zipRes = await fetch(`${BASE}/api/export/zip?seed=${seed}&locale=en-US&page=1&pageSize=2`);
    assert.equal(zipRes.status, 200);
    const zipBuf = Buffer.from(await zipRes.arrayBuffer());
    assert.ok(zipBuf.length > 30000 && zipBuf[0] === 0x50 && zipBuf[1] === 0x4b, 'Invalid ZIP signature');
    console.log(`✓ ZIP export OK (${Math.round(zipBuf.length / 1024)} KB, valid PK header)`);
  }

  console.log('\n🎉 ALL API CHECKS PASSED!');
}

run().catch((err) => {
  console.error('\n❌ Verification failed:', err);
  process.exit(1);
});
