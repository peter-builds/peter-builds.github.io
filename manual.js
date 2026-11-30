/* Peter Builds / The Build Manual
   Numbers notebook entries as build steps per project (oldest = 01),
   builds the notebook's step index, keyboard step-through (J / K),
   and fills the home page's "latest step" panel from notebook.html.
   New entries need no extra work: paste a new <article class="notebook-entry">
   at the top of the list and everything renumbers itself. */
(function () {
    'use strict';

    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    /* Strip accents so "Robótica" -> "Robotica"; falls back gracefully where normalize() is missing. */
    var plain = function (s) { return s.normalize ? s.normalize('NFD').replace(/[̀-ͯ]/g, '') : s; };
    var slug = function (s) { return plain(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };

    function projectOf(article) {
        var meta = article.querySelector('.entry-meta');
        if (!meta) return { name: 'Notebook', detail: '' };
        var detail = meta.querySelector('span');
        var name = '';
        meta.childNodes.forEach(function (node) {
            if (node.nodeType === 3) name += node.textContent;
        });
        return { name: name.trim() || 'Notebook', detail: detail ? detail.textContent.trim() : '' };
    }

    /* Project code from the project name: "Initiative Tracker" -> IT, "Fab Academy" -> FA, "Robot" -> RO,
       "Robótica Básica" -> RB. Names with no Latin letters or digits fall back to NB. */
    function codeOf(name) {
        var words = plain(name).replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
        if (!words.length) return 'NB';
        if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
        return words.slice(0, 3).map(function (w) { return w[0]; }).join('').toUpperCase();
    }

    /* Returns entries in page order with project, step number, code and id. */
    function numberSteps(root) {
        var articles = Array.prototype.slice.call(root.querySelectorAll('.notebook-entry'));
        var counts = {};
        var info = articles.map(function (a) { return { el: a, project: projectOf(a) }; });
        for (var i = info.length - 1; i >= 0; i--) {
            var key = info[i].project.name;
            counts[key] = (counts[key] || 0) + 1;
            info[i].step = counts[key];
            info[i].label = pad(counts[key]);
            info[i].prefix = codeOf(key);
            info[i].code = info[i].prefix + '·' + info[i].label;
            info[i].id = 'step-' + (slug(key) || info[i].prefix.toLowerCase()) + '-' + info[i].label;
        }
        /* Two different project names can share a slug ("DAP-R" and "DAP R"): keep every id unique.
           Oldest entries claim their id first, so links to existing steps never change. */
        var seen = {};
        for (var j = info.length - 1; j >= 0; j--) {
            var id = info[j].id, n = 2;
            while (seen[id]) id = info[j].id + '-' + n++;
            seen[id] = true;
            info[j].id = id;
        }
        return info;
    }

    function textOf(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }

    function takeawayOf(article) {
        var boxes = article.querySelectorAll('.entry-notes > div');
        var last = boxes[boxes.length - 1];
        return last ? textOf(last.querySelector('p')) : '';
    }

    /* A photo or video whose file can't be found (typo in the path, or a template placeholder left in)
       shows a labelled empty frame with the path, instead of a broken-image icon. */
    function markMissing(fig, path) {
        if (!fig || fig.classList.contains('is-missing')) return;
        fig.classList.add('is-missing');
        var note = document.createElement('p');
        note.className = 'media-missing';
        note.innerHTML = '<b>File not found</b><code></code>';
        var shown = path || '(no file path)';
        try { shown = decodeURI(shown); } catch (e) { /* keep the raw path */ }
        note.querySelector('code').textContent = shown;
        var media = fig.querySelector('.frame-media') || fig.querySelector('img, video');
        if (media) media.insertAdjacentElement('afterend', note); else fig.insertBefore(note, fig.firstChild);
    }

    function guardMedia(root) {
        root.querySelectorAll('.entry-gallery img').forEach(function (img) {
            var fig = img.closest('figure');
            var src = img.getAttribute('src') || '';
            if (!src || /\/FOLDER\//.test(src)) return markMissing(fig, src);
            img.addEventListener('error', function () { markMissing(fig, src); });
            if (img.complete && img.naturalWidth === 0 && img.currentSrc) markMissing(fig, src);
        });
        root.querySelectorAll('.entry-gallery video').forEach(function (video) {
            var fig = video.closest('figure');
            var sources = video.querySelectorAll('source');
            var last = sources[sources.length - 1];
            var src = (last && last.getAttribute('src')) || video.getAttribute('src') || '';
            if (!src || /\/FOLDER\//.test(src)) return markMissing(fig, src);
            var miss = function () { markMissing(fig, src.split('#')[0]); };
            (last || video).addEventListener('error', miss);
            /* The source may already have failed before this script ran. */
            if (video.networkState === 3) miss();
        });
    }

    /* ---------- Notebook page ---------- */
    function initNotebook() {
        var list = document.querySelector('.notebook-list');
        if (!list) return;
        guardMedia(list);
        var steps = numberSteps(list);
        if (!steps.length) return;

        steps.forEach(function (s, idx) {
            var a = s.el;
            a.id = s.id;
            a.setAttribute('data-step', s.label);
            var meta = a.querySelector('.entry-meta');
            if (meta) {
                meta.setAttribute('data-step-label', s.label);
                if (!meta.querySelector('.step-code')) {
                    var chip = document.createElement('b');
                    chip.className = 'step-code';
                    chip.textContent = 'Step ' + s.code;
                    meta.appendChild(chip);
                }
            }
            if (idx === 0) a.classList.add('is-latest');
            a.querySelectorAll('.entry-gallery figure').forEach(function (fig, f) {
                fig.setAttribute('data-edge', s.code + ' / F' + pad(f + 1));
            });
            a.querySelectorAll('.entry-notes p').forEach(function (p) {
                if (textOf(p).toUpperCase() === 'PENDING') {
                    p.innerHTML = '<span class="pending">PENDING</span>';
                }
            });
        });

        /* Older steps collapse to title + parts + takeaway on phones (CSS applies it under 620px). */
        steps.forEach(function (s, idx) {
            if (idx === 0) return;
            var body = s.el.querySelector(':scope > div:not(.entry-meta)');
            if (!body || body.querySelector('.step-toggle')) return;
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'step-toggle';
            btn.setAttribute('aria-expanded', 'false');
            btn.textContent = 'Show full step';
            btn.addEventListener('click', function () { setOpen(s.el, s.el.classList.contains('is-collapsed')); });
            body.appendChild(btn);
            s.el.classList.add('is-collapsed');
        });
        function setOpen(el, open) {
            el.classList.toggle('is-collapsed', !open);
            var b = el.querySelector('.step-toggle');
            if (b) { b.setAttribute('aria-expanded', String(open)); b.textContent = open ? 'Hide full step' : 'Show full step'; }
        }
        function openTarget() {
            var id = location.hash.slice(1);
            var el = id && document.getElementById(id);
            if (el && el.classList.contains('notebook-entry')) setOpen(el, true);
        }
        window.addEventListener('hashchange', openTarget);
        openTarget();

        var index = document.querySelector('.step-index');
        if (index) {
            var groups = [];
            var byName = {};
            steps.forEach(function (s) {
                if (!byName[s.project.name]) {
                    byName[s.project.name] = [];
                    groups.push(s.project.name);
                }
                byName[s.project.name].push(s);
            });
            index.innerHTML = groups.map(function (name) {
                var items = byName[name].slice().reverse();
                return '<section><h2><b>' + esc(name) + '</b> / ' + esc(items[0].prefix) + ' / ' + items.length + (items.length === 1 ? ' step' : ' steps') + '</h2><ol>' +
                    items.map(function (s) {
                        return '<li><a href="#' + s.id + '"' + (s.el.classList.contains('is-latest') ? ' class="is-latest"' : '') +
                            ' aria-label="' + esc(name + ' step ' + s.label + ': ' + textOf(s.el.querySelector('h2'))) + '">' + s.label + '</a></li>';
                    }).join('') + '</ol></section>';
            }).join('');
            index.classList.add('is-ready');
            var hint = document.querySelector('.key-hint');
            if (hint) hint.hidden = false;
        }

        document.addEventListener('keydown', function (e) {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            var tag = (e.target.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
            var k = e.key.toLowerCase();
            if (k !== 'j' && k !== 'k') return;
            var y = window.scrollY + 40;
            var current = 0;
            steps.forEach(function (s, i) { if (s.el.offsetTop <= y) current = i; });
            var next = k === 'j' ? Math.min(current + 1, steps.length - 1) : Math.max(current - 1, 0);
            if (k === 'j' && steps[0].el.offsetTop > y) next = 0;
            var target = steps[next];
            history.replaceState(null, '', '#' + target.id);
            openTarget();
            target.el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            target.el.querySelector('h2') && target.el.setAttribute('tabindex', '-1');
            target.el.focus({ preventScroll: true });
        });
    }

    /* ---------- Home: latest step panel ---------- */
    function initHome() {
        var panel = document.querySelector('[data-latest-step]');
        if (!panel || !window.fetch || !window.DOMParser) return;
        fetch('notebook.html', { cache: 'no-cache' })
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
            .then(function (html) {
                var doc = new DOMParser().parseFromString(html, 'text/html');
                var steps = numberSteps(doc);
                if (!steps.length) return;
                var latest = steps[0];
                var a = latest.el;

                set('[data-field="project"]', latest.project.name);
                set('[data-field="detail"]', latest.project.detail);
                set('[data-field="step"]', latest.label);
                set('[data-field="code"]', 'Step ' + latest.code);
                set('[data-field="title"]', textOf(a.querySelector('h2')));

                var take = takeawayOf(a);
                var takeEl = panel.querySelector('[data-field="takeaway"]');
                if (takeEl) {
                    if (!take || take.toUpperCase() === 'PENDING') takeEl.innerHTML = '<span class="pending">PENDING</span>';
                    else takeEl.textContent = take;
                }

                var parts = a.querySelectorAll('.entry-parts li');
                var partsBox = panel.querySelector('[data-field="parts"]');
                if (partsBox) {
                    if (parts.length) {
                        partsBox.innerHTML = Array.prototype.map.call(parts, function (li) {
                            return '<li>' + esc(textOf(li)) + '</li>';
                        }).join('');
                        partsBox.closest('.box').hidden = false;
                    } else {
                        partsBox.closest('.box').hidden = true;
                    }
                }

                var link = panel.querySelector('[data-field="link"]');
                if (link) link.setAttribute('href', 'notebook.html#' + latest.id);

                /* Photo: this step's lead figure, else the newest earlier step in the same project that has one. */
                var source = null;
                var sourceStep = null;
                for (var i = 0; i < steps.length && !source; i++) {
                    if (steps[i].project.name !== latest.project.name) continue;
                    var fig = steps[i].el.querySelector('.entry-gallery figure[data-lead]');
                    if (fig && fig.querySelector('img')) { source = fig; sourceStep = steps[i]; }
                }
                var frame = panel.querySelector('.frame');
                if (source && frame) {
                    var img = source.querySelector('img');
                    var target = frame.querySelector('img');
                    var src = img.getAttribute('src');
                    var mine = frame.querySelector('.callouts');
                    if (target.getAttribute('src') !== src) {
                        /* If the notebook's photo path is wrong, put the built-in photo and its
                           labels back rather than showing a broken image on the home page. */
                        var fallback = { src: target.getAttribute('src'), alt: target.getAttribute('alt'),
                            callouts: mine ? mine.innerHTML : '' };
                        target.addEventListener('error', function revert() {
                            target.removeEventListener('error', revert);
                            target.setAttribute('src', fallback.src);
                            target.setAttribute('alt', fallback.alt);
                            if (mine) { mine.innerHTML = fallback.callouts; mine.hidden = false; }
                        });
                        target.setAttribute('src', src);
                        target.setAttribute('alt', img.getAttribute('alt') || '');
                    }
                    /* Use the notebook photo's labels; with none, show none rather than the built-in photo's. */
                    var callouts = source.querySelector('.callouts');
                    if (mine) {
                        mine.innerHTML = callouts ? callouts.innerHTML : '';
                        mine.hidden = !callouts;
                    }
                    var cap = frame.querySelector('[data-field="caption"]');
                    if (cap) cap.textContent = textOf(source.querySelector('figcaption'));
                    var borrowed = sourceStep !== latest;
                    frame.classList.toggle('is-borrowed', borrowed);
                    var from = frame.querySelector('[data-field="photo-step"]');
                    if (from) from.textContent = borrowed ? 'Photo from step ' + sourceStep.code : 'Step ' + latest.code;
                }
            })
            .catch(function () { /* static fallback stays in place */ });

        function set(sel, value) {
            var el = panel.querySelector(sel);
            if (el && value) el.textContent = value;
        }
    }

    /* Links that open a new tab say so to screen readers, including ones added to the notebook later. */
    function markNewTabLinks() {
        document.querySelectorAll('a[target="_blank"]').forEach(function (a) {
            if (a.querySelector('.sr-only')) return;
            var cue = document.createElement('span');
            cue.className = 'sr-only';
            cue.textContent = ' (opens in a new tab)';
            a.appendChild(cue);
        });
    }

    markNewTabLinks();
    initNotebook();
    initHome();
})();
