/* The admin's Email Footer > Welcome Email section: the words people get after subscribing. */
window.KKWelcome = (function () {
  'use strict';
  var ctx, data = null, dirty = false;
  function api(body) {
    var o = { headers: ctx.authHeaders() };
    if (body) { o.method = 'POST'; o.body = JSON.stringify(body); }
    return fetch(ctx.WORKER_BASE + '/admin/welcome', o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { ctx.logOut('Your session expired. Please log in again.'); throw new Error('Signed out'); }
        if (!r.ok) throw new Error(j.error || 'That did not work (' + r.status + ').');
        return j;
      });
    });
  }
  function show(c) {
    ctx = c; dirty = false;
    var holder = c.panelEl;
    holder.innerHTML = '<p class="panel-loading">Loading your welcome email...</p>';
    api().then(function (d) { data = d; draw(holder); })
      .catch(function (e) { holder.innerHTML = '<p class="panel-error">' + ctx.esc(e.message) + '</p>'; });
  }
  function draw(holder) {
    holder.innerHTML = '<div class="confirm-card"><h2>Welcome Email</h2>'
      + '<p class="rt-note">Sent when someone subscribes. Leave a blank line between paragraphs. {{contact.first_name}} becomes their first name. Your footer is added underneath.</p>'
      + '<textarea class="wl-body" rows="12" aria-label="Email words"></textarea>'
      + '<p class="rt-note">The subject line is set in the <a href="https://app.yourvbm.com/v2/location/' + ctx.esc(data.locationId) + '/automation/workflow/' + ctx.esc(data.workflowId) + '" target="_blank" rel="noopener">Subscribe Confirmation workflow &#8599;</a></p>'
      + '<button type="button" class="save-btn">Save Email</button><p class="save-msg" role="status"></p></div>';
    var box = holder.querySelector('textarea'), btn = holder.querySelector('.save-btn'), msg = holder.querySelector('.save-msg');
    box.value = data.body;
    box.addEventListener('input', function () { dirty = true; msg.textContent = ''; });
    btn.addEventListener('click', function () {
      btn.disabled = true; msg.className = 'save-msg ok'; msg.textContent = 'Saving...';
      api({ body: box.value }).then(function (r) { data.body = r.body; dirty = false; msg.textContent = 'Saved. The next email uses these words.'; })
        .catch(function (e) { msg.className = 'save-msg err'; msg.textContent = e.message; })
        .then(function () { btn.disabled = false; });
    });
  }
  function canLeave() {
    if (dirty && !window.confirm('Your email changes are not saved. Leave without saving?')) return false;
    dirty = false;
    return true;
  }
  return { show: show, canLeave: canLeave };
})();
