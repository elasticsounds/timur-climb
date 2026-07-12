(() => {
  "use strict";

  const canvas = document.querySelector("#gameCanvas");
  const ctx = canvas.getContext("2d");
  const startScreen = document.querySelector("#startScreen");
  const messageScreen = document.querySelector("#messageScreen");
  const messageKicker = document.querySelector("#messageKicker");
  const messageTitle = document.querySelector("#messageTitle");
  const messageCopy = document.querySelector("#messageCopy");
  const continueButton = document.querySelector("#continueButton");
  const startButton = document.querySelector("#startButton");
  const pauseButton = document.querySelector("#pauseButton");
  const soundButton = document.querySelector("#soundButton");

  const VIEW_W = canvas.width;
  const VIEW_H = canvas.height;
  const TAU = Math.PI * 2;
  const keys = new Set();
  const pressed = new Set();

  ctx.imageSmoothingEnabled = false;

  const levels = [
    {
      name: "RUGOVA WARM-UP",
      subtitle: "Find your mountain legs.",
      summit: "The Rugova ridge is yours.",
      height: 1250,
      platforms: 13,
      goats: 2,
      wind: 0,
      ice: 0,
      palette: {
        sky: "#76c8c9",
        haze: "#9ad8cf",
        far: "#557f83",
        mountain: "#354d54",
        rock: "#574f43",
        rockDark: "#302f2d",
        ledge: "#d8d4b4",
        cloud: "#f4eed5",
      },
    },
    {
      name: "SHARR HIGH PATH",
      subtitle: "Longer gaps. Faster goats.",
      summit: "The Sharr peaks salute you.",
      height: 1350,
      platforms: 15,
      goats: 3,
      wind: 12,
      ice: 0,
      palette: {
        sky: "#efad68",
        haze: "#f6ce8e",
        far: "#9e6c5c",
        mountain: "#674c50",
        rock: "#5b4742",
        rockDark: "#332b30",
        ledge: "#e0c28f",
        cloud: "#fff0cf",
      },
    },
    {
      name: "BALKAN WINDWALL",
      subtitle: "The wind has other plans.",
      summit: "No gust could turn Timur back.",
      height: 1650,
      platforms: 17,
      goats: 4,
      wind: 46,
      ice: 0,
      palette: {
        sky: "#6e91af",
        haze: "#9db1bd",
        far: "#52687a",
        mountain: "#3d4856",
        rock: "#4b4c4e",
        rockDark: "#292d34",
        ledge: "#c8c4ae",
        cloud: "#e9e7db",
      },
    },
    {
      name: "ACCURSED LEDGES",
      subtitle: "Thin ice. Narrow choices.",
      summit: "You mastered the frozen ledges.",
      height: 1960,
      platforms: 19,
      goats: 5,
      wind: -58,
      ice: 0.52,
      palette: {
        sky: "#8eb8cc",
        haze: "#c3d9df",
        far: "#718b9b",
        mountain: "#4a5d69",
        rock: "#48525a",
        rockDark: "#252d35",
        ledge: "#e4f2ec",
        cloud: "#f5f6e8",
      },
    },
    {
      name: "DARDANIA SUMMIT",
      subtitle: "One final climb above the clouds.",
      summit: "Timur stands at the top of the world.",
      height: 2230,
      platforms: 21,
      goats: 6,
      wind: 72,
      ice: 0.68,
      palette: {
        sky: "#2d4168",
        haze: "#667695",
        far: "#33415f",
        mountain: "#293341",
        rock: "#39434b",
        rockDark: "#151c26",
        ledge: "#dceceb",
        cloud: "#dce3df",
      },
    },
  ];

  const game = {
    state: "menu",
    levelIndex: 0,
    world: null,
    player: null,
    cameraY: 0,
    elapsed: 0,
    levelTime: 0,
    shake: 0,
    flash: 0,
    toast: "",
    toastTime: 0,
    lastTime: performance.now(),
    particles: [],
    weather: [],
  };

  const sound = {
    enabled: true,
    context: null,
    init() {
      if (!this.context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) this.context = new AudioContext();
      }
      if (this.context?.state === "suspended") this.context.resume();
    },
    tone(frequency, duration = 0.08, type = "square", volume = 0.035, delay = 0) {
      if (!this.enabled || !this.context) return;
      const at = this.context.currentTime + delay;
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, at);
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      oscillator.connect(gain).connect(this.context.destination);
      oscillator.start(at);
      oscillator.stop(at + duration);
    },
    jump() {
      this.tone(180, 0.09, "square", 0.03);
      this.tone(270, 0.06, "square", 0.025, 0.045);
    },
    grapple() {
      this.tone(520, 0.06, "square", 0.025);
      this.tone(740, 0.08, "square", 0.022, 0.05);
    },
    release() {
      this.tone(260, 0.05, "square", 0.02);
    },
    goat() {
      this.tone(150, 0.12, "sawtooth", 0.028);
      this.tone(110, 0.16, "square", 0.02, 0.08);
    },
    checkpoint() {
      [392, 523, 659].forEach((note, index) => this.tone(note, 0.13, "square", 0.025, index * 0.09));
    },
    summit() {
      [392, 523, 659, 784].forEach((note, index) => this.tone(note, 0.18, "square", 0.03, index * 0.11));
    },
  };

  function mulberry32(seed) {
    return function random() {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function lerp(from, to, amount) {
    return from + (to - from) * amount;
  }

  function approach(value, target, amount) {
    return value < target ? Math.min(value + amount, target) : Math.max(value - amount, target);
  }

  const routePlans = [
    ["step", "jump2", "step", "swing", "step", "jump3", "step", "swing", "step"],
    ["jump3", "step", "swing", "step", "jump3", "step", "swing", "step", "jump2"],
    ["step", "jump3", "swing", "step", "double", "jump3", "step", "swing", "jump2", "step", "step"],
    ["jump3", "step", "swing", "jump2", "double", "step", "jump3", "swing", "step", "double", "jump2", "step"],
    ["step", "jump3", "swing", "double", "jump2", "step", "swing", "jump3", "double", "step", "jump3", "swing", "step"],
  ];

  function createWorld(levelIndex) {
    const def = levels[levelIndex];
    const random = mulberry32(8407 + levelIndex * 991);
    const world = {
      width: VIEW_W,
      height: def.height,
      platforms: [],
      anchors: [],
      goats: [],
      mountainLeft: [],
      mountainRight: [],
      grappleSections: [],
      summitIndex: 0,
    };

    const startY = def.height - 92;
    const makeTeeth = (width) => {
      const teeth = [];
      const teethCount = Math.max(3, Math.floor(width / 34));
      for (let tooth = 0; tooth <= teethCount; tooth += 1) teeth.push(Math.round((random() - 0.5) * 9));
      return teeth;
    };

    let previous = {
      x: VIEW_W / 2 - 190,
      rawY: 0,
      w: 380,
      h: 28,
      index: 0,
      checkpoint: true,
      icy: false,
      pattern: "start",
      teeth: makeTeeth(380),
    };
    world.platforms.push(previous);

    const addPlatform = ({ x, width, gain, pattern }) => {
      const platform = {
        x: Math.round(clamp(x, 45, VIEW_W - width - 45)),
        rawY: previous.rawY - gain,
        w: Math.round(width),
        h: 24 + Math.floor(random() * 13),
        index: world.platforms.length,
        checkpoint: false,
        icy: def.ice > 0 && world.platforms.length > 2 && random() < def.ice,
        pattern,
        teeth: makeTeeth(width),
      };
      world.platforms.push(platform);
      previous = platform;
      return platform;
    };

    routePlans[levelIndex].forEach((pattern) => {
      if (pattern === "step") {
        const width = clamp(205 - levelIndex * 9 - random() * 35, 145, 205);
        const previousCenter = previous.x + previous.w / 2;
        let direction = random() > 0.5 ? 1 : -1;
        if (previousCenter < 260) direction = 1;
        if (previousCenter > VIEW_W - 260) direction = -1;
        const x = previousCenter - width / 2 + direction * (72 + random() * 76);
        addPlatform({ x, width, gain: 70, pattern: "step" });
        return;
      }

      if (pattern.startsWith("jump")) {
        const count = Number(pattern.slice(-1));
        const width = levelIndex === 0
          ? 158 - random() * 4
          : clamp(112 - levelIndex * 4 - random() * 10, 82, 112);
        const gap = levelIndex === 0
          ? 24 + random() * 4
          : 43 + levelIndex * 3 + random() * 11;
        const previousCenter = previous.x + previous.w / 2;
        let direction = previousCenter < VIEW_W / 2 ? 1 : -1;
        const projectedEdge = direction > 0
          ? previous.x + previous.w + count * (width + gap)
          : previous.x - count * (width + gap);
        if (projectedEdge > VIEW_W - 42 || projectedEdge < 42) direction *= -1;
        for (let ledge = 0; ledge < count; ledge += 1) {
          const x = direction > 0 ? previous.x + previous.w + gap : previous.x - width - gap;
          addPlatform({ x, width, gain: 20, pattern: "jumpChain" });
        }
        return;
      }

      if (pattern === "swing" || pattern === "double") {
        const from = previous;
        const width = pattern === "double"
          ? 205 - levelIndex * 3
          : levelIndex === 0 ? 240 : 190 - levelIndex * 4;
        const fromCenter = from.x + from.w / 2;
        const targetX = fromCenter < VIEW_W / 2 ? VIEW_W - width - 115 : 115;
        const target = addPlatform({
          x: targetX,
          width,
          gain: pattern === "double" ? 340 : levelIndex === 0 ? 175 : 250,
          pattern: pattern === "double" ? "doubleLanding" : "swingLanding",
        });
        world.grappleSections.push({ type: pattern, fromIndex: from.index, toIndex: target.index });
      }
    });

    const summitWidth = 310;
    const summit = addPlatform({
      x: previous.x + previous.w / 2 - summitWidth / 2,
      width: summitWidth,
      gain: 80,
      pattern: "summit",
    });
    world.summitIndex = summit.index;

    const totalRawClimb = -summit.rawY;
    const verticalScale = (startY - 130) / totalRawClimb;
    world.platforms.forEach((platform) => {
      platform.y = Math.round(startY + platform.rawY * verticalScale);
      delete platform.rawY;
    });

    let lastCheckpoint = 0;
    world.platforms.slice(1, -1).forEach((platform) => {
      if (platform.index - lastCheckpoint >= 5 && platform.pattern !== "jumpChain") {
        platform.checkpoint = true;
        platform.w = Math.max(platform.w, 220);
        platform.x = clamp(platform.x, 45, VIEW_W - platform.w - 45);
        platform.teeth = makeTeeth(platform.w);
        lastCheckpoint = platform.index;
      }
    });

    world.grappleSections.forEach((section, sectionIndex) => {
      const from = world.platforms[section.fromIndex];
      const target = world.platforms[section.toIndex];
      const fromCenter = from.x + from.w / 2;
      const targetCenter = target.x + target.w / 2;
      if (section.type === "swing") {
        world.anchors.push({
          x: Math.round(lerp(fromCenter, targetCenter, levelIndex === 0 ? 0.44 : 0.47)),
          y: Math.round(target.y - (levelIndex === 0 ? 70 : 92)),
          platformIndex: target.index,
          sectionIndex,
          order: 1,
          pulse: random() * TAU,
        });
      } else {
        world.anchors.push({
          x: Math.round(lerp(fromCenter, targetCenter, 0.3)),
          y: Math.round(lerp(from.y, target.y, 0.32) - 45),
          platformIndex: target.index,
          sectionIndex,
          order: 1,
          pulse: random() * TAU,
        });
        world.anchors.push({
          x: Math.round(lerp(fromCenter, targetCenter, 0.67)),
          y: Math.round(target.y - 105),
          platformIndex: target.index,
          sectionIndex,
          order: 2,
          pulse: random() * TAU,
        });
      }
    });

    const goatCandidates = world.platforms
      .slice(2, -1)
      .filter((platform) => !platform.checkpoint && platform.w >= 135);
    for (let count = 0; count < def.goats && goatCandidates.length; count += 1) {
      const candidateIndex = Math.floor(((count + 0.45 + random() * 0.3) / def.goats) * goatCandidates.length);
      const platform = goatCandidates.splice(clamp(candidateIndex, 0, goatCandidates.length - 1), 1)[0];
      world.goats.push({
        platformIndex: platform.index,
        x: platform.x + 18 + random() * Math.max(8, platform.w - 72),
        y: platform.y - 29,
        w: 40,
        h: 29,
        dir: random() > 0.5 ? 1 : -1,
        speed: 34 + levelIndex * 6 + random() * 17,
        phase: random() * TAU,
        angry: 0,
      });
    }

    world.platforms.forEach((platform, index) => {
      const randomLeft = 82 + random() * 48;
      const randomRight = 85 + random() * 58;
      const taper = 1 - index / Math.max(1, world.platforms.length - 1);
      world.mountainLeft.push({
        x: clamp(platform.x - randomLeft - taper * 55, 0, VIEW_W - 140),
        y: platform.y + 18,
      });
      world.mountainRight.push({
        x: clamp(platform.x + platform.w + randomRight + taper * 55, 140, VIEW_W),
        y: platform.y + 18,
      });
    });

    return world;
  }

  function createPlayer(world) {
    const start = world.platforms[0];
    return {
      x: start.x + start.w / 2 - 15,
      y: start.y - 47,
      previousY: start.y - 47,
      w: 30,
      h: 47,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      platformIndex: 0,
      coyote: 0.1,
      jumpBuffer: 0,
      checkpointIndex: 0,
      highestPlatformIndex: 0,
      grip: 3,
      invulnerable: 0,
      runCycle: 0,
      seenSwingHint: false,
      releaseGrace: 0,
      grapple: {
        active: false,
        anchor: null,
        ropeLength: 0,
        retry: 0,
        blockedUntilRelease: false,
      },
    };
  }

  function setupLevel(index) {
    game.levelIndex = index;
    game.world = createWorld(index);
    game.player = createPlayer(game.world);
    game.cameraY = Math.max(0, game.world.height - VIEW_H);
    game.levelTime = 0;
    game.particles = [];
    game.weather = Array.from({ length: 42 }, (_, item) => ({
      x: (item * 83 + index * 41) % VIEW_W,
      y: (item * 151 + 30) % VIEW_H,
      speed: 22 + (item % 7) * 7,
      size: 2 + (item % 3),
    }));
    game.toast = levels[index].name;
    game.toastTime = 2.2;
  }

  function beginGame() {
    sound.init();
    setupLevel(0);
    game.state = "playing";
    startScreen.classList.add("hidden");
    messageScreen.classList.add("hidden");
    pauseButton.classList.remove("hidden");
    canvas.focus?.();
  }

  function showMessage(kicker, title, copy, buttonText) {
    messageKicker.textContent = kicker;
    messageTitle.innerHTML = title;
    messageCopy.textContent = copy;
    continueButton.textContent = buttonText;
    messageScreen.classList.remove("hidden");
  }

  function pauseGame() {
    if (game.state === "playing") {
      game.state = "paused";
      showMessage("ROPE CHECK", "CLIMB<br>PAUSED", "Catch your breath. The mountain will wait.", "KEEP CLIMBING");
    } else if (game.state === "paused") {
      game.state = "playing";
      messageScreen.classList.add("hidden");
      game.lastTime = performance.now();
    }
  }

  function completeLevel() {
    if (game.state !== "playing") return;
    game.state = game.levelIndex === levels.length - 1 ? "complete" : "levelComplete";
    sound.summit();
    burst(game.player.x + game.player.w / 2, game.player.y, "#f1b52c", 30, 250);
    if (game.state === "complete") {
      showMessage(
        "ALL FIVE SUMMITS CLEARED",
        "TIMUR<br>TRIUMPHED!",
        `From Kosovo to the highest peak—five mountains conquered in ${formatTime(game.elapsed)}. The goats are impressed.`,
        "CLIMB AGAIN",
      );
    } else {
      showMessage(
        `MOUNTAIN ${game.levelIndex + 1} OF ${levels.length} CLEARED`,
        "NICE<br>CLIMB!",
        `${levels[game.levelIndex].summit} Time: ${formatTime(game.levelTime)}. The next mountain is steeper.`,
        "NEXT MOUNTAIN",
      );
    }
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${minutes}:${remainder}`;
  }

  function nearestAnchor() {
    const player = game.player;
    const px = player.x + player.w / 2;
    const py = player.y + player.h * 0.4;
    let best = null;
    let bestScore = Infinity;
    game.world.anchors.forEach((anchor) => {
      const section = game.world.grappleSections[anchor.sectionIndex];
      if (player.highestPlatformIndex < section.fromIndex) return;
      const dx = anchor.x - px;
      const dy = anchor.y - py;
      const distance = Math.hypot(dx, dy);
      if (distance > 540 || dy > 110) return;
      const score = distance + Math.max(0, dy) * 1.5;
      if (score < bestScore) {
        best = anchor;
        bestScore = score;
      }
    });
    return best;
  }

  function attachGrapple(showMiss = false) {
    const grapple = game.player.grapple;
    if (grapple.active || grapple.blockedUntilRelease) return false;
    grapple.retry = 0.16;
    const anchor = nearestAnchor();
    if (!anchor) {
      if (showMiss) {
        game.toast = "NO GRAPPLE RING IN RANGE";
        game.toastTime = 0.8;
        sound.tone(90, 0.08, "square", 0.02);
      }
      return false;
    }
    sound.grapple();
    grapple.active = true;
    grapple.anchor = anchor;
    const px = game.player.x + game.player.w / 2;
    const py = game.player.y + game.player.h * 0.4;
    grapple.ropeLength = Math.max(92, Math.hypot(anchor.x - px, anchor.y - py));
    for (let index = 0; index < 7; index += 1) {
      const amount = index / 6;
      addParticle(lerp(px, anchor.x, amount), lerp(py, anchor.y, amount), "#f1b52c", 0, 0, 0.25 + amount * 0.2);
    }
    return true;
  }

  function releaseGrapple(playSound = true) {
    const player = game.player;
    const grapple = player.grapple;
    if (!grapple.active) return;
    if (playSound && !player.grounded) {
      const risingSpeed = Math.max(0, -player.vy);
      const releaseLift = clamp(105 + Math.abs(player.vx) * 0.34 + risingSpeed * 0.2, 120, 285);
      player.vy -= releaseLift;
      player.vx *= 1.08;
      player.releaseGrace = 0.46;
      burst(player.x + player.w / 2, player.y + player.h * 0.4, "#f1b52c", 7, 105);
      if (releaseLift > 220) {
        game.toast = "MOMENTUM LAUNCH!";
        game.toastTime = 0.75;
      }
    }
    grapple.active = false;
    grapple.anchor = null;
    if (playSound) sound.release();
  }

  function addParticle(x, y, color, vx, vy, life = 0.6, size = 5) {
    game.particles.push({ x, y, color, vx, vy, life, maxLife: life, size });
  }

  function burst(x, y, color, count = 12, power = 170) {
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * TAU + Math.random() * 0.3;
      const speed = power * (0.35 + Math.random() * 0.7);
      addParticle(x, y, index % 3 === 0 ? "#fff4d3" : color, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.5 + Math.random() * 0.7, 4 + Math.random() * 5);
    }
  }

  function resetToCheckpoint(message = "BACK TO THE LAST FLAG") {
    const player = game.player;
    const platform = game.world.platforms[player.checkpointIndex];
    player.x = platform.x + platform.w / 2 - player.w / 2;
    player.y = platform.y - player.h - 2;
    player.previousY = player.y;
    player.vx = 0;
    player.vy = 0;
    releaseGrapple(false);
    player.grapple.blockedUntilRelease = keys.has("Space");
    player.grounded = true;
    player.platformIndex = platform.index;
    player.grip = 3;
    player.invulnerable = 1.2;
    game.cameraY = clamp(player.y - VIEW_H * 0.58, 0, game.world.height - VIEW_H);
    game.toast = message;
    game.toastTime = 1.7;
    game.flash = 0.35;
  }

  function updatePlayer(dt) {
    const player = game.player;
    const def = levels[game.levelIndex];
    const wasGrounded = player.grounded;
    const previousBottom = player.y + player.h;
    player.previousY = player.y;
    player.invulnerable = Math.max(0, player.invulnerable - dt);
    player.releaseGrace = Math.max(0, player.releaseGrace - dt);
    player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
    player.grapple.retry = Math.max(0, player.grapple.retry - dt);
    if (pressed.has("ArrowUp")) player.jumpBuffer = 0.13;
    if (keys.has("Space")) {
      if (!player.grapple.active && player.grapple.retry <= 0) attachGrapple(pressed.has("Space"));
    } else {
      releaseGrapple();
      player.grapple.blockedUntilRelease = false;
    }

    const movingLeft = keys.has("ArrowLeft");
    const movingRight = keys.has("ArrowRight");
    const direction = Number(movingRight) - Number(movingLeft);
    if (direction) player.facing = direction;

    const acceleration = player.grounded ? 1480 : 810;
    player.vx += direction * acceleration * dt;
    const maxSpeed = player.grapple.active
      ? 460
      : player.releaseGrace > 0 ? 560 : player.grounded ? 270 : 360;
    player.vx = clamp(player.vx, -maxSpeed, maxSpeed);

    const currentPlatform = game.world.platforms[player.platformIndex];
    const onIce = player.grounded && currentPlatform?.icy;
    if (!direction && player.grounded) {
      player.vx = approach(player.vx, 0, (onIce ? 145 : 1750) * dt);
    } else if (!direction && !player.grounded) {
      player.vx *= Math.pow(0.995, dt * 60);
    }

    player.coyote = player.grounded ? 0.105 : Math.max(0, player.coyote - dt);
    if (player.jumpBuffer > 0 && player.coyote > 0) {
      player.vy = -650;
      player.grounded = false;
      player.coyote = 0;
      player.jumpBuffer = 0;
      sound.jump();
      for (let index = 0; index < 7; index += 1) {
        addParticle(player.x + player.w / 2, player.y + player.h, onIce ? "#dceceb" : "#b69b72", (Math.random() - 0.5) * 95, 25 + Math.random() * 65, 0.35 + Math.random() * 0.2, 3 + Math.random() * 4);
      }
    }

    player.vx += def.wind * dt * (player.grounded ? 0.2 : 1);
    player.vy = Math.min(1040, player.vy + 1710 * dt);

    if (player.grapple.active && player.grapple.anchor) {
      const anchor = player.grapple.anchor;
      const px = player.x + player.w / 2;
      const py = player.y + player.h * 0.4;
      const radialX = px - anchor.x;
      const radialY = py - anchor.y;
      const distance = Math.max(0.001, Math.hypot(radialX, radialY));
      const tangentX = -radialY / distance;
      const tangentY = radialX / distance;
      const target = game.world.platforms[anchor.platformIndex];
      const targetDirection = Math.sign(target.x + target.w / 2 - px) || player.facing;
      const pumpDirection = direction || targetDirection;
      const tangentSign = Math.sign(pumpDirection * tangentX) || 1;
      const swingAssist = direction ? 940 : game.levelIndex === 0 ? 260 : 130;
      player.vx += tangentX * tangentSign * swingAssist * dt;
      player.vy += tangentY * tangentSign * swingAssist * dt;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    if (player.grapple.active && player.grapple.anchor) {
      const anchor = player.grapple.anchor;
      const px = player.x + player.w / 2;
      const py = player.y + player.h * 0.4;
      const toAnchorX = anchor.x - px;
      const toAnchorY = anchor.y - py;
      const distance = Math.max(0.001, Math.hypot(toAnchorX, toAnchorY));
      if (distance > player.grapple.ropeLength) {
        const nx = toAnchorX / distance;
        const ny = toAnchorY / distance;
        const overshoot = distance - player.grapple.ropeLength;
        player.x += nx * overshoot;
        player.y += ny * overshoot;
        const outwardVelocity = player.vx * -nx + player.vy * -ny;
        if (outwardVelocity > 0) {
          player.vx += nx * outwardVelocity;
          player.vy += ny * outwardVelocity;
        }
      }
    }
    player.x = clamp(player.x, 12, game.world.width - player.w - 12);
    if (player.x <= 12 && player.vx < 0) player.vx *= -0.2;
    if (player.x >= game.world.width - player.w - 12 && player.vx > 0) player.vx *= -0.2;

    player.grounded = false;
    player.platformIndex = -1;
    const nextBottom = player.y + player.h;
    if (player.vy >= 0) {
      for (const platform of game.world.platforms) {
        const horizontalOverlap = player.x + player.w - 5 > platform.x && player.x + 5 < platform.x + platform.w;
        const crossedTop = previousBottom <= platform.y + 7 && nextBottom >= platform.y;
        if (horizontalOverlap && crossedTop) {
          player.y = platform.y - player.h;
          player.vy = 0;
          player.grounded = true;
          player.platformIndex = platform.index;
          player.highestPlatformIndex = Math.max(player.highestPlatformIndex, platform.index);
          const firstSwing = game.world.grappleSections[0];
          if (
            game.levelIndex === 0 &&
            !player.seenSwingHint &&
            firstSwing &&
            platform.index === firstSwing.fromIndex
          ) {
            player.seenSwingHint = true;
            game.toast = "JUMP · HOLD SPACE · RELEASE WHILE RISING";
            game.toastTime = 3.2;
          }
          if (!wasGrounded && Math.abs(player.vx) > 110) {
            for (let index = 0; index < 4; index += 1) {
              addParticle(player.x + player.w / 2, platform.y, platform.icy ? "#eaf8f2" : "#ae916a", (Math.random() - 0.5) * 80, -15 - Math.random() * 40, 0.35, 3);
            }
          }
          if (platform.checkpoint && platform.index > player.checkpointIndex) {
            player.checkpointIndex = platform.index;
            player.grip = 3;
            game.toast = "CHECKPOINT · GRIP RESTORED";
            game.toastTime = 1.7;
            sound.checkpoint();
          }
          if (platform.index === game.world.summitIndex) completeLevel();
          break;
        }
      }
    }

    if (Math.abs(player.vx) > 30 && player.grounded) player.runCycle += Math.abs(player.vx) * dt * 0.045;

    if (player.y > game.cameraY + VIEW_H + 240 || player.y > game.world.height + 120) {
      resetToCheckpoint("TIMUR MISSED HIS FOOTING");
    }
  }

  function updateGoats(dt) {
    const player = game.player;
    game.world.goats.forEach((goat) => {
      const platform = game.world.platforms[goat.platformIndex];
      goat.phase += dt * (5 + goat.speed * 0.02);
      goat.angry = Math.max(0, goat.angry - dt);
      goat.x += goat.dir * goat.speed * dt;
      if (goat.x < platform.x + 8) {
        goat.x = platform.x + 8;
        goat.dir = 1;
      }
      if (goat.x + goat.w > platform.x + platform.w - 8) {
        goat.x = platform.x + platform.w - goat.w - 8;
        goat.dir = -1;
      }

      const overlap =
        player.x + player.w - 5 > goat.x &&
        player.x + 5 < goat.x + goat.w &&
        player.y + player.h - 4 > goat.y &&
        player.y + 5 < goat.y + goat.h;

      if (overlap && player.invulnerable <= 0) {
        sound.goat();
        goat.angry = 0.6;
        player.invulnerable = 1.25;
        player.grip -= 1;
        releaseGrapple(false);
        player.grapple.blockedUntilRelease = keys.has("Space");
        const playerCenter = player.x + player.w / 2;
        const goatCenter = goat.x + goat.w / 2;
        player.vx = playerCenter < goatCenter ? -390 : 390;
        player.vy = -450;
        player.grounded = false;
        game.shake = 0.32;
        game.flash = 0.16;
        burst(goatCenter, goat.y + 8, "#fff4d3", 9, 125);
        if (player.grip <= 0) {
          resetToCheckpoint("THE GOATS WIN THAT ROUND");
        } else {
          game.toast = `GOAT HIT! ${player.grip} GRIP LEFT`;
          game.toastTime = 1.1;
        }
      }
    });
  }

  function updateParticles(dt) {
    game.particles.forEach((particle) => {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 280 * dt;
      particle.vx *= Math.pow(0.98, dt * 60);
    });
    game.particles = game.particles.filter((particle) => particle.life > 0);
  }

  function updateWeather(dt) {
    const def = levels[game.levelIndex];
    game.weather.forEach((speck) => {
      speck.x += (def.wind * 0.55 + 13) * dt;
      speck.y += speck.speed * dt;
      if (speck.y > VIEW_H + 8) {
        speck.y = -8;
        speck.x = (speck.x + 277) % VIEW_W;
      }
      if (speck.x > VIEW_W + 10) speck.x = -10;
      if (speck.x < -10) speck.x = VIEW_W + 10;
    });
  }

  function update(dt) {
    game.elapsed += dt;
    game.levelTime += dt;
    game.toastTime = Math.max(0, game.toastTime - dt);
    game.shake = Math.max(0, game.shake - dt);
    game.flash = Math.max(0, game.flash - dt);
    updatePlayer(dt);
    updateGoats(dt);
    updateParticles(dt);
    updateWeather(dt);

    const cameraLead = nearestAnchor() ? 0.85 : 0.68;
    const targetCamera = clamp(game.player.y - VIEW_H * cameraLead, 0, game.world.height - VIEW_H);
    game.cameraY = lerp(game.cameraY, targetCamera, 1 - Math.pow(0.0009, dt));
  }

  function fillText(text, x, y, size, color = "#fff4d3", align = "left") {
    ctx.save();
    ctx.font = `900 ${size}px "Courier New", monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillStyle = "#101722";
    ctx.fillText(text, Math.round(x + 3), Math.round(y + 3));
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(x), Math.round(y));
    ctx.restore();
  }

  function drawBackground() {
    const def = levels[game.levelIndex];
    const palette = def.palette;
    ctx.fillStyle = palette.sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const bandHeight = 16;
    ctx.fillStyle = palette.haze;
    ctx.globalAlpha = 0.2;
    for (let y = 80; y < VIEW_H; y += bandHeight * 3) ctx.fillRect(0, y, VIEW_W, bandHeight);
    ctx.globalAlpha = 1;

    const sunY = 92 + Math.sin(game.elapsed * 0.1) * 2;
    ctx.fillStyle = game.levelIndex === 4 ? "#d7dcec" : "#f1b52c";
    ctx.fillRect(864, sunY, 76, 76);
    ctx.fillRect(852, sunY + 12, 100, 52);
    ctx.fillRect(876, sunY - 12, 52, 100);

    ctx.fillStyle = palette.cloud;
    ctx.globalAlpha = game.levelIndex >= 2 ? 0.56 : 0.72;
    for (let index = 0; index < 4; index += 1) {
      const speed = 5 + index * 1.5;
      const x = ((index * 330 + game.elapsed * speed) % (VIEW_W + 340)) - 190;
      const y = 108 + index * 88 + ((game.cameraY * (0.025 + index * 0.006)) % 45);
      ctx.fillRect(Math.round(x), Math.round(y), 120, 17);
      ctx.fillRect(Math.round(x + 24), Math.round(y - 15), 66, 15);
      ctx.fillRect(Math.round(x + 48), Math.round(y - 26), 35, 12);
    }
    ctx.globalAlpha = 1;

    const parallax = (game.cameraY * 0.08) % 130;
    ctx.fillStyle = palette.far;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    ctx.lineTo(0, 410 + parallax);
    ctx.lineTo(150, 215 + parallax);
    ctx.lineTo(282, 395 + parallax);
    ctx.lineTo(445, 170 + parallax);
    ctx.lineTo(620, 404 + parallax);
    ctx.lineTo(805, 237 + parallax);
    ctx.lineTo(990, 401 + parallax);
    ctx.lineTo(1152, 266 + parallax);
    ctx.lineTo(1152, VIEW_H);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.45;
    ctx.fillStyle = palette.cloud;
    ctx.beginPath();
    ctx.moveTo(118, 259 + parallax);
    ctx.lineTo(150, 215 + parallax);
    ctx.lineTo(181, 257 + parallax);
    ctx.lineTo(153, 246 + parallax);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(400, 232 + parallax);
    ctx.lineTo(445, 170 + parallax);
    ctx.lineTo(490, 230 + parallax);
    ctx.lineTo(449, 212 + parallax);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawMountain() {
    const { world } = game;
    const palette = levels[game.levelIndex].palette;
    ctx.save();
    ctx.translate(0, -game.cameraY);
    ctx.fillStyle = palette.mountain;
    ctx.beginPath();
    const left = world.mountainLeft;
    const right = world.mountainRight;
    ctx.moveTo(left[0].x, world.height + 100);
    left.forEach((point) => ctx.lineTo(point.x, point.y));
    for (let index = right.length - 1; index >= 0; index -= 1) ctx.lineTo(right[index].x, right[index].y);
    ctx.lineTo(right[0].x, world.height + 100);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = palette.rockDark;
    ctx.globalAlpha = 0.42;
    world.platforms.forEach((platform, index) => {
      if (index % 2 !== 0) return;
      const x = platform.x + platform.w * 0.25;
      const y = platform.y + 55;
      ctx.fillRect(Math.round(x), Math.round(y), 18 + (index % 3) * 13, 9);
      ctx.fillRect(Math.round(x + 11), Math.round(y + 9), 9, 19);
    });
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawPlatform(platform) {
    const y = Math.round(platform.y - game.cameraY);
    if (y < -90 || y > VIEW_H + 50) return;
    const palette = levels[game.levelIndex].palette;
    ctx.fillStyle = palette.rockDark;
    ctx.beginPath();
    ctx.moveTo(platform.x, y + 5);
    ctx.lineTo(platform.x + platform.w, y + 5);
    ctx.lineTo(platform.x + platform.w - 14, y + platform.h + 21);
    ctx.lineTo(platform.x + platform.w * 0.7, y + platform.h + 13);
    ctx.lineTo(platform.x + platform.w * 0.58, y + platform.h + 33);
    ctx.lineTo(platform.x + platform.w * 0.35, y + platform.h + 17);
    ctx.lineTo(platform.x + 19, y + platform.h + 25);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = palette.rock;
    ctx.beginPath();
    ctx.moveTo(platform.x, y + 3);
    const segment = platform.w / Math.max(1, platform.teeth.length - 1);
    platform.teeth.forEach((tooth, index) => ctx.lineTo(platform.x + segment * index, y + tooth));
    ctx.lineTo(platform.x + platform.w - 10, y + platform.h);
    ctx.lineTo(platform.x + 22, y + platform.h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = platform.icy ? "#e9f8f2" : palette.ledge;
    ctx.fillRect(Math.round(platform.x), y - 2, Math.round(platform.w), 8);
    if (platform.icy) {
      ctx.fillStyle = "#8fd1dc";
      for (let x = platform.x + 17; x < platform.x + platform.w - 8; x += 35) ctx.fillRect(Math.round(x), y + 6, 13, 4);
    }

    if (platform.checkpoint && platform.index > 0) drawCheckpoint(platform.x + 19, y - 41, platform.index <= game.player.checkpointIndex);
    if (platform.index === game.world.summitIndex) drawSummitFlag(platform.x + platform.w / 2, y);
  }

  function drawCheckpoint(x, y, reached) {
    ctx.fillStyle = "#fff4d3";
    ctx.fillRect(Math.round(x), Math.round(y), 4, 41);
    ctx.fillStyle = reached ? "#f1b52c" : "#2455a4";
    ctx.fillRect(Math.round(x + 4), Math.round(y), 27, 17);
    ctx.fillStyle = "#fff4d3";
    ctx.fillRect(Math.round(x + 10), Math.round(y + 5), 5, 5);
  }

  function drawSummitFlag(x, y) {
    ctx.fillStyle = "#fff4d3";
    ctx.fillRect(Math.round(x), Math.round(y - 78), 6, 79);
    ctx.fillStyle = "#db4b35";
    ctx.fillRect(Math.round(x + 6), Math.round(y - 75), 56, 31);
    ctx.fillStyle = "#fff4d3";
    ctx.fillRect(Math.round(x + 16), Math.round(y - 67), 6, 6);
    ctx.fillRect(Math.round(x + 25), Math.round(y - 58), 6, 6);
    ctx.fillRect(Math.round(x + 34), Math.round(y - 67), 6, 6);
  }

  function drawAnchors() {
    game.world.anchors.forEach((anchor) => {
      const section = game.world.grappleSections[anchor.sectionIndex];
      if (game.player.highestPlatformIndex < section.fromIndex) return;
      const y = anchor.y - game.cameraY;
      if (y < -30 || y > VIEW_H + 30) return;
      const isActive = game.player.grapple.active && game.player.grapple.anchor === anchor;
      const pulse = Math.sin(game.elapsed * 5 + anchor.pulse) > 0.5;
      const metal = isActive ? "#fff4d3" : "#f1b52c";
      ctx.fillStyle = "#20232b";
      ctx.fillRect(anchor.x - 7, y - 15, 14, 4);
      ctx.fillRect(anchor.x - 13, y - 10, 6, 16);
      ctx.fillRect(anchor.x + 7, y - 10, 6, 16);
      ctx.fillRect(anchor.x - 7, y + 6, 14, 5);
      ctx.fillStyle = metal;
      ctx.fillRect(anchor.x - 6, y - 12, 12, 4);
      ctx.fillRect(anchor.x - 10, y - 8, 4, 12);
      ctx.fillRect(anchor.x + 6, y - 8, 4, 12);
      ctx.fillRect(anchor.x - 6, y + 4, 12, 4);
      ctx.fillRect(anchor.x - 2, y + 8, 4, 9);
      ctx.fillRect(anchor.x - 6, y + 13, 8, 4);
      if (pulse || isActive) {
        ctx.fillStyle = metal;
        ctx.fillRect(anchor.x - 17, y - 5, 3, 8);
        ctx.fillRect(anchor.x + 14, y - 5, 3, 8);
      }
    });
  }

  function drawGrapple() {
    const player = game.player;
    const grapple = player.grapple;
    if (!grapple.active || !grapple.anchor) return;
    const startX = Math.round(player.x + player.w / 2);
    const startY = Math.round(player.y + player.h * 0.36 - game.cameraY);
    const endX = grapple.anchor.x;
    const endY = Math.round(grapple.anchor.y - game.cameraY);
    ctx.strokeStyle = "#151c26";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.strokeStyle = "#f1b52c";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawPlayer() {
    const player = game.player;
    const x = Math.round(player.x);
    const y = Math.round(player.y - game.cameraY);
    const running = player.grounded && Math.abs(player.vx) > 30;
    const step = running ? Math.sin(player.runCycle) * 5 : 0;
    const blink = player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2 === 0;
    if (blink) ctx.globalAlpha = 0.38;

    ctx.save();
    if (player.facing < 0) {
      ctx.translate(x + player.w, 0);
      ctx.scale(-1, 1);
      ctx.translate(-x, 0);
    }

    ctx.fillStyle = "#151c26";
    ctx.fillRect(x + 3, y + 7, 9, 25);
    ctx.fillRect(x + 1, y + 13, 6, 18);

    ctx.fillStyle = "#222936";
    ctx.fillRect(x + 9, y, 15, 6);
    ctx.fillRect(x + 6, y + 5, 20, 6);
    ctx.fillRect(x + 7, y + 9, 5, 6);

    ctx.fillStyle = "#d99566";
    ctx.fillRect(x + 11, y + 8, 15, 13);
    ctx.fillRect(x + 25, y + 12, 4, 6);
    ctx.fillStyle = "#20232b";
    ctx.fillRect(x + 21, y + 11, 3, 3);
    ctx.fillRect(x + 19, y + 18, 7, 3);

    ctx.fillStyle = "#db4b35";
    ctx.fillRect(x + 7, y + 21, 20, 18);
    ctx.fillStyle = "#a42f2a";
    ctx.fillRect(x + 7, y + 34, 20, 5);
    ctx.fillStyle = "#2455a4";
    ctx.fillRect(x + 15, y + 25, 8, 7);
    ctx.fillStyle = "#f1b52c";
    ctx.fillRect(x + 18, y + 27, 3, 3);

    ctx.fillStyle = "#d99566";
    ctx.fillRect(x + 25, y + 24, 5, 14);
    if (player.grapple.active) {
      ctx.fillStyle = "#f1b52c";
      ctx.fillRect(x + 27, y + 20, 8, 6);
    }

    ctx.fillStyle = "#262b33";
    ctx.fillRect(x + 8, y + 39, 8, 7 + Math.max(0, step));
    ctx.fillRect(x + 20, y + 39, 8, 7 + Math.max(0, -step));
    ctx.fillStyle = "#151c26";
    ctx.fillRect(x + 5, y + 44 + Math.max(0, step), 12, 4);
    ctx.fillRect(x + 19, y + 44 + Math.max(0, -step), 12, 4);

    ctx.restore();
    ctx.globalAlpha = 1;

    if (y > 35 && y < VIEW_H - 50) {
      ctx.fillStyle = "rgba(18,25,37,.82)";
      ctx.fillRect(x - 5, y - 22, 44, 15);
      ctx.fillStyle = "#fff4d3";
      ctx.font = '900 10px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("TIMUR", x + 17, y - 20);
    }
  }

  function drawGoat(goat) {
    const y = Math.round(goat.y - game.cameraY + Math.sin(goat.phase * 0.5));
    if (y < -50 || y > VIEW_H + 40) return;
    const x = Math.round(goat.x);
    const leg = Math.sin(goat.phase) > 0 ? 2 : 0;
    ctx.save();
    if (goat.dir < 0) {
      ctx.translate(x + goat.w, 0);
      ctx.scale(-1, 1);
      ctx.translate(-x, 0);
    }

    ctx.fillStyle = goat.angry > 0 ? "#f1b52c" : "#eee2c6";
    ctx.fillRect(x + 2, y + 9, 27, 16);
    ctx.fillRect(x + 25, y + 5, 13, 16);
    ctx.fillRect(x + 32, y + 15, 8, 8);
    ctx.fillStyle = "#b9a485";
    ctx.fillRect(x + 1, y + 12, 5, 8);
    ctx.fillStyle = "#5c4a3b";
    ctx.fillRect(x + 28, y, 4, 8);
    ctx.fillRect(x + 34, y - 2, 4, 9);
    ctx.fillStyle = "#151c26";
    ctx.fillRect(x + 34, y + 8, 3, 3);
    ctx.fillRect(x + 7, y + 24, 5, 5 + leg);
    ctx.fillRect(x + 22, y + 24, 5, 7 - leg);
    ctx.restore();

    if (goat.angry > 0) {
      fillText("BAA!", x + 20, y - 23, 10, "#f1b52c", "center");
    }
  }

  function drawParticles() {
    game.particles.forEach((particle) => {
      const y = particle.y - game.cameraY;
      ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.fillStyle = particle.color;
      ctx.fillRect(Math.round(particle.x), Math.round(y), Math.ceil(particle.size), Math.ceil(particle.size));
    });
    ctx.globalAlpha = 1;
  }

  function drawWeather() {
    if (game.levelIndex < 2) return;
    ctx.fillStyle = levels[game.levelIndex].palette.cloud;
    ctx.globalAlpha = game.levelIndex >= 3 ? 0.8 : 0.38;
    game.weather.forEach((speck, index) => {
      if (game.levelIndex === 2 && index % 3 !== 0) return;
      ctx.fillRect(Math.round(speck.x), Math.round(speck.y), game.levelIndex >= 3 ? speck.size : speck.size * 3, game.levelIndex >= 3 ? speck.size : 2);
    });
    ctx.globalAlpha = 1;
  }

  function drawHud() {
    const player = game.player;
    const world = game.world;
    const progress = clamp(1 - (player.y - 130) / (world.height - 222), 0, 1);

    ctx.fillStyle = "rgba(18,25,37,.9)";
    ctx.fillRect(16, 16, 295, 67);
    ctx.fillRect(327, 16, 495, 67);
    ctx.fillRect(838, 16, 232, 67);
    ctx.strokeStyle = "#fff4d3";
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 16, 295, 67);
    ctx.strokeRect(327, 16, 495, 67);
    ctx.strokeRect(838, 16, 232, 67);

    fillText(`MOUNTAIN ${game.levelIndex + 1}/${levels.length}`, 31, 28, 12, "#f1b52c");
    fillText(levels[game.levelIndex].name, 31, 48, 15);

    fillText("ALTITUDE", 345, 29, 11, "#f1b52c");
    ctx.fillStyle = "#101722";
    ctx.fillRect(430, 32, 287, 13);
    ctx.fillStyle = "#db4b35";
    ctx.fillRect(433, 35, Math.round(281 * progress), 7);
    fillText(`${Math.round(progress * 100)}%`, 758, 27, 15, "#fff4d3", "right");
    fillText(`${formatTime(game.levelTime)}  ·  ${levels[game.levelIndex].subtitle}`, 345, 53, 10, "#fff4d3");

    fillText("GRIP", 854, 28, 11, "#f1b52c");
    for (let index = 0; index < 3; index += 1) {
      const active = index < player.grip;
      const x = 910 + index * 37;
      ctx.fillStyle = active ? "#db4b35" : "#3d4350";
      ctx.fillRect(x, 30, 12, 12);
      ctx.fillRect(x + 12, 30, 12, 12);
      ctx.fillRect(x + 6, 42, 12, 12);
      ctx.fillRect(x + 9, 52, 6, 5);
    }

    if (game.player.grapple.active) {
      fillText("SWING WITH ← → · RELEASE WHILE RISING", VIEW_W / 2, 94, 12, "#f1b52c", "center");
    }
    if (game.toastTime > 0) {
      const width = Math.min(500, 40 + game.toast.length * 12);
      ctx.fillStyle = "rgba(18,25,37,.92)";
      ctx.fillRect(VIEW_W / 2 - width / 2, VIEW_H - 78, width, 43);
      ctx.strokeStyle = "#f1b52c";
      ctx.strokeRect(VIEW_W / 2 - width / 2, VIEW_H - 78, width, 43);
      fillText(game.toast, VIEW_W / 2, VIEW_H - 65, 14, "#fff4d3", "center");
    }
  }

  function draw() {
    if (!game.world) return;
    ctx.save();
    if (game.shake > 0) {
      const power = game.shake * 18;
      ctx.translate((Math.random() - 0.5) * power, (Math.random() - 0.5) * power);
    }
    drawBackground();
    drawMountain();
    game.world.platforms.forEach(drawPlatform);
    drawAnchors();
    drawGrapple();
    game.world.goats.forEach(drawGoat);
    drawPlayer();
    drawParticles();
    drawWeather();
    drawHud();
    ctx.restore();

    if (game.flash > 0) {
      ctx.fillStyle = `rgba(255,244,211,${game.flash * 0.8})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  function frame(now) {
    const elapsed = Math.min(0.033, (now - game.lastTime) / 1000 || 0);
    game.lastTime = now;
    if (game.state === "playing") update(elapsed);
    else if (game.world) {
      updateParticles(elapsed);
      updateWeather(elapsed);
    }
    pressed.clear();
    draw();
    requestAnimationFrame(frame);
  }

  function handleKeyDown(event) {
    const code = event.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(code)) event.preventDefault();
    if (!keys.has(code)) pressed.add(code);
    keys.add(code);
    if (code === "KeyP" && !event.repeat && !["menu", "levelComplete", "complete"].includes(game.state)) pauseGame();
  }

  function handleKeyUp(event) {
    keys.delete(event.code);
  }

  window.addEventListener("keydown", handleKeyDown, { passive: false });
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", () => {
    keys.clear();
    if (game.state === "playing") pauseGame();
  });

  document.querySelectorAll("[data-control]").forEach((button) => {
    const control = button.dataset.control;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      sound.init();
      if (!keys.has(control)) pressed.add(control);
      keys.add(control);
      button.setPointerCapture?.(event.pointerId);
    });
    const release = (event) => {
      event.preventDefault();
      keys.delete(control);
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
  });

  startButton.addEventListener("click", beginGame);
  pauseButton.addEventListener("click", pauseGame);
  continueButton.addEventListener("click", () => {
    sound.init();
    if (game.state === "paused") {
      pauseGame();
    } else if (game.state === "levelComplete") {
      setupLevel(game.levelIndex + 1);
      game.state = "playing";
      messageScreen.classList.add("hidden");
      game.lastTime = performance.now();
    } else if (game.state === "complete") {
      game.elapsed = 0;
      setupLevel(0);
      game.state = "playing";
      messageScreen.classList.add("hidden");
      game.lastTime = performance.now();
    }
  });

  soundButton.addEventListener("click", () => {
    sound.init();
    sound.enabled = !sound.enabled;
    soundButton.textContent = `SOUND: ${sound.enabled ? "ON" : "OFF"}`;
    soundButton.setAttribute("aria-label", `${sound.enabled ? "Disable" : "Enable"} sound`);
    if (sound.enabled) sound.tone(523, 0.08, "square", 0.03);
  });

  setupLevel(0);
  requestAnimationFrame(frame);
})();
