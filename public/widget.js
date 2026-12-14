/*!
 * WY Find My Legislator widget
 *
 * Embed anywhere with:
 *   <script src="https://YOUR-WORKER/widget.js" async></script>
 * It appears where the tag is placed. Or put
 *   <div data-wy-find-my-legislator></div>
 * wherever you want it (as many as you like) and load the script once.
 *
 * Optional attributes on the <div> (or on the <script> tag):
 *   data-title="..."     heading text (data-title="" hides it)
 *   data-intro="..."     line under the heading
 *   data-button="..."    search button text
 *   data-collapsible="on" heading and intro become a bar with a +/− that opens and closes the lookup
 *   data-collapsed="off"  with data-collapsible: start open instead of closed (ignored otherwise)
 *   data-profile="off"    hide the "View wyoleg.gov profile" links
 *   data-profile-text="..." text for those links
 *   data-contact="on"     show each legislator's official email and phone number (off by default)
 *   data-accent="#123456" link color (and button color if the page has no buttons)
 *   data-match-site="off" don't copy the style of the site's own buttons
 *   data-locate="on"      add a "Use my current location" button (off by default)
 *   data-suggest="off"    don't suggest addresses while the visitor types
 *
 * It fills the width of whatever it's placed in and adds no outer margin, so
 * the page builder controls spacing. A site's CSS can override that with
 *   --fml-max-width: 640px;  --fml-margin: 1em 0;
 */
(function () {
  'use strict';

  var script = document.currentScript;
  var API_BASE = (script && script.getAttribute('data-api')) || (script ? new URL(script.src).origin : '');
  var DEFAULTS = {
    title: 'Find your Wyoming legislators',
    intro: 'Enter your home address to see who represents you in the Wyoming House and Senate.',
    button: 'Find my legislators',
    profileText: 'View wyoleg.gov profile',
  };

  var CSS =
    ':host{display:block;font:inherit;color:inherit;--accent:var(--fml-accent,#1f4e79)}' +
    '*{box-sizing:border-box}' +
    '.fml{max-width:var(--fml-max-width,none);margin:var(--fml-margin,0);padding:1.25em;border:1px solid rgba(0,0,0,.15);border-radius:8px;background:var(--fml-background,#fff);color:var(--fml-text,#1a1a1a);line-height:1.4}' +
    'h2{font:inherit;font-size:1.3em;font-weight:700;margin:0 0 .3em}' +
    '.intro{margin:0 0 1em;font-size:.9em}' +
    // Collapsible: a compact header that opens the form below it.
    '.fml.collapsible{padding:.75em 1em}' +
    '.head{margin:0;font:inherit}' +
    'button.toggle{display:flex;align-items:center;gap:1em;width:100%;padding:0;margin:0;background:none;border:0;border-radius:0;color:inherit;' +
    'font:inherit;font-weight:inherit;text-align:left;text-transform:none;letter-spacing:normal;cursor:pointer}' +
    'button.toggle:hover{filter:none}' +
    '.titles{flex:1;min-width:0}.titles .t{display:block;font-size:1.15em;font-weight:700;line-height:1.25}' +
    '.titles .i{display:block;font-size:.85em;margin-top:.1em;opacity:.85}' +
    '.plus{flex:none;display:flex;align-items:center;justify-content:center;width:2em;height:2em;border-radius:50%;' +
    'background:var(--fml-btn-bg,var(--accent));color:var(--fml-btn-color,#fff)}' +
    '.plus svg{width:1.1em;height:1.1em}' +
    'button.toggle:hover .plus{filter:brightness(1.12)}' +
    '.plus .v{transform-origin:center;transform-box:fill-box;transition:transform .25s ease}' +
    '.open .plus .v{transform:scaleY(0)}' + // + turns into −
    '.body{display:grid;grid-template-rows:0fr;transition:grid-template-rows .25s ease}' +
    '.open .body{grid-template-rows:1fr}' +
    '.inner{min-height:0;overflow:hidden;visibility:hidden;transition:visibility 0s .25s}' +
    '.open .inner{visibility:visible;transition-delay:0s}' +
    '.settled .inner{overflow:visible}' + // once open, let the suggestion list hang below
    '.inner>form{margin-top:.85em}' +
    '@media (prefers-reduced-motion:reduce){.body,.plus,.inner{transition:none}}' +
    'form{display:flex;flex-wrap:wrap;gap:.5em}' +
    'label{display:block;width:100%;font-weight:600;font-size:.95em}' +
    '.field{position:relative;flex:999 1 16em;min-width:0}' +
    'input{width:100%;font:inherit;font-size:1em;padding:.6em .7em;border:1px solid #888;border-radius:var(--fml-btn-radius,6px);background:#fff;color:#1a1a1a}' +
    'input:focus{outline:3px solid var(--accent);outline-offset:1px;border-color:var(--accent)}' +
    'button{flex:1 0 auto;font:inherit;font-size:1em;font-family:var(--fml-btn-font,inherit);font-weight:var(--fml-btn-weight,700);' +
    'text-transform:var(--fml-btn-transform,none);letter-spacing:var(--fml-btn-spacing,normal);padding:.6em 1.2em;' +
    'border:var(--fml-btn-border,0);border-radius:var(--fml-btn-radius,6px);background:var(--fml-btn-bg,var(--accent));color:var(--fml-btn-color,#fff);cursor:pointer}' +
    'button:hover{filter:brightness(1.12)}button:focus-visible{outline:3px solid var(--accent);outline-offset:2px}' +
    'button[disabled]{opacity:.65;cursor:wait}' +
    // Both labels share one grid cell, so the button is always as wide as the longer one.
    'button.go{display:inline-grid;justify-items:center;align-items:center}.go span{grid-area:1/1}.go .off{visibility:hidden}' +
    '.field input{padding-right:2.4em}' +
    '.clear{position:absolute;right:.3em;top:50%;transform:translateY(-50%);display:flex;align-items:center;justify-content:center;' +
    'width:1.9em;height:1.9em;padding:0;border:0;border-radius:50%;background:none;color:#666;cursor:pointer}' +
    '.clear:hover{background:#eef2f6;color:#1a1a1a;filter:none}.clear[hidden]{display:none}.clear svg{width:1.1em;height:1.1em}' +
    '.list{position:absolute;z-index:10;left:0;right:0;top:calc(100% + 3px);margin:0;padding:.3em 0;list-style:none;background:#fff;color:#1a1a1a;' +
    'border:1px solid #888;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.15);text-align:left}' +
    '.list[hidden]{display:none}' +
    '.opt{padding:.45em .75em;cursor:pointer;line-height:1.3}' +
    '.opt[aria-selected=true],.opt:hover{background:#eef2f6}' +
    '.opt b{font-weight:600}.opt span{display:block;font-size:.85em;color:#555}' +
    // Google's required attribution for its suggestions: plain "Google Maps" text.
    '.gmp{padding:.3em .75em 0;text-align:right;font-family:Roboto,Arial,sans-serif;font-size:12px;font-weight:400;color:#5e5e5e;white-space:nowrap}' +
    '.locate-row{flex-basis:100%}' +
    'button.locate{display:inline-flex;align-items:center;gap:.35em;padding:.15em 0;background:none;border:0;border-radius:0;color:var(--accent);' +
    'font-family:inherit;font-size:.9em;font-weight:600;text-transform:none;letter-spacing:normal;text-decoration:underline;text-underline-offset:2px}' +
    'button.locate:hover{filter:none;text-decoration-thickness:2px}' +
    'button.locate svg{width:1.1em;height:1.1em;flex:none}' +
    '.located{margin:0 0 .75em;font-size:.9em}' +
    '.status{margin:.9em 0 0}.status:empty{display:none}' +
    '.error{color:#a4161a;font-weight:600}' +
    '.note{margin:0 0 .75em;font-size:.9em;background:#fff6db;border-left:4px solid #e0a800;padding:.5em .7em}' +
    '.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:.75em}' +
    '.card{display:flex;gap:.85em;align-items:center;padding:.75em;border:1px solid rgba(0,0,0,.12);border-radius:8px;background:rgba(0,0,0,.02)}' +
    '.frame{flex:0 0 72px;width:72px;height:90px;border-radius:6px;overflow:hidden;background:#d9dee4}' +
    '.frame.loading{background:linear-gradient(100deg,#d9dee4 35%,#eef1f4 50%,#d9dee4 65%) 0 0/300% 100%;animation:fml-shimmer 1.1s linear infinite}' +
    '@keyframes fml-shimmer{from{background-position:100% 0}to{background-position:0 0}}' +
    '.frame img{display:block;width:100%;height:100%;object-fit:cover;object-position:top;opacity:0;transform:scale(1.04);transition:opacity .4s ease,transform .6s ease}' +
    '.frame img.loaded{opacity:1;transform:none}' +
    '.initials{display:flex;align-items:center;justify-content:center;font-size:1.5em;font-weight:700;color:#4a5560}' +
    '@media (prefers-reduced-motion:reduce){.frame.loading{animation:none}.frame img{transition:none;transform:none}}' +
    '.chamber{font-size:.8em;text-transform:uppercase;letter-spacing:.04em;opacity:.75;margin:0}' +
    '.name{font-size:1.15em;font-weight:700;margin:.1em 0 .25em}' +
    '.info{min-width:0}' +
    '.contact{list-style:none;margin:.3em 0 0;padding:0;font-size:.9em}' +
    '.contact li{display:flex;align-items:center;gap:.4em;margin:.15em 0}' +
    '.contact svg{flex:none;width:1em;height:1em;opacity:.7}' +
    '.contact a,.contact span{overflow-wrap:break-word;min-width:0}' +
    '.contact+.profile{display:inline-block;margin-top:.3em}' +
    '.profile .nowrap{white-space:nowrap}' +
        '.profile .more{display:inline-block;margin-left:.3em;text-decoration:none;transition:transform .15s ease}' +
    '.profile:hover .more{transform:translateX(2px)}' +
    '@media (prefers-reduced-motion:reduce){.profile .more{transition:none}}' +
    'a{color:var(--accent);font-weight:600}' +
    '.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}';

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(function (c) {
      if (c) node.appendChild(c);
    });
    return node;
  }

  function initials(name) {
    return (name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .map(function (p) { return p[0]; })
      .filter(function (c, i, a) { return i === 0 || i === a.length - 1; })
      .join('')
      .toUpperCase();
  }

  // Photo with a shimmer placeholder while it downloads, a fade-in once it is
  // decoded, and initials if there is no photo (or it fails to load).
  function photoFor(person) {
    var frame = el('div', { class: 'frame' });
    function showInitials() {
      frame.className = 'frame initials';
      frame.setAttribute('aria-hidden', 'true');
      frame.textContent = person.vacant ? '–' : initials(person.name);
    }
    if (!person.photo) {
      showInitials();
      return frame;
    }
    frame.className = 'frame loading';
    var img = el('img', {
      src: person.photo,
      alt: 'Photo of ' + person.name,
      width: '214', // wyoleg photos are 214×293; reserving the shape avoids layout shift
      height: '293',
      decoding: 'async',
      fetchpriority: 'high',
    });
    function reveal() {
      frame.className = 'frame';
      img.className = 'loaded';
    }
    img.addEventListener('load', function () {
      (img.decode ? img.decode() : Promise.resolve()).then(reveal, reveal);
    });
    img.addEventListener('error', showInitials);
    frame.appendChild(img);
    return frame;
  }

  // Open the connection to wyoleg.gov (where photos live) as soon as someone
  // starts typing, so the photos arrive sooner once results come back.
  var preconnected = false;
  function preconnectPhotos() {
    if (preconnected) return;
    preconnected = true;
    document.head.appendChild(el('link', { rel: 'preconnect', href: 'https://www.wyoleg.gov' }));
  }

  function icon(d) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  }
  var MAIL_ICON = 'M3 6h18v12H3zM3 7l9 6 9-6';
  var PHONE_ICON = 'M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z';

  // Phones and tablets can dial a number; on a computer a tel: link usually
  // opens an unexpected app, so the number is plain text there, easy to copy.
  function canCall() {
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  // show.profile: the wyoleg.gov profile link; show.contact: email and phone.
  function card(person, chamber, show) {
    var title = chamber === 'H' ? 'House' : 'Senate';
    var prefix = chamber === 'H' ? 'Rep. ' : 'Sen. ';
    var body;
    if (person.vacant) {
      body = [el('p', { class: 'name', text: 'Seat currently vacant' })];
    } else {
      body = [el('p', { class: 'name', text: prefix + person.name })];
      if (show.contact && (person.email || person.phone)) {
        var items = [];
        if (person.email) {
          items.push(el('li', {}, [
            icon(MAIL_ICON),
            // A long address wraps after the @, not in the middle of a word.
            el('a', { href: 'mailto:' + person.email }, [
              el('span', { class: 'sr', text: 'Email ' }),
              document.createTextNode(person.email.replace(/@.*$/, '@')),
              document.createElement('wbr'),
              document.createTextNode(person.email.replace(/^[^@]*@/, '')),
            ]),
          ]));
        }
        if (person.phone) {
          var digits = person.phone.replace(/\D/g, '');
          items.push(el('li', {}, [
            icon(PHONE_ICON),
            canCall()
              ? el('a', { href: 'tel:+1' + digits }, [el('span', { class: 'sr', text: 'Call ' }), document.createTextNode(person.phone)])
              : el('span', {}, [el('span', { class: 'sr', text: 'Phone ' }), document.createTextNode(person.phone)]),
          ]));
        }
        body.push(el('ul', { class: 'contact', 'aria-label': 'Contact ' + prefix + person.name }, items));
      }
      if (show.profile) {
        // Opens in a new tab, so visitors don't lose the lookup.
        // The » stays on the same line as the last word.
        var linkText = show.profileText;
        var cut = linkText.lastIndexOf(' ') + 1;
        body.push(el('a', { class: 'profile', href: person.url, target: '_blank', rel: 'noopener' }, [
          document.createTextNode(linkText.slice(0, cut)),
          el('span', { class: 'nowrap' }, [document.createTextNode(linkText.slice(cut)), el('span', { class: 'more', 'aria-hidden': 'true', text: '»' })]),
          el('span', { class: 'sr', text: ' for ' + person.name + ' (opens in a new tab)' }),
        ]));
      }
    }
    return el('div', { class: 'card' }, [
      photoFor(person),
      el('div', { class: 'info' }, [el('p', { class: 'chamber', text: title + ' District ' + person.district })].concat(body)),
    ]);
  }

  function opt(host, name, fallback) {
    var v = host.getAttribute('data-' + name);
    if (v === null && script) v = script.getAttribute('data-' + name);
    return v === null ? fallback : v;
  }

  // ---- Matching the host site's look ----------------------------------------

  function rgb(str) {
    var m = String(str).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
    return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
  }
  function luminance(c) {
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function contrast(a, b) {
    var x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  // Copy the style of the site's own buttons (WordPress button block and common
  // page builders) so the widget's button matches. Its color also becomes
  // the accent for links and focus rings. Turn off with data-match-site="off".
  var SITE_BUTTONS = '.fl-button, .wp-block-button__link, .elementor-button';
  function siteButtonStyle(host) {
    var candidates = document.querySelectorAll(SITE_BUTTONS);
    for (var i = 0; i < candidates.length; i++) {
      var b = candidates[i];
      if (host.contains(b) || !b.getClientRects().length) continue; // skip hidden ones
      var cs = getComputedStyle(b);
      var bg = rgb(cs.backgroundColor);
      if (!bg || bg.a < 0.9) continue; // outline/ghost buttons don't tell us the brand color
      var fg = rgb(cs.color) || { r: 255, g: 255, b: 255 };
      var text = cs.color;
      if (contrast(fg, bg) < 4.5) {
        // Unreadable text color on that button: use white or near-black, whichever reads better.
        text = contrast({ r: 255, g: 255, b: 255 }, bg) >= contrast({ r: 17, g: 17, b: 17 }, bg) ? '#fff' : '#111';
      }
      return {
        bg: cs.backgroundColor,
        color: text,
        border: parseFloat(cs.borderTopWidth) ? cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor : '0',
        radius: cs.borderTopLeftRadius,
        font: cs.fontFamily,
        weight: cs.fontWeight,
        transform: cs.textTransform,
        spacing: cs.letterSpacing,
      };
    }
    return null;
  }

  // WordPress often wraps a shortcode in <p> tags, which the browser splits into
  // empty paragraphs above and below the widget, each adding the theme's
  // paragraph spacing. Hide those (only if truly empty).
  function hideEmptyParagraphs(host) {
    [host, host.parentElement].forEach(function (node) {
      if (!node) return;
      [node.previousElementSibling, node.nextElementSibling].forEach(function (sib) {
        if (sib && sib.tagName === 'P' && !sib.textContent.trim() && !sib.querySelector(':not(br)')) {
          sib.style.display = 'none';
        }
      });
    });
    if (host.parentElement && host.parentElement.tagName === 'P') host.parentElement.style.margin = '0';
  }

  var LOCATE_TEXT = 'Use my current location';

  function pinIcon() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', 'M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z');
    svg.appendChild(path);
    return svg;
  }

  function plusIcon() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('d', 'M5 12h14');
    svg.appendChild(path);
    var v = path.cloneNode(); // the vertical stroke, which shrinks away when open
    v.setAttribute('d', 'M12 5v14');
    v.setAttribute('class', 'v');
    svg.appendChild(v);
    return svg;
  }

  function xIcon() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('d', 'M6 6l12 12M18 6L6 18');
    svg.appendChild(path);
    return svg;
  }

  // Meters -> "about 3 miles" / "about 800 feet"
  function distance(meters) {
    var miles = meters / 1609.34;
    if (miles >= 1) {
      var n = Math.round(miles);
      return 'about ' + n + (n === 1 ? ' mile' : ' miles');
    }
    return 'about ' + Math.max(100, Math.round((meters * 3.28084) / 100) * 100) + ' feet';
  }

  function mount(host) {
    if (host.__fmlMounted) return;
    host.__fmlMounted = true;
    var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
    hideEmptyParagraphs(host);
    var accent = opt(host, 'accent', '');
    var site = opt(host, 'match-site', 'on') !== 'off' && siteButtonStyle(host);
    if (site) {
      var vars = { bg: site.bg, color: site.color, border: site.border, radius: site.radius, font: site.font, weight: site.weight, transform: site.transform, spacing: site.spacing };
      for (var k in vars) host.style.setProperty('--fml-btn-' + k, vars[k]);
      if (!accent) accent = site.bg;
    }
    if (accent) host.style.setProperty('--fml-accent', accent);

    var uid = 'fml-' + Math.random().toString(36).slice(2, 8);
    var title = opt(host, 'title', DEFAULTS.title);
    var intro = opt(host, 'intro', DEFAULTS.intro);
    // "Use my current location" is off unless the page turns it on, and only
    // offered where the browser can actually provide a location (HTTPS only).
    var canLocate =
      /^(on|true|yes|1)$/i.test(opt(host, 'locate', 'off')) &&
      'geolocation' in navigator &&
      window.isSecureContext !== false;
    // Address suggestions while typing are on unless the page turns them off.
    var suggestOn = !/^(off|false|no|0)$/i.test(opt(host, 'suggest', 'on'));
    var listId = uid + '-list';
    var input = el('input', { id: uid, type: 'text', name: 'address', autocomplete: 'street-address', placeholder: 'e.g. 200 W 24th St, Cheyenne', required: '' });
    var clearBtn = el('button', { type: 'button', class: 'clear', 'aria-label': 'Clear address', title: 'Clear', hidden: '' }, [xIcon()]);
    var list = el('ul', { id: listId, class: 'list', role: 'listbox', 'aria-label': 'Address suggestions', hidden: '' });
    if (suggestOn) {
      // Our own list replaces the browser's autofill menu, which would cover it.
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('role', 'combobox');
      input.setAttribute('aria-autocomplete', 'list');
      input.setAttribute('aria-expanded', 'false');
      input.setAttribute('aria-controls', listId);
    }
    var idleLabel = el('span', { text: opt(host, 'button', '').trim() || DEFAULTS.button });
    var busyLabel = el('span', { class: 'off', text: 'Searching…' });
    var button = el('button', { type: 'submit', class: 'go' }, [idleLabel, busyLabel]);
    var locateLabel = el('span', { text: LOCATE_TEXT });
    var locateBtn = canLocate ? el('button', { type: 'button', class: 'locate' }, [pinIcon(), locateLabel]) : null;
    var status = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
    var form = el('form', {}, [
      el('label', { for: uid, text: 'Your home address' }),
      el('div', { class: 'field' }, [input, clearBtn, suggestOn ? list : null]),
      button,
      locateBtn ? el('div', { class: 'locate-row' }, [locateBtn]) : null,
    ]);

    input.addEventListener('focus', preconnectPhotos);
    root.appendChild(el('style', { text: CSS }));

    // What each legislator card shows.
    var show = {
      profile: !/^(off|false|no|0)$/i.test(opt(host, 'profile', 'on')),
      profileText: opt(host, 'profile-text', '').trim() || DEFAULTS.profileText,
      contact: /^(on|true|yes|1)$/i.test(opt(host, 'contact', 'off')),
    };

    var collapsible = /^(on|true|yes|1)$/i.test(opt(host, 'collapsible', 'off'));
    if (collapsible) {
      // A compact header (heading, intro and a +) that opens and closes the
      // form; the + turns into a −. Starts closed unless data-collapsed="off".
      var bodyId = uid + '-body';
      var toggle = el('button', { type: 'button', class: 'toggle', 'aria-expanded': 'false', 'aria-controls': bodyId }, [
        el('span', { class: 'titles' }, [
          el('span', { class: 't', text: title || DEFAULTS.title }), // a collapsed box needs a heading
          intro ? el('span', { class: 'i', text: intro }) : null,
        ]),
        el('span', { class: 'plus' }, [plusIcon()]),
      ]);
      var startOpen = /^(off|false|no|0)$/i.test(opt(host, 'collapsed', 'on'));
      if (startOpen) toggle.setAttribute('aria-expanded', 'true');
      var section = el('section', { class: 'fml collapsible' + (startOpen ? ' open settled' : ''), 'aria-label': title || DEFAULTS.title }, [
        el('h2', { class: 'head' }, [toggle]),
        el('div', { class: 'body', id: bodyId }, [el('div', { class: 'inner' }, [form, status])]),
      ]);
      var settleTimer = null;
      toggle.addEventListener('click', function () {
        var open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        section.classList.toggle('open', open);
        section.classList.remove('settled');
        clearTimeout(settleTimer);
        if (open) {
          preconnectPhotos();
          settleTimer = setTimeout(function () { section.classList.add('settled'); }, 260);
          input.focus({ preventScroll: true });
        }
      });
      root.appendChild(section);
    } else {
      root.appendChild(
        el('section', { class: 'fml', 'aria-label': title || DEFAULTS.title }, [
          title ? el('h2', { text: title }) : null,
          intro ? el('p', { class: 'intro', text: intro }) : null,
          form,
          status,
        ]),
      );
    }

    function setBusy(which) {
      button.disabled = !!which;
      idleLabel.className = which === 'address' ? 'off' : '';
      busyLabel.className = which === 'address' ? '' : 'off';
      if (locateBtn) {
        locateBtn.disabled = !!which;
        locateLabel.textContent = which === 'locate' ? 'Finding your location…' : LOCATE_TEXT;
      }
    }

    function showError(msg) {
      status.textContent = '';
      status.appendChild(el('p', { class: 'error', text: msg }));
    }

    function render(data, located) {
      status.textContent = '';
      if (located) {
        input.value = '';
        syncClear();
        status.appendChild(
          el('p', { class: 'located', text: "Showing results for where you are right now. If you're not at home, enter your home address instead." }),
        );
        if (located.accuracy > 250) {
          status.appendChild(
            el('p', { class: 'note', text: 'Your device could only estimate your location (to within ' + distance(located.accuracy) + '), so these results may not be right. For accurate results, enter your home address.' }),
          );
        }
      } else {
        if (data.address) {
          // Show the address we actually used, cleaned up by Google, in the box itself.
          input.value = data.address.replace(/,\s*USA$/, '');
          syncClear();
          // Screen readers don't notice the box changing, so say it in the announcement.
          status.appendChild(el('p', { class: 'sr', text: 'Results for ' + input.value + '.' }));
        }
        if (data.partialMatch && data.address) {
          status.appendChild(
            el('p', { class: 'note', text: "We couldn't find that exact address, so we used the closest match in Wyoming, shown above. If that isn't your address, please check it and try again." }),
          );
        } else if (data.approximate) {
          status.appendChild(
            el('p', { class: 'note', text: "We couldn't match an exact street address, so these results are for the general area and may not be right. For accurate results, enter your full street address, including the house number." }),
          );
        }
      }
      status.appendChild(
        el('div', { class: 'cards' }, [data.house && card(data.house, 'H', show), data.senate && card(data.senate, 'S', show)]),
      );
    }

    function lookup(query, located) {
      status.textContent = '';
      return fetch(API_BASE + '/api/lookup?' + query)
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) {
              var err = new Error(data.error || 'Lookup failed.');
              err.status = res.status;
              throw err;
            }
            return data;
          });
        })
        .then(function (data) {
          render(data, located);
        })
        .catch(function (err) {
          if (err instanceof TypeError) return showError('Could not reach the lookup service. Please try again.');
          if (located && err.status === 404) return showError("Your current location doesn't appear to be in Wyoming. Please enter your Wyoming home address instead.");
          showError(err.message);
        })
        .then(function () {
          setBusy(null);
        });
    }

    // The "x" in the box: empties it and removes any results.
    function syncClear() {
      clearBtn.hidden = !input.value;
    }
    input.addEventListener('input', syncClear);
    clearBtn.addEventListener('click', function () {
      input.value = '';
      syncClear();
      clearTimeout(timer);
      seq++;
      closeList();
      items = [];
      lastResults = [];
      status.textContent = '';
      input.focus();
    });

    // ---- Address suggestions ----------------------------------------------
    // Typing and then picking a suggestion is one Google "session", identified
    // by a random token; picking one ends it, and the next search starts a new one.
    function newSession() {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      return 'x'.repeat(32).replace(/x/g, function () { return ((Math.random() * 16) | 0).toString(16); });
    }
    var session = newSession();
    var items = [];
    var active = -1;
    var timer = null;
    var seq = 0; // ignore replies to anything but the latest keystroke
    var seen = {}; // suggestions already fetched, so backspacing doesn't re-request
    var suggestBroken = false;
    var lastResults = []; // the latest suggestions from Google, narrowed as they keep typing

    function closeList() {
      list.hidden = true;
      active = -1;
      if (suggestOn) {
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
      }
    }

    function setActive(i) {
      var opts = list.querySelectorAll('.opt');
      for (var j = 0; j < opts.length; j++) opts[j].setAttribute('aria-selected', j === i ? 'true' : 'false');
      active = i;
      if (opts[i]) {
        input.setAttribute('aria-activedescendant', opts[i].id);
        if (opts[i].scrollIntoView) opts[i].scrollIntoView({ block: 'nearest' });
      }
    }

    function showList(suggestions) {
      items = suggestions || [];
      list.textContent = '';
      if (!items.length) return closeList();
      items.forEach(function (s, i) {
        var li = el('li', { id: listId + '-' + i, class: 'opt', role: 'option', 'aria-selected': 'false' }, [
          el('b', { text: s.main }),
          s.secondary ? el('span', { text: s.secondary }) : null,
        ]);
        li.addEventListener('mousedown', function (e) { e.preventDefault(); }); // keep focus in the box
        li.addEventListener('click', function () { choose(i); });
        list.appendChild(li);
      });
      list.appendChild(el('li', { class: 'gmp', role: 'presentation' }, [el('span', { translate: 'no', text: 'Google Maps' })]));
      list.hidden = false;
      active = -1;
      input.setAttribute('aria-expanded', 'true');
    }

    function choose(i) {
      var s = items[i];
      if (!s) return;
      input.value = s.text;
      syncClear();
      closeList();
      var token = session;
      session = newSession();
      seen = {};
      lastResults = [];
      preconnectPhotos();
      setBusy('address');
      lookup('placeId=' + encodeURIComponent(s.placeId) + '&session=' + encodeURIComponent(token), null);
    }

    // Abbreviations either side may use ("Rd" vs "Road"), compared spelled out.
    var ABBR = { n: 'north', s: 'south', e: 'east', w: 'west', st: 'street', ave: 'avenue', dr: 'drive', rd: 'road', hwy: 'highway', ln: 'lane', ct: 'court', blvd: 'boulevard', pkwy: 'parkway', cir: 'circle', pl: 'place', co: 'county', mt: 'mount', ft: 'fort', trl: 'trail', ter: 'terrace', sq: 'square' };
    function words(text) {
      return text.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    }
    // The suggestions already showing that still fit what's typed. Typed words
    // must each start a word of the suggestion (the house number exactly).
    function stillMatching(q) {
      // The state is left out: every suggestion ends in WY, and its "w" would match "W 24th".
      var noState = function (w) { return w !== 'wy' && w !== 'wyoming'; };
      var typed = words(q).filter(noState);
      return lastResults.filter(function (s) {
        var have = words(s.text).filter(noState);
        return typed.every(function (t, i) {
          return have.some(function (h, j) {
            if (i === 0 && j === 0) return h === t; // house number
            var hf = ABBR[h] || h;
            return hf.indexOf(t) === 0 || hf.indexOf(ABBR[t] || t) === 0;
          });
        });
      });
    }

    function looksLikeAddress(q) {
      var m = q.match(/^\d+[a-z]?\s+(.*)$/i);
      return !!m && (m[1].match(/[a-z]/gi) || []).length >= 3;
    }

    function fetchSuggestions(q) {
      if (seen[q]) return showList((lastResults = seen[q]));
      var mine = ++seq;
      fetch(API_BASE + '/api/suggest?q=' + encodeURIComponent(q) + '&session=' + encodeURIComponent(session))
        .then(function (res) {
          if (res.status === 403 || res.status >= 500) suggestBroken = true; // stop asking; typing still works
          return res.ok ? res.json() : null;
        })
        .then(function (data) {
          if (!data || mine !== seq) return;
          seen[q] = data.suggestions;
          lastResults = data.suggestions || [];
          if ((root.activeElement || document.activeElement) === input) showList(data.suggestions);
        })
        .catch(function () {});
    }

    if (suggestOn) {
      input.addEventListener('input', function () {
        clearTimeout(timer);
        var q = input.value.trim();
        // Google bills most keystrokes, so only ask once it looks like a street
        // address (a house number, then at least 3 letters of the street) and
        // the visitor pauses typing.
        if (suggestBroken || !looksLikeAddress(q)) {
          seq++;
          return closeList();
        }
        // Still typing one of the addresses already suggested: narrow the list
        // instead of asking Google again.
        var narrowed = stillMatching(q);
        if (narrowed.length) {
          seq++;
          return showList(narrowed);
        }
        timer = setTimeout(function () { fetchSuggestions(q); }, 400);
      });
      input.addEventListener('keydown', function (e) {
        var n = items.length;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if (!n) return;
          e.preventDefault();
          if (list.hidden) showList(items);
          setActive(e.key === 'ArrowDown' ? (active + 1) % n : active <= 0 ? n - 1 : active - 1);
        } else if (e.key === 'Enter' && !list.hidden && active >= 0) {
          e.preventDefault();
          choose(active);
        } else if (e.key === 'Escape' && !list.hidden) {
          e.preventDefault();
          closeList();
        }
      });
      input.addEventListener('blur', closeList);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearTimeout(timer);
      seq++;
      closeList();
      session = newSession(); // a typed search ends this round of suggestions
      lastResults = [];
      var address = input.value.trim();
      if (!address) return;
      setBusy('address');
      lookup('address=' + encodeURIComponent(address), null);
    });

    if (locateBtn) {
      locateBtn.addEventListener('click', function () {
        preconnectPhotos();
        setBusy('locate');
        status.textContent = '';
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            var c = pos.coords;
            lookup('lat=' + c.latitude.toFixed(5) + '&lng=' + c.longitude.toFixed(5), { accuracy: c.accuracy || 0 });
          },
          function (err) {
            setBusy(null);
            showError(
              err.code === 1
                ? 'Location access is turned off for this site. Please enter your address instead, or allow location access in your browser settings.'
                : err.code === 3
                  ? 'Finding your location took too long. Please try again, or enter your address instead.'
                  : "Your device couldn't determine your location. Please enter your address instead.",
            );
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
        );
      });
    }
  }

  function mountAll() {
    var hosts = document.querySelectorAll(
      '[data-wy-find-my-legislator], .wy-find-my-legislator, [data-find-my-legislator], .find-my-legislator',
    );
    for (var i = 0; i < hosts.length; i++) mount(hosts[i]);
    return hosts.length;
  }

  // A bare <script> tag pasted into a page: draw the widget right where it is,
  // unless the page already has placeholder <div>s for it.
  var placedInline = false;
  function run() {
    if (!mountAll() && script && !placedInline && script.parentNode && script.parentNode !== document.head) {
      placedInline = true;
      var host = el('div', { class: 'fml-inline' }); // not a placeholder, so other script tags still draw their own
      script.parentNode.insertBefore(host, script.nextSibling);
      mount(host);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();

  // For pages that add placeholders later (e.g. the demo page's settings preview):
  // window.WYFindMyLegislator.mount() draws any that aren't drawn yet.
  window.WYFindMyLegislator = window.FindMyLegislator = { mount: mountAll };
})();
