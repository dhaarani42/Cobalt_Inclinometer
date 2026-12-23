(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = 1280;
  const H = 720;
  const TAU = Math.PI * 2;
  const COLORS = {
    bg: '#07131d', panel: '#0b1c27', panel2: '#102633', line: '#28434f',
    cyan: '#67e7e3', blue: '#378fff', pale: '#d9edf0', muted: '#8da6ae',
    amber: '#ffb45f', red: '#ff6973', green: '#77e6bd', dark: '#040a10'
  };
  const LEVELS = [
    {
      name: 'THE DEEP MINE', subtitle: 'TRAINING RUN // LOWER SHAFT 04',
      description: 'A steady haul through a manageable descent. Learn to trim the load before the route leans.',
      duration: 55, limit: 29, weight: '4.2 T', nodes: [0.55, 0.45],
      slopes: [[0, 0], [.18, 19], [.37, -17], [.59, 31], [.79, -24], [1, 2]],
      noTremors: true, empInterval: 0
    },
    {
      name: 'THE ORE STORM', subtitle: 'LIVE HAUL // MAGNETIC BELT 09',
      description: 'A steep switchback carrying dense cobalt ore. Tremors push the load; EMP pulses lock your last-used node.',
      duration: 67, limit: 21, weight: '8.8 T', nodes: [0.37, 0.34, 0.29],
      slopes: [[0, 0], [.13, 15], [.28, -18], [.43, 22], [.59, -23], [.75, 17], [.9, -14], [1, 3]],
      noTremors: false, empInterval: 12
    }
  ];

  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let state = 'title';
  let previousState = 'title';
  let selectedNode = 0;
  let instructionPage = 0;
  let levelIndex = 0;
  let run = null;
  let soundOn = true;
  let audioContext = null;
  let lastTime = performance.now();
  let hitAreas = [];
  let pointer = { x: -100, y: -100 };
  let toast = '';
  let toastUntil = 0;
  let unlocked = false;
  try { unlocked = localStorage.getItem('graveline-protocol-clear') === 'yes'; } catch (_) { /* storage is optional */ }

  function fitCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  function roundRect(x, y, w, h, r, fill, stroke, lineWidth = 1) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lineWidth; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function text(value, x, y, size, color = COLORS.pale, weight = 500, align = 'left', family = 'Manrope, Segoe UI, sans-serif') {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }
  function mono(value, x, y, size = 11, color = COLORS.muted, align = 'left') {
    text(value, x, y, size, color, 400, align, 'DM Mono, Consolas, monospace');
  }
  function wrapText(value, x, y, maxWidth, lineHeight, size = 16, color = COLORS.muted, weight = 400) {
    ctx.font = `${weight} ${size}px Manrope, Segoe UI, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = color;
    const words = value.split(/\s+/);
    let line = '';
    let row = 0;
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        ctx.fillText(line, x, y + row * lineHeight);
        row++;
        line = word;
      } else line = next;
    }
    if (line) ctx.fillText(line, x, y + row * lineHeight);
    return row + 1;
  }
  function addHit(x, y, w, h, action, disabled = false) {
    hitAreas.push({ x, y, w, h, action, disabled });
  }
  function button(label, x, y, w, h, action, options = {}) {
    const disabled = !!options.disabled;
    const hovered = pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h;
    const fill = disabled ? '#101e27' : options.primary ? (hovered ? '#8af5ed' : COLORS.cyan) : (hovered ? '#173744' : '#102631');
    const ink = options.primary && !disabled ? '#06131a' : disabled ? '#566b74' : (options.danger ? COLORS.red : COLORS.pale);
    roundRect(x, y, w, h, 7, fill, disabled ? '#263740' : options.primary ? '#9ef9f1' : (hovered ? '#57b7bf' : '#31515d'));
    if (options.icon) text(options.icon, x + 20, y + h / 2, 14, ink, 700, 'center');
    text(label, x + w / 2 + (options.icon ? 7 : 0), y + h / 2, options.small ? 12 : 14, ink, 800, 'center');
    addHit(x, y, w, h, action, disabled);
  }
  function panel(x, y, w, h, fill = 'rgba(8, 24, 34, .94)') {
    roundRect(x, y, w, h, 10, fill, 'rgba(104, 180, 190, .25)');
  }
  function soundToggle(x, y, w = 104) {
    button(soundOn ? 'SOUND  ON' : 'SOUND  OFF', x, y, w, 36, toggleSound, { small: true });
  }
  function playTone(frequency = 500, length = .045, type = 'sine') {
    if (!soundOn) return;
    try {
      audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === 'suspended') audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.045, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + length);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + length);
    } catch (error) {
      console.warn('Audio could not be started:', error);
    }
  }
  function toggleSound() {
    soundOn = !soundOn;
    if (soundOn) playTone(640, .06);
  }
  function notify(message) {
    toast = message;
    toastUntil = performance.now() + 1900;
  }

  function drawBackdrop(time) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#08131e');
    grad.addColorStop(.48, '#0b1b26');
    grad.addColorStop(1, '#071018');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = .42;
    const haze = ctx.createRadialGradient(710, 365, 30, 710, 365, 600);
    haze.addColorStop(0, 'rgba(27, 104, 132, .3)');
    haze.addColorStop(1, 'rgba(7, 14, 22, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // The ceiling silhouette and rock seams give the chamber depth without external art.
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, 175);
    ctx.lineTo(1100, 158);
    ctx.lineTo(1008, 174);
    ctx.lineTo(887, 149);
    ctx.lineTo(735, 168);
    ctx.lineTo(610, 137);
    ctx.lineTo(485, 163);
    ctx.lineTo(344, 142);
    ctx.lineTo(220, 166);
    ctx.lineTo(94, 143);
    ctx.lineTo(0, 168);
    ctx.closePath();
    const rock = ctx.createLinearGradient(0, 0, 0, 180);
    rock.addColorStop(0, '#111e28');
    rock.addColorStop(1, '#0a1821');
    ctx.fillStyle = rock;
    ctx.fill();
    ctx.strokeStyle = 'rgba(89, 117, 126, .19)';
    ctx.lineWidth = 1;
    [[55, 45, 126, 91], [315, 37, 279, 104], [565, 29, 611, 103], [915, 34, 868, 101], [1130, 36, 1161, 93]].forEach(([x1, y1, x2, y2]) => {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    });

    drawCrystalCluster(113, 405, .95, time);
    drawCrystalCluster(1090, 457, 1.18, time + 2);
    drawCrystalCluster(983, 239, .62, time + 1);
    drawMachinery();
    drawFloor();
  }
  function drawCrystalCluster(x, y, scale, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = .79 + Math.sin(time * 2) * .05;
    const glow = ctx.createRadialGradient(0, -9, 1, 0, -9, 74);
    glow.addColorStop(0, 'rgba(57, 169, 255, .2)');
    glow.addColorStop(1, 'rgba(57, 169, 255, 0)');
    ctx.fillStyle = glow; ctx.fillRect(-78, -85, 156, 150);
    const shapes = [[-35, 3, 18, 43], [-15, -12, 19, 63], [10, 0, 20, 48], [31, 13, 14, 35]];
    shapes.forEach(([cx, cy, width, height], i) => {
      ctx.beginPath();
      ctx.moveTo(cx - width / 2, cy + height / 2);
      ctx.lineTo(cx - width * .3, cy - height * .33);
      ctx.lineTo(cx, cy - height / 2);
      ctx.lineTo(cx + width * .45, cy - height * .18);
      ctx.lineTo(cx + width / 2, cy + height / 2);
      ctx.closePath();
      const crystal = ctx.createLinearGradient(cx, cy - height / 2, cx, cy + height / 2);
      crystal.addColorStop(0, i % 2 ? '#a0f3ff' : '#75cfff');
      crystal.addColorStop(.4, i % 2 ? '#3889e9' : '#2767ca');
      crystal.addColorStop(1, '#142d66');
      ctx.fillStyle = crystal; ctx.fill();
      ctx.strokeStyle = 'rgba(144, 226, 255, .47)'; ctx.lineWidth = 1; ctx.stroke();
    });
    ctx.restore();
  }
  function drawMachinery() {
    ctx.fillStyle = '#101e27';
    ctx.fillRect(0, 182, 30, 300);
    ctx.fillRect(1248, 185, 32, 292);
    ctx.strokeStyle = '#29414a';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(30, 209); ctx.lineTo(1248, 209); ctx.stroke();
    ctx.lineWidth = 1;
    for (let x = 45; x < W; x += 84) {
      ctx.fillStyle = '#203541'; ctx.fillRect(x, 205, 4, 10);
      ctx.fillStyle = '#142731'; ctx.fillRect(x + 8, 216, 2, 34);
    }
    for (const x of [177, 604, 1052]) {
      ctx.fillStyle = '#162832';
      ctx.fillRect(x, 234, 20, 120);
      ctx.fillRect(x - 14, 344, 48, 8);
      ctx.strokeStyle = 'rgba(94, 141, 153, .24)';
      ctx.beginPath(); ctx.moveTo(x + 10, 240); ctx.lineTo(x + 10, 340); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 10, 263, 7, 0, TAU); ctx.stroke();
    }
  }
  function drawFloor() {
    const floor = ctx.createLinearGradient(0, 480, 0, 720);
    floor.addColorStop(0, 'rgba(9, 24, 32, .35)');
    floor.addColorStop(1, '#050c12');
    ctx.fillStyle = floor;
    ctx.beginPath();
    ctx.moveTo(0, 504); ctx.lineTo(1280, 504); ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(45, 77, 88, .25)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 15; i++) {
      const x = ((i * 117 + 31) % 1280);
      ctx.beginPath(); ctx.moveTo(x, 531 + (i % 4) * 12); ctx.lineTo(x + 48 + (i % 3) * 21, 532 + (i % 4) * 12); ctx.stroke();
    }
  }

  function drawLogo(x, y, size = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
    ctx.shadowColor = COLORS.cyan; ctx.shadowBlur = 14;
    ctx.strokeStyle = COLORS.cyan; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 28); ctx.lineTo(21, 6); ctx.lineTo(41, 28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, 28); ctx.lineTo(30, 12); ctx.lineTo(45, 28); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = '#081721'; ctx.fillRect(16, 21, 16, 19);
    ctx.strokeStyle = '#6197a3'; ctx.lineWidth = 1; ctx.strokeRect(16, 21, 16, 19);
    ctx.restore();
  }

  function drawTitle() {
    panel(65, 74, 1150, 572, 'rgba(5, 16, 24, .83)');
    drawLogo(112, 132, 1.15);
    mono('DEEP-EARTH TRANSPORT SYSTEMS  /  FIELD OPERATOR EDITION', 176, 146, 11, COLORS.cyan);
    text('GRAVELINE', 108, 224, 69, '#effbfc', 800, 'left', 'Barlow Condensed, Impact, sans-serif');
    text('THE BALANCE PROTOCOL', 111, 273, 30, COLORS.cyan, 700, 'left', 'Barlow Condensed, Impact, sans-serif');
    ctx.fillStyle = '#3a91a0'; ctx.fillRect(112, 300, 86, 3);
    wrapText('Steer a heavy mineral haul through the deep. Trim the linked balance nodes, read the hanging plumb, and keep your cargo upright.', 112, 326, 462, 24, 16, '#a5bbc2', 500);

    panel(687, 120, 470, 393, 'rgba(11, 27, 38, .76)');
    mono('LIVE SYSTEM // SHAFT 04', 715, 149, 10, '#7ea0ad');
    drawTrackIllustration(719, 180, 405, 200);
    roundRect(714, 397, 410, 1, 1, 'rgba(99, 151, 163, .25)');
    mono('LOAD VECTOR', 718, 424, 10, '#708995');
    text('STABILITY IS A MOVING TARGET.', 718, 451, 16, '#d8edf0', 800);
    text('Read the route. Trim before the tilt.', 718, 476, 13, '#9ab1b8', 500);

    button('START OPERATION', 111, 528, 236, 54, () => { state = 'select'; playTone(460); }, { primary: true });
    button('HOW TO PLAY', 359, 528, 190, 54, () => { instructionPage = 0; state = 'howto'; }, {});
    soundToggle(1032, 548, 123);
    mono('TWO RUNS  /  ONE SAFE HAUL', 112, 610, 10, '#718994');
    mono(unlocked ? 'FIELD RECORD  //  ORE STORM CLEARED' : 'FIELD RECORD  //  TRAINING RUN AVAILABLE', 1155, 610, 10, unlocked ? COLORS.green : '#718994', 'right');
  }
  function drawTrackIllustration(x, y, w, h) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#0a1a25'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(60, 107, 124, .18)'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(0, 26 + i * 37); ctx.lineTo(w, 26 + i * 37); ctx.stroke(); }
    ctx.beginPath();
    ctx.moveTo(12, 117); ctx.lineTo(98, 117); ctx.lineTo(163, 73); ctx.lineTo(221, 73); ctx.lineTo(282, 132); ctx.lineTo(386, 132);
    ctx.strokeStyle = '#314a55'; ctx.lineWidth = 22; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = '#71858a'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = COLORS.cyan; ctx.globalAlpha = .42; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(12, 108); ctx.lineTo(98, 108); ctx.lineTo(163, 64); ctx.lineTo(221, 64); ctx.lineTo(282, 123); ctx.lineTo(386, 123); ctx.stroke();
    ctx.globalAlpha = 1;
    drawMiniCart(114, 104, -0.13);
    drawCrystalCluster(336, 106, .52, performance.now() / 1000);
    ctx.restore();
  }
  function drawMiniCart(x, y, angle) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    roundRect(-27, -23, 55, 9, 2, '#395260', '#91a4a8');
    roundRect(-16, -46, 32, 22, 3, '#234b66', '#58d1e4');
    ctx.fillStyle = '#53baff'; ctx.fillRect(-10, -42, 19, 13);
    ctx.fillStyle = '#07121b';
    ctx.beginPath(); ctx.arc(-15, -9, 5, 0, TAU); ctx.arc(15, -9, 5, 0, TAU); ctx.fill();
    ctx.restore();
  }

  const INSTRUCTIONS = [
    {
      tag: '01 / FIND YOUR LEVEL',
      title: 'TRIM AGAINST THE LEAN',
      body: 'The route tilts the carrier. Your node angles push back. Their combined correction offsets the route slope; the live cargo tilt is the result.',
      tip: 'Select a node, then use A / D or â† / â†’. Watch the plumb bob settle toward vertical.'
    },
    {
      tag: '02 / READ THE SIGNALS',
      title: 'STAY AHEAD OF THE HAUL',
      body: 'A centered stability bar and a plumb bob near vertical mean a safe load. Red zone tilt drains integrity; cross the limit and the cargo overturns.',
      tip: 'Space engages the travel brake: the haul slows and the platform gains damping while you make a correction.'
    },
    {
      tag: '03 / EXPECT INTERFERENCE',
      title: 'THE ORE PUSHES BACK',
      body: 'Magnetic torque can shove a heavy load off balance. EMP bursts lock your most recently adjusted node for 3.6 seconds; switch nodes until the pulse clears.',
      tip: 'EMP LOCKS THE LAST NODE YOU TRIMMED. SWITCH NODES UNTIL THE PULSE CLEARS.'
    }
  ];
  function drawHowTo() {
    panel(120, 71, 1040, 578);
    mono('OPERATOR MANUAL  /  FIELD BRIEFING', 163, 117, 11, COLORS.cyan);
    button('BACK', 1020, 93, 92, 38, () => { state = 'title'; }, { small: true });
    drawTrackIllustration(163, 162, 954, 184);
    const item = INSTRUCTIONS[instructionPage];
    mono(item.tag, 166, 382, 10, '#83a6b1');
    text(item.title, 164, 420, 31, '#e7f3f5', 800, 'left', 'Barlow Condensed, Impact, sans-serif');
    wrapText(item.body, 165, 449, 810, 22, 14, '#aac0c6', 500);
    if (instructionPage === 2) {
      const controls = [
        ['SELECT NODE', ['CLICK', '1', '2', '3']],
        ['TRIM NODE', ['A', 'D', 'LEFT', 'RIGHT']],
        ['FINE TRIM', ['Q', 'E']],
        ['STABILISER', ['SPACE']],
        ['PAUSE / RESUME', ['P', 'ESC']],
        ['RESTART RUN', ['R']]
      ];
      controls.forEach((control, index) => drawControlCard(165 + (index % 3) * 317, 499 + Math.floor(index / 3) * 42, control[0], control[1]));
      roundRect(164, 580, 947, 17, 5, 'rgba(58, 42, 28, .62)', 'rgba(255, 180, 95, .35)');
      mono(item.tip, 177, 588.5, 8, '#f2c48f');
    } else {
      roundRect(164, 518, 947, 63, 8, '#102a35', '#274d59');
      text('FIELD TIP', 184, 540, 10, COLORS.cyan, 800);
      wrapText(item.tip, 273, 532, 810, 18, 12, '#bad0d5', 500);
    }
    for (let i = 0; i < INSTRUCTIONS.length; i++) {
      roundRect(165 + i * 18, 600, 10, 4, 2, i === instructionPage ? COLORS.cyan : '#425b65');
    }
    button(instructionPage > 0 ? 'PREVIOUS' : 'LEVEL SELECT', 164, 615, 154, 40, () => {
      if (instructionPage > 0) instructionPage--; else state = 'select';
    }, { small: true });
    button(instructionPage < INSTRUCTIONS.length - 1 ? 'NEXT BRIEFING' : 'CHOOSE A RUN', 935, 615, 176, 40, () => {
      if (instructionPage < INSTRUCTIONS.length - 1) instructionPage++; else state = 'select';
    }, { primary: instructionPage === INSTRUCTIONS.length - 1, small: true });
  }
  function drawControlCard(x, y, label, keys) {
    roundRect(x, y, 300, 37, 6, '#0d222d', '#294955');
    mono(label, x + 10, y + 18.5, 8, '#93abb2');
    let right = x + 290;
    for (let i = keys.length - 1; i >= 0; i--) {
      const key = keys[i];
      const width = key === 'SPACE' ? 47 : key === 'CLICK' ? 41 : key === 'RIGHT' ? 37 : key === 'LEFT' ? 31 : key === 'ESC' ? 28 : 20;
      right -= width;
      roundRect(right, y + 7, width, 23, 4, '#183642', '#416773');
      text(key, right + width / 2, y + 18.5, 8, '#d8eff0', 800, 'center');
      right -= 4;
    }
  }

  function drawSelect() {
    panel(105, 76, 1070, 565);
    mono('ROUTE ASSIGNMENT  /  SELECT YOUR HAUL', 149, 121, 11, COLORS.cyan);
    button('BACK', 1030, 98, 94, 38, () => { state = 'title'; }, { small: true });
    text('Choose your run.', 148, 174, 37, '#e8f5f6', 800, 'left', 'Barlow Condensed, Impact, sans-serif');
    text('Each route is a complete operation. The second opens after a safe first haul.', 149, 207, 14, '#9cb2ba', 500);
    drawLevelCard(150, 252, LEVELS[0], 0, true);
    drawLevelCard(660, 252, LEVELS[1], 1, unlocked);
    mono('LEVEL 1 IS A TEACHING ROUTE. LEVEL 2 ADDS MAGNETIC TREMORS AND LIVE EMP INTERFERENCE.', 150, 594, 9, '#8299a2');
  }
  function drawLevelCard(x, y, level, index, available) {
    const w = 470, h = 294;
    const hovered = pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h;
    roundRect(x, y, w, h, 9, hovered && available ? '#112b37' : '#0b1d28', available ? (hovered ? '#5fc6cb' : '#294853') : '#263943');
    mono(`RUN 0${index + 1}  /  ${available ? 'READY' : 'LOCKED'}`, x + 24, y + 26, 10, available ? (index ? COLORS.amber : COLORS.cyan) : '#71848a');
    text(level.name, x + 24, y + 63, 25, available ? '#e1eff1' : '#788a90', 800, 'left', 'Barlow Condensed, Impact, sans-serif');
    mono(level.subtitle, x + 24, y + 89, 9, '#8ba5ad');
    drawTrackIllustration(x + 24, y + 112, w - 48, 93);
    wrapText(level.description, x + 24, y + 220, 277, 17, 11, available ? '#aabfc5' : '#74858a', 500);
    button(available ? 'BEGIN RUN' : 'CLEAR RUN 01 FIRST', x + 322, y + 230, 124, 40, () => {
      if (!available) { notify('Complete The Deep Mine to unlock this run.'); return; }
      startLevel(index);
    }, { primary: index === 0 && available, small: true, disabled: !available });
  }

  function slopeAt(level, progress) {
    const points = level.slopes;
    for (let i = 1; i < points.length; i++) {
      if (progress <= points[i][0]) {
        const [x0, y0] = points[i - 1];
        const [x1, y1] = points[i];
        const f = Math.max(0, Math.min(1, (progress - x0) / (x1 - x0)));
        const smooth = f * f * (3 - 2 * f);
        return y0 + (y1 - y0) * smooth;
      }
    }
    return points[points.length - 1][1];
  }
  function routeYAt(progress) {
    const level = LEVELS[levelIndex];
    const steps = Math.max(1, Math.ceil(progress * 80));
    const step = progress / steps;
    let y = 374;
    for (let i = 0; i < steps; i++) {
      const midProgress = (i + .5) * step;
      y += Math.tan(slopeAt(level, midProgress) * Math.PI / 180) * 1100 * step;
    }
    return y;
  }
  function startLevel(index) {
    levelIndex = index;
    selectedNode = 0;
    const level = LEVELS[index];
    run = {
      elapsed: 0, progress: 0, tilt: 0, tiltVelocity: 0, bobAngle: 0, integrity: 100,
      stabilityTime: 0, nodes: level.nodes.map(() => 0), gains: level.nodes.slice(),
      lastAdjusted: -1, lockedNode: -1, lockUntil: 0, nextEmp: level.empInterval,
      lastTremor: 0, stabilizer: false, score: 0, failed: false,
      hintShown: false, pulseFlash: 0
    };
    state = 'playing';
    notify(index === 0 ? 'TRAINING LIVE â€” select a node and trim against the tilt.' : 'ORE STORM LIVE â€” magnetic tremors active.');
    canvas.focus();
  }
  function torqueFromTremor() {
    if (levelIndex === 0) return 0;
    const phase = run.elapsed % 19;
    if (phase > 5) return 0;
    const envelope = Math.sin((phase / 5) * Math.PI);
    const direction = Math.sin(Math.floor(run.elapsed / 19) * 1.7 + .8) >= 0 ? 1 : -1;
    return direction * 7.5 * envelope;
  }
  function update(dt) {
    if (state !== 'playing' || !run) return;
    const level = LEVELS[levelIndex];
    const previousElapsed = run.elapsed;
    run.elapsed += dt;
    run.progress = Math.min(1, run.progress + dt / level.duration * (run.stabilizer ? .43 : 1));

    const routeSlope = slopeAt(level, run.progress);
    const tremor = torqueFromTremor();
    const correction = run.nodes.reduce((sum, angle, index) => sum + angle * run.gains[index], 0);
    const targetTilt = routeSlope + tremor + correction;
    const stiffness = levelIndex === 0 ? 5.3 : 6.3;
    const damping = run.stabilizer ? 6.5 : 3.6;
    const acceleration = (targetTilt - run.tilt) * stiffness - run.tiltVelocity * damping;
    run.tiltVelocity += acceleration * dt;
    run.tilt += run.tiltVelocity * dt;
    const bobAcceleration = (-run.tilt * Math.PI / 180 - run.bobAngle) * 8 - run.bobAngle * 2.5;
    run.bobAngle += bobAcceleration * dt;

    const absTilt = Math.abs(run.tilt);
    if (absTilt < level.limit * .42) run.stabilityTime += dt;
    else if (absTilt > level.limit * .72) run.stabilityTime = Math.max(0, run.stabilityTime - dt * .5);
    if (absTilt > level.limit * .48) {
      const strain = (absTilt - level.limit * .48) / (level.limit * .52);
      run.integrity = Math.max(0, run.integrity - dt * (levelIndex === 0 ? 5.2 : 7.2) * strain);
    } else if (absTilt < level.limit * .3) {
      run.integrity = Math.min(100, run.integrity + dt * .34);
    }
    run.score = Math.floor(run.progress * 1000 + run.integrity * 7 + run.stabilityTime * 2);
    run.pulseFlash = Math.max(0, run.pulseFlash - dt);

    if (level.empInterval && run.elapsed >= run.nextEmp) {
      const locked = run.lastAdjusted >= 0 ? run.lastAdjusted : selectedNode;
      run.lockedNode = locked;
      run.lockUntil = run.elapsed + 3.6;
      run.nextEmp += level.empInterval;
      run.pulseFlash = 1.2;
      playTone(125, .28, 'sawtooth');
      notify(`EMP BURST â€” NODE ${locked + 1} LOCKED FOR 3.6 SECONDS`);
    }
    if (run.lockedNode >= 0 && run.elapsed >= run.lockUntil) {
      run.lockedNode = -1;
      run.lastAdjusted = -1;
      notify('EMP CLEARED â€” ALL NODES RESPONSIVE');
    }
    if (Math.abs(run.tilt) >= level.limit) {
      run.failed = true;
      state = 'gameOver';
      playTone(90, .5, 'triangle');
      return;
    }
    if (run.integrity <= 0) {
      run.failed = true;
      state = 'gameOver';
      playTone(90, .5, 'triangle');
      return;
    }
    if (run.progress >= 1) {
      run.integrity = Math.max(0, run.integrity);
      state = 'levelComplete';
      playTone(740, .16);
      if (levelIndex === 0) {
        unlocked = true;
        try { localStorage.setItem('graveline-protocol-clear', 'yes'); } catch (_) { /* progress remains unlocked for this session */ }
      }
      return;
    }
    if (previousElapsed === 0) run.hintShown = true;
  }

  function adjustNode(nodeIndex, amount) {
    if (state !== 'playing' || !run) return;
    if (run.lockedNode === nodeIndex) {
      notify(`NODE ${nodeIndex + 1} IS EMP-LOCKED â€” ADJUST ANOTHER NODE`);
      playTone(155, .06, 'square');
      return;
    }
    selectedNode = nodeIndex;
    const before = run.nodes[nodeIndex];
    run.nodes[nodeIndex] = Math.max(-28, Math.min(28, before + amount));
    if (run.nodes[nodeIndex] !== before) {
      run.lastAdjusted = nodeIndex;
      playTone(370 + Math.abs(amount) * 6, .025, 'triangle');
    }
  }
  function selectNode(index) {
    if (!run || index < 0 || index >= run.nodes.length) return;
    selectedNode = index;
    if (run.lockedNode === index) notify(`NODE ${index + 1} LOCKED â€” SELECT ANOTHER NODE TO TRIM`);
    else playTone(300, .035);
  }
  function pauseGame() {
    if (state === 'playing') {
      previousState = state;
      state = 'paused';
    } else if (state === 'paused') state = previousState;
  }
  function restartLevel() {
    if (run) startLevel(levelIndex);
  }

  function routeGeometry() {
    return { x: 90 + run.progress * 1100, y: routeYAt(run.progress) };
  }
  function drawRoute() {
    const samples = 31;
    const points = [];
    for (let i = 0; i <= samples; i++) {
      const p = i / samples;
      const point = { x: 90 + p * 1100, y: routeYAt(p) };
      points.push(point);
    }
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y + 32) : ctx.moveTo(point.x, point.y + 32));
    ctx.strokeStyle = 'rgba(0, 0, 0, .33)'; ctx.lineWidth = 30; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y + 21) : ctx.moveTo(point.x, point.y + 21));
    ctx.strokeStyle = '#40515a'; ctx.lineWidth = 17; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y + 15) : ctx.moveTo(point.x, point.y + 15));
    ctx.strokeStyle = '#91a0a0'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y + 40) : ctx.moveTo(point.x, point.y + 40));
    ctx.strokeStyle = '#3c515a'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    points.forEach((point, i) => {
      if (i % 2) return;
      ctx.fillStyle = '#263b43';
      ctx.beginPath(); ctx.ellipse(point.x, point.y + 29, 8, 4, 0, 0, TAU); ctx.fill();
    });
    const goal = points[points.length - 1];
    ctx.fillStyle = 'rgba(103, 231, 227, .17)';
    ctx.beginPath(); ctx.arc(goal.x, goal.y + 7, 38, 0, TAU); ctx.fill();
    ctx.strokeStyle = COLORS.cyan; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(goal.x, goal.y + 7, 24, 0, TAU); ctx.stroke();
    mono('DEPOT', goal.x, goal.y - 22, 9, COLORS.cyan, 'center');
  }
  function drawCart(time) {
    const { x, y } = routeGeometry();
    const shake = (levelIndex === 1 ? Math.abs(torqueFromTremor()) * .32 : 0) * Math.sin(time * 37);
    ctx.save(); ctx.translate(x, y + shake);
    ctx.globalAlpha = .35;
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, 38, 88, 15, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.rotate(run.tilt * Math.PI / 180);
    ctx.fillStyle = '#182932'; ctx.fillRect(-78, 20, 156, 7);
    ctx.fillStyle = '#829298';
    ctx.fillRect(-73, 17, 146, 3);
    for (const wheelX of [-51, 51]) {
      ctx.fillStyle = '#081218'; ctx.beginPath(); ctx.arc(wheelX, 31, 13, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#7a9094'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#53b4c3'; ctx.beginPath(); ctx.arc(wheelX, 31, 3, 0, TAU); ctx.fill();
    }
    roundRect(-68, 0, 136, 19, 3, '#334951', '#96a9a9', 1);
    ctx.fillStyle = '#1b343e'; ctx.fillRect(-60, 4, 120, 9);
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = i % 2 ? '#556b73' : '#172a33';
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-55 + i * 18, 4); ctx.lineTo(-55 + i * 18, 14); ctx.stroke();
    }
    roundRect(-38, -58, 76, 57, 5, '#18374a', '#5b8493', 2);
    ctx.fillStyle = '#234f6c'; ctx.fillRect(-31, -51, 62, 42);
    const oreGlow = ctx.createRadialGradient(0, -35, 1, 0, -35, 43);
    oreGlow.addColorStop(0, 'rgba(76, 182, 255, .53)'); oreGlow.addColorStop(1, 'rgba(45, 107, 195, 0)');
    ctx.fillStyle = oreGlow; ctx.fillRect(-42, -78, 84, 84);
    drawOre(-22, -24, 1);
    drawOre(1, -31, 1.1);
    drawOre(21, -21, .83);
    ctx.fillStyle = '#c5a86f'; ctx.fillRect(-34, -62, 68, 4);
    ctx.fillStyle = '#c2d0ce'; ctx.fillRect(-76, -1, 152, 3);
    ctx.fillStyle = '#d5e9e8'; ctx.beginPath(); ctx.arc(0, 1, 3, 0, TAU); ctx.fill();

    // The bob hangs from the same rotating deck; its spring-damped angle follows cargo tilt.
    ctx.save();
    ctx.rotate(run.bobAngle);
    ctx.strokeStyle = '#e8c98a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, 71); ctx.stroke();
    ctx.fillStyle = '#ffcb65'; ctx.shadowColor = '#ffcb65'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(0, 73, 7, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
    ctx.restore();
  }
  function drawOre(x, y, scale) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(-6, -7); ctx.lineTo(0, -13); ctx.lineTo(8, -5); ctx.lineTo(9, 10); ctx.closePath();
    const grad = ctx.createLinearGradient(0, -13, 0, 10);
    grad.addColorStop(0, '#a1e9ff'); grad.addColorStop(.44, '#408be7'); grad.addColorStop(1, '#1e4386');
    ctx.fillStyle = grad; ctx.fill();
    ctx.restore();
  }

  function drawHud() {
    const level = LEVELS[levelIndex];
    const stability = Math.max(0, 1 - Math.abs(run.tilt) / level.limit);
    panel(28, 20, 1224, 74, 'rgba(6, 17, 25, .91)');
    mono(`RUN 0${levelIndex + 1}  /  ${level.name}`, 51, 43, 10, COLORS.cyan);
    text(`${level.weight} CARGO`, 51, 68, 13, '#dfedef', 800);

    mono('CARGO STABILITY', 391, 42, 9, '#819ba4');
    roundRect(391, 55, 270, 12, 6, '#172c35', '#3b5158');
    roundRect(393, 57, 266 * stability, 8, 4, stability > .45 ? '#43c7c0' : '#eb7371');
    const centerX = 526;
    ctx.strokeStyle = 'rgba(230, 247, 245, .5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(centerX, 52); ctx.lineTo(centerX, 70); ctx.stroke();
    mono(`${run.tilt >= 0 ? '+' : ''}${run.tilt.toFixed(1)}Â°`, 676, 62, 13, Math.abs(run.tilt) > level.limit * .7 ? COLORS.red : COLORS.pale, 'right');

    mono('INTEGRITY', 725, 42, 9, '#819ba4');
    roundRect(725, 55, 128, 12, 6, '#172c35', '#3b5158');
    roundRect(727, 57, 124 * run.integrity / 100, 8, 4, run.integrity > 38 ? COLORS.green : COLORS.red);
    text(`${Math.ceil(run.integrity)}%`, 862, 62, 12, '#d8e8e9', 700);
    mono('DISTANCE', 930, 42, 9, '#819ba4');
    text(`${Math.floor(run.progress * 100)}%`, 930, 66, 16, '#e3f0f1', 800);
    mono('SCORE', 1031, 42, 9, '#819ba4');
    text(String(run.score).padStart(5, '0'), 1031, 66, 16, '#e3f0f1', 800);

    const empText = level.empInterval ? (run.lockedNode >= 0 ? `LOCK ${Math.max(0, run.lockUntil - run.elapsed).toFixed(1)}s` : `EMP ${Math.max(0, run.nextEmp - run.elapsed).toFixed(1)}s`) : 'EMP NONE';
    const empColor = run.lockedNode >= 0 ? COLORS.amber : levelIndex ? '#b5c4b9' : '#78919a';
    mono(empText, 1209, 42, 10, empColor, 'right');

    drawNodePanel();
    drawGameButtons();
    drawBalanceHint();
  }
  function drawNodePanel() {
    const count = run.nodes.length;
    const total = count * 205 + (count - 1) * 12;
    const start = (W - total) / 2;
    for (let i = 0; i < count; i++) {
      const x = start + i * 217;
      const y = 579;
      const locked = run.lockedNode === i;
      const active = selectedNode === i;
      roundRect(x, y, 205, 104, 8, locked ? 'rgba(70, 37, 27, .96)' : active ? '#102c38' : 'rgba(8, 23, 32, .95)', locked ? '#e08d53' : active ? '#59c4c9' : '#2d4853', active ? 2 : 1);
      mono(`BALANCE NODE 0${i + 1}`, x + 14, y + 18, 9, locked ? COLORS.amber : active ? COLORS.cyan : '#8aa2aa');
      text(`${run.nodes[i] >= 0 ? '+' : ''}${run.nodes[i].toFixed(1)}Â°`, x + 15, y + 52, 23, locked ? '#ffcd9a' : '#e2eff0', 700, 'left', 'DM Mono, Consolas, monospace');
      const lockedLabel = locked ? 'EMP LOCK' : `TRIM x${run.gains[i].toFixed(2)}`;
      mono(lockedLabel, x + 15, y + 79, 9, locked ? COLORS.amber : '#77919b');
      roundRect(x + 124, y + 34, 31, 40, 5, locked ? '#3c2923' : '#152e39', locked ? '#96603c' : '#41636d');
      text('âˆ’', x + 139.5, y + 54, 21, locked ? '#866950' : '#bbd3d7', 600, 'center');
      roundRect(x + 163, y + 34, 31, 40, 5, locked ? '#3c2923' : '#152e39', locked ? '#96603c' : '#41636d');
      text('+', x + 178.5, y + 54, 19, locked ? '#866950' : '#bbd3d7', 600, 'center');
      addHit(x, y, 205, 104, () => selectNode(i));
      addHit(x + 121, y + 32, 37, 45, () => adjustNode(i, -1), locked);
      addHit(x + 160, y + 32, 38, 45, () => adjustNode(i, 1), locked);
    }
  }
  function drawGameButtons() {
    button('â…¡  PAUSE', 1028, 106, 100, 35, pauseGame, { small: true });
    button(soundOn ? 'SOUND ON' : 'SOUND OFF', 1136, 106, 108, 35, toggleSound, { small: true });
    button('RESTART  R', 28, 106, 108, 35, restartLevel, { small: true });
    const x = 103, y = 532;
    roundRect(x, y, 203, 30, 6, run.stabilizer ? '#284d4e' : '#122630', run.stabilizer ? COLORS.cyan : '#38545e');
    text(run.stabilizer ? 'â—‰  STABILISER ENGAGED' : 'â—‹  STABILISER RELEASED', x + 101.5, y + 15, 10, run.stabilizer ? '#a7fff0' : '#9bb2b9', 800, 'center');
    addHit(x, y, 203, 30, () => { run.stabilizer = !run.stabilizer; playTone(run.stabilizer ? 520 : 260); });
  }
  function drawBalanceHint() {
    const absTilt = Math.abs(run.tilt);
    let message = 'READ THE ROUTE  /  TRIM A NODE TO CENTER THE PLUMB';
    let color = '#93adb5';
    if (run.lockedNode >= 0) { message = `EMP INTERFERENCE  /  NODE ${run.lockedNode + 1} OFFLINE â€” SWITCH NODES`; color = COLORS.amber; }
    else if (absTilt > LEVELS[levelIndex].limit * .73) { message = 'LOAD CRITICAL  /  TRIM NOW TO PREVENT A TIP'; color = COLORS.red; }
    else if (run.tilt > 3) { message = `LOAD LEANS DOWNHILL RIGHT  /  A OR â† TO COUNTER-TRIM NODE ${selectedNode + 1}`; color = run.tilt > LEVELS[levelIndex].limit * .5 ? COLORS.amber : '#a9c1c8'; }
    else if (run.tilt < -3) { message = `LOAD LEANS DOWNHILL LEFT  /  D OR â†’ TO COUNTER-TRIM NODE ${selectedNode + 1}`; color = run.tilt < -LEVELS[levelIndex].limit * .5 ? COLORS.amber : '#a9c1c8'; }
    else if (Math.abs(run.tiltVelocity) > 3) { message = 'MOMENTUM CARRIES THE LOAD  /  COUNTER-TRIM EARLY'; color = COLORS.amber; }
    else if (run.stabilizer) { message = 'TRAVEL BRAKE ON  /  PLATFORM DAMPING INCREASED'; color = COLORS.cyan; }
    if (run.pulseFlash > 0) color = COLORS.amber;
    mono(message, 205, 519, 9, color);
    if (levelIndex === 1 && torqueFromTremor() !== 0) {
      const oreX = 90 + ((run.elapsed % 19) / 19) * 1100;
      ctx.save();
      ctx.globalAlpha = .45 + .25 * Math.sin(run.elapsed * 5);
      ctx.strokeStyle = COLORS.blue; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(oreX, 270, 15, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(oreX, 270, 25, 0, TAU); ctx.stroke();
      ctx.restore();
      mono('ORE TREMOR', oreX, 233, 8, '#72b9ff', 'center');
    }
  }
  function drawPlaying(time) {
    drawRoute();
    drawCart(time);
    drawHud();
  }

  function drawOverlay(title, subtitle, details) {
    ctx.fillStyle = 'rgba(1, 7, 12, .73)'; ctx.fillRect(0, 0, W, H);
    panel(365, 148, 550, 426, 'rgba(8, 23, 32, .98)');
    mono(subtitle, 640, 196, 10, COLORS.cyan, 'center');
    text(title, 640, 245, 40, '#edf8f8', 800, 'center', 'Barlow Condensed, Impact, sans-serif');
    wrapText(details, 447, 283, 385, 21, 13, '#abc0c5', 500);
  }
  function drawPaused() {
    drawPlaying(performance.now() / 1000);
    drawOverlay('OPERATION PAUSED', 'CARRIER HELD  /  SYSTEMS STANDBY', 'Your cargo is safe while the run is paused. Resume when you are ready to continue the haul.');
    button('RESUME OPERATION', 432, 384, 200, 48, pauseGame, { primary: true });
    button('RESTART RUN', 644, 384, 180, 48, restartLevel);
    button('RETURN TO ROUTES', 432, 447, 200, 43, () => { state = 'select'; }, { small: true });
    soundToggle(650, 450, 174);
    mono('P / ESC TO RESUME     R TO RESTART', 640, 531, 9, '#718a94', 'center');
  }
  function drawGameOver() {
    drawPlaying(performance.now() / 1000);
    drawOverlay('CARGO LOST', 'HAUL FAILURE  /  LOAD OUTSIDE SAFE PARAMETERS',
      `Integrity: ${Math.ceil(run.integrity)}%     Final score: ${run.score}. The carrier tipped or its cargo integrity reached zero. Re-trim sooner and use the travel brake when the load is settling.`);
    button('RETRY THIS RUN', 432, 407, 200, 48, restartLevel, { primary: true });
    button('CHOOSE A ROUTE', 644, 407, 180, 48, () => { state = 'select'; });
    button('PLAY AGAIN', 520, 470, 200, 42, () => { state = 'select'; }, { small: true });
  }
  function drawLevelComplete() {
    drawPlaying(performance.now() / 1000);
    const isFinal = levelIndex === LEVELS.length - 1;
    drawOverlay(isFinal ? 'HAUL DELIVERED' : 'RUN COMPLETE', isFinal ? 'ORE STORM  /  ALL ROUTES CLEARED' : 'DEEP MINE  /  TRAINING HAUL SECURED',
      `Distance: 100%     Cargo integrity: ${Math.ceil(run.integrity)}%     Score: ${run.score}. ${isFinal ? 'Both routes are complete. The balance protocol held.' : 'The haul is secure. The Ore Storm is now unlocked.'}`);
    button(isFinal ? 'PLAY AGAIN' : 'CONTINUE TO ORE STORM', 438, 420, isFinal ? 190 : 242, 48, () => {
      if (isFinal) state = 'select'; else startLevel(1);
    }, { primary: true });
    button('ROUTE SELECT', isFinal ? 645 : 690, 420, 151, 48, () => { state = 'select'; });
  }
  function draw() {
    hitAreas = [];
    drawBackdrop(performance.now() / 1000);
    if (state === 'title') drawTitle();
    else if (state === 'howto') drawHowTo();
    else if (state === 'select') drawSelect();
    else if (state === 'playing') drawPlaying(performance.now() / 1000);
    else if (state === 'paused') drawPaused();
    else if (state === 'gameOver') drawGameOver();
    else if (state === 'levelComplete') drawLevelComplete();
    else if (state === 'victory') drawTitle();
    if (toast && performance.now() < toastUntil && state === 'playing') {
      ctx.save();
      roundRect(351, 108, 578, 35, 6, 'rgba(13, 34, 43, .95)', 'rgba(99, 208, 207, .48)');
      mono(toast, 640, 126, 9, COLORS.cyan, 'center');
      ctx.restore();
    } else if (performance.now() >= toastUntil) toast = '';
  }
  function loop(now) {
    const dt = Math.min(.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  canvas.addEventListener('pointermove', event => {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
    canvas.style.cursor = hitAreas.some(hit => pointer.x >= hit.x && pointer.x <= hit.x + hit.w && pointer.y >= hit.y && pointer.y <= hit.y + hit.h) ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerdown', event => {
    canvas.focus();
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * W / rect.width;
    const y = (event.clientY - rect.top) * H / rect.height;
    const hit = hitAreas.slice().reverse().find(item => x >= item.x && x <= item.x + item.w && y >= item.y && y <= item.y + item.h);
    if (hit && !hit.disabled) hit.action();
  });
  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    const handled = ['arrowleft', 'arrowright', 'a', 'd', 'q', 'e', ' ', 'escape', 'p', 'r', '1', '2', '3'];
    if (handled.includes(key) && ['playing', 'paused', 'gameOver', 'levelComplete'].includes(state)) event.preventDefault();
    if (state === 'playing' && run) {
      if (key === 'a' || key === 'arrowleft') adjustNode(selectedNode, -1);
      else if (key === 'd' || key === 'arrowright') adjustNode(selectedNode, 1);
      else if (key === 'q') adjustNode(selectedNode, -.2);
      else if (key === 'e') adjustNode(selectedNode, .2);
      else if (key === ' ' && !event.repeat) { run.stabilizer = !run.stabilizer; playTone(run.stabilizer ? 520 : 260); }
      else if (key === 'p' || key === 'escape') pauseGame();
      else if (key === 'r' && !event.repeat) restartLevel();
      else if (key === '1') selectNode(0);
      else if (key === '2') selectNode(1);
      else if (key === '3') selectNode(2);
    } else if (state === 'paused') {
      if (key === 'p' || key === 'escape' || key === ' ') pauseGame();
      else if (key === 'r' && !event.repeat) restartLevel();
    } else if ((state === 'gameOver' || state === 'levelComplete') && key === 'r' && !event.repeat) restartLevel();
  });

  requestAnimationFrame(loop);
})();
