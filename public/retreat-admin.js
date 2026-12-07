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
    if (view === 'portal') return drawPortal();
    if (view === 'people') return drawPeople();
    if (view === 'emails') return drawEmails();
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
      + card('Registrants &amp; Progress', 'Who is registered, what each one has finished and a quick way to text or email.', 'people', 'Open')
      + card('Retreat Calendar &amp; Early Bird', 'Call dates, retreat dates, early bird and starting a new retreat.', 'portal', 'Open')
      + card('Retreat Emails', 'Every retreat email: when it sends, a preview and where to edit it.', 'emails', 'Open')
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
        if (a === 'people' || a === 'details' || a === 'confirm' || a === 'portal' || a === 'emails') go(a);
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
          + '<input type="text" id="rt-f-' + f.key + '"' + (f.auto ? ' readonly' : ' data-key="' + f.key + '"') + ' value="' + esc(f.value) + '">'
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

  /* ---------- calendar & checklist ---------- */
  var portal = null;
  function loading(text) { ctx.panelEl.innerHTML = '<div class="toolbar-row">' + backButton() + '</div><p class="panel-loading">' + text + '</p>'; wireBack(); }
  function fail(e) { if (view === 'portal' || view === 'people' || view === 'emails') { loading(''); ctx.panelEl.innerHTML += '<p class="panel-error">' + esc(e.message) + '</p>'; wireBack(); } }
  function drawPortal() {
    if (!portal) {
      loading('Loading the calendar and checklist...');
      return api('/admin/portal').then(function (d) { portal = d; if (view === 'portal') drawPortal(); }).catch(fail);
    }
    var d = portal.dates;
    function row(id, label, type, value, note) {
      return '<div class="stage-row"><label for="' + id + '">' + label + '</label><input type="' + type + '" id="' + id + '" value="' + esc(value) + '">'
        + (note ? '<p class="stage-note">' + note + '</p>' : '') + '</div>';
    }
    var html = '<div class="toolbar-row">' + backButton() + '</div>'
      + '<div class="confirm-card"><h2>Retreat Calendar</h2><p class="stage-note">These dates fill each participant&#39;s calendar. Times are Michigan time. Anything left empty does not show.</p>'
      + row('pt-pre', 'Pre-retreat group call', 'datetime-local', d.preCall)
      + row('pt-start', 'Retreat starts', 'date', d.startDate)
      + row('pt-end', 'Retreat ends', 'date', d.endDate, portal.prepDate ? 'Preparation begins ' + esc(portal.prepDate) + ' (two weeks before, added for you).' : 'Preparation is added for you, two weeks before the start.')
      + row('pt-post', 'Post-retreat group call', 'datetime-local', d.postCall)
      + '<h2>Early Bird</h2>'
      + row('pt-early', 'Early bird deadline', 'date', portal.early.deadline, 'Anyone who registers on or before this day is tagged <code>retreat - early bird</code> and sees the perk on their checklist.')
      + '<div class="stage-row"><label for="pt-perks">Early bird perks</label><textarea id="pt-perks" rows="3">' + esc(portal.early.perks) + '</textarea></div>'
      + '<div class="save-row"><button type="button" class="save-btn" id="pt-save">Save</button><span class="save-msg" id="pt-msg"></span></div></div>';

    html += '<div class="confirm-card"><h2>Finished With This Retreat?</h2><p class="stage-note">Starting a new retreat signs these participants out, empties their subscribed calendar and begins a fresh calendar with no dates. Their answers stay in your CRM.</p>'
      + '<div class="save-row"><button type="button" class="home-card-delete" id="pt-new">Close this retreat and start a new one</button></div></div>';
    ctx.panelEl.innerHTML = html;
    wireBack();

    function send(body, msg) {
      say(msg, 'Saving...');
      return api('/admin/portal', body).then(function (r) { portal = r; data = null; return api('/admin/retreat'); })
        .then(function (r) { data = r; drawPortal(); say(msg, 'Saved.'); })
        .catch(function (e) { say(msg, e.message, false); });
    }
    $('pt-save').addEventListener('click', function () {
      send({ action: 'dates', startDate: $('pt-start').value, endDate: $('pt-end').value, preCall: $('pt-pre').value, postCall: $('pt-post').value, earlyDeadline: $('pt-early').value, earlyPerks: $('pt-perks').value }, 'pt-msg');
    });
    $('pt-new').addEventListener('click', function () {
      if (window.confirm('Close this retreat? Everyone listed loses access and their calendar empties. This cannot be undone.')) send({ action: 'new' }, 'pt-msg');
    });
  }

  /* ---------- registrants ---------- */
  function drawPeople() {
    if (!portal) {
      loading('Loading your registrants...');
      return api('/admin/portal').then(function (d) { portal = d; if (view === 'people') drawPeople(); }).catch(fail);
    }
    var list = portal.people;
    function name(p) {
      return '<a href="' + esc(p.crm) + '" target="_blank" rel="noopener" title="Open her contact in your CRM">' + esc(p.name) + ' &#8599;</a>'
        + (p.early ? ' <span class="rt-pill">early bird</span>' : '') + (p.vip ? ' <span class="rt-pill">VIP</span>' : '');
    }
    var html = '<div class="toolbar-row">' + backButton() + ' <button type="button" class="toolbar-btn" id="pp-refresh">Refresh</button></div>'
      + '<div class="confirm-card"><h2>Registrants (' + list.length + ')</h2>';
    if (!list.length) html += '<p class="stage-note">No one is registered for this retreat yet.</p>';
    else {
      html += '<div class="rt-scroll"><table class="rt-table"><thead><tr><th>Name</th><th>Contact</th><th>Reach Out</th><th></th></tr></thead><tbody>';
      list.forEach(function (p, i) {
        html += '<tr><td>' + name(p) + '</td><td>' + esc(p.email) + (p.phone ? '<br>' + esc(p.phone) : '') + '</td>'
          + '<td class="rt-nowrap"><button type="button" class="toolbar-btn" data-msg="sms" data-i="' + i + '"' + (p.phone ? '' : ' disabled title="No mobile number on her contact"') + '>Text</button> '
          + '<button type="button" class="toolbar-btn" data-msg="email" data-i="' + i + '"' + (p.email ? '' : ' disabled title="No email on her contact"') + '>Email</button></td>'
          + '<td><button type="button" class="home-card-delete" data-remove="' + esc(p.id) + '" data-name="' + esc(p.name) + '">Remove</button></td></tr>';
      });
      html += '</tbody></table></div>';
    }
    html += '<div class="stage-row"><label for="pt-add">Give someone access by email</label><input type="text" id="pt-add" placeholder="Their email in your CRM"></div>'
      + '<div class="save-row"><button type="button" class="toolbar-btn" id="pt-add-btn">Add</button><button type="button" class="toolbar-btn" id="pt-preview">Preview the Checklist &#8599;</button><span class="save-msg" id="pt-add-msg"></span></div></div>';

    if (list.length) {
      html += '<div class="confirm-card"><h2>Checklist Progress</h2><p class="stage-note">&#10003; is done. An empty circle is still to do. A dash means it does not apply to her.</p>'
        + '<div class="rt-scroll"><table class="rt-table rt-progress"><thead><tr><th>Name</th><th>Done</th>'
        + portal.columns.map(function (c) { return '<th>' + esc(c.label) + '</th>'; }).join('') + '</tr></thead><tbody>';
      list.forEach(function (p) {
        html += '<tr><td>' + name(p) + '</td><td class="rt-nowrap">' + p.done + ' of ' + p.total + '</td>'
          + portal.columns.map(function (c) {
            if (!(c.key in p.items)) return '<td class="rt-na">&ndash;</td>';
            return p.items[c.key] ? '<td class="rt-yes" aria-label="Done">&#10003;</td>' : '<td class="rt-no" aria-label="Not done">&#9675;</td>';
          }).join('') + '</tr>';
      });
      html += '</tbody></table></div></div>';
    }
    html += '<dialog id="pp-dialog" class="rt-dialog"><h3 id="pp-title"></h3><div class="stage-row" id="pp-subject-row"><label for="pp-subject">Subject</label><input type="text" id="pp-subject"></div>'
      + '<div class="stage-row"><label for="pp-text">Message</label><textarea id="pp-text" rows="6"></textarea></div>'
      + '<div class="save-row"><button type="button" class="save-btn" id="pp-send">Send</button><button type="button" class="toolbar-btn" id="pp-close">Close</button><span class="save-msg" id="pp-msg"></span></div></dialog>';
    ctx.panelEl.innerHTML = html;
    wireBack();

    var box = $('pp-dialog'), to = null, channel = '';
    function change(body) {
      say('pt-add-msg', 'Saving...');
      api('/admin/portal', body).then(function (r) { portal = r; if (view === 'people') { drawPeople(); say('pt-add-msg', 'Saved.'); } })
        .catch(function (e) { say('pt-add-msg', e.message, false); });
    }
    Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('[data-msg]'), function (b) {
      b.addEventListener('click', function () {
        to = list[Number(b.getAttribute('data-i'))]; channel = b.getAttribute('data-msg');
        $('pp-title').textContent = (channel === 'sms' ? 'Text ' : 'Email ') + to.name;
        $('pp-subject-row').hidden = channel === 'sms';
        $('pp-subject').value = ''; $('pp-text').value = ''; $('pp-send').disabled = false; say('pp-msg', '');
        box.showModal();
      });
    });
    $('pp-close').addEventListener('click', function () { box.close(); });
    $('pp-send').addEventListener('click', function () {
      $('pp-send').disabled = true; say('pp-msg', 'Sending...');
      api('/admin/portal', { action: 'message', id: to.id, channel: channel, subject: $('pp-subject').value, message: $('pp-text').value })
        .then(function () { say('pp-msg', 'Sent. It is in her conversation in your CRM.'); })
        .catch(function (e) { $('pp-send').disabled = false; say('pp-msg', e.message, false); });
    });
    $('pp-refresh').addEventListener('click', function () { portal = null; drawPeople(); });
    $('pt-add-btn').addEventListener('click', function () { change({ action: 'add', email: $('pt-add').value }); });
    $('pt-preview').addEventListener('click', function () {
      var w = window.open('', '_blank');
      api('/admin/portal', { action: 'preview' }).then(function (r) { if (w) w.location = r.url; else location.href = r.url; })
        .catch(function (e) { if (w) w.close(); say('pt-add-msg', e.message, false); });
    });
    Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('[data-remove]'), function (b) {
      b.addEventListener('click', function () {
        if (window.confirm('Remove ' + b.getAttribute('data-name') + ' from this retreat checklist?')) change({ action: 'remove', id: b.getAttribute('data-remove') });
      });
    });
  }

  /* ---------- emails ---------- */
  var emails = null;
  function drawEmails() {
    if (!emails) {
      loading('Loading your retreat emails...');
      return api('/admin/retreat/emails').then(function (d) { emails = d.emails; if (view === 'emails') drawEmails(); }).catch(fail);
    }
    var html = '<div class="toolbar-row">' + backButton() + '</div><p class="stage-note">In the order a woman receives them. Edit opens the email in your CRM.</p><div class="home-list">';
    emails.forEach(function (m) {
      html += '<div class="home-card"><div class="home-card-main"><h3>' + esc(m.name) + '</h3><p class="rt-note"><strong>Sends:</strong> ' + esc(m.when) + '</p>'
        + (m.note ? '<p class="rt-note">' + esc(m.note) + '</p>' : '') + '</div><div>'
        + (m.preview ? '<a class="toolbar-btn" href="' + esc(m.preview) + '" target="_blank" rel="noopener">Preview &#8599;</a> ' : '')
        + (m.edit ? '<a class="toolbar-btn" href="' + esc(m.edit) + '" target="_blank" rel="noopener">Edit &#8599;</a>' : '') + '</div></div>';
    });
    ctx.panelEl.innerHTML = html + '</div>';
    wireBack();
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

  return { show: show, home: home, canLeave: canLeave, reset: function () { view = 'home'; dirty = 0; frame = null; portal = null; emails = null; } };
})();
