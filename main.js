const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

const keys = new Set();
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'w' || k === 'a' || k === 's' || k === 'd') {
    keys.add(k);
    e.preventDefault();
  }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'w' || k === 'a' || k === 's' || k === 'd') {
    keys.delete(k);
    e.preventDefault();
  }
});

const car = {
  x: canvas.width * 0.5,
  y: canvas.height * 0.5,
  angle: 0,
  moveAngle: 0,
  speed: 0,
  width: 44,
  height: 24,
  accelBase: 0.12,
  brakeBase: 0.18,
  frictionBase: 0.02,
  maxReverse: 3,
  turnSpeed: 0.045,
  throttle: 0,
  gear: 1,
  gearMax: [4, 7, 10, 13, 17],
  gearAccel: [1.4, 1.2, 1.0, 0.85, 0.7]
};

const world = { width: 2000, height: 1200 };

const track = {
  width: 160,
  gravel: 60,
  points: [
    [600,260],[560,300],[540,350],[540,420],[560,480],
    [580,540],[600,600],[650,650],[720,700],
    [800,660],[860,620],[920,580],[1000,540],[1100,500],
    [1200,460],[1300,440],[1400,430],
    [1480,450],[1520,490],[1540,540],[1520,590],[1480,620],
    [1440,660],[1400,700],
    [1360,740],[1320,780],[1280,820],
    [1240,860],[1200,890],
    [1160,920],[1120,940],[1080,960],
    [1120,990],[1180,1010],[1240,1030],
    [1300,1050],[1350,1060],[1380,1040],
    [1410,1020],[1440,1000],[1480,980],
    [1540,960],[1600,950],[1680,950],[1740,960],[1780,980],
    [1820,1000],[1800,940],[1760,880],[1700,820],[1640,770],[1580,740],
    [1520,720],[1460,700],[1400,680],
    [1360,660],[1320,640],[1300,600],[1280,560],[1240,520],[1180,480],[1100,440],[1000,400],[900,360],[800,320],[720,300],[660,280],[620,260]
  ]
};

function initCarOnTrack() {
  const p0 = track.points[0];
  const p1 = track.points[1];
  const vx = p1[0] - p0[0];
  const vy = p1[1] - p0[1];
  car.x = p0[0];
  car.y = p0[1];
  car.angle = Math.atan2(vy, vx);
  car.moveAngle = car.angle;
}
initCarOnTrack();

function closestOnSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const vv = vx * vx + vy * vy;
  let t = vv ? (wx * vx + wy * vy) / vv : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  const dx = px - cx;
  const dy = py - cy;
  const d = Math.hypot(dx, dy);
  return { cx, cy, d };
}

function closestOnPolyline(px, py, pts) {
  let best = { cx: pts[0][0], cy: pts[0][1], d: Infinity };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const r = closestOnSegment(px, py, a[0], a[1], b[0], b[1]);
    if (r.d < best.d) best = r;
  }
  return best;
}

const camera = {
  x: car.x,
  y: car.y,
  angle: car.angle,
  followDist: 0,
  lerpPos: 0.12,
  lerpAngle: 1,
  zoom: 1
};

function update() {
  const c = closestOnPolyline(car.x, car.y, track.points);
  const asphaltR = track.width * 0.5;
  const gravelR = asphaltR + track.gravel;
  const onTrack = c.d <= asphaltR;
  const isGravel = c.d > asphaltR && c.d <= gravelR;
  const outOutfield = c.d > gravelR;

  if (keys.has('w')) {
    car.throttle = Math.min(1, car.throttle + 0.025);
  } else {
    car.throttle = Math.max(0, car.throttle - 0.03);
  }

  const surfaceAccelMul = isGravel ? 0.9 : 1;
  const surfaceFricMul = isGravel ? 0.75 : 1;

  const accel = car.accelBase * car.gearAccel[car.gear - 1] * car.throttle * surfaceAccelMul;
  car.speed += accel;

  if (keys.has('s')) {
    if (car.speed > 0) {
      car.speed = Math.max(0, car.speed - car.brakeBase);
    } else {
      car.speed = Math.max(-car.maxReverse, car.speed - car.brakeBase * 0.12);
    }
  }

  const fric = car.frictionBase * surfaceFricMul;
  if (!keys.has('w') && !keys.has('s')) {
    if (car.speed > 0) car.speed = Math.max(0, car.speed - fric);
    if (car.speed < 0) car.speed = Math.min(0, car.speed + fric);
  }

  const maxForward = car.gearMax[car.gear - 1];
  if (car.speed > maxForward) car.speed = maxForward;
  if (car.speed < -car.maxReverse) car.speed = -car.maxReverse;

  if (car.speed >= maxForward * 0.98 && car.gear < car.gearMax.length) car.gear += 1;
  if (car.speed <= (car.gear > 1 ? car.gearMax[car.gear - 2] * 0.75 : 0.2) && car.gear > 1) car.gear -= 1;

  const steerFactor = Math.min(1, Math.abs(car.speed) / (maxForward || 1));
  const gripTurnMul = isGravel ? 0.7 : 1;
  if (keys.has('a')) car.angle -= car.turnSpeed * steerFactor * gripTurnMul * (car.speed >= 0 ? 1 : -1);
  if (keys.has('d')) car.angle += car.turnSpeed * steerFactor * gripTurnMul * (car.speed >= 0 ? 1 : -1);

  let adiffMove = ((car.angle - car.moveAngle + Math.PI) % (Math.PI * 2)) - Math.PI;
  const alignRate = isGravel ? 0.06 : 0.18;
  car.moveAngle += adiffMove * alignRate;
  car.x += Math.cos(car.moveAngle) * car.speed;
  car.y += Math.sin(car.moveAngle) * car.speed;

  const margin = 20;
  if (car.x < margin) { car.x = margin; car.speed *= -0.5; }
  if (car.x > world.width - margin) { car.x = world.width - margin; car.speed *= -0.5; }
  if (car.y < margin) { car.y = margin; car.speed *= -0.5; }
  if (car.y > world.height - margin) { car.y = world.height - margin; car.speed *= -0.5; }

  if (outOutfield) {
    const nx = c.cx - car.x;
    const ny = c.cy - car.y;
    const push = 0.35;
    car.x += nx * push;
    car.y += ny * push;
    car.speed *= 0.6;
  }

  const tx = car.x;
  const ty = car.y;
  camera.x += (tx - camera.x) * camera.lerpPos;
  camera.y += (ty - camera.y) * camera.lerpPos;
  let diff = ((car.angle - camera.angle + Math.PI) % (Math.PI * 2)) - Math.PI;
  camera.angle += diff * camera.lerpAngle;
}

function drawTrack() {
  ctx.fillStyle = '#4c4a3d';
  ctx.fillRect(0, 0, world.width, world.height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  const pts = track.points;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.strokeStyle = '#6e6a58';
  ctx.lineWidth = track.width + track.gravel * 2;
  ctx.stroke();
  ctx.strokeStyle = '#232323';
  ctx.lineWidth = track.width;
  ctx.stroke();
  ctx.strokeStyle = '#bbbbbb';
  ctx.lineWidth = 10;
  ctx.stroke();
}

function drawCar() {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = '#e33';
  ctx.fillRect(-car.width * 0.5, -car.height * 0.5, car.width, car.height);
  ctx.fillStyle = '#222';
  ctx.fillRect(-car.width * 0.5, -car.height * 0.5, car.width, 4);
  ctx.fillRect(-car.width * 0.5, car.height * 0.5 - 4, car.width, 4);
  ctx.fillStyle = '#fff';
  ctx.fillRect(car.width * 0.5 - 6, -6, 12, 12);
  ctx.restore();
}

function drawHud() {
  const speedEl = document.getElementById('speedVal');
  const gearEl = document.getElementById('gearVal');
  const throttleFill = document.getElementById('throttleFill');
  const speedKmh = Math.round(Math.abs(car.speed) * 20);
  if (speedEl) speedEl.textContent = String(speedKmh);
  if (gearEl) gearEl.textContent = String(car.gear);
  if (throttleFill) throttleFill.style.width = `${Math.round(car.throttle * 100)}%`;
}

function loop() {
  update();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.rotate(-camera.angle + Math.PI * 0.5);
  ctx.translate(-camera.x, -camera.y);
  drawTrack();
  drawCar();
  ctx.restore();

  drawHud();
  requestAnimationFrame(loop);
}

loop();
