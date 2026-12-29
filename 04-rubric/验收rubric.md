# 验收 rubric：悬浮茶具星环展台

每项均为可判定「是 / 否」的条件；定量项给出判定方法与实测入口（`cd 03-reference && node test.js`，预期最后打印 `ALL TESTS PASSED`）。

## 视觉

- [ ] 打开 `03-reference/index.html` 即见星环展台上的茶壶与三只茶杯，深色星空背景、金色星环完整可见。（是/否）
- [ ] 拖拽旋转时壶身高光与茶杯明暗随角度连续变化，无跳变、无闪烁。（是/否；定量佐证：test.js「lighting continuous」maxJump < 0.01）
- [ ] 茶杯转到壶后时被壶身遮挡、转到壶前时遮挡壶身下部，前后顺序正确。（是/否；定量佐证：test.js「depth ordering front > back」）
- [ ] 三种釉色（青瓷/星夜/窑变红）切换后壶身、壶盖、茶杯配色同步变化，结构与视角不变。（是/否）

## 功能

- [ ] 鼠标/触屏拖拽可旋转（yaw 任意角度、pitch 限位不翻转），滚轮缩放有上下限。（是/否；定量佐证：test.js「pitch clamp」「zoom clamp」）
- [ ] 爆炸分解滑杆与「分解 / 复原」按钮均可使壶盖、滤网层、壶身分离并显示三层标注，复原平滑。（是/否）
- [ ] 五个金色热点随旋转与分解跟随对应部位；点击热点或侧栏按钮显示对应材质说明。（是/否）
- [ ] 自动旋转可暂停/恢复；「重置视角」恢复初始角度、缩放与未分解状态。（是/否）
- [ ] 375px 宽度下无横向滚动，控件可点、画布可拖。（是/否）

## 定量

- [ ] 投影 360° 回位误差 < 2px。（是/否；test.js「360deg projection error < 2px」）
- [ ] 分解进度 0 / 0.5 / 1 三档，滤网-壶身与壶盖-滤网层间距均单调递增。（是/否；test.js 两项「gap monotonic」）
- [ ] 非轴线热点随 yaw 变化位移 > 1px、轴线上的壶盖钮随 yaw 保持稳定且随 pitch 移动，坐标均有限；分解到 1 时壶盖热点上移：固定测试视图（scale=150、无 fit）> 50px（实测 195.4px），且实际适配视图 800×560 > 25px（实测 32.2px）、351×347 > 18px（实测 23.7px），两口径不得混用。（是/否；test.js「lid hotspot rises (fixed view)」「lid rise fitted view」）
- [ ] 热点拾取：点击最近热点 26px 内命中该热点，远处点击不误触发。（是/否；test.js「pick nearest/misses」）
- [ ] `node test.js` 全部通过并打印 `ALL TESTS PASSED`，退出码 0。（是/否）
- [ ] 旋转 0/90/180/270/360° 时绘制的壶嘴、壶把与各自热点始终位于壶身中心同侧（180° 时壶嘴与其热点在左侧、壶把与其热点在右侧）。（是/否；test.js「spout+handle follow hotspot」五项）
- [ ] 完全分解时壶盖、滤网层、壶身与五个热点完整落在画布内（800×560 与 375px 手机布局均验），且相邻层屏幕间距 > 30px 可辨识。（是/否；test.js「exploded scene in canvas / layers distinguishable」）
- [ ] 完全分解且 zoom≤1 时，星环椭圆、茶杯（最坏 yaw）、层标注与热点脉冲在 pitch 极值（-0.55 / 0.75）与多尺寸下均完整入画；滚轮缩小画面 visibly 变小（有效比例随 zoom 等比变化）。（是/否；test.js「exploded bounds in canvas」「ring+cup bottoms」「zoom-out shrinks」）
- [ ] 五个热点始终贴在所属部件上（距部件中心 < 0.25×scale，点击滤网中心命中滤网热点）；热点重叠时错位显示且最小间距 ≥ 28px。（是/否；test.js「hotspots bound to part centres」「clicking filter centre」「hotspot declutter」）
- [ ] 壶嘴/壶把接近正侧面平滑淡出、背向时不透壶身；壶把过 90° 连续收缩无翻转跳变（0.05° 步进跳变 < 1px）。（是/否；test.js「side alpha」「spout depth order」「handle continuous」）
- [ ] 三层标注不被茶杯遮挡、不出画布；双指触控第二指不能劫持旋转，pointercancel 后不触发点击。（是/否；test.js「label clamp」「pointer tracker」+ 页面实测）

## 来源、授权与不重复

- [ ] 仓库含 MIT `LICENSE`，README 与设计说明声明授权覆盖 AI 模型训练与评测并允许改写；无第三方素材、真实数据、凭证或隐私。（是/否）
- [ ] 不重复核查：以「选题名 / 核心机制 / 素材来源」三栏与作者其他交付比对——本单为茶具产品展示 + 三层爆炸分解 + 原创虚构参数，与金融理财定投网站、节奏音游任一栏均不相同。（是/否）
