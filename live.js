'use strict';

let liveEngine, liveSurface, liveStageView, liveProjectId;

function fixtureMotion(type, settings) {
  if (type !== 'Moving head' || !settings) return;
  const motion = {};
  for (const [key, limit] of [['panRange', 3600], ['tiltRange', 720]]) {
    const degrees = Number(settings[key]);
    if (Number.isFinite(degrees) && degrees >= 1 && degrees <= limit) motion[key] = degrees;
  }
  if (settings.invertPan === true) motion.invertPan = true;
  if (settings.invertTilt === true) motion.invertTilt = true;
  if (Object.keys(motion).length) return motion;
}

function updateMotionVisibility() {
  const hide = $('fxType').value !== 'Moving head';
  $('fxMotion').hidden = hide;
  $('fxPanRange').disabled = $('fxTiltRange').disabled = hide;
}

function openMotionSettings(fixture) {
  const motion = fixture?.motion;
  $('fxPanRange').value = motion?.panRange ?? '';
  $('fxTiltRange').value = motion?.tiltRange ?? '';
  $('fxInvertPan').checked = !!motion?.invertPan;
  $('fxInvertTilt').checked = !!motion?.invertTilt;
  $('fxMotion').open = !!motion;
  updateMotionVisibility();
}

function readMotionSettings(type) {
  return fixtureMotion(type, {
    panRange: $('fxPanRange').value, tiltRange: $('fxTiltRange').value,
    invertPan: $('fxInvertPan').checked, invertTilt: $('fxInvertTilt').checked
  });
}

function makePractice() {
  const practice = demo();
  practice.name = 'Práctica DMX-384B';
  practice.console = deskModel;
  practice.deskPractice = true;
  practice.notes = 'Montaje de ensayo con perfiles genéricos. Comprueba la tabla de canales y el modo de tus luminarias.';
  practice.fixtures.forEach((fixture, index) => {
    fixture.address = deskAddress(index + 1);
    fixture.model = 'Perfil genérico de práctica';
  });
  const opening = copy(practice.values);
  const palette = [[95, 49, 255], [255, 146, 57], [255, 146, 57], [95, 49, 255],
    [62, 111, 235], [62, 111, 235], [87, 201, 249], [180, 74, 247]];
  practice.fixtures.forEach((fixture, index) => {
    const [r, g, b] = palette[index];
    const look = {r, g, b, d: 235, w: 0, pan: 128, tilt: 170};
    fixture.channels.forEach((name, channel) => {
      const level = look[channelKind(name)];
      if (level !== undefined) opening[fixture.id][channel] = level;
    });
  });
  const scene = {id: uid(), name: 'Apertura ámbar y violeta', bank: 'Banco 1 · Escena 3',
    fade: 0, hold: 0, notes: 'Contraluz ámbar y violeta con dos cabezas móviles.', values: opening};
  practice.scenes.push(scene);
  practice.active = scene.id;
  practice.values = copy(opening);
  practice.consoleChases = [practice.scenes.map(item => item.id), [], [], [], [], []];
  return practice;
}

// Colores Musicala para los presets. Cambia estos valores RGB si quieres otros tonos.
// Tomados del manual de marca Musicala 2026 y llevados a brillo máximo para LED
// (el tono se conserva; en una luz el color oscuro de la marca se vería casi apagado).
const musicalaPalette = {
  bach: [88, 26, 255],        // Azul Bach #220A63
  cian: [16, 85, 255],        // Azul Mozart #0C41C4
  violeta: [139, 17, 255],    // Violeta Beethoven #680DBF
  vivaldi: [87, 41, 255],     // Violeta Vivaldi #5729FF
  magenta: [255, 0, 140],     // Magenta Brahms #CE0071
  // Acentos (no son de la marca) para contraste en momentos fuertes.
  amarillo: [255, 190, 0], naranja: [255, 90, 0], turquesa: [0, 220, 255],
  rojo: [255, 0, 0], verde: [0, 255, 60], blanco: [255, 255, 255, 255], negro: [0, 0, 0]
};

// Big Dipper LM70 (Wash RGBW), modo 14 canales. Ficha técnica de Musicala (Cata).
const lm70Channels = ['Pan', 'Pan fino', 'Tilt', 'Tilt fino', 'Velocidad motor', 'Dimmer/Estrobo',
  'Rojo', 'Verde', 'Azul', 'Blanco', 'Macro color', 'Velocidad color', 'Auto/Sonido', 'Reset'];
const lm70Sheet = {
  model: 'Big Dipper LM70 · Wash RGBW · 14CH',
  notes: [
    '', '', '', '', 'Velocidad de los motores (comprobar el sentido en físico).',
    '0–7 sin luz · 8–134 intensidad regulable · 135–239 estrobo lento→rápido · 240–255 luz fija al 100%.',
    '', '', '', '',
    '0–7 base · 8–231 combinaciones 2–17 (cada ~14) · 232–255 saltos de color. Anota aquí qué color sale en cada combinación.',
    '0–255 velocidad de los efectos de color.',
    '0–7 manual · 8–127 programas automáticos 1–8 · 128–255 programas por sonido 1–8.',
    '⚠️ 150–255 REINICIA la cabeza móvil. Nunca grabes este canal arriba de 149 en una escena.'
  ],
  diagnostics: {
    'Control DMX': 'Funciona', 'Pan': 'Funciona', 'Tilt': 'Funciona', 'LED rojo': 'Funciona',
    'LED azul': 'Funciona', 'LED blanco': 'Funciona', 'Automático desde la luz': 'Funciona',
    'LED verde': 'Por revisar (se ve débil)', 'Automático desde canal 13': 'Por revisar',
    'Canales 12–14': 'Comprobar contra la última página del manual'
  }
};
// Convierte una intensidad 0–255 al canal combinado Dimmer/Estrobo de la LM70.
// Las posiciones se diseñaron para 360°; la LM70 gira 540°, así que se escalan para cubrir lo mismo.
const lm70Pan = pan => Math.round(128 + (pan - 128) * 360 / 540);
const lm70Dimmer = level => level <= 0 ? 0 : level >= 250 ? 255 : Math.round(8 + level / 255 * 126);

function makeMusicalaRig() {
  const rig = project('Musicala · 2 árboles + efectos');
  rig.console = deskModel;
  rig.musicalaRig = 5;
  rig.venue = 'Musicala';
  rig.width = 8;
  rig.depth = 5;
  rig.notes = 'Árbol izquierdo: Big Dipper, PAR y cabeza móvil. Árbol derecho: Big Dipper y PAR. ' +
    'Banco 1 = momento bajo (CHASE 1), banco 2 = mucha luz (CHASE 2), bancos 3 y 4 = momento loco / rave (CHASE 3), banco 5 = looks fijos. ' +
    'Dirección en cada equipo: SCAN 1 PAR Izq A001, SCAN 2 Big Dipper Izq A017, SCAN 3 cabeza móvil LM70 d033 (14CH), SCAN 4 Big Dipper Der A049, SCAN 5 PAR Der A065. Verifica el orden de canales con el manual de cada luz.';
  const dipper = ['Dimmer', 'Rojo', 'Verde', 'Azul', 'Blanco', 'Estrobo'];
  rig.fixtures = [
    fixture('Big Dipper Izq', 'Wash', dipper, 1, deskAddress(2), 6, 22, 'Árbol izquierdo', 270),
    fixture('PAR Izq', 'PAR LED', profiles.par6, 1, deskAddress(1), 6, 78, 'Árbol izquierdo', 270),
    fixture('Cabeza móvil LM70', 'Moving head', lm70Channels, 1, deskAddress(3), 12, 50, 'Árbol izquierdo', 270),
    fixture('Big Dipper Der', 'Wash', dipper, 1, deskAddress(4), 94, 22, 'Árbol derecho', 90),
    fixture('PAR Der', 'PAR LED', profiles.par6, 1, deskAddress(5), 94, 78, 'Árbol derecho', 90)
  ];
  // Orden del arreglo (no de SCAN): 0 BD Izq, 1 PAR Izq, 2 móvil, 3 BD Der, 4 PAR Der.
  rig.fixtures.forEach(f => { f.model = f.type === 'PAR LED' ? 'PAR LED Musicala · 6CH' : 'Perfil genérico (verificar manual)'; });
  rig.fixtures.filter(f => f.type === 'PAR LED').forEach(f => { f.channelNotes = ['', '', '', '', '0 = luz fija · más alto = destellos más rápidos (verificar)', '0 = usa los colores Rojo/Verde/Azul · más alto = cambia de color solo (verificar)']; });
  Object.assign(rig.fixtures[2], {model: lm70Sheet.model, motion: {panRange: 540, tiltRange: 270},
    channelNotes: lm70Sheet.notes, diagnostics: lm70Sheet.diagnostics});
  const L = [0, 1, 2];
  // look({left, right, mover, dim, moverDim, pan, tilt, strobe:[indices], strobeLevel})
  const look = o => {
    const values = {};
    rig.fixtures.forEach((f, i) => {
      const color = i === 2 ? o.mover : L.includes(i) ? o.left : o.right;
      const [r, g, b, w = 0] = color;
      const level = {d: i === 2 ? (o.moverDim ?? o.dim) : (o.dims?.[i] ?? o.dim), r, g, b, w,
        pan: lm70Pan(o.pan ?? 128), tilt: o.tilt ?? 150,
        estrobo: (o.strobe || []).includes(i) ? (o.strobeLevel ?? 200) : 0};
      level['dimmer/estrobo'] = (o.strobe || []).includes(i) ? 200 : lm70Dimmer(level.d);
      values[f.id] = f.channels.map(name => level[channelKind(name)] ?? 0);
    });
    return values;
  };
  const scenes = [];
  const add = (bank, slot, name, values, notes, fade) => {
    const scene = {id: uid(), name, bank: `Banco ${bank} · Escena ${slot}`, fade, hold: 0, notes, values};
    scenes.push(scene);
    return scene.id;
  };
  const C = musicalaPalette;
  // Banco 1 · momento bajo: poca intensidad, los árboles se cruzan colores, la móvil quieta y suave.
  const low = [[C.violeta, C.cian], [C.cian, C.violeta], [C.magenta, C.violeta], [C.violeta, C.magenta],
    [C.cian, C.magenta], [C.magenta, C.cian], [C.vivaldi, C.magenta], [C.magenta, C.vivaldi]];
  const lowIds = low.map(([left, right], i) => add(1, i + 1, `Bajo ${i + 1}`,
    look({left, right, mover: C.violeta, dim: 80, moverDim: 50, pan: 150 + (i % 2) * 10, tilt: 120}),
    'Momento bajo: colores suaves que se cruzan entre árboles.', 3));
  // Banco 2 · mucha luz: intensidad completa, blanco de base y acentos Musicala.
  const high = [[C.blanco, C.magenta, C.cian], [C.magenta, C.blanco, C.amarillo], [C.cian, C.amarillo, C.blanco],
    [C.amarillo, C.cian, C.magenta], [C.blanco, C.violeta, C.amarillo], [C.violeta, C.blanco, C.cian],
    [C.naranja, C.magenta, C.blanco], [C.blanco, C.blanco, C.blanco]];
  const highIds = high.map(([left, right, mover], i) => add(2, i + 1, `Mucha luz ${i + 1}`,
    look({left, right, mover, dim: 255, pan: [128, 110, 146, 128, 100, 156, 128, 128][i], tilt: 170}),
    'Mucha luz: todo encendido al máximo.', 1.5));
  // Bancos 3 y 4 · momento loco (rave): 16 pasos, árboles alternan, estrobo en golpes, la móvil recorre todo.
  const ravePath = [[40, 230], [70, 120], [110, 80], [150, 120], [196, 230], [216, 140], [180, 70], [128, 200],
    [60, 180], [90, 90], [140, 60], [200, 110], [220, 220], [160, 240], [100, 150], [50, 90]];
  const raveColors = [C.magenta, C.cian, C.amarillo, C.violeta, C.naranja, C.cian, C.magenta, C.blanco];
  const raveIds = ravePath.map(([pan, tilt], i) => {
    const leftOn = i % 2 === 0;
    const color = raveColors[i % raveColors.length], other = raveColors[(i + 3) % raveColors.length];
    const hit = i % 4 === 3;
    return add(i < 8 ? 3 : 4, (i % 8) + 1, `Rave ${i + 1}`, look({
      left: color, right: other, mover: raveColors[(i + 5) % raveColors.length],
      dim: 255, dims: leftOn ? {3: 40, 4: 40} : {0: 40, 1: 40}, pan, tilt,
      strobe: hit ? [0, 3] : [], strobeLevel: 220
    }), hit ? 'Golpe con estrobo en los Big Dipper.' : `Rave: árbol ${leftOn ? 'izquierdo' : 'derecho'} al frente.`, 0);
  });
  // Banco 5 · looks fijos para entrar o cerrar.
  const fixed = [
    add(5, 1, 'Entrada Musicala', look({left: C.magenta, right: C.cian, mover: C.amarillo, dim: 200, pan: 128, tilt: 160}), 'Look fijo de entrada.', 2),
    add(5, 2, 'Calma violeta', look({left: C.violeta, right: C.violeta, mover: C.cian, dim: 60, moverDim: 30, tilt: 120}), 'Look fijo muy bajo.', 3),
    add(5, 3, 'Final todo blanco', look({left: C.blanco, right: C.blanco, mover: C.blanco, dim: 255}), 'Golpe final.', 0),
    add(5, 4, 'Todo apagado', look({left: [0, 0, 0], right: [0, 0, 0], mover: [0, 0, 0], dim: 0}), 'Oscuro entre canciones.', 1)
  ];
  // ---- Efectos de ejemplo (bancos 6–10) ----
  const each = (colors, dims = {}, extra = {}) => {
    // Un color por luz, en orden de SCAN (1 Big Dipper Izq, 2 PAR Izq, 3 móvil, 4 Big Dipper Der, 5 PAR Der).
    const values = {};
    rig.fixtures.forEach((f, i) => {
      const [r, g, b, w = 0] = colors[i];
      const level = {d: dims[i] ?? 255, r, g, b, w, pan: lm70Pan(extra.pan ?? 128), tilt: extra.tilt ?? 150,
        estrobo: (extra.strobe || []).includes(i) ? extra.strobeLevel ?? 200 : 0};
      level['dimmer/estrobo'] = (extra.strobe || []).includes(i) ? 200 : lm70Dimmer(level.d);
      values[f.id] = f.channels.map(name => level[channelKind(name)] ?? 0);
    });
    return values;
  };
  // Banco 6 · Respiración: el mismo color sube y baja (FADE largo = efecto de respirar).
  const breathe = [255, 110, 15, 110].map((d, i) => add(6, i + 1, `Respiración ${i + 1}`,
    look({left: C.magenta, right: C.magenta, mover: C.violeta, dim: d, moverDim: d, tilt: 140}),
    'Respiración: solo cambia el Dimmer. Usa SPEED 2 s y FADE 2 s.', 2));
  breathe.push(...[255, 110, 15, 110].map((d, i) => add(6, i + 5, `Respiración azul ${i + 1}`,
    look({left: C.cian, right: C.cian, mover: C.vivaldi, dim: d, moverDim: d, tilt: 140}),
    'Respiración en Azul Mozart.', 2)));
  // Banco 7 · Ola Musicala: los colores de marca "caminan" de una luz a la siguiente.
  const wave = [C.magenta, C.violeta, C.vivaldi, C.cian, C.bach];
  const waveIds = wave.map((_, step) => add(7, step + 1, `Ola ${step + 1}`,
    each(rig.fixtures.map((_, i) => wave[(i + step) % wave.length]), {}, {pan: 90 + step * 20, tilt: 140}),
    'Ola: cada luz toma el color de la anterior. SPEED 1 s, FADE 1 s.', 1));
  // Banco 8 · Cabeza móvil protagonista: posiciones útiles para presentaciones.
  const dimRest = {0: 40, 1: 40, 3: 40, 4: 40};
  const spot = (slot, name, pan, tilt, notes, rest = C.bach) => add(8, slot, name,
    each([rest, rest, C.blanco, rest, rest], dimRest, {pan, tilt}), notes, 1);
  const spots = [
    spot(1, 'Solista centro', 128, 150, 'La móvil en blanco al centro; el resto en Azul Bach bajo. Para un solo o un discurso.'),
    spot(2, 'Solista izquierda', 100, 120, 'Ilumina el lado izquierdo del escenario.'),
    spot(3, 'Solista derecha', 160, 170, 'Ilumina el lado derecho del escenario.'),
    spot(4, 'Al público', 128, 230, 'La móvil apunta hacia el público (tilt alto). Úsalo para saludos o aplausos.'),
    spot(5, 'Batería / fondo', 128, 90, 'Apunta al fondo del escenario.'),
    spot(6, 'Solista magenta', 128, 150, 'Igual que solista centro, ambiente Magenta Brahms.', C.magenta),
    add(8, 7, 'Solo la móvil', each([C.negro, C.negro, C.blanco, C.negro, C.negro], {0: 0, 1: 0, 3: 0, 4: 0}, {pan: 128, tilt: 150}),
      'Todo apagado excepto la móvil: máximo dramatismo.', 1),
    add(8, 8, 'Móvil estrobo', each([C.bach, C.bach, C.blanco, C.bach, C.bach], dimRest, {pan: 128, tilt: 150, strobe: [2], strobeLevel: 230}),
      'La móvil destella en blanco al centro.', 0)
  ];
  // Banco 9 · Ambientes de color.
  const mood = (slot, name, colors, notes, dims = {}) => add(9, slot, name, each(colors, dims, {tilt: 140}), notes, 2);
  const moods = [
    mood(1, 'Musicala total', [C.magenta, C.violeta, C.cian, C.vivaldi, C.magenta], 'Los 4 colores primarios de la marca a la vez.'),
    mood(2, 'Atardecer', [C.naranja, C.magenta, C.amarillo, C.naranja, C.magenta], 'Cálido: canciones alegres o acústicas.'),
    mood(3, 'Océano', [C.cian, C.turquesa, C.bach, C.turquesa, C.cian], 'Frío y tranquilo.', {0: 160, 1: 160, 3: 160, 4: 160}),
    mood(4, 'Fuego', [C.rojo, C.naranja, C.amarillo, C.rojo, C.naranja], 'Rojos y naranjas: canciones intensas.'),
    mood(5, 'Bosque', [C.verde, C.turquesa, C.amarillo, C.verde, C.turquesa], 'Verdes: naturaleza, infantil.'),
    mood(6, 'Noche Bach', [C.bach, C.bach, C.vivaldi, C.bach, C.bach], 'Muy oscuro en Azul Bach: transiciones.', {0: 60, 1: 60, 2: 40, 3: 60, 4: 60}),
    mood(7, 'Contraste', [C.magenta, C.magenta, C.blanco, C.cian, C.cian], 'Un árbol magenta y el otro azul: contraste clásico.'),
    mood(8, 'Calidez blanca', [C.blanco, C.amarillo, C.blanco, C.blanco, C.amarillo], 'Luz cálida para ver bien a los músicos.')
  ];
  // Banco 10 · Ping-pong: material para que practiques armar tu propio chase.
  const pingpong = [
    each([C.magenta, C.magenta, C.blanco, C.negro, C.negro], {3: 0, 4: 0}, {pan: 90, tilt: 150}),
    each([C.negro, C.negro, C.blanco, C.cian, C.cian], {0: 0, 1: 0}, {pan: 166, tilt: 150}),
    each([C.violeta, C.negro, C.violeta, C.negro, C.violeta], {1: 0, 3: 0}, {pan: 128, tilt: 200}),
    each([C.negro, C.vivaldi, C.vivaldi, C.vivaldi, C.negro], {0: 0, 4: 0}, {pan: 128, tilt: 100})
  ].map((values, i) => add(10, i + 1, `Ping-pong ${i + 1}`, values,
    'Ejercicio: arma tú un chase con estas 4 escenas (ver Guía DMX-384B).', 0));

  rig.scenes = scenes;
  rig.active = fixed[0];
  rig.values = copy(scenes.find(s => s.id === fixed[0]).values);
  rig.consoleChases = [lowIds, highIds, raveIds, raveIds.filter((_, i) => i % 4 !== 3), breathe, waveIds];
  rig.bankNames = {1: 'Momento bajo', 2: 'Mucha luz', 3: 'Rave A', 4: 'Rave B', 5: 'Looks fijos',
    6: 'Respiración', 7: 'Ola Musicala', 8: 'Móvil protagonista', 9: 'Ambientes', 10: 'Ping-pong'};
  rig.consoleChaseNames = ['Momento bajo', 'Mucha luz', 'Rave (momento loco)', 'Rave sin estrobo', 'Respiración', 'Ola Musicala'];
  rig.consoleChaseTips = ['SPEED 4–6 s · FADE 3 s', 'SPEED 2 s · FADE 1 s', 'SPEED 0.3–0.6 s · FADE 0 (o TAP SYNC)',
    'SPEED 0.4 s · FADE 0', 'SPEED 2 s · FADE 2 s', 'SPEED 1 s · FADE 1 s'];
  void spots; void moods; void pingpong;
  return rig;
}

function syncLiveOutput() {
  if (!liveEngine || currentTab !== 'live') return;
  const project = P();
  const view = liveEngine.view();
  const scans = new Set(view.scans);
  const selectedIds = new Set(project.fixtures.filter(fixture =>
    view.enabled && fixture.universe === 1 && scans.has(deskScan(fixture)) && fixture.channels.length <= 16
  ).map(fixture => fixture.id));
  view.bankName = project.bankNames?.[view.bank] || '';
  liveSurface.update(view);
  liveStageView.update(project, {selected: selectedIds, blackout: view.blackout});
  const scene = project.scenes.find(item => item.id === project.active);
  $('liveSceneName').textContent = scene
    ? scene.name + (project.dirty ? ' · en edición' : '')
    : 'Escena en edición';
  $('blackout').classList.toggle('active', view.blackout);
  $('blackout').textContent = view.blackout ? 'Quitar blackout' : 'Blackout visual';
}

function renderLive() {
  if (!liveEngine || currentTab !== 'live') return;
  if (liveProjectId !== P().id) {
    liveProjectId = P().id;
    liveEngine.reset();
  }
  const fixtures = P().fixtures;
  const assigned = isDeskProject() ? fixtures.filter(f => !deskIssue(f)).length : 0;
  $('liveProjectLabel').textContent = P().name + ' · ' + fixtures.length + (fixtures.length === 1 ? ' luminaria' : ' luminarias') + ' · DMX simulado';
  $('liveSetup').hidden = isDeskProject() && assigned > 0 && assigned === fixtures.length;
  $('liveSetupText').textContent = !isDeskProject()
    ? 'Activa la DMX-384B para este montaje o prueba la mesa con un escenario preparado.'
    : fixtures.length ? `Hay ${fixtures.length - assigned} luminarias pendientes de asignar a un SCAN.`
    : 'Añade tu primera luminaria o abre la práctica con ocho luces.';
  $('liveEnable').hidden = isDeskProject();
  $('livePatch').hidden = !isDeskProject() || !fixtures.length;
  $('liveAdd').hidden = !isDeskProject() || fixtures.length > 0;
  $('liveAssistant').disabled = !isDeskProject() || !fixtures.length;
  syncLiveOutput();
}

function leaveLive() {
  if (liveEngine && currentTab === 'live') liveEngine.stop();
}

function openLiveAssistant() {
  if (currentTab !== 'live') switchTab('live');
  if ($('liveAssistant').disabled) {
    toast('Activa la consola y añade luminarias para usar el asistente.');
    return;
  }
  liveEngine.stop();
  renderDesk();
  $('liveAssistantDialog').showModal();
  $('deskPrompt').focus();
}

function initLive() {
  $('fxType').addEventListener('change', updateMotionVisibility);
  liveEngine = createConsoleEngine(change => {
    if (change?.persist) save();
    syncLiveOutput();
  });
  liveStageView = createLiveStage($('liveStage'), id => {
    const fixture = F(id);
    if (!fixture) return;
    const issue = deskIssue(fixture);
    if (issue || !isDeskProject()) {
      toast(issue || 'Activa la DMX-384B para controlar este equipo.');
      return;
    }
    liveEngine.action('scan', deskScan(fixture));
  });
  liveSurface = createConsoleSurface($('liveSurface'), (type, value) => liveEngine.action(type, value));
  $('liveHelp').onclick = () => {
    const help = $('liveCoach');
    help.hidden = !help.hidden;
    $('liveHelp').setAttribute('aria-expanded', String(!help.hidden));
  };
  $('livePractice').onclick = () => $('deskDemo').click();
  $('liveEnable').onclick = () => {
    P().console = deskModel;
    liveProjectId = null;
    renderAll();
  };
  $('livePatch').onclick = () => switchTab('patch');
  $('liveEditPlot').onclick = () => switchTab('plot');
  $('liveAdd').onclick = () => openFixture();
  $('liveAssistant').onclick = $('deskOpenAssistant').onclick = openLiveAssistant;
  $('liveGuide').onclick = () => {
    switchTab('desk');
    $('deskScene').value = P().dirty ? '' : (P().active || '');
    selectDeskMemory();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leaveLive();
  });
  window.addEventListener('pagehide', leaveLive);
}
