const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("highScore");
const levelEl = document.getElementById("level");
const healthFillEl = document.getElementById("healthFill");

const startScreen = document.getElementById("startScreen");
const gameOverScreen = document.getElementById("gameOverScreen");
const pauseScreen = document.getElementById("pauseScreen");
const finalScoreEl = document.getElementById("finalScore");
const bestScoreEl = document.getElementById("bestScore");

const startButton = document.getElementById("startButton");
const restartButton = document.getElementById("restartButton");
const musicToggle = document.getElementById("musicToggle");

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

// --- Simple WebAudio helper for music + sound effects ---
class SoundEngine {
  constructor() {
    this.context = null;
    this.musicOsc = null;
    this.musicGain = null;
    this.masterGain = null;
    this.musicEnabled = false;
  }

  ensureContext() {
    if (!this.context) {
      this.context = new (window.AudioContext || window.webkitAudioContext)();
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = 0.18;
      this.masterGain.connect(this.context.destination);
    }
  }

  playShoot() {
    this.ensureContext();
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(360, this.context.currentTime);
    osc.frequency.exponentialRampToValueAtTime(160, this.context.currentTime + 0.08);
    gain.gain.setValueAtTime(0.15, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.context.currentTime + 0.12);
  }

  playExplosion() {
    this.ensureContext();
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(100, this.context.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, this.context.currentTime + 0.2);
    gain.gain.setValueAtTime(0.2, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.context.currentTime + 0.24);
  }

  toggleMusic() {
    this.ensureContext();
    this.musicEnabled = !this.musicEnabled;

    if (this.musicEnabled) {
      this.musicOsc = this.context.createOscillator();
      this.musicGain = this.context.createGain();
      this.musicOsc.type = "triangle";
      this.musicOsc.frequency.value = 110;
      this.musicGain.gain.value = 0.05;
      this.musicOsc.connect(this.musicGain);
      this.musicGain.connect(this.masterGain);
      this.musicOsc.start();
    } else if (this.musicOsc) {
      this.musicOsc.stop();
      this.musicOsc.disconnect();
      this.musicGain.disconnect();
      this.musicOsc = null;
      this.musicGain = null;
    }

    return this.musicEnabled;
  }
}

class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 16;
    this.speed = 220;
    this.angle = 0;
    this.maxHealth = 100;
    this.health = this.maxHealth;
    this.cooldown = 0;
    this.baseFireDelay = 0.18;
    this.fireDelay = this.baseFireDelay;
    this.rapidTimer = 0;
  }

  update(delta, input, mouse) {
    let vx = 0;
    let vy = 0;

    if (input.keys.w) vy -= 1;
    if (input.keys.s) vy += 1;
    if (input.keys.a) vx -= 1;
    if (input.keys.d) vx += 1;

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      vx = (vx / len) * this.speed;
      vy = (vy / len) * this.speed;
    }

    this.x = clamp(this.x + vx * delta, this.radius, GAME_WIDTH - this.radius);
    this.y = clamp(this.y + vy * delta, this.radius, GAME_HEIGHT - this.radius);

    this.angle = Math.atan2(mouse.y - this.y, mouse.x - this.x);

    if (this.cooldown > 0) this.cooldown -= delta;

    if (this.rapidTimer > 0) {
      this.rapidTimer -= delta;
      if (this.rapidTimer <= 0) {
        this.fireDelay = this.baseFireDelay;
      }
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    ctx.fillStyle = "#7ad1ff";
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#c0e6ff";
    ctx.fillRect(0, -4, this.radius + 12, 8);
    ctx.restore();
  }

  canShoot() {
    return this.cooldown <= 0;
  }

  shoot(targetX, targetY) {
    this.cooldown = this.fireDelay;
    const angle = Math.atan2(targetY - this.y, targetX - this.x);
    return new Bullet(this.x, this.y, angle);
  }
}

class Bullet {
  constructor(x, y, angle) {
    this.x = x;
    this.y = y;
    this.radius = 4;
    this.speed = 500;
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
    this.life = 1.6;
  }

  update(delta) {
    this.x += this.vx * delta;
    this.y += this.vy * delta;
    this.life -= delta;
  }

  draw(ctx) {
    ctx.fillStyle = "#ffe08a";
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  isDead() {
    return (
      this.life <= 0 ||
      this.x < -20 ||
      this.y < -20 ||
      this.x > GAME_WIDTH + 20 ||
      this.y > GAME_HEIGHT + 20
    );
  }
}

class Enemy {
  constructor(x, y, level) {
    this.x = x;
    this.y = y;
    this.radius = 14 + Math.random() * 8;
    this.speed = 70 + level * 8 + Math.random() * 30;
    this.health = 1 + Math.floor(level / 3);
    this.hitCooldown = 0;
  }

  update(delta, player) {
    const angle = Math.atan2(player.y - this.y, player.x - this.x);
    this.x += Math.cos(angle) * this.speed * delta;
    this.y += Math.sin(angle) * this.speed * delta;

    if (this.hitCooldown > 0) this.hitCooldown -= delta;
  }

  draw(ctx) {
    ctx.fillStyle = "#ff5d78";
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

class PowerUp {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.radius = 12;
    this.type = type; // health | rapid
    this.life = 8;
  }

  update(delta) {
    this.life -= delta;
  }

  draw(ctx) {
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = this.type === "health" ? "#44d17c" : "#57a0ff";
    ctx.fill();

    ctx.fillStyle = "#fff";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.type === "health" ? "+" : "RF", this.x, this.y);
  }
}

const game = {
  player: new Player(GAME_WIDTH / 2, GAME_HEIGHT / 2),
  bullets: [],
  enemies: [],
  powerUps: [],
  score: 0,
  highScore: Number(localStorage.getItem("battleArenaHighScore") || 0),
  level: 1,
  elapsed: 0,
  enemySpawnTimer: 0,
  enemySpawnInterval: 1.3,
  powerUpTimer: 0,
  running: false,
  paused: false,
  gameOver: false,
};

const input = {
  keys: { w: false, a: false, s: false, d: false },
  mouse: { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2, down: false },
};

const sound = new SoundEngine();

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function spawnEnemy() {
  const edge = Math.floor(Math.random() * 4);
  let x;
  let y;

  if (edge === 0) {
    x = Math.random() * GAME_WIDTH;
    y = -20;
  } else if (edge === 1) {
    x = GAME_WIDTH + 20;
    y = Math.random() * GAME_HEIGHT;
  } else if (edge === 2) {
    x = Math.random() * GAME_WIDTH;
    y = GAME_HEIGHT + 20;
  } else {
    x = -20;
    y = Math.random() * GAME_HEIGHT;
  }

  game.enemies.push(new Enemy(x, y, game.level));
}

function spawnPowerUp() {
  const type = Math.random() < 0.5 ? "health" : "rapid";
  const x = 30 + Math.random() * (GAME_WIDTH - 60);
  const y = 30 + Math.random() * (GAME_HEIGHT - 60);
  game.powerUps.push(new PowerUp(x, y, type));
}

function resetGame() {
  game.player = new Player(GAME_WIDTH / 2, GAME_HEIGHT / 2);
  game.bullets = [];
  game.enemies = [];
  game.powerUps = [];
  game.score = 0;
  game.level = 1;
  game.elapsed = 0;
  game.enemySpawnTimer = 0;
  game.enemySpawnInterval = 1.3;
  game.powerUpTimer = 0;
  game.gameOver = false;
  updateUI();
}

function startGame() {
  resetGame();
  game.running = true;
  game.paused = false;
  startScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  gameOverScreen.classList.add("hidden");
}

function endGame() {
  game.running = false;
  game.gameOver = true;

  if (game.score > game.highScore) {
    game.highScore = game.score;
    localStorage.setItem("battleArenaHighScore", String(game.highScore));
  }

  finalScoreEl.textContent = `Score: ${game.score}`;
  bestScoreEl.textContent = `High Score: ${game.highScore}`;
  gameOverScreen.classList.remove("hidden");
  updateUI();
}

function togglePause() {
  if (!game.running || game.gameOver) return;
  game.paused = !game.paused;
  pauseScreen.classList.toggle("hidden", !game.paused);
}

function shootIfPossible() {
  if (!game.running || game.paused || game.gameOver) return;
  if (!game.player.canShoot()) return;

  const bullet = game.player.shoot(input.mouse.x, input.mouse.y);
  game.bullets.push(bullet);
  sound.playShoot();
}

function handleCollisions(delta) {
  // Bullet -> enemy collisions
  for (let bi = game.bullets.length - 1; bi >= 0; bi--) {
    const bullet = game.bullets[bi];
    let hit = false;

    for (let ei = game.enemies.length - 1; ei >= 0; ei--) {
      const enemy = game.enemies[ei];
      const dist = getDistance(bullet, enemy);

      if (dist < bullet.radius + enemy.radius) {
        enemy.health -= 1;
        hit = true;

        if (enemy.health <= 0) {
          game.enemies.splice(ei, 1);
          game.score += 10;
          sound.playExplosion();
        }
        break;
      }
    }

    if (hit) game.bullets.splice(bi, 1);
  }

  // Enemy -> player collisions
  for (const enemy of game.enemies) {
    const dist = getDistance(enemy, game.player);
    if (dist < enemy.radius + game.player.radius && enemy.hitCooldown <= 0) {
      game.player.health = clamp(game.player.health - (12 * delta + 6), 0, game.player.maxHealth);
      enemy.hitCooldown = 0.4;
    }
  }

  // Player -> powerup collisions
  for (let pi = game.powerUps.length - 1; pi >= 0; pi--) {
    const powerUp = game.powerUps[pi];
    const dist = getDistance(powerUp, game.player);
    if (dist < powerUp.radius + game.player.radius) {
      if (powerUp.type === "health") {
        game.player.health = clamp(game.player.health + 30, 0, game.player.maxHealth);
      } else {
        game.player.fireDelay = 0.08;
        game.player.rapidTimer = 6;
      }
      game.powerUps.splice(pi, 1);
    }
  }

  if (game.player.health <= 0) endGame();
}

function updateDifficulty() {
  game.level = 1 + Math.floor(game.score / 100);
  game.enemySpawnInterval = Math.max(0.35, 1.3 - game.level * 0.07);
}

function updateUI() {
  scoreEl.textContent = game.score;
  highScoreEl.textContent = game.highScore;
  levelEl.textContent = game.level;
  healthFillEl.style.width = `${(game.player.health / game.player.maxHealth) * 100}%`;
}

function drawBackgroundGrid() {
  ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  const step = 40;

  for (let x = 0; x <= GAME_WIDTH; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GAME_HEIGHT);
    ctx.stroke();
  }

  for (let y = 0; y <= GAME_HEIGHT; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();
  }
}

function draw() {
  drawBackgroundGrid();

  for (const powerUp of game.powerUps) powerUp.draw(ctx);
  for (const bullet of game.bullets) bullet.draw(ctx);
  for (const enemy of game.enemies) enemy.draw(ctx);

  game.player.draw(ctx);

  if (game.paused) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }
}

let lastTime = performance.now();
function loop(now) {
  const delta = Math.min((now - lastTime) / 1000, 0.033);
  lastTime = now;

  if (game.running && !game.paused && !game.gameOver) {
    game.elapsed += delta;
    updateDifficulty();

    game.player.update(delta, input, input.mouse);

    if (input.mouse.down) {
      shootIfPossible();
    }

    for (const bullet of game.bullets) bullet.update(delta);
    for (const enemy of game.enemies) enemy.update(delta, game.player);
    for (const powerUp of game.powerUps) powerUp.update(delta);

    game.bullets = game.bullets.filter((b) => !b.isDead());
    game.powerUps = game.powerUps.filter((p) => p.life > 0);

    game.enemySpawnTimer -= delta;
    if (game.enemySpawnTimer <= 0) {
      spawnEnemy();
      game.enemySpawnTimer = game.enemySpawnInterval;
    }

    game.powerUpTimer += delta;
    if (game.powerUpTimer >= 12) {
      game.powerUpTimer = 0;
      spawnPowerUp();
    }

    handleCollisions(delta);
    updateUI();
  }

  draw();
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();

  if (key in input.keys) {
    input.keys[key] = true;
  }

  if (key === "p") {
    togglePause();
  }
});

window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  if (key in input.keys) {
    input.keys[key] = false;
  }
});

canvas.addEventListener("mousemove", (event) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = GAME_WIDTH / rect.width;
  const scaleY = GAME_HEIGHT / rect.height;
  input.mouse.x = (event.clientX - rect.left) * scaleX;
  input.mouse.y = (event.clientY - rect.top) * scaleY;
});

canvas.addEventListener("mousedown", () => {
  input.mouse.down = true;
  shootIfPossible();
});

window.addEventListener("mouseup", () => {
  input.mouse.down = false;
});

startButton.addEventListener("click", () => {
  startGame();
});

restartButton.addEventListener("click", () => {
  startGame();
});

musicToggle.addEventListener("click", () => {
  const enabled = sound.toggleMusic();
  musicToggle.textContent = `Music: ${enabled ? "On" : "Off"}`;
});

// Initialize HUD and begin rendering.
updateUI();
requestAnimationFrame(loop);
