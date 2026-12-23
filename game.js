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

