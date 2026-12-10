'use strict';

const deskModel = 'DMX-384B';
const deskBlocks = 24;
const deskChannels = 16;
const deskAddress = scan => 1 + (scan - 1) * deskChannels;

function freeDeskAddress() {
  return deskNumbers(deskBlocks).map(deskAddress).find(address =>
    P().fixtures.every(f => f.universe !== 1 || address + deskChannels <= f.address ||
      address >= f.address + f.channels.length));
}
const isDeskProject = () => /^DMX[ -]384B$/i.test(P().console?.trim());
const deskDestination = () => `Banco ${$('deskBank').value || 1} · Escena ${$('deskSlot').value || 1}`;
const deskNumbers = count => Array.from({length: count}, (_, i) => i + 1);
let deskProjectId, deskProposal;

function beamAxis(fixture, axis) {
  if (fixture.type !== 'Moving head') return 128;
  const index = fixture.channels.findIndex(channel => channelKind(channel) === axis);
  return index < 0 ? 128 : values(fixture)[index];
}

function beamAngle(fixture) {
  return (fixture.rotation || 0) + (beamAxis(fixture, 'pan') - 128) * 180 / 128;
}

function beamTilt(fixture) {
  return 1 + (beamAxis(fixture, 'tilt') - 128) / 200;
}

function deskScan(fixture) {
  return 1 + (fixture.address - 1) / deskChannels;
}

function deskIssue(fixture) {
  if (fixture.universe !== 1) return 'Usa el universo 1';
  if (fixture.channels.length > deskChannels) return 'Excede 16 canales en modo SCAN 1–24';
  const scan = deskScan(fixture);
  if (!Number.isInteger(scan) || scan < 1 || scan > deskBlocks) return 'Usa una dirección inicial de SCAN';
  if (fxStatus(fixture) !== 'OK') return 'Corrige el conflicto de direcciones';
  return '';
}

function deskFixture() {
  const scan = Number($('deskScan').value);
  if (!isDeskProject()) return undefined;
  return P().fixtures.find(f => deskScan(f) === scan && !deskIssue(f));
}

function updateDeskFaders() {
  const page = Number($('deskPage').value);
  const remembered = Number($('deskScan').value);
  const fixtures = P().fixtures.filter(f => !deskIssue(f));
  $('deskScan').innerHTML = opts(deskNumbers(12).map(button => {
    const scan = page + button;
    const fixture = fixtures.find(f => deskScan(f) === scan);
    return {value: scan, label: `${scan} · ${fixture?.name || 'DMX ' + deskAddress(scan)}`};
  }), remembered > page && remembered <= page + 12 ? remembered : page + 1);
  const fixture = deskFixture();
  $('deskFixture').textContent = fixture
    ? `${fixture.name} · DMX ${fixture.address}–${fixture.address + fixture.channels.length - 1}`
    : 'Elige un SCAN con una luminaria compatible.';
  $('deskPlot').disabled = !fixture;
  const current = fixture ? values(fixture) : [];
  $('deskFaders').innerHTML = deskNumbers(deskChannels).map((number, i) => {
    const name = fixture?.channels[i];
    const label = `Fader ${number}${name ? ' · ' + name : ''}`;
    return `<div class="desk-fader"><b>${number}</b><span title="${esc(name || '')}">${esc(name || '—')}</span>
      <input type="range" min="0" max="255" data-desk-fader="${i}" aria-label="${esc(label)}" value="${current[i] ?? 0}" ${name ? '' : 'disabled'}>
      <input type="number" min="0" max="255" data-desk-value="${i}" aria-label="${esc('Valor ' + label)}" value="${current[i] ?? 0}" ${name ? '' : 'disabled'}></div>`;
  }).join('');
}

function renderDeskRecipe() {
  const scene = P().scenes.find(s => s.id === $('deskScene').value);
  const collision = P().scenes.find(s => s !== scene && deskMemory(s) === deskDestination());
  $('deskDestination').textContent = collision ? `Destino anotado en «${collision.name}».`
    : scene?.bank ? 'Destino guardado en el proyecto · ' + scene.bank : '';
  $('deskSave').disabled = !isDeskProject() || !!scene || !!collision;
  $('deskPrint').disabled = !isDeskProject() || !P().fixtures.length || P().fixtures.some(deskIssue);
  $('deskAssign').disabled = !scene || !isDeskProject() || !!collision;
  const enabled = isDeskProject() && P().fixtures.length && !P().fixtures.some(deskIssue);
  const bank = $('deskBank').value, slot = $('deskSlot').value;
  const name = scene ? `«${esc(scene.name)}»` : 'el estado actual';
  const pct = v => Math.round(v / 255 * 100);
  const fixtures = [...P().fixtures].sort((a, b) => a.address - b.address);
  let step = 1;
  const li = html => `<li><span class="rec-n">${step++}</span><div>${html}</div></li>`;
  const pre = li('Apaga <strong>BLACKOUT</strong> si está encendido.') +
    li('<strong>Mantén presionado PROGRAM unos 3 segundos</strong> hasta que su LED <strong>parpadee</strong>. Un toque corto no sirve.');
  const scans = fixtures.map(fixture => {
    const scan = deskScan(fixture);
    const current = values(fixture, scene?.values ?? P().values);
    const page = scan <= 12 ? 'SCAN 1–12' : 'SCAN 13–24';
    return li(`<strong>Luz: ${esc(fixture.name)} → botón SCANNER ${scan}</strong> <span class="muted">(página ${page})</span>
      <ol class="rec-sub">
        <li>Pulsa <strong>SCANNER ${scan}</strong>. Debe quedar encendido <em>solo</em> ese.</li>
        <li>Mueve cada fader al valor (aunque ya esté ahí, muévelo un poco y regrésalo):
          <div class="desk-values">${fixture.channels.map((ch, i) =>
            `<div><small>Fader ${i + 1} · ${esc(ch)}</small><strong>${current[i]}</strong><small>${pct(current[i])}% · ${(current[i] / 25.5).toFixed(1)}/10</small></div>`).join('')}</div></li>
        <li>Pulsa otra vez <strong>SCANNER ${scan}</strong> para soltarlo. La luz se queda como la dejaste.</li>
      </ol>`);
  }).join('');
  $('deskRecipe').innerHTML = enabled ? `
    <h4 class="rec-title">Grabar ${name} en Banco ${bank} · SCENE ${slot}</h4>
    <ol class="rec-steps">
      ${pre}
      ${scans}
      ${li(`Revisa que todas las luces se vean como en el simulador. <strong>No pulses ningún SCENE todavía</strong> (eso cargaría otra escena y perderías el ajuste).`)}
      ${li('Pulsa <strong>MIDI/ADD</strong> una vez.')}
      ${li(`Con <strong>BANK ▲▼</strong> busca el <strong>banco ${bank}</strong> en la pantalla.`)}
      ${li(`Pulsa <strong>SCENE ${slot}</strong>. Los LEDs parpadean rápido = <strong>guardado</strong> ✔️`)}
      ${li('¿Otra escena? Repite desde el paso de las luces (sigues en PROGRAM). ¿Terminaste? <strong>Mantén PROGRAM 3 s</strong> para salir.')}
      ${li(`Comprueba: fuera de PROGRAM, ve al banco ${bank} y pulsa SCENE ${slot}. Debe verse igual.`)}
    </ol>
    <p class="muted">Los valores van de 0 a 255; si tu consola muestra 0–10 o %, usa la segunda línea de cada fader.</p>`
    : '<p class="muted">La tabla de faders estará disponible cuando todas las luces tengan una asignación compatible.</p>';
  renderDeskLearning();
}

function renderDeskLearning() {
  const project = P();
  const byBank = new Map();
  for (const scene of project.scenes) {
    const memory = deskMemory(scene);
    if (!memory) continue;
    const [, bank, , , slot] = memory.split(' ');
    if (!byBank.has(+bank)) byBank.set(+bank, []);
    byBank.get(+bank).push({slot: +slot, scene});
  }
  const bankNames = project.bankNames || {};
  const banks = [...new Set([...byBank.keys(), ...Object.keys(bankNames).map(Number)])].sort((a, b) => a - b);
  const nextFree = deskNumbers(30).find(b => !banks.includes(b));
  if (nextFree) banks.push(nextFree);
  $('deskBankMap').innerHTML = `<div class="tablewrap"><table><thead><tr><th>Banco</th><th>Nombre del banco</th>${deskNumbers(8).map(n => `<th>SCENE ${n}</th>`).join('')}</tr></thead><tbody>${
    banks.map(bank => `<tr><th>${bank}</th><td><input class="desk-bank-name" data-bank-name="${bank}" maxlength="40" value="${esc(bankNames[bank] || '')}" placeholder="Ponle nombre…" aria-label="Nombre del banco ${bank}"></td>${deskNumbers(8).map(slot => {
      const item = byBank.get(bank)?.find(x => x.slot === slot);
      return `<td>${item ? `<button type="button" class="desk-scene-name" data-edit-scene="${esc(item.scene.id)}" title="${esc((item.scene.notes ? item.scene.notes + ' · ' : '') + 'Clic para renombrar')}">${esc(item.scene.name)} ✎</button>` : '<span class="muted">libre</span>'}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="muted">Escribe el nombre de cada banco en la segunda columna (se guarda solo). Haz clic en una escena para cambiarle el nombre, el banco/escena o las notas. Imprime esta tabla y pégala junto a la consola.</p>`;
  const names = project.consoleChaseNames || [];
  const chases = project.consoleChases || [];
  const prior = $('deskChase').value || '1';
  $('deskChase').innerHTML = opts(deskNumbers(6).map(n => ({value: n,
    label: `CHASE ${n}${names[n - 1] ? ' · ' + names[n - 1] : ''} (${chases[n - 1]?.length || 0} pasos)`})), prior);
  const number = Number($('deskChase').value) || 1;
  const steps = (chases[number - 1] || []).map(id => project.scenes.find(s => s.id === id)).filter(Boolean);
  if (!steps.length) {
    $('deskChaseSteps').innerHTML = `<p class="muted">CHASE ${number} está vacío. Graba escenas y luego agrégalas como pasos (ver «Encadenar escenas en un chase»). Ejemplo para practicar: arma este chase con las escenas del banco 10 (Ping-pong).</p>`;
    return;
  }
  let currentBank = null;
  const rows = steps.map((scene, i) => {
    const memory = deskMemory(scene);
    const bank = memory ? Number(memory.split(' ')[1]) : null;
    const slot = memory ? Number(memory.split(' ')[4]) : null;
    const move = bank && bank !== currentBank ? `BANK ▲▼ hasta <strong>banco ${bank}</strong>, luego ` : '';
    if (bank) currentBank = bank;
    return `<li><strong>Paso ${i + 1} · ${esc(scene.name)}:</strong> ${memory
      ? `${move}pulsa <strong>SCENE ${slot}</strong> y después <strong>MIDI/ADD</strong>.`
      : 'esta escena no tiene banco anotado; grábala primero en un banco.'}</li>`;
  }).join('');
  const tip = project.consoleChaseTips?.[number - 1];
  $('deskChaseSteps').innerHTML = `
    <p><strong>Antes:</strong> graba en la consola todas las escenas que usa este chase (usa «Memoria para grabar» abajo, una por una). Un chase solo guarda <em>referencias</em> a escenas: si la escena no está grabada, el paso sale vacío.</p>
    <ol>
      <li>Mantén <strong>PROGRAM</strong> presionado hasta que se encienda su luz.</li>
      <li>Pulsa <strong>CHASE ${number}</strong>. Si ya tenía pasos y quieres empezar de cero, bórralos primero (en PROGRAM: <strong>AUTO/DEL</strong> + el chase; revisa el manual de tu unidad).</li>
      ${rows}
      <li>Mantén <strong>PROGRAM</strong> para salir.</li>
      <li>Pulsa <strong>CHASE ${number}</strong> y luego <strong>AUTO/DEL</strong> para reproducirlo.${tip ? ` Ajuste sugerido: <strong>${esc(tip)}</strong>.` : ''}</li>
    </ol>
    <p class="muted">Pruébalo antes aquí: en Ensayo en vivo pulsa CHASE ${number} y AUTO. Lo que ves es lo que debería hacer la consola real.</p>`;
}

function deskMemory(scene) {
  const match = /^banco\s+(\d+)\s*[·/-]?\s*escena\s+(\d+)$/i.exec(scene.bank?.trim());
  if (!match) return '';
  const bank = Number(match[1]), slot = Number(match[2]);
  return bank >= 1 && bank <= 30 && slot >= 1 && slot <= 8 ? `Banco ${bank} · Escena ${slot}` : '';
}

function selectDeskMemory() {
  const scene = P().scenes.find(s => s.id === $('deskScene').value);
  const occupied = new Set(P().scenes.map(deskMemory));
  const free = deskNumbers(30).flatMap(bank => deskNumbers(8).map(slot => `Banco ${bank} · Escena ${slot}`))
    .find(destination => !occupied.has(destination));
  const memory = (scene && deskMemory(scene)) || free;
  $('deskBank').value = memory ? memory.split(' ')[1] : 1;
  $('deskSlot').value = memory ? memory.split(' ')[4] : 1;
  renderDeskRecipe();
}

function renderDesk() {
  const changed = deskProjectId !== P().id;
  deskProjectId = P().id;
  if (changed) {
    $('deskPage').value = '0';
    $('deskPrompt').value = '';
  }
  $('deskEnable').hidden = isDeskProject();
  $('deskMode').textContent = isDeskProject()
    ? 'Universo 1 · 24 SCAN de 16 canales · 30 bancos de 8 escenas'
    : 'Activa la DMX-384B para preparar este proyecto o abre un montaje de práctica independiente.';
  const priorScene = changed ? (P().dirty ? '' : P().active) : $('deskScene').value;
  $('deskScene').innerHTML = '<option value="">Estado en edición</option>' +
    opts(P().scenes.map(scene => ({value: scene.id, label: scene.name})), priorScene);
  const target = changed ? '' : $('deskTarget').value;
  const groups = [...new Set(P().fixtures.map(f => f.group).filter(Boolean))];
  $('deskTarget').innerHTML = '<option value="">Todas las luces</option><option value="moving">Cabezas móviles</option>' +
    opts([
      ...groups.map(group => ({value: 'group:' + group, label: 'Grupo · ' + group})),
      ...P().fixtures.map(f => ({value: 'fixture:' + f.id, label: f.name}))
    ], target);
  $('deskAsk').querySelector('[type=submit]').disabled = !isDeskProject() || !P().fixtures.length;
  resetDeskProposal();
  $('deskPatch').innerHTML = P().fixtures.length ? `<div class="tablewrap"><table>
    <thead><tr><th>Luminaria</th><th>DMX inicial</th><th>Marcar en el equipo</th><th>Asignación</th><th>Cambiar a SCAN</th><th></th></tr></thead>
    <tbody>${P().fixtures.map(f => {
      const issue = deskIssue(f);
      const info = issue || 'SCAN ' + deskScan(f);
      return `<tr><td>${esc(f.name)}</td><td>U${f.universe} · ${f.address}</td><td><strong>${dmxDisplay(f.address)}</strong> · ${f.channels.length} CH</td>
        <td class="${issue ? 'bad' : 'ok'}">${info}</td><td><select data-desk-scan="${esc(f.id)}" aria-label="SCAN de ${esc(f.name)}">${
          f.universe === 1 && Number.isInteger(deskScan(f)) ? '' : '<option value="">—</option>'}${deskNumbers(deskBlocks).map(n =>
          `<option value="${n}"${deskScan(f) === n && f.universe === 1 ? ' selected' : ''}>SCAN ${n} · A${String(deskAddress(n)).padStart(3, '0')}</option>`).join('')}</select></td><td><button data-desk-edit="${esc(f.id)}">Editar</button></td></tr>`;
    }).join('')}</tbody></table></div>` : '<p>Agrega luminarias desde el plano o abre la práctica.</p>';
  updateDeskFaders();
  selectDeskMemory();
}

function resetDeskProposal(message = '') {
  deskProposal = undefined;
  $('deskApply').disabled = true;
  $('deskProposal').textContent = message;
}

function interpretDeskPrompt(prompt) {
  const text = prompt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const colors = [
    [/\bazul\b/, [0, 65, 255]], [/\b(rojo|roja)\b/, [255, 0, 0]],
    [/\bverde\b/, [0, 255, 40]], [/\b(blanco|blanca)\b/, [255, 255, 255]],
    [/\b(calido|calida|ambar|naranja)\b/, [255, 125, 15]],
    [/\b(morado|morada|violeta)\b/, [155, 35, 255]], [/\b(rosa|rosado|rosada)\b/, [255, 45, 145]],
    [/\b(ci[aá]n|turquesa)\b/, [0, 210, 255]], [/\b(amarillo|amarilla)\b/, [255, 220, 0]]
  ];
  const matches = colors.filter(([pattern]) => pattern.test(text));
  const percents = [...text.matchAll(/(-?\d+(?:[.,]\d+)?)\s*%/g)];
  if (matches.length > 1 || percents.length > 1 || /\b(chase|alternar|alternando|estrobo|gobo|negro|apaga|apagar|sin|excepto)\b/.test(text)) {
    throw Error('Describe un solo ambiente estático por propuesta, con un color y una intensidad.');
  }
  const rgb = matches[0]?.[1];
  const percent = percents.length ? Number(percents[0][1].replace(',', '.')) : undefined;
  if (percent < 0 || percent > 100) throw Error('La intensidad debe estar entre 0 y 100%.');
  function axis(name) {
    if (!new RegExp(`\\b${name}\\b`).test(text)) return undefined;
    const match = new RegExp(`\\b${name}\\s*[:=]?\\s*(\\d+)(?![.,\\d%])`).exec(text);
    if (!match || Number(match[1]) > 255) throw Error(`Escribe ${name} como un valor DMX entre 0 y 255.`);
    return Number(match[1]);
  }
  const center = /\b(centro|centrad[oa]s?)\b/.test(text);
  const pan = axis('pan') ?? (center ? 128 : /\bizquierda\b/.test(text) ? 90 : /\bderecha\b/.test(text) ? 166 : undefined);
  const tilt = axis('tilt') ?? (center ? 128 : /\barriba\b/.test(text) ? 166 : /\babajo\b/.test(text) ? 90 : undefined);
  if (!rgb && [percent, pan, tilt].every(value => value === undefined)) {
    throw Error('Prueba con un color, una intensidad en % o una posición Pan/Tilt.');
  }
  return {rgb, percent, pan, tilt};
}

function initDesk() {
  $('deskBank').innerHTML = opts(deskNumbers(30).map(value => ({value, label: value})), 1);
  $('deskSlot').innerHTML = opts(deskNumbers(8).map(value => ({value, label: value})), 1);
  $('deskEnable').onclick = () => {
    P().console = deskModel;
    renderAll();
  };
  $('deskDemo').onclick = () => {
    const existing = store.projects.find(p => p.deskPractice);
    if (existing) {
      changeProject(existing.id);
      return;
    }
    const practice = makePractice();
    store.projects.push(practice);
    changeProject(practice.id);
  };
  $('deskPage').onchange = $('deskScan').onchange = updateDeskFaders;
  $('deskPlot').onclick = () => {
    const fixture = deskFixture();
    if (!fixture) return;
    switchTab('plot');
    selectFx(fixture.id);
  };
  $('deskPatch').onchange = e => {
    const select = e.target.closest('[data-desk-scan]');
    if (!select || !select.value) return;
    const fixture = F(select.dataset.deskScan);
    const target = deskAddress(Number(select.value));
    const other = P().fixtures.find(f => f !== fixture && f.universe === 1 && f.address === target);
    if (other) {
      other.address = fixture.universe === 1 ? fixture.address : freeDeskAddress() ?? other.address;
      toast(`${fixture.name} ↔ ${other.name}: se intercambiaron los SCAN`);
    } else toast(`${fixture.name} → SCAN ${select.value}`);
    fixture.universe = 1;
    fixture.address = target;
    markDirty();
    renderAll();
  };
  $('deskPatch').onclick = e => {
    const button = e.target.closest('[data-desk-edit]');
    if (button) openFixture(button.dataset.deskEdit);
  };
  $('deskFaders').oninput = e => {
    const index = Number(e.target.dataset.deskFader ?? e.target.dataset.deskValue);
    const fixture = deskFixture();
    if (!fixture || !Number.isInteger(index) || index >= fixture.channels.length || e.target.value === '') return;
    const current = values(fixture);
    current[index] = clamp(e.target.value);
    P().values[fixture.id] = current;
    const paired = e.target.type === 'range' ? 'value' : 'fader';
    $('deskFaders').querySelector(`[data-desk-${paired}="${index}"]`).value = current[index];
    markDirty();
    resetDeskProposal();
    $('deskScene').value = '';
    renderDeskRecipe();
  };
  $('deskFaders').onchange = e => {
    if (e.target.type === 'number') {
      const fixture = deskFixture();
      if (fixture) e.target.value = values(fixture)[Number(e.target.dataset.deskValue)];
    }
  };
  $('deskScene').onchange = selectDeskMemory;
  $('deskBank').onchange = $('deskSlot').onchange = renderDeskRecipe;
  $('deskPrint').onclick = () => window.print();
  $('deskChase').onchange = renderDeskLearning;
  $('deskBankMap').addEventListener('change', e => {
    const input = e.target.closest('[data-bank-name]');
    if (!input) return;
    const project = P();
    project.bankNames ||= {};
    const name = input.value.trim().slice(0, 40);
    if (name) project.bankNames[input.dataset.bankName] = name;
    else delete project.bankNames[input.dataset.bankName];
    save();
    toast(name ? `Banco ${input.dataset.bankName}: «${name}»` : `Banco ${input.dataset.bankName} sin nombre`);
  });
  $('deskBankMap').addEventListener('click', e => {
    const button = e.target.closest('[data-edit-scene]');
    if (button) openScene(button.dataset.editScene);
  });
  $('deskSave').onclick = () => openScene();
  $('deskAssign').onclick = () => {
    const scene = P().scenes.find(s => s.id === $('deskScene').value);
    if (!scene || $('deskAssign').disabled) return;
    scene.bank = deskDestination();
    renderAll();
    toast('Destino de consola anotado');
  };
  $('deskPrompt').oninput = () => resetDeskProposal();
  $('deskTarget').onchange = () => resetDeskProposal();
  $('deskAsk').onsubmit = e => {
    e.preventDefault();
    resetDeskProposal();
    try {
      const goal = interpretDeskPrompt($('deskPrompt').value);
      const target = $('deskTarget').value;
      const fixtures = P().fixtures.filter(f => !target || (target === 'moving' ? f.type === 'Moving head' : target.startsWith('group:') ? f.group === target.slice(6) : f.id === target.slice(8)));
      const edits = [], preview = [];
      for (const fixture of fixtures) {
        const current = values(fixture);
        const kinds = fixture.channels.map(channelKind);
        const hasRgb = ['r', 'g', 'b'].every(kind => kinds.includes(kind));
        const hasDimmer = kinds.includes('d');
        const changes = [];
        fixture.channels.forEach((name, i) => {
          const kind = kinds[i];
          let next;
          if (hasRgb && goal.rgb && ['r', 'g', 'b', 'w'].includes(kind)) next = goal.rgb['rgb'.indexOf(kind)] ?? 0;
          if (kind === 'd' && goal.percent !== undefined) next = 255 * goal.percent / 100;
          if (!hasDimmer && hasRgb && goal.percent !== undefined && ['r', 'g', 'b', 'w'].includes(kind)) {
            next = (next ?? current[i]) * goal.percent / 100;
          }
          if (fixture.type === 'Moving head' && ['pan','tilt'].includes(kind)) next = goal[kind];
          if (next === undefined) return;
          current[i] = clamp(next);
          changes.push(`${name} ${current[i]}`);
        });
        if (changes.length) {
          edits.push([fixture.id, current]);
          preview.push(`${fixture.name} · ${changes.join(', ')}`);
        }
      }
      if (!edits.length) throw Error('Las luminarias elegidas no tienen los canales necesarios para ese resultado.');
      deskProposal = edits;
      $('deskApply').disabled = false;
      $('deskProposal').innerHTML = `<ul>${preview.map(line => `<li>${esc(line)}</li>`).join('')}</ul>
        <p class="muted">${fixtures.length - edits.length} luces sin ajustes propuestos. Si el haz está cerrado, revisa dimmer y shutter según el perfil.</p>`;
    } catch (error) {
      resetDeskProposal(error.message);
    }
  };
  $('deskApply').onclick = () => {
    if (!deskProposal) return;
    for (const [id, current] of deskProposal) P().values[id] = current;
    $('deskScene').value = '';
    markDirty();
    renderAll();
    if ($('liveAssistantDialog').open) $('liveAssistantDialog').close();
    switchTab('live');
    syncLiveOutput();
    toast('Propuesta aplicada al escenario.');
  };
}
