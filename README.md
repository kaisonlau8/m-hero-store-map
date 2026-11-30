# 猛士售后服务网络地图

静态 GitHub Pages 页面。页面从 `assets/stores.json` 读取门店清单，用 `assets/china.geojson` 绘制中国地图，并在同一坐标投影上渲染一网、二网大头钉。

底图是为页面显示抽稀后的国界和省界，约保留原顶点的 25%，并保留各省名称。门店坐标仍是城市行政中心，不从这张底图反推。

## 本地预览

```bash
python3 -m http.server 4173
```

然后打开 `http://localhost:4173/`。

## 更新数据

地图只读 `assets/stores.json`。这份 JSON 由导入源 Excel 生成，三张表必须一起更新：

- `汇总`
- `全国省市`
- `门店明细`

导入可以读取本地私有快照 `data/source/snapshot/stores-for-map.json`，该目录不进入仓库。快照里如果把手机号写进店名，发布前会去掉号码尾注，业务店名和门店编码保留。已发布的 Excel / `assets/stores.json` 不含这批联系方式。快照来自飞书 Base 的两个视图，时间写在快照 `meta.source_time`：

- 一网：开业门店清单 / 有售后视图，不是该表全量
- 二网：二网信息

导入不会登录飞书，也不会改飞书记录。

```bash
npm install
npm test
node scripts/import-snapshot.mjs
node scripts/build-data.mjs
```

`import-snapshot.mjs` 用快照重写 Excel，并生成地图 JSON。`build-data.mjs` 只从 Excel 重建 JSON，用来确认两边一致。重复执行应得到同一份 JSON；快照时间取自源数据，不取运行时钟。

二网展示名按「猛士 + 市 + 区 + 授权店」生成，例如盐城市 / 亭湖区为「猛士盐城亭湖授权店」。省、市、区字段仍保留标准全称。原门店名称写入 `原门店名称` / `originalName`。一网继续使用原名。

区为空、区不是行政区，或区字段与市、省相同（如大连市 / 大连市）时，不编造区名。展示名降为「猛士授权店（行政区待核）」，并在 `data/source/import-report.json` 和地图 JSON 的 `anomalies` 中单列。全国省市表标为地级市、自治州、盟、地区或直辖县级、且区留空的城市保留城市本身，例如嘉兴市为「猛士嘉兴授权店」。相同展示名不合并，用 `record_id` 区分。`data/source/manual-additions/` 里按日期存放的城市清单是用户手工新增的二网，只写入地图和 Excel，不代表飞书已登记，也没有业务门店编码。导入和 `scripts/apply-manual-additions.mjs` 会按文件名顺序套用全部批次，已有 `local-manual:` 记录不会重复写入。都匀市是黔南州下辖县级市，原全国省市表没有这一行，2026-11-30 批次补入后展示名为「猛士都匀授权店」。

详细地址只有源里有真实地址才保留。二网快照里的「无」是缺失值，导入后为空，页面不显示。

点位使用 `data/geo/city-centers.json` 里的城市行政中心。同城门店只在页面上散开，避免大头钉重叠；这不是门店精确坐标。城市没有中心点时构建失败，不会猜一个坐标。

`npm test` 检查命名、导入诊断、发布后的计数、唯一记录和 Excel / JSON 一致性。

## GitHub Pages

新建仓库后，将本目录内文件作为仓库根目录提交。Pages 选择 `Deploy from a branch`，分支选 `main`，目录选 `/root` 即可。
