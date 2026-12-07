/* Enquiry form: checks the fields, sends them to /api/enquiry and shows the result
   without leaving the page. Without JavaScript the form still posts normally. */
(function () {
    'use strict';
    var form = document.querySelector('.enquiry-form');
    if (!form) return;
    var status = form.querySelector('.enquiry-status');
    var button = form.querySelector('button[type="submit"]');
    var started = Date.now();
    var sentFlag = /[?&]enquiry=(sent|failed)/.exec(location.search);

    function say(text, kind) {
        status.textContent = text;
        status.className = 'enquiry-status' + (kind ? ' is-' + kind : '');
    }

    function check() {
        var bad = null;
        form.querySelectorAll('[required]').forEach(function (el) {
            var ok = el.value.trim() !== '' && (el.type !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()));
            el.closest('.field').classList.toggle('has-error', !ok);
            if (!ok && !bad) bad = el;
        });
        return bad;
    }

    if (sentFlag) {
        if (sentFlag[1] === 'sent') say('Thanks, your enquiry has been sent. We\'ll be in touch soon.', 'ok');
        else say('Sorry, that didn\'t send. Please call us on 01235 376044 or email Info@onlyvans4u.com.', 'error');
    }

    // "Enquire about this van" buttons on the stock list pre-fill the form
    document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-enquire-van]');
        if (!b) return;
        var van = decodeURIComponent(b.getAttribute('data-enquire-van') || '');
        if (form.topic) form.topic.value = 'van-sales';
        if (form.message && !form.message.value.trim()) form.message.value = "I'm interested in the " + van + '. Is it still available?';
    });

    form.addEventListener('input', function (e) {
        var field = e.target.closest('.field');
        if (field && field.classList.contains('has-error')) check();
    });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        var bad = check();
        if (bad) {
            say('Please fill in the highlighted fields.', 'error');
            bad.focus();
            return;
        }
        var data = {};
        new FormData(form).forEach(function (v, k) { data[k] = String(v).trim(); });
        data.elapsed = Date.now() - started;
        data.page = location.pathname;

        button.disabled = true;
        button.textContent = 'Sending…';
        say('');

        fetch('/api/enquiry', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify(data)
        }).then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (body) {
                if (!res.ok || !body.ok) throw new Error(body.error || 'failed');
            });
        }).then(function () {
            form.classList.add('is-sent');
            form.reset();
            say('Thanks, your enquiry has been sent. We\'ll be in touch soon.', 'ok');
            button.textContent = 'Sent';
        }).catch(function () {
            button.disabled = false;
            button.textContent = 'Send enquiry';
            say('Sorry, that didn\'t send. Please call us on 01235 376044 or email Info@onlyvans4u.com.', 'error');
        });
    });
})();
