'use strict';
// Fichas técnicas, colores rápidos y generador de movimientos para cabezas móviles.

const quickColors = [
  ['Rojo', [255, 0, 0, 0]], ['Verde', [0, 255, 0, 0]], ['Azul', [0, 0, 255, 0]], ['Blanco', [0, 0, 0, 255]],
  ['Amarillo', [255, 255, 0, 0]], ['Magenta', [255, 0, 255, 0]], ['Cian', [0, 255, 255, 0]],
  ['Naranja', [255, 85, 0, 0]], ['Morado', [100, 0, 255, 0]], ['Rosado', [255, 0, 100, 70]],
  ['Blanco cálido', [255, 150, 30, 180]], ['Magenta Brahms', [255, 0, 140, 0]],
  ['Azul Mozart', [16, 85, 255, 0]], ['Violeta Beethoven', [139, 17, 255, 0]], ['Apagado', [0, 0, 0, 0]]
];

function channelIndex(fixture, ...kinds) {
  return fixture.channels.findIndex(name => kinds.includes(channelKind(name)));
}

// Escribe intensidad 0–255 y color RGBW en los canales de una luz (respeta el canal combinado de la LM70).
function setFixtureLook(fixture, levels, {dim, rgbw, pan, tilt, motor}) {
  const put = (i, v) => { if (i >= 0 && v !== undefined) levels[i] = clamp(v); };
  const combo = channelIndex(fixture, 'dimmer/estrobo', 'dimmer/strobe');
  if (dim !== undefined) {
    if (combo >= 0) put(combo, dim <= 0 ? 0 : dim >= 250 ? 255 : Math.round(8 + dim / 255 * 126));
    put(channelIndex(fixture, 'd'), dim);
  }
  if (rgbw) ['r', 'g', 'b', 'w'].forEach((k, n) => put(channelIndex(fixture, k), rgbw[n]));
  put(channelIndex(fixture, 'pan'), pan);
  put(channelIndex(fixture, 'tilt'), tilt);
  put(channelIndex(fixture, 'pan fino', 'pan fine'), 0);
  put(channelIndex(fixture, 'tilt fino', 'tilt fine'), 0);
  put(channelIndex(fixture, 'velocidad motor', 'motor speed'), motor);
  const reset = channelIndex(fixture, 'reset');
  if (reset >= 0 && levels[reset] >= 150) levels[reset] = 0;
}

function renderSheets() {
  const project = P();
  $('deskSheets').innerHTML = project.fixtures.map(f => {
    const notes = f.channelNotes || [];
    const diag = f.diagnostics ? Object.entries(f.diagnostics) : [];
    const current = values(f);
    const resetIndex = channelIndex(f, 'reset');
    const macro = channelIndex(f, 'macro color');
    return `<details class="sheet"><summary><strong>${esc(f.name)}</strong> · ${esc(f.model || f.type)} · d${String(f.address).padStart(3, '0')} · ${f.channels.length}CH</summary>
      <div class="tablewrap"><table><thead><tr><th>Fader</th><th>Canal DMX</th><th>Función</th><th>Rangos / notas</th><th>Ahora</th></tr></thead><tbody>
      ${f.channels.map((name, i) => `<tr${i === resetIndex ? ' class="sheet-danger"' : ''}><td>${i + 1}</td><td>${f.address + i}</td><td>${esc(name)}</td><td><input class="sheet-note" data-note="${i}" data-fixture="${esc(f.id)}" maxlength="400" value="${esc(notes[i] || '')}" placeholder="Rangos o qué hace…" aria-label="Notas del canal ${i + 1}"></td><td>${current[i] ?? 0}</td></tr>`).join('')}
      ${f.channels.length < 16 ? `<tr><td>${f.channels.length + 1}–16</td><td>${f.address + f.channels.length}–${f.address + 15}</td><td colspan="3" class="muted">Sin función (reservados para este SCAN)</td></tr>` : ''}
      </tbody></table></div>
      <p><button type="button" class="primary" data-sheet-edit="${esc(f.id)}">✎ Editar canales, dirección y modo</button> <span class="muted">Si tu luz tiene otro orden de canales, cámbialo aquí: una línea por canal, en el mismo orden que el manual. Las notas de la tabla se guardan solas.</span></p>
      <div class="sheet-colors"><span class="muted">Color rápido (aplica a esta luz):</span> ${quickColors.map(([label, c], n) =>
        `<button type="button" class="sheet-color" data-sheet-color="${n}" data-fixture="${esc(f.id)}" style="--c:rgb(${Math.min(255, c[0] + c[3])},${Math.min(255, c[1] + c[3])},${Math.min(255, c[2] + c[3])})">${esc(label)}</button>`).join('')}</div>
      ${macro >= 0 ? `<p><strong>Macro de color:</strong> anota qué color sale en cada combinación cuando la pruebes en físico.</p>
        <div class="sheet-macros">${deskNumbers(17).map(n => `<label>Comb. ${n}<input data-macro="${n}" data-fixture="${esc(f.id)}" maxlength="60" value="${esc(f.colorMacros?.[n] || '')}" placeholder="¿Qué color?"></label>`).join('')}</div>` : ''}
      ${resetIndex >= 0 ? `<p><button type="button" class="danger" data-sheet-reset="${esc(f.id)}">Reiniciar ${esc(f.name)} (canal ${resetIndex + 1} → 255)</button> <span class="muted">Solo en ensayo. En la consola real: sube el fader ${resetIndex + 1} arriba de 150 unos segundos y bájalo a 0. Nunca lo grabes en una escena.</span></p>` : ''}
      ${diag.length ? `<p><strong>Diagnóstico:</strong></p><ul class="sheet-diag">${diag.map(([k, v]) =>
        `<li class="${/funciona/i.test(v) ? 'ok' : 'bad'}">${esc(k)}: ${esc(v)}</li>`).join('')}</ul>` : ''}
    </details>`;
  }).join('') || '<p class="muted">Agrega luces para ver sus fichas.</p>';
  const resetIssues = project.scenes.filter(s => project.fixtures.some(f => {
    const i = channelIndex(f, 'reset');
    return i >= 0 && (s.values[f.id]?.[i] ?? 0) >= 150;
  }));
  if (resetIssues.length) $('deskSheets').insertAdjacentHTML('afterbegin',
    `<p class="bad">⚠️ Estas escenas tienen el canal Reset en 150 o más y reiniciarían la luz: ${resetIssues.map(s => esc(s.name)).join(', ')}.</p>`);
}

function renderMoveForm() {
  const movers = P().fixtures.filter(f => f.type === 'Moving head');
  const prior = $('moveFixture').value;
  $('moveFixture').innerHTML = movers.length ? opts(movers.map(f => ({value: f.id, label: f.name})), prior || movers[0].id)
    : '<option value="">No hay cabezas móviles</option>';
  if (!$('moveColor').options.length) $('moveColor').innerHTML = opts(quickColors.map(([label], n) => ({value: n, label})), 11);
  const used = new Set(P().scenes.map(deskMemory).filter(Boolean).map(m => +m.split(' ')[1]));
  if (!$('moveBank').dataset.touched) $('moveBank').value = deskNumbers(30).find(b => !used.has(b)) || 30;
}

function movePositions(pattern, steps, cp, ct, amp, reverse) {
  const ap = 127 * amp, at = 100 * amp;
  const out = [];
  if (pattern === 'fixed') return [[cp, ct]];
  if (pattern === 'square') {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < steps; i++) {
      const k = i / steps * 4, a = corners[Math.floor(k)], b = corners[(Math.floor(k) + 1) % 4], t = k % 1;
      out.push([cp + ap * (a[0] + (b[0] - a[0]) * t), ct + at * (a[1] + (b[1] - a[1]) * t)]);
    }
  } else for (let i = 0; i < steps; i++) {
    const th = 2 * Math.PI * i / steps;
    const p = {
      h: [Math.cos(th), 0], v: [0, Math.cos(th)], circle: [Math.cos(th), Math.sin(th)],
      eight: [Math.sin(th), Math.sin(2 * th)], diag: [Math.cos(th), Math.cos(th)],
      zigzag: [-1 + 2 * Math.abs((i / steps) * 2 - 1), i % 2 ? 1 : -1]
    }[pattern];
    out.push([cp + ap * p[0], ct + at * p[1]]);
  }
  if (reverse) out.reverse();
  return out.map(([p, t]) => [clamp(p), clamp(t)]);
}

function createMovement(e) {
  e.preventDefault();
  const project = P();
  const fixture = project.fixtures.find(f => f.id === $('moveFixture').value);
  if (!fixture) return toast('Agrega una cabeza móvil primero.');
  const pattern = $('movePattern').value, patternName = $('movePattern').selectedOptions[0].textContent;
  const steps = pattern === 'fixed' ? 1 : clamp($('moveSteps').value, 2, 16);
  const positions = movePositions(pattern, steps, clamp($('movePan').value), clamp($('moveTilt').value),
    clamp($('moveAmp').value, 5, 100) / 100, $('moveReverse').checked);
  const color = quickColors[+$('moveColor').value][1];
  const dim = Math.round(clamp($('moveDim').value, 0, 100) * 2.55);
  let bank = clamp($('moveBank').value, 1, 30), slot = 1;
  const occupied = new Set(project.scenes.map(deskMemory));
  const ids = [];
  for (const [n, [pan, tilt]] of positions.entries()) {
    while (occupied.has(`Banco ${bank} · Escena ${slot}`)) { slot++; if (slot > 8) { slot = 1; bank++; } }
    if (bank > 30) { toast('No quedan escenas libres.'); break; }
    const values = copy(project.values);
    const levels = values[fixture.id];
    setFixtureLook(fixture, levels, {dim, rgbw: color, pan, tilt, motor: clamp($('moveMotor').value)});
    const scene = {id: uid(), name: `${patternName} ${n + 1}`, bank: `Banco ${bank} · Escena ${slot}`,
      fade: 1, hold: 0, notes: `Generado: ${patternName}, Pan ${pan}, Tilt ${tilt}.`, values};
    project.scenes.push(scene);
    occupied.add(scene.bank);
    ids.push(scene.id);
  }
  if (!ids.length) return;
  project.bankNames ||= {};
  const firstBank = +project.scenes.find(s => s.id === ids[0]).bank.split(' ')[1];
  project.bankNames[firstBank] ||= patternName;
  const chase = +$('moveChase').value;
  if (chase) {
    if (!Array.isArray(project.consoleChases)) project.consoleChases = Array.from({length: 6}, () => []);
    project.consoleChases[chase - 1] = ids;
    project.consoleChaseNames ||= [];
    project.consoleChaseNames[chase - 1] = patternName;
    project.consoleChaseTips ||= [];
    project.consoleChaseTips[chase - 1] = 'SPEED 0.5–1 s · FADE igual a SPEED para que fluya';
  }
  save();
  renderAll();
  $('moveResult').textContent = `Listo: ${ids.length} escenas «${patternName}» desde el banco ${firstBank}` +
    (chase ? ` y guardadas en CHASE ${chase}. Pruébalo en Ensayo en vivo (CHASE ${chase} + AUTO).` : '.');
}

(function initFixtureTools() {
  const refresh = () => { if (currentTab === 'desk') { renderSheets(); renderMoveForm(); } };
  const original = renderDeskLearning;
  renderDeskLearning = function () { original(); refresh(); };
  $('moveForm').addEventListener('submit', createMovement);
  $('moveBank').addEventListener('input', () => { $('moveBank').dataset.touched = '1'; });
  $('deskSheets').addEventListener('click', e => {
    const colorButton = e.target.closest('[data-sheet-color]');
    const resetButton = e.target.closest('[data-sheet-reset]');
    const editButton = e.target.closest('[data-sheet-edit]');
    if (editButton) return openFixture(editButton.dataset.sheetEdit);
    if (colorButton) {
      const f = F(colorButton.dataset.fixture);
      const levels = P().values[f.id];
      const [label, rgbw] = quickColors[+colorButton.dataset.sheetColor];
      setFixtureLook(f, levels, {rgbw, dim: label === 'Apagado' ? undefined : 255});
      const macro = channelIndex(f, 'macro color');
      if (macro >= 0) levels[macro] = 0;
      markDirty(); renderAll();
      toast(`${f.name}: ${label}`);
    }
    if (resetButton) {
      const f = F(resetButton.dataset.sheetReset);
      if (!confirm(`¿Reiniciar ${f.name}? En la luz real se mueve a su posición de origen y tarda unos segundos.`)) return;
      toast(`${f.name}: orden de reinicio (simulada). Recuerda volver el canal a 0 en la consola.`);
    }
  });
  $('deskSheets').addEventListener('change', e => {
    const note = e.target.closest('[data-note]');
    if (note) {
      const f = F(note.dataset.fixture);
      f.channelNotes ||= [];
      f.channelNotes[+note.dataset.note] = note.value.trim();
      save();
      return toast('Nota guardada');
    }
    const input = e.target.closest('[data-macro]');
    if (!input) return;
    const f = F(input.dataset.fixture);
    f.colorMacros ||= {};
    if (input.value.trim()) f.colorMacros[input.dataset.macro] = input.value.trim(); else delete f.colorMacros[input.dataset.macro];
    save();
  });
  refresh();
})();
