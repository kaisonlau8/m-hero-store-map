import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

import { buildMapDocument } from "../scripts/lib/build-map.mjs";
import { appendManualCityAdditions, regionFromExistingStores } from "../scripts/lib/manual-additions.mjs";
import { addGeographyRows, applyManualSpecs, composeManualSourceNote, loadManualAdditionSpecs } from "../scripts/lib/manual-specs.mjs";
import { readCoverageWorkbook } from "../scripts/lib/workbook.mjs";

const spec = JSON.parse(await fs.readFile(new URL("../data/source/manual-additions/2026-11-19-second-network-cities.json", import.meta.url), "utf8"));
const centers = JSON.parse(await fs.readFile(new URL("../data/geo/city-centers.json", import.meta.url), "utf8")).centers;
const workbook = await readCoverageWorkbook(new URL("../data/source/售后网点省市覆盖.xlsx", import.meta.url));

test("同省售后大区不唯一时留空，不编造", () => {
  const result = regionFromExistingStores([
    { province: "示例省", region: "华东区" },
    { province: "示例省", region: "华南区" },
  ], "示例省");
  assert.equal(result.region, "");
  assert.equal(result.status, "待核");
});

test("新增 15 条二网保留原 171，不覆盖已有大理店", () => {
  const base = workbook.stores.filter((store) => !store.recordId.startsWith("local-manual:"));
  assert.equal(base.length, 171);
  const originalIds = base.map((store) => store.recordId);
  const originalDali = base.find((store) => store.code === "MSFWWD021");
  const first = appendManualCityAdditions(base, workbook.geography, spec);
  const second = appendManualCityAdditions(first.stores, workbook.geography, spec);

  assert.deepEqual(first.errors, []);
  assert.equal(first.additions.length, 15);
  assert.equal(first.stores.length, 186);
  assert.equal(second.additions.length, 0);
  assert.equal(second.stores.length, 186);
  assert.deepEqual(first.stores.slice(0, 171).map((store) => store.recordId), originalIds);
  assert.equal(first.stores.filter((store) => store.network === "一网").length, 114);
  assert.equal(first.stores.filter((store) => store.network === "二网").length, 72);

  const daliRows = first.stores.filter((store) => store.city === "大理白族自治州");
  assert.equal(daliRows.length, 2);
  assert.equal(daliRows.find((store) => store.code === "MSFWWD021").name, originalDali.name);
  assert.equal(daliRows.find((store) => store.code === "MSFWWD021").district, originalDali.district);

  const expected = new Map([
    ["大理白族自治州", "猛士大理授权店"],
    ["锡林郭勒盟", "猛士锡林郭勒授权店"],
    ["嘉兴市", "猛士嘉兴授权店"],
    ["清远市", "猛士清远授权店"],
    ["绍兴市", "猛士绍兴授权店"],
    ["桂林市", "猛士桂林授权店"],
    ["保山市", "猛士保山授权店"],
    ["济宁市", "猛士济宁授权店"],
    ["德阳市", "猛士德阳授权店"],
    ["连云港市", "猛士连云港授权店"],
    ["临汾市", "猛士临汾授权店"],
    ["大庆市", "猛士大庆授权店"],
    ["运城市", "猛士运城授权店"],
    ["三门峡市", "猛士三门峡授权店"],
    ["济源市", "猛士济源授权店"],
  ]);
  for (const store of first.additions) {
    assert.equal(store.name, expected.get(store.city));
    assert.equal(store.district, "");
    assert.equal(store.code, "");
    assert.equal(store.recordId.startsWith("local-manual:20261119:"), true);
    assert.equal(store.recordId.includes("rec"), false);
    assert.equal(store.dataSource, "用户手工新增，未同步飞书");
    assert.equal(store.network, "二网");
    assert.ok(store.region, `${store.city} 应能由同省现有门店唯一确定售后大区`);
  }

  const built = buildMapDocument(first.stores, {
    centers,
    sourceMeta: { sourceTime: "2026-11-19T11:45:35+08:00", sourceLabel: "售后网点省市覆盖.xlsx" },
  });
  assert.deepEqual(built.errors, []);
  for (const store of built.document.stores.filter((item) => item.recordId.startsWith("local-manual:"))) {
    assert.deepEqual([store.lng, store.lat], centers[store.city]);
    assert.equal(store.coordinateLevel, "city-center");
  }
  assert.equal(JSON.stringify(built.document).includes("13390543021"), false);
  const nameCounts = new Map();
  for (const store of first.stores) nameCounts.set(store.name, (nameCounts.get(store.name) ?? 0) + 1);
  const duplicates = [...nameCounts.entries()].filter(([, count]) => count > 1);
  assert.deepEqual(duplicates, [["猛士授权店（行政区待核）", 2]]);
});

test("applyManualSpecs 连续两批共 30 条，都匀补省市行且不覆盖昌都原店", async () => {
  const specs = await loadManualAdditionSpecs(new URL("../data/source/manual-additions", import.meta.url));
  assert.deepEqual(specs.map((spec) => spec.id), ["20261119", "20261130"]);
  const base = workbook.stores.filter((store) => !store.recordId.startsWith("local-manual:"));
  const first = applyManualSpecs(base, workbook.geography.filter((row) => row.city !== "都匀市"), {
    sourceTime: "2026-11-19T11:45:35+08:00",
    sourceNote: "纠正时间 2026-11-19 11:45:35 UTC+08:00。只更新 3 条二网（MSFWWD098、MSFWWD129、MSFWWD128）。一网仍为 2026-11-19 10:59:42 UTC+08:00 的有售后视图，修订号 147，不是本次全表新读。",
  }, specs);
  const second = applyManualSpecs(first.stores, first.geography, first.sourceMeta, specs);

  assert.deepEqual(first.errors, []);
  assert.equal(first.additions.length, 30);
  assert.equal(first.stores.length, 201);
  assert.equal(second.additions.length, 0);
  assert.equal(second.stores.length, 201);
  assert.equal(first.stores.filter((store) => store.network === "一网").length, 114);
  assert.equal(first.stores.filter((store) => store.network === "二网").length, 87);
  assert.equal(first.geography.some((row) => row.city === "都匀市" && row.province === "贵州省" && row.level === "县级市"), true);
  assert.equal(first.sourceMeta.sourceNote.includes("两批共 30 条"), true);
  assert.equal(first.sourceMeta.sourceNote.includes("只更新 3 条二网"), true);

  const duyun = first.additions.find((store) => store.city === "都匀市");
  assert.equal(duyun.name, "猛士都匀授权店");
  assert.equal(duyun.region, "西南区");
  assert.equal(duyun.recordId, "local-manual:20261130:都匀市");

  const chaoyang = first.additions.find((store) => store.city === "朝阳市");
  assert.equal(chaoyang.province, "辽宁省");
  assert.equal(chaoyang.region, "华北区");
  assert.equal(chaoyang.name, "猛士朝阳授权店");

  const changdu = first.stores.filter((store) => store.city === "昌都市");
  assert.equal(changdu.length, 2);
  assert.equal(changdu.find((store) => store.code === "MSFWWD116").name, "猛士昌都贡觉授权店");
  assert.equal(changdu.find((store) => store.recordId === "local-manual:20261130:昌都市").name, "猛士昌都授权店");
});

test("手工备注替换旧的 15 条句，不丢纠正说明", () => {
  const note = composeManualSourceNote(
    "纠正时间 2026-11-19 11:45:35 UTC+08:00。只更新 3 条二网。15 条二网为用户手工新增，未同步飞书，无飞书 record_id 与门店编码。",
    [{ declaredAt: "2026-11-19", cities: [1, 2] }, { declaredAt: "2026-11-30", cities: [3] }],
  );
  assert.equal(note.includes("只更新 3 条二网"), true);
  assert.equal(note.includes("15 条二网为用户手工新增，未同步飞书"), false);
  assert.equal(note.includes("2026-11-19 与 2026-11-30 两批共 3 条二网为用户手工新增"), true);
});

test("全国省市补行不覆盖已有城市，缺字段则报错", () => {
  const existing = [{ province: "贵州省", city: "黔南布依族苗族自治州", customers: "26", level: "自治州" }];
  const added = addGeographyRows(existing, [
    { province: "贵州省", city: "都匀市", level: "县级市", customers: "" },
    { province: "贵州省", city: "都匀市", level: "县级市", customers: "不应覆盖" },
  ]);
  assert.deepEqual(added.errors, []);
  assert.equal(added.geography.length, 2);
  assert.equal(added.geography[1].customers, "");
  const conflict = addGeographyRows(existing, [{ province: "云南省", city: "黔南布依族苗族自治州", level: "自治州" }]);
  assert.equal(conflict.errors.length, 1);
  const missing = addGeographyRows(existing, [{ city: "都匀市" }]);
  assert.equal(missing.errors.length, 1);
});
