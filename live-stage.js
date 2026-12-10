'use strict';

// Both stage views use the same neutral position (DMX 128) and fine-channel order.
function liveMotionAngles(fixture, source) {
  if (fixture.type !== 'Moving head') return {pan: 0, tilt: 0};
  const levels = source?.[fixture.id] || [];
  const channels = fixture.channels.map(name => channelKind(name).replace(/[\s_-]+/g, ''));
  const calibration = fixture.motion || {};

  function offset(axis, defaultRange, reverse) {
    const coarse = channels.indexOf(axis);
    if (coarse === -1) return 0;
    const fine = channels.findIndex(name => name === axis + 'fine' || name === axis + 'fino');
    const position = clamp(levels[coarse]) + (fine < 0 ? 0 : clamp(levels[fine]) / 256);
    const range = Number(calibration[axis + 'Range']);
    const calibrated = Number.isFinite(range) && range > 0;
    // A calibrated axis has exact endpoints and reaches neutral at 128/0.
    // The generic preview retains its original DMX-to-angle scale.
    const max = fine < 0 ? 255 : 255 + 255 / 256;
    const span = calibrated && position > 128 ? max - 128 : 128;
    const degrees = (position - 128) / span * (calibrated ? range : defaultRange) / 2;
    return reverse ? -degrees : degrees;
  }

  return {
    pan: offset('pan', 360, calibration.invertPan),
    tilt: offset('tilt', 180, calibration.invertTilt)
  };
}

/**
 * Perspective rehearsal view. Fixture x/y are floor-plan percentages. The rig
 * height and the throw of a moving head are illustrative for generic profiles.
 */
function createLiveStage(container, onFixtureClick) {
  container.innerHTML = `
    <div class="live-stage-world" role="group" aria-label="Escenario en vivo">
      <canvas class="live-stage-canvas" aria-hidden="true"></canvas>
      <div class="live-stage-rig"></div>
      <span class="live-stage-blackout" hidden>Blackout</span>
      <p class="live-stage-empty" hidden>Agrega luminarias al plano para empezar el ensayo.</p>
    </div>
    <div class="live-stage-info">
      <span class="live-stage-output"></span>
      <span class="live-stage-selection"></span>
    </div>`;
  const world = container.querySelector('.live-stage-world');
  const canvas = world.querySelector('canvas');
  const context = canvas.getContext('2d');
  const background = document.createElement('canvas');
  const rig = world.querySelector('.live-stage-rig');
  const badge = world.querySelector('.live-stage-blackout');
  const empty = world.querySelector('.live-stage-empty');
  const output = container.querySelector('.live-stage-output');
  const selection = container.querySelector('.live-stage-selection');
  const nodes = new Map();
  let currentProject, currentOptions = {};
  let frame = 0, width = 0, height = 0, pixelRatio = 1;

  // Back of the stage is further from the audience and appears narrower.
  function projectPoint(x, depth, elevation) {
    const perspective = 0.64 + depth * 0.32;
    return {
      x: width * (0.5 + (x - 0.5) * perspective),
      y: height * (0.55 + depth * 0.36 - elevation * perspective)
    };
  }

  function drawScenery(ctx) {
    const wall = ctx.createLinearGradient(0, 0, 0, height);
    wall.addColorStop(0, '#070c13');
    wall.addColorStop(0.45, '#151c29');
    wall.addColorStop(1, '#090d15');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, width, height);

    // The soft folds give the beams a dark, neutral reference surface.
    const fold = width / 45;
    for (let left = 0; left < width; left += fold) {
      const curtain = ctx.createLinearGradient(left, 0, left + fold, 0);
      curtain.addColorStop(0, '#02050a65');
      curtain.addColorStop(0.7, '#27303a11');
      curtain.addColorStop(1, '#02050a65');
      ctx.fillStyle = curtain;
      ctx.fillRect(left, height * 0.12, fold + 1, height * 0.66);
    }

    const floor = ctx.createLinearGradient(0, height * 0.55, 0, height);
    floor.addColorStop(0, '#171f2d');
    floor.addColorStop(1, '#0c131e');
    ctx.beginPath();
    [projectPoint(0, 0, 0), projectPoint(1, 0, 0),
      projectPoint(1, 1, 0), projectPoint(0, 1, 0)].forEach((point, i) =>
      i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.closePath();
    ctx.fillStyle = floor;
    ctx.fill();
    ctx.strokeStyle = '#475468';
    ctx.lineWidth = 1;
    ctx.stroke();

    function line(a, b) {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.beginPath();
    for (let step = 1; step < 12; step++) {
      line(projectPoint(step / 12, 0, 0), projectPoint(step / 12, 1, 0));
    }
    for (let step = 1; step < 8; step++) {
      line(projectPoint(0, step / 8, 0), projectPoint(1, step / 8, 0));
    }
    ctx.strokeStyle = '#adb9ce10';
    ctx.stroke();

    // Suspended truss and the edge of the platform, viewed from the audience.
    const left = width * 0.05, right = width - left;
    const top = height * 0.085, bottom = top + Math.max(5, height * 0.022);
    ctx.beginPath();
    line({x: left, y: top}, {x: right, y: top});
    line({x: left, y: bottom}, {x: right, y: bottom});
    const segments = Math.max(8, Math.round(width / 33));
    for (let i = 0; i < segments; i++) {
      line({x: left + i * (right - left) / segments, y: i % 2 ? bottom : top},
        {x: left + (i + 1) * (right - left) / segments, y: i % 2 ? top : bottom});
    }
    ctx.strokeStyle = '#56637380';
    ctx.stroke();
    ctx.fillStyle = '#050810';
    ctx.fillRect(width * 0.02, height * 0.915, width * 0.96, height * 0.035);
  }

  function resize() {
    const nextWidth = world.clientWidth, nextHeight = world.clientHeight;
    const nextRatio = Math.min(window.devicePixelRatio || 1, 2);
    if (!nextWidth || !nextHeight) return false;
    if (nextWidth !== width || nextHeight !== height || nextRatio !== pixelRatio) {
      width = nextWidth;
      height = nextHeight;
      pixelRatio = nextRatio;
      for (const layer of [canvas, background]) {
        layer.width = Math.round(width * pixelRatio);
        layer.height = Math.round(height * pixelRatio);
      }
      if (context) {
        const ctx = background.getContext('2d');
        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        drawScenery(ctx);
      }
    }
    return true;
  }

  function fixtureState(fixture, source, blackout) {
    const levels = values(fixture, source);
    const channels = {};
    fixture.channels.forEach((channel, i) => { channels[channelKind(channel)] = levels[i]; });
    const hasColor = ['r', 'g', 'b', 'w'].some(kind => kind in channels);
    // Canal combinado (p. ej. LM70): 0–7 apagado, 8–134 dimmer, 135–239 estrobo, 240–255 fijo.
    const combo = channels['dimmer/estrobo'] ?? channels['dimmer/strobe'];
    const comboLevel = combo === undefined ? undefined
      : combo < 8 ? 0 : combo < 135 ? (combo - 8) / 126 : 1;
    const master = blackout ? 0 : comboLevel ?? (channels.d ?? 255) / 255;
    const rgb = ['r', 'g', 'b'].map(kind => hasColor
      ? Math.min(255, (channels[kind] || 0) + (channels.w || 0))
      : 255);
    const peak = Math.max(...rgb);
    // Strobe: 0–9 = abierto; 10–255 = destellos de ~1 a 20 por segundo.
    const comboStrobe = combo >= 135 && combo < 240;
    const strobeLevel = comboStrobe ? combo : channels.estrobo ?? channels.strobe ?? channels.shutter ?? 0;
    const flashing = !blackout && (comboStrobe || strobeLevel >= 10) && peak > 0 && master > 0;
    const rate = comboStrobe ? 1 + (combo - 135) / 104 * 19 : 1 + (strobeLevel - 10) / 245 * 19;
    const flashOn = !flashing || (performance.now() / 1000 * rate) % 1 < 0.3;
    const intensity = flashOn ? peak / 255 * master : 0;
    const hue = peak ? rgb.map(component => Math.round(255 * component / peak)) : [0, 0, 0];
    const depth = fixture.y / 100, x = fixture.x / 100;
    const moving = fixture.type === 'Moving head';
    const {pan, tilt} = liveMotionAngles(fixture, source);
    const angle = (fixture.rotation + pan) * Math.PI / 180;
    const throwDepth = moving ? 0.12 + (128 + tilt * 128 / 90) / 255 * 0.7 : 0.44;
    const stageRatio = Math.max(0.1, currentProject.depth / currentProject.width);
    const targetDepth = depth + Math.cos(angle) * throwDepth;
    const targetX = x - Math.sin(angle) * throwDepth * stageRatio;
    return {
      fixture, moving, intensity, hue,
      strobe: strobeLevel > 0,
      flashing,
      origin: projectPoint(x, depth, 0.6),
      target: projectPoint(targetX, targetDepth, 0),
      spread: Math.min(width * 0.11, height * (moving ? 0.096 : 0.18)) * (0.82 + depth * 0.3)
    };
  }

  function drawLight(state) {
    if (!context || !state.intensity) return;
    const {origin, target, spread, intensity, hue} = state;
    const rgba = alpha => `rgba(${hue.join(',')},${alpha * intensity})`;
    const dx = target.x - origin.x, dy = target.y - origin.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / length, ny = dx / length;
    context.save();
    context.globalCompositeOperation = 'lighter';
    // Four nested cones soften the beam edges without a full-frame blur.
    const haze = context.createLinearGradient(origin.x, origin.y, target.x, target.y);
    haze.addColorStop(0, rgba(0.17));
    haze.addColorStop(0.55, rgba(0.075));
    haze.addColorStop(1, rgba(0.012));
    context.fillStyle = haze;
    for (const fraction of [1, 0.91, 0.79, 0.62]) {
      const half = spread * fraction, aperture = 2.6 * fraction;
      context.beginPath();
      context.moveTo(origin.x + nx * aperture, origin.y + ny * aperture);
      context.lineTo(target.x + nx * half, target.y + ny * half);
      context.lineTo(target.x - nx * half, target.y - ny * half);
      context.lineTo(origin.x - nx * aperture, origin.y - ny * aperture);
      context.fill();
    }
    context.translate(target.x, target.y);
    context.scale(spread * 1.55, spread * 0.4);
    const pool = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    pool.addColorStop(0, rgba(0.8));
    pool.addColorStop(0.37, rgba(0.55));
    pool.addColorStop(0.7, rgba(0.17));
    pool.addColorStop(1, rgba(0));
    context.fillStyle = pool;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  }

  function updateNode(state, active) {
    const {fixture, origin, intensity, hue, moving, strobe} = state;
    let node = nodes.get(fixture.id);
    if (!node) {
      node = document.createElement('button');
      node.type = 'button';
      node.className = 'live-stage-fixture';
      node.innerHTML = '<span class="live-stage-body"><i></i></span><span class="live-stage-tag"></span>';
      node.addEventListener('click', event => onFixtureClick?.(fixture.id, event));
      nodes.set(fixture.id, node);
      rig.append(node);
    }
    const scan = 1 + (fixture.address - 1) / 16;
    const code = 'A' + String(fixture.address).padStart(3, '0');
    const label = (fixture.universe === 1 && Number.isInteger(scan) && scan <= 24 ? 'SCAN ' + scan + ' · ' : '') + code;
    node.lastChild.textContent = label;
    node.dataset.type = moving ? 'moving' : fixture.type === 'Barra LED' ? 'bar' : 'par';
    node.style.left = (origin.x / width * 100) + '%';
    node.style.top = (origin.y / height * 100) + '%';
    node.style.setProperty('--lens', intensity ? `rgb(${hue.map(c => Math.round(c * intensity)).join(',')})` : '#394457');
    node.style.setProperty('--halo', `rgba(${hue.join(',')},${intensity * 0.85})`);
    node.setAttribute('aria-pressed', String(active));
    node.title = `${fixture.name} · ${label}${strobe ? ' · canal de estrobo activo' : ''}`;
    node.setAttribute('aria-label', node.title);
  }

  function draw() {
    frame = 0;
    if (!currentProject || !resize()) return;
    const selected = currentOptions.selected instanceof Set
      ? currentOptions.selected : new Set(currentOptions.selected);
    const source = currentOptions.values || currentProject.values;
    const states = currentProject.fixtures.map(f => fixtureState(f, source, currentOptions.blackout));
    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.drawImage(background, 0, 0);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }
    states.forEach(state => {
      drawLight(state);
      updateNode(state, selected.has(state.fixture.id));
    });
    const ids = new Set(states.map(state => state.fixture.id));
    for (const [id, node] of nodes) {
      if (!ids.has(id)) {
        node.remove();
        nodes.delete(id);
      }
    }
    empty.hidden = states.length > 0;
    badge.hidden = !currentOptions.blackout;
    const lit = states.filter(state => state.intensity > 0).length;
    output.textContent = `${lit} de ${states.length} luces encendidas`;
    const fixtures = states.filter(s => selected.has(s.fixture.id));
    let selectedLabel = 'Selecciona una luz en el escenario';
    if (fixtures.length === 1) selectedLabel = fixtures[0].fixture.name;
    if (fixtures.length > 1) selectedLabel = `${fixtures.length} luces seleccionadas`;
    if (fixtures.some(s => s.strobe)) selectedLabel += ' · canal de estrobo activo';
    selection.textContent = selectedLabel;
    // Keep animating while any light strobes.
    if (states.some(s => s.flashing)) scheduleDraw();
  }

  function scheduleDraw() {
    if (!frame) frame = window.requestAnimationFrame(draw);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(scheduleDraw).observe(world);
  else window.addEventListener('resize', scheduleDraw);
  return {
    update(project, options = {}) {
      currentProject = project;
      currentOptions = options;
      scheduleDraw();
    }
  };
}
