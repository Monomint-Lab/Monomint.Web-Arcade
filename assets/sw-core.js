/* 게임별 sw.js 가 불러 쓰는 최소 오프라인 캐시. 온라인이면 항상 네트워크가 우선이다.
   앞에서 정한 값: CACHE(앱별 이름), EXTRA(HTML 에 없는 데이터 파일) */
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return fetch('./', { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error('shell ' + res.status);
      return res.clone().text().then(function (html) {
        var list = EXTRA.slice(), m, re = /(?:src|href)="((?!https?:|\/\/|#|data:)[^"]+\.(?:js|css|svg)(?:\?[^"]*)?)"/g;
        while ((m = re.exec(html))) list.push(m[1]);
        return c.put('./', res).then(function () { return c.addAll(list); });
      });
    });
  }).then(function () { return self.skipWaiting(); }));
});

/* 같은 주소(github.io)를 다른 저장소도 쓰므로 자기 앱의 옛 캐시만 지운다. */
self.addEventListener('activate', function (e) {
  var prefix = CACHE.replace(/\d+$/, '');
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k.indexOf(prefix) === 0; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res.status === 200) {
      var copy = res.clone();
      e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(req, copy); }));
    }
    return res;
  }).catch(function (err) {
    return caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        /* ?v= 가 다르거나(데이터 파일) 공유 링크의 ?query 가 붙은 경우 */
        return hit || c.match(req, { ignoreSearch: true });
      }).then(function (hit) {
        if (hit) return hit;
        throw err;
      });
    });
  }));
});
