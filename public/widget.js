/*!
 * Find My Wyoming Legislator widget
 *
 * Embed anywhere with:
 *   <script src="https://YOUR-WORKER/widget.js" async></script>
 * It appears where the tag is placed. Or put
 *   <div data-find-my-legislator></div>
 * wherever you want it (as many as you like) and load the script once.
 *
 * Optional attributes on the <div> (or on the <script> tag):
 *   data-title="..."     heading text (data-title="" hides it)
 *   data-intro="..."     line under the heading
 *   data-accent="#123456" link color (and button color if the page has no buttons)
 *   data-match-site="off" don't copy the style of the site's own buttons
 *   data-locate="on"      add a "Use my current location" button (off by default)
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
  };

  var CSS =
    ':host{display:block;font:inherit;color:inherit;--accent:var(--fml-accent,#1f4e79)}' +
    '*{box-sizing:border-box}' +
    '.fml{max-width:var(--fml-max-width,none);margin:var(--fml-margin,0);padding:1.25em;border:1px solid rgba(0,0,0,.15);border-radius:8px;background:var(--fml-background,#fff);color:var(--fml-text,#1a1a1a);line-height:1.4}' +
    'h2{font:inherit;font-size:1.3em;font-weight:700;margin:0 0 .3em}' +
    '.intro{margin:0 0 1em;font-size:.9em}' +
    'form{display:flex;flex-wrap:wrap;gap:.5em}' +
    'label{display:block;width:100%;font-weight:600;font-size:.95em}' +
    'input{flex:999 1 16em;min-width:0;font:inherit;font-size:1em;padding:.6em .7em;border:1px solid #888;border-radius:var(--fml-btn-radius,6px);background:#fff;color:#1a1a1a}' +
    'input:focus{outline:3px solid var(--accent);outline-offset:1px;border-color:var(--accent)}' +
    'button{flex:1 0 auto;font:inherit;font-size:1em;font-family:var(--fml-btn-font,inherit);font-weight:var(--fml-btn-weight,700);' +
    'text-transform:var(--fml-btn-transform,none);letter-spacing:var(--fml-btn-spacing,normal);padding:.6em 1.2em;' +
    'border:var(--fml-btn-border,0);border-radius:var(--fml-btn-radius,6px);background:var(--fml-btn-bg,var(--accent));color:var(--fml-btn-color,#fff);cursor:pointer}' +
    'button:hover{filter:brightness(1.12)}button:focus-visible{outline:3px solid var(--accent);outline-offset:2px}' +
    'button[disabled]{opacity:.65;cursor:wait}' +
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

  function card(person, chamber) {
    var title = chamber === 'H' ? 'House' : 'Senate';
    var prefix = chamber === 'H' ? 'Rep. ' : 'Sen. ';
    var body = person.vacant
      ? [el('p', { class: 'name', text: 'Seat currently vacant' })]
      : [
          el('p', { class: 'name', text: prefix + person.name }),
          el('a', { href: person.url, target: '_blank', rel: 'noopener', text: 'View wyoleg.gov profile' }, [
            el('span', { class: 'sr', text: ' for ' + person.name + ' (opens in a new tab)' }),
          ]),
        ];
    return el('div', { class: 'card' }, [
      photoFor(person),
      el('div', {}, [el('p', { class: 'chamber', text: title + ' District ' + person.district })].concat(body)),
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

  // Copy the style of the site's own buttons (Beaver Builder, WordPress button
  // block, Elementor) so the widget's button matches. Its color also becomes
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
    var input = el('input', { id: uid, type: 'text', name: 'address', autocomplete: 'street-address', placeholder: 'e.g. 200 W 24th St, Cheyenne', required: '' });
    var button = el('button', { type: 'submit', text: 'Find my legislators' });
    var locateLabel = el('span', { text: LOCATE_TEXT });
    var locateBtn = canLocate ? el('button', { type: 'button', class: 'locate' }, [pinIcon(), locateLabel]) : null;
    var status = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
    var form = el('form', {}, [
      el('label', { for: uid, text: 'Your home address' }),
      input,
      button,
      locateBtn ? el('div', { class: 'locate-row' }, [locateBtn]) : null,
    ]);

    input.addEventListener('focus', preconnectPhotos);
    root.appendChild(el('style', { text: CSS }));
    root.appendChild(
      el('section', { class: 'fml', 'aria-label': title || DEFAULTS.title }, [
        title ? el('h2', { text: title }) : null,
        intro ? el('p', { class: 'intro', text: intro }) : null,
        form,
        status,
      ]),
    );

    function setBusy(which) {
      button.disabled = !!which;
      button.textContent = which === 'address' ? 'Searching…' : 'Find my legislators';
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
        el('div', { class: 'cards' }, [data.house && card(data.house, 'H'), data.senate && card(data.senate, 'S')]),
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

    form.addEventListener('submit', function (e) {
      e.preventDefault();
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
    var hosts = document.querySelectorAll('[data-find-my-legislator], .find-my-legislator');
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
})();
