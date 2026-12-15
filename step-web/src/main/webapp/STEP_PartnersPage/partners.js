/* STEP Bible Partners: standalone script for embed/partners.html.
   Builds the two columns from window.STEP_PARTNERS (partners-data.js in this folder).
   Reads either the stripped embed data file or the full data/partners-data.js from the main site. */
(function () {
  'use strict';

  var LOGO_FOLDER = 'logos/';   // only used if a partner's Logo column holds a file name rather than a URL

  var $ = function (s) { return document.querySelector(s); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  function initials(name) {
    var words = name.replace(/[^\p{L}\p{N}\s.-]/gu, ' ').split(/[\s.-]+/).filter(function (w) {
      return w && !/^(the|of|and|for|a|an|de|der|van|intl|org|com|bible)$/i.test(w);
    });
    if (!words.length) words = name.split(/\s+/);
    return words.slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase() || '?';
  }

  /* Logo: the Logo column, then the site's own icon, then lettered initials */
  function logoCandidates(logo, website) {
    var list = [];
    if (logo) list.push(/^https?:\/\//i.test(logo) ? logo : LOGO_FOLDER + logo.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/'));
    if (website) {
      try {
        var u = new URL(website), host = u.hostname.replace(/^www\./, '');
        if (host === 'github.com') {
          var owner = u.pathname.split('/').filter(Boolean)[0];
          if (owner) list.push('https://github.com/' + owner + '.png?size=120');
        } else if (!/(apps\.microsoft\.com|cdn\.jsdelivr\.net|huggingface\.co|lobehub\.com)$/.test(host)) {
          list.push('https://www.google.com/s2/favicons?domain=' + encodeURIComponent(host) + '&sz=128');
        }
      } catch (e) {}
    }
    return list;
  }

  function logoTile(name, logo, website) {
    var tile = el('span', 'logo');
    tile.setAttribute('aria-hidden', 'true');
    tile.appendChild(el('span', 'logo-mono', initials(name)));
    var queue = logoCandidates(logo, website), first = true;
    (function next() {
      if (!queue.length) return;
      var auto = !(logo && first), img = new Image();
      first = false;
      img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.onload = function () {
        if (auto && img.naturalWidth < 32) return next();   // generic "no icon" placeholders are 16px
        tile.innerHTML = ''; tile.classList.add('has-img'); tile.appendChild(img);
      };
      img.onerror = next;
      img.src = queue.shift();
    })();
    return tile;
  }

  /* Entries */
  function nameEl(name, url) {
    var h = el('h3', 'p-name');
    if (url) { var a = el('a', '', name); a.href = url; a.target = '_blank'; a.rel = 'noopener'; h.appendChild(a); }
    else h.textContent = name;
    return h;
  }
  function tagKey(t) { return '|' + t.toLowerCase() + '|'; }
  function tagList(tags) {
    var wrap = el('div', 'p-tags');
    tags.forEach(function (t) {
      var b = el('button', 'tag-chip', t);
      b.type = 'button'; b.dataset.tag = t; b.title = 'Show partners tagged ' + t;
      b.setAttribute('aria-pressed', 'false');
      wrap.appendChild(b);
    });
    return wrap;
  }
  function entry(name, logo, url, tags, search, fillBody) {
    var li = el('li', 'partner'), body = el('div', 'p-body');
    li.dataset.search = (name + ' ' + search + ' ' + tags.join(' ')).toLowerCase();
    li.dataset.tags = tags.map(tagKey).join('');
    li.appendChild(logoTile(name, logo, url));
    body.appendChild(nameEl(name, url));
    fillBody(body);
    if (tags.length) body.appendChild(tagList(tags));
    li.appendChild(body);
    return li;
  }

  function renderGiver(g) {
    var items = g.items || [], tags = g.tags || [];
    var search = items.map(function (i) { return (i.text || '') + ' ' + (i.credit || ''); }).join(' ');
    return entry(g.name, g.logo, g.site, tags, search, function (body) {
      var ul = el('ul', 'p-items' + (items.length > 1 ? ' is-multi' : ''));
      items.forEach(function (it) {
        var li = el('li');
        if (it.text) li.appendChild(el('span', 'p-desc', it.text));
        if (it.credit) li.appendChild(el('span', 'p-credit', it.credit));
        ul.appendChild(li);
      });
      body.appendChild(ul);
    });
  }

  function renderUser(u) {
    var tags = u.tags || [], host = u.host || '', desc = u.desc || '';
    return entry(u.name, u.logo, u.url, tags, host + ' ' + desc, function (body) {
      if (host && host !== u.name.toLowerCase()) body.appendChild(el('div', 'p-host', host));
      if (desc) body.appendChild(el('p', 'p-desc', desc));
    });
  }

  function fill(listId, countId, items, render) {
    var ul = document.getElementById(listId);
    ul.innerHTML = '';
    items.forEach(function (it) { ul.appendChild(render(it)); });
    document.getElementById(countId).textContent = items.length;
    ul.removeAttribute('aria-busy');
  }

  /* Tag bar, search and filtering */
  var activeTag = '';
  function buildTagBar(data) {
    var bar = $('#tag-bar'), counts = {}, labels = {};
    data.givers.concat(data.users).forEach(function (x) {
      (x.tags || []).forEach(function (t) { var k = t.toLowerCase(); counts[k] = (counts[k] || 0) + 1; if (!labels[k]) labels[k] = t; });
    });
    var keys = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); });
    if (!keys.length) return;
    var list = bar.querySelector('.tag-bar-list');
    keys.forEach(function (k) {
      var b = el('button', 'tag-chip');
      b.type = 'button'; b.dataset.tag = labels[k];
      b.setAttribute('aria-pressed', 'false');
      b.appendChild(el('span', '', labels[k]));
      b.appendChild(document.createTextNode(' '));
      b.appendChild(el('span', 'tag-count', String(counts[k])));
      list.appendChild(b);
    });
    bar.hidden = false;
  }

  function wireSearch() {
    var input = $('#partner-search'), empty = $('#search-empty'), clear = $('#tag-clear');
    function apply() {
      var q = input.value.trim().toLowerCase(), shown = 0, tk = activeTag ? tagKey(activeTag) : '';
      document.querySelectorAll('.partner').forEach(function (p) {
        var hit = (!q || p.dataset.search.indexOf(q) !== -1) && (!tk || p.dataset.tags.indexOf(tk) !== -1);
        p.hidden = !hit; if (hit) shown++;
      });
      document.querySelectorAll('.tag-chip').forEach(function (c) {
        c.setAttribute('aria-pressed', activeTag && c.dataset.tag.toLowerCase() === activeTag.toLowerCase() ? 'true' : 'false');
      });
      clear.hidden = !activeTag;
      ['givers-list', 'users-list'].forEach(function (id) {
        var ul = document.getElementById(id), none = ul.querySelector('.col-empty');
        if (!none) { none = el('li', 'col-empty'); ul.appendChild(none); }
        none.textContent = activeTag ? 'None tagged “' + activeTag + '” here.' : 'No matches here.';
        none.hidden = !!ul.querySelector('.partner:not([hidden])') || shown === 0;
      });
      empty.hidden = shown !== 0;
    }
    input.addEventListener('input', apply);
    document.addEventListener('click', function (e) {
      var chip = e.target.closest('.tag-chip');
      if (chip) {
        activeTag = activeTag.toLowerCase() === chip.dataset.tag.toLowerCase() ? '' : chip.dataset.tag;
        apply();
        if (activeTag && chip.closest('.partner')) $('#tag-bar').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else if (e.target.closest('#tag-clear')) { activeTag = ''; apply(); }
    });
    // A hash like #Lexicons selects that tag on load
    if (location.hash.length > 1) {
      var want = decodeURIComponent(location.hash.slice(1)).replace(/[-_]/g, ' ').toLowerCase();
      var chip = Array.prototype.find.call(document.querySelectorAll('#tag-bar .tag-chip'), function (c) { return c.dataset.tag.toLowerCase() === want; });
      if (chip) activeTag = chip.dataset.tag;
    }
    apply();
  }

  var data = window.STEP_PARTNERS;
  if (!data || !data.givers || !data.users) {
    var box = $('#partners-error');
    box.hidden = false;
    box.querySelector('p').textContent = 'The partner list could not be loaded.';
    document.querySelectorAll('[aria-busy]').forEach(function (e) { e.removeAttribute('aria-busy'); e.innerHTML = ''; });
    return;
  }
  fill('givers-list', 'givers-count', data.givers, renderGiver);
  fill('users-list', 'users-count', data.users, renderUser);
  if (data.updated) { var stamp = $('#partners-updated'); stamp.textContent = 'List updated ' + data.updated; stamp.hidden = false; }
  buildTagBar(data);
  wireSearch();
})();
