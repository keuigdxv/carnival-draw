(function (global) {
  'use strict';

  /* 图片仓库：图片存在 GitHub 仓库 gallery/ 目录，展示走 GitHub Pages，上传走 GitHub API */
  const OWNER = 'keuigdxv';
  const REPO = 'carnival-draw';
  const BRANCH = 'main';
  const DIR = 'gallery';
  const API = 'https://api.github.com/repos/' + OWNER + '/' + REPO + '/contents';
  const BASE = 'https://keuigdxv.github.io/carnival-draw/' + DIR + '/';
  const TOKEN_KEY = 'carnival.gallery.github.token';
  const IMAGE_RE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;

  function token() {
    try {
      const saved = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';
      return saved.trim();
    } catch (e) { return ''; }
  }
  function setToken(value) {
    const t = String(value || '').trim();
    try {
      if (t) {
        localStorage.setItem(TOKEN_KEY, t);
        sessionStorage.removeItem(TOKEN_KEY);
      } else {
        localStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(TOKEN_KEY);
      }
    } catch (e) {
      try { sessionStorage.setItem(TOKEN_KEY, t); } catch (e2) {}
    }
  }
  function hasToken() { return !!token(); }

  function makeHeaders(needAuth) {
    const h = { Accept: 'application/vnd.github+json', 'User-Agent': 'carnival-gallery' };
    if (needAuth) {
      const t = token();
      if (!t) throw new Error('请先填写 GitHub Token');
      h.Authorization = 'Bearer ' + t;
      h['Content-Type'] = 'application/json';
    }
    return h;
  }

  async function request(path, options) {
    const opts = Object.assign({}, options || {});
    opts.headers = Object.assign(makeHeaders(!!opts.auth), opts.headers || {});
    delete opts.auth;
    opts.cache = 'no-store';
    const res = await fetch(API + path, opts);
    if (!res.ok) {
      let message = '';
      try { message = (await res.json()).message; } catch (e) { message = await res.text(); }
      throw new Error('GitHub ' + res.status + '：' + (message || '请求失败'));
    }
    return res.json();
  }

  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        const raw = String(reader.result || '');
        const comma = raw.indexOf(',');
        resolve(comma >= 0 ? raw.slice(comma + 1) : raw);
      };
      reader.onerror = function () { reject(new Error('读取图片失败')); };
      reader.readAsDataURL(file);
    });
  }

  function safeName(name) {
    return String(name || 'photo').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60) || 'photo';
  }
  function photoUrl(name) { return BASE + encodeURIComponent(name); }

  async function getAllPhotos() {
    let data;
    try {
      data = await request('/' + DIR + '?ref=' + BRANCH + '&t=' + Date.now());
    } catch (err) {
      if (String(err && err.message || '').indexOf('404') >= 0) return [];
      throw err;
    }
    if (!Array.isArray(data)) return [];
    return data
      .filter(function (f) { return f.type === 'file' && IMAGE_RE.test(f.name || ''); })
      .sort(function (a, b) { return (b.name || '').localeCompare(a.name || ''); })
      .map(function (f) {
        return {
          id: DIR + '/' + f.name,
          name: f.name,
          size: f.size || 0,
          url: photoUrl(f.name),
          addedAt: 0,
        };
      });
  }

  async function addPhotos(files) {
    const list = Array.from(files || []).filter(function (f) {
      return f && f.size > 0 && IMAGE_RE.test(f.name || '');
    });
    if (!list.length) return 0;
    let n = 0;
    for (const file of list) {
      const name = Date.now() + '-' + n + '-' + safeName(file.name);
      const content = await fileToBase64(file);
      await request('/' + DIR + '/' + encodeURIComponent(name), {
        method: 'PUT',
        auth: true,
        body: JSON.stringify({ message: 'Upload gallery photo ' + name, content: content, branch: BRANCH }),
      });
      n++;
    }
    return n;
  }

  async function deletePhoto(key) {
    const name = String(key || '').split('/').pop();
    if (!name) return;
    const path = '/' + DIR + '/' + encodeURIComponent(name);
    const info = await request(path + '?ref=' + BRANCH + '&t=' + Date.now());
    await request(path, {
      method: 'DELETE',
      auth: true,
      body: JSON.stringify({ message: 'Delete gallery photo ' + name, sha: info.sha, branch: BRANCH }),
    });
  }

  async function clearPhotos() {
    const all = await getAllPhotos();
    for (const photo of all) await deletePhoto(photo.id);
  }

  async function countPhotos() { return (await getAllPhotos()).length; }

  global.GalleryDB = {
    getAllPhotos, addPhotos, deletePhoto, clearPhotos, countPhotos,
    setToken, hasToken,
    get repo() { return OWNER + '/' + REPO; },
    get dir() { return DIR; },
  };
})(window);
