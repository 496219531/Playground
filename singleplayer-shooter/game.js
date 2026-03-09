(() => {
  const canvas = document.getElementById("stage");
  const mainCtx = canvas.getContext("2d", { alpha: false });

  // Performance mode: render internally at lower resolution and upscale.
  const RENDER_SCALE = 0.62;
  const renderCanvas = document.createElement("canvas");
  renderCanvas.width = Math.max(320, Math.floor(canvas.width * RENDER_SCALE));
  renderCanvas.height = Math.max(180, Math.floor(canvas.height * RENDER_SCALE));
  const ctx = renderCanvas.getContext("2d", { alpha: false });
  ctx.imageSmoothingEnabled = false;
  mainCtx.imageSmoothingEnabled = false;

  const hpEl = document.getElementById("hp");
  const staminaEl = document.getElementById("stamina");
  const scoreEl = document.getElementById("score");
  const moneyEl = document.getElementById("money");
  const treasureEl = document.getElementById("treasure");
  const killsEl = document.getElementById("kills");
  const waveEl = document.getElementById("wave");
  const buffEl = document.getElementById("buff");
  const weaponEl = document.getElementById("weapon");
  const ammoEl = document.getElementById("ammo");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayText = document.getElementById("overlay-text");

  const W = renderCanvas.width;
  const H = renderCanvas.height;
  const TAU = Math.PI * 2;
  const FOV = Math.PI / 3;
  const MAX_RAY_DIST = 24;
  const WALL_STRIDE = 2;

  const MAP = [
    "111111111111111111111111",
    "100000001000000100000001",
    "100000001000000100000001",
    "100000000000000100000001",
    "100000001000000100000001",
    "100000001000000000000001",
    "111101111111011111101111",
    "100001000000010000001001",
    "100001000000010000001001",
    "100001000000000000001001",
    "100000000000010000001001",
    "100001000000000000001001",
    "100001000000010000001001",
    "100001000000010000001001",
    "111111011111101111011111",
    "100000010000000010000001",
    "100000010000000010000001",
    "100000000000000010000001",
    "100000010000000000000001",
    "100000010000000010000001",
    "100000011111011110000001",
    "111111111111111111111111",
  ];

  const MAP_H = MAP.length;
  const MAP_W = MAP[0].length;
  function isWalkableCell(ix, iy) {
    if (ix < 0 || iy < 0 || ix >= MAP_W || iy >= MAP_H) return false;
    return MAP[iy][ix] === "0";
  }
  function isDoorCell(ix, iy) {
    if (!isWalkableCell(ix, iy)) return false;
    const n = isWalkableCell(ix, iy - 1);
    const s = isWalkableCell(ix, iy + 1);
    const w = isWalkableCell(ix - 1, iy);
    const e = isWalkableCell(ix + 1, iy);
    const verticalDoor = n && s && !w && !e;
    const horizontalDoor = w && e && !n && !s;
    return verticalDoor || horizontalDoor;
  }
  const DOOR_CENTERS = (() => {
    const result = [];
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        if (isDoorCell(x, y)) result.push({ x: x + 0.5, y: y + 0.5 });
      }
    }
    return result;
  })();
  const PICKUP_TYPES = {
    heal: { color: "#ef4444", glyph: "+", score: 40 },
    rapid: { color: "#06b6d4", glyph: "⚡", score: 70 },
    shield: { color: "#fbbf24", glyph: "◆", score: 70 },
  };
  const WEAPONS = [
    {
      id: "carbine",
      name: "卡宾枪",
      fireRate: 0.16,
      damage: 44,
      pellets: 1,
      spread: 0.014,
      kick: 0.16,
      flash: 0.085,
      muzzleParticles: 8,
      hitScore: 10,
      killBonus: 0,
      magSize: 30,
      reserveMax: 180,
      reloadTime: 1.9,
      adsSpreadMul: 0.58,
      tintA: "#d2dfef",
      tintB: "#3e4652",
    },
    {
      id: "smg",
      name: "冲锋枪",
      fireRate: 0.084,
      damage: 24,
      pellets: 1,
      spread: 0.03,
      kick: 0.1,
      flash: 0.06,
      muzzleParticles: 6,
      hitScore: 8,
      killBonus: -10,
      magSize: 38,
      reserveMax: 228,
      reloadTime: 1.6,
      adsSpreadMul: 0.68,
      tintA: "#b8dbe9",
      tintB: "#2f4957",
    },
    {
      id: "shotgun",
      name: "霰弹枪",
      fireRate: 0.42,
      damage: 16,
      pellets: 7,
      spread: 0.1,
      kick: 0.28,
      flash: 0.12,
      muzzleParticles: 14,
      hitScore: 6,
      killBonus: 30,
      magSize: 8,
      reserveMax: 56,
      reloadTime: 2.4,
      adsSpreadMul: 0.72,
      tintA: "#ead3b8",
      tintB: "#4d3928",
    },
    {
      id: "precision",
      class: "marksman",
      name: "精确步枪",
      fireRate: 0.3,
      damage: 76,
      pellets: 1,
      spread: 0.009,
      kick: 0.22,
      flash: 0.09,
      muzzleParticles: 8,
      hitScore: 14,
      killBonus: 20,
      magSize: 16,
      reserveMax: 96,
      reloadTime: 2.1,
      adsSpreadMul: 0.44,
      price: 780,
      tintA: "#dbe7f8",
      tintB: "#32435a",
    },
    {
      id: "lmg",
      class: "lmg",
      name: "轻机枪",
      fireRate: 0.11,
      damage: 32,
      pellets: 1,
      spread: 0.036,
      kick: 0.13,
      flash: 0.065,
      muzzleParticles: 7,
      hitScore: 9,
      killBonus: 8,
      magSize: 60,
      reserveMax: 240,
      reloadTime: 3.1,
      adsSpreadMul: 0.76,
      price: 900,
      tintA: "#cfd8dd",
      tintB: "#434f57",
    },
    {
      id: "burst",
      class: "rifle",
      name: "三连发步枪",
      fireRate: 0.2,
      damage: 31,
      pellets: 3,
      spread: 0.018,
      kick: 0.2,
      flash: 0.085,
      muzzleParticles: 8,
      hitScore: 8,
      killBonus: 4,
      magSize: 27,
      reserveMax: 162,
      reloadTime: 2.0,
      adsSpreadMul: 0.58,
      price: 860,
      tintA: "#d7e5f2",
      tintB: "#304253",
    },
    {
      id: "tactical",
      class: "rifle",
      name: "战术步枪",
      fireRate: 0.14,
      damage: 47,
      pellets: 1,
      spread: 0.013,
      kick: 0.18,
      flash: 0.085,
      muzzleParticles: 8,
      hitScore: 11,
      killBonus: 12,
      magSize: 36,
      reserveMax: 180,
      reloadTime: 2.15,
      adsSpreadMul: 0.52,
      price: 1200,
      tintA: "#cad8e7",
      tintB: "#2e3b4a",
    },
    {
      id: "heavy_smg",
      class: "smg",
      name: "重型冲锋枪",
      fireRate: 0.075,
      damage: 21,
      pellets: 1,
      spread: 0.033,
      kick: 0.11,
      flash: 0.06,
      muzzleParticles: 6,
      hitScore: 7,
      killBonus: -6,
      magSize: 50,
      reserveMax: 250,
      reloadTime: 1.8,
      adsSpreadMul: 0.69,
      price: 980,
      tintA: "#bbe0e8",
      tintB: "#284d58",
    },
    {
      id: "slug",
      class: "shotgun",
      name: "独头霰弹",
      fireRate: 0.48,
      damage: 112,
      pellets: 1,
      spread: 0.015,
      kick: 0.34,
      flash: 0.13,
      muzzleParticles: 12,
      hitScore: 16,
      killBonus: 28,
      magSize: 6,
      reserveMax: 48,
      reloadTime: 2.6,
      adsSpreadMul: 0.5,
      price: 1100,
      tintA: "#efdfc8",
      tintB: "#5a4630",
    },
    {
      id: "dmr",
      class: "marksman",
      name: "射手步枪",
      fireRate: 0.24,
      damage: 86,
      pellets: 1,
      spread: 0.008,
      kick: 0.24,
      flash: 0.09,
      muzzleParticles: 8,
      hitScore: 15,
      killBonus: 24,
      magSize: 14,
      reserveMax: 84,
      reloadTime: 2.25,
      adsSpreadMul: 0.42,
      price: 1450,
      tintA: "#e2e6f4",
      tintB: "#3f415e",
    },
    {
      id: "coilgun",
      class: "marksman",
      name: "电磁步枪",
      fireRate: 0.19,
      damage: 98,
      pellets: 1,
      spread: 0.006,
      kick: 0.27,
      flash: 0.1,
      muzzleParticles: 10,
      hitScore: 18,
      killBonus: 30,
      magSize: 12,
      reserveMax: 72,
      reloadTime: 2.35,
      adsSpreadMul: 0.38,
      price: 1850,
      tintA: "#cfe8ff",
      tintB: "#2f4f7b",
    },
    {
      id: "prototype",
      class: "rifle",
      name: "原型脉冲枪",
      fireRate: 0.12,
      damage: 62,
      pellets: 2,
      spread: 0.02,
      kick: 0.22,
      flash: 0.11,
      muzzleParticles: 13,
      hitScore: 16,
      killBonus: 36,
      magSize: 24,
      reserveMax: 120,
      reloadTime: 2.45,
      adsSpreadMul: 0.54,
      price: 2300,
      tintA: "#e6ddff",
      tintB: "#4f3b74",
    },
  ];
  WEAPONS[0].class = "rifle";
  WEAPONS[0].price = 0;
  WEAPONS[1].class = "smg";
  WEAPONS[1].price = 450;
  WEAPONS[2].class = "shotgun";
  WEAPONS[2].price = 520;
  const SCENE_LAYOUT = [
    { x: 3.5, y: 2.5, type: "crate", scale: 0.56 },
    { x: 5.5, y: 4.5, type: "crate", scale: 0.52 },
    { x: 10.5, y: 2.5, type: "console", scale: 0.54 },
    { x: 12.5, y: 4.5, type: "crate", scale: 0.5 },
    { x: 18.5, y: 3.5, type: "crate", scale: 0.54 },
    { x: 21.5, y: 4.5, type: "barrel", scale: 0.52 },
    { x: 4.5, y: 8.5, type: "barrel", scale: 0.52 },
    { x: 6.5, y: 11.5, type: "barrel", scale: 0.5 },
    { x: 11.5, y: 9.5, type: "barricade", scale: 0.66 },
    { x: 14.5, y: 11.5, type: "barrel", scale: 0.5 },
    { x: 20.5, y: 10.5, type: "barricade", scale: 0.64 },
    { x: 9.5, y: 8.5, type: "lamp", scale: 0.72 },
    { x: 16.5, y: 8.5, type: "lamp", scale: 0.7 },
    { x: 8.5, y: 15.5, type: "lamp", scale: 0.74 },
    { x: 16.5, y: 14.5, type: "lamp", scale: 0.74 },
    { x: 4.5, y: 15.5, type: "crate", scale: 0.52 },
    { x: 3.5, y: 18.5, type: "barricade", scale: 0.66 },
    { x: 6.5, y: 18.5, type: "crate", scale: 0.5 },
    { x: 11.5, y: 17.5, type: "barrel", scale: 0.52 },
    { x: 13.5, y: 18.5, type: "barricade", scale: 0.64 },
    { x: 18.5, y: 15.5, type: "console", scale: 0.56 },
    { x: 20.5, y: 18.5, type: "crate", scale: 0.54 },
    { x: 21.5, y: 19.5, type: "barrel", scale: 0.52 },
    { x: 4.5, y: 19.5, type: "console", scale: 0.56 },
    { x: 12.5, y: 10.5, type: "merchant", scale: 0.86 },
  ];
  const TREASURE_BASE_NAMES = [
    "裂隙芯片",
    "旧战地铭牌",
    "钛合金齿轮",
    "失序电容",
    "战术罗盘",
    "加密钥片",
    "侦察棱镜",
    "辐射硬币",
    "黑市徽章",
    "轨道螺栓",
    "脉冲管",
    "古董军章",
    "火控晶片",
    "作战胶片",
    "合金腕轮",
    "机库钥匙",
    "雷达微芯",
    "冷却阀芯",
    "机械怀表",
    "应急信标",
    "实验封条",
    "夜视镜片",
    "战术手札",
  ];
  const TREASURE_QUALITIES = [
    { label: "碎片", valueMul: 1, weight: 0.56 },
    { label: "铭牌", valueMul: 2, weight: 0.31 },
    { label: "原型核心", valueMul: 4, weight: 0.13 },
  ];
  const TREASURES = TREASURE_BASE_NAMES.flatMap((base, bi) =>
    TREASURE_QUALITIES.map((q, qi) => ({
      id: `tr_${bi + 1}_${qi + 1}`,
      name: `${base}${q.label}`,
      value: Math.floor((14 + bi * 3) * q.valueMul),
      quality: q.label,
      weight: q.weight,
    }))
  );

  const keys = new Set();
  const mouse = {
    down: false,
    rightDown: false,
    turnDelta: 0,
  };

  const state = {
    running: true,
    paused: false,
    time: 0,
    score: 0,
    kills: 0,
    wave: 1,
    weaponIndex: 0,
    weaponAmmo: {},
    weaponUnlocked: [],
    currency: 0,
    treasures: {},
    progressBooted: false,
    merchantOpen: false,
    merchantIndex: 0,
    interactTargetId: "",
    toastText: "",
    toastTimer: 0,
    isReloading: false,
    reloadTimer: 0,
    isSprinting: false,
    adsBlend: 0,
    viewFov: FOV,
    sceneProps: [],
    enemies: [],
    pickups: [],
    particles: [],
    player: null,
    spawnTimer: 0,
    pickupTimer: 0,
    waveTimer: 0,
    shootFlash: 0,
    damageFlash: 0,
    pickupPulse: 0,
    buffs: {
      rapid: 0,
      shield: 0,
    },
    depth: new Float32Array(W),
  };

  const audio = {
    ctx: null,
    initialized: false,
    muted: false,
    master: null,
    sfxBus: null,
    musicBus: null,
    noiseBuffer: null,
    beat: 0,
    nextBeatTime: 0,
    bpm: 104,
    cooldowns: {},
    baseMasterGain: 0.72,
    baseSfxGain: 0.95,
    baseMusicGain: 0.28,
  };
  const MUSIC_CHORDS = [
    { root: 45, chord: [0, 3, 7] },
    { root: 48, chord: [0, 3, 7] },
    { root: 43, chord: [0, 3, 7] },
    { root: 50, chord: [0, 3, 7] },
  ];
  const MUSIC_BASS_PATTERN = [0, -5, 0, 2];

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function normalizeAngle(a) {
    a %= TAU;
    if (a < 0) a += TAU;
    return a;
  }

  function angleDelta(from, to) {
    let d = (to - from + Math.PI) % TAU;
    if (d < 0) d += TAU;
    return d - Math.PI;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function ensureAudio() {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;

    if (!audio.initialized) {
      try {
        audio.ctx = new AudioCtor();
      } catch (_err) {
        return false;
      }

      const aCtx = audio.ctx;
      audio.master = aCtx.createGain();
      audio.sfxBus = aCtx.createGain();
      audio.musicBus = aCtx.createGain();
      audio.master.gain.value = audio.baseMasterGain;
      audio.sfxBus.gain.value = audio.baseSfxGain;
      audio.musicBus.gain.value = audio.baseMusicGain;
      audio.sfxBus.connect(audio.master);
      audio.musicBus.connect(audio.master);
      audio.master.connect(aCtx.destination);

      const noiseLength = aCtx.sampleRate;
      const noise = aCtx.createBuffer(1, noiseLength, aCtx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      audio.noiseBuffer = noise;

      audio.nextBeatTime = aCtx.currentTime + 0.08;
      audio.beat = 0;
      audio.initialized = true;
    }

    if (audio.ctx && audio.ctx.state === "suspended") {
      audio.ctx.resume().catch(() => {});
    }

    return true;
  }

  function setAudioMuted(muted) {
    audio.muted = !!muted;
    if (!audio.master || !audio.ctx) return;
    const t = audio.ctx.currentTime;
    audio.master.gain.cancelScheduledValues(t);
    audio.master.gain.setTargetAtTime(audio.muted ? 0.0001 : audio.baseMasterGain, t, 0.03);
    if (audio.muted) {
      audio.nextBeatTime = t + 0.08;
    }
  }

  function canPlaySfx(tag, cooldown = 0) {
    if (!audio.ctx || cooldown <= 0) return true;
    const now = audio.ctx.currentTime;
    const readyAt = audio.cooldowns[tag] || 0;
    if (readyAt > now) return false;
    audio.cooldowns[tag] = now + cooldown;
    return true;
  }

  function playTone(opts = {}) {
    if (!audio.ctx) return;
    const {
      bus = audio.sfxBus,
      time = audio.ctx.currentTime,
      freq = 220,
      endFreq = null,
      type = "sine",
      gain = 0.08,
      attack = 0.003,
      duration = 0.1,
      release = 0.08,
      detune = 0,
      filterType = "",
      filterFreq = 1200,
      filterQ = 1,
    } = opts;
    if (!bus || gain <= 0) return;

    const osc = audio.ctx.createOscillator();
    const amp = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), time);
    if (endFreq && endFreq > 0 && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), time + Math.max(0.001, duration));
    }
    if (detune) osc.detune.setValueAtTime(detune, time);

    let outputNode = osc;
    if (filterType) {
      const filter = audio.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, time);
      filter.Q.setValueAtTime(filterQ, time);
      osc.connect(filter);
      outputNode = filter;
    }

    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), time + Math.max(0.001, attack));
    amp.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.001, duration) + Math.max(0.01, release));
    outputNode.connect(amp);
    amp.connect(bus);

    osc.start(time);
    osc.stop(time + duration + release + 0.03);
  }

  function playNoise(opts = {}) {
    if (!audio.ctx || !audio.noiseBuffer) return;
    const {
      bus = audio.sfxBus,
      time = audio.ctx.currentTime,
      gain = 0.05,
      duration = 0.06,
      release = 0.05,
      highpass = 1200,
      lowpass = 9000,
    } = opts;
    if (!bus || gain <= 0) return;

    const src = audio.ctx.createBufferSource();
    src.buffer = audio.noiseBuffer;
    const hp = audio.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(highpass, time);
    const lp = audio.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(lowpass, time);
    const amp = audio.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), time + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + duration + release);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(amp);
    amp.connect(bus);

    src.start(time);
    src.stop(time + duration + release + 0.03);
  }

  function playKick(time, gainMul = 1) {
    playTone({
      bus: audio.musicBus,
      time,
      type: "sine",
      freq: 150,
      endFreq: 44,
      gain: 0.24 * gainMul,
      attack: 0.001,
      duration: 0.11,
      release: 0.06,
    });
    playTone({
      bus: audio.musicBus,
      time,
      type: "triangle",
      freq: 92,
      endFreq: 36,
      gain: 0.09 * gainMul,
      attack: 0.001,
      duration: 0.09,
      release: 0.05,
    });
  }

  function playSnare(time, gainMul = 1) {
    playNoise({
      bus: audio.musicBus,
      time,
      gain: 0.09 * gainMul,
      duration: 0.06,
      release: 0.06,
      highpass: 1500,
      lowpass: 6800,
    });
    playTone({
      bus: audio.musicBus,
      time,
      type: "triangle",
      freq: 230,
      endFreq: 170,
      gain: 0.06 * gainMul,
      attack: 0.001,
      duration: 0.05,
      release: 0.05,
    });
  }

  function playHat(time, gainMul = 1) {
    playNoise({
      bus: audio.musicBus,
      time,
      gain: 0.04 * gainMul,
      duration: 0.022,
      release: 0.02,
      highpass: 5200,
      lowpass: 12000,
    });
  }

  function playPadChord(time, rootMidi, chord, duration) {
    for (const offset of chord) {
      playTone({
        bus: audio.musicBus,
        time,
        type: "triangle",
        freq: midiToFreq(rootMidi + offset + 12),
        endFreq: midiToFreq(rootMidi + offset + 12.15),
        gain: 0.026,
        attack: 0.045,
        duration,
        release: 0.22,
        filterType: "lowpass",
        filterFreq: 1800,
        filterQ: 0.7,
      });
    }
  }

  function scheduleMusicStep(time, beat) {
    const step = beat % 8;
    const bar = Math.floor(beat / 8) % MUSIC_CHORDS.length;
    const chordMeta = MUSIC_CHORDS[bar];
    const barEnergy = 0.95 + Math.sin(beat * 0.19) * 0.05;

    if (step === 0 || step === 3 || step === 4 || step === 6) {
      playKick(time, barEnergy);
    }
    if (step === 2 || step === 6) {
      playSnare(time, 0.9);
    }
    if ((step & 1) === 1) {
      playHat(time, 1);
    }
    if ((step & 1) === 0) {
      const bassOffset = MUSIC_BASS_PATTERN[(step / 2) % MUSIC_BASS_PATTERN.length];
      playTone({
        bus: audio.musicBus,
        time,
        type: "sawtooth",
        freq: midiToFreq(chordMeta.root + bassOffset),
        endFreq: midiToFreq(chordMeta.root + bassOffset - 0.1),
        gain: 0.047,
        attack: 0.003,
        duration: 0.22,
        release: 0.08,
        filterType: "lowpass",
        filterFreq: 820,
        filterQ: 0.6,
      });
    }
    if (step === 0) {
      const stepDur = 60 / audio.bpm / 2;
      playPadChord(time, chordMeta.root, chordMeta.chord, stepDur * 7.6);
    }
  }

  function updateAudio() {
    if (!audio.initialized || !audio.ctx || !audio.musicBus) return;
    if (audio.ctx.state !== "running") return;

    const now = audio.ctx.currentTime;
    const targetMusic = audio.muted
      ? 0.0001
      : state.paused || !state.running
      ? 0.08
      : state.merchantOpen
      ? 0.16
      : audio.baseMusicGain;
    audio.musicBus.gain.setTargetAtTime(targetMusic, now, 0.16);

    if (audio.muted) {
      audio.nextBeatTime = now + 0.08;
      return;
    }

    const stepDur = 60 / audio.bpm / 2;
    const scheduleAhead = 0.24;
    while (audio.nextBeatTime < now + scheduleAhead) {
      scheduleMusicStep(audio.nextBeatTime, audio.beat);
      audio.nextBeatTime += stepDur;
      audio.beat += 1;
    }
  }

  function playSfx(name, payload = null) {
    if (!audio.initialized || !audio.ctx || audio.muted) return;
    if (audio.ctx.state !== "running") return;
    const t = audio.ctx.currentTime;

    if (name === "shoot") {
      if (!canPlaySfx("shoot", 0.014)) return;
      const weapon = payload || getCurrentWeapon();
      const rawPower = weapon ? (weapon.damage * weapon.pellets) / 130 : 0.7;
      const power = clamp(rawPower, 0.45, 1.45);
      playTone({
        time: t,
        type: "square",
        freq: 220 + 90 * power,
        endFreq: 110 + 60 * power,
        gain: 0.06 * power,
        attack: 0.001,
        duration: 0.048,
        release: 0.032,
        filterType: "lowpass",
        filterFreq: 2600,
        filterQ: 0.7,
      });
      playTone({
        time: t,
        type: "sawtooth",
        freq: 130 + 70 * power,
        endFreq: 62 + 35 * power,
        gain: 0.05 * power,
        attack: 0.001,
        duration: 0.074,
        release: 0.06,
        filterType: "lowpass",
        filterFreq: 1800,
        filterQ: 0.9,
      });
      playNoise({
        time: t,
        gain: 0.026 * power,
        duration: 0.02,
        release: 0.03,
        highpass: 900,
        lowpass: 7800,
      });
      return;
    }

    if (name === "empty") {
      if (!canPlaySfx("empty", 0.11)) return;
      playTone({
        time: t,
        type: "square",
        freq: 510,
        endFreq: 320,
        gain: 0.045,
        attack: 0.001,
        duration: 0.02,
        release: 0.04,
      });
      return;
    }

    if (name === "reloadStart") {
      if (!canPlaySfx("reloadStart", 0.16)) return;
      playTone({
        time: t,
        type: "triangle",
        freq: 290,
        endFreq: 170,
        gain: 0.052,
        attack: 0.001,
        duration: 0.048,
        release: 0.05,
      });
      playNoise({
        time: t + 0.01,
        gain: 0.022,
        duration: 0.024,
        release: 0.03,
        highpass: 1800,
        lowpass: 6200,
      });
      return;
    }

    if (name === "reloadEnd") {
      if (!canPlaySfx("reloadEnd", 0.18)) return;
      playTone({
        time: t,
        type: "triangle",
        freq: 420,
        endFreq: 260,
        gain: 0.05,
        attack: 0.001,
        duration: 0.05,
        release: 0.05,
      });
      playTone({
        time: t + 0.055,
        type: "triangle",
        freq: 360,
        endFreq: 210,
        gain: 0.043,
        attack: 0.001,
        duration: 0.048,
        release: 0.05,
      });
      return;
    }

    if (name === "hit") {
      if (!canPlaySfx("hit", 0.03)) return;
      playTone({
        time: t,
        type: "sine",
        freq: 900,
        endFreq: 640,
        gain: 0.034,
        attack: 0.001,
        duration: 0.028,
        release: 0.03,
      });
      return;
    }

    if (name === "kill") {
      if (!canPlaySfx("kill", 0.08)) return;
      playTone({
        time: t,
        type: "triangle",
        freq: 620,
        endFreq: 500,
        gain: 0.05,
        attack: 0.001,
        duration: 0.05,
        release: 0.06,
      });
      playTone({
        time: t + 0.045,
        type: "triangle",
        freq: 760,
        endFreq: 620,
        gain: 0.04,
        attack: 0.001,
        duration: 0.05,
        release: 0.06,
      });
      return;
    }

    if (name === "damage") {
      if (!canPlaySfx("damage", 0.11)) return;
      playTone({
        time: t,
        type: "sawtooth",
        freq: 180,
        endFreq: 92,
        gain: 0.052,
        attack: 0.001,
        duration: 0.08,
        release: 0.08,
        filterType: "lowpass",
        filterFreq: 1200,
        filterQ: 0.8,
      });
      return;
    }

    if (name === "pickup") {
      if (!canPlaySfx("pickup", 0.05)) return;
      const type = payload || "heal";
      if (type === "heal") {
        playTone({ time: t, type: "sine", freq: 540, endFreq: 660, gain: 0.04, duration: 0.09, release: 0.07 });
      } else if (type === "rapid") {
        playTone({ time: t, type: "triangle", freq: 720, endFreq: 980, gain: 0.045, duration: 0.08, release: 0.06 });
        playTone({ time: t + 0.05, type: "triangle", freq: 880, endFreq: 1160, gain: 0.04, duration: 0.06, release: 0.05 });
      } else {
        playTone({ time: t, type: "triangle", freq: 430, endFreq: 580, gain: 0.044, duration: 0.08, release: 0.08 });
      }
      return;
    }

    if (name === "merchantOpen") {
      playTone({ time: t, type: "sine", freq: 460, endFreq: 660, gain: 0.048, duration: 0.07, release: 0.06 });
      return;
    }

    if (name === "merchantClose") {
      playTone({ time: t, type: "sine", freq: 620, endFreq: 380, gain: 0.04, duration: 0.05, release: 0.06 });
      return;
    }

    if (name === "search") {
      playNoise({ time: t, gain: 0.028, duration: 0.03, release: 0.05, highpass: 1200, lowpass: 5200 });
      playTone({ time: t + 0.02, type: "triangle", freq: 430, endFreq: 510, gain: 0.03, duration: 0.06, release: 0.06 });
      return;
    }

    if (name === "buy") {
      playTone({ time: t, type: "triangle", freq: 520, endFreq: 680, gain: 0.05, duration: 0.07, release: 0.06 });
      playTone({ time: t + 0.055, type: "triangle", freq: 680, endFreq: 880, gain: 0.046, duration: 0.07, release: 0.06 });
      return;
    }

    if (name === "sell") {
      playTone({ time: t, type: "triangle", freq: 380, endFreq: 520, gain: 0.048, duration: 0.08, release: 0.07 });
      playTone({ time: t + 0.07, type: "triangle", freq: 560, endFreq: 760, gain: 0.044, duration: 0.07, release: 0.06 });
      return;
    }

    if (name === "deny") {
      if (!canPlaySfx("deny", 0.12)) return;
      playTone({ time: t, type: "square", freq: 280, endFreq: 220, gain: 0.04, duration: 0.06, release: 0.07 });
      return;
    }

    if (name === "waveUp") {
      playTone({ time: t, type: "triangle", freq: 450, endFreq: 570, gain: 0.04, duration: 0.09, release: 0.08 });
      playTone({ time: t + 0.07, type: "triangle", freq: 580, endFreq: 760, gain: 0.046, duration: 0.09, release: 0.08 });
      playTone({ time: t + 0.14, type: "triangle", freq: 760, endFreq: 980, gain: 0.05, duration: 0.1, release: 0.09 });
      return;
    }

    if (name === "death") {
      playTone({
        time: t,
        type: "sawtooth",
        freq: 240,
        endFreq: 70,
        gain: 0.09,
        attack: 0.001,
        duration: 0.32,
        release: 0.2,
        filterType: "lowpass",
        filterFreq: 900,
        filterQ: 0.9,
      });
      playNoise({
        time: t,
        gain: 0.025,
        duration: 0.2,
        release: 0.14,
        highpass: 480,
        lowpass: 2100,
      });
    }
  }

  function getCurrentWeapon() {
    return WEAPONS[state.weaponIndex] || WEAPONS[0];
  }

  function showToast(text, duration = 2.4) {
    state.toastText = text;
    state.toastTimer = duration;
  }

  function getTotalTreasureCount() {
    let total = 0;
    for (const t of TREASURES) total += state.treasures[t.id] || 0;
    return total;
  }

  function getSellAllValue() {
    let total = 0;
    for (const t of TREASURES) total += (state.treasures[t.id] || 0) * t.value;
    return total;
  }

  function sellAllTreasures() {
    const total = getSellAllValue();
    if (total <= 0) {
      showToast("背包里没有可售卖宝物", 1.8);
      playSfx("deny");
      return;
    }
    for (const t of TREASURES) state.treasures[t.id] = 0;
    state.currency += total;
    playSfx("sell");
    showToast(`卖出全部宝物，获得 ${total} 货币`, 2.6);
  }

  function initTreasureInventory() {
    const inv = {};
    for (const t of TREASURES) inv[t.id] = 0;
    return inv;
  }

  function rollTreasure() {
    const r = Math.random();
    let acc = 0;
    for (const q of TREASURE_QUALITIES) {
      acc += q.weight;
      if (r <= acc) {
        const pool = TREASURES.filter((t) => t.quality === q.label);
        return pool[Math.floor(Math.random() * pool.length)];
      }
    }
    return TREASURES[Math.floor(Math.random() * TREASURES.length)];
  }

  function canUseWeapon(index) {
    return !!state.weaponUnlocked[index];
  }

  function allWeaponsUnlocked() {
    return state.weaponUnlocked.every(Boolean);
  }

  function findNextUnownedWeapon(startIndex, direction = 1) {
    if (allWeaponsUnlocked()) return startIndex;
    const len = WEAPONS.length;
    let idx = startIndex;
    for (let i = 0; i < len; i += 1) {
      idx = (idx + direction + len) % len;
      if (!state.weaponUnlocked[idx]) return idx;
    }
    return startIndex;
  }

  function initWeaponAmmo() {
    const ammo = {};
    for (const weapon of WEAPONS) {
      ammo[weapon.id] = {
        mag: weapon.magSize,
        reserve: weapon.reserveMax,
      };
    }
    return ammo;
  }

  function initWeaponUnlocks() {
    const unlocked = new Array(WEAPONS.length).fill(false);
    unlocked[0] = true;
    return unlocked;
  }

  function getWeaponAmmo(weapon = getCurrentWeapon()) {
    return state.weaponAmmo[weapon.id];
  }

  function finishReload() {
    const weapon = getCurrentWeapon();
    const ammo = getWeaponAmmo(weapon);
    if (!ammo) return;
    const need = Math.max(0, weapon.magSize - ammo.mag);
    const take = Math.min(need, ammo.reserve);
    ammo.mag += take;
    ammo.reserve -= take;
    state.isReloading = false;
    state.reloadTimer = 0;
    if (take > 0) playSfx("reloadEnd");
  }

  function startReload() {
    if (!state.running || state.paused || state.merchantOpen || state.isReloading) return;
    const weapon = getCurrentWeapon();
    const ammo = getWeaponAmmo(weapon);
    if (!ammo) return;
    if (ammo.mag >= weapon.magSize) return;
    if (ammo.reserve <= 0) return;
    state.isReloading = true;
    state.reloadTimer = weapon.reloadTime;
    playSfx("reloadStart");
  }

  function updateReload(dt) {
    if (!state.isReloading) return;
    state.reloadTimer -= dt;
    if (state.reloadTimer <= 0) {
      finishReload();
    }
  }

  function switchWeapon(index) {
    if (index < 0 || index >= WEAPONS.length) return;
    if (!canUseWeapon(index)) {
      showToast("该武器未解锁，可在商人处购买", 1.9);
      return;
    }
    if (state.isReloading) {
      state.isReloading = false;
      state.reloadTimer = 0;
    }
    state.weaponIndex = index;
  }

  function setOverlay(title, text) {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function isWall(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= MAP_W || iy >= MAP_H) return true;
    return MAP[iy][ix] !== "0";
  }

  function canMoveTo(x, y, radius, ignoreEnemy = null) {
    if (
      isWall(x - radius, y - radius) ||
      isWall(x + radius, y - radius) ||
      isWall(x - radius, y + radius) ||
      isWall(x + radius, y + radius)
    ) {
      return false;
    }

    for (const e of state.enemies) {
      if (e === ignoreEnemy) continue;
      const d = Math.hypot(x - e.x, y - e.y);
      if (d < radius + e.r * 0.85) return false;
    }

    for (const prop of state.sceneProps) {
      const pr = getPropCollisionRadius(prop);
      const d = Math.hypot(x - prop.x, y - prop.y);
      if (d < radius + pr) return false;
    }

    return true;
  }

  function castRay(originX, originY, rayAngle, maxDist = MAX_RAY_DIST) {
    const dirX = Math.cos(rayAngle);
    const dirY = Math.sin(rayAngle);

    let mapX = Math.floor(originX);
    let mapY = Math.floor(originY);

    const deltaDistX = dirX === 0 ? 1e30 : Math.abs(1 / dirX);
    const deltaDistY = dirY === 0 ? 1e30 : Math.abs(1 / dirY);

    let stepX = 0;
    let stepY = 0;
    let sideDistX = 0;
    let sideDistY = 0;

    if (dirX < 0) {
      stepX = -1;
      sideDistX = (originX - mapX) * deltaDistX;
    } else {
      stepX = 1;
      sideDistX = (mapX + 1 - originX) * deltaDistX;
    }

    if (dirY < 0) {
      stepY = -1;
      sideDistY = (originY - mapY) * deltaDistY;
    } else {
      stepY = 1;
      sideDistY = (mapY + 1 - originY) * deltaDistY;
    }

    let side = 0;
    let dist = maxDist;

    for (let i = 0; i < MAP_W * MAP_H; i += 1) {
      if (sideDistX < sideDistY) {
        mapX += stepX;
        dist = sideDistX;
        sideDistX += deltaDistX;
        side = 0;
      } else {
        mapY += stepY;
        dist = sideDistY;
        sideDistY += deltaDistY;
        side = 1;
      }

      if (mapX < 0 || mapY < 0 || mapX >= MAP_W || mapY >= MAP_H) {
        return { dist: maxDist, side, cell: "1" };
      }

      const cell = MAP[mapY][mapX];
      if (cell !== "0") {
        return { dist: Math.min(dist, maxDist), side, cell };
      }

      if (dist > maxDist) break;
    }

    return { dist: maxDist, side: 0, cell: "0" };
  }

  function hasLineOfSight(x1, y1, x2, y2) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const d = Math.hypot(x2 - x1, y2 - y1);
    const wall = castRay(x1, y1, a, d + 0.05).dist;
    return wall >= d - 0.03;
  }

  function initPlayer() {
    return {
      x: 2.5,
      y: 1.5,
      angle: 0,
      radius: 0.22,
      speed: 3.25,
      sprintMul: 1.62,
      turnSpeed: 2.5,
      hp: 300,
      maxHp: 300,
      stamina: 100,
      maxStamina: 100,
      fireCooldown: 0,
      kick: 0,
    };
  }

  function randomFreePos(minPlayerDist = 5) {
    const p = state.player;
    for (let i = 0; i < 180; i += 1) {
      const x = 1 + Math.floor(Math.random() * (MAP_W - 2)) + 0.5;
      const y = 1 + Math.floor(Math.random() * (MAP_H - 2)) + 0.5;
      if (isWall(x, y)) continue;
      if (Math.hypot(x - p.x, y - p.y) < minPlayerDist) continue;
      let blocked = false;
      for (const e of state.enemies) {
        if (Math.hypot(x - e.x, y - e.y) < 1) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        for (const prop of state.sceneProps) {
          if (Math.hypot(x - prop.x, y - prop.y) < 0.9) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) return { x, y };
    }
    return { x: MAP_W - 2.5, y: MAP_H - 2.5 };
  }

  function initSceneProps() {
    const p = state.player;
    const props = [];
    for (const item of SCENE_LAYOUT) {
      if (isWall(item.x, item.y)) continue;
      // Keep doorway lanes clear to avoid getting snagged at narrow frames.
      if (DOOR_CENTERS.some((d) => Math.hypot(item.x - d.x, item.y - d.y) < 1.1)) continue;
      if (Math.hypot(item.x - p.x, item.y - p.y) < 1.2) continue;
      props.push({
        ...item,
        id: `${item.type}_${props.length + 1}`,
        looted: false,
        searchable: item.type === "crate" || item.type === "barrel" || item.type === "console",
        seed: rand(0, TAU),
      });
    }
    return props;
  }

  function spawnEnemy() {
    const pos = randomFreePos(Math.max(4.5, 8 - state.wave * 0.2));
    const hpBase = 65 + state.wave * 10;
    state.enemies.push({
      x: pos.x,
      y: pos.y,
      r: 0.28,
      hp: hpBase,
      maxHp: hpBase,
      speed: rand(1.05, 1.5) + state.wave * 0.045,
      shootCd: rand(0.5, 1.6),
      hitTimer: 0,
      variant: Math.floor(rand(0, 3)),
      heightScale: rand(0.92, 1.15),
      walkSeed: rand(0, TAU),
    });
  }

  function getPropCollisionRadius(prop) {
    if (prop.type === "merchant") return 0.3;
    if (prop.type === "lamp") return 0.18;
    if (prop.type === "barricade") return 0.31;
    if (prop.type === "crate") return 0.23;
    if (prop.type === "console") return 0.24;
    if (prop.type === "barrel") return 0.2;
    return 0.22;
  }

  function spawnPickup(forceType = null) {
    const pos = randomFreePos(2.6);
    const roll = Math.random();
    const type =
      forceType ||
      (roll < 0.38 ? "heal" : roll < 0.69 ? "rapid" : "shield");

    state.pickups.push({
      x: pos.x,
      y: pos.y,
      r: 0.26,
      type,
      ttl: 18,
      pulse: rand(0, TAU),
    });
  }

  function getNearestInteractable(maxDist = 1.35) {
    const p = state.player;
    let best = null;
    let bestD = maxDist;
    for (const prop of state.sceneProps) {
      if (!(prop.type === "merchant" || prop.searchable)) continue;
      const d = Math.hypot(prop.x - p.x, prop.y - p.y);
      if (d < bestD) {
        best = prop;
        bestD = d;
      }
    }
    return best;
  }

  function interactWithProp(prop) {
    if (!prop) return;
    if (prop.type === "merchant") {
      state.merchantOpen = !state.merchantOpen;
      if (state.merchantOpen) {
        const start = (state.weaponIndex - 1 + WEAPONS.length) % WEAPONS.length;
        state.merchantIndex = findNextUnownedWeapon(start, 1);
        playSfx("merchantOpen");
      } else {
        playSfx("merchantClose");
      }
      state.isReloading = false;
      state.reloadTimer = 0;
      keys.clear();
      mouse.down = false;
      mouse.rightDown = false;
      showToast(state.merchantOpen ? "已打开商人交易" : "已关闭商人交易", 1.2);
      return;
    }

    if (!prop.searchable) return;
    if (prop.looted) {
      showToast("这个容器已经搜过了", 1.4);
      playSfx("deny");
      return;
    }

    prop.looted = true;
    const treasure = rollTreasure();
    state.treasures[treasure.id] = (state.treasures[treasure.id] || 0) + 1;
    state.score += 25;
    emitParticles(prop.x, prop.y, 10, "#e9d5ff");
    playSfx("search");
    showToast(`搜到 ${treasure.name}（价值 ${treasure.value}）`, 2.5);
  }

  function buyMerchantWeapon() {
    const idx = state.merchantIndex;
    const weapon = WEAPONS[idx];
    if (!weapon) return;
    if (state.weaponUnlocked[idx]) {
      showToast(`${weapon.name} 已拥有，不能重复兑换`, 1.7);
      playSfx("deny");
      return;
    }
    if (state.currency < weapon.price) {
      showToast(`货币不足，需要 ${weapon.price}`, 1.8);
      playSfx("deny");
      return;
    }
    state.currency -= weapon.price;
    state.weaponUnlocked[idx] = true;
    switchWeapon(idx);
    playSfx("buy");
    showToast(`已购买 ${weapon.name}`, 2.0);
    if (!allWeaponsUnlocked()) {
      state.merchantIndex = findNextUnownedWeapon(idx, 1);
    }
  }

  function updateInteraction(dt) {
    if (state.toastTimer > 0) state.toastTimer = Math.max(0, state.toastTimer - dt);
    const near = getNearestInteractable();
    state.interactTargetId = near ? near.id : "";
  }

  function applyDamage(amount) {
    const damageFactor = state.buffs.shield > 0 ? 0.55 : 1;
    state.player.hp -= amount * damageFactor;
    state.damageFlash = Math.max(state.damageFlash, 0.14);
    playSfx("damage");
  }

  function applyPickup(type) {
    const p = state.player;
    playSfx("pickup", type);
    if (type === "heal") {
      p.hp = clamp(p.hp + 85, 0, p.maxHp);
      state.score += 40;
      state.pickupPulse = 0.2;
      emitParticles(p.x + Math.cos(p.angle) * 0.4, p.y + Math.sin(p.angle) * 0.4, 16, "#fca5a5");
      return;
    }

    if (type === "rapid") {
      state.buffs.rapid = 12;
      state.score += 70;
      state.pickupPulse = 0.3;
      emitParticles(p.x + Math.cos(p.angle) * 0.4, p.y + Math.sin(p.angle) * 0.4, 18, "#67e8f9");
      return;
    }

    if (type === "shield") {
      state.buffs.shield = 10;
      state.score += 70;
      state.pickupPulse = 0.3;
      emitParticles(p.x + Math.cos(p.angle) * 0.4, p.y + Math.sin(p.angle) * 0.4, 18, "#fde68a");
    }
  }

  function emitParticles(x, y, count, color) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        x,
        y,
        vx: rand(-2.2, 2.2),
        vy: rand(-2.2, 2.2),
        life: rand(0.2, 0.55),
        ttl: rand(0.2, 0.55),
        color,
      });
    }
  }

  function syncHud() {
    const p = state.player;
    hpEl.textContent = `${Math.max(0, Math.floor(p.hp))} / ${p.maxHp}`;
    if (staminaEl) staminaEl.textContent = Math.max(0, Math.floor(p.stamina));
    scoreEl.textContent = `${Math.floor(state.score)}`;
    if (moneyEl) moneyEl.textContent = `${state.currency}`;
    if (treasureEl) treasureEl.textContent = `${getTotalTreasureCount()}`;
    killsEl.textContent = state.kills;
    waveEl.textContent = `${state.wave}`;
    if (weaponEl) weaponEl.textContent = getCurrentWeapon().name;
    if (ammoEl) {
      const weapon = getCurrentWeapon();
      const ammo = getWeaponAmmo(weapon);
      if (!ammo) {
        ammoEl.textContent = "--/--";
      } else if (state.isReloading) {
        ammoEl.textContent = `换弹 ${state.reloadTimer.toFixed(1)}s`;
      } else {
        ammoEl.textContent = `${ammo.mag}/${ammo.reserve}`;
      }
    }

    const active = [];
    if (state.buffs.rapid > 0) active.push(`攻速${Math.ceil(state.buffs.rapid)}s`);
    if (state.buffs.shield > 0) active.push(`护盾${Math.ceil(state.buffs.shield)}s`);
    if (buffEl) buffEl.textContent = active.length ? active.join(" / ") : "无";
  }

  function resetGame() {
    state.running = true;
    state.paused = false;
    state.time = 0;
    state.score = 0;
    state.kills = 0;
    state.wave = 1;
    if (!state.progressBooted) {
      state.weaponUnlocked = initWeaponUnlocks();
      state.currency = 0;
      state.treasures = initTreasureInventory();
      state.progressBooted = true;
    }
    state.weaponAmmo = initWeaponAmmo();
    state.weaponIndex = state.weaponUnlocked[state.weaponIndex] ? state.weaponIndex : 0;
    state.merchantOpen = false;
    state.merchantIndex = 0;
    state.interactTargetId = "";
    state.toastText = "";
    state.toastTimer = 0;
    state.isReloading = false;
    state.reloadTimer = 0;
    state.isSprinting = false;
    state.adsBlend = 0;
    state.viewFov = FOV;
    state.sceneProps = [];
    state.enemies = [];
    state.pickups = [];
    state.particles = [];
    state.spawnTimer = 0.8;
    state.pickupTimer = 5.5;
    state.waveTimer = 0;
    state.shootFlash = 0;
    state.damageFlash = 0;
    state.pickupPulse = 0;
    state.buffs.rapid = 0;
    state.buffs.shield = 0;
    state.player = initPlayer();
    state.sceneProps = initSceneProps();

    for (let i = 0; i < 3; i += 1) spawnEnemy();
    spawnPickup("heal");

    hideOverlay();
    syncHud();
  }

  function playerShoot(weapon) {
    const p = state.player;
    const ammo = getWeaponAmmo(weapon);
    if (!ammo || ammo.mag <= 0) {
      state.pickupPulse = Math.max(state.pickupPulse, 0.05);
      p.kick = Math.max(p.kick, 0.05);
      playSfx("empty");
      startReload();
      return;
    }
    ammo.mag -= 1;
    playSfx("shoot", weapon);

    const muzzleX = p.x + Math.cos(p.angle) * 0.5;
    const muzzleY = p.y + Math.sin(p.angle) * 0.5;
    let hitCount = 0;
    let killCount = 0;

    state.shootFlash = Math.max(state.shootFlash, weapon.flash);
    p.kick = Math.max(p.kick, weapon.kick);
    emitParticles(muzzleX, muzzleY, weapon.muzzleParticles, "#7dd3fc");

    const adsSpreadMul = 1 - state.adsBlend * (1 - weapon.adsSpreadMul);
    const sprintPenalty = state.isSprinting ? 1.8 : 1;
    const spreadNow = weapon.spread * adsSpreadMul * sprintPenalty;

    for (let i = 0; i < weapon.pellets; i += 1) {
      const shotAngle = p.angle + rand(-spreadNow, spreadNow);
      const wallDist = castRay(p.x, p.y, shotAngle, MAX_RAY_DIST).dist;

      let bestEnemy = null;
      let bestDist = Infinity;

      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > wallDist + 0.08) continue;

        const a = Math.atan2(dy, dx);
        const diff = Math.abs(angleDelta(shotAngle, a));
        const hitWindow = Math.atan2(e.r * 0.95, d);

        if (diff <= hitWindow && d < bestDist) {
          bestDist = d;
          bestEnemy = e;
        }
      }

      if (!bestEnemy) continue;

      const pelletDamage = weapon.damage * rand(0.9, 1.12) + state.wave * 0.45;
      bestEnemy.hp -= pelletDamage;
      bestEnemy.hitTimer = Math.max(bestEnemy.hitTimer, 0.18);
      state.score += weapon.hitScore;
      hitCount += 1;
      emitParticles(bestEnemy.x, bestEnemy.y, 8, "#fb7185");

      if (bestEnemy.hp <= 0) {
        state.kills += 1;
        killCount += 1;
        state.score += 140 + state.wave * 20 + weapon.killBonus;
        emitParticles(bestEnemy.x, bestEnemy.y, 20, "#fca5a5");
      }
    }

    if (killCount > 0) {
      playSfx("kill");
    } else if (hitCount > 0) {
      playSfx("hit");
    }

    if (weapon.class === "shotgun" && hitCount > 0) {
      // Shotgun close-range hit feedback.
      state.pickupPulse = Math.max(state.pickupPulse, 0.08);
    }
  }

  function updatePlayer(dt) {
    const p = state.player;

    let vx = 0;
    let vy = 0;
    const ca = Math.cos(p.angle);
    const sa = Math.sin(p.angle);

    if (keys.has("KeyW") || keys.has("ArrowUp")) {
      vx += ca;
      vy += sa;
    }
    if (keys.has("KeyS") || keys.has("ArrowDown")) {
      vx -= ca;
      vy -= sa;
    }
    if (keys.has("KeyA")) {
      vx += Math.cos(p.angle - Math.PI / 2);
      vy += Math.sin(p.angle - Math.PI / 2);
    }
    if (keys.has("KeyD")) {
      vx += Math.cos(p.angle + Math.PI / 2);
      vy += Math.sin(p.angle + Math.PI / 2);
    }

    const moveLen = Math.hypot(vx, vy);
    const wantsSprint = (keys.has("ShiftLeft") || keys.has("ShiftRight")) && moveLen > 0.1;
    const canSprint = wantsSprint && p.stamina > 1 && !mouse.rightDown && !state.isReloading;
    state.isSprinting = canSprint;

    if (canSprint) {
      p.stamina = Math.max(0, p.stamina - dt * 26);
    } else {
      p.stamina = Math.min(p.maxStamina, p.stamina + dt * 18);
    }

    const adsTarget = mouse.rightDown && !canSprint ? 1 : 0;
    state.adsBlend += (adsTarget - state.adsBlend) * Math.min(1, dt * 12);
    state.viewFov = FOV * (1 - state.adsBlend * 0.34);

    if (moveLen > 0) {
      const moveSpeed = p.speed * (canSprint ? p.sprintMul : 1) * (state.adsBlend > 0 ? 0.86 : 1);
      vx = (vx / moveLen) * moveSpeed * dt;
      vy = (vy / moveLen) * moveSpeed * dt;

      const nx = p.x + vx;
      if (canMoveTo(nx, p.y, p.radius)) p.x = nx;

      const ny = p.y + vy;
      if (canMoveTo(p.x, ny, p.radius)) p.y = ny;
    }

    if (keys.has("ArrowLeft") || keys.has("KeyQ")) p.angle -= p.turnSpeed * dt;
    if (keys.has("ArrowRight") || keys.has("KeyE")) p.angle += p.turnSpeed * dt;
    p.angle += mouse.turnDelta * 0.0025;
    mouse.turnDelta = 0;
    p.angle = normalizeAngle(p.angle);

    const weapon = getCurrentWeapon();
    p.fireCooldown -= dt;
    const rapidMul = state.buffs.rapid > 0 ? 0.65 : 1;
    const currentFireRate = weapon.fireRate * rapidMul;
    if (!state.isReloading && (mouse.down || keys.has("Space")) && p.fireCooldown <= 0) {
      p.fireCooldown = currentFireRate;
      playerShoot(weapon);
    }

    p.kick = Math.max(0, p.kick - dt * 2.9);
  }

  function updateEnemies(dt) {
    const p = state.player;

    for (const e of state.enemies) {
      e.hitTimer = Math.max(0, e.hitTimer - dt);

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;

      if (d > 0.95) {
        const speed = e.speed * dt;
        const nx = e.x + (dx / d) * speed;
        const ny = e.y + (dy / d) * speed;

        if (canMoveTo(nx, e.y, e.r, e)) e.x = nx;
        if (canMoveTo(e.x, ny, e.r, e)) e.y = ny;
      }

      e.shootCd -= dt;
      if (e.shootCd <= 0 && d < 9.5 && hasLineOfSight(e.x, e.y, p.x, p.y)) {
        const hitChance = clamp(0.6 - d * 0.045 + state.wave * 0.018, 0.18, 0.72);
        if (Math.random() < hitChance) {
          applyDamage(8 + state.wave * 1.15);
        }
        e.shootCd = rand(0.7, 1.7) * Math.max(0.52, 1 - state.wave * 0.04);
      }

      if (d < p.radius + e.r + 0.05) {
        applyDamage(16 * dt);
      }
    }

    if (p.hp <= 0) {
      p.hp = 0;
      if (state.running) playSfx("death");
      state.running = false;
      setOverlay("你被击倒", "按 R 重新开始");
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }

    state.enemies = state.enemies.filter((e) => e.hp > 0);
  }

  function updateWaveAndSpawn(dt) {
    state.waveTimer += dt;
    const newWave = 1 + Math.floor(state.waveTimer / 24);
    if (newWave > state.wave) {
      state.wave = newWave;
      state.score += 320;
      playSfx("waveUp");
    }

    const enemyTarget = 3 + Math.floor(state.wave * 1.8);
    state.spawnTimer -= dt;
    if (state.enemies.length < enemyTarget && state.spawnTimer <= 0) {
      spawnEnemy();
      if (Math.random() < Math.min(0.42, 0.06 * state.wave)) spawnEnemy();
      state.spawnTimer = Math.max(0.3, 1.25 - state.wave * 0.07);
    }
  }

  function updatePickupsAndBuffs(dt) {
    state.buffs.rapid = Math.max(0, state.buffs.rapid - dt);
    state.buffs.shield = Math.max(0, state.buffs.shield - dt);
    state.pickupPulse = Math.max(0, state.pickupPulse - dt);

    state.pickupTimer -= dt;
    const maxOnMap = 2 + Math.floor(state.wave * 0.35);
    if (state.pickupTimer <= 0 && state.pickups.length < maxOnMap) {
      spawnPickup();
      state.pickupTimer = rand(7.5, 12.5);
    }

    const p = state.player;
    const kept = [];
    for (const item of state.pickups) {
      item.ttl -= dt;
      item.pulse += dt * 2.4;

      const d = Math.hypot(item.x - p.x, item.y - p.y);
      if (d < item.r + p.radius + 0.14) {
        applyPickup(item.type);
        continue;
      }

      if (item.ttl <= 0) {
        emitParticles(item.x, item.y, 8, "#cbd5e1");
        continue;
      }

      kept.push(item);
    }
    state.pickups = kept;
  }

  function updateParticles(dt) {
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      p.vx *= 0.95;
      p.vy *= 0.95;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
  }

  function drawFloorCeiling3D() {
    const p = state.player;
    const horizon = H * 0.5;
    const viewFov = state.viewFov || FOV;

    const sky = ctx.createLinearGradient(0, 0, 0, horizon + 18);
    sky.addColorStop(0, "#9cd8ff");
    sky.addColorStop(0.45, "#649ad8");
    sky.addColorStop(1, "#233f63");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon + 18);

    const sunX = W * 0.78;
    const sunY = H * 0.17;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, H * 0.38);
    glow.addColorStop(0, "rgba(255, 246, 216, 0.96)");
    glow.addColorStop(0.2, "rgba(255, 236, 174, 0.34)");
    glow.addColorStop(1, "rgba(255, 236, 174, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, horizon + 40);

    const leftA = p.angle - viewFov / 2;
    const rightA = p.angle + viewFov / 2;
    const leftX = Math.cos(leftA);
    const leftY = Math.sin(leftA);
    const rightX = Math.cos(rightA);
    const rightY = Math.sin(rightA);
    const camZ = H * 0.5;
    const xStepScale = 3;

    for (let y = Math.floor(horizon) + 1; y < H; y += 1) {
      const row = y - horizon;
      const rowDist = camZ / row;

      let worldX = p.x + rowDist * leftX;
      let worldY = p.y + rowDist * leftY;
      const stepX = (rowDist * (rightX - leftX)) / W * xStepScale;
      const stepY = (rowDist * (rightY - leftY)) / W * xStepScale;

      const shade = clamp(1 - rowDist / 18, 0.07, 1);
      const fog = clamp((rowDist - 6) / 14, 0, 0.72);
      const cy = Math.floor(horizon - row);

      for (let x = 0; x < W; x += xStepScale) {
        const tileX = Math.floor(worldX);
        const tileY = Math.floor(worldY);
        const checker = ((tileX ^ tileY) & 1) === 0 ? 1 : 0.72;
        const micro = ((Math.floor(worldX * 5) + Math.floor(worldY * 5)) & 1) === 0 ? 1 : 0.92;
        const blocked = isWall(worldX, worldY);

        const floorTint = blocked ? 0.56 : 1;
        const floorR = Math.floor((42 + 98 * shade * checker) * micro * floorTint);
        const floorG = Math.floor((49 + 108 * shade * checker) * micro * floorTint);
        const floorB = Math.floor((57 + 118 * shade * checker) * micro * floorTint);
        ctx.fillStyle = `rgb(${floorR}, ${floorG}, ${floorB})`;
        ctx.fillRect(x, y, xStepScale, 1);

        if (fog > 0) {
          ctx.fillStyle = `rgba(12, 18, 26, ${fog * 0.58})`;
          ctx.fillRect(x, y, xStepScale, 1);
        }

        if (cy >= 0) {
          const ceilMicro = ((Math.floor(worldX * 3) + Math.floor(worldY * 3)) & 1) === 0 ? 1 : 0.9;
          const ceilShade = clamp(0.26 + shade * 0.5, 0.12, 0.78);
          const ceilR = Math.floor((28 + 74 * ceilShade) * ceilMicro);
          const ceilG = Math.floor((42 + 92 * ceilShade) * ceilMicro);
          const ceilB = Math.floor((68 + 106 * ceilShade) * ceilMicro);
          ctx.fillStyle = `rgb(${ceilR}, ${ceilG}, ${ceilB})`;
          ctx.fillRect(x, cy, xStepScale, 1);

          if (fog > 0) {
            ctx.fillStyle = `rgba(8, 12, 20, ${fog * 0.4})`;
            ctx.fillRect(x, cy, xStepScale, 1);
          }
        }

        worldX += stepX;
        worldY += stepY;
      }
    }

    ctx.fillStyle = "rgba(255,255,255,0.055)";
    ctx.fillRect(0, horizon - 2, W, 4);
  }

  function drawWalls() {
    const p = state.player;
    const viewFov = state.viewFov || FOV;

    for (let x = 0; x < W; x += WALL_STRIDE) {
      const rayAngle = p.angle - viewFov / 2 + (x / W) * viewFov;
      const hit = castRay(p.x, p.y, rayAngle, MAX_RAY_DIST);

      let dist = hit.dist * Math.cos(rayAngle - p.angle);
      dist = Math.max(0.0001, dist);
      const drawW = Math.min(WALL_STRIDE, W - x);
      for (let i = 0; i < drawW; i += 1) state.depth[x + i] = dist;

      const wallH = Math.min(H * 1.55, H / dist);
      const y = (H - wallH) * 0.5;

      const brightnessBase = clamp(1 - dist / 16, 0.14, 1);
      const sideShade = hit.side === 1 ? 0.78 : 1;

      const hitPos =
        hit.side === 0
          ? p.y + hit.dist * Math.sin(rayAngle)
          : p.x + hit.dist * Math.cos(rayAngle);
      const textureBand = Math.floor((hitPos - Math.floor(hitPos)) * 7) % 2 === 0 ? 1 : 0.88;

      const shade = brightnessBase * sideShade * textureBand;
      const pulseLight = state.pickupPulse > 0 ? state.pickupPulse * 0.2 : 0;
      const r = Math.floor(40 + 132 * (shade + pulseLight));
      const g = Math.floor(60 + 154 * (shade + pulseLight * 0.8));
      const b = Math.floor(84 + 162 * (shade + pulseLight * 1.2));

      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(x, y, drawW, wallH);

      // Vertical seams make walls feel less flat.
      if ((x & 7) === 0 && wallH > 40) {
        ctx.fillStyle = `rgba(8, 12, 18, ${0.08 + (1 - shade) * 0.1})`;
        ctx.fillRect(x, y, drawW, wallH);
      }

      const fog = clamp((dist - 4) / 16, 0, 0.62);
      if (fog > 0) {
        ctx.fillStyle = `rgba(12, 18, 28, ${fog})`;
        ctx.fillRect(x, y, drawW, wallH);
      }
    }
  }

  function shadeRgb(rgb, mul, add = 0) {
    const r = clamp(Math.floor(rgb[0] * mul + add), 0, 255);
    const g = clamp(Math.floor(rgb[1] * mul + add), 0, 255);
    const b = clamp(Math.floor(rgb[2] * mul + add), 0, 255);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function drawSceneProps() {
    const p = state.player;
    const viewFov = state.viewFov || FOV;
    const sprites = [];

    for (const prop of state.sceneProps) {
      const dx = prop.x - p.x;
      const dy = prop.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.2 || dist > MAX_RAY_DIST) continue;

      const rel = angleDelta(p.angle, Math.atan2(dy, dx));
      if (Math.abs(rel) > viewFov * 0.68) continue;

      const screenX = (rel / (viewFov / 2)) * (W / 2) + W / 2;
      const size = Math.min(H * 1.1, (H / dist) * (prop.scale || 0.56));
      sprites.push({ prop, dist, screenX, size });
    }

    sprites.sort((a, b) => b.dist - a.dist);

    for (const s of sprites) {
      const col = Math.floor(s.screenX);
      if (col < 0 || col >= W) continue;
      if (s.dist >= state.depth[col] + 0.04) continue;

      const shade = clamp(1 - s.dist / 16, 0.24, 1);
      const wobble = Math.sin(state.time * 1.8 + s.prop.seed) * s.size * 0.012;
      const yBase = H * 0.58 + s.size * 0.2 + wobble;

      ctx.save();
      ctx.translate(s.screenX, yBase);

      // Ground contact shadow.
      ctx.fillStyle = `rgba(0, 0, 0, ${0.22 * shade})`;
      ctx.beginPath();
      ctx.ellipse(0, s.size * 0.03, s.size * 0.24, s.size * 0.08, 0, 0, TAU);
      ctx.fill();

      if (s.prop.type === "crate") {
        const body = shadeRgb([110, 92, 74], shade);
        const top = shadeRgb([162, 138, 112], shade * 1.02);
        const edge = shadeRgb([74, 58, 44], shade * 0.9);

        ctx.fillStyle = body;
        ctx.fillRect(-s.size * 0.18, -s.size * 0.34, s.size * 0.36, s.size * 0.36);
        ctx.fillStyle = top;
        ctx.fillRect(-s.size * 0.18, -s.size * 0.40, s.size * 0.36, s.size * 0.08);
        ctx.strokeStyle = edge;
        ctx.lineWidth = Math.max(1, s.size * 0.018);
        ctx.strokeRect(-s.size * 0.18, -s.size * 0.34, s.size * 0.36, s.size * 0.36);
        ctx.beginPath();
        ctx.moveTo(-s.size * 0.08, -s.size * 0.34);
        ctx.lineTo(-s.size * 0.08, s.size * 0.02);
        ctx.moveTo(s.size * 0.08, -s.size * 0.34);
        ctx.lineTo(s.size * 0.08, s.size * 0.02);
        ctx.stroke();
      } else if (s.prop.type === "barrel") {
        const body = shadeRgb([70, 108, 142], shade);
        const band = shadeRgb([184, 206, 226], shade * 0.95);
        const cap = shadeRgb([40, 63, 84], shade * 0.92);

        ctx.fillStyle = body;
        ctx.fillRect(-s.size * 0.13, -s.size * 0.36, s.size * 0.26, s.size * 0.38);
        ctx.fillStyle = band;
        ctx.fillRect(-s.size * 0.13, -s.size * 0.24, s.size * 0.26, s.size * 0.04);
        ctx.fillRect(-s.size * 0.13, -s.size * 0.08, s.size * 0.26, s.size * 0.04);
        ctx.fillStyle = cap;
        ctx.beginPath();
        ctx.ellipse(0, -s.size * 0.36, s.size * 0.13, s.size * 0.04, 0, 0, TAU);
        ctx.fill();
      } else if (s.prop.type === "barricade") {
        const body = shadeRgb([126, 128, 132], shade);
        const stripe = shadeRgb([244, 164, 44], shade * 1.04);
        const dark = shadeRgb([72, 74, 78], shade * 0.88);

        ctx.fillStyle = body;
        ctx.fillRect(-s.size * 0.34, -s.size * 0.22, s.size * 0.68, s.size * 0.18);
        ctx.fillStyle = stripe;
        ctx.fillRect(-s.size * 0.28, -s.size * 0.16, s.size * 0.56, s.size * 0.03);
        ctx.fillStyle = dark;
        ctx.fillRect(-s.size * 0.34, -s.size * 0.06, s.size * 0.68, s.size * 0.03);
      } else if (s.prop.type === "lamp") {
        const pole = shadeRgb([150, 164, 176], shade * 0.88);
        const light = shadeRgb([255, 232, 170], shade * 1.08);

        const glow = ctx.createRadialGradient(0, -s.size * 0.53, 2, 0, -s.size * 0.53, s.size * 0.5);
        glow.addColorStop(0, `rgba(255, 232, 164, ${0.8 * shade})`);
        glow.addColorStop(1, "rgba(255, 232, 164, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -s.size * 0.53, s.size * 0.5, 0, TAU);
        ctx.fill();

        ctx.fillStyle = pole;
        ctx.fillRect(-s.size * 0.02, -s.size * 0.46, s.size * 0.04, s.size * 0.45);
        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.ellipse(0, -s.size * 0.53, s.size * 0.07, s.size * 0.05, 0, 0, TAU);
        ctx.fill();
      } else if (s.prop.type === "console") {
        const base = shadeRgb([68, 80, 96], shade);
        const frame = shadeRgb([126, 142, 160], shade * 0.98);
        const screen = shadeRgb([86, 228, 232], shade * 0.95);

        ctx.fillStyle = base;
        ctx.fillRect(-s.size * 0.17, -s.size * 0.26, s.size * 0.34, s.size * 0.28);
        ctx.fillStyle = frame;
        ctx.fillRect(-s.size * 0.15, -s.size * 0.40, s.size * 0.3, s.size * 0.16);
        ctx.fillStyle = screen;
        ctx.fillRect(-s.size * 0.11, -s.size * 0.36, s.size * 0.22, s.size * 0.08);
        ctx.fillStyle = `rgba(255,255,255,${0.24 * shade})`;
        ctx.fillRect(-s.size * 0.11, -s.size * 0.36, s.size * 0.22, s.size * 0.03);
      } else if (s.prop.type === "merchant") {
        const coat = shadeRgb([52, 86, 124], shade * 0.95);
        const vest = shadeRgb([84, 124, 166], shade);
        const face = shadeRgb([214, 178, 148], shade * 0.98);
        const pad = shadeRgb([230, 194, 124], shade);

        ctx.fillStyle = coat;
        ctx.beginPath();
        ctx.moveTo(-s.size * 0.22, 0);
        ctx.lineTo(-s.size * 0.2, -s.size * 0.34);
        ctx.lineTo(-s.size * 0.09, -s.size * 0.62);
        ctx.lineTo(s.size * 0.09, -s.size * 0.62);
        ctx.lineTo(s.size * 0.2, -s.size * 0.34);
        ctx.lineTo(s.size * 0.22, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = vest;
        ctx.fillRect(-s.size * 0.1, -s.size * 0.42, s.size * 0.2, s.size * 0.28);

        ctx.fillStyle = face;
        ctx.beginPath();
        ctx.ellipse(0, -s.size * 0.7, s.size * 0.08, s.size * 0.1, 0, 0, TAU);
        ctx.fill();

        ctx.fillStyle = pad;
        ctx.fillRect(-s.size * 0.08, -s.size * 0.3, s.size * 0.16, s.size * 0.06);

        ctx.fillStyle = `rgba(255, 244, 196, ${0.55 * shade})`;
        ctx.beginPath();
        ctx.arc(0, -s.size * 0.95, s.size * 0.06, 0, TAU);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawPickups() {
    const p = state.player;
    const viewFov = state.viewFov || FOV;
    const sprites = [];

    for (const item of state.pickups) {
      const dx = item.x - p.x;
      const dy = item.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.1 || dist > MAX_RAY_DIST) continue;

      const rel = angleDelta(p.angle, Math.atan2(dy, dx));
      if (Math.abs(rel) > viewFov * 0.65) continue;

      const screenX = (rel / (viewFov / 2)) * (W / 2) + W / 2;
      const size = Math.min(H * 0.95, (H / dist) * 0.58);
      sprites.push({ item, dist, screenX, size });
    }

    sprites.sort((a, b) => b.dist - a.dist);

    for (const s of sprites) {
      const col = Math.floor(s.screenX);
      if (col < 0 || col >= W) continue;
      if (s.dist >= state.depth[col] + 0.06) continue;

      const meta = PICKUP_TYPES[s.item.type];
      const shade = clamp(1 - s.dist / 14, 0.28, 1);
      const blink = s.item.ttl < 4 ? (Math.sin(state.time * 14) * 0.5 + 0.5) * 0.35 : 0;
      const lifeAlpha = clamp(s.item.ttl / 18, 0.3, 1);
      const yBase = H * 0.57 + s.size * 0.2 + Math.sin(s.item.pulse) * 6;

      ctx.save();
      ctx.translate(s.screenX, yBase);
      ctx.globalAlpha = lifeAlpha;

      const halo = ctx.createRadialGradient(0, -s.size * 0.58, s.size * 0.02, 0, -s.size * 0.58, s.size * 0.42);
      halo.addColorStop(0, "rgba(255,255,255,0.95)");
      halo.addColorStop(0.25, `${meta.color}cc`);
      halo.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, -s.size * 0.58, s.size * 0.42, 0, TAU);
      ctx.fill();

      ctx.fillStyle = meta.color;
      ctx.beginPath();
      ctx.arc(0, -s.size * 0.58, s.size * 0.18, 0, TAU);
      ctx.fill();

      ctx.fillStyle = `rgba(255,255,255,${0.82 + blink})`;
      ctx.font = `bold ${Math.max(12, s.size * 0.18)}px Avenir Next, PingFang SC, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(meta.glyph, 0, -s.size * 0.58);

      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function drawEnemies() {
    const p = state.player;
    const viewFov = state.viewFov || FOV;
    const sprites = [];

    const appearances = [
      {
        skin: [225, 186, 158],
        hair: [50, 34, 24],
        jacket: [71, 87, 98],
        vest: [48, 58, 66],
        pants: [63, 69, 77],
        boots: [28, 30, 34],
        accent: [153, 173, 190],
      },
      {
        skin: [192, 141, 110],
        hair: [30, 28, 24],
        jacket: [62, 76, 69],
        vest: [42, 53, 48],
        pants: [56, 64, 61],
        boots: [25, 26, 30],
        accent: [162, 188, 164],
      },
      {
        skin: [148, 108, 84],
        hair: [24, 18, 16],
        jacket: [70, 74, 84],
        vest: [50, 52, 60],
        pants: [54, 58, 68],
        boots: [23, 24, 28],
        accent: [180, 170, 152],
      },
      {
        skin: [108, 78, 63],
        hair: [18, 14, 12],
        jacket: [67, 80, 88],
        vest: [45, 56, 62],
        pants: [49, 55, 63],
        boots: [20, 22, 24],
        accent: [170, 182, 194],
      },
    ];

    for (const e of state.enemies) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      const angleTo = Math.atan2(dy, dx);
      const rel = angleDelta(p.angle, angleTo);

      if (Math.abs(rel) > viewFov * 0.68) continue;
      if (dist < 0.15 || dist > MAX_RAY_DIST) continue;

      const screenX = (rel / (viewFov / 2)) * (W / 2) + W / 2;
      const size = Math.min(H * 1.2, (H / dist) * 0.88 * e.heightScale);
      sprites.push({ e, dist, screenX, size });
    }

    sprites.sort((a, b) => b.dist - a.dist);

    for (const s of sprites) {
      const col = Math.floor(s.screenX);
      if (col < 0 || col >= W) continue;
      if (s.dist >= state.depth[col] + 0.08) continue;

      const look = appearances[(s.e.variant + Math.floor(s.e.walkSeed * 5)) % appearances.length];
      const shade = clamp(1 - s.dist / 15, 0.2, 1);
      const hitBoost = s.e.hitTimer > 0 ? 0.32 : 0;
      const x = s.screenX;
      const yBase = H * 0.56 + s.size * 0.18;
      const bob = Math.sin(state.time * 8 + s.e.walkSeed) * s.size * 0.03;
      const legSwing = Math.sin(state.time * 10 + s.e.walkSeed) * s.size * 0.032;
      const armSwing = Math.sin(state.time * 10 + s.e.walkSeed + Math.PI * 0.5) * s.size * 0.026;
      const faceSeed = Math.floor(s.e.walkSeed * 1000) % 4;

      ctx.save();
      ctx.translate(x, yBase + bob);

      ctx.fillStyle = `rgba(0, 0, 0, ${0.18 * shade})`;
      ctx.beginPath();
      ctx.ellipse(0, s.size * 0.02, s.size * 0.18, s.size * 0.07, 0, 0, TAU);
      ctx.fill();

      const skinMain = shadeRgb(look.skin, shade * 1.04, hitBoost * 24);
      const skinShadow = shadeRgb(look.skin, shade * 0.76, hitBoost * 12);
      const hairMain = shadeRgb(look.hair, shade * 0.96, hitBoost * 8);
      const jacketMain = shadeRgb(look.jacket, shade * 1.03, hitBoost * 22);
      const jacketDark = shadeRgb(look.jacket, shade * 0.68, hitBoost * 10);
      const vestMain = shadeRgb(look.vest, shade * 0.98, hitBoost * 16);
      const pantsMain = shadeRgb(look.pants, shade * 0.92, hitBoost * 10);
      const pantsDark = shadeRgb(look.pants, shade * 0.64);
      const bootsMain = shadeRgb(look.boots, shade * 0.9);
      const accentMain = shadeRgb(look.accent, shade * 1.05, hitBoost * 20);

      // Legs (pants)
      ctx.fillStyle = pantsMain;
      ctx.beginPath();
      ctx.ellipse(-s.size * 0.07, -s.size * 0.06 + legSwing, s.size * 0.06, s.size * 0.16, 0, 0, TAU);
      ctx.ellipse(s.size * 0.07, -s.size * 0.06 - legSwing, s.size * 0.06, s.size * 0.16, 0, 0, TAU);
      ctx.fill();

      ctx.fillStyle = pantsDark;
      ctx.fillRect(-s.size * 0.11, -s.size * 0.02 + legSwing * 0.25, s.size * 0.04, s.size * 0.13);
      ctx.fillRect(s.size * 0.07, -s.size * 0.02 - legSwing * 0.25, s.size * 0.04, s.size * 0.13);

      ctx.fillStyle = bootsMain;
      ctx.fillRect(-s.size * 0.14, s.size * 0.02, s.size * 0.09, s.size * 0.05);
      ctx.fillRect(s.size * 0.05, s.size * 0.02, s.size * 0.09, s.size * 0.05);

      // Torso (jacket + vest)
      const torsoGrad = ctx.createLinearGradient(0, -s.size * 0.84, 0, -s.size * 0.14);
      torsoGrad.addColorStop(0, jacketMain);
      torsoGrad.addColorStop(1, jacketDark);
      ctx.fillStyle = torsoGrad;
      ctx.beginPath();
      ctx.moveTo(-s.size * 0.17, -s.size * 0.12);
      ctx.lineTo(-s.size * 0.2, -s.size * 0.5);
      ctx.quadraticCurveTo(0, -s.size * 0.82, s.size * 0.2, -s.size * 0.5);
      ctx.lineTo(s.size * 0.17, -s.size * 0.12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = vestMain;
      ctx.fillRect(-s.size * 0.11, -s.size * 0.54, s.size * 0.22, s.size * 0.25);

      ctx.fillStyle = accentMain;
      ctx.fillRect(-s.size * 0.085, -s.size * 0.49, s.size * 0.17, s.size * 0.035);
      ctx.fillRect(-s.size * 0.085, -s.size * 0.43, s.size * 0.17, s.size * 0.035);
      ctx.fillRect(-s.size * 0.04, -s.size * 0.365, s.size * 0.08, s.size * 0.045);

      // Shoulders / arms
      ctx.fillStyle = jacketMain;
      ctx.beginPath();
      ctx.ellipse(-s.size * 0.2, -s.size * 0.52, s.size * 0.08, s.size * 0.09, 0, 0, TAU);
      ctx.ellipse(s.size * 0.2, -s.size * 0.52, s.size * 0.08, s.size * 0.09, 0, 0, TAU);
      ctx.fill();

      ctx.fillStyle = jacketDark;
      ctx.beginPath();
      ctx.ellipse(-s.size * 0.25, -s.size * 0.37 - armSwing * 0.42, s.size * 0.053, s.size * 0.16, -0.22, 0, TAU);
      ctx.ellipse(s.size * 0.25, -s.size * 0.37 + armSwing * 0.42, s.size * 0.053, s.size * 0.16, 0.22, 0, TAU);
      ctx.fill();

      ctx.fillStyle = skinShadow;
      ctx.beginPath();
      ctx.arc(-s.size * 0.28, -s.size * 0.29 - armSwing * 0.2, s.size * 0.025, 0, TAU);
      ctx.arc(s.size * 0.28, -s.size * 0.29 + armSwing * 0.2, s.size * 0.025, 0, TAU);
      ctx.fill();

      // Rifle silhouette held across torso.
      ctx.save();
      ctx.translate(-s.size * 0.02, -s.size * 0.36);
      ctx.rotate(-0.22 + Math.sin(state.time * 10 + s.e.walkSeed) * 0.02);
      ctx.fillStyle = shadeRgb([46, 50, 58], shade * 0.95, hitBoost * 8);
      ctx.fillRect(-s.size * 0.2, -s.size * 0.02, s.size * 0.42, s.size * 0.04);
      ctx.fillStyle = shadeRgb([76, 82, 90], shade * 0.9, hitBoost * 6);
      ctx.fillRect(-s.size * 0.09, -s.size * 0.045, s.size * 0.18, s.size * 0.03);
      ctx.fillStyle = shadeRgb([30, 32, 38], shade * 0.85);
      ctx.fillRect(s.size * 0.2, -s.size * 0.012, s.size * 0.075, s.size * 0.024);
      ctx.fillRect(-s.size * 0.02, s.size * 0.02, s.size * 0.05, s.size * 0.055);
      ctx.restore();

      ctx.fillStyle = skinMain;
      ctx.beginPath();
      ctx.ellipse(0, -s.size * 0.68, s.size * 0.11, s.size * 0.14, 0, 0, TAU);
      ctx.fill();

      ctx.fillStyle = skinShadow;
      ctx.fillRect(-s.size * 0.032, -s.size * 0.57, s.size * 0.064, s.size * 0.032);

      // Hair + simple face features.
      ctx.fillStyle = hairMain;
      ctx.beginPath();
      ctx.ellipse(0, -s.size * 0.74, s.size * 0.105, s.size * 0.07, 0, Math.PI, TAU);
      ctx.fill();

      if (faceSeed === 1) {
        ctx.fillRect(-s.size * 0.08, -s.size * 0.71, s.size * 0.16, s.size * 0.022);
      } else if (faceSeed === 2) {
        ctx.fillStyle = shadeRgb([58, 65, 70], shade * 0.88);
        ctx.fillRect(-s.size * 0.1, -s.size * 0.66, s.size * 0.2, s.size * 0.05);
      } else if (faceSeed === 3) {
        ctx.fillStyle = shadeRgb([45, 35, 28], shade * 0.9);
        ctx.fillRect(-s.size * 0.04, -s.size * 0.605, s.size * 0.08, s.size * 0.03);
      }

      ctx.fillStyle = shadeRgb([34, 28, 26], shade * 0.9 + hitBoost * 0.15);
      ctx.beginPath();
      ctx.arc(-s.size * 0.03, -s.size * 0.685, s.size * 0.012, 0, TAU);
      ctx.arc(s.size * 0.03, -s.size * 0.685, s.size * 0.012, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = shadeRgb([55, 39, 31], shade * 0.82 + hitBoost * 0.16);
      ctx.lineWidth = Math.max(1, s.size * 0.01);
      ctx.beginPath();
      ctx.moveTo(0, -s.size * 0.668);
      ctx.lineTo(0, -s.size * 0.648);
      ctx.moveTo(-s.size * 0.02, -s.size * 0.625);
      ctx.lineTo(s.size * 0.02, -s.size * 0.625);
      ctx.stroke();

      // Light edge highlight.
      ctx.fillStyle = `rgba(255,255,255,${0.08 * shade})`;
      ctx.fillRect(-s.size * 0.075, -s.size * 0.82, s.size * 0.15, s.size * 0.026);

      const hpRatio = clamp(s.e.hp / s.e.maxHp, 0, 1);
      const barW = s.size * 0.36;
      const barY = -s.size * 0.95;
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(-barW / 2, barY, barW, 5);
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(-barW / 2, barY, barW * hpRatio, 5);

      ctx.restore();
    }
  }

  function drawWorldParticles() {
    const p = state.player;
    const viewFov = state.viewFov || FOV;

    for (const particle of state.particles) {
      const dx = particle.x - p.x;
      const dy = particle.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.1 || dist > MAX_RAY_DIST) continue;

      const rel = angleDelta(p.angle, Math.atan2(dy, dx));
      if (Math.abs(rel) > viewFov * 0.6) continue;

      const screenX = (rel / (viewFov / 2)) * (W / 2) + W / 2;
      const size = clamp((H / dist) * 0.04, 1, 5);
      const y = H * 0.55;
      const a = clamp(particle.life / particle.ttl, 0, 1);

      if (screenX < 0 || screenX >= W) continue;
      if (dist >= state.depth[Math.floor(screenX)] + 0.05) continue;

      ctx.globalAlpha = a;
      ctx.fillStyle = particle.color;
      ctx.fillRect(screenX, y, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function drawWeapon() {
    const p = state.player;
    const weapon = getCurrentWeapon();
    const ads = state.adsBlend;
    const moving =
      keys.has("KeyW") ||
      keys.has("ArrowUp") ||
      keys.has("KeyS") ||
      keys.has("ArrowDown") ||
      keys.has("KeyA") ||
      keys.has("KeyD");

    const bob = moving ? Math.sin(state.time * 11.5) * 4 : 0;
    const recoil = p.kick * 26;
    const cx = W / 2;
    const y = H - 58 + bob + recoil - ads * 18;

    let bodyHalf = 94;
    let topWidth = 46;
    let bodyTop = -42;
    let receiverW = 36;
    let receiverH = 56;
    let barrelW = 12;
    let barrelH = 30;
    let muzzleY = -90;
    if (weapon.class === "smg") {
      bodyHalf = 82;
      topWidth = 40;
      bodyTop = -38;
      receiverW = 34;
      receiverH = 50;
      barrelW = 10;
      barrelH = 36;
      muzzleY = -98;
    } else if (weapon.class === "shotgun") {
      bodyHalf = 108;
      topWidth = 52;
      bodyTop = -38;
      receiverW = 42;
      receiverH = 46;
      barrelW = 18;
      barrelH = 24;
      muzzleY = -84;
    } else if (weapon.class === "marksman") {
      bodyHalf = 98;
      topWidth = 44;
      bodyTop = -46;
      receiverW = 38;
      receiverH = 58;
      barrelW = 10;
      barrelH = 38;
      muzzleY = -102;
    } else if (weapon.class === "lmg") {
      bodyHalf = 112;
      topWidth = 50;
      bodyTop = -36;
      receiverW = 44;
      receiverH = 52;
      barrelW = 13;
      barrelH = 34;
      muzzleY = -96;
    }

    ctx.save();
    ctx.translate(cx + ads * (weapon.class === "shotgun" ? -6 : 4), y);
    ctx.scale(1 - ads * 0.16, 1 - ads * 0.16);

    const gunGrad = ctx.createLinearGradient(0, -96, 0, 58);
    gunGrad.addColorStop(0, weapon.tintA);
    gunGrad.addColorStop(0.45, "#7d8da0");
    gunGrad.addColorStop(1, weapon.tintB);
    ctx.fillStyle = gunGrad;

    ctx.beginPath();
    ctx.moveTo(-bodyHalf, 32);
    ctx.lineTo(-topWidth, bodyTop);
    ctx.lineTo(topWidth, bodyTop);
    ctx.lineTo(bodyHalf, 32);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#2a323e";
    ctx.fillRect(-receiverW / 2, -86, receiverW, receiverH);

    ctx.fillStyle = "#dbe7f4";
    ctx.fillRect(-barrelW / 2, muzzleY, barrelW, barrelH);

    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(-24, bodyTop + 4, 48, 4);

    ctx.fillStyle = "#2b3642";
    ctx.fillRect(-70, -16, 140, weapon.class === "shotgun" ? 18 : 16);
    ctx.fillStyle = "rgba(220, 236, 255, 0.38)";
    ctx.fillRect(-66, -12, 132, 3);

    if (state.buffs.shield > 0) {
      const shieldA = 0.12 + Math.sin(state.time * 11) * 0.05;
      ctx.strokeStyle = `rgba(120, 246, 255, ${shieldA})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -22, 108, 46, 0, 0, TAU);
      ctx.stroke();
    }

    if (state.shootFlash > 0) {
      const a = clamp(state.shootFlash / weapon.flash, 0, 1);
      ctx.fillStyle = `rgba(255, 242, 188, ${a})`;
      ctx.beginPath();
      const spread = weapon.class === "shotgun" ? 26 : 20;
      ctx.moveTo(-spread, muzzleY - 14);
      ctx.lineTo(0, muzzleY - 72 - a * 18);
      ctx.lineTo(spread, muzzleY - 14);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = `rgba(255, 210, 120, ${a * 0.7})`;
      ctx.beginPath();
      ctx.arc(0, muzzleY - 14, 22 + a * 9, 0, TAU);
      ctx.fill();
    }

    if (state.isReloading) {
      ctx.fillStyle = "rgba(255, 198, 88, 0.85)";
      ctx.fillRect(-46, -6, 92 * (1 - state.reloadTimer / getCurrentWeapon().reloadTime), 4);
      ctx.strokeStyle = "rgba(255, 198, 88, 0.65)";
      ctx.strokeRect(-46, -6, 92, 4);
    }

    ctx.restore();
  }

  function drawCrosshair() {
    const weapon = getCurrentWeapon();
    const cx = W / 2;
    const cy = H / 2;
    const alpha = clamp(0.86 - state.adsBlend * 0.78, 0.1, 0.9);
    ctx.strokeStyle = `rgba(236, 248, 255, ${alpha})`;
    ctx.lineWidth = 2;
    const sprintAdd = state.isSprinting ? 7 : 0;
    const adsCut = state.adsBlend * 6;
    const gapBase = weapon.class === "shotgun" ? 13 : weapon.class === "smg" ? 7 : 10;
    const outerBase = weapon.class === "shotgun" ? 21 : weapon.class === "smg" ? 14 : 18;
    const gap = gapBase + sprintAdd - adsCut;
    const outer = outerBase + sprintAdd - adsCut;

    ctx.beginPath();
    ctx.moveTo(cx - outer, cy);
    ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy);
    ctx.lineTo(cx + outer, cy);
    ctx.moveTo(cx, cy - outer);
    ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap);
    ctx.lineTo(cx, cy + outer);
    ctx.stroke();

    ctx.fillStyle = `rgba(255,255,255,${Math.max(0.22, 0.9 - state.adsBlend * 0.7)})`;
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  }

  function drawDamageFx() {
    if (state.damageFlash <= 0) return;
    const a = clamp(state.damageFlash / 0.2, 0, 1) * 0.35;
    ctx.fillStyle = `rgba(255, 30, 70, ${a})`;
    ctx.fillRect(0, 0, W, H);
  }

  function drawInteractionUI() {
    const target = state.sceneProps.find((p) => p.id === state.interactTargetId);
    if (target && !state.merchantOpen) {
      let prompt = "";
      if (target.type === "merchant") {
        prompt = "按 E 与商人交易";
      } else if (target.searchable && !target.looted) {
        prompt = "按 E 搜索容器";
      } else if (target.searchable && target.looted) {
        prompt = "容器已被搜空";
      }

      if (prompt) {
        const w = Math.min(W * 0.56, prompt.length * 12 + 30);
        const x = (W - w) / 2;
        const y = H - 58;
        ctx.fillStyle = "rgba(8, 12, 18, 0.76)";
        ctx.fillRect(x, y, w, 30);
        ctx.strokeStyle = "rgba(170, 192, 220, 0.6)";
        ctx.strokeRect(x, y, w, 30);
        ctx.fillStyle = "#e6f1ff";
        ctx.font = "bold 13px Avenir Next, PingFang SC, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(prompt, W / 2, y + 15);
      }
    }

    if (state.toastTimer > 0 && state.toastText) {
      const alpha = clamp(state.toastTimer / 2.4, 0, 1);
      const msg = state.toastText;
      const w = Math.min(W * 0.74, msg.length * 11 + 32);
      const x = (W - w) / 2;
      const y = 16;
      ctx.fillStyle = `rgba(8, 12, 18, ${0.65 * alpha})`;
      ctx.fillRect(x, y, w, 28);
      ctx.strokeStyle = `rgba(186, 213, 244, ${0.56 * alpha})`;
      ctx.strokeRect(x, y, w, 28);
      ctx.fillStyle = `rgba(234, 245, 255, ${alpha})`;
      ctx.font = "bold 12px Avenir Next, PingFang SC, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(msg, W / 2, y + 14);
    }
  }

  function drawMerchantPanel() {
    if (!state.merchantOpen) return;
    const weapon = WEAPONS[state.merchantIndex];
    if (!weapon) return;
    const soldOut = allWeaponsUnlocked();
    const owned = !!state.weaponUnlocked[state.merchantIndex];
    const canBuy = !owned && state.currency >= weapon.price;
    const sellValue = getSellAllValue();

    ctx.fillStyle = "rgba(4, 7, 12, 0.76)";
    ctx.fillRect(0, 0, W, H);

    const panelW = Math.floor(W * 0.72);
    const panelH = Math.floor(H * 0.72);
    const px = Math.floor((W - panelW) / 2);
    const py = Math.floor((H - panelH) / 2);

    const grad = ctx.createLinearGradient(0, py, 0, py + panelH);
    grad.addColorStop(0, "#172636");
    grad.addColorStop(1, "#0e1824");
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, panelW, panelH);
    ctx.strokeStyle = "rgba(112, 147, 185, 0.9)";
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, panelW, panelH);

    ctx.fillStyle = "#e7f2ff";
    ctx.font = "bold 20px Avenir Next, PingFang SC, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("商人交易终端", px + 18, py + 30);

    ctx.fillStyle = "#9fc0de";
    ctx.font = "13px Avenir Next, PingFang SC, sans-serif";
    ctx.fillText(`货币: ${state.currency}`, px + 18, py + 54);
    ctx.fillText(`背包宝物: ${getTotalTreasureCount()} 件`, px + 18, py + 74);
    ctx.fillText(`全部卖出可得: ${sellValue}`, px + 18, py + 94);

    ctx.fillStyle = "#dbeaff";
    ctx.font = "bold 18px Avenir Next, PingFang SC, sans-serif";
    ctx.fillText(`武器 ${state.merchantIndex + 1}/12: ${weapon.name}`, px + 18, py + 132);

    ctx.fillStyle = soldOut ? "#6ee7b7" : owned ? "#6ee7b7" : canBuy ? "#fbbf24" : "#fca5a5";
    ctx.font = "bold 16px Avenir Next, PingFang SC, sans-serif";
    ctx.fillText(soldOut ? "状态: 全部武器已解锁" : owned ? "状态: 已拥有" : `价格: ${weapon.price}`, px + 18, py + 158);

    ctx.fillStyle = "#aac4dd";
    ctx.font = "13px Avenir Next, PingFang SC, sans-serif";
    ctx.fillText(`伤害 ${weapon.damage} | 射速 ${weapon.fireRate.toFixed(3)} | 弹匣 ${weapon.magSize}`, px + 18, py + 184);
    ctx.fillText(`散布 ${weapon.spread.toFixed(3)} | 换弹 ${weapon.reloadTime.toFixed(1)}s`, px + 18, py + 204);

    ctx.fillStyle = "#cfe4fa";
    ctx.font = "13px Avenir Next, PingFang SC, sans-serif";
    ctx.fillText("A/D 切换未拥有武器 | F 购买当前武器 | G 卖出全部宝物", px + 18, py + panelH - 44);
    ctx.fillText("E 或 ESC 关闭交易", px + 18, py + panelH - 24);
  }

  function drawPostFx() {
    // Horizontal scanline haze for crisper high-contrast look.
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = "#ffffff";
    for (let y = 0; y < H; y += 3) {
      ctx.fillRect(0, y, W, 1);
    }
    ctx.globalAlpha = 1;

    // Soft bloom pulse when shooting or collecting pickup.
    const bloomStrength = clamp(state.shootFlash * 2.6 + state.pickupPulse * 1.8, 0, 0.55);
    if (bloomStrength > 0) {
      const bloom = ctx.createRadialGradient(W / 2, H * 0.54, 10, W / 2, H * 0.54, H * 0.55);
      bloom.addColorStop(0, `rgba(255, 248, 220, ${bloomStrength})`);
      bloom.addColorStop(1, "rgba(255, 248, 220, 0)");
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function render() {
    drawFloorCeiling3D();
    drawWalls();
    drawSceneProps();
    drawPickups();
    drawEnemies();
    drawWorldParticles();
    drawWeapon();
    drawCrosshair();
    drawDamageFx();
    drawInteractionUI();
    drawPostFx();

    // Vignette to improve depth perception.
    const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.15, W / 2, H / 2, H * 0.82);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.36)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);

    if (state.adsBlend > 0.02) {
      // ADS tunnel vignette similar to tactical optics feeling.
      const a = state.adsBlend * 0.48;
      ctx.fillStyle = `rgba(8, 12, 18, ${a})`;
      const ringW = Math.floor(W * 0.17 * state.adsBlend);
      ctx.fillRect(0, 0, ringW, H);
      ctx.fillRect(W - ringW, 0, ringW, H);
      const ringH = Math.floor(H * 0.12 * state.adsBlend);
      ctx.fillRect(0, 0, W, ringH);
      ctx.fillRect(0, H - ringH, W, ringH);
    }

    drawMerchantPanel();
  }

  let last = performance.now();
  function loop(now) {
    const dtRaw = (now - last) / 1000;
    const dt = Math.min(0.033, dtRaw);
    last = now;

    if (state.running && !state.paused && !state.merchantOpen) {
      state.time += dt;
      state.score += dt * 2.8;

      updatePlayer(dt);
      updateReload(dt);
      updateEnemies(dt);
      updateWaveAndSpawn(dt);
      updatePickupsAndBuffs(dt);
      updateParticles(dt);

      state.shootFlash = Math.max(0, state.shootFlash - dt);
      state.damageFlash = Math.max(0, state.damageFlash - dt);

      syncHud();
    } else {
      if (!state.paused) {
        updateReload(dt);
        updatePickupsAndBuffs(dt);
        updateParticles(dt);
        state.shootFlash = Math.max(0, state.shootFlash - dt);
        state.damageFlash = Math.max(0, state.damageFlash - dt);
      }
    }
    updateInteraction(dt);
    updateAudio();

    render();
    mainCtx.drawImage(renderCanvas, 0, 0, canvas.width, canvas.height);
    requestAnimationFrame(loop);
  }

  canvas.addEventListener("mousedown", (e) => {
    ensureAudio();
    if (e.button === 0) {
      mouse.down = true;
      if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
        canvas.requestPointerLock();
      }
    } else if (e.button === 2) {
      mouse.rightDown = true;
      if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
        canvas.requestPointerLock();
      }
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) mouse.down = false;
    if (e.button === 2) mouse.rightDown = false;
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  window.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement === canvas) {
      mouse.turnDelta += e.movementX;
    }
  });

  window.addEventListener("keydown", (e) => {
    ensureAudio();
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === "KeyM") {
      setAudioMuted(!audio.muted);
      showToast(audio.muted ? "声音已静音（M 恢复）" : "声音已恢复", 1.5);
      return;
    }

    if (state.merchantOpen) {
      if (e.code === "KeyE" || e.code === "Escape") {
        state.merchantOpen = false;
        playSfx("merchantClose");
        showToast("已关闭商人交易", 1.1);
      } else if (e.code === "KeyA" || e.code === "ArrowLeft") {
        if (allWeaponsUnlocked()) {
          state.merchantIndex = (state.merchantIndex - 1 + WEAPONS.length) % WEAPONS.length;
        } else {
          state.merchantIndex = findNextUnownedWeapon(state.merchantIndex, -1);
        }
      } else if (e.code === "KeyD" || e.code === "ArrowRight") {
        if (allWeaponsUnlocked()) {
          state.merchantIndex = (state.merchantIndex + 1) % WEAPONS.length;
        } else {
          state.merchantIndex = findNextUnownedWeapon(state.merchantIndex, 1);
        }
      } else if (e.code === "KeyF") {
        buyMerchantWeapon();
      } else if (e.code === "KeyG") {
        sellAllTreasures();
      }
      return;
    }

    keys.add(e.code);

    if (e.code === "KeyP" && state.running) {
      state.paused = !state.paused;
      if (state.paused) {
        setOverlay("暂停", "按 P 继续");
      } else {
        hideOverlay();
      }
    }

    if (e.code === "KeyR") {
      if (state.running) {
        startReload();
      } else {
        resetGame();
      }
    }

    if (e.code === "KeyE") {
      const target = getNearestInteractable();
      interactWithProp(target);
    }

    if (e.code === "Digit1") switchWeapon(0);
    if (e.code === "Digit2") switchWeapon(1);
    if (e.code === "Digit3") switchWeapon(2);
    if (e.code === "Digit4") switchWeapon(3);
    if (e.code === "Digit5") switchWeapon(4);
    if (e.code === "Digit6") switchWeapon(5);
    if (e.code === "Digit7") switchWeapon(6);
    if (e.code === "Digit8") switchWeapon(7);
    if (e.code === "Digit9") switchWeapon(8);
    if (e.code === "Digit0") switchWeapon(9);
    if (e.code === "Minus") switchWeapon(10);
    if (e.code === "Equal") switchWeapon(11);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    ensureAudio();
    if (state.merchantOpen) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    let next = state.weaponIndex;
    for (let i = 0; i < WEAPONS.length; i += 1) {
      next = (next + dir + WEAPONS.length) % WEAPONS.length;
      if (state.weaponUnlocked[next]) {
        switchWeapon(next);
        break;
      }
    }
  }, { passive: false });

  window.addEventListener("blur", () => {
    keys.clear();
    mouse.down = false;
    mouse.rightDown = false;
  });

  resetGame();
  requestAnimationFrame(loop);
})();
