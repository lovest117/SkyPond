# 半亩方塘 Android 1.3.5（versionCode 23）更新说明

> 范围：**仅 Android 端落花满载手感修正**；Windows / 网页保持 **1.3.9**（代码与正式资源未改，图标继续使用 v140；v141 候选不采用）。  
> Android 版本：`1.3.4 / versionCode 22` → **`1.3.5 / versionCode 23`**；包名保持 **`panda.skypond.app`**。  
> 发布方式：Android 单端发布 tag **`v1.3.9-android.1.3.5`**；同一 Release 中 Windows / 网页资产仍为 **1.3.9**，Android 资产为 **1.3.5**。

## 一、问题核对（修复前）

- 安卓落花预算：单次默认 **3–4 片**，活跃上限 **12 片**，水纹上限 18，生命周期 4.6–7.2 秒。
- 满额逻辑：`want = min(want, max - sprinkle.length)`；活跃数达到 12 后 `want = 0`，直接 `return`（`count: 0, capped: true`）。
- 结果：正常点击约 4 次后活跃花瓣已满 12，后续点击不再产生任何新花瓣，也没有落水反馈，形成「继续点击完全无反应」的死手感。

## 二、修复内容（仅 Android 分支）

1. **保留硬上限并适度提高活跃总数**
   - 安卓活跃上限由 **12 → 16 片**（正常约 4–5 次点击后进入循环回收）；单次仍默认 **3–4 片**；生命周期保持 **4.6–7.2 秒**，安卓水纹上限保持 **18**，落水记录有界（≤48 条）。
   - 桌面端预算完全不动：3–6 片 / 24 片 / 36 水纹 / 6.4–9.8 秒，满额仍按原逻辑直接封顶，不照搬安卓回收。
2. **满额不再直接 return：按最旧整组回收后原位生成新花瓣**
   - 每次点击给花瓣打上批次号 `batch`；当 `活跃数 + 本次片数 > 16` 时，循环移除**最早的一整批花瓣**，直到能容纳本次新批次。
   - 随后在本次触点附近原位生成 3–4 片新花瓣，仍完整经过「极短下落渐显 → 触水小椭圆水纹/水光 → 轻微下沉回弹 → 贴水轻漂 → 末段淡出」流程，并继续触发附近鱼轻靠近反馈。
   - 壁纸服务原有 **350ms** 点击次数节流保持不变；页面内快速连点由 16 片硬上限与整组回收约束，不无限增长、不残留。
3. **诊断字段**
   - `scene.lastSprinkle` 增加 `batch`、`max`、`evicted`、`evictedBatches`，供测试与验收日志使用；原有字段保持。

## 三、版本与发布规则

- `version.json`：Android `versionName 1.3.5`，`versionCode 23`，`package: panda.skypond.app`；根版本与 Windows/Web 保持 `1.3.9`。
- Android 单端发布使用 tag **`v1.3.9-android.1.3.5`**（格式 `v<根版本>-android.<安卓版本名>`）；CI 构建产物为 `SkyPond-1.3.9-Windows.zip`、`SkyPond-1.3.9-Web.zip`、`SkyPond-1.3.5-Android.apk` 与对应 `SHA256SUMS.txt`。
- 同步新增/更新本说明 `docs/release-notes-1.3.5-android.md`、`docs/maintenance.md` 与 `docs/android-adversarial-review.md`。
- 正式 CI APK 使用 CI 临时签名，与本地独立测试签名包（`CN=SkyPond`）不同；若手机已装本地测试包，安装正式包前需卸载旧测试包，应用数据不自动迁移。

## 四、自动测试

- 新增 `tests/v135-android-petals.test.cjs`（3 项）：
  1. 连续 16 次不同坐标点击均生成 3–4 片新花瓣；活跃数从不超 16；满额时每次均回收最旧整组，且仅回收比保留批次更早的旧组；新花瓣均在本次点击点附近。
  2. 第 8 次点击（已触发回收）后让全部活跃花瓣触水：落水记录数、`curious` 调用数与活跃花瓣数一致，鱼有轻靠近目标，局部小椭圆水纹 > 0 且 ≤18，仍不走触点大涟漪；生命周期结束后花瓣、水纹清空，落水记录 ≤48。
  3. 桌面端仍为 24 上限、满额直接封顶不替换，确认不照搬安卓逻辑。
- 更新 `tests/v139-android-interact.test.cjs`（安卓上限 12→16）与版本断言。
- 全量测试：**229/229 通过**；版本校验：`1.3.9（Android 1.3.5/23 · panda.skypond.app，Windows 1.3.9.0）`。

## 五、本地构建与模拟器冒烟（正式 CI 前）

- 本地测试包：`SkyPond-1.3.5-Android.apk`（4,905,874 字节，独立测试签名，非正式 Release 资产；仅用于预验证，正式包由 CI 重新构建签名）。
- Android 14 模拟器（LDPlayer，API 34，1080×1920，480dpi）：
  - 连续 10 次、20 次不同坐标点击后立即截图，均仍有可见新花瓣，不再出现旧版点击 4 次后无反应；静置约 9 秒后全部消散无残留。
  - 20 次快速点击压力：`gfxinfo` 550 帧、Janky 1（0.18%）、50th 18ms / 90th 19ms / 99th 24ms、Slow UI thread 0；TOTAL PSS 64,567 KB；logcat 无 `FATAL EXCEPTION` / `AndroidRuntime` / `Uncaught`。
  - 证据目录：`docs/mockups/v135-android-emulator/`（本地证据，不随发布包提交）。
- 说明：本地预验证不替代真机验收；真机由用户自行安装确认。旧包 `com.skypond.koipond` 数据未触碰。

## 六、正式发布与分发

- 正式包由 GitHub Actions `release.yml` 在 tag `v1.3.9-android.1.3.5` 上构建；Release 资产与 `SHA256SUMS.txt` 的最终哈希以 GitHub Release 为准。
- 百度网盘：`/Business/SkyPond · 半亩方塘 · 桌面锦鲤互动壁纸/v1.3.9`；夸克网盘：`/藏品/半亩方塘锦鲤互动壁纸`。两个文件夹保留 1.3.9 Windows / Web 包，Android 包替换为正式 1.3.5，旧 `SkyPond-1.3.4-Android.apk` 清理，既有分享链接与提取码不变。
- 发布仅涉及 Android 落花修复；Windows live `D:\Apps\SkyPond` 保持 1.3.9 不动。