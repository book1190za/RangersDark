# Gameplay classes

此資料夾存放 RangerEpic 的角色職業與戰鬥定義；圖像與動畫只透過 `assetVariantId` 指向 `public/rangers/<id>`。

- `skill.source` 用來保留 LINE Rangers 原始技能代碼、名稱、敘述、冷卻時間、發動率與範圍。
- 只有能對照來源資料、且戰鬥引擎能正確執行全部效果的技能，才可設為啟用。
- 來源效果尚未支援時，必須保留原始資料並設 `skillEnabled: false`；不得用自創傷害、治療、護盾或被動技能代替。
- `normalSupport.effects` 不得用來補造第二招；只有存在可驗證的來源技能資料時才能實作。
- 不存在於來源資料的 Ultimate 不得新增。

`scripts/audit-gameplay-source-skills.mjs` ตรวจสอบรหัสสกิลกับแคตตาล็อกต้นฉบับทุกครั้งก่อน build.
