(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlaySubtitle = document.getElementById("overlay-subtitle");
  const btnStart = document.getElementById("btn-start");
  const btnPause = document.getElementById("btn-pause");
  const hudTime = document.getElementById("hud-time");

  // Logical game resolution (16:9)
  const WORLD_W = 960;
  const WORLD_H = 540;
  const TILE_SIZE = 40;

  const STATE = {
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
  };

  let gameState = STATE.MENU;
  let elapsedSeconds = 0;
  let lastTimestamp = 0;

  const keys = new Set();

  // Basic player placeholder
  const player = {
    x: 100,
    y: WORLD_H / 2,
    radius: 14,
    speed: 220,
    color: "#22d3ee",
  };

  // Basic room/wall layout for Phase 1
  const walls = [
    // Outer boundary walls
    { x: 0, y: 0, w: WORLD_W, h: 20 },
    { x: 0, y: WORLD_H - 20, w: WORLD_W, h: 20 },
    { x: 0, y: 0, w: 20, h: WORLD_H },
    { x: WORLD_W - 20, y: 0, w: 20, h: WORLD_H },
    // Interior partition walls (corridor & vault room)
    { x: 260, y: 20, w: 20, h: 190 },
    { x: 260, y: 330, w: 20, h: 190 },
    { x: 640, y: 20, w: 20, h: 150 },
    { x: 640, y: 370, w: 20, h: 150 },
  ];

  // Vault target zone placeholder
  const vaultZone = {
    x: 740,
    y: 190,
    w: 140,
    h: 160,
  };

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

  function startGame() {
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

  function collidesWithWalls(nx, ny, radius) {
    for (const wall of walls) {
      const closestX = Math.max(wall.x, Math.min(nx, wall.x + wall.w));
      const closestY = Math.max(wall.y, Math.min(ny, wall.y + wall.h));
      const dx = nx - closestX;
      const dy = ny - closestY;
      if (dx * dx + dy * dy < radius * radius) {
        return true;
      }
    }
    return false;
  }

  function update(dt) {
    if (gameState !== STATE.PLAYING) return;

    elapsedSeconds += dt;
    hudTime.textContent = formatTime(elapsedSeconds);

    let moveX = 0;
    let moveY = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) moveY -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) moveY += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) moveX -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) moveX += 1;

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      const vx = (moveX / len) * player.speed * dt;
      const vy = (moveY / len) * player.speed * dt;

      if (!collidesWithWalls(player.x + vx, player.y, player.radius)) {
        player.x += vx;
      }
      if (!collidesWithWalls(player.x, player.y + vy, player.radius)) {
        player.y += vy;
      }
    }
  }

  function drawGrid() {
    ctx.strokeStyle = "rgba(34, 211, 238, 0.06)";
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
  }

  function drawVaultZone() {
    ctx.fillStyle = "rgba(16, 185, 129, 0.1)";
    ctx.fillRect(vaultZone.x, vaultZone.y, vaultZone.w, vaultZone.h);

    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(vaultZone.x, vaultZone.y, vaultZone.w, vaultZone.h);
    ctx.setLineDash([]);

    ctx.fillStyle = "#10b981";
    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      "VAULT CORE",
      vaultZone.x + vaultZone.w / 2,
      vaultZone.y + vaultZone.h / 2 + 4
    );
  }

  function drawWalls() {
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.5;

    for (const wall of walls) {
      ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
      ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
    }
  }

  function drawPlayer() {
    // Outer glow
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(34, 211, 238, 0.18)";
    ctx.fill();

    // Player body
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
    ctx.fillStyle = player.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ecfeff";
    ctx.stroke();
  }

  function render() {
    ctx.fillStyle = "#070b11";
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    drawGrid();
    drawVaultZone();
    drawWalls();
    drawPlayer();
  }

  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Event Listeners
  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  btnStart.addEventListener("click", startGame);
  btnPause.addEventListener("click", togglePause);
  window.addEventListener("resize", resizeCanvas);

  // Initialize
  resizeCanvas();
  requestAnimationFrame(loop);
})();
