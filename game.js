(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlaySubtitle = document.getElementById("overlay-subtitle");
  const btnStart = document.getElementById("btn-start");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const hudTime = document.getElementById("hud-time");
  const hudAlert = document.getElementById("hud-alert");
  const hudLoot = document.getElementById("hud-loot");
  const hudScore = document.getElementById("hud-score");
  const hudClues = document.getElementById("hud-clues");
  const hudSector = document.getElementById("hud-sector");
  const intelList = document.getElementById("intel-list");
  const cipherProgress = document.getElementById("cipher-progress");
  const keypadModal = document.getElementById("keypad-modal");
  const keypadDisplay = document.getElementById("keypad-display");
  const keypadStatus = document.getElementById("keypad-status");
  const btnKeypadClose = document.getElementById("btn-keypad-close");
  const btnLvl1 = document.getElementById("btn-lvl1");
  const btnLvl2 = document.getElementById("btn-lvl2");

  // Logical game resolution (16:9)
  const WORLD_W = 960;
  const WORLD_H = 540;
  const TILE_SIZE = 40;

  const STATE = {
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    KEYPAD: "KEYPAD",
    CAUGHT: "CAUGHT",
    VICTORY: "VICTORY",
  };

  let gameState = STATE.MENU;
  let currentLevel = 1;
  let level2Unlocked = localStorage.getItem("vault_infiltration_lvl2") === "1";
  let elapsedSeconds = 0;
  let lastTimestamp = 0;
  let alertLevel = 0; // 0 to 100
  let loot = 0;
  let score = 0;

  const keys = new Set();

  // Player
  const player = {
    x: 84,
    y: 270,
    vx: 0,
    vy: 0,
    radius: 13,
    maxSpeed: 230,
    accel: 1800,
    friction: 1600,
    angle: 0,
    color: "#22d3ee",
  };

  // Room zones for floor tinting & labels
  const rooms = [
    { x: 20, y: 20, w: 180, h: 500, label: "ENTRY AIRLOCK", tint: "rgba(34, 211, 238, 0.025)" },
    { x: 220, y: 20, w: 220, h: 220, label: "CONTROL ROOM", tint: "rgba(59, 130, 246, 0.03)" },
    { x: 220, y: 260, w: 220, h: 260, label: "SECURITY HALL", tint: "rgba(15, 23, 42, 0.35)" },
    { x: 460, y: 20, w: 180, h: 500, label: "WEST CORRIDOR", tint: "rgba(15, 23, 42, 0.25)" },
    { x: 660, y: 20, w: 280, h: 500, label: "VAULT CHAMBER", tint: "rgba(16, 185, 129, 0.03)" },
  ];

  // Structural walls (outer boundary + room partitions + doorways)
  const walls = [
    // Outer perimeter
    { x: 0, y: 0, w: WORLD_W, h: 20 },
    { x: 0, y: WORLD_H - 20, w: WORLD_W, h: 20 },
    { x: 0, y: 0, w: 20, h: WORLD_H },
    { x: WORLD_W - 20, y: 0, w: 20, h: WORLD_H },

    // Airlock -> Control Room / Security Hall divider (x = 200)
    { x: 200, y: 20, w: 20, h: 90 },
    { x: 200, y: 180, w: 20, h: 160 },
    { x: 200, y: 410, w: 20, h: 110 },

    // Control Room <-> Security Hall horizontal divider (y = 240)
    { x: 220, y: 240, w: 110, h: 20 },
    { x: 390, y: 240, w: 50, h: 20 },

    // Middle -> West Corridor divider (x = 440)
    { x: 440, y: 20, w: 20, h: 140 },
    { x: 440, y: 230, w: 20, h: 140 },
    { x: 440, y: 440, w: 20, h: 80 },

    // West Corridor -> Vault Chamber reinforced wall (x = 640)
    { x: 640, y: 20, w: 24, h: 190 },
    { x: 640, y: 330, w: 24, h: 190 },
  ];

  // Tactical obstacles (pillars, server racks, security crates)
  const obstacles = [
    // Control Room server racks
    { x: 255, y: 60, w: 36, h: 80, type: "server" },
    { x: 325, y: 60, w: 36, h: 80, type: "server" },
    // Security Hall crates
    { x: 260, y: 320, w: 48, h: 48, type: "crate" },
    { x: 345, y: 410, w: 56, h: 42, type: "crate" },
    // West Corridor pillars
    { x: 525, y: 105, w: 42, h: 42, type: "pillar" },
    { x: 525, y: 249, w: 42, h: 42, type: "pillar" },
    { x: 525, y: 393, w: 42, h: 42, type: "pillar" },
    // Vault Chamber guard pillars
    { x: 710, y: 100, w: 36, h: 36, type: "pillar" },
    { x: 710, y: 404, w: 36, h: 36, type: "pillar" },
  ];

  // Vault target core
  const vaultZone = {
    x: 775,
    y: 195,
    w: 130,
    h: 150,
  };

  // Interactive Vault Door
  const vaultDoor = {
    x: 640,
    y: 210,
    w: 24,
    h: 120,
    code: "4729",
    unlocked: false,
  };
  let keypadInput = "";
  let nearVaultDoor = false;
  let audioCtx = null;
  const particles = [];

  function playSfx(type) {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === "clue") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.exponentialRampToValueAtTime(990, now + 0.12);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === "keypad") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(520, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (type === "error") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.linearRampToValueAtTime(110, now + 0.2);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.22);
      } else if (type === "unlock") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(784, now + 0.1);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.28);
      } else if (type === "alert") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.linearRampToValueAtTime(180, now + 0.35);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.start(now);
        osc.stop(now + 0.38);
      } else if (type === "victory") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.1);
        osc.frequency.setValueAtTime(784, now + 0.2);
        osc.frequency.setValueAtTime(1046, now + 0.3);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        osc.start(now);
        osc.stop(now + 0.48);
      }
    } catch {
      // Ignore audio errors if blocked by browser policy
    }
  }

  function spawnParticles(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 40 + Math.random() * 90;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color,
        size: 2 + Math.random() * 2.5,
      });
    }
  }

  let activeClueText = "";
  let activeClueTimer = 0;
  let nearbyClue = null;
  let hasMoved = false;
  let inDangerZone = false;
  let spottedByCamera = false;

  // Environmental clues: notes, symbols, and digital displays
  const clues = [
    {
      id: "note-1",
      type: "note",
      x: 115,
      y: 120,
      label: "SECURITY MEMO",
      text: "MEMO: Hold SHIFT to sneak past surveillance cones undetected.",
      discovered: false,
    },
    {
      id: "display-1",
      type: "display",
      x: 340,
      y: 34,
      label: "TERMINAL 01",
      text: "DISPLAY: Camera blind spots detected behind West Corridor pillars.",
      discovered: false,
    },
    {
      id: "note-2",
      type: "note",
      x: 315,
      y: 465,
      label: "GUARD LOG",
      text: "LOG: Vault Core cipher fragment #1 -> [ 4 - 7 ]",
      discovered: false,
    },
    {
      id: "symbol-1",
      type: "symbol",
      x: 546,
      y: 195,
      label: "CIPHER MARK",
      text: "SYMBOL Δ-03: Silent route marked along the central pillars.",
      discovered: false,
    },
    {
      id: "display-2",
      type: "display",
      x: 780,
      y: 38,
      label: "VAULT CONSOLE",
      text: "DISPLAY: Vault Core cipher fragment #2 -> [ 2 - 9 ]",
      discovered: false,
    },
  ];

  // High-security detection zones (sensor floors)
  const dangerZones = [
    { x: 245, y: 275, w: 170, h: 95, label: "SENSOR ZONE A" },
    { x: 475, y: 170, w: 145, h: 195, label: "LASER GRID B" },
    { x: 675, y: 155, w: 85, h: 230, label: "VAULT PERIMETER" },
  ];

  // Security cameras with sweeping vision cones
  const cameras = [
    {
      x: 225,
      y: 32,
      baseAngle: Math.PI * 0.25,
      sweep: 0.55,
      speed: 1.1,
      range: 185,
      fov: 0.52,
      angle: Math.PI * 0.25,
    },
    {
      x: 432,
      y: 508,
      baseAngle: -Math.PI * 0.72,
      sweep: 0.5,
      speed: 0.95,
      range: 195,
      fov: 0.5,
      angle: -Math.PI * 0.72,
    },
    {
      x: 468,
      y: 270,
      baseAngle: 0,
      sweep: 0.65,
      speed: 1.25,
      range: 185,
      fov: 0.48,
      angle: 0,
    },
    {
      x: 928,
      y: 40,
      baseAngle: Math.PI * 0.75,
      sweep: 0.45,
      speed: 0.9,
      range: 210,
      fov: 0.5,
      angle: Math.PI * 0.75,
    },
  ];

  // Level 2: Moving patrol drones & cycling laser hazards
  const patrolDrones = [
    { x: 330, y: 120, baseY: 120, rangeY: 75, speed: 1.8, radius: 14 },
    { x: 546, y: 270, baseY: 270, rangeY: 165, speed: 2.1, radius: 14 },
    { x: 745, y: 270, baseY: 270, rangeY: 140, speed: 2.3, radius: 14 },
  ];

  const laserHazards = [
    { x1: 220, y1: 160, x2: 440, y2: 160, period: 3.2, offset: 0 },
    { x1: 460, y1: 355, x2: 640, y2: 355, period: 2.8, offset: 1.4 },
    { x1: 664, y1: 170, x2: 940, y2: 170, period: 3.0, offset: 0.7 },
  ];

  function updateLevelButtons() {
    btnLvl1.classList.toggle("active", currentLevel === 1);
    btnLvl2.classList.toggle("active", currentLevel === 2);
    btnLvl2.disabled = !level2Unlocked;
    btnLvl2.textContent = level2Unlocked ? "SECTOR 02" : "SECTOR 02 🔒";
  }

  function loadLevel(level) {
    currentLevel = level;
    hudSector.textContent = String(level).padStart(2, "0");
    updateLevelButtons();

    if (level === 1) {
      vaultDoor.code = "4729";
      clues[2].text = "LOG: Vault Core cipher fragment #1 -> [ 4 - 7 ]";
      clues[4].text = "DISPLAY: Vault Core cipher fragment #2 -> [ 2 - 9 ]";
      cameras[0].speed = 1.1;
      cameras[1].speed = 0.95;
      cameras[2].speed = 1.25;
      cameras[3].speed = 0.9;
    } else {
      vaultDoor.code = "8391";
      clues[2].text = "LOG: Sector 02 cipher fragment #1 -> [ 8 - 3 ]";
      clues[4].text = "DISPLAY: Sector 02 cipher fragment #2 -> [ 9 - 1 ]";
      cameras[0].speed = 1.65;
      cameras[1].speed = 1.5;
      cameras[2].speed = 1.8;
      cameras[3].speed = 1.45;
    }
  }

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = WORLD_W * dpr;
    canvas.height = WORLD_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function formatTime(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function setOverlay(visible, title, subtitle, buttonText) {
    if (visible) {
      overlayTitle.textContent = title;
      overlaySubtitle.textContent = subtitle;
      btnStart.textContent = buttonText;
      overlay.classList.remove("hidden");
    } else {
      overlay.classList.add("hidden");
    }
  }

  function resetMission(level = currentLevel) {
    loadLevel(level);
    player.x = 84;
    player.y = 270;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    alertLevel = 0;
    loot = 0;
    score = 0;
    elapsedSeconds = 0;
    activeClueText = "";
    activeClueTimer = 0;
    nearbyClue = null;
    hasMoved = false;
    inDangerZone = false;
    spottedByCamera = false;
    for (const clue of clues) {
      clue.discovered = false;
    }
    vaultDoor.unlocked = false;
    keypadInput = "";
    nearVaultDoor = false;
    keypadModal.classList.add("hidden");
    hudTime.textContent = "00:00";
    hudLoot.textContent = "$0";
    hudScore.textContent = "0";
    updateAlertHud();
    renderCollectedClues();
  }

  function addLoot(amount) {
    loot += amount;
    hudLoot.textContent = `$${loot.toLocaleString()}`;
  }

  function addScore(points) {
    score += points;
    hudScore.textContent = score.toLocaleString();
  }

  function renderCollectedClues() {
    const discovered = clues.filter((c) => c.discovered);
    hudClues.textContent = `${discovered.length}/${clues.length}`;

    // Update cipher progress from discovered cipher clues
    const hasPart1 = clues.find((c) => c.id === "note-2")?.discovered;
    const hasPart2 = clues.find((c) => c.id === "display-2")?.discovered;
    const codeP1 = currentLevel === 1 ? "4 7" : "8 3";
    const codeP2 = currentLevel === 1 ? "2 9" : "9 1";
    const p1 = hasPart1 ? codeP1 : "_ _";
    const p2 = hasPart2 ? codeP2 : "_ _";
    cipherProgress.textContent = `CIPHER: ${p1} ${p2}`;
    cipherProgress.classList.toggle("ready", Boolean(hasPart1 && hasPart2));

    intelList.innerHTML = "";
    if (discovered.length === 0) {
      const li = document.createElement("li");
      li.className = "intel-empty";
      li.textContent = "No clues discovered yet.";
      intelList.appendChild(li);
      return;
    }

    for (const clue of discovered) {
      const li = document.createElement("li");
      li.className = "intel-item";
      li.innerHTML = `<strong>${clue.label}</strong>${clue.text}`;
      intelList.appendChild(li);
    }
  }

  function startGame() {
    if (gameState === STATE.VICTORY) {
      const nextLevel = currentLevel === 1 ? 2 : 1;
      resetMission(nextLevel);
    } else if (gameState === STATE.CAUGHT || gameState === STATE.MENU) {
      resetMission(currentLevel);
    }
    gameState = STATE.PLAYING;
    setOverlay(false);
    btnPause.textContent = "PAUSE";
  }

  function togglePause() {
    if (gameState === STATE.PLAYING) {
      gameState = STATE.PAUSED;
      btnPause.textContent = "RESUME";
      setOverlay(
        true,
        "MISSION PAUSED",
        "Press P, Esc, or click Resume to continue.",
        "RESUME"
      );
    } else if (gameState === STATE.PAUSED) {
      startGame();
    }
  }

  function circleRectCollide(nx, ny, radius, rect) {
    const closestX = Math.max(rect.x, Math.min(nx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(ny, rect.y + rect.h));
    const dx = nx - closestX;
    const dy = ny - closestY;
    return dx * dx + dy * dy < radius * radius;
  }

  function collidesWithSolid(nx, ny, radius) {
    for (const wall of walls) {
      if (circleRectCollide(nx, ny, radius, wall)) return true;
    }
    for (const obs of obstacles) {
      if (circleRectCollide(nx, ny, radius, obs)) return true;
    }
    if (!vaultDoor.unlocked && circleRectCollide(nx, ny, radius, vaultDoor)) {
      return true;
    }
    return false;
  }

  function resolveSolidCollisions(entity) {
    const solids = [...walls, ...obstacles];
    if (!vaultDoor.unlocked) {
      solids.push(vaultDoor);
    }
    for (const rect of solids) {
      const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.w));
      const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.h));
      const dx = entity.x - closestX;
      const dy = entity.y - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < entity.radius * entity.radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const overlap = entity.radius - dist;
          entity.x += (dx / dist) * overlap;
          entity.y += (dy / dist) * overlap;
        } else {
          // Fallback if center is inside rect
          entity.x -= entity.radius;
        }
      }
    }
  }

  function updateAlertHud() {
    hudAlert.classList.remove("alert-low", "alert-med", "alert-high");
    if (alertLevel >= 75) {
      hudAlert.textContent = `HIGH ${Math.round(alertLevel)}%`;
      hudAlert.classList.add("alert-high");
    } else if (alertLevel >= 25) {
      hudAlert.textContent = `WARN ${Math.round(alertLevel)}%`;
      hudAlert.classList.add("alert-med");
    } else {
      hudAlert.textContent = "LOW";
      hudAlert.classList.add("alert-low");
    }
  }

  function lineIntersectsRect(x1, y1, x2, y2, rect) {
    const steps = 20;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      if (
        px >= rect.x &&
        px <= rect.x + rect.w &&
        py >= rect.y &&
        py <= rect.y + rect.h
      ) {
        return true;
      }
    }
    return false;
  }

  function hasLineOfSight(x1, y1, x2, y2) {
    for (const wall of walls) {
      if (lineIntersectsRect(x1, y1, x2, y2, wall)) return false;
    }
    for (const obs of obstacles) {
      if (lineIntersectsRect(x1, y1, x2, y2, obs)) return false;
    }
    return true;
  }

  function isPlayerDetectedByCamera(cam) {
    const dx = player.x - cam.x;
    const dy = player.y - cam.y;
    const dist = Math.hypot(dx, dy);
    if (dist > cam.range) return false;

    const angleToPlayer = Math.atan2(dy, dx);
    let diff = angleToPlayer - cam.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    if (Math.abs(diff) > cam.fov / 2) return false;
    return hasLineOfSight(cam.x, cam.y, player.x, player.y);
  }

  function lerpAngle(current, target, t) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * t;
  }

  function update(dt) {
    if (gameState !== STATE.PLAYING) return;

    elapsedSeconds += dt;
    hudTime.textContent = formatTime(elapsedSeconds);

    const isSneaking = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const activeMaxSpeed = isSneaking ? player.maxSpeed * 0.55 : player.maxSpeed;

    let moveX = 0;
    let moveY = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) moveY -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) moveY += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) moveX -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) moveX += 1;

    if (moveX !== 0 || moveY !== 0) {
      hasMoved = true;
      const len = Math.hypot(moveX, moveY);
      const dirX = moveX / len;
      const dirY = moveY / len;

      // Accelerate toward target velocity
      const targetVx = dirX * activeMaxSpeed;
      const targetVy = dirY * activeMaxSpeed;
      player.vx += (targetVx - player.vx) * Math.min(1, 14 * dt);
      player.vy += (targetVy - player.vy) * Math.min(1, 14 * dt);

      // Smoothly rotate toward movement direction
      const targetAngle = Math.atan2(dirY, dirX);
      player.angle = lerpAngle(player.angle, targetAngle, Math.min(1, 16 * dt));
    } else {
      // Smooth deceleration
      const decay = Math.max(0, 1 - 14 * dt);
      player.vx *= decay;
      player.vy *= decay;
      if (Math.hypot(player.vx, player.vy) < 4) {
        player.vx = 0;
        player.vy = 0;
      }
    }

    const dx = player.vx * dt;
    const dy = player.vy * dt;

    if (dx !== 0 && !collidesWithSolid(player.x + dx, player.y, player.radius)) {
      player.x += dx;
    } else if (dx !== 0) {
      player.vx = 0;
    }

    if (dy !== 0 && !collidesWithSolid(player.x, player.y + dy, player.radius)) {
      player.y += dy;
    } else if (dy !== 0) {
      player.vy = 0;
    }

    resolveSolidCollisions(player);

    // Update security cameras & detection
    let spotted = false;
    for (const cam of cameras) {
      cam.angle = cam.baseAngle + Math.sin(elapsedSeconds * cam.speed) * cam.sweep;
      if (isPlayerDetectedByCamera(cam)) {
        spotted = true;
      }
    }
    spottedByCamera = spotted;

    // Check high-security danger zones
    inDangerZone = false;
    for (const zone of dangerZones) {
      if (
        player.x >= zone.x &&
        player.x <= zone.x + zone.w &&
        player.y >= zone.y &&
        player.y <= zone.y + zone.h
      ) {
        inDangerZone = true;
        break;
      }
    }

    if (spotted) {
      const detectionRate = isSneaking ? 42 : 75;
      alertLevel = Math.min(100, alertLevel + detectionRate * dt);
    } else if (inDangerZone && !isSneaking) {
      alertLevel = Math.min(100, alertLevel + 18 * dt);
    } else {
      alertLevel = Math.max(0, alertLevel - 28 * dt);
    }

    // Level 2: Moving patrol drones & cycling laser hazards
    if (currentLevel >= 2) {
      for (const drone of patrolDrones) {
        drone.y =
          drone.baseY + Math.sin(elapsedSeconds * drone.speed) * drone.rangeY;
        const dist = Math.hypot(player.x - drone.x, player.y - drone.y);
        if (dist < player.radius + drone.radius + 6) {
          alertLevel = Math.min(100, alertLevel + 90 * dt);
        }
      }

      for (const laser of laserHazards) {
        const cycle = (elapsedSeconds + laser.offset) % laser.period;
        const active = cycle < laser.period * 0.55;
        if (
          active &&
          player.x >= laser.x1 &&
          player.x <= laser.x2 &&
          Math.abs(player.y - laser.y1) < player.radius + 3
        ) {
          alertLevel = Math.min(100, alertLevel + 110 * dt);
        }
      }
    }

    updateAlertHud();

    if (alertLevel >= 100) {
      gameState = STATE.CAUGHT;
      playSfx("alert");
      const failReason = spottedByCamera
        ? "Surveillance cameras locked onto your position."
        : inDangerZone
          ? "Security sensors triggered an alarm in the danger zone."
          : "Automated vault defenses detected your infiltration.";
      setOverlay(
        true,
        "MISSION FAILED // DETECTED",
        `${failReason} Score: ${score.toLocaleString()} • Time: ${formatTime(elapsedSeconds)}`,
        "RETRY MISSION"
      );
    }

    // Check nearby environmental clues
    nearbyClue = null;
    for (const clue of clues) {
      if (Math.hypot(player.x - clue.x, player.y - clue.y) < 38) {
        nearbyClue = clue;
        break;
      }
    }

    if (activeClueTimer > 0) {
      activeClueTimer = Math.max(0, activeClueTimer - dt);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }

    // Check proximity to Vault Door
    const doorCx = vaultDoor.x + vaultDoor.w / 2;
    const doorCy = vaultDoor.y + vaultDoor.h / 2;
    nearVaultDoor =
      !vaultDoor.unlocked &&
      Math.hypot(player.x - doorCx, player.y - doorCy) < 75;

    // Check Vault Core extraction / victory
    if (
      vaultDoor.unlocked &&
      player.x > vaultZone.x &&
      player.x < vaultZone.x + vaultZone.w &&
      player.y > vaultZone.y &&
      player.y < vaultZone.y + vaultZone.h
    ) {
      addLoot(50000);
      addScore(2500);
      playSfx("victory");
      spawnParticles(player.x, player.y, "#10b981", 24);
      gameState = STATE.VICTORY;
      const discoveredCount = clues.filter((c) => c.discovered).length;
      const isLvl1 = currentLevel === 1;
      if (isLvl1 && !level2Unlocked) {
        level2Unlocked = true;
        localStorage.setItem("vault_infiltration_lvl2", "1");
        updateLevelButtons();
      }
      setOverlay(
        true,
        isLvl1
          ? "MISSION SUCCESS // SECTOR 01 CLEARED"
          : "MISSION SUCCESS // VAULT INFILTRATED!",
        `Score: ${score.toLocaleString()} • Loot: $${loot.toLocaleString()} • Time: ${formatTime(elapsedSeconds)} • Clues: ${discoveredCount}/${clues.length}`,
        isLvl1 ? "NEXT: SECTOR 02" : "PLAY AGAIN"
      );
    }
  }

  function drawFloor() {
    ctx.fillStyle = "#06090f";
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Room floor tints & subtle labels
    for (const room of rooms) {
      ctx.fillStyle = room.tint;
      ctx.fillRect(room.x, room.y, room.w, room.h);

      ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(room.label, room.x + 12, room.y + 22);
    }

    // Tactical blueprint grid
    ctx.strokeStyle = "rgba(34, 211, 238, 0.045)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD_W; x += TILE_SIZE) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_H);
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD_H; y += TILE_SIZE) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
      ctx.stroke();
    }

    // Caution threshold at Vault Chamber entrance
    ctx.fillStyle = "rgba(245, 158, 11, 0.18)";
    ctx.fillRect(640, 210, 24, 120);
    ctx.strokeStyle = "rgba(245, 158, 11, 0.5)";
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(640, 210, 24, 120);
    ctx.setLineDash([]);
  }

  function drawVaultZone(timeSec) {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 2.5);

    ctx.fillStyle = `rgba(16, 185, 129, ${0.07 + pulse * 0.05})`;
    ctx.fillRect(vaultZone.x, vaultZone.y, vaultZone.w, vaultZone.h);

    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(vaultZone.x, vaultZone.y, vaultZone.w, vaultZone.h);
    ctx.setLineDash([]);

    // Inner vault pedestal
    const cx = vaultZone.x + vaultZone.w / 2;
    const cy = vaultZone.y + vaultZone.h / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(16, 185, 129, 0.18)";
    ctx.fill();
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#34d399";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("VAULT CORE", cx, cy + 40);
  }

  function drawWalls() {
    for (const wall of walls) {
      // Base wall body
      ctx.fillStyle = "#141c2b";
      ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

      // Subtle top/left highlight for depth
      ctx.strokeStyle = "#2b3952";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
    }
  }

  function drawVaultDoor() {
    if (vaultDoor.unlocked) {
      // Open door indicator
      ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
      ctx.fillRect(vaultDoor.x, vaultDoor.y, vaultDoor.w, vaultDoor.h);
      return;
    }

    // Locked reinforced vault door
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(vaultDoor.x, vaultDoor.y, vaultDoor.w, vaultDoor.h);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.strokeRect(vaultDoor.x, vaultDoor.y, vaultDoor.w, vaultDoor.h);

    // Keypad LED on door
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(vaultDoor.x + 8, vaultDoor.y + vaultDoor.h / 2 - 4, 8, 8);

    if (nearVaultDoor && gameState === STATE.PLAYING) {
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        "[E] KEYPAD",
        vaultDoor.x + vaultDoor.w / 2,
        vaultDoor.y - 8
      );
    }
  }

  function drawObstacles(timeSec) {
    for (const obs of obstacles) {
      if (obs.type === "server") {
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);

        // Blinking server LEDs
        const blink = Math.sin(timeSec * 4 + obs.x) > 0;
        ctx.fillStyle = blink ? "#22d3ee" : "#0e7490";
        ctx.fillRect(obs.x + 8, obs.y + 10, 6, 4);
        ctx.fillStyle = "#10b981";
        ctx.fillRect(obs.x + 8, obs.y + 20, 6, 4);
      } else if (obs.type === "crate") {
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);

        // Diagonal brace
        ctx.beginPath();
        ctx.moveTo(obs.x + 4, obs.y + 4);
        ctx.lineTo(obs.x + obs.w - 4, obs.y + obs.h - 4);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
        ctx.stroke();
      } else {
        // Pillar
        ctx.fillStyle = "#1b2436";
        ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
        ctx.strokeStyle = "#3b4c6b";
        ctx.lineWidth = 2;
        ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      }
    }
  }

  function drawClues(timeSec) {
    for (const clue of clues) {
      const pulse = 0.6 + 0.4 * Math.sin(timeSec * 3.5 + clue.x);
      ctx.save();
      ctx.translate(clue.x, clue.y);

      if (clue.type === "note") {
        // Dropped security memo / datapad
        ctx.fillStyle = clue.discovered ? "#334155" : "#fef3c7";
        ctx.strokeStyle = clue.discovered ? "#64748b" : "#f59e0b";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-8, -10, 16, 20, 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#92400e";
        ctx.fillRect(-5, -5, 10, 2);
        ctx.fillRect(-5, 0, 8, 2);
        ctx.fillRect(-5, 5, 6, 2);
      } else if (clue.type === "symbol") {
        // Glowing floor cipher symbol
        ctx.strokeStyle = clue.discovered
          ? "rgba(56, 189, 248, 0.45)"
          : `rgba(34, 211, 238, ${0.55 + pulse * 0.45})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(10, 8);
        ctx.lineTo(-10, 8);
        ctx.closePath();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 2, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#22d3ee";
        ctx.fill();
      } else if (clue.type === "display") {
        // Digital wall/console display
        ctx.fillStyle = "#091526";
        ctx.strokeStyle = clue.discovered ? "#475569" : "#38bdf8";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-14, -9, 28, 18, 3);
        ctx.fill();
        ctx.stroke();

        // Screen bars
        ctx.fillStyle = clue.discovered ? "#64748b" : "#22d3ee";
        ctx.fillRect(-10, -4, 12, 2);
        ctx.fillStyle = "#10b981";
        ctx.fillRect(-10, 1, 18, 2);
      }

      // Prompt if player is nearby
      if (nearbyClue === clue && gameState === STATE.PLAYING) {
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 10px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("[E] INSPECT", 0, -16);
      }

      ctx.restore();
    }
  }

  function drawTutorialObjective() {
    if (gameState !== STATE.PLAYING) return;

    const hasPart1 = clues.find((c) => c.id === "note-2")?.discovered;
    const hasPart2 = clues.find((c) => c.id === "display-2")?.discovered;
    const cipherCount = (hasPart1 ? 1 : 0) + (hasPart2 ? 1 : 0);

    let stepText = "";
    if (!hasMoved) {
      stepText = "STEP 1/4: Use WASD or Arrow Keys to move through the Airlock";
    } else if (!vaultDoor.unlocked && cipherCount < 2) {
      stepText = `STEP 2/4: Find & inspect [E] both cipher clues (${cipherCount}/2) • Hold SHIFT to sneak`;
    } else if (!vaultDoor.unlocked) {
      stepText = "STEP 3/4: Approach the Vault Door and press [E] to enter code 4729";
    } else {
      stepText = "STEP 4/4: Enter the VAULT CORE to complete Level 1!";
    }

    ctx.save();
    const boxW = 540;
    const boxH = 28;
    const boxX = (WORLD_W - boxW) / 2;
    const boxY = 26;

    ctx.fillStyle = "rgba(9, 13, 20, 0.85)";
    ctx.strokeStyle = "rgba(34, 211, 238, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#22d3ee";
    ctx.font = "600 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(stepText, WORLD_W / 2, boxY + 18);
    ctx.restore();
  }

  function drawClueBanner() {
    if (activeClueTimer <= 0 || !activeClueText) return;

    const alpha = Math.min(1, activeClueTimer * 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    const boxW = 600;
    const boxH = 38;
    const boxX = (WORLD_W - boxW) / 2;
    const boxY = WORLD_H - 66;

    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 13px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(activeClueText, WORLD_W / 2, boxY + 23);
    ctx.restore();
  }

  function drawDangerZones(timeSec) {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4);
    for (const zone of dangerZones) {
      const isInside =
        player.x >= zone.x &&
        player.x <= zone.x + zone.w &&
        player.y >= zone.y &&
        player.y <= zone.y + zone.h;

      ctx.fillStyle = isInside
        ? `rgba(239, 68, 68, ${0.12 + pulse * 0.08})`
        : "rgba(239, 68, 68, 0.05)";
      ctx.fillRect(zone.x, zone.y, zone.w, zone.h);

      ctx.strokeStyle = isInside
        ? "#ef4444"
        : "rgba(239, 68, 68, 0.35)";
      ctx.lineWidth = isInside ? 2 : 1;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
      ctx.setLineDash([]);

      ctx.fillStyle = isInside
        ? "rgba(248, 113, 113, 0.9)"
        : "rgba(239, 68, 68, 0.4)";
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(zone.label, zone.x + 6, zone.y + 13);
    }
  }

  function drawDangerWarning(timeSec) {
    if (gameState !== STATE.PLAYING) return;
    if (!spottedByCamera && !inDangerZone) return;

    const blink = 0.65 + 0.35 * Math.sin(timeSec * 10);
    ctx.save();
    ctx.globalAlpha = blink;

    const msg = spottedByCamera
      ? "⚠ WARNING: SPOTTED BY SECURITY CAMERA!"
      : "⚠ DANGER ZONE: HOLD [SHIFT] TO SNEAK";

    const boxW = 360;
    const boxH = 26;
    const boxX = (WORLD_W - boxW) / 2;
    const boxY = 60;

    ctx.fillStyle = spottedByCamera
      ? "rgba(127, 29, 29, 0.92)"
      : "rgba(120, 53, 15, 0.9)";
    ctx.strokeStyle = spottedByCamera ? "#ef4444" : "#f59e0b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fef2f2";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(msg, WORLD_W / 2, boxY + 17);
    ctx.restore();
  }

  function drawLevel2Hazards() {
    if (currentLevel < 2) return;

    // Cycling laser beams
    for (const laser of laserHazards) {
      const cycle = (elapsedSeconds + laser.offset) % laser.period;
      const active = cycle < laser.period * 0.55;

      ctx.beginPath();
      ctx.moveTo(laser.x1, laser.y1);
      ctx.lineTo(laser.x2, laser.y2);
      if (active) {
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 3;
        ctx.shadowColor = "#ef4444";
        ctx.shadowBlur = 10;
      } else {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.2)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
    }

    // Moving patrol drones
    for (const drone of patrolDrones) {
      ctx.beginPath();
      ctx.arc(drone.x, drone.y, drone.radius + 6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(239, 68, 68, 0.14)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(drone.x, drone.y, drone.radius, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ef4444";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(drone.x, drone.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#f87171";
      ctx.fill();
    }
  }

  function drawCameras() {
    for (const cam of cameras) {
      const spotted = isPlayerDetectedByCamera(cam);

      // Vision cone
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cam.x, cam.y);
      ctx.arc(
        cam.x,
        cam.y,
        cam.range,
        cam.angle - cam.fov / 2,
        cam.angle + cam.fov / 2
      );
      ctx.closePath();

      const grad = ctx.createRadialGradient(
        cam.x,
        cam.y,
        10,
        cam.x,
        cam.y,
        cam.range
      );
      if (spotted) {
        grad.addColorStop(0, "rgba(239, 68, 68, 0.38)");
        grad.addColorStop(1, "rgba(239, 68, 68, 0.02)");
      } else {
        grad.addColorStop(0, "rgba(245, 158, 11, 0.22)");
        grad.addColorStop(1, "rgba(245, 158, 11, 0.02)");
      }
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      // Camera housing
      ctx.beginPath();
      ctx.arc(cam.x, cam.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = spotted ? "#ef4444" : "#f59e0b";
      ctx.stroke();

      // Lens indicator
      ctx.beginPath();
      ctx.arc(
        cam.x + Math.cos(cam.angle) * 5,
        cam.y + Math.sin(cam.angle) * 5,
        2.5,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = spotted ? "#ef4444" : "#fbbf24";
      ctx.fill();
    }
  }

  function drawPlayer(timeSec) {
    // Stealth vision aura
    const aura = ctx.createRadialGradient(
      player.x,
      player.y,
      4,
      player.x,
      player.y,
      105
    );
    aura.addColorStop(0, "rgba(34, 211, 238, 0.24)");
    aura.addColorStop(1, "rgba(34, 211, 238, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 105, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);

    // Subtle idle/movement pulse
    const pulse = 1 + 0.03 * Math.sin(timeSec * 5);
    ctx.scale(pulse, pulse);

    // Drop shadow
    ctx.beginPath();
    ctx.arc(0, 2, player.radius + 1, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fill();

    // Tactical backpack / rig (behind character)
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-player.radius - 2, -7, 7, 14, 3);
    ctx.fill();
    ctx.stroke();

    // Shoulders / tactical suit
    ctx.beginPath();
    ctx.ellipse(0, 0, player.radius - 2, player.radius + 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#1e293b";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#38bdf8";
    ctx.stroke();

    // Head / hood
    ctx.beginPath();
    ctx.arc(2, 0, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = "#0f172a";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#64748b";
    ctx.stroke();

    // Glowing stealth visor
    ctx.shadowColor = "#22d3ee";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#22d3ee";
    ctx.beginPath();
    ctx.roundRect(6, -5.5, 5, 11, 2.5);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Visor highlight
    ctx.fillStyle = "#ecfeff";
    ctx.fillRect(8, -3.5, 1.5, 7);

    ctx.restore();
  }

  function drawVignette() {
    const vignette = ctx.createRadialGradient(
      WORLD_W / 2,
      WORLD_H / 2,
      WORLD_H * 0.35,
      WORLD_W / 2,
      WORLD_H / 2,
      WORLD_W * 0.72
    );
    vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
    vignette.addColorStop(1, "rgba(2, 6, 14, 0.62)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  function render(timestamp) {
    const timeSec = timestamp / 1000;
    drawFloor();
    drawDangerZones(timeSec);
    drawVaultZone(timeSec);
    drawWalls();
    drawVaultDoor();
    drawObstacles(timeSec);
    drawLevel2Hazards();
    drawClues(timeSec);
    drawCameras();
    drawPlayer(timeSec);
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawVignette();
    drawTutorialObjective();
    drawDangerWarning(timeSec);
    drawClueBanner();
  }

  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    update(dt);
    render(timestamp);
    requestAnimationFrame(loop);
  }

  function updateKeypadDisplay(statusText = "ENTER 4-DIGIT CIPHER", statusClass = "") {
    const padded = keypadInput.padEnd(4, "_").split("").join(" ");
    keypadDisplay.textContent = padded;
    keypadStatus.textContent = statusText;
    keypadStatus.className = "keypad-status" + (statusClass ? ` ${statusClass}` : "");
  }

  function openKeypad() {
    gameState = STATE.KEYPAD;
    keys.clear();
    keypadInput = "";
    updateKeypadDisplay();
    keypadModal.classList.remove("hidden");
  }

  function closeKeypad() {
    if (gameState === STATE.KEYPAD) {
      keypadModal.classList.add("hidden");
      gameState = STATE.PLAYING;
    }
  }

  function handleKeypadInput(key) {
    if (gameState !== STATE.KEYPAD) return;

    if (key === "CLR") {
      keypadInput = "";
      updateKeypadDisplay();
    } else if (key === "ENT") {
      if (keypadInput === vaultDoor.code) {
        vaultDoor.unlocked = true;
        addLoot(10000);
        addScore(1000);
        playSfx("unlock");
        spawnParticles(
          vaultDoor.x + vaultDoor.w / 2,
          vaultDoor.y + vaultDoor.h / 2,
          "#10b981",
          20
        );
        updateKeypadDisplay("ACCESS GRANTED", "success");
        activeClueText = "VAULT UNLOCKED (+$10,000)! Reach the Vault Core.";
        activeClueTimer = 4;
        setTimeout(() => {
          closeKeypad();
        }, 550);
      } else {
        keypadInput = "";
        playSfx("error");
        updateKeypadDisplay("ACCESS DENIED", "error");
      }
    } else if (/^\d$/.test(key) && keypadInput.length < 4) {
      keypadInput += key;
      playSfx("keypad");
      updateKeypadDisplay();
    }
  }

  // Event Listeners
  window.addEventListener("keydown", (e) => {
    if (gameState === STATE.KEYPAD) {
      if (e.key >= "0" && e.key <= "9") {
        handleKeypadInput(e.key);
      } else if (e.code === "Backspace") {
        keypadInput = keypadInput.slice(0, -1);
        updateKeypadDisplay();
      } else if (e.code === "Enter") {
        handleKeypadInput("ENT");
      } else if (e.code === "Escape") {
        closeKeypad();
      }
      return;
    }

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
    if (e.code === "KeyE" && gameState === STATE.PLAYING) {
      if (nearVaultDoor) {
        openKeypad();
        return;
      }
      if (nearbyClue) {
        if (!nearbyClue.discovered) {
          addScore(250);
        }
        nearbyClue.discovered = true;
        playSfx("clue");
        spawnParticles(nearbyClue.x, nearbyClue.y, "#22d3ee", 14);
        activeClueText = nearbyClue.text;
        activeClueTimer = 5;
        renderCollectedClues();
      }
    }
    if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
    }
  });

  document.querySelectorAll(".kp-btn").forEach((btn) => {
    btn.addEventListener("click", () => handleKeypadInput(btn.dataset.key));
  });
  btnKeypadClose.addEventListener("click", closeKeypad);

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
  });

  btnStart.addEventListener("click", startGame);
  btnPause.addEventListener("click", togglePause);
  btnRestart.addEventListener("click", () => {
    resetMission(currentLevel);
    gameState = STATE.PLAYING;
    setOverlay(false);
    btnPause.textContent = "PAUSE";
  });
  btnLvl1.addEventListener("click", () => {
    resetMission(1);
    gameState = STATE.PLAYING;
    setOverlay(false);
  });
  btnLvl2.addEventListener("click", () => {
    if (!level2Unlocked) return;
    resetMission(2);
    gameState = STATE.PLAYING;
    setOverlay(false);
  });
  window.addEventListener("resize", resizeCanvas);

  // Initialize
  updateLevelButtons();
  resizeCanvas();
  requestAnimationFrame(loop);
})();
