import Phaser from "phaser";
export type World = any;
type Action = (name: string) => void;
// 2026-11-16 用户 m14267：「房间部分 改成统一的风格，现在还是鱼鱼旅行的界面，
// 去掉没用的功能，lad立绘，关灯，看书这些，保留睡觉，吃饭，冰箱改成魔法储冰柜，
// 去掉现代化的功能。背景重新画」
//
// ⇒ 这一版房间是一间「绘本里的工房卧室」：底图 room-v6.webp 是画好的一整间屋子
//   （拱窗、木床、矮柜油灯、橡木魔法储冰柜、圆毡、书桌、绿植），程序只在上面叠
//   天气、夜色、窗帘开合与储冰柜的冷光，不再往屋里贴她的立绘。
//   想让她回来把下面这行改成 true 就行（立绘、走路、睡觉、吃饭的动画都还留着）。
const SHOW_CHARACTER = false;
// 600×800 坐标系里量出来的窗玻璃范围（对着 room-v6.webp 用网格图量的）。
// 天气和夜色只画在这个范围里，不覆盖窗框。
const GLASS = { left: 89, right: 152, archTop: 79, archBase: 111, bottom: 224 };
export class Room extends Phaser.Scene {
  world: World = null;
  pet?: Phaser.GameObjects.Sprite;
  shadow?: Phaser.GameObjects.Ellipse;
  sky!: Phaser.GameObjects.Image;
  windowPanes!: Path2D;
  layout: any;
  dark!: Phaser.GameObjects.Rectangle;
  glow!: Phaser.GameObjects.Image;
  fridgeGlow!: Phaser.GameObjects.Image;
  foods!: Phaser.GameObjects.Group;
  note!: Phaser.GameObjects.Text;
  notePaper!: Phaser.GameObjects.Container;
  manifest: any;
  offset = 0;
  x = 300;
  y = 700;
  fridgeOpen = false;
  fridgeProgress = 0;
  foodsDrawn = false;
  curtainProgress = 0;
  curtainTarget = 0;
  furnishingsInitialized = false;
  reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  onAction: Action;
  lastLayout = "";
  loading = new Set<string>();
  tapLoading = false;
  petPressPointer: number | null = null;
  reactionAnchor: { id: string; x: number; y: number; scale: number } | null =
    null;
  playingReactionId: string | null = null;
  renderedFrames = 0;
  fpsStart = 0;
  constructor(action: Action) {
    super("room");
    this.onAction = action;
  }
  preload() {
    this.load.image("room", "/assets/room-v6.webp");
    this.load.image("curtain-fabric", "/assets/curtain-v3.webp");
    this.load.json("room-layout", "/assets/room-layout-v5.json");
    this.load.json("manifest", "/assets/manifest-v4.json");
    this.load.atlas(
      "food-icons-v2",
      "/assets/food-icons-v2.webp",
      "/assets/food-icons-v2.json",
    );
    if (SHOW_CHARACTER)
      for (const n of ["idle", "walk_right", "walk_left"])
        this.load.spritesheet(n, "/assets/" + n + "-v1.webp", {
          frameWidth: 256,
          frameHeight: 256,
        });
  }
  create() {
    this.manifest = this.cache.json.get("manifest");
    this.layout = this.cache.json.get("room-layout");
    this.add.image(0, 0, "room").setOrigin(0).setDisplaySize(600, 800);
    this.textures.createCanvas("window-state-v2", 600, 800);
    this.sky = this.add.image(0, 0, "window-state-v2").setOrigin(0);
    // 拱窗的玻璃：下半个矩形 + 上半个椭圆拱，两段叠在一起当裁剪区。
    const clip = new Path2D();
    clip.rect(
      GLASS.left,
      GLASS.archBase,
      GLASS.right - GLASS.left,
      GLASS.bottom - GLASS.archBase,
    );
    const cx = (GLASS.left + GLASS.right) / 2,
      rx = (GLASS.right - GLASS.left) / 2,
      ry = GLASS.archBase - GLASS.archTop;
    clip.moveTo(GLASS.left, GLASS.archBase);
    clip.lineTo(GLASS.left, GLASS.archBase - 6);
    clip.bezierCurveTo(
      GLASS.left + rx * 0.1,
      GLASS.archTop,
      GLASS.right - rx * 0.1,
      GLASS.archTop,
      GLASS.right,
      GLASS.archBase - 6,
    );
    clip.lineTo(GLASS.right, GLASS.archBase);
    clip.closePath();
    this.windowPanes = clip;
    this.foods = this.add.group();
    if (SHOW_CHARACTER) {
      this.shadow = this.add.ellipse(300, 702, 68, 16, 0x41372a, 0.13);
      this.pet = this.add
        .sprite(300, 700, "idle")
        .setOrigin(0.5, 244 / 256)
        .setScale(1.05);
      this.pet
        .setInteractive({
          useHandCursor: true,
          pixelPerfect: true,
          alphaTolerance: 64,
        })
        .on(
          "pointerdown",
          (
            pointer: Phaser.Input.Pointer,
            _x: number,
            _y: number,
            event: Phaser.Types.Input.EventData,
          ) => {
            event.stopPropagation();
            this.petPressPointer = this.canInteract(pointer)
              ? pointer.id
              : null;
          },
        )
        .on(
          "pointerup",
          (
            pointer: Phaser.Input.Pointer,
            _x: number,
            _y: number,
            event: Phaser.Types.Input.EventData,
          ) => {
            event.stopPropagation();
            const pressed = this.petPressPointer === pointer.id;
            this.petPressPointer = null;
            if (
              pressed &&
              this.canInteract(pointer) &&
              pointer.getDistance() < 12
            )
              void this.requestPetReaction();
          },
        )
        .on("pointerout", () => {
          this.petPressPointer = null;
        });
    }
    this.dark = this.add
      .rectangle(0, 0, 600, 800, 0x142438, 1)
      .setOrigin(0)
      .setAlpha(0);
    const lightTexture = this.textures.createCanvas("soft-light-v1", 256, 256)!;
    const context = lightTexture.context,
      gradient = context.createRadialGradient(128, 128, 8, 128, 128, 128);
    gradient.addColorStop(0, "rgba(255,245,190,.42)");
    gradient.addColorStop(0.45, "rgba(255,245,190,.18)");
    gradient.addColorStop(1, "rgba(255,245,190,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    lightTexture.refresh();
    // 床头那盏铜油灯的暖光（底图上画的就是油灯，这里只是让它亮起来）。
    const lamp = this.layout.window?.lamp || { x: 278, y: 358 };
    this.glow = this.add
      .image(lamp.x, lamp.y, "soft-light-v1")
      .setDisplaySize(190, 200)
      .setVisible(false);
    // 魔法储冰柜开门时漏出来的寒气。
    const fridge = this.layout.objects.find((o: any) => o.id === "fridge");
    this.fridgeGlow = this.add
      .image(
        fridge ? fridge.bounds.x + fridge.bounds.width / 2 : 466,
        fridge ? fridge.bounds.y + fridge.bounds.height / 2 : 422,
        "soft-light-v1",
      )
      .setDisplaySize(210, 280)
      .setVisible(false);
    this.notePaper = this.add
      .container(this.layout.note.x, this.layout.note.y)
      .setScale(this.layout.note.scale)
      .setRotation(0.075)
      .setDepth(5);
    const paper = this.add.graphics();
    paper.fillStyle(0x604f36, 0.18).fillRoundedRect(3, 4, 78, 65, 2);
    paper.fillStyle(0xfff2c9).fillRoundedRect(0, 0, 78, 65, 2);
    paper.lineStyle(1, 0xe5d5a9).strokeRoundedRect(0, 0, 78, 65, 2);
    paper.lineStyle(1, 0xe9dcb9, 0.65);
    for (let y = 22; y < 61; y += 14) paper.lineBetween(7, y, 70, y);
    paper.fillStyle(0xe5cf9e).fillTriangle(66, 65, 78, 53, 78, 65);
    paper.fillStyle(0xe3b39b, 0.65).fillRect(23, -5, 31, 10);
    this.note = this.add.text(7, 12, "", {
      fontFamily: "KaiTi, STKaiti, Microsoft YaHei",
      fontSize: "12px",
      color: "#78624d",
      lineSpacing: 0,
      wordWrap: { width: 64 },
    });
    const signature = this.add.text(47, 56, "小鱼", {
      fontFamily: "KaiTi, STKaiti, serif",
      fontSize: "8px",
      color: "#a58c6a",
    });
    const hit = this.add
      .zone(39, 30, 88, 78)
      .setInteractive({ useHandCursor: true })
      .on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (this.canInteract(pointer)) this.onAction("note");
      });
    this.notePaper.add([paper, this.note, signature, hit]);
    for (const object of this.layout.objects) {
      if (!object.actions.length) continue;
      const box = object.bounds;
      this.add
        .zone(
          box.x + box.width / 2,
          box.y + box.height / 2,
          box.width,
          box.height,
        )
        .setInteractive({ useHandCursor: true })
        .on("pointerdown", (pointer: Phaser.Input.Pointer) => {
          if (this.canInteract(pointer)) this.onAction(object.actions[0]);
        });
    }
    this.input.on(
      "pointerdown",
      (p: Phaser.Input.Pointer, objects: unknown[]) => {
        if (
          this.canInteract(p) &&
          !objects.length &&
          p.y > 620 &&
          this.world?.travel.phase !== "away"
        )
          this.onAction("walk");
      },
    );
    this.events.on("shutdown", () => this.loading.clear());
    this.game.events.emit("room-ready");
    this.drawEnvironment();
    if (SHOW_CHARACTER)
      this.time.delayedCall(1000, () => {
        for (const name of ["headpat", "spin"]) this.ensureAnim(name);
      });
  }
  async requestPetReaction() {
    const allowed = () =>
      this.world &&
      this.world.travel.phase !== "away" &&
      !["sleep", "eat", "tea"].includes(this.world.activity.name) &&
      Date.now() + this.offset >= (this.world.petTapReadyAt || 0) &&
      !document.querySelector("dialog[open]");
    if (this.tapLoading || !allowed()) return;
    this.tapLoading = true;
    try {
      for (const name of ["headpat", "spin"]) this.ensureAnim(name);
      if (!this.textures.exists("headpat") || !this.textures.exists("spin"))
        await new Promise<void>((resolve) => {
          const finish = () => {
            clearTimeout(timer);
            this.load.off("complete", finish);
            resolve();
          };
          const timer = window.setTimeout(finish, 15000);
          this.load.once("complete", finish);
        });
      if (
        allowed() &&
        this.textures.exists("headpat") &&
        this.textures.exists("spin")
      )
        this.onAction("pet_interact");
    } finally {
      this.tapLoading = false;
    }
  }
  canInteract(pointer: Phaser.Input.Pointer) {
    // Native dialogs must not pass their clicks through to the room below.
    return (
      pointer.event?.target === this.game.canvas &&
      !document.querySelector("dialog[open]")
    );
  }
  sync(w: World) {
    const samePlayer = this.world && (w as any).identity?.playerId && (this.world as any).identity?.playerId &&
      (w as any).identity.playerId === (this.world as any).identity.playerId;
    if (samePlayer && w.revision < this.world.revision) return;
    this.curtainTarget = w.furnishings.curtainClosed ? 1 : 0;
    if (!this.furnishingsInitialized) {
      this.curtainProgress = this.curtainTarget;
      this.furnishingsInitialized = true;
    }
    this.world = w;
    this.offset = w.serverTime - Date.now();
    this.drawEnvironment();
  }
  toggleFridge() {
    this.fridgeOpen = !this.fridgeOpen;
    this.drawEnvironment();
  }
  // 窗外那一小块：只叠夜色与天气，不替换底图上已经画好的天空和远山 ——
  // 新底图的窗景是画进去的，用程序重画一遍反而会跟画面打架。
  drawWindow() {
    if (!this.world || !this.sky) return;
    const w = this.world,
      now = Date.now() + this.offset,
      h = new Date(now + 28800000).getUTCHours(),
      night = h < 5 || h >= 19,
      dusk = h >= 17 && h < 19,
      dawn = h >= 5 && h < 7;
    const weather = w.weather.available ? w.weather.kind : "unknown",
      rain = ["rain", "thunder"].includes(weather),
      glassW = GLASS.right - GLASS.left;
    const canvas = this.textures.get(
        "window-state-v2",
      ) as Phaser.Textures.CanvasTexture,
      ctx = canvas.context;
    ctx.clearRect(0, 0, 600, 800);
    ctx.save();
    ctx.clip(this.windowPanes);
    if (night) {
      ctx.fillStyle = "rgba(18,37,55,.6)";
      ctx.fillRect(0, 0, 600, 800);
    } else if (dusk) {
      ctx.fillStyle = "rgba(229,151,91,.22)";
      ctx.fillRect(0, 0, 600, 800);
    } else if (dawn) {
      ctx.fillStyle = "rgba(168,181,198,.18)";
      ctx.fillRect(0, 0, 600, 800);
    }
    if (["clear", "cloudy"].includes(weather)) {
      ctx.fillStyle = night ? "#eee6c8" : "#fff6d8";
      ctx.beginPath();
      ctx.arc(night ? 132 : h < 11 ? 104 : 138, night ? 108 : 106, night ? 5 : 8, 0, Math.PI * 2);
      ctx.fill();
      if (night)
        for (let i = 0; i < 8; i++) {
          ctx.beginPath();
          ctx.arc(92 + (i % 4) * 15, 90 + Math.floor(i / 4) * 16, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
    }
    if (["cloudy", "overcast", "rain", "thunder"].includes(weather)) {
      ctx.fillStyle = night ? "rgba(150,170,180,.2)" : "rgba(230,236,230,.6)";
      for (const [x, y, rx] of [
        [108, 112, 22],
        [138, 128, 16],
      ]) {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (rain) {
      ctx.fillStyle = "rgba(66,91,110,.24)";
      ctx.fillRect(GLASS.left, GLASS.archTop, glassW, GLASS.bottom - GLASS.archTop);
      ctx.strokeStyle = "rgba(185,214,226,.75)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 26; i++) {
        const x = GLASS.left + 3 + (i % 7) * 9,
          y = GLASS.archTop + 12 + Math.floor(i / 7) * 34;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 2, y + 8);
        ctx.stroke();
      }
    }
    if (weather === "snow") {
      ctx.fillStyle = "#f6f8f2";
      for (let i = 0; i < 24; i++) {
        ctx.beginPath();
        ctx.arc(
          GLASS.left + 4 + (i % 6) * 11,
          GLASS.archTop + 14 + Math.floor(i / 6) * 30,
          1.5,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    if (weather === "fog") {
      ctx.fillStyle = "rgba(235,239,230,.5)";
      ctx.fillRect(GLASS.left, GLASS.archTop, glassW, GLASS.bottom - GLASS.archTop);
    }
    if (weather === "thunder") {
      ctx.fillStyle = "#ffe8ae";
      ctx.beginPath();
      ctx.moveTo(126, 116);
      ctx.lineTo(119, 132);
      ctx.lineTo(126, 130);
      ctx.lineTo(122, 143);
      ctx.lineTo(134, 124);
      ctx.lineTo(127, 127);
      ctx.closePath();
      ctx.fill();
    }
    const progress = this.curtainProgress;
    if (progress > 0) {
      const fabric = this.textures
        .get("curtain-fabric")
        .getSourceImage() as HTMLImageElement;
      const fw = fabric.width,
        fh = fabric.height;
      ctx.drawImage(
        fabric,
        0,
        0,
        fw / 2,
        fh,
        GLASS.left,
        GLASS.archTop,
        (glassW / 2) * progress,
        GLASS.bottom - GLASS.archTop,
      );
      ctx.drawImage(
        fabric,
        fw / 2,
        0,
        fw / 2,
        fh,
        GLASS.right - (glassW / 2) * progress,
        GLASS.archTop,
        (glassW / 2) * progress,
        GLASS.bottom - GLASS.archTop,
      );
    }
    ctx.restore();
    canvas.refresh();
  }
  drawEnvironment() {
    if (!this.world || !this.sky) return;
    const w = this.world;
    this.drawWindow();
    this.foods.clear(true, true);
    // 2026-11-16 用户 m14267 的储冰柜是一整只橡木箱：食物图标常驻贴在木门上
    // 像贴纸，所以只在柜门开着（fridgeProgress 上来了）的时候才把它们摆出来，
    // 盖在寒气光里，看起来像从柜子里冒出来的存货。
    if (this.fridgeProgress > 0.25) {
      this.foodsDrawn = true;
      let i = 0;
      for (const f of w.kitchen.items)
        for (let n = 0; n < f.count; n++, i++)
          this.foods.add(
            this.add
              .image(
                this.layout.foodGrid.x +
                  (i % 3) * this.layout.foodGrid.columnStep,
                this.layout.foodGrid.y +
                  Math.floor(i / 3) * this.layout.foodGrid.rowStep,
                "food-icons-v2",
                f.id,
              )
              .setDisplaySize(29, 25)
              .setDepth(7),
          );
    } else {
      this.foodsDrawn = false;
    }
    this.updateFurniturePresentation();
    const noteText = Array.from(w.travel.note || "出门转转，很快回来。");
    const preview =
      noteText.slice(0, 13).join("") + (noteText.length > 13 ? "…" : "");
    this.note.setText(
      Array.from(preview)
        .reduce((lines: string[], char, i) => {
          if (i % 5 === 0) lines.push("");
          lines[lines.length - 1] += char;
          return lines;
        }, [])
        .join("\n"),
    );
    this.notePaper.setVisible(w.travel.phase === "away");
  }
  updateFurniturePresentation() {
    if (!this.world || !this.dark) return;
    const p = this.fridgeProgress,
      ease = p * p * (3 - 2 * p);
    const h = new Date(Date.now() + this.offset + 28800000).getUTCHours(),
      night = h < 5 || h >= 19,
      closed = this.curtainProgress;
    // 屋里没有「关灯」这个开关了（用户 m14267），夜里就是灯光照着的样子，
    // 只有窗帘拉上再压暗一点。
    this.dark
      .setDepth(6)
      .setAlpha(night ? 0.14 + 0.26 * closed : 0.02 + 0.12 * closed);
    this.glow.setDepth(7).setVisible(night || closed > 0.5).setAlpha(night ? 1 : 0.6);
    this.fridgeGlow
      .setDepth(8)
      .setVisible(p > 0.005)
      .setAlpha(ease);
    const container = document.getElementById("game");
    if (container) {
      container.dataset.fridgeProgress = p.toFixed(3);
      container.dataset.curtainProgress = closed.toFixed(3);
    }
  }
  animateFurniture(delta: number) {
    const step = Math.min(delta, 80) / 650,
      approach = (value: number, target: number) =>
        this.reducedMotion
          ? target
          : value +
            Math.sign(target - value) *
              Math.min(Math.abs(target - value), step);
    const curtain = approach(this.curtainProgress, this.curtainTarget),
      fridge = approach(this.fridgeProgress, this.fridgeOpen ? 1 : 0),
      changed =
        curtain !== this.curtainProgress || fridge !== this.fridgeProgress;
    if (curtain !== this.curtainProgress) {
      this.curtainProgress = curtain;
      this.drawWindow();
    }
    this.fridgeProgress = fridge;
    // 存货图标只在柜门开着时摆出来（见 drawEnvironment 里的门槛），
    // 所以跨越那道门槛时要重画一次，平时不用每帧都动。
    const foodsVisible = this.fridgeProgress > 0.25;
    if (changed && foodsVisible !== this.foodsDrawn) this.drawEnvironment();
    else if (changed) this.updateFurniturePresentation();
  }
  ensureAnim(name: string) {
    if (!this.manifest[name]) name = "idle";
    if (!this.textures.exists(name)) {
      if (!this.loading.has(name)) {
        this.loading.add(name);
        this.load.spritesheet(name, this.manifest[name].file, {
          frameWidth: 256,
          frameHeight: 256,
        });
        this.load.once("complete", () => this.loading.delete(name));
        this.load.start();
      }
      return "idle";
    }
    if (!this.anims.exists(name))
      this.anims.create({
        key: name,
        frames: this.anims.generateFrameNumbers(name, {
          start: 0,
          end: this.manifest[name].frames - 1,
        }),
        frameRate: this.manifest[name].fps,
        repeat: this.manifest[name].once ? 0 : -1,
      });
    return name;
  }
  update(_time: number, delta: number) {
    this.renderedFrames++;
    if (_time - this.fpsStart >= 2000) {
      document.getElementById("game")!.dataset.fps = String(
        Math.round((this.renderedFrames * 1000) / (_time - this.fpsStart)),
      );
      this.renderedFrames = 0;
      this.fpsStart = _time;
    }
    if (!this.world) return;
    this.animateFurniture(delta);
    if (Math.floor(_time / 60000) !== Number(this.lastLayout)) {
      this.lastLayout = String(Math.floor(_time / 60000));
      this.drawEnvironment();
    }
    if (!SHOW_CHARACTER || !this.pet) return;
    const w = this.world,
      away = w.travel.phase === "away";
    this.pet.setVisible(!away);
    this.shadow?.setVisible(!away);
    if (away) return;
    const a = w.activity;
    let name = "idle",
      tx = this.layout.idle.x,
      ty = this.layout.idle.y,
      scale = 1.05;
    const now = Date.now() + this.offset;
    if (a.name === "walk") {
      const path = this.layout.walkPath,
        progress = ((now - a.startedAt) / 4200) % path.length,
        i = Math.floor(progress),
        f = progress - i,
        from = path[i],
        to = path[(i + 1) % path.length];
      tx = from.x + (to.x - from.x) * f;
      ty = from.y + (to.y - from.y) * f;
      name = tx > this.x ? "walk_right" : "walk_left";
    } else if (a.name === "sleep") {
      name = "sleep";
      const bed = this.layout.objects.find(
        (o: any) => o.id === "bed",
      ).standPoint;
      tx = bed.x;
      ty = bed.y;
      scale = 0.85;
    } else if (["eat", "tea"].includes(a.name)) {
      name =
        a.name === "tea" || a.mealKind === "drink" ? "tea" : "eat_rice";
      const chair = this.layout.objects.find(
        (x: any) => x.id === "desk",
      ).standPoint;
      tx = chair.x;
      ty = chair.y;
      scale = 1.05;
    } else if (a.name === "rest") {
      tx = this.layout.rest.x;
      ty = this.layout.rest.y;
    } else if (
      ["smile", "sleepy", "sad", "angry"].includes(w.mood.expression)
    ) {
      name = "expr_" + w.mood.expression;
    }
    const reaction =
      w.petReaction && now < w.petReaction.until ? w.petReaction : null;
    if (reaction) {
      if (!this.reactionAnchor || this.reactionAnchor.id !== reaction.id)
        this.reactionAnchor = {
          id: reaction.id,
          x: this.x,
          y: this.y,
          scale: this.pet.scaleX,
        };
      name = reaction.kind;
      tx = this.reactionAnchor.x;
      ty = this.reactionAnchor.y;
      scale = this.reactionAnchor.scale;
    } else {
      this.reactionAnchor = null;
      this.playingReactionId = null;
    }
    const factor = 1 - Math.exp(-Math.min(delta, 100) / 190);
    this.x += (tx - this.x) * factor;
    this.y += (ty - this.y) * factor;
    const key = this.ensureAnim(name);
    if (
      this.pet.anims.currentAnim?.key !== key ||
      (reaction &&
        key === reaction.kind &&
        this.playingReactionId !== reaction.id)
    ) {
      if (reaction && key === reaction.kind) {
        const startFrame = Math.min(
          this.manifest[key].frames - 1,
          Math.floor(
            (Math.max(0, now - reaction.startedAt) * this.manifest[key].fps) /
              1000,
          ),
        );
        this.pet.play({ key, startFrame });
        this.playingReactionId = reaction.id;
      } else this.pet.play(key);
      document.getElementById("game")!.dataset.animation = key;
    }
    this.pet.setPosition(this.x, this.y).setScale(scale).setDepth(4);
    this.shadow?.setPosition(this.x, this.y + 2).setDepth(3);
  }
}
