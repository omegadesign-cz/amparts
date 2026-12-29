// Header: white after the first scroll.
(() => {
  const header = document.querySelector('.header');
  const update = () => header.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', update, { passive: true });
  update();
})();

// Phone menu. The dialog keeps the focus inside and closes with Escape by itself.
(() => {
  const menu = document.querySelector('.menu'), header = document.querySelector('.header');
  menu.querySelector('.logo').append(header.querySelector('.logo svg').cloneNode(true));
  header.querySelector('.menu-button').addEventListener('click', () => menu.showModal());
  menu.querySelector('.menu-button').addEventListener('click', () => menu.close());
  menu.addEventListener('click', e => { if (e.target.closest('a')) menu.close(); });
  matchMedia('(min-width: 768px)').addEventListener('change', e => { if (e.matches) menu.close(); });
})();

// Semi-finished or finished part.
(() => {
  // Timing to fine-tune. HOLD: share of the scroll that rests at each end.
  // The other values are positions of the line, 0 to 1. The speed and stagger of the texts are in style.css (--in-time and others).
  const HOLD = 0.15;
  const SHIFT = { from: 0.15, to: 0.85 };
  const WIDE = { firstLeaves: 0.02, secondEnters: 0.85 };
  const PHONE = { firstLeaves: 0.45, secondEnters: 0.5 }; // both texts share one place there, so they change in the middle
  const FIRST_ENTERS = 0.3; // the first text slides in when the top of the section is this far (share of the window) from the top
  const SMOOTHING = 90;     // ms; softens the steps of a mouse wheel

  const section = document.querySelector('.choice');
  const first = section.querySelector('.a'), second = section.querySelector('.b');
  const still = matchMedia('(prefers-reduced-motion: reduce), (max-height: 519px)');
  const phone = matchMedia('(max-width: 767px)');
  const part = (v, from, to) => Math.min(1, Math.max(0, (v - from) / (to - from)));
  const ease = v => v * v * (3 - 2 * v);
  const target = () => part(-section.getBoundingClientRect().top, 0, section.offsetHeight - innerHeight);
  const place = (text, at) => { if (text.dataset.at !== at) text.dataset.at = at; };

  let current = 0, last = 0, frame = 0, entered = false;

  // Wraps every rendered line in a mask.
  const blocks = [...section.querySelectorAll('.text h3, .text p')].map(el => ({ el, html: el.innerHTML, text: el.textContent }));
  function splitLines() {
    for (const text of [first, second]) {
      let i = 0;
      for (const { el, text: content } of blocks.filter(b => text.contains(b.el))) {
        const words = content.trim().split(/[ \n]+/).map(w => Object.assign(document.createElement('span'), { textContent: w }));
        el.replaceChildren(...words.flatMap((w, n) => n ? [' ', w] : [w]));
        const lines = [];
        let top = null;
        for (const w of words) {
          if (top === null || Math.abs(w.offsetTop - top) > 4) { lines.push([]); top = w.offsetTop; }
          lines[lines.length - 1].push(w.textContent);
        }
        el.replaceChildren(...lines.flatMap((line, n) => {
          const mask = document.createElement('span'), inner = document.createElement('span');
          mask.className = 'mask';
          inner.style.setProperty('--i', i++);
          inner.textContent = line.join(' ');
          mask.append(inner);
          return n ? [' ', mask] : [mask];
        }));
      }
    }
  }

  function draw(t) {
    const p = part(t, HOLD, 1 - HOLD);
    const set = (name, v) => section.style.setProperty(name, v.toFixed(4));
    set('--s', t);
    set('--p', p);
    set('--q', ease(part(p, SHIFT.from, SHIFT.to)));
    set('--line', Math.min(part(p, 0, 0.03), part(p, 1, 0.97)));
    set('--label', part(p, 0.95, 1));

    const top = section.getBoundingClientRect().top;
    if (top <= innerHeight * FIRST_ENTERS) entered = true;
    else if (top >= innerHeight) entered = false; // plays again after the visitor scrolls back above the section
    const { firstLeaves, secondEnters } = phone.matches ? PHONE : WIDE;
    place(first, p > firstLeaves ? 'above' : entered ? 'in' : 'below');
    place(second, p >= secondEnters ? 'in' : 'below');
  }
  function tick(now) {
    const goal = target(), dt = Math.max(0, Math.min(50, now - last));
    last = now;
    current += (goal - current) * (1 - Math.exp(-dt / SMOOTHING));
    if (Math.abs(goal - current) < 0.0005) current = goal;
    draw(current);
    frame = current === goal ? 0 : requestAnimationFrame(tick);
  }
  function update() {
    if (still.matches || frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function setup() {
    cancelAnimationFrame(frame); frame = 0;
    section.classList.toggle('still', still.matches);
    section.classList.toggle('moving', !still.matches);
    if (still.matches) {
      section.removeAttribute('style');
      for (const { el, html } of blocks) el.innerHTML = html;
    } else {
      splitLines();
      draw(current = target());
    }
  }
  let width = innerWidth;
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; setup(); } else update(); });
  still.addEventListener('change', setup);
  document.fonts.ready.then(setup);
  setup();
})();

// Enquiry form. Prototype: nothing is sent, the confirmation is only shown.
(() => {
  const section = document.querySelector('.enquiry');
  const form = section.querySelector('.form'), sent = section.querySelector('.sent');
  const list = form.querySelector('.files'), drop = form.querySelector('.drop'), picker = drop.querySelector('input');
  const files = [];

  const isPhone = v => /^[+\d][\d\s()\/.-]*$/.test(v) && v.replace(/\D/g, '').length >= 9;
  const check = {
    dil: v => v ? '' : 'Popište, jaký díl potřebujete.',
    kontakt: v => {
      if (!v) return 'Doplňte e-mail nebo telefon.';
      if (isPhone(v) || /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(v)) return '';
      if (/^[^\s@]+@[^\s@.]+\.?$/.test(v)) return 'E-mailu chybí koncovka, třeba .cz.';
      return 'Zkontrolujte e-mail nebo telefon.';
    },
  };
  const validate = name => {
    const input = form.elements[name], error = document.getElementById(name + '-chyba');
    const message = check[name](input.value.trim());
    if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    error.textContent = message;
    error.hidden = !message;
    return !message;
  };
  for (const name of Object.keys(check)) {
    const input = form.elements[name];
    // On leaving a filled field, never while typing. An error already shown disappears as soon as it is fixed.
    input.addEventListener('blur', () => { if (input.value.trim()) validate(name); });
    input.addEventListener('input', () => { if (input.hasAttribute('aria-invalid') && !check[name](input.value.trim())) validate(name); });
  }

  const size = b => b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + ' kB' : (b / 1e6).toFixed(1).replace('.', ',') + ' MB';
  const template = document.getElementById('soubor');
  function render() {
    list.replaceChildren(...files.map(file => {
      const row = template.content.cloneNode(true);
      row.querySelector('.name').textContent = file.name;
      row.querySelector('.small').textContent = size(file.size);
      const button = row.querySelector('button');
      button.setAttribute('aria-label', 'Odebrat ' + file.name);
      button.addEventListener('click', () => { files.splice(files.indexOf(file), 1); render(); picker.focus(); });
      return row;
    }));
  }
  const add = added => {
    for (const f of added) if (!files.some(x => x.name === f.name && x.size === f.size)) files.push(f);
    render();
  };
  picker.addEventListener('change', () => { add([...picker.files]); picker.value = ''; });
  form.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  form.addEventListener('dragleave', e => { if (!form.contains(e.relatedTarget)) drop.classList.remove('over'); });
  form.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); add([...e.dataTransfer.files]); });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const wrong = Object.keys(check).filter(name => !validate(name));
    if (wrong.length) return form.elements[wrong[0]].focus();
    const contact = form.elements.kontakt.value.trim(), phone = isPhone(contact);
    sent.querySelector('.reply').textContent = `Do [doplnit] se vám ozve Pavel Vaculík. ${phone ? 'Zavolá na' : 'Odpověď pošle na'} ${contact}.`;
    sent.querySelector('.fix').textContent = `Je v ${phone ? 'čísle' : 'adrese'} chyba, nebo chcete něco doplnit? Zavolejte mu.`;
    section.querySelector('.enquiry-heading').hidden = true;
    form.hidden = true;
    sent.hidden = false;
    sent.focus({ preventScroll: true });
    section.scrollIntoView();
  });
})();

// Credit for the 3D model: click or tap opens it, a click elsewhere or Escape closes it. Hover is in style.css.
(() => {
  const credit = document.querySelector('.credit'), button = credit.querySelector('button');
  const open = v => button.setAttribute('aria-expanded', v);
  button.addEventListener('click', () => open(button.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('click', e => { if (!credit.contains(e.target)) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
})();
