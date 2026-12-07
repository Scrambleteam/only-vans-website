/* ═══════════════════════════════════════════
   ONLY VANS — "Alive" effects (prototype)
   1. Brand switch: curtain drops, logo flies to the centre, next page lands it in the header
   2. Home intro: the van reverses, then drives off screen as you scroll
   3. 3D scroll reveals, tilting cards with glare, photo parallax
   Loaded in <head> (no defer) so a page arriving from a brand switch is covered before it paints.
   ═══════════════════════════════════════════ */
(function () {
    'use strict';

    var root = document.documentElement;
    root.classList.add('alive-js');
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var KEY = 'ovBrandSwitch';

    // ─── Arrival check (runs before the body exists) ───
    var arrival = null;
    try {
        var raw = sessionStorage.getItem(KEY);
        if (raw) {
            sessionStorage.removeItem(KEY);
            var data = JSON.parse(raw);
            if (data && Date.now() - data.t < 6000) arrival = data;
        }
    } catch (e) { /* storage blocked: no transition */ }
    if (arrival && !reduced) root.classList.add('brand-arriving');

    function onReady(fn) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
        else fn();
    }

    function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
    function seg(p, a, b) { return clamp((p - a) / (b - a), 0, 1); }
    function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function easeIn(t) { return t * t * t; }

    // ═════════ 1. BRAND SWITCH ═════════
    function brandOfPage() { return document.body.classList.contains('brand-ab') || /ab-automotive\.html$/.test(location.pathname) ? 'ab' : 'ov'; }
    // Where a link goes: null for other sites, downloads, admin, or a jump within this page
    function targetOf(href) {
        var u;
        try { u = new URL(href, location.href); } catch (e) { return null; }
        if (u.origin !== location.origin || !/^https?:$/.test(u.protocol)) return null;
        if (!/(\.html|\/)$/.test(u.pathname) || /admin\.html$/.test(u.pathname)) return null;
        var norm = function (p) { return p.replace(/index\.html$/, ''); };
        if (norm(u.pathname) === norm(location.pathname)) return null;
        return { brand: /ab-automotive\.html$/.test(u.pathname) ? 'ab' : 'ov' };
    }
    function logoSrc(brand) {
        var logo = document.querySelector('.logo-group a[href*="' + (brand === 'ab' ? 'ab-automotive' : 'index') + '"] img');
        var src = logo ? logo.getAttribute('src') : (brand === 'ab' ? 'images/ab-automotive-logo.png' : 'images/logo.png');
        return src.replace(/-neon\.png$/, '.png');
    }
    function headerLogo(brand) {
        return document.querySelector('.logo-group a[href*="' + (brand === 'ab' ? 'ab-automotive' : 'index') + '"] img');
    }
    function makeCurtain(brand, down) {
        var c = document.createElement('div');
        c.className = 'brand-curtain' + (brand === 'ab' ? ' to-ab' : '');
        if (down) { c.style.transition = 'none'; c.classList.add('down'); }
        document.body.appendChild(c);
        return c;
    }
    function makeFlyer(brand) {
        var img = document.createElement('img');
        img.className = 'brand-flyer';
        img.alt = '';
        img.src = logoSrc(brand);
        document.body.appendChild(img);
        return img;
    }
    function centreBox(ratio) {
        var w = Math.min(window.innerWidth * 0.7, 640);
        var h = w / ratio;
        return { left: (window.innerWidth - w) / 2, top: (window.innerHeight - h) / 2, width: w, height: h };
    }
    function boxTransform(box, base) {
        var s = box.width / base.width;
        return 'translate(' + box.left + 'px,' + box.top + 'px) scale(' + s + ')';
    }

    function leave(link, brand) {
        var from = headerLogo(brand);
        var curtain = makeCurtain(brand, false);
        var flyer = makeFlyer(brand);
        var start = from ? from.getBoundingClientRect() : null;
        var ratio = start && start.height ? start.width / start.height : 1.9;
        if (!start || !start.width) start = { left: window.innerWidth / 2 - 60, top: 20, width: 120, height: 120 / ratio };
        var end = centreBox(ratio);
        flyer.style.width = start.width + 'px';
        flyer.style.transform = boxTransform(start, start);
        if (from) from.style.visibility = 'hidden';

        requestAnimationFrame(function () {
            curtain.classList.add('down');
            flyer.animate([
                { transform: boxTransform(start, start) + ' perspective(800px) rotateY(0deg)', opacity: 1 },
                { transform: boxTransform({ left: start.left, top: end.top * 0.6, width: start.width * 2.2 }, start) + ' perspective(800px) rotateY(-25deg)', opacity: 1, offset: 0.45 },
                { transform: boxTransform(end, start) + ' perspective(800px) rotateY(0deg)', opacity: 1 }
            ], { duration: 850, easing: 'cubic-bezier(0.7, 0, 0.2, 1)', fill: 'forwards' });
        });

        try { sessionStorage.setItem(KEY, JSON.stringify({ brand: brand, t: Date.now() })); } catch (e) { /* ignore */ }
        setTimeout(function () { location.href = link.href; }, 950);
    }

    // Ordinary page change within the same brand: a quick curtain, no logo
    function leaveQuick(link) {
        var curtain = makeCurtain(null, false);
        curtain.classList.add('quick');
        requestAnimationFrame(function () { requestAnimationFrame(function () { curtain.classList.add('down'); }); });
        try { sessionStorage.setItem(KEY, JSON.stringify({ kind: 'page', t: Date.now() })); } catch (e) { /* ignore */ }
        setTimeout(function () { location.href = link.href; }, 440);
    }

    function arriveQuick() {
        var curtain = makeCurtain(null, true);
        curtain.classList.add('quick');
        root.classList.add('brand-ready');
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                curtain.style.transition = '';
                curtain.classList.remove('down');
                curtain.classList.add('up');
                setTimeout(function () { curtain.remove(); root.classList.remove('brand-arriving', 'brand-ready'); }, 500);
            });
        });
    }

    function arrive(data) {
        var brand = data.brand;
        var curtain = makeCurtain(brand, true);
        var to = headerLogo(brand);
        var flyer = makeFlyer(brand);
        root.classList.add('brand-ready');

        function run() {
            var target = to ? to.getBoundingClientRect() : null;
            var ratio = target && target.height ? target.width / target.height : 1.9;
            var start = centreBox(ratio);
            flyer.style.width = start.width + 'px';
            flyer.style.transform = boxTransform(start, start);
            if (to) to.style.visibility = 'hidden';
            var anim = flyer.animate([
                { transform: boxTransform(start, start) + ' perspective(800px) rotateX(0deg)' },
                { transform: boxTransform(start, start) + ' perspective(800px) rotateX(0deg) scale(1.06)', offset: 0.25 },
                { transform: target ? boxTransform(target, start) : boxTransform(start, start) }
            ], { duration: 800, delay: 120, easing: 'cubic-bezier(0.7, 0, 0.2, 1)', fill: 'forwards' });
            setTimeout(function () {
                curtain.style.transition = '';
                curtain.classList.remove('down');
                curtain.classList.add('up');
            }, 520);
            anim.onfinish = function () {
                if (to) to.style.visibility = '';
                flyer.remove();
                setTimeout(function () { curtain.remove(); root.classList.remove('brand-arriving', 'brand-ready'); }, 700);
            };
        }
        // wait for the header logo to have its size
        if (to && !to.complete) to.addEventListener('load', run, { once: true });
        else requestAnimationFrame(run);
    }

    function initBrandSwitch() {
        document.addEventListener('click', function (e) {
            if (reduced || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            var link = e.target.closest && e.target.closest('a[href]');
            if (!link || link.target === '_blank') return;
            if (link.hasAttribute('download')) return;
            var to = targetOf(link.getAttribute('href'));
            if (!to) return;
            e.preventDefault();
            if (to.brand !== brandOfPage()) leave(link, to.brand);
            else leaveQuick(link);
        });
        // returning with the back button from the bfcache: undo the half-finished exit
        window.addEventListener('pageshow', function (ev) {
            if (!ev.persisted) return;
            document.querySelectorAll('.brand-curtain, .brand-flyer').forEach(function (n) { n.remove(); });
            document.querySelectorAll('.logo-group img').forEach(function (n) { n.style.visibility = ''; });
        });
    }

    // ═════════ 2. HOME INTRO ═════════
    function initIntro() {
        var intro = document.querySelector('.ov-intro');
        if (!intro) return;
        var stage = intro.querySelector('.ov-stage');
        var reveal = intro.querySelector('.ov-reveal');
        if (reduced) { stage.style.setProperty('--rv', 1); reveal.classList.add('on'); return; }

        var target = 0, current = 0, running = false;
        function measure() {
            var r = intro.getBoundingClientRect();
            var span = r.height - window.innerHeight;
            target = span > 0 ? clamp(-r.top / span, 0, 1) : 0;
        }
        function render(p) {
            var vw = window.innerWidth / 100;
            var back = easeInOut(seg(p, 0.08, 0.35));    // reversing
            var stop = seg(p, 0.35, 0.45);                // brake dip
            var fade = easeInOut(seg(p, 0.5, 0.75));      // parked van fades back as the headline arrives
            var vx = -16 * vw * back;
            var dip = Math.sin(stop * Math.PI);
            var reversing = p > 0.08 && p < 0.37 ? 1 : 0;
            var lane = -back * 420;
            var set = function (k, v) { stage.style.setProperty(k, v); };
            set('--vx', vx.toFixed(1) + 'px');
            set('--vy', (dip * 6).toFixed(1) + 'px');
            set('--vry', (-8 - back * 10).toFixed(2) + 'deg');
            set('--vrz', (dip * 1.6).toFixed(2) + 'deg');
            set('--vs', (1 - fade * 0.12).toFixed(3));
            set('--vo', (1 - fade).toFixed(3));
            set('--skew', '0deg');
            set('--rev', reversing ? (0.6 + 0.4 * Math.sin(p * 120)).toFixed(2) : 0);
            set('--beam', 0.45);
            set('--lane', lane.toFixed(0) + 'px');
            set('--speed', 0);
            set('--hint', (1 - seg(p, 0.02, 0.08)).toFixed(2));
            var rv = easeInOut(seg(p, 0.62, 0.92));
            set('--rv', rv.toFixed(3));
            reveal.classList.toggle('on', rv > 0.6);
        }
        function tick() {
            current += (target - current) * 0.12;
            if (Math.abs(target - current) < 0.0005) current = target;
            render(current);
            if (current !== target) requestAnimationFrame(tick);
            else running = false;
        }
        function kick() { measure(); if (!running) { running = true; requestAnimationFrame(tick); } }
        window.addEventListener('scroll', kick, { passive: true });
        window.addEventListener('resize', kick);
        measure(); current = target; render(current);
    }

    // ═════════ 3. DEPTH: reveals, tilt, parallax ═════════
    function initReveals() {
        if (!document.body.classList.contains('alive')) return;
        document.querySelectorAll('.section-title, .glass-card, .why-grid > *, .contact-grid > *, .ab-cta-section .container > *, .cta-section .container > *, .driver-card, .sponsor-card, .racing-page-image, .about-content > *, .faq-list > *')
            .forEach(function (el) { if (!el.closest('.ov-intro')) el.classList.add('reveal'); });
        var els = document.querySelectorAll('.reveal, .reveal-fade');
        if (reduced || !('IntersectionObserver' in window)) { els.forEach(function (el) { el.classList.add('in'); }); return; }
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (!en.isIntersecting) return;
                en.target.classList.add('in');
                io.unobserve(en.target);
                if (en.target.classList.contains('glass-card')) setTimeout(function () { en.target.classList.add('tilt-ready'); }, 1000);
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
        els.forEach(function (el) { io.observe(el); });
    }

    function initTilt() {
        if (reduced || !document.body.classList.contains('alive')) return;
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        document.querySelectorAll('.glass-card').forEach(function (card) {
            card.addEventListener('pointermove', function (e) {
                var r = card.getBoundingClientRect();
                var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
                card.style.setProperty('--ry', ((x - 0.5) * 14).toFixed(2) + 'deg');
                card.style.setProperty('--rx', ((0.5 - y) * 12).toFixed(2) + 'deg');
                card.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
                card.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
                card.style.setProperty('--glare', 1);
            });
            card.addEventListener('pointerleave', function () {
                card.style.setProperty('--rx', '0deg');
                card.style.setProperty('--ry', '0deg');
                card.style.setProperty('--glare', 0);
            });
        });
    }

    function initParallax() {
        if (reduced || !document.body.classList.contains('alive')) return;
        var imgs = document.querySelectorAll('.van-photo-inner img, .mechanic-photo-inner img');
        if (!imgs.length) return;
        var queued = false;
        function update() {
            queued = false;
            imgs.forEach(function (img) {
                var r = img.parentElement.getBoundingClientRect();
                if (r.bottom < 0 || r.top > window.innerHeight) return;
                var off = (r.top + r.height / 2 - window.innerHeight / 2) * -0.18;
                img.style.setProperty('--py', off.toFixed(1) + 'px');
            });
        }
        window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
        update();
    }

    onReady(function () {
        initBrandSwitch();
        if (arrival && !reduced) { if (arrival.kind === 'page') arriveQuick(); else arrive(arrival); }
        initIntro();
        initReveals();
        initTilt();
        initParallax();
    });
})();
