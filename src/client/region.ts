// 出城地图。需求一路演进过来：
//   用户 m10638 第 8 条 —— 先做了「出城 → 一张区域大地图」
//   用户 m03197 第 7 条 —— 改成三层：当前城市周边 / 国家地图 / 世界地图
//   用户 m754（2026-11-10 定稿）——「1A 2A 3A 4B，但是国家地图先改成《南方海角》，
//     世界地图不要了，然后这几个地区画额外的地图，不要用萨林城复制，
//     页签第一个放南方海角，后面是每个小地名，地图小一些，不要出滚动条」5A
//
// 用户 m04420 第 3 条（2026-11-18）——「区域页只显示当前区域」「切区域挪到飞空艇」
// 「修掉冒出来的那个进度条」：
//   · 那两排页签（第一排国家、第二排八座城）整排删了。现在这一页只画**当前这一带**
//     一张图，进来就是自己住的那座城的城外，没有可翻的页签。
//   · 「回全境」那颗按钮跟着删——没有页签了，它没有意义。
//   · 想换到别的城，去城里的**飞空艇码头/出城口**（main.ts 的 openPort()），
//     那儿才是买票出城的地方。这一页只在站错了地方的城里给一句提示。
//   · 全境图（南方海角那张）没删，改成从飞空艇码头那颗「看全境」进（openCape）。
//   · 图宽收到 880（原来 96%/940）：页签两排去掉之后正文高度够了，
//     再留着 940 的图 + 图例 + 按钮行就会顶出 #panelBody 的滚动条。
// 世界地图那一层已经整层删掉（用户说不要了），别再加回来。
//
// 一座城两张图（用户 m1346 原话）：「你需要 2 个地图 1 是城内的图，工会，旅馆，
// 酒吧，港口，集市工匠区，市政厅等等这些 2 是城镇和周围的地图作为设置采集点的」。
// 城内那张在 city.ts（走 CITY_PLACES 的建筑热区），这里只管城外这张。
// 图上的点必须和画面里的地形对得上（雪线不出鱼、火山不带草），所以 AREA_MAPS 里
// 每个点的 x/y 都是逐张看图量的，不是按旧图缩放出来的。
// 地点数据统一从 world().region 读（走快照，前端不直接 import core）。
import { sendShowcase } from "./showcase";

type Deps = {
  open: (title: string) => void;
  body: HTMLElement;
  aside?: HTMLElement;
  command: (type: string, args?: any, btn?: HTMLButtonElement) => Promise<boolean>;
  notice: (text: string) => void;
  world: () => any;
  // 进城（用户 m08323）：必须带城 id —— 点哪座城的城点就进哪座城的街区图。
  // 原来这个回调不带参数，前端只能拿 world.city（据点那座），于是五座村镇
  // 点进去看到的全是萨林的图。
  openCity: (id?: string) => void;
  openPlace: (id: string) => void;
};

// cape = 南方海角全境；area = 某座城的城外这一带
type Sheet = "cape" | "area";

export function createRegionUI(deps: Deps) {
  const { open, body, command, notice, world, openCity, openPlace } = deps;
  const el = (tag: string, text = "", cls = "") => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };

  // 出城默认停在「当前城市周边」（用户 m03197「出城默认当前城市周边」），
  // 也就是自己住的那座城的页签，不是页签第一个的全境。
  let sheet: Sheet = "area";
  let city = "";
  // 当前翻的是哪个国家的全境（用户 m01205 拍板 B：马纳利亚、浮空群岛与托里斯汀平级，
  // 各自一张全境底图）。空串 = 跟据点走。
  let nation = "";

  const cityOfId = (id: string) => {
    for (const n of world()?.region?.nations || []) {
      const c = (n.cities || []).find((x: any) => x.id === id);
      if (c) return { ...c, nationLabel: n.label };
    }
    return null;
  };
  const homeCity = () => {
    for (const n of world()?.region?.nations || []) {
      const c = (n.cities || []).find((x: any) => x.mine);
      if (c) return c;
    }
    return null;
  };
  // 页签用的是「自家国家底下的城」—— 全境图上摆的就是这些
  const homeNation = () => {
    const ns = world()?.region?.nations || [];
    return ns.find((n: any) => (n.cities || []).some((c: any) => c.mine)) || ns[0] || null;
  };
  // 有全境底图的国家才在页签里露面（焰心帝国/奥瑞旧邦/孤灯群岛还没画）
  // 用户 m04420 第 3 条把页签整排删掉之后，这个函数只剩 openCape() 一处用得上。
  const mappedNations = (): any[] =>
    (world()?.region?.nations || []).filter((n: any) => !!n.map);
  const activeNation = (): any => {
    const ns = world()?.region?.nations || [];
    const id = nation || homeNation()?.id;
    return ns.find((n: any) => n.id === id) || homeNation() || ns[0] || null;
  };
  // 托里斯汀那张全境图在这套 UI 里一直叫「南方海角」（用户 m754 定的），别改回王国名
  const nationLabel = (n: any): string =>
    n?.id === "tristain" ? capeLabel() : n?.label || capeLabel();
  const activeCity = (): any => (city ? cityOfId(city) : homeCity()) || { id: "salin", label: "萨林" };
  const capeLabel = (): string => world()?.region?.cape || "南方海角";

  // 用户 m04420 第 3 条：原来这里有两排页签（国家一排在上一排、城一排在下一排），
  // 现在整块删掉——这一页只显示当前区域，换区域去飞空艇码头（main.ts 的 openPort()）。
  //
  // 2026-11-20 用户 m05759（截图把标题下面那块空白框起来）：「出城的本地区域选择丢了」
  // ⇒ 页签要回来，但只留一排 —— 就是「本地区域」那一排城，点谁看谁的城外图。
  // 国家那一排仍然不要（全境图还是走飞空艇码头的「看全境」）。
  function areaTabs(activeId: string) {
    // 2027-01-02 用户反馈（截图圈出 21 城三排页签）：「采集点选择这边当前在哪个大地图，
    // 就显示对应地图的，在萨林就不要显示玛拉利亚和浮空群岛的地图」。
    // ⇒ 只列当前这座城外图所属国家/大地图的城；要去别的大地图走码头/飞空艇。
    const nations: any[] = world()?.region?.nations || [];
    const ownerNation = (cid: string) =>
      nations.find((n: any) => (n.cities || []).some((c: any) => c.id === cid)) || null;
    const base = world()?.region?.base || world()?.region?.current || "";
    const curNation = ownerNation(activeId) || ownerNation(base) || homeNation();
    const nationId = curNation?.id || "";
    const cities: any[] = [];
    for (const c of curNation?.cities || []) {
      if (!c.area) continue; // 没画城外底图的城不占位
      cities.push({ ...c, nationLabel: curNation.label });
    }
    if (cities.length <= 1) return; // 只有一座城有图就别摆一排单按钮
    // 当前看的那座城排最前，其次当前据点，其余保持本国顺序
    cities.sort((a, b) => {
      const am = a.id === activeId ? 0 : a.id === base ? 1 : 2;
      const bm = b.id === activeId ? 0 : b.id === base ? 1 : 2;
      return am - bm;
    });
    const bar = el("div", "", "region-tabs") as HTMLDivElement;
    bar.dataset.tabs = "area";
    bar.dataset.nation = nationId;
    for (const c of cities) {
      const btn = el("button", c.label + "周边", "region-tab") as HTMLButtonElement;
      btn.type = "button";
      btn.dataset.city = c.id;
      btn.setAttribute("aria-pressed", String(c.id === activeId));
      btn.title = c.label + "（" + (c.nationLabel || "") + "）—— 看这一带能去的地方";
      btn.onclick = () => {
        sheet = "area";
        city = c.id;
        map();
      };
      bar.append(btn);
    }
    body.append(bar);
  }

  // ── 面板入口：出城 / 关闭详情后回地图都走这里 ──
  // 用户 m04420 第 3 条：「区域页只显示当前区域」——默认永远落在自己这一带，
  // 只有从飞空艇码头点「看全境」才进全境图（sheet = "cape"）。
  function map(opts: { followBase?: boolean } = {}) {
    const r = world()?.region;
    if (!r) {
      open("地图");
      body.append(el("p", "还没有地图数据。", "subtle"));
      return;
    }
    // 外部入口（出城按钮、再想想）不带 city 时，若当前看的图不属于当前据点所在国，
    // 自动落回据点所在国的第一张图——保证「在萨林就只看萨林一带」；从页签内点别国城则不跳。
    if (!city || opts.followBase) {
      const ns: any[] = r.nations || [];
      const nationOf = (cid: string) => ns.find((n: any) => (n.cities || []).some((x: any) => x.id === cid))?.id;
      const baseId = r.base || r.current || "salin";
      if (!city || nationOf(city) !== nationOf(baseId)) city = baseId;
    }
    const here = activeCity();
    // 全境那张没有「当前区域」的概念，标题就写国家名；其余一律是「XX周边」。
    open(sheet === "cape" ? nationLabel(activeNation()) : here.label + "周边");
    if (sheet === "cape") capeView(r, here);
    else {
      // 用户 m05759「出城的本地区域选择丢了」：标题下面那排城页签要在画图之前铺出来。
      areaTabs(here.id);
      areaView(here, r);
    }
  }

  // ── 页签①：某国的全境 ──
  // 托里斯汀那张是 2026-11-10 重画的水彩绘本风，1600×900，城的 nx/ny 就是这张图上的
  // 百分比，逐城目检过对得上地形。马纳利亚 / 浮空群岛是 2026-11-14 画的同规格底图
  // （用户 m01205 拍板 B：与托里斯汀平级的一等国家）。
  function capeView(r: any, here: any) {
    const n = activeNation();
    const mapInfo = n?.map;

    if (!mapInfo) {
      body.append(el("p", nationLabel(n) + "的全境图还没画出来。", "subtle"));
      return;
    }

    // 这张图不另起一行说明 —— 再加一行描述就多出一截滚动条（用户 m754「不要出滚动条」），
    // 那句话并进下面的图例里。
    const wrap = el("div", "", "region-map nation-map");
    const art = el("img", "", "region-art") as HTMLImageElement;
    art.src = mapInfo.small || mapInfo.image;
    art.alt = nationLabel(n);
    wrap.append(art);

    for (const c of n.cities || []) {
      const pin = el("button", "", "region-pin is-city nation-city-pin") as HTMLButtonElement;
      pin.type = "button";
      pin.dataset.city = c.id;
      pin.style.left = (c.nx ?? c.x) + "%";
      pin.style.top = (c.ny ?? c.y) + "%";
      const label = el("span", c.label, "region-pin-label");
      // 萨林在图的东南角，标签往左上挂；其余按默认下方放，免得压住旁边的城
      if (c.id === "salin") label.classList.add("is-top");
      if (c.mine) pin.classList.add("is-mine");
      if (here.id === c.id && sheet === "area" && city === c.id) pin.classList.add("is-on");
      pin.append(label);
      pin.title = c.label + (c.mine ? "（你就住这儿）" : "") + " —— 点开看这一带能去的地方";
      // 点城 → 进它自己那张城外图（页签也跟着切过去）
      pin.onclick = () => {
        sheet = "area";
        city = c.id;
        map();
      };
      wrap.append(pin);
    }
    body.append(wrap);

    const legend = el("p", "", "region-legend subtle");
    legend.append(
      el("span", nationLabel(n) + "全境", "lg-tier"),
      el("span", "● 城镇，点开看这一带能去的地方", "lg-city"),
    );
    // 「按远近挑」那颗按钮被用户 m08236 撤掉了（2026-11-11「按远近挑选的按钮移除」）：
    // 全境这一页现在只剩图例，不再有按钮行。
    const foot = el("div", "", "region-foot");
    foot.append(legend);
    body.append(foot);
    void r;
  }

  // ── 页签②~⑥：某座城的「城外这一带」 ──
  // 每座城一张自己画的底图（用户 m754「这几个地区画额外的地图，不要用萨林城复制」），
  // 图上的采集点坐标在 core/region.mjs 的 AREA_MAPS 里，逐张看图量的。
  function areaView(here: any, r: any) {
    const area = here.area;
    if (!area) {
      // 马纳利亚 / 浮空群岛这两座新城目前只有全境图（用户 m01205：「目前就是填空…
      // 先把区域编辑加上有空我再编辑」）—— 说清下一步而不是只留一句「没画」。
      body.append(el("p", here.label + "这一带的图还没画出来。", "subtle"));
      if (here.desc) body.append(el("p", here.desc, "subtle region-desc"));
      return;
    }

    body.append(el("p", (here.desc || "") + " 城外这一带。", "subtle region-desc"));

    // is-area 把宽度收到 82%：一张 1600×900 铺满正文会有 528 高，
    // 加上页签和图例就顶出一截滚动条（用户 m754 明确不要）。
    const wrap = el("div", "", "region-map is-area");
    const art = el("img", "", "region-art") as HTMLImageElement;
    art.src = area.small || area.image;
    art.alt = here.label + "周边";
    wrap.append(art);

    // 城本身：点它等于进城
    const pin = el("button", "", "region-pin is-city") as HTMLButtonElement;
    pin.type = "button";
    pin.dataset.city = here.id;
    pin.style.left = area.city.x + "%";
    pin.style.top = area.city.y + "%";
    pin.append(el("span", here.label, "region-pin-label"));
    pin.title = here.label + " —— 点这里进城";
    pin.onclick = () => openCity(here.id);
    wrap.append(pin);

    for (const spot of area.spots || []) {
      const btn = el("button", "", "region-pin") as HTMLButtonElement;
      btn.type = "button";
      btn.dataset.place = spot.id;
      btn.style.left = spot.x + "%";
      btn.style.top = spot.y + "%";
      if (spot.kind === "locked") btn.classList.add("is-locked");
      // 2026-12-01 用户 m02397 第①条：「界面不再显示几阶，显示实际等级 Lv.xx」。
      // 角标改成真实等级（places.mjs 的 level，1~39），底色仍按阶位分（.pin-tier.t1~t6），
      // 这样「同一色带里越往右越难」还是看得出来。
      const tier = Math.max(1, Math.min(6, Number(spot.tier) || 1));
      // 2026-12-01 用户 m04241「不存在的不要显示出来」：没有真实等级的点
      // （18 个离图点没配 level）以前会印一个「Lv?」占位角标，等于在图上
      // 摆了一句「我不知道」—— 这次改成干脆不建角标，标题里也不提等级。
      const lv = Math.round(Number(spot.level) || 0);
      if (lv > 0) {
        const badge = el("em", "Lv" + lv, "pin-tier");
        badge.classList.add("t" + tier);
        btn.append(badge);
      }
      const label = el("span", spot.label, "region-pin-label");
      if (spot.labelTop) label.classList.add("is-top");
      // 第③条：带 boss 的点在地名后面挂一个小旗子，一眼能看出这地方有头目。
      if (spot.boss) label.append(el("em", "⚑", "pin-boss"));
      btn.append(label);
      // 2026-12-13 鱼鱼反馈 fb:mxfcae1k-fc16a0 的第二半「差多少级」：
      // 角标上的 Lv 只说这点多难，不说她自己够不够 —— 悬停提示里带一句高低差。
      const myLv = Math.max(
        Number(world()?.levels?.alchemy?.level) || 0,
        Number(world()?.levels?.battle?.level) || 0,
      );
      const gapTip =
        lv > 0 && myLv > 0
          ? lv > myLv
            ? "比你高 " + (lv - myLv) + " 级"
            : lv < myLv
              ? "比你低 " + (myLv - lv) + " 级"
              : "跟你同级"
          : "";
      const tip = [lv > 0 ? "Lv." + lv : "", gapTip, spot.boss ? "有头目" : ""].filter(Boolean);
      btn.title = spot.label + (tip.length ? "（" + tip.join(" · ") + "）" : "");
      // 能去的采集点直接进「出去看看」那张详情页（左图右文、怪物、掉落、右下两个按钮）；
      // 还没打通的那些（翠谷、赤岩崖）走 detail()，那里会出「此区域尚未开放」。
      btn.onclick = () => (spot.kind === "wild" ? openPlace(spot.id) : detail(spot));
      wrap.append(btn);
    }
    body.append(wrap);

    const legend = el("p", "", "region-legend subtle");
    // 2026-11-20 用户 m05519（「6级的图还在这没删掉」）：六阶点已经不画在图上了
    // （core/world.mjs 的 AREA_HIDE_TIER 闸），所以图例里的区间要按**图上真实有的**算，
    // 别再写死 Lv1~6。
    // 2026-12-01 用户 m02397：角标换成真实等级后，图例也跟着说「这一带 Lv.x~Lv.y」，
    // 不再拿阶位冒充等级。
    const lvList = (area.spots || [])
      .map((s: any) => Math.round(Number(s.level) || 0))
      .filter((n: number) => n > 0);
    const parts: HTMLElement[] = [
      el("span", here.label + "一带", "lg-tier"),
      el("span", "● 能去", "lg-wild"),
      el("span", "⚑ 有头目", "lg-boss"),
    ];
    // 2026-12-01 用户 m04241：一个等级都没有的图（新城还没配点）不再印「等级未标」，
    // 那一条整块不出现。
    if (lvList.length) {
      const minLv = Math.min(...lvList);
      const maxLv = Math.max(...lvList);
      parts.push(el("span", "Lv." + minLv + "~Lv." + maxLv, "lg-tier"));
    }
    legend.append(...parts);

    // 「按远近挑」被用户 m08236 撤掉（2026-11-11「按远近挑选的按钮移除」）。
    // 「回全境」被用户 m04420 第 3 条撤掉（2026-11-18：「区域页只显示当前区域」，
    // 页签没了这颗按钮也就没意义了）—— 全境图改从飞空艇码头的「看全境」进。
    const row = el("div", "", "confirm-row region-row");

    // 2026-11-18 用户 m03043：「发到群里面按钮不需要（全部地方的按钮都取消）
    // 只要给鱼鱼留接口就行了」⇒ 区域图这颗撤掉，showcase 通道留着。

    // 换据点（用户 m03131）：「新城市加上新的功能旅社，可以直接在另一个城市过夜
    // 和休息…先要去城市才能去城市附近的采集点（就是换一个据点）」。
    // 站在别人城的地界上时，多给一颗「搬过去」—— 走过去要一段时间，到了那儿
    // 据点就换成这座城，之前那座城的野外就归它的城管了。
    const base = r.base || r.current || "salin";
    if (here.id !== base) {
      // 2026-12-27 用户 m03483：「飞空艇要改，只有几个区域的主城才能用飞空艇，但是
      // 浮空群岛每个城市必须用飞空艇，马车不行因为是浮空岛」⇒ 陆路（走路/马车）只在
      // 同一个大区域、且两头都不是浮空群岛时才有；浮空群岛和跨大区域只能搭飞空艇，
      // 而且两头都要有飞空艇码头（区域主城 + 浮空群岛各城）。
      const air = world()?.inn?.airship || {};
      const ports = new Set((Array.isArray(air.ports) ? air.ports : []).map((p: any) => p.id));
      const baseNation = cityOfId(base)?.nation || "";
      const hereNation = here.nation || cityOfId(here.id)?.nation || "";
      const sky = hereNation === "skyisle" || baseNation === "skyisle";
      const farNation = !!baseNation && !!hereNation && baseNation !== hereNation;
      const canLand = !sky && !farNation;
      const flyable = !!air.enabled && ports.has(base) && ports.has(here.id);
      if (canLand) {
        // 拍板 22（2026-11-11 用户 m05482）：「只是临时据点，旅行时间还是要计算的，
        // 可以选择做马车收费，时间减半」—— 所以换据点照走 40 分钟，
        // 掏 25 金雇辆马车能压到 20 分钟；钱不够就只给走路那颗。
        const coachOn = !!(world()?.inn?.canCoach && world()?.inn?.coachCost);
        if (coachOn) {
          const cost = world().inn.coachCost;
          const mins = Math.round((world().inn.coachMs || 0) / 60000);
          const walkMins = mins * 2;
          const coach = el(
            "button",
            `雇马车 · ${cost} 金（${mins} 分钟）`,
            "",
          ) as HTMLButtonElement;
          coach.type = "button";
          coach.dataset.coach = "1";
          coach.title = `走路要 ${walkMins} 分钟`;
          coach.onclick = async () => {
            coach.disabled = true;
            const ok = await command(
              "travel_city",
              { city: here.id, coach: true },
              coach,
            );
            if (ok) {
              city = here.id;
              sheet = "area";
              notice(`雇了辆马车去${here.label}，路上 ${mins} 分钟。`);
              map();
            } else coach.disabled = false;
          };
          row.append(coach);
        }
        const move = el(
          "button",
          here.visited ? "搬回" + here.label : "搬到" + here.label,
          "primary",
        ) as HTMLButtonElement;
        move.type = "button";
        move.onclick = async () => {
          move.disabled = true;
          const ok = await command("travel_city", { city: here.id }, move);
          if (ok) {
            city = here.id;
            sheet = "area";
            notice(`路上要花些时候，到了${here.label}就算在那儿落脚了。`);
            map();
          } else move.disabled = false;
        };
        row.append(move);
      } else if (flyable) {
        const fly = el("button", `搭飞空艇去${here.label}`, "primary") as HTMLButtonElement;
        fly.type = "button";
        fly.dataset.airship = "1";
        fly.onclick = async () => {
          fly.disabled = true;
          const ok = await command("travel_city", { city: here.id, airship: true }, fly);
          if (ok) {
            city = here.id;
            sheet = "area";
            notice(`搭上飞空艇去${here.label}了，天上要走一会儿。`);
            map();
          } else fly.disabled = false;
        };
        row.append(fly);
      } else {
        const hereHasDock = ports.has(base);
        body.append(
          el(
            "p",
            sky
              ? `${here.label}没有飞空艇码头——飞空艇只在各区域的主城和浮空群岛各城；得先飞去主城再走陆路。`
              : hereHasDock
                ? `${here.label}没有飞空艇码头——飞空艇只到各区域的主城和浮空群岛各城。`
                : `跨大区域只能搭飞空艇，${here.label}却要先回本区主城（${base === "salin" ? "萨林" : base === "manaliaacad" ? "马纳利亚学园城" : "主城"}）的码头才能飞。`,
            "subtle",
          ),
        );
      }
    }

    const foot = el("div", "", "region-foot");
    foot.append(legend, row);
    body.append(foot);

    if (!(area.spots || []).length) body.append(el("p", "这一带还没探出路。", "subtle"));
    void r;
  }

  // 保留给别处调：直接跳到某座城的城外图
  function gotoCity(c: any) {
    sheet = "area";
    city = c.id;
    map();
  }

  // 城内图那颗「回大地图」（用户 m08051）专用：一定要落在**这座城的城外图**上，
  // 不能落到上一次翻到的那页（比如停在南方海角全境时，点了会跳回全境，
  // 而用户要的是「回到城市附近那个图」）。id 不传就停当前城。
  function openArea(id?: string) {
    sheet = "area";
    if (id) {
      city = id;
      map();
    } else {
      map({ followBase: true });
    }
  }

  // 用户 m04420 第 3 条：全境图（南方海角那张）改从飞空艇码头的「看全境」进 ——
  // 原来的入口是第一排国家页签，页签删了总得留一条路，不然那张图就再也翻不到了。
  // 只画自己国家的全境：站在马车/飞空艇上的人不需要还能翻到别国的全境图。
  function openCape() {
    sheet = "cape";
    city = "";
    nation = "";
    map();
  }

  // ── 单个地点（目前只剩「此区域尚未开放」那些会走到这里） ──
  function detail(p: any) {
    if (p.kind === "wild") {
      openPlace(p.id);
      return;
    }
    open(p.label);
    body.append(el("p", p.desc || "", "place-desc"));

    const meta: string[] = [];
    // 2026-12-01 用户 m02397：这里原来印「危险度 ★★」的阶位星，改成真实等级。
    if (Number(p.level) > 0) meta.push("危险度 Lv." + Math.round(Number(p.level)));
    if (p.boss) meta.push("⚑ 有头目");
    const r = world()?.region;
    if (p.city && r) {
      const nation = (r.nations || []).find((n: any) => n.id === p.nation);
      const c = nation?.cities?.find((x: any) => x.id === p.city);
      if (c && nation) meta.push(nation.label + " · " + c.label);
    }
    if (meta.length) body.append(el("p", meta.join("　"), "subtle"));

    const row = el("div", "", "confirm-row");
    const back = el("button", "回地图", "") as HTMLButtonElement;
    back.type = "button";
    back.onclick = () => map();
    row.append(back);

    if (p.enter === "city") {
      const goCity = el("button", "进城", "primary") as HTMLButtonElement;
      goCity.type = "button";
      goCity.onclick = () => openCity(p.id);
      row.append(goCity);
    } else if (p.kind === "wild") {
      const go = el("button", "这儿可以出门", "primary") as HTMLButtonElement;
      go.type = "button";
      go.onclick = () => openPlace(p.id);
      row.append(go);
    } else {
      // 用户 m16948「目前没有生效的地区就显示此区域尚未开放」：
      // 原来写「还去不了」，和详情页那颗灰按钮的说法不统一。
      const soon = el("button", "此区域尚未开放", "") as HTMLButtonElement;
      soon.type = "button";
      soon.disabled = true;
      row.append(soon);
    }
    body.append(row);

    if (p.kind === "locked") {
      body.append(el("p", "此区域尚未开放，等以后有了商队或者船再说。", "subtle"));
    }
    void world;
  }

  // 直接点「出城 / 再想想 / 飞空艇地图」进来时，回到当前据点所在的城市周边；
  // 页签再只列这座城所属国家/大地图的城，不会把玛纳利亚、浮空群岛混进来。
  function openDefault() {
    sheet = "area";
    map({ followBase: true });
  }

  return { open: openDefault, openArea, openCape, detail, gotoCity };
}
