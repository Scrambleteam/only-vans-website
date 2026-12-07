// Vercel function: emails a website enquiry to the Only Vans inbox.
//
// Settings (Vercel → only-vans-website → Settings → Environment Variables):
//   RESEND_API_KEY  key from resend.com (required)
//   ENQUIRY_FROM    verified sender, e.g. "Only Vans Website <enquiries@onlyvanslimited.com>" (required)
//   ENQUIRY_TO      inbox that receives enquiries (defaults to Info@onlyvans4u.com)
//
// The customer's email is set as Reply-To, so pressing Reply answers them directly.

const TOPICS = {
    'van-sales': 'Buying a van',
    'part-ex': 'Selling or part-exchanging a van',
    'servicing': 'Servicing or repairs',
    'wet-belt': 'Wet belt replacement',
    'bodywork': 'Bodywork (AB Automotive)',
    'horse-box': 'Horse box',
    'other': 'Something else',
};
const SOURCES = {
    'google-search': 'Google search',
    'google-maps': 'Google Maps',
    'facebook': 'Facebook',
    'instagram': 'Instagram',
    'autotrader': 'AutoTrader or another van listing site',
    'recommended': 'Recommended by someone',
    'returning': 'Used us before',
    'passing': 'Drove past',
    'other': 'Somewhere else',
};
const BRANDS = ['Only Vans', 'AB Automotive'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(v, max) {
    return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}
function oneLine(v, max) {
    return clean(v, max).replace(/[\r\n]+/g, ' ');
}
function esc(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function readBody(req) {
    if (req.body && typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
        try { return JSON.parse(req.body); } catch { return Object.fromEntries(new URLSearchParams(req.body)); }
    }
    return {};
}

module.exports = async function handler(req, res) {
    const wantsJson = String(req.headers.accept || '').includes('application/json');
    const back = (ok) => {
        if (wantsJson) return;
        res.statusCode = 303;
        res.setHeader('Location', '/' + (ok ? '?enquiry=sent' : '?enquiry=failed') + '#contact');
        res.end();
    };
    const reply = (status, body) => {
        if (!wantsJson) return back(body.ok);
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(body));
    };

    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return reply(405, { ok: false, error: 'method' });
    }

    const b = await readBody(req);

    // Spam traps: a hidden field people never see, and forms sent faster than a person can type.
    if (clean(b.website, 200) || (b.elapsed !== undefined && Number(b.elapsed) < 3000)) {
        return reply(200, { ok: true });
    }

    const e = {
        name: oneLine(b.name, 100),
        phone: oneLine(b.phone, 30),
        email: oneLine(b.email, 150),
        topic: TOPICS[b.topic] ? b.topic : 'other',
        reg: oneLine(b.reg, 12).toUpperCase(),
        contactBy: b.contact_by === 'email' ? 'Email' : 'Phone',
        source: SOURCES[b.source] || '',
        message: clean(b.message, 3000),
        brand: BRANDS.includes(b.brand) ? b.brand : 'Only Vans',
        page: oneLine(b.page, 200),
    };
    if (!e.name || !e.phone || !e.message || !EMAIL_RE.test(e.email)) {
        return reply(400, { ok: false, error: 'missing' });
    }

    const key = process.env.RESEND_API_KEY;
    const from = process.env.ENQUIRY_FROM;
    const to = process.env.ENQUIRY_TO || 'Info@onlyvans4u.com';
    if (!key || !from) {
        console.error('enquiry: RESEND_API_KEY or ENQUIRY_FROM is not set');
        return reply(500, { ok: false, error: 'not-configured' });
    }

    const topic = TOPICS[e.topic];
    const rows = [
        ['Name', e.name],
        ['Phone', e.phone],
        ['Email', e.email],
        ['Enquiry', topic],
        ['Vehicle reg', e.reg || '—'],
        ['Prefers', e.contactBy],
        ['Found us via', e.source || 'Not given'],
        ['Sent from', e.brand + (e.page ? ' (' + e.page + ')' : '')],
    ];
    const text = rows.map(([k, v]) => k + ': ' + v).join('\n') + '\n\nMessage:\n' + e.message;
    const html =
        '<div style="font-family:Arial,sans-serif;font-size:15px;color:#0f172a">' +
        '<h2 style="margin:0 0 12px;color:#0055bd">New website enquiry: ' + esc(topic) + '</h2>' +
        '<table style="border-collapse:collapse">' +
        rows.map(([k, v]) => '<tr><td style="padding:4px 16px 4px 0;color:#64748b">' + esc(k) + '</td><td style="padding:4px 0"><strong>' + esc(v) + '</strong></td></tr>').join('') +
        '</table>' +
        '<p style="margin:18px 0 6px;color:#64748b">Message</p>' +
        '<div style="white-space:pre-wrap;background:#f6f9fc;border:1px solid #dbe4ee;border-radius:8px;padding:12px">' + esc(e.message) + '</div>' +
        '<p style="margin-top:18px;color:#64748b;font-size:13px">Press Reply to answer ' + esc(e.name) + ' directly.</p>' +
        '</div>';

    try {
        const r = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                from,
                to: [to],
                reply_to: e.email,
                subject: 'Website enquiry: ' + topic + ' from ' + e.name + (e.brand === 'AB Automotive' ? ' (AB Automotive)' : ''),
                text,
                html,
            }),
        });
        if (!r.ok) {
            console.error('enquiry: email provider said', r.status, (await r.text()).slice(0, 300));
            return reply(502, { ok: false, error: 'send' });
        }
    } catch (err) {
        console.error('enquiry: could not reach email provider', err && err.message);
        return reply(502, { ok: false, error: 'send' });
    }
    return reply(200, { ok: true });
};
