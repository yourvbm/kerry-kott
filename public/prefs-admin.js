/* The admin's Email Footer > Preferences section: snoozable series, who is snoozed, and one person's lists. */
window.KKPrefs = (function () {
  'use strict';
  var ctx, data = null, person = null;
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
  function say(id, text, bad) { var el = $(id); if (el) { el.textContent = text; el.className = 'save-msg ' + (bad ? 'err' : 'ok'); } }
  function show(c) {
    ctx = c;
    ctx.panelEl.innerHTML = '<p class="panel-loading">Loading preferences...</p>';
    person = null;
    api('/admin/prefs').then(function (d) { data = d; draw(); })
      .catch(function (e) { ctx.panelEl.innerHTML = '<p class="panel-error">' + esc(e.message) + '</p>'; });
  }
  function box(attr, on, text) { return '<label class="pf-box"><input type="checkbox" ' + attr + (on ? ' checked' : '') + '> ' + text + '</label>'; }
  function seriesCard(s, i) {
    var all = data.workflows || [];
    var found = all.filter(function (w) { return w.id === s.workflowId; })[0];
    var options = '<option value="">Choose a workflow...</option>' + all.map(function (w) {
      return '<option value="' + esc(w.id) + '"' + (w.id === s.workflowId ? ' selected' : '') + '>' + esc(w.name) + (w.published ? '' : ' (draft)') + '</option>';
    }).join('');
    if (s.workflowId && !found) options += '<option value="' + esc(s.workflowId) + '" selected>' + (data.workflows ? 'This workflow no longer exists' : 'Current workflow') + '</option>';
    var open = s.workflowId && (found || !data.workflows)
      ? '<a href="https://app.yourvbm.com/v2/location/' + esc(data.locationId) + '/automation/workflow/' + esc(s.workflowId) + '" target="_blank" rel="noopener">Open Workflow &#8599;</a>' : '';
    return '<div class="pf-series" data-s="' + i + '">'
      + '<label>Workflow<select data-f="workflowId">' + options + '</select></label>'
      + '<label>Name readers see<input type="text" data-f="name" value="' + esc(s.name) + '"></label>'
      + '<div class="pf-row">' + box('data-f="snooze"', s.snooze, 'Can be snoozed') + box('data-f="ready"', s.ready, 'Ready') + open
      + '<button type="button" class="ft-add" data-drop="' + i + '">Remove</button></div>'
      + '<small>' + (s.id ? 'Tag to skip in the workflow: snooze - ' + esc(s.id) : 'The tag is made when you save.') + '</small></div>';
  }
  function draw() {
    if (!$('pf-root') && !ctx.panelEl.querySelector('.panel-loading')) return;
    var h = '<div id="pf-root" class="confirm-card"><h2>Snoozed Now</h2>';
    h += data.snoozed.length ? '<table class="pf-table"><tr><th>Who</th><th>What</th><th>Until</th><th></th></tr>' + data.snoozed.map(function (s, i) {
      return '<tr><td>' + esc(s.name || s.email) + '<br><small>' + esc(s.email) + '</small></td><td>' + esc(s.what) + '</td><td>' + (s.until ? esc(new Date(s.until).toLocaleDateString('en-US')) : 'Until unsnoozed')
        + '</td><td><button type="button" class="ft-add" data-unsnooze="' + i + '">Unsnooze</button></td></tr>';
    }).join('') + '</table>' : '<p class="rt-note">Nobody is snoozed.</p>';
    h += '<h2>Snoozable Series</h2><p class="rt-note">Pick the workflow that sends each series. Readers only see it once it is marked Ready, which means that workflow skips snoozed people.</p>'
      + (data.workflows ? '' : '<p class="panel-error">The workflow list did not load. Please refresh before changing a series.</p>')
      + data.series.map(seriesCard).join('')
      + '<button type="button" class="ft-add" id="pf-add">+ Add a Series</button> <button type="button" class="save-btn" id="pf-series">Save Series</button><p id="pf-smsg" class="save-msg" role="status"></p>';
    h += '<h2>One Person\'s Preferences</h2><div class="ft-link"><input type="text" class="ft-url" id="pf-email" placeholder="Their email" aria-label="Their email"><button type="button" class="ft-add" id="pf-find">Look Up</button></div>';
    if (person) {
      h += '<p><b>' + esc(person.name) + '</b></p>' + data.lists.map(function (l) { return box('data-list="' + l.id + '"', person.lists[l.id], esc(l.name)); }).join('')
        + (person.unsubscribed ? '<p class="rt-note">They used Unsubscribe, so no marketing reaches them whatever is ticked here.</p>' : '')
        + '<p class="rt-note">Only turn something back on when they have asked you to.</p><button type="button" class="save-btn" id="pf-person">Save Their Preferences</button>';
    }
    h += '<p id="pf-pmsg" class="save-msg" role="status"></p></div>';
    ctx.panelEl.innerHTML = h;
    var root = $('pf-root');
    root.addEventListener('input', function (e) {
      var row = e.target.closest('[data-s]');
      if (row) {
        var s = data.series[+row.dataset.s], f = e.target.dataset.f;
        s[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
        if (f === 'workflowId') {
          var w = (data.workflows || []).filter(function (x) { return x.id === s.workflowId; })[0];
          if (w && !s.name) s.name = w.name;
          draw();
        }
      }
      if (e.target.dataset.list) person.lists[e.target.dataset.list] = e.target.checked;
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var fail = function (id) { return function (err) { b.disabled = false; say(id, err.message, true); }; };
      if (b.dataset.unsnooze !== undefined) {
        var s = data.snoozed[+b.dataset.unsnooze];
        if (!window.confirm('Unsnooze ' + (s.name || s.email) + ' for "' + s.what + '"?')) return;
        b.disabled = true;
        api('/admin/prefs/unsnooze', { c: s.c, key: s.key }).then(function (d) { data = d; draw(); }).catch(fail('pf-smsg'));
      } else if (b.dataset.drop !== undefined) {
        if (!window.confirm('Remove this series? Press Save Series to keep the change.')) return;
        data.series.splice(+b.dataset.drop, 1); draw();
      } else if (b.id === 'pf-add') { data.series.push({ id: '', name: '', workflowId: '', snooze: true, ready: false }); draw(); }
      else if (b.id === 'pf-series') {
        api('/admin/prefs/series', { series: data.series }).then(function (r) { data.series = r.series; draw(); say('pf-smsg', 'Saved.'); }).catch(fail('pf-smsg'));
      } else if (b.id === 'pf-find') {
        say('pf-pmsg', 'Looking...');
        api('/admin/prefs/find', { email: $('pf-email').value }).then(function (p) { person = p; draw(); }).catch(fail('pf-pmsg'));
      } else if (b.id === 'pf-person') {
        api('/admin/prefs/set', { c: person.c, lists: person.lists }).then(function () { say('pf-pmsg', 'Saved, with a note on their contact.'); }).catch(fail('pf-pmsg'));
      }
    });
  }
  return { show: show };
})();
