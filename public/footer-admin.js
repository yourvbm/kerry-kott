/* The admin's Email Footer tab: one set of links for every email footer.
   Loaded by admin.html, which passes in what it needs. */
window.KKFooter = (function () {
  'use strict';
  var ctx, data = null, busy = false, dirty = false;
  var ROWS = [['connect', 'Connect Links'], ['podcast', 'Podcast Links'], ['contact', 'Contact Line']];

  function esc(s) { return ctx.esc(s); }
  function $(id) { return document.getElementById(id); }
  function onTab() { return !!$('ft-root'); }

  function api(path, body) {
    var o = { headers: ctx.authHeaders() };
    if (body) { o.method = 'POST'; o.body = JSON.stringify(body); }
    return fetch(ctx.WORKER_BASE + path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { ctx.logOut('Your session expired. Please log in again.'); throw new Error('Signed out'); }
        if (!r.ok) throw new Error(j.error || 'That did not work (' + r.status + ').');
        return j;
      });
    });
  }

  function show(c) {
    ctx = c;
    if (data) return draw();
    ctx.panelEl.innerHTML = '<p class="panel-loading">Loading your footer...</p>';
    api('/admin/footer').then(function (d) { data = d; draw(); })
      .catch(function (e) { ctx.panelEl.innerHTML = '<p class="panel-error">' + esc(e.message) + '</p>'; });
  }

  function linkRow(row, l, i, n) {
    return '<div class="ft-link" data-row="' + row + '" data-i="' + i + '">'
      + '<input type="text" class="ft-label" aria-label="Name" placeholder="NAME" value="' + esc(l.label) + '">'
      + '<input type="text" class="ft-url" aria-label="Web address" placeholder="https://" value="' + esc(l.url) + '">'
      + '<button type="button" data-act="up" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>&uarr;</button>'
      + '<button type="button" data-act="down" aria-label="Move down"' + (i === n - 1 ? ' disabled' : '') + '>&darr;</button>'
      + '<button type="button" data-act="remove" class="ft-remove">Remove</button></div>';
  }
  function preview() {
    var f = data.footer;
    var line = function (row) { return f[row].map(function (l) { return '<u>' + esc(l.label) + '</u>'; }).join(' | '); };
    $('ft-preview').innerHTML = '<p><b>// Contact</b></p><p>' + line('contact') + '</p><p><b>// Connect</b></p><p>' + line('connect')
      + '</p><p><b>// The Naked Human Podcast</b></p><p>' + line('podcast') + '</p>'
      + (f.preferences ? '<p><u>Update your preferences</u> | <u>Unsubscribe</u></p>' : '');
  }

  function draw() {
    var f = data.footer;
    var h = '<div id="ft-root" class="confirm-card">';
    if (!data.live) h += '<p class="ft-test"><b>Test mode.</b> Only the test emails are updated. Your real emails are not touched yet.</p>';
    ROWS.forEach(function (r) {
      h += '<h2>' + r[1] + '</h2>' + f[r[0]].map(function (l, i) { return linkRow(r[0], l, i, f[r[0]].length); }).join('')
        + '<button type="button" class="ft-add" data-add="' + r[0] + '">+ Add a Link</button>';
    });
    h += '<h2>Preferences Link</h2><label class="pf-box"><input type="checkbox" id="ft-prefs"' + (f.preferences ? ' checked' : '') + '> Show "Update your preferences" above Unsubscribe</label>';
    h += '<h2>Preview</h2><div id="ft-preview" class="ft-preview"></div>'
      + '<p class="rt-note">Names and signatures above the links stay as each email has them.</p>'
      + '<button type="button" class="save-btn" id="ft-save">Save and Update Emails</button>'
      + '<p id="ft-msg" class="save-msg" role="status"></p><ul id="ft-report" class="ft-report"></ul></div>';
    ctx.panelEl.innerHTML = h;
    preview();

    var root = $('ft-root');
    root.addEventListener('input', function (e) {
      if (e.target.id === 'ft-prefs') { data.footer.preferences = e.target.checked; dirty = true; return preview(); }
      var row = e.target.closest('.ft-link');
      if (!row) return;
      var l = data.footer[row.dataset.row][+row.dataset.i];
      l[e.target.classList.contains('ft-url') ? 'url' : 'label'] = e.target.value;
      dirty = true; preview();
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || busy) return;
      if (b.id === 'ft-save') return save();
      if (b.dataset.add) data.footer[b.dataset.add].push({ label: '', url: '' });
      else if (b.dataset.act) {
        var row = b.closest('.ft-link'), list = data.footer[row.dataset.row], i = +row.dataset.i;
        if (b.dataset.act === 'remove') list.splice(i, 1);
        else { var j = b.dataset.act === 'up' ? i - 1 : i + 1; list.splice(j, 0, list.splice(i, 1)[0]); }
      } else return;
      dirty = true; draw();
    });
  }

  function say(text, bad) {
    var el = $('ft-msg');
    if (el) { el.textContent = text; el.className = 'save-msg ' + (bad ? 'err' : 'ok'); }
  }

  function save() {
    var list = data.templates, count = { updated: 0, same: 0 }, problems = [];
    if (!window.confirm(data.live ? 'Update the footer in your emails now?' : 'Update the footer in the test emails now?')) return;
    busy = true; $('ft-save').disabled = true; say('Saving...');
    api('/admin/footer', data.footer).then(function (r) {
      data.footer = r.footer; dirty = false;
      return list.reduce(function (chain, t, n) {
        return chain.then(function () {
          say('Updating email ' + (n + 1) + ' of ' + list.length + '. Keep this page open.');
          return api('/admin/footer/apply', { id: t.id }).catch(function (e) { return { status: 'skipped', reason: e.message }; })
            .then(function (res) {
              if (res.status in count) count[res.status]++;
              else if (res.status !== 'no-footer') problems.push(t.name + ': ' + res.reason);
            });
        });
      }, Promise.resolve());
    }).then(function () {
      busy = false;
      if (!onTab()) return;
      $('ft-save').disabled = false;
      say(count.updated + ' updated, ' + count.same + ' already up to date' + (problems.length ? ', ' + problems.length + ' need a look:' : '.'), problems.length > 0);
      $('ft-report').innerHTML = problems.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('');
    }).catch(function (e) {
      busy = false;
      if (!onTab()) return;
      $('ft-save').disabled = false; say(e.message, true);
    });
  }

  function canLeave() {
    if (busy) return window.confirm('Your emails are still updating. Leave anyway?');
    if (!dirty) return true;
    if (!window.confirm('You have footer changes that are not saved. Leave without saving?')) return false;
    dirty = false; data = null;
    return true;
  }
  return { show: show, canLeave: canLeave };
})();
