(function () {
  'use strict';

  // a button gives in under the finger or the mouse and springs back when let
  // go. Played here rather than with CSS :active, which lasts only as long as
  // the press: a quick tap still shows the whole of it. It moves "scale", not
  // "transform", so it adds to the hover's lift instead of undoing it
  var PRESSABLE = '.btn, .hero-link';
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest(PRESSABLE);
    if (!b || !b.animate || e.button > 0) return;
    if (b._press) b._press.cancel();
    var down = b._press = b.animate([{ scale: '1' }, { scale: '0.92' }],
                                    { duration: 110, easing: 'ease-out', fill: 'forwards' });
    function release() {
      document.removeEventListener('pointerup', release, true);
      document.removeEventListener('pointercancel', release, true);
      down.finished.then(function () {
        if (b._press !== down) return;
        var up = b._press = b.animate(
          [{ scale: '0.92' }, { scale: '1.05', offset: 0.5 }, { scale: '1' }],
          { duration: 380, easing: 'ease-out' });
        down.cancel();
        up.onfinish = function () { if (b._press === up) b._press = null; };
      }, function () {});
    }
    document.addEventListener('pointerup', release, true);
    document.addEventListener('pointercancel', release, true);
  }, true);

  var root = document.documentElement,
      mark = document.querySelector('.mark'),
      parts = [].slice.call(document.querySelectorAll('[data-part]')),
      skip = document.getElementById('skip'),
      calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
      timers = [],
      split = false,
      entering = !calm;   // Home's opening: the logo dark on white until the photos have covered it


  /* ------------------------------------------------- centre the halves -- */

  /* em sits left of centre and studio right of it while they still read as
     one word, so each needs its own sideways nudge to end up centred on its
     own line. offsetLeft ignores transforms, so this stays correct after the
     split and can be recomputed on any resize. */
  function place() {
    var half = mark.clientWidth / 2;
    parts.forEach(function (p) {
      var dx = half - (p.offsetLeft + p.offsetWidth / 2);
      p.style.setProperty('--dx', dx.toFixed(1) + 'px');
    });
    // the whole word's width, for docking it at the top left on Studio
    var last = parts[parts.length - 1];
    root.style.setProperty('--logo-w', (last.offsetLeft + last.offsetWidth - parts[0].offsetLeft) + 'px');
  }

  place();
  addEventListener('resize', place);
  addEventListener('load', place);   // font swap can change the metrics


  /* ------------------------------------------------------------ pages -- */

  /* Studio, Lavori and Contatti are three views chosen by the URL hash
     (Studio when there is none). Changing page replays the opening: the logo
     comes back to the middle as "em studio", the view is swapped while it
     covers the screen, then it settles again: whole at the top on Studio,
     parted into em and studio on the others. */
  var views = [].slice.call(document.querySelectorAll('.view')),
      links = [].slice.call(document.querySelectorAll('.corner--tr a')),
      active = null, swap = 0;

  function target() {
    var id = location.hash.slice(1);
    return views.filter(function (v) { return v.id === id; })[0] || views[0];
  }

  function current(v) {
    var href = v.id === 'studio' ? '#home' : '#' + v.id;
    links.forEach(function (a) {
      if (a.getAttribute('href') === href) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  // move a page's scroll without the smooth glide the CSS asks for
  function jump(el, top) {
    el.style.scrollBehavior = 'auto';
    el.scrollTop = top;
    el.style.scrollBehavior = '';
  }

  // the projects have their own page now: an old #lavori link goes there
  function land(glide) {
    if (location.hash === '#lavori') location.replace('lavori.html');
    else if (glide) studio.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function show(v) {
    if (v.id === 'contatti') wear('navy');
    if (v.id === 'chi-siamo') wear('blue');
    rewatch(v);
    views.forEach(function (x) { x.classList.toggle('is-active', x === v); });
    current(v);
    root.classList.toggle('on-contatti', v.id === 'contatti');
    root.classList.toggle('on-chi', v.id === 'chi-siamo');
    root.classList.toggle('on-studio', v.id === 'studio');
    jump(v, 0);
    footReset();
    if (v.id === 'studio') size();
    footSize();
  }

  // every page wears the logo small in the top left corner
  function settle(v) {
    root.classList.add('is-top');
  }

  // the colour a page opens in, and the logo's tone on it
  function dress(v) {
    return SCENES[v === studio ? sceneEls[0].getAttribute('data-scene') : v.id === 'contatti' ? 'navy' : 'blue'];
  }

  /* The next page's colour falls over the screen like a curtain, under the
     logo in the middle; the logo turns to its tone as the curtain passes it.
     The curtain stays down until the page under it is swapped. */
  var FALL = 1700, curtain = null;
  function fall(sc) {
    if (curtain) curtain.remove();
    curtain = document.body.appendChild(document.createElement('div'));
    curtain.className = 'curtain';
    curtain.style.background = sc[0];
    paintBars(sc[0]);   // it falls from the top: the bar is its colour at once
    if (calm) return setTone(sc[1]);
    curtain.animate([{ transform: 'translateY(-100%)' }, { transform: 'none' }],
                    { duration: FALL, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' });
    // the menu turns as the curtain's edge reaches it (the ease is about 4t³ at the start)
    var reach = Math.min(0.5, (document.querySelector('.corner--tr').getBoundingClientRect().bottom + 6) / innerHeight);
    setTimeout(function () { root.setAttribute('data-menu', sc[1]); }, FALL * Math.cbrt(reach / 4));
    setTimeout(function () { setTone(sc[1]); }, FALL * 0.5);
  }
  function lift() {
    if (curtain) { curtain.remove(); curtain = null; }
    root.removeAttribute('data-menu');   // the page's own tone takes the menu back
  }

  function go() {
    var v = target();
    if (v === active) { current(v); if (v === studio) land(true); return; }
    var first = !active;
    active = v;
    if (!split || first) { show(v); land(false); return; }   // the opening reveals it
    // the page fades, the logo comes back to the middle, then goes back up on the new page
    // (is-beside too: leaving the top of Home it would hold the logo where Home's heading was)
    root.classList.remove('is-split', 'is-top', 'is-docked', 'is-beside');
    clearTimeout(swap);
    fall(dress(v));
    swap = setTimeout(function () {
      var again = v === studio && !calm;
      if (again) hideHome();
      show(v);
      lift();
      settle(v);
      land(false);
      // back on Home its words and photos come in again, as at the opening,
      // rather than being there already as the curtain goes
      if (again) requestAnimationFrame(function () {
        requestAnimationFrame(function () { root.classList.add('is-text', 'is-strip'); });
      });
    }, calm ? 0 : FALL + 150);         // the curtain down, plus a beat
  }

  addEventListener('hashchange', go);

  // Home's words and photos back to where they start, at once: going out
  // through their transitions they would only turn round halfway
  function hideHome() {
    root.classList.add('is-reset');
    root.classList.remove('is-text', 'is-strip');
    getComputedStyle(document.querySelector('.hero-text')).opacity;   // commit the hidden state
    document.querySelector('.strip a') && getComputedStyle(document.querySelector('.strip a')).opacity;
    root.classList.remove('is-reset');
  }

  /* Lavori is a page of its own. Rather than cut to it, close the logo back
     to the middle as on any change of page, turn the colour to its white, then
     go; the Lavori page is told (sessionStorage) to start from this logo. */
  [].forEach.call(document.querySelectorAll('a[href="lavori.html"]'), function (a) {
    a.addEventListener('click', function (e) {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // a new tab: just follow the link
      e.preventDefault();
      clearTimeout(swap);
      root.classList.remove('is-split', 'is-top', 'is-docked', 'is-beside');
      fall(['#ffffff', 'light']);   // the Lavori page is white, with the logo in navy
      try { sessionStorage.setItem('em-from', 'home'); } catch (err) {}
      setTimeout(function () { document.body.style.backgroundColor = '#ffffff'; location.href = a.href; }, calm ? 0 : FALL + 100);
    });
  });
  // back from Lavori through the browser's history: open the page again
  addEventListener('pageshow', function (e) {
    if (!e.persisted || !active) return;
    lift();
    settle(active);
    if (active === studio) scrolled(); else wear(active.id === 'chi-siamo' ? 'blue' : 'navy');
    footReset();
    footSize();   // Studio left at its foot: back to the white logo, no band
  });

  /* Studio's first part reads straight down: the slogan fills the first
     screen, and each block after it fades up as the scroll brings it in. */
  var studio = document.getElementById('studio'),
      stepEls = [].slice.call(document.querySelectorAll('#steps > li'));

  /* ------------------------------------------------------- colour -- */

  /* Studio's pages each have a colour of their own, so a boundary between
     two pages is a clean edge; the fixed things at the top (bar, logo, menu)
     change colour as the edge passes under the bar, so they always match the
     page beneath them. */
  var SCENES = {          // page colour, tone of the type and logo
    blue:  ['#334eac', 'dark'],   // the first screen: Home's own blue, the logo and menu white on it
    lilac: ['#ffffff', 'light'],   // straight to white after the blue of the first part
    navy:  ['#091956', 'dark'],
    sand:  ['#eee5dc', 'light'],
    paper: ['#ffffff', 'light'],
    sky:   ['#5783e4', 'dark']
  };

  var sceneEls = [].slice.call(document.querySelectorAll('#studio [data-scene]')),
      sceneTops = [], barH = 0, tone = '', bar = document.querySelector('.bar');
  sceneEls.forEach(function (el) { el.style.backgroundColor = SCENES[el.getAttribute('data-scene')][0]; });

  function setTone(t) {
    if (t === tone) return;
    tone = t;
    root.setAttribute('data-tone', t);
  }

  var base = '';
  function setBase(c) {
    paintBars(c);
    if (c === base) return;   // a new --scene restyles the whole page, so only when it changes
    base = c;
    root.style.setProperty('--scene', c);
    document.body.style.backgroundColor = c;
  }

  // the phone's own bars (the browser's top and bottom) in the colour of the page under them;
  // through Home's opening that is still the white paper, until the blue fills the screen
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  function paintBars(c) {
    if (active === studio && !root.classList.contains('is-full')) c = '#ffffff';
    if (themeMeta && themeMeta.getAttribute('content') !== c) themeMeta.setAttribute('content', c);
  }

  // a page outside Studio (Contatti) simply wears its colour
  function wear(name) { setBase(SCENES[name][0]); setTone(SCENES[name][1]); barColour(''); }

  var barC = '';
  function barColour(c) { if (c !== barC) { barC = c; bar.style.backgroundColor = c; } }
  function hex(c) { return [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }); }
  function mix(a, b, t) {
    a = hex(a); b = hex(b);
    return 'rgba(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }).join(',') + ',0.9)';
  }

  // the logo and the menu wear the tone of the page under the bar; in Home's
  // opening they are dark, on the white, before the photos fill the screen
  function atmosphere(y) {
    if (active !== studio) return;
    var under = y + barH / 2, j = 1;
    for (; j < sceneEls.length && sceneTops[j] <= under; j++);
    var cur = sceneEls[j - 1], sc = SCENES[cur.getAttribute('data-scene')], t = 0;
    // under the first part's fade (CSS .hscroll, 40vh) the bar follows the colour beneath it
    if (cur.id === 'hscroll' && j < sceneEls.length)
      t = Math.min(1, Math.max(0, 1 - (sceneTops[j] - under) / (innerHeight * 0.4)));
    var nx = t > 0 && SCENES[sceneEls[j].getAttribute('data-scene')][0];
    barColour(t > 0 ? mix(sc[0], nx, t) : '');
    setBase(nx || sc[0]);   // a fast scroll shows the page's base where it is not drawn yet
    setTone(entering ? 'light' : sc[1]);
  }

  /* Everything the scroll needs is measured here, on load and resize, so a
     scroll event only reads scrollTop and never makes the page lay out. */
  function size() {
    sceneTops = sceneEls.map(function (el) { return el.offsetTop; });
    barH = bar.offsetHeight;
    if (active === studio) homeEndTop = topIn(homeEnd, studio);   // the services open and close: again here
    scrolled();
  }

  function scrolled() {
    var y = studio.scrollTop, home = split && active === studio;
    atmosphere(y);
    root.classList.toggle('is-docked', home && y > 8);
    footScroll();
  }
  studio.addEventListener('scroll', scrolled, { passive: true });

  /* Every page ends on dark blue: Home on its closing chat, Studio on its
     closing call, Contatti on the footer, and the footer under each. As soon
     as that blue comes under the band at the top, the band goes altogether
     (is-foot, CSS) and stays gone down to the foot, so no band or fade ever
     sits over the closing or the footer; on Studio, once the blue reaches the
     middle of the logo and menu line, they turn white on it (on Home and
     Contatti they already are). Back up, the band (and on Studio the dark
     tone) return. Where the blue starts and where the band and the menu are
     is measured in footSize and size (load, resize, page change), so the
     scroll only reads scrollTop. */
  /* Studio alternates blue and white bands (the opening, who we are, the
     team and the call, the footer): the logo and the menu wear the tone of
     the band under their line, and the white band at the top shows only
     while white is all that is under it. */
  var chi = document.getElementById('chi-siamo'),
      chiBands = [].slice.call(chi.querySelectorAll('.st-hero, .st-white, .st-blue, .site-foot')),
      chiTops = [], chiDark = chiBands.map(function (el) { return !el.classList.contains('st-white'); }),
      chiColour = chiBands.map(function (el) {
        return el.classList.contains('st-white') ? '#ffffff' : el.classList.contains('site-foot') ? '#091956' : '#334eac';
      }),
      chiMenu = document.querySelector('.corner--tr'),
      chiBar = 0, chiLine = 0, foot = 0,
      homeEnd = studio.querySelector('.home-close'), homeEndTop = Infinity,
      con = document.getElementById('contatti'),
      conEnd = con.querySelector('.site-foot'), conEndTop = Infinity, conBar = 0;
  // where an element starts in its scrolling page, measured from the page's top
  function topIn(el, page) {
    return el.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop;
  }
  function footSize() {
    if (active === chi) {
      chiTops = chiBands.map(function (el) { return topIn(el, chi); });
      chiBar = bar.offsetHeight;
      var r = chiMenu.getBoundingClientRect();
      chiLine = r.top + r.height / 2;
    } else if (active === studio) {
      homeEndTop = topIn(homeEnd, studio);
    } else if (active === con) {
      conEndTop = topIn(conEnd, con);
      conBar = bar.offsetHeight;
    }
    footScroll();
  }
  function footScroll() {
    var f = 0;   // 1: blue under the band, so no band
    if (active === chi) {
      var y = chi.scrollTop, under = chiBand(y + chiLine);
      f = chiDark[chiBand(y)] || chiTops.some(function (t, i) { return chiDark[i] && t > y && t < y + chiBar; }) ? 1 : 0;
      setTone(chiDark[under] ? 'dark' : 'light');
      // the phone's bars: the colour of the band at the top of the screen
      paintBars(chiColour[chiBand(y)]);
    } else if (active === studio) {
      f = homeEndTop - studio.scrollTop < barH ? 1 : 0;
    } else if (active === con) {
      f = conEndTop - con.scrollTop < conBar ? 1 : 0;
    }
    if (f === foot) return;
    root.classList.toggle('is-foot', f > 0);
    foot = f;
  }
  // which of Studio's bands is at this height of the page
  function chiBand(p) {
    var j = 0;
    while (j + 1 < chiTops.length && chiTops[j + 1] <= p) j++;
    return j;
  }
  // leaving the page, or coming back to it: the band back
  function footReset() {
    foot = 0;
    root.classList.remove('is-foot');
  }
  chi.addEventListener('scroll', footScroll, { passive: true });
  con.addEventListener('scroll', footScroll, { passive: true });

  /* ------------------------------------------ the services' examples -- */

  /* The five services: a list that stays where it is, and the chosen one
     opens in a panel beside it (as the proposal "3 · Pannello"). The rows
     and the panel are made here from the <details> in the page, which stay
     as they are without JS. Opening, the list's column narrows and the panel's
     widens (CSS: .split-view.has-active); changing service, the panel's
     content fades down and back up with the next one. */
  var rows = [].slice.call(document.querySelectorAll('.svc details')),
      pointer = matchMedia('(hover: hover)'),
      list = document.querySelector('.svc'),
      view = document.getElementById('split-view'),
      splitList = document.getElementById('split-list'),
      splitPanel = document.getElementById('split-panel'),
      activeSplit = -1;
  function $p(id) { return document.getElementById(id); }
  // a photo the page has not loaded yet (settled) is loaded at once
  function srcOf(im) { return im.getAttribute('src') || im.getAttribute('data-src'); }
  var SERVICES = rows.map(function (d, i) {
    var tag = d.querySelector('.svc-tag'), text = d.querySelector('.svc-body > div');
    return {
      num: d.querySelector('.svc-n').textContent,
      title: d.querySelector('.svc-name').firstChild.textContent,
      sub: d.querySelector('.svc-sub').textContent,
      tag: tag ? tag.textContent : '',
      desc: text.querySelector('p:not(.svc-tag)').textContent,
      pic: d.querySelector('.svc-pic img'),
      cap: d.querySelector('.svc-cap').innerHTML,
      tags: [].map.call(d.querySelectorAll('.tags li'), function (li) { return li.textContent; }),
      svc: d.querySelector('.svc-cta').getAttribute('data-svc')
    };
  });
  var splitRows = rows.map(function (d, i) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'custom-row split-row';
    btn.setAttribute('aria-controls', 'split-panel');
    btn.setAttribute('aria-expanded', 'false');
    // the row's number, name (with its floating photo) and few words, as in the page
    [].forEach.call(d.firstElementChild.childNodes, function (n) { btn.appendChild(n.cloneNode(true)); });
    btn.addEventListener('click', function () {
      if (activeSplit === i) closeSplit(); else openSplit(i);
    });
    splitList.appendChild(btn);
    return btn;
  });

  /* Pointing at a name sends a wave down the list: that name swells most,
     the ones beside it less and a beat later, the next ones less again; the
     further ones step back. Leaving the list, the wave settles from there. */
  var names = splitRows.map(function (r) { return r.querySelector('.svc-name'); }),
      SWELL = [1.12, 1.06, 1.025, 1.01], last = 0;
  function wave(at) {
    if (at >= 0) last = at;
    names.forEach(function (n, k) {
      var far = Math.abs(k - last), s = at < 0 ? 1 : SWELL[far] || 1,
          up = s > (n.swell || 1);   // swelling is almost instant; settling back waits a moment
      n.swell = s;
      n.style.setProperty('--s', s);
      n.style.setProperty('--o', at < 0 ? 1 : [1, 0.75, 0.58, 0.48][far] || 0.42);
      // quick both ways, the neighbours a breath behind, so it flows under a moving pointer
      n.style.setProperty('--t', ((up ? 0.22 : 0.3) + far * 0.03).toFixed(2) + 's');
      n.style.setProperty('--d', (0.02 * Math.pow(far, 1.2)).toFixed(3) + 's');
    });
  }
  splitRows.forEach(function (r, i) {
    r.addEventListener('mouseenter', function () { if (pointer.matches && !list.classList.contains('is-busy')) wave(i); });
  });
  splitList.addEventListener('mouseleave', function () { wave(-1); });

  function renderPanel(i) {
    var s = SERVICES[i];
    $p('panel-title').textContent = s.title;
    var pTag = $p('panel-tag');
    pTag.textContent = s.tag; pTag.hidden = !s.tag;
    $p('panel-desc').textContent = s.desc;
    $p('panel-img').src = srcOf(s.pic);
    $p('panel-cap').innerHTML = s.cap;
    $p('panel-tags').innerHTML = '';
    s.tags.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; $p('panel-tags').appendChild(li); });
    $p('panel-cta').setAttribute('data-svc', s.svc);
  }
  /* Opening and closing, the list changes its layout at once (narrower, the
     names smaller, the rows closer) and every row, number and name then
     glides from where it was to where it now is (FLIP): only transforms move,
     so nothing jumps. Animating the columns' widths themselves jerked: the
     browser cannot blend them smoothly, and the panel, squeezed thin for a
     moment, grew very tall and pushed the list down. */
  var svcFlips = [], svcWrap = view.querySelector('.split-panel-wrap'), svcLeaving = 0,
      SVC_EASE = 'cubic-bezier(0.65, 0, 0.35, 1)', SVC_GLIDE = 700, svcBusy = 0;
  function svcParts() {
    var out = [];
    splitRows.forEach(function (r) { out.push(r, r.querySelector('.svc-n'), r.querySelector('.svc-name')); });
    return out;
  }
  function svcRelayout(change, wait) {
    if (calm) return change();
    var els = svcParts(),
        first = els.map(function (el) { return el.getBoundingClientRect(); }),   // where they are seen now, mid-glide too
        // how big a name is seen now: its type size times any glide still under way
        size = els.map(function (el, k) { return k % 3 === 2 ? parseFloat(getComputedStyle(el).fontSize) * (first[k].width / el.offsetWidth || 1) : 0; });
    svcFlips.forEach(function (a) { a.cancel(); });
    svcFlips = [];
    /* While the rows glide under a still pointer they must not react to it:
       each name passing under it swelled and brought its photo up, and the
       glide jerked (CSS .svc.is-busy) */
    list.classList.add('is-busy');
    clearTimeout(svcBusy);
    svcBusy = setTimeout(function () { list.classList.remove('is-busy'); }, SVC_GLIDE + (wait || 0) + 80);
    wave(-1);
    change();
    var last = els.map(function (el) { return el.getBoundingClientRect(); });
    els.forEach(function (el, k) {
      var f = first[k], l = last[k], row = k % 3 === 0, rf = first[k - k % 3], rl = last[k - k % 3],
          // a number or a name moves within its row, which moves itself: only its own share
          dx = row ? f.left - l.left : (f.left - rf.left) - (l.left - rl.left),
          dy = row ? f.top - l.top : (f.top - rf.top) - (l.top - rl.top),
          s = k % 3 === 2 ? size[k] / parseFloat(getComputedStyle(el).fontSize) : 1;
      // the row's line and dark band (::before) stretch or draw in to the row's new size
      if (row && l.width && l.height && (Math.abs(f.width - l.width) > 0.5 || Math.abs(f.height - l.height) > 0.5)) {
        try {
          svcFlips.push(el.animate([
            { transformOrigin: '0 0', transform: 'scale(' + f.width / l.width + ', ' + f.height / l.height + ')' },
            { transformOrigin: '0 0', transform: 'none' }
          ], { duration: SVC_GLIDE, easing: SVC_EASE, delay: wait || 0, fill: 'backwards', pseudoElement: '::before' }));
        } catch (err) {}   // a browser that cannot animate it: it changes at once, as before
      }
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(s - 1) < 0.005) return;
      svcFlips.push(el.animate([
        { transformOrigin: '0 0', transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + s + ')' },
        { transformOrigin: '0 0', transform: 'none' }
      ], { duration: SVC_GLIDE, easing: SVC_EASE, delay: wait || 0, fill: 'backwards' }));
    });
  }
  function openSplit(i) {
    var switching = activeSplit >= 0 && activeSplit !== i;
    activeSplit = i;
    splitRows.forEach(function (r, k) {
      r.classList.toggle('is-active', k === i);
      r.setAttribute('aria-expanded', k === i ? 'true' : 'false');
    });
    wave(-1);
    if (switching) {
      splitPanel.classList.add('is-switching');
      setTimeout(function () { renderPanel(i); splitPanel.classList.remove('is-switching'); }, 160);
    } else {
      renderPanel(i);
      clearTimeout(svcLeaving);
      svcWrap.removeAttribute('style');
      svcRelayout(function () {
        view.classList.add('has-active');
        list.classList.add('is-open');
      });
    }
  }
  function closeSplit() {
    if (activeSplit < 0) return;
    activeSplit = -1;
    // the panel fades out where it is, out of the way, and then the list widens back
    var v = view.getBoundingClientRect(), w = svcWrap.getBoundingClientRect();
    svcRelayout(function () {
      svcWrap.style.cssText = 'left:' + (w.left - v.left) + 'px;top:' + (w.top - v.top) +
        'px;width:' + w.width + 'px;height:' + w.height + 'px;right:auto';
      view.classList.remove('has-active');
      list.classList.remove('is-open');
      splitRows.forEach(function (r) {
        r.classList.remove('is-active');
        r.setAttribute('aria-expanded', 'false');
      });
    }, 250);   // the panel's fade in the CSS, nearly over
    // its position follows the list's new place: the section may have moved
    var v2 = view.getBoundingClientRect();
    svcWrap.style.top = (w.top - v2.top) + 'px';
    clearTimeout(svcLeaving);
    svcLeaving = setTimeout(function () { svcWrap.removeAttribute('style'); }, 400);   // the fade's time in the CSS
  }
  // the card has no buttons of its own: a click anywhere outside it and the
  // names closes it, and so does Esc
  document.addEventListener('click', function (e) {
    if (activeSplit < 0 || !e.target.closest) return;
    if (e.target.closest('#split-panel, .split-row')) return;
    closeSplit();
  });
  addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && activeSplit >= 0) closeSplit();
  });
  /* On a phone the card's content follows a sideways drag of the finger; let
     go past 60px and it slides off that way while the next service (dragged
     left) or the one before (dragged right) comes in from the other side,
     round the five; short of that it springs back. A move that starts mostly
     vertical is the page's scroll and is left alone (CSS: touch-action). */
  var svcTouch = null, svcInner = $p('panel-inner'), svcSliding = false;
  function svcSlide(next, dir) {   // dir: -1 the content leaves to the left, 1 to the right
    var w = splitPanel.offsetWidth * 0.5;
    svcSliding = true;
    svcInner.style.transition = 'transform 0.2s ease-in, opacity 0.2s ease-in';
    svcInner.style.transform = 'translateX(' + dir * w + 'px)';
    svcInner.style.opacity = '0';
    setTimeout(function () {
      activeSplit = next;
      splitRows.forEach(function (r, k) {
        r.classList.toggle('is-active', k === next);
        r.setAttribute('aria-expanded', k === next ? 'true' : 'false');
      });
      renderPanel(next);
      svcInner.style.transition = 'none';
      svcInner.style.transform = 'translateX(' + -dir * w + 'px)';
      svcInner.getBoundingClientRect();   // commit the far side before it comes in
      svcInner.style.transition = 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease';
      svcInner.style.transform = '';
      svcInner.style.opacity = '';
      setTimeout(function () { svcInner.style.transition = ''; svcSliding = false; }, 420);
    }, 200);
  }
  splitPanel.addEventListener('touchstart', function (e) {
    if (svcSliding || e.touches.length !== 1) { svcTouch = null; return; }
    svcTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY, drag: null };
  }, { passive: true });
  splitPanel.addEventListener('touchmove', function (e) {
    if (!svcTouch || activeSplit < 0) return;
    var dx = e.touches[0].clientX - svcTouch.x, dy = e.touches[0].clientY - svcTouch.y;
    if (svcTouch.drag === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) svcTouch.drag = Math.abs(dx) > Math.abs(dy);
    if (!svcTouch.drag) return;
    svcTouch.dx = dx;
    svcInner.style.transition = 'none';
    svcInner.style.transform = 'translateX(' + dx + 'px)';
    svcInner.style.opacity = String(1 - Math.min(Math.abs(dx) / 320, 0.6));
  }, { passive: true });
  function svcRelease() {
    if (!svcTouch) return;
    var dx = svcTouch.dx || 0, drag = svcTouch.drag;
    svcTouch = null;
    if (!drag) return;
    if (Math.abs(dx) > 60) {
      var n = SERVICES.length;
      svcSlide((activeSplit + (dx < 0 ? 1 : -1) + n) % n, dx < 0 ? -1 : 1);
    } else {   // not far enough: back into place
      svcInner.style.transition = 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease';
      svcInner.style.transform = '';
      svcInner.style.opacity = '';
    }
  }
  splitPanel.addEventListener('touchend', svcRelease, { passive: true });
  splitPanel.addEventListener('touchcancel', svcRelease, { passive: true });


  /* ------------------------------------------------- the text rising -- */

  /* Every heading and paragraph on Home and Studio arrives the way the slogan does:
     line by line, each line rising out of its own mask, as the scroll brings
     it in. Plain text is cut into its real lines at that moment (so a late
     font or a resize cannot leave stale breaks); text with links or bold
     rises as one block. Once in, the element gets its own markup back. */
  var risers = calm || !('IntersectionObserver' in window) ? [] :
    [].slice.call(document.querySelectorAll('#studio h2, #studio h3, #studio p, #chi-siamo h2, #chi-siamo h3, #chi-siamo p'))
      // the footer is left still: its line sits too low on the screen to ever be seen coming in
      .filter(function (el) { return !el.closest('.intro, .steps, .hint, .svc, .site-foot') && el.textContent.trim(); });

  function esc(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function cut(el) {
    if (el.children.length) return ['<span class="rl"><span>' + el.innerHTML + '</span></span>'];
    var words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map(function (w) { return '<span class="rw">' + esc(w) + '</span>'; }).join(' ');
    var rows = [], top = null;
    [].forEach.call(el.children, function (w) {
      if (w.offsetTop !== top) { rows.push([]); top = w.offsetTop; }
      rows[rows.length - 1].push(esc(w.textContent));
    });
    return rows.map(function (r) { return '<span class="rl"><span>' + r.join(' ') + '</span></span>'; });
  }

  function rise(el, delay) {
    // risen again before the last rise has finished: start from its own markup
    clearTimeout(el.riseT);
    if (el.riseFrom != null) el.innerHTML = el.riseFrom;
    var original = el.riseFrom = el.innerHTML, rows = cut(el);
    el.innerHTML = rows.join('');
    [].forEach.call(el.children, function (r, i) { r.firstChild.style.transitionDelay = (delay + i * 0.15).toFixed(2) + 's'; });
    el.classList.add('rv-on');
    el.getBoundingClientRect();   // commit the lowered lines before they rise
    el.classList.add('rv-in');
    el.riseT = setTimeout(function () {      // in place: hand the element its own markup back
      el.innerHTML = original;
      el.riseFrom = null;
      el.classList.remove('rv', 'rv-on', 'rv-in');
    }, (delay + rows.length * 0.15 + 1.7) * 1000);
  }

  /* Both pages sit on the screen at once (one hidden), so an element only
     rises while its own page is showing; when a page is shown, whatever is
     still waiting on it is looked at again. The flow's steps light up the
     same way. */
  var seen = null;
  function onShow(el) { return el.closest('.view') === active; }
  if (risers.length) {
    risers.forEach(function (el) { el.classList.add('rv'); });
    seen = new IntersectionObserver(function (es) {
      // what comes in together rises in reading order, a beat apart
      es.filter(function (e) { return e.isIntersecting && onShow(e.target); }).forEach(function (e, i) {
        seen.unobserve(e.target);
        if (e.target.tagName === 'LI') e.target.classList.add('on');
        else rise(e.target, i * 0.2);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    risers.forEach(function (el) { seen.observe(el); });
  }
  if (seen) stepEls.forEach(function (li) { seen.observe(li); });
  else stepEls.forEach(function (li) { li.classList.add('on'); });

  function rewatch(v) {
    if (!seen) return;
    // Studio's words come in again on every visit: back to hidden, under the
    // curtain, with their own markup, to rise as the page shows again
    if (v.id === 'chi-siamo') risers.forEach(function (el) {
      if (el.closest('.view') !== v) return;
      clearTimeout(el.riseT);
      if (el.riseFrom != null) { el.innerHTML = el.riseFrom; el.riseFrom = null; }
      el.classList.remove('rv-on', 'rv-in');
      el.classList.add('rv');
    });
    risers.concat(stepEls).forEach(function (el) {
      if (el.closest('.view') !== v || (el.tagName === 'LI' ? el.classList.contains('on') : !el.classList.contains('rv'))) return;
      seen.unobserve(el);
      seen.observe(el);
    });
  }
  addEventListener('resize', size);
  addEventListener('load', size);
  addEventListener('resize', footSize);
  addEventListener('load', footSize);
  // the web font and the pictures arrive late and change the heights: measure again when a section does
  if (window.ResizeObserver) {
    var again = 0, againFoot = 0;
    var ro = new ResizeObserver(function () { cancelAnimationFrame(again); again = requestAnimationFrame(size); });
    sceneEls.forEach(function (el) { ro.observe(el); });
    // and the Studio page's bands, for where each blue and white starts
    var roFoot = new ResizeObserver(function () { cancelAnimationFrame(againFoot); againFoot = requestAnimationFrame(footSize); });
    chiBands.forEach(function (el) { roFoot.observe(el); });
  }
  size();


  // the logo takes Studio and Contatti to Home (the curtain, as from the menu),
  // and Home itself back to its top
  mark.addEventListener('click', function () {
    if (!split) return;
    if (active === studio) active.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    else location.hash = '#home';
  });

  /* ------------------------------------------------------ the sequence -- */

  function open() {
    if (split) return;
    split = true;
    timers.forEach(clearTimeout);
    place();
    root.classList.add('is-grown');
    var v = active || target();
    if (entering && v === studio) enter();
    else {
      entering = false;
      // is-held too: it was set at load for Home's opening (before we knew we came
      // back from Lavori, or before the hash moved off Home), and only enter() lets
      // it go; left on, Home could never be scrolled again
      root.classList.remove('is-entering', 'is-opening', 'is-held');
      root.classList.add('is-revealed');
      ready();
      settle(v);
      scrolled();   // on Home, the logo parts around the phone
    }
    setTimeout(settled, calm ? 0 : 1000);
  }

  /* Home's opening, once the logo has grown in the middle of the white: a
     small card opens under it and the projects flip through it, slowing down;
     the last picture is the dark blue itself, and the card opens to fill the
     first screen; the logo docks in the top left corner, the text comes in
     and a row of our projects comes up under it. The logo is white wherever the blue
     is under it: the logo seen in the opening is a pair of copies inside the
     first screen (a dark one under the card, a white one inside it); the real
     one takes over in the same place once the opening is done. */
  var frame = document.querySelector('.frame'),
      flip = frame.querySelector('.flip'),
      hero = document.querySelector('.hero'),
      sz = {};
  [['mark--ink', hero], ['mark--light', frame]].forEach(function (c) {
    var m = mark.cloneNode(true);
    m.classList.add(c[0]);
    [].forEach.call(m.querySelectorAll('[data-part]'), function (p) { p.removeAttribute('data-part'); });
    c[1].appendChild(m);
  });
  // the card in the middle of the first screen, upright (3:4), and the logo's place
  // once risen: small, at the top centre, level with the menu (on a narrow screen,
  // where the menu fills the top, just under it), at the size it docks at
  function measure() {
    var W = hero.clientWidth, H = hero.clientHeight;
    sz.cw = Math.max(150, Math.min(260, W * (W < 820 ? 0.42 : 0.18)));
    sz.ch = sz.cw * 4 / 3;
    sz.l = (W - sz.cw) / 2; sz.t = (H - sz.ch) / 2;
    flip.style.cssText = 'left:' + sz.l + 'px;top:' + sz.t + 'px;width:' + sz.cw + 'px;height:' + sz.ch + 'px';
    sz.card = 'inset(' + sz.t + 'px ' + sz.l + 'px ' + sz.t + 'px ' + sz.l + 'px round 10px)';
  }
  // the first screen as it is once the opening is done
  function ready() {
    measure();
    root.classList.add('is-full', 'is-text', 'is-strip', 'photos-in');
    frame.style.clipPath = '';
    flip.classList.add('is-done');
  }
  addEventListener('resize', measure);

  if (entering && target() === studio) root.classList.add('is-opening', 'is-entering', 'is-held');   // no menu yet, the copies of the logo, no scrolling
  var later = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function enter() {
    measure();
    var flips = [].slice.call(flip.querySelectorAll('img'));
    flips[0].classList.add('on');
    // a small card opens under the logo, and the projects flip through it, slowing down
    var opening = frame.animate([{ clipPath: 'inset(50% 50% 50% 50% round 10px)' }, { clipPath: sz.card }],
                                { duration: 700, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' });
    opening.onfinish = function () { frame.style.clipPath = sz.card; opening.cancel(); };
    var steps = [120, 110, 110, 120, 140, 170, 210, 260], chain = later(750);
    flips.forEach(function (im, i) {
      if (!i) return;
      chain = chain.then(function () {
        flips[i - 1].classList.remove('on');
        im.classList.add('on');
        return later(steps[i - 1] || 300);
      });
    });
    // the last picture: the blue itself
    chain.then(function () {
      flip.classList.add('is-done');
      return later(450);
    })
    // the blue card opens to fill the first screen
    .then(function () {
      var widen = frame.animate([{ clipPath: sz.card }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }],
                                { duration: 1100, easing: 'cubic-bezier(0.65, 0, 0.25, 1)', fill: 'forwards' });
      widen.onfinish = function () { frame.style.clipPath = ''; root.classList.add('is-full'); paintBars(base); widen.cancel(); };
      return later(1150);
    })
    // the logo goes small to the top left corner, as the page's header; then the text and the work come in
    .then(function () {
      settle(studio);
      return later(650);
    })
    .then(function () {
      root.classList.add('is-text', 'is-strip');
      return later(900);
    })
    // done: the real logo takes over in the same place, the menu comes in
    .then(function () {
      entering = false;
      settle(studio);
      scrolled();
      root.classList.remove('is-entering', 'is-opening');
      ready();
      // once the real logo has faded in over the copies: they go, the page may scroll
      setTimeout(function () {
        root.classList.add('is-revealed');
        root.classList.remove('is-held');
        measure();
      }, 700);
    });
  }

  /* Once the logo has settled the services' photos (far down the page) load;
     decoding them during the opening made it stutter. */
  function settled() {
    [].forEach.call(document.querySelectorAll('img[data-src]'), function (im) {
      im.src = im.getAttribute('data-src');
      im.removeAttribute('data-src');
      // decoded now, in the quiet: decoding a large photo the first time a
      // service opens dropped frames, and the row jumped to catch up
      if (im.decode) im.decode().catch(function () {});
    });
  }

  // arriving from the Lavori page, whose last frame is this logo whole in the
  // middle: start from there instead of from nothing, and dock straight away
  var fromLavori = false;
  try { fromLavori = sessionStorage.getItem('em-from') === 'lavori'; sessionStorage.removeItem('em-from'); } catch (e) {}

  requestAnimationFrame(function () { root.classList.add('is-lit'); });
  // and it stops drifting while it is scrolled out of sight
  var glow = document.querySelector('.sticky');
  if (glow && window.IntersectionObserver) new IntersectionObserver(function (es) {
    glow.classList.toggle('is-away', !es[0].isIntersecting);
  }).observe(glow);

  if (calm) {
    root.classList.add('is-grown');
    settle(target());
    split = true;
    root.classList.add('is-revealed');
    ready();
    scrolled();
    settled();
  } else if (fromLavori) {
    entering = false;   // back from Lavori the logo goes straight to its place
    // no transitions for the first frame: the logo must already be grown and
    // already in the page's tone, exactly as the Lavori page left it
    var still = [mark].concat([].slice.call(mark.querySelectorAll('img')));
    still.forEach(function (el) { el.style.transition = 'none'; });
    root.classList.add('is-grown');
    // the page and its tone are set further down (go), so wait for the first
    // frame, commit it, and only then give the transitions back
    requestAnimationFrame(function () {
      mark.getBoundingClientRect();
      still.forEach(function (el) { el.style.transition = ''; });
    });
    // to Contatti, the mirror of leaving it: the navy page fades in over the
    // whole logo, and the logo parts only once it is covered
    // the move already happened on the Lavori page, so no pause here: the logo
    // goes straight on, docking for Studio or parting (em up, studio down) for Contatti
    timers.push(setTimeout(open, 60));
  } else {
    // a beat of plain paper, the 1.35s zoom, then a short hold before it parts
    timers.push(setTimeout(function () { root.classList.add('is-grown'); }, 120));
    timers.push(setTimeout(open, 1650));

    skip.addEventListener('click', open);
    addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Enter') open();
    });
    // any attempt to scroll before the split just opens the page
    addEventListener('wheel', function first(e) {
      removeEventListener('wheel', first, { passive: false });   // once open, scrolling never waits on script
      if (!split) { e.preventDefault(); open(); }
    }, { passive: false });
  }


  go();


  /* ------------------------------------------------------ team: deal -- */

  /* The eight people in the markup are the pool; four are dealt, Emily
     always among them. Rimescola turns the cards over one after another and
     swaps each person at the moment the card is edge-on. */
  var people = document.getElementById('people'),
      slots = [].slice.call(people.children),
      pool = slots.map(function (li) { return li.innerHTML; }),
      dealing = false;

  slots.slice(4).forEach(function (li) { people.removeChild(li); });
  slots = slots.slice(0, 4);

  function pick() {
    var now = slots.map(function (li) { return li.innerHTML; }).join(), next;
    do {   // never the same order twice in a row
      var rest = pool.slice(1).sort(function () { return Math.random() - 0.5; }).slice(0, 3);
      next = [pool[0]].concat(rest).sort(function () { return Math.random() - 0.5; });
    } while (next.join() === now);
    return next;
  }

  document.getElementById('shuffle').addEventListener('click', function () {
    if (dealing) return;
    var next = pick();
    if (calm) { slots.forEach(function (li, i) { li.innerHTML = next[i]; }); return; }
    dealing = true;
    slots.forEach(function (li, i) {
      setTimeout(function () {
        li.classList.add('is-out');
        setTimeout(function () {
          li.innerHTML = next[i];
          li.classList.remove('is-out');
          li.classList.add('is-in');
          setTimeout(function () {
            li.classList.remove('is-in');
            if (i === slots.length - 1) dealing = false;
          }, 450);
        }, 300);
      }, i * 110);
    });
  });


  /* ------------------------------------------------------------ form -- */

  /* The quote form opens a pre-filled email in the visitor's mail program.
     Where there is none (many computers) nothing would seem to happen, and
     the page cannot tell: so it always says what it did, and offers the
     message to copy into an email written by hand. */
  var done = document.getElementById('quote-done'), copy = done.querySelector('button'), written = '';
  document.getElementById('quote').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = new FormData(e.target);
    written = 'Nome: ' + f.get('nome') + '\nEmail: ' + f.get('email') +
              '\nAzienda: ' + f.get('azienda') + '\nServizio: ' + f.get('servizio') +
              '\n\n' + f.get('msg');
    done.hidden = false;
    copy.textContent = 'Copia il messaggio';
    location.href = 'mailto:emstudio.work@gmail.com?subject=' +
      encodeURIComponent('Richiesta preventivo') + '&body=' + encodeURIComponent(written);
  });
  // a service's "Contattaci" opens the form with that service already chosen
  // (asked of the page as a whole: the panel's buttons are copies made later)
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.svc-cta, .panel-cta');
    if (a) document.getElementById('quote').servizio.value = a.getAttribute('data-svc');
  });
  if (!navigator.clipboard) copy.hidden = true;   // an old browser: the address is there to write to
  copy.addEventListener('click', function () {
    navigator.clipboard.writeText(written).then(
      function () { copy.textContent = 'Messaggio copiato'; },
      function () { copy.textContent = 'Copia non riuscita'; });   // the browser refused: the text is still in the form
  });
})();
