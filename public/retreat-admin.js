/* The admin's Retreat tab: what kerrykott.com/retreat shows, the dates and
   details that fill the website and emails, and the page editors. Loaded by
   admin.html, which passes in what it needs. */
window.KKRetreat = (function () {
  'use strict';
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var SITE = (local && new URLSearchParams(location.search).get('site')) || 'https://kerrykott.com';
  var SITE_ORIGIN = new URL(SITE).origin;
  var ctx, data = null, view = 'home', dirty = 0, frame = null;

  function esc(s) { return ctx.esc(s); }
  function $(id) { return document.getElementById(id); }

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
  function say(id, text, ok) {
    var el = $(id);
    if (el) { el.textContent = text; el.className = 'save-msg ' + (ok === false ? 'err' : 'ok'); }
  }

  function show(c) {
    ctx = c;
    if (data) return draw();
    ctx.panelEl.innerHTML = '<p class="panel-loading">Loading the retreat...</p>';
    api('/admin/retreat').then(function (d) { data = d; draw(); })
      .catch(function (e) { ctx.panelEl.innerHTML = '<p class="panel-error">' + esc(e.message) + '</p>'; });
  }
  function canLeave() {
    if (view !== 'edit' || !dirty) return true;
    if (!window.confirm('You have page changes that are not saved. Leave without saving?')) return false;
    dirty = 0;
    return true;
  }
  function go(v) {
    if (!canLeave()) return;
    view = v; frame = null; draw();
    window.scrollTo(0, 0);
  }
  function home() { go('home'); }

  function draw() {
    ctx.appEl.classList.toggle('is-editing-form', view === 'edit');
    if (view === 'details') return drawDetails();
    if (view === 'edit') return; // the editor is built once by openEditor
    if (view === 'confirm') return drawConfirm();
    drawHome();
  }

  /* ---------- home ---------- */
  function card(title, text, action, label) {
    return '<div class="home-card"><div class="home-card-main"><h3>' + title + '</h3><p class="rt-note">' + text + '</p></div>'
      + '<button type="button" class="home-card-btn" data-act="' + action + '">' + label + ' &rarr;</button></div>';
  }
  function drawHome() {
    var s = data.settings, st = data.status;
    var html = '<div class="confirm-card rt-status"><div class="rt-now">kerrykott.com/retreat is showing the <strong>'
      + (st.waitlist ? 'Wait List' : 'Full Retreat Page') + '</strong></div>'
      + '<p class="stage-note">' + esc(st.reason) + (st.applicationClosed
        ? ' The application is closed, so its link goes to the retreat wait list.' : ' The application link is open.') + '</p>'
      + '<label class="rt-choice"><input type="radio" name="rt-mode" value="auto"' + (s.mode === 'auto' ? ' checked' : '') + '>'
      + '<span><strong>Automatic</strong><br>Full retreat page until the date passes, then the wait list.</span></label>'
      + '<label class="rt-choice"><input type="radio" name="rt-mode" value="waitlist"' + (s.mode === 'waitlist' ? ' checked' : '') + '>'
      + '<span><strong>Wait list now</strong><br>Show the wait list no matter what the dates say.</span></label>'
      + '<label class="rt-choice rt-sub" id="rt-close-row"' + (s.mode === 'waitlist' ? '' : ' hidden') + '><input type="checkbox" id="rt-close-app"'
      + (s.closeApplication ? ' checked' : '') + '><span>Close the application too</span></label>'
      + '<div class="save-row"><button type="button" class="save-btn" id="rt-mode-save">Save</button>'
      + '<a class="rt-link" href="' + SITE + '/retreat" target="_blank" rel="noopener">See the live page &#8599;</a>'
      + '<span class="save-msg" id="rt-mode-msg"></span></div></div>';

    html += '<div class="home-list">'
      + card('Edit Dates, Times &amp; Details', 'Retreat dates, call times, price, arrival, address and links. These fill the website and the emails that use their merge tags.', 'details', 'Edit')
      + card('Edit Main Page', 'The full retreat page: click any words, button or photo and change it.', 'edit-main', 'Edit')
      + card('Edit Wait List Page', 'The headline and words on the wait list page, plus its form.', 'edit-waitlist', 'Edit')
      + card('Edit Application', 'Questions, choices and tags on the Earth &amp; Flesh application.', 'application', 'Edit')
      + card('Edit Confirmation Message', 'What people read right after they apply or join the wait list.', 'confirm', 'Edit')
      + '</div>';
    ctx.panelEl.innerHTML = html;

    Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('input[name=rt-mode]'), function (r) {
      r.addEventListener('change', function () { $('rt-close-row').hidden = r.value !== 'waitlist'; });
    });
    $('rt-mode-save').addEventListener('click', function () {
      var mode = ctx.panelEl.querySelector('input[name=rt-mode]:checked').value;
      var goingLive = mode === 'auto' && !data.status.datePassed && data.status.waitlist;
      if (goingLive && !window.confirm('This puts the full retreat page live at kerrykott.com/retreat. Have you checked the dates, price and call dates?')) return;
      var btn = $('rt-mode-save'); btn.disabled = true; say('rt-mode-msg', 'Saving...');
      api('/admin/retreat', { settings: { mode: mode, closeApplication: $('rt-close-app').checked } })
        .then(function (d) { data = d; draw(); say('rt-mode-msg', 'Saved. The live page has changed to match.'); })
        .catch(function (e) { btn.disabled = false; say('rt-mode-msg', e.message, false); });
    });
    Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('[data-act]'), function (b) {
      b.addEventListener('click', function () {
        var a = b.getAttribute('data-act');
        if (a === 'details' || a === 'confirm') go(a);
        else if (a === 'application') ctx.openForm('application', false);
        else openEditor(a === 'edit-main' ? 'main' : 'waitlist');
      });
    });
  }

  function backButton() { return '<button type="button" class="toolbar-btn" id="rt-back">&larr; Retreat</button>'; }
  function wireBack() { $('rt-back').addEventListener('click', home); }

  function drawConfirm() {
    ctx.panelEl.innerHTML = '<div class="toolbar-row">' + backButton() + '</div><div class="home-list">'
      + card('Application confirmation', 'Shown after someone submits the Earth &amp; Flesh application.', 'application', 'Edit')
      + card('Wait list confirmation', 'Shown after someone joins the wait list.', 'waitlist', 'Edit')
      + '</div><p class="stage-note">These are the words on the screen. The emails people receive are edited in your CRM.</p>';
    wireBack();
    Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('[data-act]'), function (b) {
      b.addEventListener('click', function () { ctx.openForm(b.getAttribute('data-act'), true); });
    });
  }

  /* ---------- dates & details ---------- */
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function prettyRange(a, b) {
    if (!a) return '';
    var x = a.split('-').map(Number), y = (b || a).split('-').map(Number);
    var first = MONTHS[x[1] - 1] + ' ' + x[2];
    if (a === b || !b) return first + ', ' + x[0];
    if (x[0] === y[0] && x[1] === y[1]) return first + '-' + y[2] + ', ' + x[0];
    if (x[0] === y[0]) return first + ' - ' + MONTHS[y[1] - 1] + ' ' + y[2] + ', ' + x[0];
    return first + ', ' + x[0] + ' - ' + MONTHS[y[1] - 1] + ' ' + y[2] + ', ' + y[0];
  }
  function dateRow(id, label, value, note) {
    return '<div class="stage-row"><label for="' + id + '">' + label + '</label><input type="date" id="' + id + '" value="' + esc(value) + '">'
      + (note ? '<p class="stage-note">' + note + '</p>' : '') + '</div>';
  }
  function drawDetails() {
    var s = data.settings;
    var html = '<div class="toolbar-row">' + backButton() + '</div>'
      + '<div class="confirm-card"><h2>Dates that switch the page</h2>'
      + dateRow('rt-start', 'Retreat starts', s.startDate)
      + dateRow('rt-end', 'Retreat ends', s.endDate)
      + dateRow('rt-closes', 'Last day to apply (optional)', s.closeDate, 'On Automatic, the wait list takes over the day after this. Left empty, it takes over the day the retreat starts. Michigan time.')
      + '</div>';
    var groups = [];
    data.fields.forEach(function (f) { if (groups.indexOf(f.group) === -1) groups.push(f.group); });
    groups.forEach(function (g) {
      html += '<div class="confirm-card"><h2>' + esc(g) + '</h2>';
      data.fields.filter(function (f) { return f.group === g; }).forEach(function (f) {
        html += '<div class="stage-row"><label for="rt-f-' + f.key + '">' + esc(f.name) + (f.page ? ' <span class="rt-pill">website + emails</span>' : ' <span class="rt-pill">emails</span>') + '</label>'
          + '<input type="text" id="rt-f-' + f.key + '" data-key="' + f.key + '" value="' + esc(f.value) + '">'
          + '<div class="rt-tags">Email merge tag: <code>' + esc(f.tag) + '</code>' + (f.page ? ' &nbsp;On the page: <code>{{' + f.key + '}}</code>' : '') + '</div></div>';
      });
      html += '</div>';
    });
    html += '<div class="save-row"><button type="button" class="save-btn" id="rt-details-save">Save Dates &amp; Details</button><span class="save-msg" id="rt-details-msg"></span></div>';
    ctx.panelEl.innerHTML = html;
    wireBack();

    function fill() {
      var text = prettyRange($('rt-start').value, $('rt-end').value);
      if (text) $('rt-f-retreat_dates').value = text;
    }
    $('rt-start').addEventListener('change', fill);
    $('rt-end').addEventListener('change', fill);

    $('rt-details-save').addEventListener('click', function () {
      var values = {};
      var empty = null;
      Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('input[data-key]'), function (i) {
        var f = data.fields.filter(function (x) { return x.key === i.getAttribute('data-key'); })[0];
        var v = i.value.trim();
        if (!v && (f.inCrm ? f.value !== '' : false)) empty = f.name;
        if (v && (v !== f.value || !f.inCrm)) values[f.key] = v;
      });
      if (empty) { say('rt-details-msg', '"' + empty + '" can\'t be empty.', false); return; }
      var btn = $('rt-details-save'); btn.disabled = true; say('rt-details-msg', 'Saving to the website and CRM...');
      api('/admin/retreat', { settings: { startDate: $('rt-start').value, endDate: $('rt-end').value, closeDate: $('rt-closes').value }, values: values })
        .then(function (d) { data = d; draw(); say('rt-details-msg', 'Saved.'); })
        .catch(function (e) { btn.disabled = false; say('rt-details-msg', e.message, false); });
    });
  }

  /* ---------- page editor ---------- */
  function openEditor(page) {
    view = 'edit'; dirty = 0;
    ctx.appEl.classList.add('is-editing-form');
    var name = page === 'main' ? 'Main Page' : 'Wait List Page';
    var base = SITE + '/retreat?preview=' + page + '&k=' + encodeURIComponent(data.previewKey);
    ctx.panelEl.innerHTML = '<div class="rt-bar"><div class="toolbar-row">' + backButton()
      + (page === 'waitlist' ? '<button type="button" class="toolbar-btn" id="rt-form">Edit the wait list form</button>' : '')
      + '<button type="button" class="toolbar-btn" id="rt-size">Phone view</button>'
      + '<a class="toolbar-btn" href="' + base + '" target="_blank" rel="noopener">Preview in a new tab &#8599;</a>'
      + '<button type="button" class="toolbar-btn" id="rt-undo"' + (data.history[page] ? '' : ' disabled') + '>Undo last save</button>'
      + '<button type="button" class="save-btn" id="rt-save" disabled>Save to Page</button>'
      + '<span class="save-msg" id="rt-edit-msg"></span></div>'
      + '<p class="stage-note"><strong>Editing the ' + name + '.</strong> Click words to type over them. Click a button or photo to change it. '
      + 'Words in {{curly brackets}} fill in from Dates, Times &amp; Details, so leave them as they are. Saving changes the page right away.</p></div>'
      + '<div class="rt-frame-wrap"><iframe id="rt-frame" title="' + name + ' editor" src="' + base + '&edit=1"></iframe></div>';
    window.scrollTo(0, 0);
    frame = $('rt-frame');
    wireBack();
    if ($('rt-form')) $('rt-form').addEventListener('click', function () { if (canLeave()) ctx.openForm('waitlist', false); });
    $('rt-size').addEventListener('click', function () {
      var phone = frame.parentNode.classList.toggle('phone');
      $('rt-size').textContent = phone ? 'Desktop view' : 'Phone view';
    });
    $('rt-save').addEventListener('click', function () {
      $('rt-save').disabled = true; say('rt-edit-msg', 'Saving...');
      frame.contentWindow.postMessage({ type: 'kk-retreat-collect' }, SITE_ORIGIN);
    });
    $('rt-undo').addEventListener('click', function () {
      if (!window.confirm('Put the page back to how it was before your last save?' + (dirty ? ' Changes you have not saved will be lost.' : ''))) return;
      api('/admin/retreat/page', { page: page, undo: true }).then(function (r) {
        data.history[page] = r.history; openEditor(page); say('rt-edit-msg', 'Undone.');
      }).catch(function (e) { say('rt-edit-msg', e.message, false); });
    });
    frame.dataset.page = page;
  }

  window.addEventListener('message', function (e) {
    if (!frame || e.origin !== SITE_ORIGIN || e.source !== frame.contentWindow || !e.data) return;
    if (e.data.type === 'kk-retreat-ready') {
      frame.contentWindow.postMessage({ type: 'kk-retreat-hello' }, SITE_ORIGIN);
    } else if (e.data.type === 'kk-retreat-dirty') {
      dirty = e.data.count;
      if ($('rt-save')) $('rt-save').disabled = !dirty;
      if (dirty) say('rt-edit-msg', 'Not saved yet');
    } else if (e.data.type === 'kk-retreat-changes') {
      var page = frame.dataset.page, target = frame.contentWindow;
      api('/admin/retreat/page', { page: page, changes: e.data.changes }).then(function (r) {
        data.history[page] = r.history; dirty = 0;
        target.postMessage({ type: 'kk-retreat-saved' }, SITE_ORIGIN);
        $('rt-undo').disabled = false;
        say('rt-edit-msg', 'Saved. It is on the page now.');
      }).catch(function (err) { $('rt-save').disabled = false; say('rt-edit-msg', err.message, false); });
    }
  });
  window.addEventListener('beforeunload', function (e) {
    if (view === 'edit' && dirty) { e.preventDefault(); e.returnValue = ''; }
  });

  return { show: show, home: home, canLeave: canLeave, reset: function () { view = 'home'; dirty = 0; frame = null; } };
})();
