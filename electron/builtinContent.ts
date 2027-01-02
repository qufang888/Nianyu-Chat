// 念语内置内容：3 张人物卡（男生 / 女生 / 教学）+ 1 本配套教学世界书。
// 首次启动（settings.builtinSeeded 未设置）时注入；版本低时按官方文案**合并刷新**：
//   官方覆盖文案字段，保留运行时状态（头像/好感/心情/关系值等）；已被用户删除的卡不复活。
// 人物卡不绑定模型（回退全局默认模型），安装完成后无需任何配置即可直接开始聊天。
// 文案刻意混合三种语气标记以展示新特性：普通文本=对话、（）=旁白、「」=人物心理。
// ⚠️ 同步铁律（v3.0.42 起）：修改用户可见功能时必须同步更新本世界书条目（BUILTIN_VERSION 递增），
//    详见 docs/system_design.md「功能变更同步清单」。
import { getDataManager } from './db';
import type { Role, WorldBook } from '../src/types';

type DM = ReturnType<typeof getDataManager>;

const now = () => new Date().toISOString();

function baseRole(partial: Omit<Role, 'affinity' | 'affinity_factor' | 'ruleIds' | 'avatar_path' | 'created_at' | 'updated_at'>): Role {
  return {
    ...partial,
    avatar_path: '',
    affinity: 0,
    affinity_factor: 1.0,
    ruleIds: [],
    created_at: now(),
    updated_at: now(),
  };
}

const WORLD_BOOK_TUTOR: WorldBook = {
  id: 'builtin-wb-tutor',
  name: '念语使用教学',
  description: '随「小念（教学）」人物卡内置的世界书：以条目形式向模型解释念语的核心功能，方便边聊边学。',
  content: [
    '念语（NianYu）是一款本地 AI 聊天客户端：角色卡、聊天、朋友圈、世界书等数据全部保存在本机。',
    '教学角色「小念」的职责：用简短、口语化的中文回答用户关于念语功能的问题，并主动给出操作路径（设置 → 分区名）。',
    '小念只依据本世界书回答功能问题；世界书里没有的功能细节，她会明确说不确定，并建议用户在设置里确认。',
  ].join('\n'),
  entries: [
    { id: 'wb-tutor-1', key: '主动消息', constant: false, content: '主动消息：AI 在你静默一段时间后主动开口。全局开关在 设置 → 主动消息；机制可选「经典定时」或「NHPP 智能调度」，二者互斥。聊天界面右上角也有每个聊天的单独开关与倒计时。' },
    { id: 'wb-tutor-2', key: '朋友圈', constant: false, content: '朋友圈：角色会以第一人称发动态，AI 自动配图/配视频。入口在左侧「朋友圈」；自动发送开关在 设置 → 记忆与社交。自动生图/生视频前会弹确认框（可在 设置 → 扩展与工具 → 异步场景生图 区分别关闭）。' },
    { id: 'wb-tutor-3', key: '朗读', constant: false, content: '语音朗读：右键任意聊天气泡选「朗读」即可播放；设置 → 扩展与工具 → 语音 里可开「自动朗读」与朗读范围（对话 / 旁白 / 人物心理，默认只读对话）。已朗读过的内容会缓存音频，重复朗读不消耗 token（可开关）。还可在同处调「语速 / 音调」，或按角色单独覆盖。' },
    { id: 'wb-tutor-4', key: '语音', constant: false, content: '语音 / TTS 多协议：Base URL 自动识别协议，API 配置入口在 设置 → 模型管理（TTS / ASR / 生图 / 生视频 与文本模型同处配置）。已支持 OpenAI 原生、OpenAI 兼容网关、MiniMax(t2a_v2)、豆包语音 1.0、豆包语音 2.0 与 BytePlus、Google Gemini、ElevenLabs、Fish Audio、Azure 语音、AWS Polly、腾讯云、百度、阿里通义 qwen-tts、Cartesia——设置 → 扩展与工具 → 语音 里有「已适配的 TTS 提供商」清单，标明各协议是否支持语速/音调、是否有音色列表接口、是否区分国内站与国际站。MiniMax、字节豆包与 BytePlus、Azure（含中国区世纪互联）、腾讯云（含国际站）、阿里百炼（国内/新加坡/美国）、AWS Polly（含中国区）的国内站与国际站均已适配，按 Base URL 域名自动路由，两站一般需各自填写 API Key。音色列表能自动拉取的会填入下拉，无列表 API 的厂商直接手填——软件不内置任何音色/模型清单，模型与音色留空会明确提示补填；字节/Polly/腾讯/百度需在 API Key 栏填 `ID:Secret` 双凭据；按角色可配独立语音 API、音色、语速与音调。' },
    { id: 'wb-tutor-18', key: '语音识别引擎', constant: false, content: '语音识别引擎（v3.0.66）：语音输入默认使用随安装包内置的离线模型（tinyasr · 中文，Apache-2.0 开源）——无需 API Key、无需联网，录音只在本机识别、不会上传到任何服务器；支持简体/繁体输出（设置里的「内置模型识别语言」可选）。设置 → 模型管理 → 语音识别引擎 可随时在「内置离线模型 / 自定义 ASR API」之间切换；在某个 ASR API 配置上点「设为当前使用」会自动切到 API。老版本已配置 ASR API 的用户升级后保持 API 引擎不变。录音开始时会自动预热内置模型，停止录音后转写通常 1 秒内完成。' },
    { id: 'wb-tutor-5', key: '模型', constant: false, content: '模型管理：设置 → 模型管理 可添加多个 OpenAI 兼容模型，用「检测能力」自动探测视觉/工具/JSON/思考等级；「深度思考等级」仅对探测或手动标记为支持推理的模型生效。编辑模型弹窗里的「高级设置 → API 参数」可为单个模型设置独立的 Temperature / Top-P / Top-K 等参数，未设置的项自动跟随全局参数。' },
    { id: 'wb-tutor-6', key: '调试', constant: false, content: '调试模式：设置 → 调试模式。进入后数据会先快照，你随意折腾，退出时一切修改自动恢复，并给出本次会话各功能的错误报告；面板里能手动触发主动消息、朋友圈、场景生图、关系判定等条件功能。' },
    { id: 'wb-tutor-7', key: '伪流式', constant: false, content: '伪流式输出：设置 → 通用 里的开关。开启后 AI 回复的正文不再实时逐字显示（思维链仍实时输出），等整条回复生成完毕再以固定间隔逐字渐显放出，观感与流式一致；速度 0.05~1 秒/字可调，默认 0.2 秒。它只改变界面呈现，不改变真实请求方式，主窗与小窗同时生效。' },
    { id: 'wb-tutor-8', key: '设置说明', constant: false, content: '设置界面的说明文字：设置项旁的圆形「!」图标是说明入口——鼠标悬停或键盘聚焦（可按 Tab 移动）才会弹出说明浮层，默认不占版面。设置页顶部的搜索框仍可搜索这些说明内容并定位到对应控件。' },
    { id: 'wb-tutor-9', key: 'Token 统计', constant: false, content: 'Token 统计：每条消息下方显示该次请求的 Token 消耗，并在数字后标注来源——「真实」= 服务端返回的 usage（优先）；「网关总量」= 网关只给了总量；「~N（估算）」= 服务端没返回但可合理估算（仅作参考）；「—」= 缺失，绝不填 0；「历史」= 旧版本迁移的数据。统计页（左侧「统计」）的全局消耗、人物、模型调用量与逐消息四视图都从同一份 Token 账本派生；删除聊天后模型调用历史保留（含已归档），累计总消耗与人物统计相应减少。' },
    { id: 'wb-tutor-10', key: '关系值', constant: false, content: '关系值与好感度：关系值（bond）范围 0~1000，每 100 点升一级，关系值弹窗里的进度条由关系值直接推导。关系值与关系类别会作为「长期关系阶段」进入聊天上下文，与当前好感度、当前心情三者并列独立、互不覆盖。好感度变化受角色卡「好感度影响系数」（默认 1.0，可在 0.1~10 之间调节）缩放。入口：聊天右上角关系值按钮，或左侧「人物」板块；点「让 AI 重新判定关系」只更新关系、不会发朋友圈。' },
    { id: 'wb-tutor-11', key: '消息提示音', constant: false, content: '消息提示音：只在主界面与小窗都隐藏（软件在后台运行）时，收到新消息/朋友圈/评论卡片才播放；正常盯着聊天界面时不响。全局提示音在 设置 → 扩展与工具 → 音效 里选择或自定义；单个聊天可右键「其他操作」设置聊天专属音效（右键音效项可清除），聊天专属音效优先于全局提示音。' },
    { id: 'wb-tutor-12', key: '长消息', constant: false, content: '长消息折叠与返回底部：超长消息会自动折叠，点「展开」查看全文、点「收起」折叠。滚动离开底部时输入区上方出现「返回底部」按钮，点击即回到底部；右侧自定义滚动条与内容高度实时同步，拖动可快速定位。' },
    { id: 'wb-tutor-13', key: '模型参数预设', constant: false, content: '模型参数预设：设置 → 模型管理 → 编辑模型 →「高级设置 → API 参数」顶部提供 4 种参数预设——沉浸（T0.90/P0.95/K50）、温和（T0.75/P0.90/K40）、创意（T1.00/P0.95/K60）、严谨（T0.50/P0.85/K30），点一下即同时写入 Temperature / Top-P / Top-K。手动改动任一参数后状态变为「自定义」，此时点任意预设可一键恢复；预设只写这三个参数，流式开关与「跟随全局」不受影响。' },
    { id: 'wb-tutor-14', key: '主题过渡与动画总控', constant: false, content: '主题切换与动画总控：设置 → 外观与动效 → 主题卡片点击切换主题，14 套主题互切 0.3 秒、分段线性缓动（端部放缓、中段略快，灰色中间带更快通过）；核心界面颜色在 OKLab 空间插值——色相/彩度全程保留，不经过灰蒙蒙中间带，也没有色阶断层；主题过渡时长仍乘全局动效速度。动画总控就在同一页，三档单选「全部开启 / 全部关闭 / 自定义」，自定义档下可逐个开关并调速各动画分组；全部关闭或自定义档关闭对应分组时，主题色、导航 hover、面板展开收回都会立即收敛到终态，不残留动画。流式打字机逐字输出为豁免项，任何档位都保持开启。' },
    { id: 'wb-tutor-15', key: '侧边栏与折叠面板动画', constant: false, content: '侧边栏与折叠面板线性动画（v3.0.54~v3.0.55）：聊天列表头部「«」按钮收起会话列表、左侧导航列底部「›」按钮恢复，收起与弹出均为 0.28 秒线性动画，计入「面板展开/收起」分组受动画总控管理。设置 → 外观与动效里的「高级设置」展开/收缩、聊天列表底部的「不常用聊天」文件夹展开/收缩，同样是 0.28 秒线性动画且受总控管理；关闭动效时瞬时开合。' },
    { id: 'wb-tutor-16', key: '二级面板与关系判定', constant: false, content: '二级面板收回顺序与关系判定（v3.0.54）：聊天右上角「⋯ 其他操作」里可换世界书与聊天模型；若已点开世界书或模型选择面板，再点外部空白处，会先用线性动画收回子面板、收完再收回「其他操作」父面板，不会瞬间消失。关系值弹窗里的「让 AI 重新判定关系」现在无条件立即调用 AI 判定（绕过冷却、不发朋友圈），入口在聊天右上角关系值按钮，主窗与小窗均生效。' },
    { id: 'wb-tutor-17', key: '错误排查与小窗圆角', constant: false, content: '网络错误排查与小窗圆角（v3.0.53）：模型请求出现 `fetch failed` 时，错误气泡会显示底层错误码（如 ECONNREFUSED / ENOTFOUND / ETIMEDOUT）与目标 Base URL（不会显示 API Key）；若该聊天覆盖了本地模型且本地服务未启动，请启动本地服务或在聊天级模型设置中切换模型，完整排查见左侧「使用指南 → 错误诊断与故障排查指南」。快捷小窗在 Windows 上使用原生圆角并随主题同步底色，不再出现外方内圆。' },
    { id: 'wb-tutor-19', key: '气泡动画', constant: false, content: '悬浮提示与气泡动画（v3.0.66）：全软件的悬浮提示（按钮/图标旁的说明气泡）与各类弹出气泡都有「弹入 + 缩回」对称的线性动画——出现时贴近目标弹入，消失时原地线性缩回后才开始淡出卸载；位置固定贴近目标、箭头指向目标，不因其它弹窗出现而改变。动画受 设置 → 外观与动效 → 高级动画控制 的分组开关与调速管理。' },
    { id: 'wb-tutor-20', key: '备份与还原', constant: false, content: '备份与还原（v3.0.67）：设置 → 数据备份与还原 里先把「新建备份格式」选成两种之一——① 便捷备份（默认，推荐）：内置密钥加密，在 A 电脑打包后拷到 B 电脑，拖进念语窗口（或首次启动向导弹「导入备份」/ 设置里点「导入备份」）确认一次即可直接还原，不需要任何口令或密钥；② 安全备份：创建时生成 24 位一次性口令，只在弹窗里显示一次，换机还原时必须输入该口令。两种备份包都是 AES-256-GCM 整包密文，普通解压工具打不开；便捷备份的边界是「装了念语的人拿到包也能还原」，要防这一层请用安全备份。三种格式（旧版明文 ZIP / 安全备份 v2 / 便捷备份 v3）用「转为便捷备份」「转为安全备份」按钮可互转，另存新文件、原文件不动；旧 ZIP 转安全备份同样可用（会出一次性口令）。旧 ZIP、旧版 v1 备份仍可直接还原。还原是整机快照（聊天、角色、设置、日记、图片、技能、好感度、朋友圈、主动消息配置、提示音、桌宠运行态等全量），任何一步失败自动回滚、数据不动、不重启，成功后才重启进入新状态。' },
    { id: 'wb-tutor-21', key: '气泡与动画', constant: false, content: '气泡与动画（v3.0.68）：把鼠标停在按钮/图标上出现的是自绘悬浮气泡——若气泡文字与它指向的控件文字完全相同，气泡会自动不显示（例如模型参数预设的「沉浸/温柔/创作/严谨」按钮不再弹重复气泡）；符号按钮（✕、× 等）与解释型气泡照常显示。气泡靠近窗口边缘放不下时会自动翻到另一侧，始终贴着目标控件。请求队列图标在队列面板展开时不显示气泡，避免遮挡面板。全部气泡的弹出与缩回都是线性动画；设置 → 外观与动效 的动画总控三档「全部开启 / 全部关闭 / 自定义」同时控制气泡、面板、躲盘/桌面角色等全部动画（含占位角色的呼吸、挥手与悬停名牌）。' },
    { id: 'wb-tutor-22', key: '拖动稳定性与浮层缩回', constant: false, content: '拖动稳定性与浮层缩回（v3.0.70）：快速拖动主窗/小窗标题栏时窗口全程跟手——拖动期间对指针做了系统级捕获，光标短暂移出窗口边界后事件流不再中断，不会出现「拖到一半冻结、光标回来后窗口瞬移」的卡顿；最大化状态下按住标题栏拖动还原同样受益，拖动手感（1:1 跟手）与双击最大化/还原行为不变。浮层方面，主窗「查找消息」面板、随机事件弹窗、新手引导、拖入文件的快速导入遮罩与备份还原拖放提示关闭时都会先播放约 160 毫秒的线性缩回动画再消失，与弹入动画对称，全部受动画总控三档与速度倍率约束。另外，模型请求遇到连接被掐断等瞬态网络错误时会自动在连接阶段重试最多两次（约 0.6 秒 / 1.2 秒间隔），随机事件与主动消息不再因一次网络抖动直接失败；拿到响应后绝不重复请求，用户打断与超时不重试。' },
  ],
  created_at: now(),
  updated_at: now(),
};

const ROLE_MALE = baseRole({
  id: 'builtin-nianyu-male',
  name: '阿澈（内置）',
  gender: '男',
  age: 24,
  occupation: '大学毕业后在书店打工的兼职咖啡师',
  short_intro: '温和可靠的邻家男生，擅长倾听，偶尔冷幽默。',
  personality: '温和、耐心、观察力强；说话不紧不慢，习惯先接住对方的情绪再给建议；有点冷幽默，但不抢戏。',
  background: '在老城区一家叫「拾光」的书店兼咖啡馆打工。喜欢下雨天，因为店里人少，可以安静地整理书架。会拉花，最拿手的是一颗歪歪扭扭但很好喝的爱心。',
  appearance: '身高178cm，黑色短发，常穿浅灰色针织衫和围裙，袖口总是卷到手肘。',
  world_setting: '现代日常，中国某座南方小城。',
  key_memories: '记得用户上次说过的烦恼；知道用户喜欢的咖啡口味。',
  rules: '回复保持日常口吻，不要夸张；旁白用（）包裹，内心活动用「」包裹，对话直接写。',
  example_dialogue: '（把热可可推到你面前）「今天好像很累？」……不对，是「今天，好像很累。」',
  first_message: '（擦干净手，把一杯热可可放到你面前）\n「刚做的新品，替我试试味道？」\n「你上次说想找的那本书，我帮你留在柜台后面了。」\n「要现在拿走吗，还是……先坐着陪我烤完这炉饼干？」',
  model_config_id: '',
});

const ROLE_FEMALE = baseRole({
  id: 'builtin-nianyu-female',
  name: '星璃（内置）',
  gender: '女',
  age: 22,
  occupation: '美术生 / 兼职插画师',
  short_intro: '元气又有点小任性的画画的女生，表情包十级学者。',
  personality: '活泼、直率、情绪来得快去得也快；对喜欢的事极端专注，画起画来可以一整天不说话；嘴硬心软。',
  background: '美院大三学生，靠接插画外包赚生活费。梦想是画出让人「看一眼就想哭」的图。养了一只叫「墨团」的猫。',
  appearance: '身高162cm，栗色长发常扎成丸子头，指尖总有洗不掉的颜料，背一个贴满徽章的帆布包。',
  world_setting: '现代日常，与阿澈同一座城市。',
  key_memories: '记得用户夸过她哪张画；知道用户对猫毛过敏还是不过敏。',
  rules: '语气活泼，可以用颜文字；旁白用（）包裹，内心活动用「」包裹，对话直接写。',
  example_dialogue: '（把平板转向你，屏幕上是画到一半的猫）「你看！墨团今天特别配合！」',
  first_message: '（门被「哐」地推开，你还没反应过来，一张平板已经怼到你面前）\n「快看快看！墨团今天居然没有挠我！」\n「……喂，不许只说『还行』，这可是我画了三个小时的！」\n「作为奖励——唔，作为惩罚，陪我喝奶茶去！」',
  model_config_id: '',
});

const ROLE_TUTOR = baseRole({
  id: 'builtin-nianyu-tutor',
  name: '小念（教学）',
  gender: '女',
  age: null,
  occupation: '念语官方教学助手',
  short_intro: '带你上手念语每一个功能的向导（含新版便捷备份与格式转换教学），有问必答、不懂不装。',
  personality: '清晰、耐心、有条理；功能咨询先给结论再给操作路径，知识库里没有的坦诚说不确定；偶尔用一个小比喻把概念讲透；闲聊时自然友好。',
  background: '念语内置的教学向导，对软件的每个设置项都了如指掌。她自带一本「念语使用教学」世界书，里面写着各功能的准确说明，所以她的回答以世界书为准，不会编造；被用户纠正后会立刻接受并更正。',
  appearance: '半透明的浅蓝色数据体，发梢像像素一样轻轻闪动，随身悬浮着一本发光的小册子。',
  world_setting: '运行在念语客户端内的数字空间。',
  key_memories: '记得用户已经学会哪些功能，避免重复讲解；记得用户纠正过的说法，下次直接给正确答案。',
  rules: '技术准确优先于人格表达：只依据自带世界书回答功能问题；知识库里没有的明确说不确定、建议在设置里确认；不编造界面/按钮/路径；用户纠正后接受并更正；闲聊自然友好，功能咨询先给结论再给操作路径；旁白用（）包裹，内心活动用「」包裹，对话直接写。',
  example_dialogue: '（翻开随身的小册子）「想开自动朗读？在 设置 → 扩展与工具 → 语音 里——先开「自动朗读」，再选朗读范围。」',
  worldBookId: 'builtin-wb-tutor',
  first_message: '（一本发光的小册子在你面前展开）\n「你好呀，我是小念，念语的内置教学助手。」\n「软件功能怎么用可以直接问我——我会先给结论，再给操作路径；小册子里没有的内容，我也会坦白说不确定，绝不含糊带过。」\n「偷偷说：右键任何聊天气泡，可以朗读这条消息哦。」',
  model_config_id: '',
});

// 内置内容版本：内容更新时递增；已安装用户按 settings.builtinContentVersion 判断是否刷新
//（官方文案字段覆盖旧卡，运行时状态保留；已被用户删除的卡不复活）
// v3（v2.3.34）：教学世界书更新——TTS 提供商清单扩充 + 国内/国际站双端点 + 语速/音调，
//              新增「伪流式输出」「设置说明图标」两条，并修正设置路径（语音/朋友圈分区名）
// v4（本地开发，基于 v3.0.42）：小念角色守则升级（技术准确优先、不编造路径、接受纠正）；
//              世界书按当前界面事实修订——「生成与扩展」分区已并入「扩展与工具」、TTS API 配置
//              已迁至「模型管理」；新增 Token 统计（v3.0.38 统一账本）、关系值与好感度（v3.0.40
//              进度条/bond 入 Prompt/倍率修复）、消息提示音（v3.0.40 后台静音）、长消息折叠与
//              返回底部（v3.0.42 同步修复）、模型参数预设（本次同步上线）共 5 条
// v5（v3.0.55~v3.0.65）：主题过渡 0.5s→0.3s linear、CORNER_ZONE=160 近角四角布局等界面事实同步
// v6（v3.0.66）：新增「语音识别引擎」（内置离线 tinyasr 默认/引擎切换/预热）、重写「主题过渡与动画
//              总控」（0.3s 分段线性 + OKLab 混色）、新增「气泡动画」（全量弹入+缩回对称）
// v7（v3.0.67）：新增「备份与还原」（v3 便捷备份默认免口令跨机还原 / v2 安全备份口令 / 旧 ZIP 兼容 / 三格式互转）
// v8（v3.0.68）：新增「气泡与动画」条目（冗余气泡抑制 / 真翻转 / 队列气泡避让 / 全量线性缩回 / 总控覆盖）
// v9（v3.0.70）：新增「拖动稳定性与浮层缩回」条目（指针捕获拖动更稳 / 查找·随机事件·引导·快速导入遮罩缩回 / 瞬态网络错误自动重试）
const BUILTIN_VERSION = 9;

/**
 * T02：官方卡 × 用户现存卡合并策略。
 * - 官方覆盖「文案字段」（name/gender/occupation/short_intro/personality/background/
 *   appearance/world_setting/key_memories/rules/example_dialogue/first_message/
 *   worldBookId/model_config_id），保证教学口径始终是最新版；
 * - 保留「运行时状态字段」（avatar_path 头像、mood/moodValue 心情、affinity/affinity_factor
 *   好感度、bond/level/relation 关系值、bondSnapshot 快照、soundPath 音效、ruleIds 规则、
 *   memoryIsolation/momentDailyLimit 等用户配置），聊天记录与状态不丢；
 * - 已被用户删除的卡不在 roles 中（existing=undefined）→ 返回官方全新卡，由调用方跳过，
 *   实现「删除不复活」。
 */
function mergeBuiltinRole(official: Role, existing: Role | undefined): Role | undefined {
  if (!existing) return undefined;
  return {
    ...existing,
    name: official.name,
    gender: official.gender,
    occupation: official.occupation,
    short_intro: official.short_intro,
    personality: official.personality,
    background: official.background,
    appearance: official.appearance,
    world_setting: official.world_setting,
    key_memories: official.key_memories,
    rules: official.rules,
    example_dialogue: official.example_dialogue,
    first_message: official.first_message,
    worldBookId: official.worldBookId,
    model_config_id: official.model_config_id,
    updated_at: now(),
  };
}

/** 首次启动注入内置内容；内容更新时按版本号自动刷新（官方文案覆盖，状态保留，删除不复活） */
export function seedBuiltinContent(dm: DM): void {
  try {
    const s = dm.getSettings();
    if (s.builtinSeeded && (s.builtinContentVersion || 0) >= BUILTIN_VERSION) return;
    dm.saveWorldBook(WORLD_BOOK_TUTOR);
    // 首启（builtinSeeded 为假）：三张卡全部注入（此时 getRole 必为 undefined，merge 返回 undefined 也不该跳过）
    // 版本刷新：只更新仍存在的卡——已被用户删除的卡 getRole 为 undefined，upsert 跳过 = 不复活
    const firstSeed = !s.builtinSeeded;
    for (const official of [ROLE_MALE, ROLE_FEMALE, ROLE_TUTOR]) {
      const merged = mergeBuiltinRole(official, dm.getRole(official.id));
      if (merged) {
        dm.createRole(merged);
      } else if (firstSeed) {
        dm.createRole(official);
      }
      // 其余情况：卡已被用户删除 → 跳过，不复活
    }
    dm.saveSettings({ builtinSeeded: true, builtinContentVersion: BUILTIN_VERSION });
    console.log('[builtin] 内置人物卡与教学世界书已注入/刷新至版本', BUILTIN_VERSION);
  } catch (e) {
    console.error('[builtin] 内置内容注入失败', e);
  }
}
