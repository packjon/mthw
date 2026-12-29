/* ==========================================================
   Minh Thư
   GSAP 3.13 · ScrollTrigger · ScrollSmoother · SplitText ·
   CustomEase · Draggable · InertiaPlugin
   Scenes: orbit → round room → sideways diary → photo sphere →
   letter. Each scene slides in under the last one and crossfades
   over it while both are pinned, so there is never a hard cut.
   ========================================================== */
(() => {
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother, SplitText, CustomEase, Draggable, InertiaPlugin);
  CustomEase.create("cine", "M0,0 C0.7,0 0.2,1 1,1");      // slow out, long glide in
  CustomEase.create("dolly", "M0,0 C0.25,0.1 0.1,1 1,1");

  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const clamp = (min, max, v) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const DEG = Math.PI / 180;
  const easeIO = gsap.parseEase("power2.inOut");

  const SUBS = [
    "Áo dài đỏ thêu hoa, chỉ khẽ mỉm môi thôi mà dịu hẳn.",
    "Tuyết rơi trắng cả tóc, lạnh vậy mà mắt vẫn cười tít.",
    "Áo hồng nhạt, cài bông hoa nhỏ bên tai cùng bó lan trắng.",
    "Trên lớp bảng xanh, còn tranh thủ nháy mắt giơ chữ V.",
    "Đôi tai mèo hồng vẽ tay trên tóc, nhìn hồn nhiên ghê.",
    "Bên bàn học giấy xanh, khẽ chống tay vén tóc nhìn qua máy.",
  ];

  if (reduce) root.classList.add("rm");

  /* ---------- Smooth scroll ---------- */
  let smoother = null;
  if (!reduce && !location.search.includes("nosmooth")) {
    smoother = ScrollSmoother.create({
      wrapper: "#smooth-wrapper", content: "#smooth-content",
      smooth: 1.25, smoothTouch: 0.12,
    });
    smoother.paused(true);
  }

  let vel = 0;
  let clock = 0;
  gsap.ticker.add((t) => { clock = t; vel *= 0.9; });

  /* ==========================================================
     FX: one canvas of light
     ========================================================== */
  const FX = (() => {
    const cv = $(".fx");
    const ctx = cv.getContext("2d");
    const PALS = {
      dawn:   ["#8f7bff", "#5bb4ff", "#ffc93c", "#6fdcb4", "#ffffff"],
      lilac:  ["#8f7bff", "#b9a6ff", "#5bb4ff", "#ffc93c", "#ffffff"],
      butter: ["#5bb4ff", "#8f7bff", "#ffb020", "#6fdcb4", "#ffffff"],
      sky:    ["#5bb4ff", "#8f7bff", "#ffc93c", "#ffffff", "#6fdcb4"],
      prism:  ["#8f7bff", "#5bb4ff", "#6fdcb4", "#ffb020", "#ff9f6b", "#ffffff"],
    };
    let pal = PALS.dawn;
    const sprites = {};
    const sprite = (col) => {
      if (sprites[col]) return sprites[col];
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d");
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, col); gr.addColorStop(0.25, col + "cc"); gr.addColorStop(1, col + "00");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      return (sprites[col] = c);
    };
    Object.values(PALS).flat().forEach(sprite);

    let W = 0, H = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 1.5);
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener("resize", resize);

    const pick = () => pal[(Math.random() * pal.length) | 0];
    const amb = [];
    const N = clamp(70, 190, Math.round((W * H) / 8500));
    const spawn = (p, anywhere) => {
      const r = Math.random();
      p.kind = r < 0.14 ? 0 : r < 0.5 ? 1 : r < 0.62 ? 3 : 2;   // 0 bokeh, 1 glitter, 2 dust, 3 heart
      p.z = rand(0.2, 1);
      p.x = rand(0, W); p.y = anywhere ? rand(0, H) : H + 40;
      p.vx = rand(-6, 6); p.vy = -rand(4, 18) * p.z;
      p.r = p.kind === 0 ? rand(16, 60) : p.kind === 1 ? rand(1.2, 2.6) : p.kind === 3 ? rand(4, 9) : rand(0.8, 1.8);
      p.a = p.kind === 0 ? rand(0.25, 0.55) : p.kind === 1 ? rand(0.7, 1) : p.kind === 3 ? rand(0.5, 0.9) : rand(0.4, 0.8);
      p.rot = rand(-0.5, 0.5);
      p.ph = rand(0, 6.28); p.sp = p.kind === 1 ? rand(1.2, 3.4) : rand(0.3, 1);
      p.col = pick(); p.swap = 0;
      p.px = p.x; p.py = p.y;
      return p;
    };
    for (let i = 0; i < N; i++) amb.push(spawn({}, true));

    const sparks = [];       // bursts + cursor trail
    const api = { warp: 0, level: 1 };

    api.setPalette = (name) => {
      if (!PALS[name] || PALS[name] === pal) return;
      pal = PALS[name];
      const now = performance.now();
      amb.forEach((p) => { p.swap = now + rand(0, 1400); });
    };
    api.burst = (x, y, n = 60, power = 1) => {
      for (let i = 0; i < n; i++) {
        const a = rand(0, 6.28), s = rand(80, 520) * power;
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 1, decay: rand(0.5, 1.1), r: rand(1.2, 3.2), col: pick(), ph: rand(0, 6.28), h: Math.random() < 0.25 });
      }
    };
    api.trail = (x, y) => {
      for (let i = 0; i < 2; i++) {
        sparks.push({ x: x + rand(-6, 6), y: y + rand(-6, 6), vx: rand(-40, 40), vy: rand(-60, 10), life: 1, decay: rand(1.4, 2.4), r: rand(0.8, 2), col: pick(), ph: rand(0, 6.28) });
      }
    };

    const heart = (x, y, r, rot, col, a) => {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(x, y); ctx.rotate(rot); ctx.scale(r / 10, r / 10);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.bezierCurveTo(-11, 0, -9, -10, 0, -4);
      ctx.bezierCurveTo(9, -10, 11, 0, 0, 8);
      ctx.fill();
      ctx.restore();
    };
    const star = (x, y, r, len, col, a) => {
      ctx.globalAlpha = a;
      const s = sprite(col);
      const g = r * 5;
      ctx.drawImage(s, x - g, y - g, g * 2, g * 2);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(0.6, r * 0.45);
      ctx.beginPath();
      ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
      ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
      ctx.stroke();
    };

    gsap.ticker.add((t, dtMs) => {
      if (document.hidden) return;
      const dt = Math.min(dtMs, 50) / 1000;
      const now = performance.now();
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
      const warp = api.warp;
      const cx = W / 2, cy = H / 2;
      const sv = clamp(-3000, 3000, vel);

      for (const p of amb) {
        if (p.swap && now > p.swap) { p.col = pick(); p.swap = 0; }
        p.px = p.x; p.py = p.y;
        if (warp > 0.01) {
          const dx = p.x - cx, dy = p.y - cy;
          const d = Math.hypot(dx, dy) || 1;
          const sp = warp * (240 + d * 2.4) * p.z;
          p.x += (dx / d) * sp * dt;
          p.y += (dy / d) * sp * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt - sv * 0.012 * p.z;          // drifts up, parallaxes with scroll
        const out = p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80;
        if (out) {
          spawn(p, false);
          if (warp > 0.05) { const a = rand(0, 6.28), rr = rand(10, 120); p.x = cx + Math.cos(a) * rr; p.y = cy + Math.sin(a) * rr; p.px = p.x; p.py = p.y; }
          else if (sv > 200) { p.y = -40; }
          else p.y = H + 40;
          continue;
        }
        const tw = 0.5 + 0.5 * Math.sin(t * p.sp + p.ph);
        if (warp > 0.08 && p.kind !== 0) {
          ctx.globalAlpha = p.a * Math.min(1, warp * 1.6);
          ctx.strokeStyle = p.col;
          ctx.lineWidth = p.kind === 1 ? 1.6 : 1;
          ctx.beginPath();
          const k = 1 + warp * 3;
          ctx.moveTo(p.px - (p.x - p.px) * k, p.py - (p.y - p.py) * k);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        if (p.kind === 0) {
          ctx.globalAlpha = p.a * (0.6 + 0.4 * tw) * api.level;
          ctx.drawImage(sprite("#ffffff"), p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
        } else if (p.kind === 3) {
          heart(p.x, p.y, p.r * (0.85 + 0.15 * tw), p.rot + Math.sin(t + p.ph) * 0.25, p.col === "#ffffff" ? "#b9a6ff" : p.col, p.a * api.level);
        } else if (p.kind === 1) {
          const f = Math.pow(tw, 6);
          star(p.x, p.y, p.r, p.r * (2 + f * 9), p.col, p.a * (0.25 + 0.75 * f) * api.level);
        } else {
          ctx.globalAlpha = p.a * (0.5 + 0.5 * tw) * api.level;
          ctx.drawImage(sprite(p.col), p.x - p.r * 3, p.y - p.r * 3, p.r * 6, p.r * 6);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= s.decay * dt;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        s.vx *= 0.94; s.vy = s.vy * 0.94 + 90 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        const f = 0.55 + 0.45 * Math.sin(t * 14 + s.ph);
        if (s.h) heart(s.x, s.y, s.r * 3, s.ph, s.col === "#ffffff" ? "#b9a6ff" : s.col, s.life);
        else star(s.x, s.y, s.r, s.r * (3 + 7 * f) * s.life, s.col, s.life * f);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    });

    if (finePointer) {
      let last = 0;
      addEventListener("pointermove", (e) => {
        const n = performance.now();
        if (n - last < 28) return;
        last = n;
        api.trail(e.clientX, e.clientY);
      });
    }
    return api;
  })();

  /* ==========================================================
     Cloud wipe: a bank of cloud rises over the seam between scenes.
     p 0 → below the screen, 0.5 → covering it, 1 → gone above.
     ========================================================== */
  const cuts = [];
  const goCut = { p: 0 };
  cuts.push(goCut);
  const wipe = $(".wipe");
  let lastWipe = null;
  gsap.ticker.add(() => {
    let p = 0;
    for (const k of cuts) if (k.p > 0 && k.p < 1) { p = k.p; break; }
    const y = p === 0 ? 110 : 100 - p * 330;
    if (y !== lastWipe) { wipe.style.transform = `translateY(${y.toFixed(2)}vh)`; lastWipe = y; }
  });

  const imgs = $$("img");
  const imagesReady = new Promise((resolve) => {
    let left = imgs.length;
    const done = () => { if (--left <= 0) resolve(); };
    imgs.forEach((img) => (img.complete ? done() : (img.addEventListener("load", done, { once: true }), img.addEventListener("error", done, { once: true }))));
  });
  Promise.all([
    Promise.race([Promise.all([imagesReady, document.fonts.ready]), new Promise((r) => setTimeout(r, 6000))]),
    new Promise((r) => setTimeout(r, reduce ? 0 : 1700)),
  ]).then(start);

  const pinMap = {};
  const intro = {};

  function start() {
    root.classList.remove("is-loading");
    if (!reduce) build();
    buildChrome();
    ScrollTrigger.refresh();
    playIntro();
  }

  /* ==========================================================
     Build
     ========================================================== */
  function build() {
    let vw = innerWidth, vh = innerHeight;
    ScrollTrigger.addEventListener("refreshInit", () => { vw = innerWidth; vh = innerHeight; });

    /* ===== Opening: six photos orbit the name ===== */
    const oStage = $(".o-stage");
    const oPh = $$(".o-ph");
    const oChars = SplitText.create(".o-name", { type: "chars", charsClass: "ch" }).chars;
    gsap.set(oChars, { "--w": 800 });
    intro.oChars = oChars;
    const O = { spin: 0, r: 1, push: 0 };
    const OI = { c: 1 };
    intro.OI = OI;
    const oFilt = oPh.map(() => "");
    let oIdle = 0;
    const renderOpen = () => {
      const R = Math.min(vw * 0.4, 600) * O.r;
      const e = easeIO(OI.c);
      for (let i = 0; i < oPh.length; i++) {
        const th = (oIdle + O.spin + i * 60) * DEG;
        const s = Math.sin(th), c = Math.cos(th);
        let x = R * s, z = R * c + O.push, y = R * c * 0.26 + Math.sin(clock * 0.9 + i * 1.3) * 10;
        x = lerp(x, 0, e); y = lerp(y, 0, e); z = lerp(z, -2200, e);
        const far = clamp(0, 1, -(z - O.push) / R);
        const near = z > 900;
        gsap.set(oPh[i], { x, y, z, rotationY: -s * 26, rotationZ: s * 4, zIndex: Math.round(1000 + z), autoAlpha: near ? 0 : 1 - e * 0.6 });
        const f = `brightness(${(1 - far * 0.22).toFixed(2)})`;
        if (f !== oFilt[i]) { oPh[i].style.filter = f; oFilt[i] = f; }
      }
    };
    const oTl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: { trigger: "#open", start: "top top", end: "+=320%", pin: true, scrub: 1, refreshPriority: 5 },
    });
    oTl
      .to(O, { spin: 240, duration: 1 }, 0)
      .to(".o-cue", { opacity: 0, y: 10, duration: 0.12 }, 0)
      .to(".o-pre", { opacity: 0, y: -30, duration: 0.25, ease: "power2.in" }, 0.1)
      .to(oChars, { "--w": 420, duration: 0.35, ease: "power1.inOut", stagger: { each: 0.03, from: "edges" } }, 0)
      .to(oChars, {
        z: () => rand(500, 950), x: (i) => (i - (oChars.length - 1) / 2) * rand(40, 110),
        rotationY: (i) => (i - (oChars.length - 1) / 2) * 9, rotationX: () => rand(-30, 30),
        opacity: 0, duration: 0.45, ease: "power2.in", stagger: { each: 0.025, from: "center" },
      }, 0.4)
      .to(O, { r: 1.7, push: 1300, duration: 0.6, ease: "power2.in" }, 0.4);
    oTl.to({}, { duration: oTl.duration() * (100 / 220) });     // held while the room fades in
    pinMap.open = oTl.scrollTrigger;
    const oST = oTl.scrollTrigger;
    gsap.ticker.add((t, dt) => {
      if (oST.progress >= 1 && !oST.isActive) return;
      oIdle += (dt / 1000) * (7 + Math.min(Math.abs(vel) / 40, 60));
      renderOpen();
    });
    if (finePointer) {
      const m = { x: 0, y: 0 };
      addEventListener("pointermove", (e) => {
        gsap.to(m, {
          x: (e.clientX / innerWidth - 0.5) * -140, y: (e.clientY / innerHeight - 0.5) * -90,
          duration: 1.4, ease: "power3", overwrite: true,
          onUpdate: () => {
            oStage.style.setProperty("--px", m.x + "px"); oStage.style.setProperty("--py", m.y + "px");
            rView.style.setProperty("--rx", m.x * 0.8 + "px"); rView.style.setProperty("--ry", m.y * 0.8 + "px");
          },
        });
      });
    }

    /* ===== Scene 1: inside a round room ===== */
    const rView = $(".r-view");
    const cyl = $(".r-cyl");
    const panels = $$(".r-panel");
    const Rm = { a: 0, dolly: 0 };
    let rR = 0;
    const measureRoom = () => { rR = panels[0].offsetWidth * 1.08; panels.forEach((p, i) => { p.style.transform = `rotateY(${i * 60}deg) translateZ(${-rR}px)`; }); };
    measureRoom();
    ScrollTrigger.addEventListener("refreshInit", measureRoom);
    const subLine = $(".sub-line");
    let subIdx = -1;
    const setSub = (i) => {
      if (i === subIdx) return;
      subIdx = i;
      gsap.timeline()
        .to(subLine, { opacity: 0, y: -8, duration: 0.18, overwrite: true })
        .add(() => { subLine.textContent = i < 0 ? "" : SUBS[i]; })
        .fromTo(subLine, { opacity: 0, y: 12, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: "back.out(2)" });
    };
    const renderRoom = () => {
      const zc = lerp(-1700, rR * 0.62, easeIO(Rm.dolly));
      gsap.set(cyl, { z: zc, rotationY: Rm.a, rotationX: lerp(8, 0, Rm.dolly) });
      for (let i = 0; i < panels.length; i++) {
        let d = ((i * 60 + Rm.a) % 360 + 540) % 360 - 180;     // 0 = facing us
        const ad = Math.abs(d);
        panels[i].style.setProperty("--dim", (clamp(0, 1, ad / 90) * 0.7).toFixed(3));
        panels[i].style.setProperty("--sh", (50 + d * 2.2).toFixed(1) + "%");
      }
      const idx = ((Math.round(-Rm.a / 60) % 6) + 6) % 6;
      setSub(Rm.dolly > 0.7 ? idx : -1);
    };
    const rTl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: { trigger: "#room", start: "top top", end: "+=760%", pin: true, scrub: 1, invalidateOnRefresh: true, refreshPriority: 4 },
    });
    rTl.to(Rm, { dolly: 1, duration: 1.8, ease: "dolly" }, 0).to({}, { duration: 0.4 });
    for (let i = 1; i < 6; i++) rTl.to(Rm, { a: -60 * i, duration: 1, ease: "power2.inOut" }).to({}, { duration: 0.55 });
    rTl.to(Rm, { a: -360, duration: 0.9, ease: "power2.in" });
    rTl.to({}, { duration: rTl.duration() * (100 / 660) });
    pinMap.room = rTl.scrollTrigger;
    const rST = rTl.scrollTrigger;
    gsap.ticker.add(() => { if (rST.isActive) renderRoom(); });
    renderRoom();

    /* ===== Scene 2: a diary that runs sideways, one page per photo ===== */
    const track = $(".d-track");
    const dist = () => Math.max(0, track.scrollWidth - innerWidth);
    const dPin = ScrollTrigger.create({
      trigger: "#diary", start: "top top", end: () => "+=" + (dist() * 1.15 + innerHeight * 2), pin: true, refreshPriority: 3,
    });
    const dTween = gsap.to(track, {
      x: () => -dist(), ease: "none",
      scrollTrigger: { trigger: "#diary", start: () => dPin.start + innerHeight, end: () => dPin.start + innerHeight + dist() * 1.15, scrub: 1, invalidateOnRefresh: true },
    });
    pinMap.diary = dPin;
    const dST = dPin;

    const dbChars = $$(".db").flatMap((el) => SplitText.create(el, { type: "chars", charsClass: "ch" }).chars);
    gsap.set(dbChars, { "--w": 800 });
    const popIn = { start: () => dPin.start + innerHeight * 0.15, end: () => dPin.end, toggleActions: "play none none reverse" };
    gsap.from(dbChars, {
      yPercent: 110, scale: 0.4, rotation: (i) => (i % 2 ? 16 : -16), opacity: 0,
      stagger: 0.035, duration: 0.9, ease: "back.out(2.2)", scrollTrigger: popIn,
    });
    gsap.from(".d-hand", { opacity: 0, y: 20, rotation: -3, duration: 0.8, delay: 0.25, ease: "back.out(2)", scrollTrigger: popIn });
    gsap.timeline({ scrollTrigger: { trigger: ".d-intro", containerAnimation: dTween, start: "left left", end: "right left", scrub: 1 } })
      .to(dbChars, { keyframes: { "--w": [800, 420, 800], y: [0, -16, 0], easeEach: "sine.inOut" }, stagger: { amount: 0.6 }, duration: 0.4, ease: "none" }, 0)
      .to(".d-intro", { xPercent: 22, ease: "none", duration: 1 }, 0);

    const phSkew = [];
    $$(".d-page").forEach((page) => {
      const ph = $(".d-ph", page);
      const tChars = SplitText.create($(".d-title", page), { type: "chars", charsClass: "ch", smartWrap: true }).chars;
      const ct = { containerAnimation: dTween, trigger: page };
      gsap.timeline({ scrollTrigger: { ...ct, start: "left 88%", end: "left 22%", scrub: 1 } })
        .from(ph, { rotationY: -42, rotationZ: -10, scale: 0.72, opacity: 0, transformPerspective: 1000, ease: "back.out(1.5)", duration: 0.5 }, 0)
        .from($(".d-no", page), { xPercent: 60, opacity: 0, ease: "power2.out", duration: 0.5 }, 0.05)
        .from(tChars, { yPercent: 110, rotation: (i) => (i % 2 ? 14 : -14), opacity: 0, ease: "back.out(2.4)", stagger: 0.025, duration: 0.3 }, 0.18);
      SplitText.create($(".d-body", page), {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        onSplit: (self) => gsap.from(self.lines, {
          yPercent: 100, ease: "power3.out", stagger: 0.07, duration: 0.35,
          scrollTrigger: { ...ct, start: "left 58%", end: "left 22%", scrub: 1 },
        }),
      });
      // photo drifts against the page, doodles drift by depth
      gsap.fromTo(ph, { x: 70 }, { x: -70, ease: "none", scrollTrigger: { ...ct, start: "left right", end: "right left", scrub: true } });
      $$(".dood", page).forEach((d) => {
        const dp = +d.dataset.depth;
        gsap.fromTo(d, { x: 180 * dp }, { x: -180 * dp, ease: "none", scrollTrigger: { ...ct, start: "left right", end: "right left", scrub: true } });
      });
      phSkew.push(gsap.quickTo(ph, "skewX", { duration: 0.6, ease: "power3" }));
    });
    // fast scrolling bends the photos a little, like paper in the wind
    gsap.ticker.add(() => {
      if (!dST.isActive) return;
      const k = clamp(-7, 7, -vel / 260);
      for (const q of phSkew) q(k);
    });

    /* ===== Scene 3: a sphere of photos that turns on its own ===== */
    const oView = $(".orb-view"), ball = $(".orb-ball");
    const tiles = $$(".orb-tile");
    const onChars = SplitText.create(".on", { type: "chars", charsClass: "ch" }).chars;
    const GA = 137.508;
    const T = tiles.map((el, i) => {
      const yv = 1 - ((i + 0.5) / tiles.length) * 2;
      const lat = Math.asin(yv) / DEG, lon = (i * GA) % 360;
      return { el, lat, lon, ph: rand(0, 6.28), o: -1 };
    });
    const S = { g: 0.3, k: 1, ry: 0, rx: 16, spin: 18 };
    let oR = 0;
    const measureOrb = () => { oR = Math.min(innerWidth * 0.36, innerHeight * 0.34, 380); oView.style.setProperty("--tw", (oR * 0.5).toFixed(1) + "px"); };
    measureOrb();
    ScrollTrigger.addEventListener("refreshInit", measureOrb);
    // the drag proxy: Draggable + inertia throw it around, we read its x/y as extra rotation
    const proxy = document.createElement("div");
    Draggable.create(proxy, {
      type: finePointer ? "x,y" : "x", trigger: oView, inertia: true,
      bounds: finePointer ? { minY: -180, maxY: 180 } : null,
      onPress: () => gsap.to(S, { spin: 4, duration: 0.4, overwrite: true }),
      onRelease: () => gsap.to(S, { spin: 18, duration: 2.4, ease: "power2.inOut", overwrite: true }),
    });
    const renderOrb = (dt) => {
      const boost = Math.min(Math.abs(vel) / 18, 260);
      S.ry += dt * (S.spin + boost);
      const ry = S.ry + gsap.getProperty(proxy, "x") * 0.35;
      const rx = S.rx - gsap.getProperty(proxy, "y") * 0.25 + Math.sin(clock * 0.5) * 6;
      ball.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${S.g.toFixed(4)})`;
      const sy = Math.sin(ry * DEG), cy = Math.cos(ry * DEG), sx = Math.sin(rx * DEG), cx = Math.cos(rx * DEG);
      for (const t of T) {
        const R = oR * S.k + Math.sin(clock * 1.4 + t.ph) * 10;
        t.el.style.transform = `rotateY(${t.lon}deg) rotateX(${t.lat}deg) translateZ(${R.toFixed(1)}px)`;
        // which way the tile faces after the ball's rotation; the far side fades back
        const cl = Math.cos(t.lat * DEG);
        const nx = Math.sin(t.lon * DEG) * cl, ny = -Math.sin(t.lat * DEG), nz = Math.cos(t.lon * DEG) * cl;
        const z1 = -nx * sy + nz * cy;
        const z2 = ny * sx + z1 * cx;
        const o = +(0.22 + 0.78 * clamp(0, 1, (z2 + 0.25) / 1.1)).toFixed(2);
        if (o !== t.o) { t.el.style.opacity = o; t.o = o; }
      }
    };
    const orbTl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: { trigger: "#orb", start: "top top", end: "+=420%", pin: true, scrub: 1, invalidateOnRefresh: true, refreshPriority: 2 },
    });
    orbTl
      .fromTo(S, { g: 0.3 }, { g: 1, duration: 1.2, ease: "cine" }, 0)
      .fromTo(onChars,
        { yPercent: 70, rotationX: -100, opacity: 0, transformPerspective: 700, transformOrigin: "50% 100%" },
        { yPercent: 0, rotationX: 0, opacity: 1, duration: 0.6, ease: "back.out(1.8)", stagger: 0.06 }, 0.5)
      .fromTo(".orb-hint", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" }, 1.1)
      .to({}, { duration: 1.6 })
      .addLabel("burst")
      .call(() => { if (orbTl.scrollTrigger.direction > 0) FX.burst(innerWidth / 2, innerHeight / 2, 120, 1.6); }, null, "burst")
      .to(S, { k: 3.2, duration: 1, ease: "power2.in" }, "burst")
      .to(onChars, {
        z: () => rand(300, 700), x: (i) => (i - (onChars.length - 1) / 2) * rand(30, 70),
        rotationY: (i) => (i - (onChars.length - 1) / 2) * 12, opacity: 0, duration: 0.8, ease: "power2.in", stagger: { each: 0.03, from: "center" },
      }, "burst")
      .to(".orb-hint", { opacity: 0, duration: 0.2 }, "burst");
    pinMap.orb = orbTl.scrollTrigger;
    const orbST = orbTl.scrollTrigger;
    gsap.ticker.add((t, dtMs) => { if (orbST.isActive) renderOrb(Math.min(dtMs, 50) / 1000); });
    renderOrb(0);

    /* ===== Ending: a letter for Thư (thư also means letter) ===== */
    const env = $(".env"), letter = $(".letter");
    const shell = [".env-back", ".env-front", ".env-flap"];
    let Eh = 0, Lh = 0;
    const measureL = () => { Eh = env.offsetHeight; Lh = letter.offsetHeight; };
    measureL();
    ScrollTrigger.addEventListener("refreshInit", measureL);
    const POS = [[-0.36, -0.25, -12], [0.36, -0.27, 10], [-0.41, 0.05, 8], [0.41, 0.03, -9], [-0.3, 0.29, -5], [0.3, 0.29, 6]];
    gsap.set(".l-foot", { opacity: 0, y: 20 });
    const lTl = gsap.timeline({
      scrollTrigger: { trigger: "#end", start: "top top", end: "+=390%", pin: true, scrub: 1, invalidateOnRefresh: true, refreshPriority: 1 },
    });
    const lIn = gsap.timeline({ defaults: { ease: "power2.inOut" } });
    lTl.add(lIn, 0.6);
    lIn
      .fromTo(env, { y: () => innerHeight * 0.14, scale: 0.88, rotation: -5 }, { y: 0, scale: 1, rotation: 0, duration: 0.5, ease: "back.out(1.6)" }, 0)
      .fromTo(letter,
        { y: () => Eh * 0.08, scale: 0.94, clipPath: () => `inset(0px 0px ${Math.max(0, Lh - Eh * 0.86)}px 0px round 14px)` },
        { y: () => Eh * 0.08 - Eh * 0.62, duration: 0.6 }, 1.0)
      .to(".env-seal", { scale: 1.35, duration: 0.1, ease: "power2.out" }, 0.45)
      .to(".env-seal", { scale: 0, rotation: 120, opacity: 0, duration: 0.15, ease: "back.in(2)" }, 0.55)
      .to(".env-flap", { rotationX: 180, duration: 0.4 }, 0.6)
      .set(".env-flap", { zIndex: 2 }, 0.8)
      .fromTo(".l-pop",
        { x: 0, y: 0, scale: 0.3, rotation: 0, opacity: 0 },
        { x: (i) => POS[i][0] * innerWidth, y: (i) => POS[i][1] * innerHeight, rotation: (i) => POS[i][2], scale: 1, opacity: 1, stagger: 0.05, duration: 0.5, ease: "back.out(1.7)" }, 1.05)
      .set(letter, { zIndex: 8 }, 1.6)
      .call(() => { const r = env.getBoundingClientRect(); FX.burst(r.left + r.width / 2, r.top + r.height * 0.2, 90, 1.2); }, null, 1.62)
      .to(letter, {
        y: () => Eh / 2 - Lh / 2 - innerHeight * 0.06, scale: 1,
        clipPath: "inset(0px 0px 0px 0px round 14px)", duration: 0.7, ease: "power3.inOut",
      }, 1.6)
      .to(shell, { y: () => Eh + innerHeight * 0.3, opacity: 0, duration: 0.6, ease: "power2.in" }, 1.6)
      .to(".l-foot", { opacity: 1, y: 0, duration: 0.3, ease: "back.out(2)" }, 2.25)
      .to({}, { duration: 0.4 });
    lTl.fromTo(".end .cl", { xPercent: (i) => (i % 2 ? 60 : -60) }, { xPercent: 0, duration: 1.2, ease: "cine" }, 0);
    pinMap.end = lTl.scrollTrigger;

    /* ===== Crossfades: the next scene fades in over the last one
       while the old one keeps pushing toward us ===== */
    [[pinMap.open, "#room"], [pinMap.room, "#diary"], [pinMap.diary, "#orb"], [pinMap.orb, "#end"]].forEach(([aST, sel]) => {
      const b = $(sel);
      gsap.timeline({ scrollTrigger: { trigger: b, start: "top top", end: "+=100%", scrub: 0.6 } })
        .fromTo(b, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1, ease: "power1.inOut" }, 0)
        .fromTo($(".sc", b), { scale: 0.84 }, { scale: 1, duration: 1, ease: "cine" }, 0)
        .fromTo($(".sc", aST.trigger), { scale: 1 }, { scale: 1.16, duration: 1, ease: "power1.in", immediateRender: false }, 0)
        .to(".leak", { keyframes: { opacity: [0, 0.85, 0], xPercent: [-30, 0, 30] }, duration: 0.7, ease: "none" }, 0.15);
    });
  }

  /* ==========================================================
     Intro: the heart stops, the clouds part, the name pops in
     ========================================================== */
  function playIntro() {
    const tl = gsap.timeline();
    tl.to(".loader", { scale: 0.6, opacity: 0, duration: 0.4, ease: "back.in(2)" })
      .to(".veil", { autoAlpha: 0, duration: 0.8, ease: "power2.out" }, 0.3)
      .from(".open .cl", { xPercent: (i) => (i % 2 ? 120 : -120), opacity: 0, duration: 1.6, ease: "expo.out", stagger: 0.08 }, 0.35)
      .to(".brand", { opacity: 1, duration: 0.8 }, 1.4);

    if (reduce) return;

    tl.fromTo(intro.oChars,
        { opacity: 0, yPercent: 80, scale: 0.4, rotationZ: (i) => (i % 2 ? 14 : -14), "--w": 420 },
        { opacity: 1, yPercent: 0, scale: 1, rotationZ: 0, "--w": 800, duration: 1.1, ease: "back.out(2.2)", stagger: 0.07 }, 0.75)
      .from(".o-pre", { opacity: 0, y: 20, rotation: -4, duration: 1, ease: "back.out(2)" }, 1.2)
      .to(intro.OI, { c: 0, duration: 2.2, ease: "expo.out" }, 1.0)
      .call(() => FX.burst(innerWidth / 2, innerHeight / 2, 120, 1.4), null, 1.5)
      .from(".o-cue", { opacity: 0, y: 10, duration: 0.8 }, 2.4)
      // scroll unlocks only after every intro tween, so none can land on top of a scroll tween
      .add(() => smoother && smoother.paused(false))
      .add(() => gsap.to(intro.oChars, { y: -12, duration: 1.8, ease: "sine.inOut", stagger: { each: 0.14, yoyo: true, repeat: -1 } }));
  }

  /* ==========================================================
     Chrome: palette per scene, velocity, replay
     ========================================================== */
  function buildChrome() {
    const sections = $$(".act");
    ScrollTrigger.create({ start: 0, end: "max", onUpdate: (self) => { vel = self.getVelocity(); } });

    const enterScene = (sec) => (self) => {
      if (!self.isActive) return;
      FX.setPalette(sec.dataset.pal);
      gsap.set(document.body, { backgroundColor: sec.dataset.bg });
    };
    sections.forEach((sec, i) => {
      const st = pinMap[sec.id];
      if (st) {
        // a scene owns the palette from the middle of its fade-in to the middle of its fade-out
        ScrollTrigger.create({
          start: () => (i === 0 ? 0 : st.start + innerHeight * 0.5),
          end: () => (i === sections.length - 1 ? ScrollTrigger.maxScroll(window) : st.end - innerHeight * 0.5),
          onToggle: enterScene(sec),
        });
      } else {
        ScrollTrigger.create({ trigger: sec, start: "top 50%", end: "bottom 50%", onToggle: enterScene(sec) });
      }
    });

    if (finePointer) {
      $$(".again, .brand").forEach((el) => {
        const m = { x: 0, y: 0 };
        const apply = () => { el.style.setProperty("--mx", m.x.toFixed(1) + "px"); el.style.setProperty("--my", m.y.toFixed(1) + "px"); };
        el.addEventListener("pointermove", (e) => {
          const r = el.getBoundingClientRect();
          gsap.to(m, { x: (e.clientX - r.left - r.width / 2) * 0.4, y: (e.clientY - r.top - r.height / 2) * 0.5, duration: 0.5, ease: "power3", overwrite: true, onUpdate: apply });
        });
        el.addEventListener("pointerleave", () => gsap.to(m, { x: 0, y: 0, duration: 1, ease: "elastic.out(1, 0.35)", overwrite: true, onUpdate: apply }));
      });
    }

    const scrollPos = (target) => {
      if (target.id === "open") return 0;
      const st = pinMap[target.id];
      if (st) return st.start + (target.classList.contains("ov") ? innerHeight : 1);
      if (smoother) return smoother.offset(target, "top top");
      return target.getBoundingClientRect().top + window.scrollY;
    };

    let busy = false;
    const goTo = (sel) => {
      const target = $(sel);
      if (!target || busy) return;
      if (reduce) { window.scrollTo(0, scrollPos(target)); return; }
      busy = true;
      gsap.timeline({ onComplete: () => (busy = false) })
        .fromTo(goCut, { p: 0.0001 }, { p: 0.5, duration: 0.8, ease: "power2.inOut" })
        .add(() => {
          const y = scrollPos(target);
          if (smoother) smoother.scrollTo(y, false); else window.scrollTo(0, y);
          ScrollTrigger.update();
          ScrollTrigger.getAll().forEach((st) => { const tw = st.getTween && st.getTween(); if (tw) tw.progress(1); });
        })
        .to(goCut, { p: 0.9999, duration: 1, ease: "power2.inOut" }, "+=0.15")
        .set(goCut, { p: 0 })
        .to(".leak", { keyframes: { opacity: [0, 0.8, 0], xPercent: [-30, 0, 25] }, duration: 1.2, ease: "none" }, "<")
        .call(() => FX.burst(innerWidth / 2, innerHeight / 2, 80, 1.2), null, "<0.2");
    };
    $$("[data-go]").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); goTo(el.dataset.go); }));
  }
})();
