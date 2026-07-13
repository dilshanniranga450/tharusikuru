// singlish-inject.js — Singlish (romanized) → Sinhala transliteration for the
// desktop edition. Injected into every embedded page by main.js (webContents
// executeJavaScript), so it needs NO changes to the bundled server-app and runs
// in the page's own context.
//
// A floating toggle ("සිං / A", bottom-right, state saved in localStorage) turns
// it on. When on, typing romanized Sinhala in text fields converts live. The
// place-search box, and numeric/date/password fields, are left alone.
//
// SCHEME: a common maximal-munch romanization. The maps below are easy to tweak
// — e.g. retroflex `t/d` → ට/ඩ, dental `th/dh` → ත/ද, long vowels by doubling
// (aa/ii/uu/ee/oo), `N`→ණ, `L`→ළ, `sh`→ශ, `Sh`→ෂ. A bare consonant (no vowel
// after it) gets hal (්).
(function () {
  'use strict';

  // ── transliteration engine (pure; testable under node) ──────────────
  var HAL = '්';
  var VINDEP = { // independent vowels (word/syllable start)
    'aa':'ආ','ae':'ඇ','Ae':'ඈ','ai':'ඓ','au':'ඖ','a':'අ',
    'ii':'ඊ','i':'ඉ','ee':'ඒ','e':'එ','uu':'ඌ','u':'උ','oo':'ඕ','o':'ඔ',
    'A':'ආ','I':'ඊ','U':'ඌ','E':'ඒ','O':'ඕ' // capital = long-vowel shortcut
  };
  var VSIGN = { // dependent vowel signs (after a consonant); 'a' = inherent
    'aa':'ා','ae':'ැ','Ae':'ෑ','ai':'ෛ','au':'ෞ','a':'',
    'ii':'ී','i':'ි','ee':'ේ','e':'ෙ','uu':'ූ','u':'ු','oo':'ෝ','o':'ො',
    'A':'ා','I':'ී','U':'ූ','E':'ේ','O':'ෝ'
  };
  var CONS = {
    'k':'ක','kh':'ඛ','g':'ග','gh':'ඝ','ng':'ඞ','Ng':'ං', // ං anusvara
    'ch':'ච','Ch':'ඡ','c':'ච','j':'ජ','jh':'ඣ','gn':'ඤ',
    'T':'ට','Th':'ඨ','D':'ඩ','Dh':'ඪ','N':'ණ',
    'th':'ත','thh':'ථ','dh':'ද','dhh':'ධ','n':'න',
    'p':'ප','ph':'ඵ','b':'බ','bh':'භ','m':'ම',
    'y':'ය','r':'ර','l':'ල','v':'ව','w':'ව',
    'sh':'ශ','Sh':'ෂ','s':'ස','h':'හ','L':'ළ','f':'ෆ',
    't':'ට','d':'ඩ','z':'ස'
  };
  // keys sorted longest-first for maximal munch
  function byLenDesc(o) { return Object.keys(o).sort(function (a, b) { return b.length - a.length; }); }
  var CONS_K = byLenDesc(CONS), VSIGN_K = byLenDesc(VSIGN), VINDEP_K = byLenDesc(VINDEP);
  function matchAt(s, i, keys) {
    for (var k = 0; k < keys.length; k++) { if (s.startsWith(keys[k], i)) return keys[k]; }
    return null;
  }
  function transliterate(s) {
    var out = '', i = 0, n = s.length;
    while (i < n) {
      var c = matchAt(s, i, CONS_K);
      if (c) {
        out += CONS[c]; i += c.length;
        if (CONS[c] === 'ං') continue;      // anusvara takes no vowel
        var v = matchAt(s, i, VSIGN_K);
        if (v !== null) { out += VSIGN[v]; i += v.length; } // 'a' → '' (inherent)
        else { out += HAL; }                     // bare consonant → hal
      } else {
        var iv = matchAt(s, i, VINDEP_K);
        if (iv) { out += VINDEP[iv]; i += iv.length; }
        else { out += s[i]; i++; }               // passthrough: space, digit, Sinhala, punct
      }
    }
    return out;
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { transliterate: transliterate }; }
  if (typeof document === 'undefined') return;     // node test / non-DOM: stop here
  if (window.__singlishLoaded) return;             // guard against double-inject
  window.__singlishLoaded = true;
  window.__singlish = { transliterate: transliterate };

  // ── state ───────────────────────────────────────────────────────────
  var KEY = 'tharu_singlish_on';
  function isOn() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function setOn(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} render(); }

  // Per-field romaji buffer (source of truth while composing). ASCII letters are
  // converted; anything else (spaces, Sinhala, digits) passes through unchanged.
  var buffers = new WeakMap();

  function eligible(el) {
    if (!el) return false;
    var tag = el.tagName;
    if (tag === 'TEXTAREA') return !el.closest('.place-pick') && !el.matches('[data-no-singlish]');
    if (tag !== 'INPUT') return false;
    var t = (el.getAttribute('type') || 'text').toLowerCase();
    if (['text', 'search', ''].indexOf(t) === -1) return false;            // not number/date/password/etc.
    if (el.closest('.place-pick') || el.matches('[data-place-q], .place-q, [data-no-singlish]')) return false;
    return true;
  }

  function onKeyDown(e) {
    if (!isOn() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.isComposing || e.keyCode === 229) return;        // don't fight a system IME
    var el = e.target;
    if (!eligible(el)) return;
    if (e.key !== 'Backspace' && e.key.length !== 1) return; // arrows/tab/enter → default
    // Only intercept when typing at the very end with nothing selected. Mid-string
    // edits and selections fall through to native handling so the field isn't
    // scrambled (the romaji buffer is end-append only).
    var len = el.value ? el.value.length : 0;
    if (el.selectionStart !== el.selectionEnd || el.selectionStart !== len) return;
    // Self-healing buffer: reuse the romaji buffer only if it still maps to the
    // current value; otherwise the value was edited natively/prefilled, so reseed
    // from it (Sinhala passes through transliterate unchanged).
    var stored = buffers.has(el) ? buffers.get(el) : null;
    var cur = (stored !== null && transliterate(stored) === (el.value || '')) ? stored : (el.value || '');
    if (e.key === 'Backspace') cur = cur.slice(0, -1);
    else cur = cur + e.key;
    e.preventDefault();
    buffers.set(el, cur);
    el.value = transliterate(cur);
    try { el.setSelectionRange(el.value.length, el.value.length); } catch (x) {}
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  document.addEventListener('keydown', onKeyDown, true);

  // ── floating toggle ─────────────────────────────────────────────────
  var btn;
  function render() {
    if (!btn) return;
    var on = isOn();
    btn.textContent = on ? '⌨ සිංහල' : '⌨ English';
    btn.title = on
      ? 'ටයිප් කිරීම: සිංහල (Singlish). ඉංග්‍රීසියෙන් සිංහල ටයිප් කරන්න. (ක්ලික් කර ඉංග්‍රීසියට මාරු කරන්න)'
      : 'Typing: English. (ක්ලික් කර සිංහල (Singlish) ටයිප් කිරීම සක්‍රිය කරන්න)';
    btn.style.background = on ? '#7C1B1F' : '#efe6cf';
    btn.style.color = on ? '#FBF1D6' : '#7C1B1F';
  }
  var FONT = "'Noto Sans Sinhala','Iskoola Pota',sans-serif";
  function build() {
    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%);' +
      'z-index:2147483647;display:flex;gap:8px;align-items:center;font-family:' + FONT;

    btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Typing language toggle');
    btn.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;height:40px;' +
      'padding:0 18px;border-radius:20px;box-sizing:border-box;border:2px solid #E7B62C;' +
      'font:700 15px ' + FONT + ';line-height:1;white-space:nowrap;cursor:pointer;' +
      'box-shadow:0 2px 10px rgba(0,0,0,.28)';
    btn.addEventListener('click', function () { setOn(!isOn()); });

    var help = document.createElement('button');
    help.type = 'button';
    help.setAttribute('aria-label', 'සිංහල ටයිප් කරන ආකාරය');
    help.textContent = '?';
    help.title = 'සිංහල ටයිප් කරන ආකාරය — උදව්';
    help.style.cssText = 'width:40px;height:40px;border-radius:50%;border:2px solid #E7B62C;' +
      'background:#efe6cf;color:#7C1B1F;font:700 18px ' + FONT + ';cursor:pointer;' +
      'box-shadow:0 2px 10px rgba(0,0,0,.28)';
    help.addEventListener('click', showGuide);

    wrap.appendChild(btn); wrap.appendChild(help);
    document.body.appendChild(wrap);
    render();
  }

  // ── how-to-type guide ───────────────────────────────────────────────
  function chips(pairs) {
    return pairs.map(function (p) {
      return '<span style="display:inline-flex;gap:6px;align-items:center;background:#fff;' +
        'border:1px solid #e3d4ad;border-radius:8px;padding:4px 9px;margin:3px;font-size:14px;' +
        'white-space:nowrap"><b style="color:#8a3a3d">' + p[0] + '</b>' +
        '<span style="opacity:.45">→</span><span style="font-size:17px">' + p[1] + '</span></span>';
    }).join('');
  }
  function showGuide() {
    if (document.getElementById('singlish-guide')) return;
    var ov = document.createElement('div');
    ov.id = 'singlish-guide';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(40,20,10,.55);' +
      'display:flex;align-items:center;justify-content:center;font-family:' + FONT;
    var vowels = [['a','අ'],['aa / A','ආ'],['ae','ඇ'],['i','ඉ'],['ii / I','ඊ'],['u','උ'],['uu / U','ඌ'],
      ['e','එ'],['ee / E','ඒ'],['o','ඔ'],['oo / O','ඕ'],['ai','ඓ'],['au','ඖ']];
    var cons = [['k','ක'],['g','ග'],['ng','ඞ'],['ch','ච'],['j','ජ'],['t / T','ට'],['th','ත'],['d / D','ඩ'],
      ['dh','ද'],['n','න'],['N','ණ'],['p','ප'],['b','බ'],['m','ම'],['y','ය'],['r','ර'],['l','ල'],['L','ළ'],
      ['w / v','ව'],['s','ස'],['sh','ශ'],['Sh','ෂ'],['h','හ'],['f','ෆ']];
    var examples = [['mama','මම'],['gedhara','ගෙදර'],['nuwara','නුවර'],['putha','පුත'],['obata','ඔබට'],
      ['amma','අම්ම'],['aayubOwan','ආයුබෝවන්'],['sthuthii','ස්තුතී']];
    var box = document.createElement('div');
    box.style.cssText = 'background:#FBF1D6;color:#3a2a14;max-width:600px;width:92%;max-height:86vh;' +
      'overflow:auto;border-radius:14px;border:2px solid #E7B62C;padding:22px 24px;line-height:1.6;' +
      'box-shadow:0 12px 48px rgba(0,0,0,.45)';
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:start;gap:12px">' +
        '<h2 style="margin:0 0 2px;color:#7C1B1F;font-size:22px">⌨ සිංහල ටයිප් කරන ආකාරය</h2>' +
        '<button data-close style="border:none;background:#7C1B1F;color:#FBF1D6;border-radius:8px;' +
        'padding:6px 12px;font:700 14px ' + FONT + ';cursor:pointer">හරි</button></div>' +
      '<p style="margin:.2rem 0 1rem;color:#5b4a2a">පහළ ඇති <b>⌨ English / සිංහල</b> බොත්තම click කර සිංහල ' +
        'ටයිප් කිරීම සක්‍රිය කරන්න. ඉන්පසු ඉංග්‍රීසි අකුරුවලින් ශබ්දය අනුව ටයිප් කරන්න. ' +
        'උදා: <b>mama</b> → මම, <b>gedhara</b> → ගෙදර.</p>' +
      '<h3 style="margin:.6rem 0 .2rem;color:#8a3a3d;font-size:15px">ස්වර (Vowels)</h3>' +
      '<div>' + chips(vowels) + '</div>' +
      '<h3 style="margin:.9rem 0 .2rem;color:#8a3a3d;font-size:15px">ව්‍යඤ්ජන (Consonants)</h3>' +
      '<div>' + chips(cons) + '</div>' +
      '<h3 style="margin:.9rem 0 .2rem;color:#8a3a3d;font-size:15px">උදාහරණ (Examples)</h3>' +
      '<div>' + chips(examples) + '</div>' +
      '<h3 style="margin:.9rem 0 .2rem;color:#8a3a3d;font-size:15px">ඉඟි (Tips)</h3>' +
      '<ul style="margin:.2rem 0 0;padding-left:1.2rem;color:#5b4a2a">' +
        '<li>දන්තජ: <b>th</b>→ත, <b>dh</b>→ද · මූර්ධජ: <b>t</b>→ට, <b>d</b>→ඩ, <b>N</b>→ණ, <b>L</b>→ළ</li>' +
        '<li>දිගු ස්වර: අකුර දෙවරක් (<b>aa, ii, uu, ee, oo</b>) හෝ ලොකු අකුර (<b>A, I, U, E, O</b>)</li>' +
        '<li>හල් කිරීමට ස්වරයක් නැතුව: <b>mal</b> → මල්</li>' +
        '<li>ඉංග්‍රීසි ටයිප් කිරීමට නැවත බොත්තම click කරන්න. ස්ථාන (places) කොටුවට මෙය බල නොපායි.</li>' +
      '</ul>';
    ov.appendChild(box);
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    var cl = box.querySelector('[data-close]');
    if (cl) cl.addEventListener('click', function () { ov.remove(); });
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { var g = document.getElementById('singlish-guide'); if (g) g.remove(); document.removeEventListener('keydown', esc); }
    });
    document.body.appendChild(ov);
  }
  if (document.body) build();
  else document.addEventListener('DOMContentLoaded', build);
})();
