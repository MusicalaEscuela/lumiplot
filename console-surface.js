'use strict';

// The controller owns all DMX values and memories. The panel only forwards gestures.
function createConsoleSurface(container, onAction) {
  const numbers = length => Array.from({length}, (_, index) => index + 1);
  const pad = value => String(value).padStart(2, '0');
  const key = (action, label, value = '', title = '') =>
    `<button class="cs-key" type="button" data-action="${action}" data-value="${value}" title="${title}">${label}</button>`;

  function numberedKeys(action, count, label) {
    return numbers(count).map(n => key(action, pad(n), n, `${label} ${n}`)).join('');
  }

  function timeControl(action, label, min) {
    return `<label class="cs-time"><span>${label}</span>
      <input type="range" data-time="${action}" min="${min}" max="20" step="0.1" aria-label="${label} en segundos">
      <output data-time-output="${action}"></output></label>`;
  }

  container.innerHTML = `<section class="cs-console" aria-label="Consola de luces DMX-384B">
    <header class="cs-header">
      <div class="cs-brand"><span class="cs-model">DMX-384B</span><span class="cs-brand-label">Mesa de luces</span></div>
      <div class="cs-display" aria-label="Pantalla de consola">
        <span>Banco <b data-screen="bank"></b></span>
        <span>Escena <b data-screen="scene"></b></span>
        <span data-screen="mode" class="cs-mode"></span>
      </div>
    </header>
    <section class="cs-scan-section" aria-label="Selección de luminarias">
      <div class="cs-section-title"><h3>Selección de luces</h3><div class="cs-pages">
        ${key('page', 'SCAN 1–12', 0, 'Mostrar luminarias del 1 al 12')}
        ${key('page', '13–24', 12, 'Mostrar luminarias del 13 al 24')}
      </div></div>
      <div class="cs-scan-keys">${numberedKeys('scan', 12, 'SCAN')}</div>
    </section>
    <section class="cs-channel-section" aria-label="Faders de canal">
      <div class="cs-section-title"><h3>Faders de canal <small data-screen="units"></small></h3><span data-screen="selection"></span></div>
      <div class="cs-fader-scroll" tabindex="0" aria-label="16 faders de canal. Desplaza la fila para ver todos.">
        <div class="cs-faders">${numbers(16).map(n => `<div class="cs-strip" data-strip="${n-1}">
          <strong class="cs-strip-number">${pad(n)}</strong>
          <span class="cs-channel-name">—</span>
          <div class="cs-track"><input type="range" data-fader="${n-1}" min="0" max="255" step="1" value="0" aria-label="Fader ${n}"></div>
          <input class="cs-dmx-number" type="number" inputmode="numeric" data-number="${n-1}" min="0" max="255" step="1" value="0" aria-label="Valor DMX del fader ${n}">
          <span class="cs-percent" hidden></span>
        </div>`).join('')}</div>
      </div>
    </section>
    <section class="cs-memory" aria-label="Memorias y reproducción">
      <div class="cs-memory-section">
        <div class="cs-section-title"><h3>Escenas</h3>
          <div class="cs-bank">${key('bank','−',-1,'Banco anterior')}<span data-screen="bankTag"></span>${key('bank','+',1,'Banco siguiente')}</div>
        </div>
        <div class="cs-scene-keys">${numberedKeys('scene', 8, 'SCENE')}</div>
      </div>
      <div class="cs-memory-section">
        <div class="cs-section-title"><h3>Chases</h3>${key('undoStep','Quitar último paso','','Quitar el último paso del chase')}</div>
        <div class="cs-chase-keys">${numberedKeys('chase', 6, 'CHASE')}</div>
      </div>
    </section>
    <div class="cs-transport">
      <div class="cs-function-keys">
        ${key('program', 'PROGRAM', '', 'Entrar o salir de programación')}
        ${key('record', 'MIDI/ADD', '', 'Preparar la grabación o añadir un paso')}
        ${key('auto', 'AUTO/DEL', '', 'Iniciar o detener la reproducción automática')}
        ${key('blackout', 'BLACKOUT', '', 'Oscurecer o restaurar la salida del escenario')}
        ${key('tap', 'TAP SYNC<small>DISPLAY</small>', '', 'Marcar tempo durante AUTO o cambiar la lectura de los faders')}
        ${key('music', 'MUSIC<small>BANK COPY</small>', '', 'Avanzar por pulsos o preparar la copia del banco al chase en programación')}
        ${key('beat', 'Golpe', '', 'Avanzar un paso con un pulso manual. También puedes usar la barra espaciadora con este botón enfocado.')}
      </div>
      <div class="cs-times">${timeControl('speed', 'Speed', 0.2)}${timeControl('fade', 'Fade time', 0)}</div>
    </div>
    <p class="cs-message" role="status"></p>
  </section>`;

  const panel = container.querySelector('.cs-console');
  const buttons = [...panel.querySelectorAll('[data-action]')];
  const strips = [...panel.querySelectorAll('[data-strip]')].map(strip => ({
    strip,
    label: strip.querySelector('.cs-channel-name'),
    percent: strip.querySelector('.cs-percent'),
    slider: strip.querySelector('[data-fader]'),
    number: strip.querySelector('[data-number]')
  }));
  const timing = [...panel.querySelectorAll('[data-time]')].map(input => ({
    input,
    output: panel.querySelector(`[data-time-output="${input.dataset.time}"]`)
  }));
  const screen = Object.fromEntries([...panel.querySelectorAll('[data-screen]')].map(node => [node.dataset.screen, node]));
  const message = panel.querySelector('.cs-message');
  let view;

  function dispatchButton(event) {
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    let value = button.dataset.value === '' ? undefined : Number(button.dataset.value);
    if (action === 'scan') value += view.page;
    onAction(action, value);
  }

  panel.addEventListener('click', dispatchButton);
  panel.addEventListener('input', event => {
    const input = event.target;
    if (input.disabled) return;
    if (input.dataset.fader !== undefined) {
      onAction('fader', {index: Number(input.dataset.fader), value: input.valueAsNumber});
    } else if (input.dataset.time) {
      onAction(input.dataset.time, input.valueAsNumber);
    }
  });
  panel.addEventListener('change', event => {
    const input = event.target;
    if (input.dataset.number === undefined || input.disabled) return;
    const index = Number(input.dataset.number);
    if (Number.isFinite(input.valueAsNumber)) {
      const value = Math.min(255, Math.max(0, Math.round(input.valueAsNumber)));
      input.value = String(value);
      onAction('fader', {index, value});
    } else {
      input.value = String(view.channels[index]?.value ?? 0);
    }
  });

  function updateKey(button) {
    const action = button.dataset.action;
    const n = Number(button.dataset.value);
    let pressed = false, saved = false, disabled = !view.enabled;
    if (action === 'scan') {
      const scan = n + view.page;
      pressed = view.scans.includes(scan);
      disabled ||= !view.availableScans.includes(scan);
      button.textContent = pad(scan);
      button.setAttribute('aria-label', `SCAN ${scan}`);
      button.title = `SCAN ${scan} · DMX ${1+(scan-1)*16}`;
    } else if (action === 'page') {
      pressed = view.page === n;
    } else if (action === 'scene' || action === 'chase') {
      pressed = view[action] === n;
      saved = (action === 'scene' ? view.savedScenes : view.savedChases).includes(n);
      const label = `${action === 'scene' ? 'SCENE' : 'CHASE'} ${n} · ${saved ? 'con memoria' : 'libre'}`;
      button.title = label;
      button.setAttribute('aria-label', label);
    } else if (action === 'undoStep') {
      button.hidden = !view.program || !view.chase;
      disabled ||= !view.steps;
    } else if (action === 'beat') {
      button.hidden = !view.music;
      disabled ||= !view.music;
    } else if (action === 'bank') {
      disabled ||= view.bank + n < 1 || view.bank + n > 30;
      button.setAttribute('aria-label', button.title);
    } else {
      pressed = !!view[action === 'record' ? 'recording' : action];
    }
    if (!['bank','undoStep','beat','tap'].includes(action)) button.setAttribute('aria-pressed', String(pressed));
    button.classList.toggle('cs-saved', saved);
    button.disabled = disabled;
  }

  function update(next) {
    view = next;
    panel.dataset.blackout = String(!!view.blackout);
    screen.bank.textContent = pad(view.bank);
    screen.bankTag.textContent = 'Banco ' + pad(view.bank) + (view.bankName ? ' · ' + view.bankName : '');
    screen.scene.textContent = view.scene ? pad(view.scene) : '—';
    screen.mode.textContent = view.blackout ? 'Blackout'
      : view.recording ? 'Grabar'
      : view.program ? 'Programa'
      : view.music ? 'Pulso'
      : view.auto ? 'Auto'
      : 'Manual';
    const showPercent = view.displayMode === 'percent';
    screen.units.textContent = showPercent ? 'DMX · lectura en %' : 'DMX 0–255';
    screen.selection.textContent = view.scans.length ? `SCAN ${view.scans.map(pad).join(' · ')}` : 'Elige un SCAN';
    buttons.forEach(updateKey);
    strips.forEach(({strip, slider, label, percent, number}, i) => {
      const channel = view.channels[i];
      const disabled = !view.enabled || !channel || !!channel.disabled;
      const name = channel?.name || '—';
      const value = String(channel?.value ?? 0);
      label.textContent = name;
      label.title = name;
      slider.disabled = number.disabled = disabled;
      slider.value = value;
      slider.setAttribute('aria-label', `Fader ${i+1} · ${name}`);
      const percentText = channel?.mixed || disabled ? '—' : Math.round(Number(value) / 255 * 100) + '%';
      percent.hidden = !showPercent;
      percent.textContent = showPercent ? percentText : '';
      const reading = showPercent ? `${value} DMX · ${percentText}` : value;
      slider.setAttribute('aria-valuetext', channel?.mixed ? 'Varios valores' : reading);
      if (number !== number.ownerDocument.activeElement) number.value = channel?.mixed ? '' : value;
      number.placeholder = channel?.mixed ? '≠' : '0';
      number.title = channel?.mixed ? 'Las luces tienen valores diferentes' : `Valor DMX de ${name}`;
      strip.classList.toggle('cs-inactive', disabled);
    });
    timing.forEach(({input, output}) => {
      const seconds = Number(view[input.dataset.time]);
      input.value = String(seconds);
      input.disabled = !view.enabled;
      output.textContent = seconds.toLocaleString('es-CO', {maximumFractionDigits:1}) + ' s';
      input.setAttribute('aria-valuetext', output.textContent);
    });
    if (message.textContent !== view.message) message.textContent = view.message || '';
  }

  return {update};
}
