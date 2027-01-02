type StageTeamSlot = { classId: string; characterId: string; row: "front" | "back"; lane: number };
type StageWaveActionLog = { waveIndex: number; actions: Array<{ actorUid: string; action: "attack" | "skill1" | "skill2"; targetUid: string; automated: boolean }> };
type StageReplayInput = { stage: any; enemies: any[]; classes: any[]; rules: any; team: StageTeamSlot[]; characters: any[]; actionLogs: StageWaveActionLog[]; seed: number; skillResByAsset?: Record<string, number>; gearByCharacter?: Record<string, any[]>; allowIncomplete?: boolean };

let replayEngine: Promise<{ simulateStageBattle: (input: StageReplayInput) => { winner: number; damageDealt: number; waves: any[] }; GEAR: any[]; GEAR_BY_ID: Record<string, any>; rollLines: (template: any, seed: number) => { subs: any[]; elem: any } }> | null = null;
async function loadReplayEngine() {
  if (!replayEngine) {
    const pending = (async () => {
      // Never pin the replay bundle to a permanent query string: the live game and
      // server replay must run the same build, otherwise valid wins can be rejected
      // by an older cached simulator.
      const engineUrl = new URL(SITE + "/engine/server-stage-battle.js");
      engineUrl.searchParams.set("v", crypto.randomUUID());
      const response = await fetch(engineUrl, { cache: "no-store", headers: { "Cache-Control": "no-store" } });
      if (!response.ok) throw new Error("ไม่สามารถโหลดตัวจำลองการต่อสู้ฝั่งเซิร์ฟเวอร์ได้");
      const source = await response.text();
      if (source.length < 1000 || source.length > 2_000_000) throw new Error("ไฟล์ตัวจำลองการต่อสู้ไม่ถูกต้อง");
      const bytes = new TextEncoder().encode(source);
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, Math.min(bytes.length, offset + 0x8000)));
      }
      const moduleUrl = "data:text/javascript;base64," + btoa(binary);
      const module = await import(moduleUrl);
      if (typeof module.simulateStageBattle !== "function") throw new Error("ไม่พบฟังก์ชันตรวจสอบผลการต่อสู้");
      return module as { simulateStageBattle: (input: StageReplayInput) => { winner: number; damageDealt: number; waves: any[] }; GEAR: any[]; GEAR_BY_ID: Record<string, any>; rollLines: (template: any, seed: number) => { subs: any[]; elem: any } };
    })();
    replayEngine = pending.catch(error => { replayEngine = null; throw error; });
  }
  return replayEngine!;
}

const SITE = "https://rangersdark.pages.dev";
const SLOT_ORDER = ["front-0", "front-1", "back-0", "back-1"] as const;
const MAX_GUILD_RAID_ACTIONS = 500;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
type Catalog = {
  characters: Array<{ id: string }>;
  classes: Array<{ id: string; characterId: string; assetVariantId: string; element?: 'fire' | 'water' | 'wood' | 'light' | 'dark'; stats: unknown }>;
  rules: unknown;
  enemies: Array<{ id: string; assetVariantId: string; element?: 'fire' | 'water' | 'wood' | 'light' | 'dark'; stats: any; names: any; normalAttack: any; normalSupport?: any; skill?: any; skillActivationRate?: number; abilities: any[] }>;
  stages: Array<{ id: string; chapter: number; order: number; waves: Array<{ enemies: Array<{ enemyId: string }> }> }>;
};

function json(status: number, value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
function fail(status: number, message: string, code?: string): Response {
  return json(status, { error: message, ...(code ? { code } : {}) });
}
function uuid(value: unknown): value is string { return typeof value === "string" && UUID_RE.test(value); }

// Rejection sampling avoids modulo bias for every bounded random choice.
function secureRandomInt(maxExclusive: number): number {
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 0x1_0000_0000) {
    throw new Error("invalid random bound");
  }
  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  const word = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(word);
    value = word[0]!;
  } while (value >= limit);
  return value % maxExclusive;
}

async function getCatalog(): Promise<Catalog> {
  // Do not keep gameplay rules/classes in an isolate-level cache: a live client
  // may already have loaded the latest static catalog while a warm Edge isolate
  // still holds a previous skill-gauge configuration. Both sides must replay
  // against freshly fetched files from the same production origin.
  const cacheBust = Date.now().toString(36) + "-" + crypto.randomUUID();
  const [gameRes, adventureRes, rangerRes] = await Promise.all([
    fetch(SITE + "/gameplay/index.json?v=" + cacheBust, { cache: "no-store", headers: { "Cache-Control": "no-store" } }),
    fetch(SITE + "/gameplay/adventure.json?v=" + cacheBust, { cache: "no-store", headers: { "Cache-Control": "no-store" } }),
    fetch(SITE + "/rangers/index.json?v=" + cacheBust, { cache: "no-store", headers: { "Cache-Control": "no-store" } }),
  ]);
  if (!gameRes.ok || !adventureRes.ok || !rangerRes.ok) throw new Error("ไม่สามารถโหลดข้อมูลเกมจากเว็บหลักได้");
  const game = await gameRes.json();
  const adventure = await adventureRes.json();
  const rangerIndex = await rangerRes.json();
  if (!Array.isArray(game.classes) || !Array.isArray(game.characters) || !Array.isArray(adventure.enemies) || !Array.isArray(adventure.stages) || !Array.isArray(rangerIndex.rangers) || game.rules?.schemaVersion !== 1) {
    throw new Error("ข้อมูลเกมบนเว็บหลักไม่ถูกต้อง");
  }
  const validElements = new Set(['fire', 'water', 'wood', 'light', 'dark']);
  const assetElements = new Map(rangerIndex.rangers
    .filter((row: any) => typeof row?.id === 'string' && validElements.has(row.element))
    .map((row: any) => [row.id, row.element]));
  const classes = game.classes.map((cls: any) => ({
    ...cls,
    element: validElements.has(cls.element) ? cls.element : assetElements.get(cls.assetVariantId),
  }));
  return { characters: game.characters, classes, rules: game.rules, enemies: adventure.enemies, stages: adventure.stages };
}

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error("Edge Function environment is missing " + name);
  return value;
}
function headers(key: string): HeadersInit {
  return { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
}
async function rest<T>(path: string, key: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(env("SUPABASE_URL") + "/rest/v1/" + path, {
    ...init,
    headers: { ...headers(key), ...(init.headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message || body?.details || body?.hint || body?.error || ("Database HTTP " + response.status));
  return body as T;
}
async function rpc<T>(name: string, args: Record<string, unknown>, serviceKey: string): Promise<T> {
  return rest<T>("rpc/" + name, serviceKey, { method: "POST", body: JSON.stringify(args) });
}
async function authenticate(req: Request): Promise<{ id: string; email?: string }> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("กรุณาเข้าสู่ระบบก่อนเล่นด่าน");
  const response = await fetch(env("SUPABASE_URL") + "/auth/v1/user", {
    headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: "Bearer " + token },
  });
  const user = await response.json().catch(() => null);
  if (!response.ok || !user?.id) throw new Error("เซสชันสมาชิกหมดอายุ กรุณาเข้าสู่ระบบใหม่");
  return { id: user.id, email: user.email };
}
async function ownedCharacters(userId: string, serviceKey: string) {
  return await rest<Array<{ character_id: string; level: number; exp: number }>>(
    "player_characters?select=character_id,level,exp&user_id=eq." + encodeURIComponent(userId),
    serviceKey,
  );
}
async function skillResistance(assetIds: string[]): Promise<Record<string, number>> {
  const unique = [...new Set(assetIds)];
  const rows = await Promise.all(unique.map(async id => {
    const response = await fetch(SITE + "/rangers/" + encodeURIComponent(id) + "/ranger.json", { headers: { "Cache-Control": "no-cache" } });
    if (!response.ok) throw new Error("ไม่พบข้อมูลค่าสถานะเรนเจอร์ " + id);
    const data = await response.json();
    const value = Number(data?.stats?.skillRes ?? 0);
    if (!Number.isFinite(value) || value < 0) throw new Error("ข้อมูลต้านทานสกิลไม่ถูกต้อง: " + id);
    return [id, value] as const;
  }));
  return Object.fromEntries(rows);
}
function orderedTeam(value: unknown, catalog: Catalog): StageTeamSlot[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 4) throw new Error("ทีมต้องมีเรนเจอร์ 1–4 ตัว");
  const characters = new Set<string>();
  const slots = new Set<string>();
  const classes = new Map(catalog.classes.map(cls => [cls.id, cls]));
  const result = value.map((raw: any) => {
    const row = raw?.row;
    const lane = Number(raw?.lane);
    const classId = String(raw?.class_id ?? raw?.classId ?? "");
    const characterId = String(raw?.character_id ?? raw?.characterId ?? "");
    const key = row + "-" + lane;
    if (!SLOT_ORDER.includes(key as typeof SLOT_ORDER[number])) throw new Error("ตำแหน่งทีมไม่ถูกต้อง");
    if (!classId || !characterId || characters.has(characterId) || slots.has(key)) throw new Error("ทีมมีตัวละครหรือตำแหน่งซ้ำ");
    const cls = classes.get(classId);
    if (!cls || cls.characterId !== characterId) throw new Error("อาชีพไม่ตรงกับตัวละครที่เลือก");
    if (!catalog.characters.some(character => character.id === characterId)) throw new Error("ไม่พบข้อมูลตัวละคร");
    characters.add(characterId);
    slots.add(key);
    return { classId, characterId, row, lane } as StageTeamSlot;
  });
  return result.sort((a, b) => SLOT_ORDER.indexOf((a.row + "-" + a.lane) as typeof SLOT_ORDER[number]) - SLOT_ORDER.indexOf((b.row + "-" + b.lane) as typeof SLOT_ORDER[number]));
}
function previousStageId(catalog: Catalog, stageId: string): string | null {
  const ordered = [...catalog.stages].sort((a, b) => a.chapter - b.chapter || a.order - b.order);
  const index = ordered.findIndex(stage => stage.id === stageId);
  if (index < 0) throw new Error("ไม่พบด่านที่เลือก");
  return index > 0 ? ordered[index - 1].id : null;
}
async function pendingBattleState(userId: string, body: any, serviceKey: string) {
  if (!uuid(body.request_id)) throw new Error("รหัสคำขอเดิมไม่ถูกต้อง");
  const scope = body.scope;
  const identity = typeof body.identity === "string" ? body.identity : "";
  if (!identity || identity.length > 100 || (scope !== "campaign" && scope !== "guild-raid" && scope !== "tower")) {
    throw new Error("ข้อมูลค้นหารายการต่อสู้เดิมไม่ถูกต้อง");
  }
  const table = scope === "campaign" ? "player_stage_battles" : scope === "guild-raid" ? "player_guild_raid_battles" : "player_tower_battles";
  const select = scope === "campaign"
    ? "request_id,stage_id,team,expires_at,finished_at,result"
    : scope === "guild-raid"
      ? "request_id,boss_id,team,expires_at,finished_at,result"
      : "request_id,floor_no,team,expires_at,finished_at,result";
  const rows = await rest<any[]>(
    table + "?select=" + select
      + "&user_id=eq." + encodeURIComponent(userId)
      + "&request_id=eq." + encodeURIComponent(body.request_id)
      + "&limit=1",
    serviceKey,
  );
  const challenge = rows[0];
  if (!challenge || challenge.finished_at || challenge.result || Date.parse(challenge.expires_at) <= Date.now()) {
    return { active: false };
  }
  const storedIdentity = scope === "campaign" ? challenge.stage_id : scope === "guild-raid" ? challenge.boss_id : String(challenge.floor_no);
  if (storedIdentity !== identity || !Array.isArray(challenge.team)) return { active: false };
  const context = scope === "campaign"
    ? JSON.stringify({ stageId: challenge.stage_id, team: challenge.team })
    : scope === "guild-raid"
      ? JSON.stringify({ bossId: challenge.boss_id, team: challenge.team })
      : JSON.stringify({ floor: Number(challenge.floor_no), team: challenge.team });
  return { active: true, context };
}

async function startBattle(userId: string, body: any, catalog: Catalog, serviceKey: string) {
  if (!uuid(body.request_id)) throw new Error("รหัสคำขอเริ่มด่านไม่ถูกต้อง");
  const stage = catalog.stages.find(row => row.id === body.stage_id);
  if (!stage || !stage.waves?.length) throw new Error("ไม่พบข้อมูลด่าน");
  for (const wave of stage.waves) {
    if (!Array.isArray(wave.enemies) || wave.enemies.length < 1 || wave.enemies.length > 5) throw new Error("ข้อมูลศัตรูในด่านไม่ถูกต้อง");
    for (const entry of wave.enemies) if (!catalog.enemies.some(enemy => enemy.id === entry.enemyId)) throw new Error("ด่านอ้างอิงศัตรูที่ไม่มีอยู่");
  }
  const team = orderedTeam(body.team, catalog);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  // The RPC bootstraps the starter roster transactionally before checking ownership.
  const result = await rpc<any>("player_stage_start", {
    p_user_id: userId,
    p_request_id: body.request_id,
    p_stage_id: stage.id,
    p_chapter: stage.chapter,
    p_stage_order: stage.order,
    p_previous_stage_id: previousStageId(catalog, stage.id),
    p_team: team.map(slot => ({ class_id: slot.classId, character_id: slot.characterId, row: slot.row, lane: slot.lane })),
    p_seed: seed,
  }, serviceKey);
  const characters = await ownedCharacters(userId, serviceKey);
  const gearByCharacter = await equippedGearSnapshot(userId, team, serviceKey);
  await persistGearSnapshot("player_stage_battles", userId, result.battle_id, gearByCharacter, serviceKey);
  const [profile, inventory, clears] = await Promise.all([
    rest<any[]>("player_profiles?select=user_id,display_name,level,account_tier,exp,gold,gems,energy,energy_max,energy_updated_at&user_id=eq." + encodeURIComponent(userId) + "&limit=1", serviceKey),
    rest<any[]>("player_inventory?select=item_id,quantity&user_id=eq." + encodeURIComponent(userId), serviceKey),
    rest<any[]>("player_stage_clears?select=stage_id,chapter,stage_order,cleared_at&user_id=eq." + encodeURIComponent(userId), serviceKey),
  ]);
  return {
    battle_id: result.battle_id,
    seed: Number(result.seed),
    stage_id: stage.id,
    energy: profile[0]?.energy ?? result.energy,
    energy_max: profile[0]?.energy_max ?? result.energy_max,
    energy_updated_at: profile[0]?.energy_updated_at ?? result.energy_updated_at,
    profile: profile[0] ?? null,
    characters,
    inventory,
    stage_clears: clears,
  };
}
async function finishBattle(userId: string, body: any, catalog: Catalog, serviceKey: string) {
  if (!uuid(body.battle_id)) throw new Error("รหัสการต่อสู้ไม่ถูกต้อง");
  if (!Array.isArray(body.action_logs) || body.action_logs.length > 50) throw new Error("ข้อมูลบันทึกการต่อสู้ไม่ถูกต้อง");
  const rows = await rest<any[]>(
    "player_stage_battles?select=battle_id,user_id,stage_id,chapter,stage_order,team,seed,gear_snapshot,expires_at,finished_at,result&battle_id=eq." + encodeURIComponent(body.battle_id) + "&user_id=eq." + encodeURIComponent(userId) + "&limit=1",
    serviceKey,
  );
  const challenge = rows[0];
  if (!challenge) throw new Error("ไม่พบคำขอการต่อสู้");
  if (challenge.result) return { ...challenge.result, won: Boolean(challenge.result.rewards) };
  if (challenge.finished_at || Date.parse(challenge.expires_at) <= Date.now()) throw new Error("คำขอการต่อสู้หมดอายุหรือถูกใช้แล้ว");
  const stage = catalog.stages.find(row => row.id === challenge.stage_id);
  if (!stage) throw new Error("ไม่พบข้อมูลด่านของคำขอนี้");
  const team = orderedTeam(challenge.team, catalog);
  const characters = await ownedCharacters(userId, serviceKey);
  const owned = new Map(characters.map(row => [row.character_id, row]));
  for (const slot of team) if (!owned.has(slot.characterId)) throw new Error("ข้อมูลการครอบครองเรนเจอร์เปลี่ยนแปลง");
  const enemies = stage.waves.flatMap(wave => wave.enemies.map(entry => catalog.enemies.find(enemy => enemy.id === entry.enemyId)).filter(Boolean));
  const assetIds = [...team.map(slot => catalog.classes.find(cls => cls.id === slot.classId)!.assetVariantId), ...enemies.map(enemy => enemy!.assetVariantId)];
  const skillResByAsset = await skillResistance(assetIds);
  const gearByCharacter = challenge.gear_snapshot && typeof challenge.gear_snapshot === "object"
    ? challenge.gear_snapshot as Record<string, any[]>
    : await equippedGearSnapshot(userId, team, serviceKey);
  const actionLogs = body.action_logs as StageWaveActionLog[];
  const replayInput: StageReplayInput = {
    stage: stage as any,
    enemies: catalog.enemies as any,
    classes: catalog.classes as any,
    rules: catalog.rules as any,
    team,
    characters,
    actionLogs,
    seed: Number(challenge.seed),
    skillResByAsset,
    gearByCharacter,
  };
  const engine = await loadReplayEngine();
  const replay = engine.simulateStageBattle(replayInput);
  if (replay.winner !== 0) {
    console.error("[player-stage-battle] stage replay resolved as loss", {
      battleId: challenge.battle_id,
      stageId: stage.id,
      chapter: stage.chapter,
      stageOrder: stage.order,
      winner: replay.winner,
      damageDealt: replay.damageDealt,
      waves: replay.waves.map(wave => ({
        waveIndex: wave.waveIndex,
        turns: wave.turns,
        playerHp: wave.playerHp,
        playerMaxHp: wave.playerMaxHp,
        enemyHp: wave.enemyHp,
        enemyMaxHp: wave.enemyMaxHp,
        actionsUsed: wave.actionsUsed,
      })),
    });
    return await rpc<any>("player_stage_fail", { p_user_id: userId, p_battle_id: challenge.battle_id }, serviceKey);
  }
  const result = await rpc<any>("player_stage_finish", { p_user_id: userId, p_battle_id: challenge.battle_id }, serviceKey);
  return { ...result, won: true, battle: replay };
}


function towerStageForFloor(floor: number, catalog: Catalog) {
  if (!Number.isInteger(floor) || floor < 1 || floor > 100) throw new Error("ชั้นหอคอยไม่ถูกต้อง");
  const zone = Math.ceil(floor / 10);
  const local = ((floor - 1) % 10) + 1;
  const prefix = "ch" + String(zone).padStart(2, "0") + "_";
  const playableAssets = new Set(catalog.classes.map(cls => cls.assetVariantId));
  const waves: Array<{ id: string; name: string; enemies: Array<{ enemyId: string; slot: string }> }> = [];
  const layouts: string[][] = local <= 3
    ? [["mob"]]
    : local <= 6
      ? [["mob", "control"], ["elite", "poison"]]
      : local <= 9
        ? [["elite", "sniper", "healer"], ["control", "poison", "mob"], ["elite", "sniper"]]
        : [["boss_mid", "elite"], ["boss_final"]];
  const slots = ["front-0", "front-1", "back-0", "back-1", "back-2"];
  layouts.forEach((types, index) => {
    const entries = types.map((type, i) => {
      const enemyId = prefix + type;
      const enemy = catalog.enemies.find(row => row.id === enemyId);
      if (!enemy) throw new Error("หอคอยอ้างอิงมอนสเตอร์ที่ไม่มีอยู่: " + enemyId);
      if (playableAssets.has(enemy.assetVariantId)) throw new Error("หอคอยต้องใช้ Enemy-only Asset ที่ไม่ใช่เรนเจอร์ผู้เล่น: " + enemy.assetVariantId);
      return { enemyId, slot: slots[i] };
    });
    waves.push({ id: "tower-" + floor + "-wave-" + (index + 1), name: "Floor " + floor, enemies: entries });
  });
  const stage = { id: "tower-" + floor, chapter: 1, order: floor, waves };
  const scale = 1 + floor * 0.115 + (local === 10 ? 0.25 : 0);
  const selected = new Set(waves.flatMap(wave => wave.enemies.map(row => row.enemyId)));
  const enemies = catalog.enemies.map(enemy => selected.has(enemy.id) ? {
    ...enemy,
    stats: {
      ...enemy.stats,
      hp: Math.max(1, Math.round(Number(enemy.stats.hp || 1) * scale)),
      attack: Math.max(1, Math.round(Number(enemy.stats.attack || 1) * (1 + floor * 0.075 + (local === 10 ? 0.2 : 0)))),
    },
  } : enemy);
  return { stage, enemies };
}

async function startTowerBattle(userId: string, body: any, catalog: Catalog, serviceKey: string) {
  if (!uuid(body.request_id)) throw new Error("รหัสคำขอเริ่มหอคอยไม่ถูกต้อง");
  const floor = Number(body.floor);
  const { stage, enemies } = towerStageForFloor(floor, catalog);
  for (const wave of stage.waves) {
    if (!wave.enemies.length || wave.enemies.length > 5) throw new Error("ข้อมูลมอนสเตอร์หอคอยไม่ถูกต้อง");
    for (const entry of wave.enemies) if (!enemies.some(enemy => enemy.id === entry.enemyId)) throw new Error("ไม่พบมอนสเตอร์หอคอย");
  }
  const team = orderedTeam(body.team, catalog);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const result = await rpc<any>("player_tower_start", {
    p_user_id: userId,
    p_request_id: body.request_id,
    p_floor_no: floor,
    p_team: team.map(slot => ({ class_id: slot.classId, character_id: slot.characterId, row: slot.row, lane: slot.lane })),
    p_seed: seed,
  }, serviceKey);
  const gearByCharacter = await equippedGearSnapshot(userId, team, serviceKey);
  await persistGearSnapshot("player_tower_battles", userId, result.battle_id, gearByCharacter, serviceKey);
  return { battle_id: result.battle_id, seed: Number(result.seed), floor: Number(result.floor), expires_at: result.expires_at };
}

async function finishTowerBattle(userId: string, body: any, catalog: Catalog, serviceKey: string) {
  if (!uuid(body.battle_id)) throw new Error("รหัสการต่อสู้หอคอยไม่ถูกต้อง");
  if (!Array.isArray(body.action_logs) || body.action_logs.length > 50) throw new Error("ข้อมูลบันทึกการต่อสู้หอคอยไม่ถูกต้อง");
  const rows = await rest<any[]>(
    "player_tower_battles?select=battle_id,user_id,floor_no,team,seed,gear_snapshot,expires_at,finished_at,result&battle_id=eq." + encodeURIComponent(body.battle_id) + "&user_id=eq." + encodeURIComponent(userId) + "&limit=1",
    serviceKey,
  );
  const challenge = rows[0];
  if (!challenge) throw new Error("ไม่พบคำขอการต่อสู้หอคอย");
  if (challenge.result) return challenge.result;
  if (challenge.finished_at || Date.parse(challenge.expires_at) <= Date.now()) throw new Error("คำขอการต่อสู้หอคอยหมดอายุหรือถูกใช้แล้ว");
  const floor = Number(challenge.floor_no);
  const { stage, enemies } = towerStageForFloor(floor, catalog);
  const team = orderedTeam(challenge.team, catalog);
  const characters = await ownedCharacters(userId, serviceKey);
  const owned = new Set(characters.map(row => row.character_id));
  for (const slot of team) if (!owned.has(slot.characterId)) throw new Error("ข้อมูลการครอบครองเรนเจอร์เปลี่ยนแปลง");
  const selectedEnemies = stage.waves.flatMap(wave => wave.enemies.map(entry => enemies.find(enemy => enemy.id === entry.enemyId)).filter(Boolean));
  const skillResByAsset = await skillResistance([
    ...team.map(slot => catalog.classes.find(cls => cls.id === slot.classId)!.assetVariantId),
    ...selectedEnemies.map(enemy => enemy!.assetVariantId),
  ]);
  const gearByCharacter = challenge.gear_snapshot && typeof challenge.gear_snapshot === "object"
    ? challenge.gear_snapshot as Record<string, any[]>
    : await equippedGearSnapshot(userId, team, serviceKey);
  const engine = await loadReplayEngine();
  const replay = engine.simulateStageBattle({
    stage: stage as any,
    enemies: enemies as any,
    classes: catalog.classes as any,
    rules: catalog.rules as any,
    team,
    characters,
    actionLogs: body.action_logs as StageWaveActionLog[],
    seed: Number(challenge.seed),
    skillResByAsset,
    gearByCharacter,
  });
  if (replay.winner !== 0) {
    const failed = await rpc<any>("player_tower_fail", { p_user_id: userId, p_battle_id: challenge.battle_id }, serviceKey);
    return { ...failed, battle: replay };
  }
  const result = await rpc<any>("player_tower_finish", { p_user_id: userId, p_battle_id: challenge.battle_id }, serviceKey);
  const [inventory, clears, updatedCharacters] = await Promise.all([
    rest<any[]>("player_inventory?select=item_id,quantity&user_id=eq." + encodeURIComponent(userId), serviceKey),
    rest<any[]>("player_tower_clears?select=floor_no,cleared_at&user_id=eq." + encodeURIComponent(userId) + "&order=floor_no.asc", serviceKey),
    ownedCharacters(userId, serviceKey),
  ]);
  return { ...result, inventory, clears, characters: updatedCharacters, battle: replay };
}


async function startGuildRaidBattle(userId: string, body: any, catalog: Catalog, serviceKey: string) {
  if (!uuid(body.request_id)) throw new Error("รหัสคำขอเริ่มกิลเรดไม่ถูกต้อง");
  const sync = await rpc<{ cycle: any; boss: { id: string; asset_variant_id: string } }>("guild_raid_sync", {}, serviceKey);
  const boss = sync.boss;
  if (!boss?.id || boss.id !== body.boss_id) throw new Error("บอสประจำสัปดาห์เปลี่ยนแล้ว กรุณาโหลดข้อมูลกิลใหม่");
  const enemy = catalog.enemies.find(row => row.assetVariantId === boss.asset_variant_id);
  if (!enemy) throw new Error("ไม่พบข้อมูลศัตรูของบอสประจำสัปดาห์");
  const team = orderedTeam(body.team, catalog);
  const characters = await ownedCharacters(userId, serviceKey);
  const owned = new Set(characters.map(row => row.character_id));
  for (const slot of team) if (!owned.has(slot.characterId)) throw new Error("คุณยังไม่มีเรนเจอร์ตัวนี้");
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const result = await rpc<any>("player_guild_raid_start", {
    p_user_id: userId,
    p_request_id: body.request_id,
    p_boss_id: boss.id,
    p_team: team.map(slot => ({ class_id: slot.classId, character_id: slot.characterId, row: slot.row, lane: slot.lane })),
    p_seed: seed,
  }, serviceKey);
  const gearByCharacter = await equippedGearSnapshot(userId, team, serviceKey);
  await persistGearSnapshot("player_guild_raid_battles", userId, result.battle_id, gearByCharacter, serviceKey);
  return {
    battle_id: result.battle_id,
    seed: Number(result.seed),
    boss_id: result.boss_id,
    cycle_id: result.cycle_id,
    daily_attempts: result.daily_attempts,
    daily_limit: result.daily_limit,
  };
}

async function finishGuildRaidBattle(userId: string, body: any, catalog: Catalog, serviceKey: string) {
  if (!uuid(body.battle_id)) throw new Error("รหัสการต่อสู้กิลเรดไม่ถูกต้อง");
  if (!Array.isArray(body.action_logs) || body.action_logs.length > MAX_GUILD_RAID_ACTIONS) throw new Error("ข้อมูลบันทึกการต่อสู้กิลเรดไม่ถูกต้อง");
  const rows = await rest<any[]>(
    "player_guild_raid_battles?select=battle_id,user_id,cycle_id,guild_id,boss_id,team,seed,gear_snapshot,created_at,expires_at,finished_at,result&battle_id=eq." + encodeURIComponent(body.battle_id) + "&user_id=eq." + encodeURIComponent(userId) + "&limit=1",
    serviceKey,
  );
  const challenge = rows[0];
  if (!challenge) throw new Error("ไม่พบคำขอกิลเรด");
  if (challenge.result) return { ...challenge.result, won: Boolean(challenge.result.won) };
  if (challenge.finished_at || Date.parse(challenge.expires_at) <= Date.now()) throw new Error("คำขอกิลเรดหมดอายุหรือถูกใช้แล้ว");
  const timedOut = body.timed_out === true;
  if (timedOut && Date.now() - Date.parse(challenge.created_at) < 180_000) throw new Error("ยังไม่ครบเวลาโจมตีบอส 3 นาที");

  const bossRows = await rest<Array<{ id: string; asset_variant_id: string }>>(
    "guild_boss_pool?select=id,asset_variant_id&id=eq." + encodeURIComponent(challenge.boss_id) + "&limit=1",
    serviceKey,
  );
  const boss = bossRows[0];
  if (!boss) throw new Error("ไม่พบข้อมูลบอสกิลเรด");
  const enemy = catalog.enemies.find(row => row.assetVariantId === boss.asset_variant_id);
  if (!enemy) throw new Error("ไม่พบข้อมูลศัตรูของบอสกิลเรด");
  const team = orderedTeam(challenge.team, catalog);
  const characters = await ownedCharacters(userId, serviceKey);
  const owned = new Set(characters.map(row => row.character_id));
  for (const slot of team) if (!owned.has(slot.characterId)) throw new Error("ข้อมูลการครอบครองเรนเจอร์เปลี่ยนแปลง");
  const skillResByAsset = await skillResistance([
    ...team.map(slot => catalog.classes.find(cls => cls.id === slot.classId)!.assetVariantId),
    enemy.assetVariantId,
  ]);
  const gearByCharacter = challenge.gear_snapshot && typeof challenge.gear_snapshot === "object"
    ? challenge.gear_snapshot as Record<string, any[]>
    : await equippedGearSnapshot(userId, team, serviceKey);
  const raidStage = {
    id: "guild-raid-" + boss.id,
    chapter: 1,
    order: 1,
    waves: [{ id: "guild-boss", enemies: [{ enemyId: enemy.id, slot: "front-0" }] }],
  };
  const engine = await loadReplayEngine();
  const raidEnemies = catalog.enemies.map(row => row.id === enemy.id ? { ...row, stats: { ...row.stats, hp: Number.MAX_SAFE_INTEGER } } : row);
  const replay = engine.simulateStageBattle({
    allowIncomplete: timedOut,
    stage: raidStage,
    enemies: raidEnemies as any,
    classes: catalog.classes as any,
    rules: catalog.rules as any,
    team,
    characters,
    actionLogs: body.action_logs as StageWaveActionLog[],
    seed: Number(challenge.seed),
    skillResByAsset,
    gearByCharacter,
  });
  // A party wipe still contributes the server-replayed damage dealt before defeat.
  // Only malformed/unverifiable replays are rejected; a legitimate loss consumes
  // the attempt and records its partial damage instead of discarding it as zero.
  const result = await rpc<any>("player_guild_raid_finish", {
    p_user_id: userId,
    p_battle_id: challenge.battle_id,
    p_damage: Math.max(0, Math.floor(replay.damageDealt)),
    p_battle_won: replay.winner === 0,
  }, serviceKey);
  return { ...result, won: replay.winner === 0, battle: replay };
}


async function gearSync(userId: string, serviceKey: string) {
  return await rpc<any>("player_gear_sync", { p_user_id: userId }, serviceKey);
}

async function equippedGearSnapshot(userId: string, team: StageTeamSlot[], serviceKey: string): Promise<Record<string, any[]>> {
  const snapshot = await gearSync(userId, serviceKey);
  const owned = new Set(team.map(slot => slot.characterId));
  const byUid = new Map<string, any>((snapshot.gear ?? []).map((item: any) => [String(item.uid), item]));
  const result: Record<string, any[]> = {};
  for (const row of snapshot.equipment ?? []) {
    if (!owned.has(row.character_id)) continue;
    const item = byUid.get(String(row.gear_uid));
    if (item) (result[row.character_id] ??= []).push(item);
  }
  return result;
}

async function persistGearSnapshot(table: "player_stage_battles" | "player_guild_raid_battles" | "player_tower_battles", userId: string, battleId: string, gearByCharacter: Record<string, any[]>, serviceKey: string): Promise<void> {
  await rest<any>(table + "?battle_id=eq." + encodeURIComponent(battleId) + "&user_id=eq." + encodeURIComponent(userId) + "&gear_snapshot=is.null", serviceKey, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ gear_snapshot: gearByCharacter }),
  });
}

async function gearSummon(userId: string, body: any, serviceKey: string) {
  if (!uuid(body.request_id)) throw new Error("รหัสคำขอสุ่มเกียร์ไม่ถูกต้อง");
  const count = Number(body.count);
  if (count !== 1 && count !== 10) throw new Error("จำนวนสุ่มเกียร์ไม่ถูกต้อง");
  const engine = await loadReplayEngine();
  if (!Array.isArray(engine.GEAR) || engine.GEAR.length !== 18 || typeof engine.rollLines !== "function") {
    throw new Error("ข้อมูลชุดเกียร์ฝั่งเซิร์ฟเวอร์ไม่ครบ");
  }
  const items = Array.from({ length: count }, () => {
    if (secureRandomInt(10_000) < 6_000) return { kind: "gold", amount: 20 };
    const template = engine.GEAR[secureRandomInt(engine.GEAR.length)];
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const lines = engine.rollLines(template, seed);
    return {
      kind: "gear",
      uid: crypto.randomUUID(),
      tpl: template.id,
      slot: template.slot,
      level: 0,
      subs: lines.subs,
      elem: lines.elem,
    };
  });
  return await rpc<any>("player_gear_summon", {
    p_user_id: userId,
    p_request_id: body.request_id,
    p_count: count,
    p_items: items,
  }, serviceKey);
}

async function gearEquip(userId: string, body: any, serviceKey: string) {
  if (typeof body.character_id !== "string" || !body.character_id || !uuid(body.gear_uid)) throw new Error("ข้อมูลสวมใส่เกียร์ไม่ถูกต้อง");
  return await rpc<any>("player_gear_equip", { p_user_id: userId, p_character_id: body.character_id, p_gear_uid: body.gear_uid }, serviceKey);
}
async function gearUnequip(userId: string, body: any, serviceKey: string) {
  if (typeof body.character_id !== "string" || !body.character_id || !["weapon", "armor", "acc"].includes(body.slot)) throw new Error("ข้อมูลถอดเกียร์ไม่ถูกต้อง");
  return await rpc<any>("player_gear_unequip", { p_user_id: userId, p_character_id: body.character_id, p_slot: body.slot }, serviceKey);
}
async function gearEnhance(userId: string, body: any, serviceKey: string) {
  if (!uuid(body.request_id) || !uuid(body.gear_uid)) throw new Error("ข้อมูลตีบวกเกียร์ไม่ถูกต้อง");
  return await rpc<any>("player_gear_enhance", { p_user_id: userId, p_request_id: body.request_id, p_gear_uid: body.gear_uid }, serviceKey);
}
async function heroExpUse(userId: string, body: any, serviceKey: string) {
  if (!uuid(body.request_id) || typeof body.character_id !== "string" || !body.character_id) throw new Error("ข้อมูลใช้ตำรา EXP ไม่ถูกต้อง");
  return await rpc<any>("player_gear_use_exp", { p_user_id: userId, p_request_id: body.request_id, p_character_id: body.character_id }, serviceKey);
}

async function redeemCode(userId: string, body: any, serviceKey: string) {
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9-]{4,32}$/.test(code)) throw new Error("รูปแบบโค้ดไม่ถูกต้อง");
  return await rpc<any>("player_redeem_code", { p_user_id: userId, p_code: code }, serviceKey);
}

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return fail(405, "method not allowed");
  let body: any = null;
  try {
    const textBody = await req.text();
    if (textBody.length > 512_000) return fail(413, "คำขอใหญ่เกินไป");
    body = JSON.parse(textBody);
    const user = await authenticate(req);
    const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
    if (body.action === "redeem_code") return json(200, await redeemCode(user.id, body, serviceKey));
    if (body.action === "pending") return json(200, await pendingBattleState(user.id, body, serviceKey));
    if (body.action === "daily_quests") return json(200, await rpc<any>("player_daily_quests", { p_user_id: user.id }, serviceKey));
    if (body.action === "daily_quest_claim") {
      if (typeof body.quest_id !== "string" || !["stage_clear", "character_summon", "gear_summon", "gear_enhance"].includes(body.quest_id)) {
        throw new Error("รหัสภารกิจรายวันไม่ถูกต้อง");
      }
      return json(200, await rpc<any>("player_daily_quest_claim", { p_user_id: user.id, p_quest_id: body.quest_id }, serviceKey));
    }
    if (body.action === "gear_sync") return json(200, await gearSync(user.id, serviceKey));
    if (body.action === "gear_summon") return json(200, await gearSummon(user.id, body, serviceKey));
    if (body.action === "gear_equip") return json(200, await gearEquip(user.id, body, serviceKey));
    if (body.action === "gear_unequip") return json(200, await gearUnequip(user.id, body, serviceKey));
    if (body.action === "gear_enhance") return json(200, await gearEnhance(user.id, body, serviceKey));
    if (body.action === "hero_exp_use") return json(200, await heroExpUse(user.id, body, serviceKey));
    const catalog = await getCatalog();
    if (body.action === "start") return json(200, await startBattle(user.id, body, catalog, serviceKey));
    if (body.action === "finish") return json(200, await finishBattle(user.id, body, catalog, serviceKey));
    if (body.action === "tower_sync") return json(200, await rpc<any>("player_tower_sync", { p_user_id: user.id }, serviceKey));
    if (body.action === "tower_start") return json(200, await startTowerBattle(user.id, body, catalog, serviceKey));
    if (body.action === "tower_finish") return json(200, await finishTowerBattle(user.id, body, catalog, serviceKey));
    if (body.action === "tower_fail" || body.action === "tower_cancel") {
      if (!uuid(body.battle_id)) return fail(400, "รหัสการต่อสู้หอคอยไม่ถูกต้อง");
      return json(200, await rpc<any>("player_tower_fail", { p_user_id: user.id, p_battle_id: body.battle_id }, serviceKey));
    }
    if (body.action === "raid_start") return json(200, await startGuildRaidBattle(user.id, body, catalog, serviceKey));
    if (body.action === "raid_finish") return json(200, await finishGuildRaidBattle(user.id, body, catalog, serviceKey));
    if (body.action === "raid_fail" || body.action === "raid_cancel") {
      if (!uuid(body.battle_id)) return fail(400, "รหัสการต่อสู้กิลเรดไม่ถูกต้อง");
      const result = await rpc<any>("player_guild_raid_fail", { p_user_id: user.id, p_battle_id: body.battle_id }, serviceKey);
      return json(200, result);
    }
    if (body.action === "cancel" || body.action === "fail") {
      if (!uuid(body.battle_id)) return fail(400, "รหัสการต่อสู้ไม่ถูกต้อง");
      const result = await rpc<any>("player_stage_fail", { p_user_id: user.id, p_battle_id: body.battle_id }, serviceKey);
      return json(200, result);
    }
    return fail(400, "ไม่รู้จักคำสั่ง");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Keep enough context to diagnose rejected result submissions without logging
    // player tokens, action payloads, or private account data.
    console.error("[player-stage-battle] request failed", {
      action: typeof body?.action === "string" ? body.action : "unknown",
      battleId: typeof body?.battle_id === "string" ? body.battle_id : null,
      message,
    });
    return fail(400, message);
  }
}

Deno.serve(handle);
