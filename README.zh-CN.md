# Test Footprint

```sh
git clone https://github.com/Iristar16/test-footprint.git
cd test-footprint
node examples/demo.js
```

```text
Tests: 3 passed.
Test Footprint: complete | command exit 0 | 3 unexpected changes
CHECK deleted  watch-1 / keep.txt
CHECK modified watch-1 / settings.json
CHECK added    watch-1 / test-backup.txt
```

测试通过，但留下了三处意外变化。无需账号、API Key 或安装依赖。

查看一条测试命令在指定目录里留下了什么。

[English](README.md)

测试通过，也可能把测试数据写进真实的应用配置或数据目录。Test Footprint 对你明确选择的路径做运行前后快照，执行命令，再报告保留下来的文件系统变化。可以在终端、编程 Agent 或 CI 中使用。

它只负责观察：不会隔离命令、阻止写入、恢复文件，也不能证明某个变化一定由测试进程造成。

## 先运行隔离示例

需要 **Node.js 22 或更新版本**。没有运行时依赖，不需要构建或安装包。在本项目目录运行：

```sh
npm run demo
```

示例仅在本项目的 `.tmp/` 中创建合成测试数据，不使用真实应用配置目录，也不修改主目录相关环境变量。也可以直接运行：

```sh
node examples/demo.js
```

## 检查一条命令

选择测试运行期间应保持不变的目录。相对路径以当前工作目录为基准。

```sh
node bin/test-footprint.js --watch ./app-state -- node --test
```

被观察的根目录可以尚不存在，因此可以发现整个目录被新建的情况。子命令继承当前工作目录、环境变量和正常权限；工具不会改写 `HOME`、`USERPROFILE` 或应用配置。

观察多个目录，或生成便于 Agent 和 CI 使用的报告：

```sh
node bin/test-footprint.js --watch ./app-state --watch ./test-state --format json -- node --test
node bin/test-footprint.js --watch ./app-state --format markdown -- node --test
```

报告写入 stdout，子命令的 stdout 与 stderr 都转发到 stderr，避免污染 JSON 输出。**子命令日志不会脱敏，可能包含秘密信息**，分享前需要单独检查。

文本和 Markdown 最多展示 100 条变化，超出时会说明省略数量。使用 `--format json` 获取完整列表。

### 允许预期变化

```sh
node bin/test-footprint.js --watch ./app-state --allow cache -- node --test
```

`--allow cache` 匹配 `cache` 本身及其后代，例如 `cache/index.json`，不匹配 `cache-old`。可以重复指定 `--allow`。参数是相对路径，不支持 glob 通配符；同一个允许项会应用到所有观察目录。允许的变化仍然出现在报告中，但不会触发退出码 2。

### Windows 命令

`--` 后面是可执行程序及参数，工具以 `shell: false` 启动，不解释管道、重定向或 `&&`。直接使用 `node --test` 最容易跨平台运行。

Windows 的 `npm.cmd` 需要命令解释器。如果子命令需要运行 npm 脚本，显式指定：

```powershell
node bin/test-footprint.js --watch ./app-state -- cmd.exe /d /s /c npm test
```

这里是你主动选择执行 `cmd.exe`，工具不会自动添加 shell。只传入你确实打算执行的命令字符串。在自己的终端直接运行 `npm test` 或 `npm run demo`，与把它作为本工具的子命令是两回事。

## 参数与退出码

```text
node bin/test-footprint.js --watch PATH [--watch PATH ...]
  [--format text|json|markdown] [--allow RELATIVE_PATH ...]
  -- EXECUTABLE [ARGUMENTS ...]
```

至少指定一个 `--watch`，默认格式为 `text`。

| 退出码 | 含义 |
| --- | --- |
| `0` | 观察完整，子命令成功，没有未获允许的变化。 |
| `1` | 观察完整，但子命令失败；仍然报告变化。 |
| `2` | 观察完整，子命令成功，但发现未获允许的变化。 |
| `3` | 参数错误、子命令无法启动，或观察不完整，包括扫描失败。 |

观察不完整的优先级高于子命令失败，子命令失败的优先级高于发现变化。基线扫描失败时不会执行子命令。成功报告中仍可能包含已允许的变化。

## 比较内容与边界

文件通过大小和内容 SHA-256 比较；目录比较存在性和类型，包括空目录；符号链接比较链接标识，不遍历目标。

观察根目录自身如果是符号链接，只观察该链接。若观察路径的祖先目录含符号链接，工具会拒绝扫描，需要改用真实路径。例如 macOS 上 `/tmp` 通常链接到 `/private/tmp`，此时应使用真实目录路径。Node.js 识别为符号链接的目录链接也适用这项规则。

报告用 `watch-1` 等标签与相对路径标识变化，根目录自身表示为 `.`。不输出观察根目录的绝对路径、文件内容、哈希、链接目标或命令参数。文件名仍可能包含私人信息，分享前应检查。哈希只用于比较，不代表真实性证明。

默认每个根目录的每次快照最多扫描 **10,000 个条目、256 MiB 文件数据**。无法读取或超过限制会被报告为观察不完整，不会静默跳过；可以改选更小的观察范围。

- 只扫描明确选择的目录，不自动扫描用户主目录。
- 运行中产生、结束前恢复的临时变化可能被遗漏；扫描不是原子的文件系统快照。
- 同期其他进程也可能改变目录，报告不能证明因果关系。
- 最终扫描在直接子进程退出后开始。脱离的后代进程不会被自动终止，仍可能在扫描后继续写入。
- 仅权限、所有者或时间戳发生变化不在比较范围内。
- 没有发现变化，不代表测试正确、安全或已隔离。
- 工具本身不发起网络请求，子命令仍具有其正常网络与文件访问权限。

需要阻止写入时，应使用适当的沙箱或测试隔离方案；备份与回滚应交给相应工具。

## 开发与来源

```sh
npm test
npm run demo
```

测试使用本项目 `.tmp/` 内的真实文件系统与子进程样例。[CI 配置](.github/workflows/ci.yml) 覆盖 Windows、Linux、macOS 的 Node.js 22 与 24；存在配置并不代表托管 CI 已经运行通过。

本项目参考了两个具体问题：[测试通过却写入真实 NAS](https://github.com/anthropics/claude-code/issues/60835)、[gstack 测试在真实用户目录遗留文件夹](https://github.com/garrytan/gstack/issues/3162)。

已有相近工具：[Agent Footprint](https://github.com/Amossse/agent-footprint) 同样提供命令前后快照；[pyfakefs](https://github.com/pytest-dev/pyfakefs) 为 Python 测试提供模拟文件系统。本项目专注于明确指定路径、无运行时依赖的小型测试副作用检查，不宣称首创或全面防护。详见[调研记录](docs/research.md)、[贡献说明](CONTRIBUTING.md)与[安全说明](SECURITY.md)。

本项目原创内容采用 [MIT + NO ANTHROPIC License（MITNA-1.0）](LICENSE)，属于源码可见许可，并非 OSI 认可的开源许可证。此前已依据 [MIT 许可证](https://github.com/Iristar16/test-footprint/blob/29b592ed9508569f72e3328cd2ab05275bcb21fa/LICENSE) 授予的权利不受影响。
