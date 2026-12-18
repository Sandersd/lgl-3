// Keep the original preset keys so experiments move between Jelly Lab versions.
export const defaults = {
  form: 0, flavor: 0, color: '#ff3823', background: '#fff6df',
  stiffness: 28, damping: 2.8, force: 1.4, radius: .65, speed: 1,
  idle: .035, bounce: 1.1, coupling: .75, memory: 5, grab: 150, gravity: 1.5,
  size: 1, roundness: .38, roughness: .09, metalness: 0, transmission: .85,
  ior: 1.42, thickness: 1.8, clearcoat: 1, light: 3.5, fill: 2,
  exposure: 1.15, rotation: .15, zoom: 5.8,
  wireframe: false, autoRotate: false, grid: true, eyes: true, sound: false
};

export const presets = [
  {},
  { color: '#b2e323', stiffness: 12, damping: 2.1, memory: 2, coupling: .4,
    roughness: .09, transmission: .5, roundness: .35, idle: .13 },
  { color: '#7159fa', stiffness: 85, damping: 5, memory: 15, roughness: .65,
    transmission: 0, clearcoat: .2 },
  { color: '#42c9ff', stiffness: 110, damping: 4, memory: 25, roughness: .02,
    transmission: .95, ior: 1.5, idle: .015 },
  { color: '#ff91bc', stiffness: 23, damping: 5, roughness: .85, transmission: 0,
    roundness: .4 }
].map(overrides => ({ ...defaults, ...overrides }));

// For sliders: key, label, minimum, maximum, step.
const categories = {
  Physics: [
    ['stiffness', 'Stiffness', 5, 120, 1],
    ['damping', 'Damping', .3, 12, .1],
    ['bounce', 'Release bounce', 0, 2, .05],
    ['grab', 'Grip strength', 20, 200, 5],
    ['memory', 'Shape memory', 1, 30, .5],
    ['coupling', 'Internal firmness', .1, 2, .05],
    ['gravity', 'Gravity', 0, 5, .1],
    ['force', 'Touch strength', .1, 3, .1],
    ['radius', 'Poke radius', .2, 2, .05],
    ['idle', 'Idle wobble', 0, .3, .005],
    ['speed', 'Time scale', .1, 2, .1]
  ],
  Material: [
    ['color', 'Jelly color'],
    ['eyes', 'Creature eyes'],
    ['wireframe', 'Wireframe'],
    ['size', 'Size', .5, 1.5, .05],
    ['roundness', 'Corner radius', .03, .48, .01],
    ['roughness', 'Roughness', 0, 1, .01],
    ['transmission', 'Transmission', 0, 1, .01],
    ['ior', 'Refraction', 1, 2.3, .01],
    ['thickness', 'Optical thickness', .1, 4, .1],
    ['metalness', 'Metalness', 0, 1, .01],
    ['clearcoat', 'Clearcoat', 0, 1, .01]
  ],
  Scene: [
    ['background', 'Background'],
    ['grid', 'Floor grid'],
    ['autoRotate', 'Auto rotation'],
    ['rotation', 'Rotation speed', 0, 1, .01],
    ['zoom', 'Camera distance', 4, 10, .1],
    ['light', 'Key light', 0, 8, .1],
    ['fill', 'Fill light', 0, 5, .1],
    ['exposure', 'Exposure', .3, 2, .05]
  ]
};

const fields = Object.values(categories).flat();
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function validate(obj) {
  const out = { ...defaults };
  let count = 0;
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for(const key of ['form','flavor']){
      if(Number.isInteger(obj[key])&&obj[key]>=0&&obj[key]<5)out[key]=obj[key];
    }
    for (const [key, , min, max] of [...fields, ['sound']]) {
      if (!Object.hasOwn(obj, key)) continue;
      const v = obj[key];
      if (typeof v !== typeof defaults[key]) continue;
      if (typeof v === 'number' && !Number.isFinite(v)) continue;
      if (typeof v === 'string' && !/^#[a-f\d]{6}$/i.test(v)) continue;
      out[key] = typeof v === 'number' ? clamp(v, min, max) : v;
      count++;
    }
  }
  if (!count) throw new Error('Invalid Jelly Lab preset');
  return out;
}

const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
const closeIcon = icon('M6 6l12 12M6 18L18 6');
const cameraIcon = icon('M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0');
const pauseIcon = icon('M8 5v14M16 5v14');
const playIcon = icon('M6 4v16l13-8Z');
const resetIcon = icon('M4 11a8.2 8.2 0 1 1 2 6M4 5v6h6');
const savedKey = 'jelly-lab-v2-preset';

export function createLab(config, onChange, onOpen, actions) {
  const lab = document.getElementById('lab');
  lab.setAttribute('aria-labelledby', 'lab-title');
  lab.innerHTML = `
    <div class="lab-head">
      <h2 id="lab-title">The lab</h2>
      <span id="fps"></span>
      <button id="lab-close" aria-label="Close the lab">${closeIcon}</button>
    </div>
    <div class="lab-tabs" role="tablist" aria-label="Controls"></div>
    <div class="lab-scroll">
      <div class="lab-panels"></div>
      <div class="lab-files">
        <h3>Experiments</h3>
        <button id="lab-save">Save preset</button>
        <button id="lab-load">Load saved</button>
        <button id="lab-export">Export JSON</button>
        <button id="lab-import">Import JSON</button>
        <input type="file" id="lab-file" accept=".json,application/json" hidden>
        <button id="lab-defaults">Restore defaults</button>
      </div>
    </div>
    <div class="lab-actions">
      <button id="lab-pause"></button>
      <button id="lab-reset" title="Reset motion and camera">${resetIcon}Reset</button>
      <button id="lab-photo" title="Save image">${cameraIcon}Photo</button>
    </div>
    <div class="lab-notice" role="status"></div>`;

  const get = id => lab.querySelector('#lab-' + id);
  const scroller = lab.querySelector('.lab-scroll');
  const notice = lab.querySelector('.lab-notice');
  const updates = [];
  let noticeTimer, opener;
  function say(message) {
    clearTimeout(noticeTimer);
    notice.textContent = message;
    noticeTimer = setTimeout(() => { notice.textContent = ''; }, 2400);
  }

  function addField(panel, [key, label, min, max, step]) {
    const row = document.createElement('div');
    row.className = 'lab-row';
    row.innerHTML = `<label for="lab-${key}">${label}</label>`;
    const input = document.createElement('input');
    input.id = 'lab-' + key;
    const set = value => {
      if (config[key] === value) return;
      config[key] = value;
      onChange(key);
    };
    if (typeof defaults[key] === 'boolean') {
      input.type = 'checkbox';
      input.setAttribute('role', 'switch');
      input.onchange = () => set(input.checked);
      updates.push(() => { input.checked = config[key]; });
    } else if (typeof defaults[key] === 'string') {
      input.type = 'color';
      const hex = document.createElement('span');
      row.append(hex);
      const sync = () => {
        input.value = config[key];
        hex.textContent = config[key].toUpperCase();
      };
      input.oninput = () => { set(input.value); sync(); };
      updates.push(sync);
    } else {
      row.classList.add('lab-slider');
      Object.assign(input, { type: 'range', min, max, step });
      const number = document.createElement('input');
      Object.assign(number, { type: 'number', min, max, step, inputMode: 'decimal' });
      number.setAttribute('aria-label', label + ' value');
      row.append(number);
      const sync = () => {
        const value = config[key];
        if (document.activeElement !== number) number.value = value;
        input.value = value;
        input.style.setProperty('--value', (value - min) / (max - min) * 100 + '%');
      };
      input.oninput = () => { set(input.valueAsNumber); sync(); };
      number.oninput = () => {
        const v = number.valueAsNumber;
        if (v >= min && v <= max) { set(v); sync(); }
      };
      number.onchange = () => {
        if (Number.isFinite(number.valueAsNumber)) set(clamp(number.valueAsNumber, min, max));
        number.value = config[key];
        sync();
      };
      number.onblur = sync;
      number.onkeydown = e => { if (e.key === 'Enter') number.blur(); };
      updates.push(sync);
    }
    row.append(input);
    panel.append(row);
  }

  const tabs = [], panels = [];
  function select(index) {
    tabs.forEach((tab, i) => {
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute('aria-selected', i === index);
      panels[i].hidden = i !== index;
    });
    scroller.scrollTop = 0;
  }
  for (const [name, specs] of Object.entries(categories)) {
    const tab = document.createElement('button');
    const panel = document.createElement('div');
    const i = tabs.length;
    tab.textContent = name;
    tab.id = 'lab-tab-' + i;
    panel.id = 'lab-panel-' + i;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    tab.onclick = () => select(i);
    tab.onkeydown = e => {
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      const index = (next + tabs.length) % tabs.length;
      select(index);
      tabs[index].focus();
    };
    if(name==='Material'){
      const row=document.createElement('div');
      row.className='lab-row';
      row.innerHTML='<label for="lab-shape">Shape</label><select id="lab-shape"><option>Jelly cube</option><option>Space pudding</option><option>Sea star</option><option>Long ears</option><option>Moon puff</option></select>';
      const shape=row.querySelector('select');
      shape.onchange=()=>{config.form=shape.selectedIndex;onChange('form')};
      updates.push(()=>shape.selectedIndex=config.form);
      panel.append(row);
    }
    specs.forEach(field => addField(panel, field));
    tabs.push(tab);
    panels.push(panel);
    lab.querySelector('.lab-tabs').append(tab);
    lab.querySelector('.lab-panels').append(panel);
  }
  select(0);

  function refresh() {
    updates.forEach(update => update());
    const paused = actions.isPaused();
    if (get('pause').textContent !== (paused ? 'Play' : 'Pause')) {
      get('pause').innerHTML = paused ? playIcon + 'Play' : pauseIcon + 'Pause';
    }
  }
  function apply(preset) {
    const sound = config.sound;
    Object.assign(config, validate(preset), { sound });
    onChange('*');
    refresh();
  }
  get('pause').onclick = () => { actions.pause(); refresh(); };
  get('reset').onclick = () => { actions.reset(); refresh(); };
  get('photo').onclick = () => actions.capture();
  get('defaults').onclick = () => {
    apply(defaults);
    if (actions.isPaused()) actions.pause();
    actions.reset();
    refresh();
    say('Defaults restored');
  };
  get('save').onclick = () => {
    try {
      localStorage.setItem(savedKey, JSON.stringify(config));
      say('Saved on this browser');
    } catch { say('Storage unavailable'); }
  };
  get('load').onclick = () => {
    try {
      const raw = localStorage.getItem(savedKey) ?? localStorage.getItem('jelly-saved');
      if (!raw) return say('Save a preset first');
      apply(JSON.parse(raw));
      say('Preset loaded');
    } catch { say('Unable to load preset'); }
  };
  get('export').onclick = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'jelly-lab-v2.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  };
  get('import').onclick = () => get('file').click();
  get('file').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    try {
      if (file.size > 1000000) throw new Error('Oversize file');
      apply(JSON.parse(await file.text()));
      say('Preset imported');
    } catch { say('Choose a Jelly Lab JSON file'); }
  };

  function open() {
    if (!lab.hidden) return;
    opener = document.activeElement;
    refresh();
    lab.hidden = false;
    onOpen(true);
    get('close').focus({ preventScroll: true });
  }
  function close() {
    if (lab.hidden) return;
    lab.hidden = true;
    onOpen(false);
    opener?.focus({ preventScroll: true });
  }
  lab.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    e.stopPropagation();
  });
  get('close').onclick = close;
  refresh();
  return { open, close, refresh };
}
