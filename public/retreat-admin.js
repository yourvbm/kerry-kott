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
    ctx.appEl.classList.toggle('rt-wide', view === 'people');
    if (view === 'details') return drawDetails();
    if (view === 'edit') return; // the editor is built once by openEditor
    if (view === 'confirm') return drawConfirm();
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
      + card('Retreat Emails', 'Every retreat email: when it sends, a preview and where to edit it.', 'emails', 'Open')
      + card('Dates, Times &amp; Details', 'Retreat and call dates, early bird, price, arrival, address, links and starting a new retreat.', 'details', 'Edit')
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
        if (a === 'people' || a === 'details' || a === 'confirm' || a === 'emails') go(a);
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
    if (!portal || !data) {
      loading('Loading dates and details...');
      return Promise.all([portal || api('/admin/portal'), data || api('/admin/retreat')])
        .then(function (r) { portal = r[0]; data = r[1]; if (view === 'details') drawDetails(); }).catch(fail);
    }
    var d = portal.dates;
    function row(id, label, type, value, note) {
      return '<div class="stage-row"><label for="' + id + '">' + label + '</label><input type="' + type + '" id="' + id + '" value="' + esc(value) + '">'
        + (note ? '<p class="stage-note">' + note + '</p>' : '') + '</div>';
    }
    var perks = portal.early.perks || (data.fields.filter(function (f) { return f.key === 'retreat_early_bird_perks'; })[0] || {}).value || '';
    if (perks === 'TBD') perks = '';
    var html = '<div class="toolbar-row rt-stickybar">' + backButton() + '<button type="button" class="save-btn" id="rt-details-save">Save Dates &amp; Details</button><span class="save-msg" id="rt-details-msg"></span></div>'
      + '<div class="confirm-card"><h2>Dates</h2><p class="stage-note">These fill the website, the emails and each participant&#39;s calendar. Times are Michigan time. A date left empty does not show on calendars.</p>'
      + row('pt-start', 'Retreat starts', 'date', d.startDate)
      + row('pt-arrive', 'Arrival time', 'text', d.arrivalTime, 'For example 12-2PM.')
      + row('pt-end', 'Retreat ends', 'date', d.endDate, portal.prepDate ? 'Preparation begins ' + esc(portal.prepDate) + ' (two weeks before, added for you).' : 'Preparation is added for you, two weeks before the start.')
      + row('pt-depart', 'Departure time', 'text', d.departureTime, 'For example 2-6PM.')
      + row('pt-pre', 'Pre-retreat group call', 'datetime-local', d.preCall)
      + row('pt-post', 'Post-retreat group call', 'datetime-local', d.postCall)
      + dateRow('rt-closes', 'Last day to apply (optional)', data.settings.closeDate, 'On Automatic, the wait list takes over the day after this. Left empty, it takes over the day the retreat starts.')
      + '</div>'
      + '<div class="confirm-card"><h2>Early Bird</h2>'
      + row('pt-early', 'Early bird deadline', 'date', portal.early.deadline, 'Anyone who registers on or before this day is tagged <code>retreat - early bird</code> and sees the perk on their checklist.')
      + '<div class="stage-row"><label>Early bird perks</label>' + perkList(perks, ' id="pt-perks"') + '</div></div>';
    // The early bird values are edited in the card above, so they are not repeated here.
    var fields = data.fields.filter(function (f) { return f.key !== 'retreat_early_bird_perks' && f.key !== 'retreat_early_bird_deadline'; });
    var call = d.preCall || d.postCall;
    var needs = { retreat_dates: d.startDate, retreat_registration_closes: d.startDate || data.settings.closeDate, retreat_call_dates: call, retreat_call_time: call,
      retreat_session_deadline: d.startDate, retreat_arrival_window: d.startDate, retreat_departure_window: d.startDate };
    var groups = [];
    fields.forEach(function (f) { if (groups.indexOf(f.group) === -1) groups.push(f.group); });
    groups.forEach(function (g) {
      html += '<div class="confirm-card"><h2>' + esc(g === 'Early bird and VIP' ? 'VIP' : g) + '</h2>';
      fields.filter(function (f) { return f.group === g; }).forEach(function (f) {
        var id = 'rt-f-' + f.key;
        // A date line with nothing picked yet says so, and shows what is still out there.
        var waiting = f.key in needs && !needs[f.key];
        var attrs = ' id="' + id + '"' + (f.auto ? ' readonly class="rt-auto"' : ' data-key="' + f.key + '"');
        html += '<div class="stage-row"><label for="' + id + '">' + esc(f.name) + (f.page ? ' <span class="rt-pill">website + emails</span>' : ' <span class="rt-pill">emails</span>') + '</label>'
          + (f.long ? perkList(f.value === 'TBD' ? '' : f.value, attrs)
            : '<input type="text"' + attrs + ' value="' + esc(waiting || f.value === 'TBD' ? '' : f.value) + '"' + (f.auto ? ' placeholder="Fills in from the dates above"' : '') + '>')
          + (waiting && f.value && f.value !== 'TBD' && f.value !== 'Coming soon' ? '<p class="stage-note">Until then it still reads: ' + esc(f.value) + '</p>' : '')
          + '<div class="rt-tags">Email merge tag: <code tabindex="0" role="button" title="Click to copy">' + esc(f.tag) + '</code>' + (f.page ? ' &nbsp;On the page: <code tabindex="0" role="button" title="Click to copy">{{' + f.key + '}}</code>' : '') + '</div></div>';
      });
      html += '</div>';
    });
    html += '<div class="confirm-card"><h2>Finished With This Retreat?</h2><p class="stage-note">Starting a new retreat signs these participants out, empties their subscribed calendar and begins a fresh calendar with no dates. Their answers stay in your CRM.</p>'
      + '<div class="save-row"><button type="button" class="home-card-delete" id="pt-new">Close this retreat and start a new one</button><span class="save-msg" id="pt-msg"></span></div></div>';
    ctx.panelEl.innerHTML = html;
    wireBack();
    wirePerks();

    function copy(code) {
      navigator.clipboard.writeText(code.textContent).then(function () {
        code.classList.add('copied');
        setTimeout(function () { code.classList.remove('copied'); }, 1200);
      });
    }
    Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('.rt-tags code'), function (c) {
      c.addEventListener('click', function () { copy(c); });
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter') copy(c); });
    });

    $('rt-details-save').addEventListener('click', function () {
      var values = {};
      var empty = null;
      Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('[data-key]'), function (i) {
        var f = data.fields.filter(function (x) { return x.key === i.getAttribute('data-key'); })[0];
        var v = i.value.trim();
        // Deleting every perk is allowed; "TBD" reads as blank everywhere.
        if (!v && f.long) { if (f.value && f.value !== 'TBD') values[f.key] = 'TBD'; return; }
        if (!v && (f.inCrm ? f.value !== '' : false)) empty = f.name;
        if (v && (v !== f.value || !f.inCrm)) values[f.key] = v;
      });
      if (empty) { say('rt-details-msg', '"' + empty + '" can\'t be empty.', false); return; }
      var btn = $('rt-details-save'); btn.disabled = true; say('rt-details-msg', 'Saving to the website, calendar and CRM...');
      // Calendar dates first: it works out the values that come from them.
      api('/admin/portal', { action: 'dates', startDate: $('pt-start').value, endDate: $('pt-end').value, preCall: $('pt-pre').value, postCall: $('pt-post').value, earlyDeadline: $('pt-early').value, earlyPerks: $('pt-perks').value, closeDate: $('rt-closes').value, arrivalTime: $('pt-arrive').value, departureTime: $('pt-depart').value })
        .then(function (r) { portal = r; return api('/admin/retreat', { values: values }); })
        .then(function (r) { data = r; draw(); say('rt-details-msg', 'Saved.'); })
        .catch(function (e) { btn.disabled = false; say('rt-details-msg', e.message, false); });
    });
    $('pt-new').addEventListener('click', function () {
      if (!window.confirm('Close this retreat? Everyone listed loses access and their calendar empties. This cannot be undone.')) return;
      say('pt-msg', 'Closing...');
      api('/admin/portal', { action: 'new' }).then(function (r) { portal = r; data = null; drawDetails(); })
        .catch(function (e) { say('pt-msg', e.message, false); });
    });
  }

  /* ---------- shared by the dates, registrants and emails views ---------- */
  var portal = null;
  function loading(text) { ctx.panelEl.innerHTML = '<div class="toolbar-row">' + backButton() + '</div><p class="panel-loading">' + text + '</p>'; wireBack(); }
  function fail(e) { if (view === 'details' || view === 'people' || view === 'emails') { loading(''); ctx.panelEl.innerHTML += '<p class="panel-error">' + esc(e.message) + '</p>'; wireBack(); } }
  /* ---------- perks: one box each, stored one per line ---------- */
  function perkList(value, attrs) {
    return '<div class="rt-perks"><textarea hidden' + attrs + '>' + esc(value) + '</textarea><div class="rt-perk-rows"></div>'
      + '<button type="button" class="rt-perk-add">+ Add a Perk</button></div>';
  }
  function wirePerks() {
    Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('.rt-perks'), function (list) {
      var store = list.querySelector('textarea'), rows = list.querySelector('.rt-perk-rows');
      function keep() {
        store.value = Array.prototype.map.call(rows.querySelectorAll('input'), function (i) { return i.value.trim(); }).filter(Boolean).join('\n');
      }
      function add(text) {
        var row = document.createElement('div');
        row.className = 'rt-perk';
        row.innerHTML = '<input type="text" aria-label="Perk" placeholder="One perk"><button type="button" aria-label="Delete this perk" title="Delete this perk">&times;</button>';
        row.firstChild.value = text;
        row.firstChild.addEventListener('input', keep);
        row.lastChild.addEventListener('click', function () { row.remove(); if (!rows.children.length) add(''); keep(); });
        rows.appendChild(row);
        return row.firstChild;
      }
      (store.value.split('\n').filter(Boolean).concat(store.value ? [] : [''])).forEach(add);
      list.querySelector('.rt-perk-add').addEventListener('click', function () { add('').focus(); });
    });
  }

  /* ---------- registrants ---------- */
  // A spreadsheet of what is on screen plus every answer. Excel, Numbers and Sheets open it.
  function exportAnswers() {
    function cell(v) {
      v = String(Array.isArray(v) ? v.join(', ') : v == null ? '' : v);
      // Stops a typed answer from running as a spreadsheet formula.
      if (/^[=+\-@\t\r]/.test(v) && !/^\+[\d ().-]+$/.test(v)) v = "'" + v;
      return '"' + v.replace(/"/g, '""') + '"';
    }
    var head = ['Name', 'Email', 'Phone', 'VIP', 'Early Bird']
      .concat(portal.questions.map(function (q) { return q.label; }), portal.columns.map(function (c) { return 'Checklist: ' + c.label; }), ['Done']);
    var rows = portal.people.map(function (p) {
      var a = p.answers || {};
      return [p.name, p.email, p.phone, p.vip ? 'Yes' : '', p.early ? 'Yes' : '']
        .concat(portal.questions.map(function (q) { return a[q.id]; }),
          portal.columns.map(function (c) { return c.key in p.items ? (p.items[c.key] ? 'Done' : 'Not yet') : 'n/a'; }),
          [p.done + ' of ' + p.total]);
    });
    var csv = [head].concat(rows).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
    var link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'retreat-answers-' + new Date().toLocaleDateString('en-CA') + '.csv';
    document.body.appendChild(link); link.click(); link.remove();
  }

  function drawPeople() {
    if (!portal) {
      loading('Loading your registrants...');
      return api('/admin/portal').then(function (d) { portal = d; if (view === 'people') drawPeople(); }).catch(fail);
    }
    var list = portal.people;
    var html = '<div class="toolbar-row">' + backButton() + ' <button type="button" class="toolbar-btn" id="pp-refresh">Refresh</button>'
      + (list.length ? ' <button type="button" class="toolbar-btn" id="pp-export">Export Answers</button>' : '') + '</div>'
      + '<div class="confirm-card"><h2>Registrants (' + list.length + ')</h2>';
    if (!list.length) html += '<p class="stage-note">No one is registered for this retreat yet.</p>';
    else {
      html += '<p class="stage-note">&#10003; done &nbsp; &#9675; still to do &nbsp; &ndash; does not apply to her. Click a name to open her contact in your CRM.</p>'
        + '<table class="rt-table"><thead><tr><th>Name</th>'
        + portal.columns.map(function (c) { return '<th class="rt-col">' + esc(c.label) + '</th>'; }).join('') + '<th class="rt-col">Done</th></tr></thead><tbody>';
      list.forEach(function (p, i) {
        html += '<tr><td class="rt-who"><a href="' + esc(p.crm) + '" target="_blank" rel="noopener">' + esc(p.name) + ' &#8599;</a>'
          + (p.early ? ' <span class="rt-pill">early bird</span>' : '') + (p.vip ? ' <span class="rt-pill">VIP</span>' : '')
          + '<div class="rt-reach"><button type="button" data-msg="sms" data-i="' + i + '"' + (p.phone ? '' : ' disabled title="No mobile number on her contact"') + '>Text</button>'
          + '<button type="button" data-msg="email" data-i="' + i + '"' + (p.email ? '' : ' disabled title="No email on her contact"') + '>Email</button>'
          + (p.link ? '<button type="button" data-copy="' + i + '" title="Her personal sign-in link. Send it only to her.">Copy Link</button>' : '')
          + '<button type="button" class="rt-remove" data-remove="' + esc(p.id) + '" data-name="' + esc(p.name) + '">Remove</button></div></td>'
          + portal.columns.map(function (c) {
            var has = c.key in p.items, yes = has && p.items[c.key];
            return '<td class="rt-col ' + (yes ? 'rt-yes' : 'rt-no') + '" data-label="' + esc(c.label) + '" aria-label="' + esc(c.label) + ': ' + (yes ? 'done' : has ? 'not done' : 'does not apply') + '">'
              + (yes ? '&#10003;' : has ? '&#9675;' : '&ndash;') + '</td>';
          }).join('') + '<td class="rt-col rt-total" data-label="Done">' + p.done + '/' + p.total + '</td></tr>';
      });
      html += '</tbody></table>';
    }
    html += '<div class="stage-row"><label for="pt-add">Give someone access by email</label><input type="text" id="pt-add" placeholder="Their email in your CRM"></div>'
      + '<div class="save-row"><button type="button" class="toolbar-btn" id="pt-add-btn">Add</button><button type="button" class="toolbar-btn" id="pt-preview">Preview the Checklist &#8599;</button><span class="save-msg" id="pt-add-msg"></span></div></div>';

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
    Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('[data-copy]'), function (b) {
      b.addEventListener('click', function () {
        var link = list[b.getAttribute('data-copy')].link;
        navigator.clipboard.writeText(link).then(function () {
          b.textContent = 'Copied';
          setTimeout(function () { b.textContent = 'Copy Link'; }, 1500);
        }).catch(function () { window.prompt('Copy her link:', link); });
      });
    });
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
    if ($('pp-export')) $('pp-export').addEventListener('click', exportAnswers);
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
    var html = '<div class="toolbar-row">' + backButton() + '</div><p class="stage-note">In the order a woman receives them. Edit opens the email in your CRM.</p>'
      + '<div class="stage-row"><label for="rt-test-to">Send tests to</label><input type="email" id="rt-test-to" placeholder="An email that is in your CRM"></div><div class="home-list">';
    emails.forEach(function (m, i) {
      html += '<div class="home-card"><div class="home-card-main"><h3>' + esc(m.name) + '</h3><p class="rt-note"><strong>Sends:</strong> ' + esc(m.when) + '</p>'
        + (m.note ? '<p class="rt-note">' + esc(m.note) + '</p>' : '') + '</div><div>'
        + (m.preview ? '<a class="toolbar-btn" href="' + esc(m.preview) + '" target="_blank" rel="noopener">Preview &#8599;</a> ' : '')
        + (m.edit ? '<a class="toolbar-btn" href="' + esc(m.edit) + '" target="_blank" rel="noopener">Edit &#8599;</a>' : '')
        + (m.test ? ' <button type="button" class="toolbar-btn" data-test="' + i + '">Send Test</button><p class="rt-note save-msg" id="rt-test-' + i + '"></p>' : '') + '</div></div>';
    });
    ctx.panelEl.innerHTML = html + '</div>';
    wireBack();
    var box = $('rt-test-to');
    box.value = localStorage.getItem('kk-test-to') || '';
    Array.prototype.forEach.call(ctx.panelEl.querySelectorAll('[data-test]'), function (b) {
      b.addEventListener('click', function () {
        var i = b.getAttribute('data-test'), note = 'rt-test-' + i, to = box.value.trim();
        if (!to) { say(note, 'Type an address in "Send tests to" first.', false); box.focus(); return; }
        b.disabled = true; say(note, 'Sending...');
        api('/admin/retreat/emails', { name: emails[i].name, to: to })
          .then(function () { localStorage.setItem('kk-test-to', to); say(note, 'Sent to ' + to + '.'); b.disabled = false; })
          .catch(function (e) { say(note, e.message, false); b.disabled = false; });
      });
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

  return { show: show, home: home, canLeave: canLeave, reset: function () { view = 'home'; dirty = 0; frame = null; portal = null; emails = null; } };
})();
