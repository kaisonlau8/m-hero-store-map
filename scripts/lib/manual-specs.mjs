import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { appendManualCityAdditions, MANUAL_ID_PREFIX } from "./manual-additions.mjs";

const MANUAL_NOTE_RE = /(?:\d{4}-\d{2}-\d{2}(?: 与 \d{4}-\d{2}-\d{2})* 两批共 \d+ 条二网为用户手工新增，只进入地图和 Excel，未同步飞书，无飞书 record_id 与门店编码。)|(?:\d+ 条二网为用户手工新增，未同步飞书，无飞书 record_id 与门店编码。)/g;

export async function loadManualAdditionSpecs(dir) {
  const dirUrl = dir instanceof URL ? new URL(dir.href) : pathToFileURL(String(dir));
  if (!dirUrl.pathname.endsWith("/")) dirUrl.pathname += "/";
  const names = (await fs.readdir(dirUrl)).filter((name) => name.endsWith(".json")).sort();
  const specs = [];
  for (const name of names) {
    const spec = JSON.parse(await fs.readFile(new URL(name, dirUrl), "utf8"));
    specs.push({ fileName: name, ...spec });
  }
  return specs;
}

export function addGeographyRows(geography, rows) {
  const next = [...geography];
  const errors = [];

  for (const row of rows ?? []) {
    const province = String(row.province ?? "").trim();
    const city = String(row.city ?? "").trim();
    const level = String(row.level ?? "").trim();
    if (!province || !city || !level) {
      errors.push(`全国省市补行缺少省份、城市或层级：${JSON.stringify(row)}`);
      continue;
    }
    const sameCity = next.filter((item) => item.city === city);
    const samePlace = sameCity.find((item) => item.province === province);
    if (samePlace) continue;
    if (sameCity.length) {
      errors.push(`全国省市里 ${city} 已有不同省份的行，未编造`);
      continue;
    }
    next.push({
      province,
      city,
      customers: String(row.customers ?? "").trim(),
      level,
    });
  }

  return { geography: next, errors };
}

export function composeManualSourceNote(sourceNote, specs) {
  const dates = [...new Set(specs.map((spec) => spec.declaredAt).filter(Boolean))];
  const count = specs.reduce((sum, spec) => sum + (spec.cities?.length ?? 0), 0);
  const note = dates.length > 1
    ? `${dates.join(" 与 ")} 两批共 ${count} 条二网为用户手工新增，只进入地图和 Excel，未同步飞书，无飞书 record_id 与门店编码。`
    : `${count} 条二网为用户手工新增，未同步飞书，无飞书 record_id 与门店编码。`;
  const cleaned = String(sourceNote ?? "").replace(MANUAL_NOTE_RE, "").trim();
  if (!cleaned) return note;
  return `${cleaned}${cleaned.endsWith("。") ? "" : "。"}${note}`;
}

export function applyManualSpecs(stores, geography, sourceMeta, specs) {
  let nextGeography = geography;
  let nextStores = stores.map((store) => ({
    ...store,
    dataSource: store.dataSource || (String(store.recordId).startsWith(MANUAL_ID_PREFIX) ? "" : "飞书快照"),
  }));
  const additions = [];
  const errors = [];
  const notes = [];

  for (const spec of specs) {
    const geo = addGeographyRows(nextGeography, spec.geographyAdditions ?? []);
    errors.push(...geo.errors);
    nextGeography = geo.geography;
    const applied = appendManualCityAdditions(nextStores, nextGeography, spec);
    errors.push(...applied.errors);
    notes.push(...applied.notes);
    nextStores = applied.stores;
    additions.push(...applied.additions);
  }

  return {
    stores: nextStores,
    geography: nextGeography,
    additions,
    errors,
    notes,
    sourceMeta: {
      ...sourceMeta,
      sourceNote: composeManualSourceNote(sourceMeta.sourceNote, specs),
    },
  };
}

export function applyManualSpec(stores, geography, sourceMeta, spec) {
  return applyManualSpecs(stores, geography, sourceMeta, [spec]);
}
