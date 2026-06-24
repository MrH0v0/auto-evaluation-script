# MyCOS 教评自动填写助手

一个用于 MyCOS 教学评价页面的 Tampermonkey 用户脚本。脚本会在用户已经登录并打开教评答题页后，按预设规则自动填写、提交，并继续处理下一课程或多教师课程的教师 tab。

> 非官方项目，与 MyCOS、麦可思、学校或教学质量管理平台无隶属关系。使用前请确认自动填写内容符合你本人的真实评价意愿。

## 功能

- 单选题默认优先识别选项文字“同意”，识别不到时回退到 `value="2"`。
- 可在页面浮窗里自定义目标文字、目标 value 和匹配优先级。
- 自动填写正向开放评价。
- 自动选择正向标签，优先选择“受益匪浅”。
- 自动提交当前评价。
- 自动进入下一课程。
- 支持多教师课程：逐个教师 tab 检查，未提交则填写提交，已提交则跳过。
- 页面右下角提供“开始自动教评”和“停止”按钮。

## 安装

### Tampermonkey

1. 在 Chrome 安装 Tampermonkey 扩展。
2. 打开 Tampermonkey 管理面板，选择“新建脚本”。
3. 删除默认模板。
4. 粘贴 `mycos-eval-autofill.user.js` 的全部内容。
5. 保存脚本。
6. 打开已登录的 MyCOS 教评答题页。
7. 点击右下角“MyCOS 教评助手”浮窗中的“开始自动教评”。

### 临时控制台运行

1. 打开已登录的 MyCOS 教评答题页。
2. 按 `F12` 打开 DevTools。
3. 进入 `Console`。
4. 粘贴 `mycos-eval-autofill.user.js` 的全部内容并回车。
5. 点击右下角浮窗中的“开始自动教评”。

如果 Chrome 阻止粘贴，请按控制台提示输入 `allow pasting` 后再粘贴。

## 配置

脚本顶部的 `CONFIG` 可以调整，页面右下角浮窗也可以临时覆盖目标文字和 value：

```js
const CONFIG = {
  targetOptionText: '同意',
  targetOptionValue: '2',
  textMatchFirst: true,
  fallbackOptionsPerQuestion: 5,
  comment: '课程内容充实，教师认真负责，讲解清晰，学习收获较大。',
  positiveTags: ['受益匪浅', '师生互动良好', '教学方法多样', '理论联系实际', '教书育人'],
  maxCourses: 80,
  waitMs: 700,
};
```

常见修改：

- `targetOptionText`: 目标选项文字，例如“同意”“非常同意”“一般”。
- `targetOptionValue`: 目标单选 value。当前页面里 `2` 对应“同意”。
- `textMatchFirst`: `true` 时优先按文字识别，失败后按 value 回退；`false` 时反过来。
- `fallbackOptionsPerQuestion`: 无法识别题目容器时，按每题几个选项兜底分组。
- `comment`: 开放评价文本。
- `positiveTags`: 标签优先级。
- `maxCourses`: 单次最多处理课程数。

## 开发检查

本项目没有构建步骤。语法检查：

```bash
npm run check
```

或直接运行：

```bash
node --check mycos-eval-autofill.user.js
```

## 发布前检查清单

- 确认脚本中没有账号、姓名、学校内部信息或截图路径。
- 确认 `README.md` 里的说明与当前脚本行为一致。
- 在测试账号或可回退场景中验证一次完整流程。
- 如果 MyCOS 页面结构变化，重新核对 radio、按钮、教师 tab 和标签选择器。
- 创建 GitHub 仓库后，提交 `README.md`、`LICENSE`、`.gitignore`、`package.json`、`CHANGELOG.md` 和 `mycos-eval-autofill.user.js`。

## 许可

MIT License。详见 [LICENSE](LICENSE)。
