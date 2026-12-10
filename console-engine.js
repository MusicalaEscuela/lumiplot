'use strict';

function createConsoleEngine(onChange) {
  let projectId, page, bank, chase, program, recording, auto, speed, fade, message;
  let scans, chosenStepId, playbackIds, playbackStep, stepStart, transition;
  let music, displayMode, lastTap, bankCopy;
  let frame = null;
  let patchKey = '', patched = [];

  function notify(options = {}) {
    onChange({persist: false, values: false, structure: false, ...options});
  }

  function fixtures() {
    const project = P();
    const signature = JSON.stringify(project.fixtures.map(f => [f.id, f.address, f.universe, f.channels.length]));
    if (signature !== patchKey) {
      patchKey = signature;
      patched = project.fixtures.filter(f => !deskIssue(f));
    }
    return patched;
  }

  function cancelPlayback() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    transition = null;
    auto = false;
    music = false;
    lastTap = null;
    playbackStep = -1;
    playbackIds = [];
  }

  function reset() {
    cancelPlayback();
    projectId = P().id;
    patchKey = '';
    const first = fixtures()[0];
    scans = new Set(first ? [deskScan(first)] : []);
    page = first && deskScan(first) > 12 ? 12 : 0;
    const active = P().scenes.find(s => s.id === P().active);
    bank = Number(active && deskMemory(active).split(' ')[1]) || 1;
    chase = null;
    chosenStepId = null;
    bankCopy = null;
    displayMode = 'dmx';
    program = false;
    recording = false;
    speed = 2;
    fade = 0;
    message = first ? 'Mueve un fader para probar la luz seleccionada.' : 'Configura el patch para seleccionar un SCAN.';
  }

  function ensureProject() {
    if (P().id !== projectId) reset();
  }

  function bankSlots() {
    const slots = Array(8).fill(null);
    for (const scene of P().scenes) {
      const memory = deskMemory(scene).split(' ');
      if (Number(memory[1]) === bank) slots[Number(memory[4]) - 1] ??= scene;
    }
    return slots;
  }

  function chaseSteps(number) {
    const ids = P().consoleChases?.[number - 1];
    if (!Array.isArray(ids)) return [];
    const scenes = new Set(P().scenes.map(s => s.id));
    return ids.filter(id => scenes.has(id)).slice(0, 240);
  }

  function saveSteps(steps) {
    if (!Array.isArray(P().consoleChases)) P().consoleChases = Array.from({length: 6}, () => []);
    P().consoleChases[chase - 1] = steps;
    notify({persist: true, structure: true});
  }

  function selectedFixtures() {
    return fixtures().filter(f => scans.has(deskScan(f)));
  }

  function view() {
    ensureProject();
    const slots = bankSlots();
    const activeIndex = slots.findIndex(s => s && s.id === P().active);
    const controlled = selectedFixtures();
    const channels = Array.from({length: 16}, (_, index) => {
      const mapped = controlled.filter(f => index < f.channels.length);
      if (!mapped.length) return {name: 'Sin asignar', value: 0, disabled: true, mixed: false};
      const names = [...new Set(mapped.map(f => f.channels[index]))];
      const levels = mapped.map(f => clamp(P().values[f.id]?.[index]));
      return {name: names.join(' / '), value: levels[0], mixed: levels.some(level => level !== levels[0]), disabled: false};
    });
    return {
      enabled: isDeskProject(), page, bank, chase, program, recording, auto, music, displayMode, speed, fade, message,
      scans: controlled.map(deskScan), availableScans: fixtures().map(deskScan),
      blackout: black, channels,
      scene: activeIndex < 0 || (P().dirty && !transition) ? null : activeIndex + 1,
      savedScenes: slots.flatMap((s, i) => s ? [i + 1] : []),
      savedChases: deskNumbers(6).filter(number => chaseSteps(number).length),
      steps: chase ? chaseSteps(chase).length : 0, step: auto || music ? playbackStep + 1 : 0
    };
  }

  function runFrame() {
    if (frame === null && (transition || auto)) frame = requestAnimationFrame(tick);
  }

  function snapshot(source) {
    return Object.fromEntries(P().fixtures.map(f => [f.id, values(f, source)]));
  }

  function beginScene(scene, now, duration) {
    const target = snapshot(scene.values);
    P().active = scene.id;
    if (duration <= 0) {
      transition = null;
      P().values = target;
      P().dirty = false;
    } else {
      transition = {start: now, duration, from: snapshot(P().values), to: target};
      P().dirty = true;
    }
  }

  function nextStep(now) {
    playbackStep = (playbackStep + 1) % playbackIds.length;
    const scene = P().scenes.find(s => s.id === playbackIds[playbackStep]);
    if (!scene) {
      cancelPlayback();
      message = 'La secuencia cambió. Vuelve a pulsar AUTO para reproducirla.';
      return;
    }
    stepStart = now;
    const memory = deskMemory(scene);
    if (memory) bank = Number(memory.split(' ')[1]);
    message = `${chase ? 'Chase ' + chase : 'Banco ' + bank} · paso ${playbackStep + 1}/${playbackIds.length} · ${scene.name}`;
    if (music) message += ' · marca el siguiente golpe';
    beginScene(scene, now, (auto ? Math.min(speed, fade) : fade) * 1000);
  }

  function tick(now) {
    frame = null;
    if (P().id !== projectId) {
      reset();
      return;
    }
    let changed = false, completed = false;
    if (transition) {
      const t = Math.min(1, (now - transition.start) / transition.duration);
      if (t >= 1) {
        P().values = transition.to;
        P().dirty = false;
        transition = null;
        completed = true;
      } else {
        for (const [id, end] of Object.entries(transition.to)) {
          const start = transition.from[id];
          P().values[id] = end.map((value, i) => Math.round(start[i] + (value - start[i]) * Math.max(0, t)));
        }
      }
      changed = true;
    }
    if (auto && now - stepStart >= speed * 1000) {
      nextStep(now);
      changed = true;
    }
    if (changed) notify({values: true, persist: completed && !auto});
    runFrame();
  }

  function stop() {
    if (!auto && !music && !transition) return;
    cancelPlayback();
    message = 'Reproducción detenida.';
    notify({persist: true, values: true});
  }

  function faderMove(control) {
    const index = control?.index;
    if (!Number.isInteger(index) || index < 0 || index > 15 || !Number.isFinite(Number(control.value))) return;
    const targets = selectedFixtures().filter(f => index < f.channels.length);
    if (!targets.length) return;
    cancelPlayback();
    const level = clamp(control.value);
    for (const fixture of targets) {
      const levels = values(fixture);
      levels[index] = level;
      P().values[fixture.id] = levels;
    }
    chosenStepId = null;
    if (bankCopy) recording = false;
    bankCopy = null;
    P().dirty = true;
    message = `Fader ${index + 1} · DMX ${level} · ${targets.map(f => f.name).join(', ')}`;
    notify({persist: true, values: true});
  }

  function storeScene(number, existing) {
    const destination = `Banco ${bank} · Escena ${number}`;
    if (existing && !confirm(`¿Reemplazar los valores guardados de «${existing.name}» en ${destination}?`)) {
      recording = false;
      message = 'Grabación cancelada.';
      notify();
      return;
    }
    const scene = existing ?? {id: uid(), name: destination, bank: destination, fade, hold: 0, notes: ''};
    scene.values = snapshot(P().values);
    if (!existing) P().scenes.push(scene);
    P().active = scene.id;
    P().dirty = false;
    recording = false;
    message = `${destination} guardada. Pulsa PROGRAM para salir o prepara otra escena.`;
    notify({persist: true, structure: true, values: true});
  }

  function pressScene(number) {
    if (!Number.isInteger(number) || number < 1 || number > 8) return;
    const scene = bankSlots()[number - 1];
    if (bankCopy) {
      recording = false;
      bankCopy = null;
    }
    if (program && recording && !chase) {
      storeScene(number, scene);
      return;
    }
    if (!scene) {
      chosenStepId = null;
      message = `Banco ${bank} · escena ${number} libre. Para grabarla, usa PROGRAM y MIDI/ADD.`;
      notify();
      return;
    }
    cancelPlayback();
    chosenStepId = scene.id;
    beginScene(scene, performance.now(), program ? 0 : fade * 1000);
    message = program && chase ? `${scene.name} · pulsa MIDI/ADD para añadirla al chase ${chase}.` : `Escena · ${scene.name}`;
    notify({values: true, persist: !transition});
    runFrame();
  }

  function record() {
    if (!program) {
      message = 'Pulsa PROGRAM para entrar en programación.';
    } else if (!chase) {
      recording = !recording;
      message = recording ? 'Elige el banco y pulsa SCENE 1–8 para guardar.' : 'Grabación cancelada.';
    } else {
      const steps = chaseSteps(chase);
      if (bankCopy) {
        const addition = bankCopy;
        bankCopy = null;
        recording = false;
        chosenStepId = null;
        if (steps.length + addition.length <= 240) {
          message = `Banco ${bank} añadido al chase ${chase} · ${steps.length + addition.length} pasos guardados.`;
          saveSteps([...steps, ...addition]);
          return;
        }
        message = 'El banco completo excedería los 240 pasos del chase.';
        notify();
        return;
      }
      const scene = P().scenes.find(s => s.id === chosenStepId);
      if (scene && steps.length < 240) {
        steps.push(scene.id);
        chosenStepId = null;
        message = `Chase ${chase} · paso ${steps.length} guardado. Elige la siguiente escena o sal con PROGRAM.`;
        saveSteps(steps);
        return;
      }
      message = steps.length >= 240 ? 'El chase ya tiene 240 pasos.' : 'Elige una escena guardada y pulsa MIDI/ADD.';
    }
    notify();
  }

  function togglePlayback(byBeat) {
    if (program) {
      if (byBeat && chase) {
        bankCopy = bankCopy ? null : bankSlots().filter(Boolean).map(s => s.id);
        recording = Boolean(bankCopy?.length);
        if (recording) message = `Copiar ${bankCopy.length} escenas del banco ${bank} al final del chase ${chase}. Confirma con MIDI/ADD.`;
        else {
          message = bankCopy ? 'Este banco está vacío.' : 'Copia de banco cancelada.';
          bankCopy = null;
        }
      } else {
        message = byBeat ? 'Elige un CHASE para copiar el banco o sal de PROGRAM para ensayar al pulso.' : 'Pulsa PROGRAM para salir y luego AUTO para reproducir.';
      }
      notify();
      return;
    }
    if (byBeat ? music : auto) {
      stop();
      return;
    }
    const ids = chase ? chaseSteps(chase) : bankSlots().filter(Boolean).map(s => s.id);
    if (!ids.length) {
      message = chase ? 'Chase vacío. Entra en PROGRAM y añade escenas con MIDI/ADD.' : 'Graba una escena en este banco para reproducirla.';
      notify();
      return;
    }
    cancelPlayback();
    playbackIds = ids;
    auto = !byBeat;
    music = byBeat;
    nextStep(performance.now());
    notify({values: true, persist: music && !transition});
    runFrame();
  }

  function tap() {
    if (!auto) {
      displayMode = displayMode === 'dmx' ? 'percent' : 'dmx';
      message = displayMode === 'percent' ? 'Visor de canales en porcentaje.' : 'Visor de canales en valores DMX.';
    } else {
      const now = performance.now();
      const interval = lastTap === null ? null : (now - lastTap) / 1000;
      if (interval !== null && interval >= 0.2 && interval <= 20) {
        speed = Math.round(interval * 100) / 100;
        stepStart = now;
        message = `TAP SYNC · ${speed} s entre pasos.`;
      } else {
        message = 'TAP SYNC · pulsa de nuevo tras 0,2 a 20 segundos para fijar el intervalo.';
      }
      lastTap = now;
    }
    notify();
  }

  function action(type, value) {
    ensureProject();
    if (!isDeskProject()) return;
    switch (type) {
      case 'fader': return faderMove(value);
      case 'scene': return pressScene(value);
      case 'record': return record();
      case 'auto': return togglePlayback(false);
      case 'music': return togglePlayback(true);
      case 'tap': return tap();
      case 'beat':
        if (!music) return;
        nextStep(performance.now());
        notify({values: true, persist: !transition});
        runFrame();
        return;
      case 'scan': {
        if (!fixtures().some(f => deskScan(f) === value)) return;
        page = value > 12 ? 12 : 0;
        if (scans.has(value)) scans.delete(value);
        else scans.add(value);
        message = scans.size ? `SCAN · ${[...scans].sort((a,b) => a-b).join(', ')}` : 'Elige uno o varios SCAN para mover sus faders.';
        break;
      }
      case 'page':
        page = value === 12 ? 12 : 0;
        break;
      case 'bank':
        if (value !== -1 && value !== 1) return;
        stop();
        bank = clamp(bank + value, 1, 30);
        chosenStepId = null;
        if (bankCopy) recording = false;
        bankCopy = null;
        message = recording ? `Banco ${bank}. Pulsa una SCENE para guardar.` : `Banco ${bank} · elige una escena.`;
        break;
      case 'blackout':
        black = !black;
        message = black ? 'BLACKOUT activo. Pulsa otra vez para recuperar la luz.' : 'Salida de luz restablecida.';
        notify({values: true});
        return;
      case 'program':
        stop();
        program = !program;
        recording = false;
        bankCopy = null;
        chosenStepId = null;
        if (program) chase = null;
        message = program ? 'PROGRAM activo. Ajusta los faders y pulsa MIDI/ADD o elige un chase.' : 'Modo manual.';
        break;
      case 'chase':
        if (!Number.isInteger(value) || value < 1 || value > 6) return;
        stop();
        chase = chase === value ? null : value;
        recording = false;
        bankCopy = null;
        chosenStepId = null;
        if (chase && program) message = `Chase ${chase} · elige una escena y pulsa MIDI/ADD.`;
        else if (chase) message = `Chase ${chase} · ${chaseSteps(chase).length} pasos. Pulsa AUTO para reproducir.`;
        else message = `Banco ${bank} seleccionado.`;
        break;
      case 'undoStep': {
        if (!program || !chase) return;
        const steps = chaseSteps(chase);
        if (!steps.length || !confirm(`¿Quitar el último paso del chase ${chase}?`)) return;
        steps.pop();
        bankCopy = null;
        recording = false;
        message = `Chase ${chase} · ${steps.length} pasos guardados.`;
        saveSteps(steps);
        return;
      }
      case 'speed':
      case 'fade': {
        const seconds = Number(value);
        if (!Number.isFinite(seconds)) return;
        if (type === 'speed') speed = Math.max(0.2, Math.min(20, seconds));
        else fade = Math.max(0, Math.min(20, seconds));
        message = type === 'speed' ? `Intervalo de pasos · ${speed} s` : `Tiempo de transición · ${fade} s`;
        break;
      }
      default: return;
    }
    notify();
  }

  reset();
  return {view, action, reset, stop};
}
