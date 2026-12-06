/* 云端图片仓库：CloudBase Storage 存原图 + manifest.json 存清单
   原图直传不压缩、所有人可见；不依赖数据库，避免 DATABASE_RESOURCE_ISOLATED */
(function (global) {
  const ENV = 'dizzy-leopard-d2gpkr3x787fb1c37';
  const KEY = 'eyJhbGciOiJSUzI1NiIsImtpZCI6ImU3MDI4YmY5LTU1NTUtNDk1My04MThjLTA3ODQyMWU3MmU5NCJ9.eyJpc3MiOiJodHRwczovL2Rpenp5LWxlb3BhcmQtZDJncGtyM3g3ODdmYjFjMzcuYXAtc2hhbmdoYWkudGNiLWFwaS50ZW5jZW50Y2xvdWRhcGkuY29tIiwic3ViIjoiYW5vbiIsImF1ZCI6ImRpenp5LWxlb3BhcmQtZDJncGtyM3g3ODdmYjFjMzciLCJleHAiOjQwOTk2MzYzMzAsImlhdCI6MTc5NTk1MzEzMCwibm9uY2UiOiJZU1hid0FiVVN2LVU5Y3dEcUZsYXl3IiwiYXRfaGFzaCI6IllTWGJ3QWJVU3YtVTljd0RxRmxheXciLCJuYW1lIjoiQW5vbnltb3VzIiwic2NvcGUiOiJhbm9ueW1vdXMiLCJwcm9qZWN0X2lkIjoiZGl6enktbGVvcGFyZC1kMmdwa3IzeDc4N2ZiMWMzNyIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.ZE8tmKhbpXXAwoybrWHV1i7p7LfwPZhhWpijrCjzlViBRlH95ipPxpK-Q-IYeR8DF5O0iuSNc3YTGx2SdzY4ROLxqolwrcsoaazYGJW3_AZlMOmQsGhudnMaXJnp_gwW5eKrQUvrErbqVQeVqPONUGbm-cWxx7VJtFtP6JwLPI3O7Um_KOA7K6YmO6si05z4sbfH3RsN-uFsnFBnAnbd9f5L20gmHlUBhi0CY-YEodY0evN99i0emyFdO9QZRufMnS90BypyGPXOE556sXdaD9K_KcKQdifzv09AjCPoaBnBoYhrJibd1mWfXirAFynXGtQLDBQx2JSZexS9uU48yg';
  const CDN = 'https://dizzy-leopard-d2gpkr3x787fb1c37.storage.tcloudbase.com/';
  const PREFIX = 'gallery/';
  const MANIFEST_KEY = PREFIX + 'manifest.json';
  const SDK_URLS = ['cloudbase.sdk.js', 'https://static.cloudbase.net/cloudbase-js-sdk/latest/cloudbase.full.js'];

  let app = null, bucket = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = resolve; s.onerror = () => reject(new Error('SDK 加载失败: ' + src));
      document.head.appendChild(s);
    });
  }
  async function ensureSdk() {
    if (global.cloudbase) return;
    for (const url of SDK_URLS) {
      try { await loadScript(url); if (global.cloudbase) return; } catch (e) {}
    }
    throw new Error('云存储组件加载失败，请检查网络后刷新');
  }
  async function ensure() {
    if (bucket) return bucket;
    await ensureSdk();
    app = cloudbase.init({ env: ENV, accessKey: KEY, region: 'ap-shanghai' });
    bucket = app.storage.from();
    return bucket;
  }
  function unwrap(res) {
    if (res && Object.prototype.hasOwnProperty.call(res, 'error')) {
      if (res.error) throw (res.error.message ? new Error(res.error.message) : res.error);
      return res.data;
    }
    return res;
  }
  function publicUrl(key) {
    return CDN + key.split('/').map(encodeURIComponent).join('/');
  }
  function manifestUrl() {
    return CDN + 'gallery/manifest.json?t=' + Date.now();
  }

  async function readManifest() {
    try {
      const res = await fetch(manifestUrl(), { cache: 'no-store' });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch (e) {
      return [];
    }
  }

  async function writeManifest(rows) {
    await ensure();
    try { unwrap(await bucket.remove([MANIFEST_KEY])); } catch (e) {}
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' });
    unwrap(await bucket.upload(MANIFEST_KEY, blob, { contentType: 'application/json' }));
  }

  async function addPhotos(files) {
    await ensure();
    const list = Array.from(files || []).filter(f => f && f.size > 0);
    if (!list.length) return 0;
    const rows = await readManifest();
    let n = 0;
    for (const file of list) {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'jpg';
      const key = PREFIX + Date.now() + '-' + n + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
      unwrap(await bucket.upload(key, file, { contentType: file.type || ('image/' + (ext === 'jpg' ? 'jpeg' : ext)), upsert: false }));
      rows.unshift({ key, name: file.name || '', size: file.size || 0, created_at: Date.now() });
      n++;
    }
    await writeManifest(rows);
    return n;
  }

  async function getAllPhotos() {
    const rows = await readManifest();
    return rows.map(r => ({
      id: r.key,
      name: r.name || r.key.split('/').pop() || '',
      size: r.size || 0,
      addedAt: r.created_at || 0,
      url: publicUrl(r.key),
    }));
  }

  async function deletePhoto(key) {
    await ensure();
    try { unwrap(await bucket.remove([key])); } catch (e) {}
    const rows = (await readManifest()).filter(r => r.key !== key);
    await writeManifest(rows);
  }
  async function clearPhotos() {
    await ensure();
    const rows = await readManifest();
    for (const r of rows) {
      try { unwrap(await bucket.remove([r.key])); } catch (e) {}
    }
    await writeManifest([]);
  }
  async function countPhotos() { return (await getAllPhotos()).length; }

  global.GalleryDB = {
    addPhotos, getAllPhotos, deletePhoto, clearPhotos, countPhotos,
    get env() { return ENV; }, get bucket() { return 'gallery'; },
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  let viewerPhotos = [], viewerIndex = 0;

  function ensureViewer() {
    if (document.getElementById('galleryViewer')) return document.getElementById('galleryViewer');
    if (!document.getElementById('galleryViewerStyle')) {
      const style = document.createElement('style');
      style.id = 'galleryViewerStyle';
      style.textContent = `
      [data-photo-index]{position:relative;cursor:zoom-in}
      [data-photo-index]::after{content:"查看 / 下载";position:absolute;right:6px;bottom:6px;padding:3px 7px;border-radius:999px;background:rgba(9,28,40,.72);color:#fff;font-size:11px;line-height:1.2;pointer-events:none;opacity:.92}
      .gv-root{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:18px}
      .gv-root[hidden]{display:none}
      .gv-backdrop{position:absolute;inset:0;background:rgba(6,18,26,.88)}
      .gv-panel{position:relative;width:min(1100px,100%);max-height:92vh;display:flex;flex-direction:column;gap:12px;color:#fff}
      .gv-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
      .gv-title{font-size:15px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .gv-close,.gv-nav{appearance:none;border:0;border-radius:999px;background:rgba(255,255,255,.16);color:#fff;font:inherit;font-weight:800;cursor:pointer;padding:8px 13px}
      .gv-body{position:relative;min-height:0;display:grid;place-items:center}
      .gv-body img{max-width:100%;max-height:72vh;object-fit:contain;border-radius:12px;box-shadow:0 18px 60px rgba(0,0,0,.45);-webkit-touch-callout:default}
      .gv-nav{position:absolute;top:50%;transform:translateY(-50%)}
      .gv-prev{left:8px}.gv-next{right:8px}
      .gv-tip{margin-bottom:2px;padding:12px 14px;border-radius:10px;background:rgba(255,255,255,.14);color:#fff;font-size:14px;font-weight:700;text-align:center;line-height:1.5}
      .gv-tip[hidden]{display:none}
      .gv-warm{padding:10px 14px;border-radius:9px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);color:#ffe0a3;font-size:12px;font-weight:600;line-height:1.5;text-align:center;letter-spacing:.2px}
      .gv-warm[hidden]{display:none}
      .gv-warm b{color:#ffd166}
      .gv-actions{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}
      .gv-actions a{appearance:none;border:0;border-radius:10px;padding:10px 16px;font:inherit;font-weight:800;text-decoration:none;cursor:pointer;background:#fff;color:#12333c}
      .gv-actions a.gv-download{background:#12a3a8;color:#fff}`;
      document.head.appendChild(style);
    }
    const root = document.createElement('div');
    root.id = 'galleryViewer';
    root.className = 'gv-root';
    root.hidden = true;
    root.innerHTML = `
      <div class="gv-backdrop" data-gv-close></div>
      <div class="gv-panel" role="dialog" aria-modal="true" aria-label="图片查看器">
        <div class="gv-head">
          <div class="gv-title" id="gvTitle"></div>
          <button class="gv-close" type="button" data-gv-close>关闭</button>
        </div>
        <div class="gv-body">
          <button class="gv-nav gv-prev" type="button" data-gv-step="-1" aria-label="上一张">‹</button>
          <img id="gvImage" alt="">
          <button class="gv-nav gv-next" type="button" data-gv-step="1" aria-label="下一张">›</button>
        </div>
        <div class="gv-warm" id="gvWarm" hidden>温馨提示：若出现保存失败，请稍等片刻后再试</div>
        <div class="gv-tip" id="gvTip" hidden></div>
        <div class="gv-actions">
          <a class="gv-download" id="gvDownload" href="#" download>保存到相册 / 下载原图</a>
          <a id="gvOpen" href="#" target="_blank" rel="noopener">新窗口打开</a>
        </div>
      </div>`;
    document.body.appendChild(root);
    const isWechat = /MicroMessenger/i.test(navigator.userAgent);
    if (isWechat) {
      root.querySelector('#gvDownload').textContent = '点此查看保存方法';
      root.querySelector('#gvWarm').hidden = false;
    }
    root.querySelector('#gvDownload').addEventListener('click', async event => {
      event.preventDefault();
      const photo = viewerPhotos[viewerIndex];
      if (!photo) return;
      const name = photo.name || '赛事图片.jpg';

      if (isWechat) {
        const tip = root.querySelector('#gvTip');
        tip.textContent = '请长按上方图片 → 选择「保存到相册」';
        tip.hidden = false;
        return;
      }

      try {
        const response = await fetch(photo.url);
        if (!response.ok) throw new Error('保存失败');
        const blob = await response.blob();
        const ext = (name.split('.').pop() || 'jpg').toLowerCase();
        const mime = blob.type || ('image/' + (ext === 'jpg' ? 'jpeg' : ext));
        const file = new File([blob], name, { type: mime });

        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: '赛事图片', text: name });
            return;
          } catch (error) {
            if (error && error.name === 'AbortError') return;
          }
        }

        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      } catch (error) {
        window.open(photo.url, '_blank', 'noopener');
      }
    });
    root.addEventListener('click', event => {
      if (event.target.closest('[data-gv-close]')) close();
      const step = event.target.closest('[data-gv-step]');
      if (step) showAt(viewerIndex + Number(step.dataset.gvStep));
    });
    document.addEventListener('keydown', event => {
      if (document.getElementById('galleryViewer').hidden) return;
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowLeft') showAt(viewerIndex - 1);
      if (event.key === 'ArrowRight') showAt(viewerIndex + 1);
    });
    return root;
  }

  function showAt(index) {
    if (!viewerPhotos.length) return;
    viewerIndex = (index + viewerPhotos.length) % viewerPhotos.length;
    const photo = viewerPhotos[viewerIndex];
    const root = ensureViewer();
    root.querySelector('#gvImage').src = photo.url;
    root.querySelector('#gvImage').alt = photo.name || '赛事图片';
    root.querySelector('#gvTitle').textContent = `${viewerIndex + 1} / ${viewerPhotos.length} · ${photo.name || '赛事图片'}`;
    const download = root.querySelector('#gvDownload');
    download.href = photo.url;
    download.download = photo.name || '赛事图片.jpg';
    root.querySelector('#gvOpen').href = photo.url;
    root.querySelector('#gvTip').hidden = true;
  }

  function open(photos, index) {
    viewerPhotos = Array.isArray(photos) ? photos.slice() : [];
    if (!viewerPhotos.length) return;
    const root = ensureViewer();
    root.hidden = false;
    document.body.style.overflow = 'hidden';
    showAt(index || 0);
  }

  function close() {
    const root = document.getElementById('galleryViewer');
    if (!root) return;
    root.hidden = true;
    document.body.style.overflow = '';
  }

  global.GalleryViewer = { open, close };
})(window);
