import * as THREE from '../lib/pet/three.module.js';
import { TAU, FONT_KAI, rand, pick } from './courtyard-tex.js';
import { createVortexPortalMaterial, createWaterSurfaceMaterial, addStyledMesh } from './courtyard-shaders.js';
import { PALETTE, frameAt, lerpVal, buildSubGroup, scaleLightness } from './courtyard-geom.js';

export const FRIEND_LINKS = [
  {
    key: 'xvsf',
    name: 'xvsf',
    desc: '专注于漏洞研究与代码审计的安全技术博客',
    url: 'https://xvshifu.github.io/xvsf/',
    avatar: '/img/pet-courtyard/friends/xvsf.webp',
    accent: '#4cf0ff',
    accentHex: 0x4cf0ff,
    pos: [5.32, 0, -10.85],
    ry: 1.05
  },
  {
    key: 'zhz0177',
    name: 'Piggy Sprint',
    desc: '默默学习的网安小猪 · 技术沉淀与随笔',
    url: 'https://zhz0177.github.io/',
    avatar: '/img/pet-courtyard/friends/zhz0177.webp',
    accent: '#ff90c8',
    accentHex: 0xff90c8,
    pos: [5.32, 0, -7.55],
    ry: 2.08
  },
  {
    key: 'bxhhf',
    name: 'bxhhf',
    desc: 'bxhhf 的个人博客 · 探索安全与编程之美',
    url: 'https://bxhhf.github.io/',
    avatar: '/img/pet-courtyard/friends/bxhhf.webp',
    accent: '#ffd068',
    accentHex: 0xffd068,
    pos: [7.0, 0, -6.12],
    ry: Math.PI
  },
  {
    key: 'huangdi',
    name: "huangdi's blog",
    desc: '安全研究与技术记录 · 持续精进',
    url: 'https://huang-d1.github.io/',
    avatar: '/img/pet-courtyard/friends/huangdi.webp',
    accent: '#78f5a8',
    accentHex: 0x78f5a8,
    pos: [8.68, 0, -7.55],
    ry: -2.08
  },
  {
    key: 'curlysean',
    name: 'CurlySean',
    desc: '漏洞研究、代码审计与攻防实践细节推演',
    url: 'https://curlysean.github.io/',
    avatar: '/img/pet-courtyard/friends/curlysean.webp',
    accent: '#a985ff',
    accentHex: 0xa985ff,
    pos: [8.68, 0, -10.85],
    ry: -1.05
  }
];

export const INTERACTIVE_BOOKS = [
  {
    id: 'book-cc1',
    title: '《Java安全·CC链秘录》',
    shortTitle: 'CC链秘录',
    tag: 'JAVA 安全',
    seal: '链环秘录',
    location: '正厅北藏书架',
    color: 0x24467a,
    accent: '#5ceeff',
    pos: [-5.00, 1.193, -12.425],
    ry: 0,
    pullDir: [0, .06, .42],
    approach: [-5.00, .44, -11.35],
    link: '/categories/CC%E9%93%BE/',
    linkLabel: '去博客看 CC链 系列 ↗',
    pages: [
      {
        chapter: '卷一 · 入口与连廊',
        body: '「反序列化之妙，不在入口而在链环。」\n\n从 AnnotationInvocationHandler 触发 TransformedMap，再到 LazyMap + ChainedTransformer 串联 Runtime.getRuntime().exec()，每一环都像江南园林里的连廊曲径——看似风平浪静，实则暗藏机锋。'
      },
      {
        chapter: '卷二 · CC1 至 CC6 演进',
        body: '【雨夜批注】\n1. CC1 在 JDK 8u71 后改写了 readObject，不再直接调用 setValue，遂衍生出 CC6（HashMap + TiedMapEntry）通用解法。\n2. 读源码时沏一壶乌龙，跟着调用栈一步步下断点，比死记 Payload 痛快得多。'
      },
      {
        chapter: '卷三 · 动态代理借东风',
        body: '【InvocationHandler 的妙用】\n当反序列化入口找不到直接的 Map.get() 调用时，用动态代理将任意接口方法转发给 AnnotationInvocationHandler.invoke()，便能优雅地拐进 LazyMap.get() 的求值分支。'
      },
      {
        chapter: '卷四 · 防御心法',
        body: '【守城之道】\n1. 使用 ObjectInputFilter 白名单限制可反序列化的类。\n2. 升级 CommonsCollections 至安全版本，切勿对不可信流量直接 ObjectInputStream.readObject()。'
      }
    ]
  },
  {
    id: 'book-fastjson',
    title: '《FastJson & Shiro 攻防手记》',
    shortTitle: 'FastJson',
    tag: '漏洞分析',
    seal: '攻防手记',
    location: '正厅东藏书架',
    color: 0x7a2632,
    accent: '#ff8cc8',
    pos: [.653, 1.193, -12.425],
    ry: 0,
    pullDir: [0, .06, .42],
    approach: [.65, .44, -11.35],
    link: '/categories/FastJson/',
    linkLabel: '阅读 FastJson 专栏 ↗',
    pages: [
      {
        chapter: '卷一 · AutoType 迷局',
        body: '「AutoType 一开，风起青萍之末。」\n\n解析 JSON 时若允许随意指定 @type 类名，攻击者便能借 JdbcRowSetImpl 或 TemplatesImpl 的 setter/getter 自动调用链完成 JNDI 注入与字节码加载。'
      },
      {
        chapter: '卷二 · 黑名单博弈',
        body: '【1.2.24 到 1.2.47】\n安全补丁引入 checkAutoType 后，研究人员又发现通过 java.lang.Class 缓存机制将目标类提前写入 mappings，绕过黑白名单校验，成为经典攻防教材。'
      },
      {
        chapter: '卷三 · Shiro-550 札记',
        body: '【RememberMe 密钥】\n硬编码 AES 密钥搭配 Base64 序列化 Cookie，在 Padding Oracle 与 CommonsBeanutils 无 CC 依赖链的加持下，构成了最经典的 Java 安全攻防课堂。'
      },
      {
        chapter: '卷四 · 纵深加固',
        body: '【夜读结语】\n升级 Fastjson2 并开启 SafeMode、定期轮换 Shiro CipherKey，再配合最小权限出网策略，方能在真实攻防里立于不败之地。'
      }
    ]
  },
  {
    id: 'book-tea',
    title: '《听雨轩·茶经与古琴谱》',
    shortTitle: '茶经琴谱',
    tag: '烟雨雅集',
    seal: '烟雨琴谱',
    location: '西斋红木书架',
    color: 0x265947,
    accent: '#ffd078',
    pos: [-11.970, 1.620, -10.1175],
    ry: Math.PI / 2,
    pullDir: [.40, .06, 0],
    approach: [-10.95, .44, -10.12],
    link: null,
    pages: [
      {
        chapter: '卷一 · 听雨烹茶',
        body: '「小楼一夜听春雨，深巷明朝卖杏花。」\n\n夜雨落青瓦，炭炉温老白茶。正厅低案备有紫砂壶与青瓷杯，点一点正厅茶席即可开启四步工夫茶道——择茶、凤凰三点头、观汤闷泡、奉茶共饮。'
      },
      {
        chapter: '卷二 · 七弦清商',
        body: '【西斋琴台】\n案头置七弦古琴一张，定弦宫、商、角、徵、羽、少宫、少商。轻点古琴打开琴台，支持鼠标拨弦与数字键 1–7 弹奏，小狗也会坐在一旁跟着节拍摇耳伴听。'
      },
      {
        chapter: '卷三 · 东厢与西厨',
        body: '【双厢风物】\n东厢茶寮悬有全息旋转茶壶，南廊外立赛博茶饮机；西厢暖炉茶厨火候正好，推开木门便能听见雨檐滴水与炭火轻响。'
      },
      {
        chapter: '卷四 · 深巷秘闻',
        body: '【小院漫游秘闻】\n传闻沿东侧深巷一路向北，绕至北墙尽头，可见一道旋转的星蓝虫洞——穿过它，便能踏入隐藏在青砖高墙之后的「友链星渊」，拜访几位同道好友。'
      }
    ]
  },
  {
    id: 'book-secret',
    title: '《深巷秘境·星渊漫游志》',
    shortTitle: '星渊图录',
    tag: '秘境图录',
    seal: '星渊密录',
    location: '西斋古籍架',
    color: 0x452c78,
    accent: '#b594ff',
    pos: [-11.970, 1.084, -9.0825],
    ry: Math.PI / 2,
    pullDir: [.40, .06, 0],
    approach: [-10.95, .44, -9.08],
    link: null,
    pages: [
      {
        chapter: '卷一 · 高墙之外',
        body: '「高墙之后，另有一方星汉。」\n\n听雨轩东北隅曾是一处静谧空庭，后来被赛博星轨点亮：中置悬浮浑天仪，西壁绘有青金夜鲤，西南栽一株晶簇祈愿树，东南立一台听雨祈运扭蛋机。'
      },
      {
        chapter: '卷二 · 孔明许愿',
        body: '【放飞星灯】\n轻点祈愿晶树即可打开许愿工坊：挑选琥珀暖金、赛博星蓝、樱粉流霞或翠竹青玉灯罩，写下心愿后点燃放飞，一盏真实的三维孔明灯将冉冉升入雨夜天穹。'
      },
      {
        chapter: '卷三 · 祈运扭蛋图鉴',
        body: '【收集六枚福签】\n星渊东南角的霓虹扭蛋机藏着 SSR / SR / R 六枚限定签文。转动金柄等待扭蛋滚落再亲手拧开，每收集一枚都会永久点亮图鉴。'
      },
      {
        chapter: '卷四 · 五座星碑',
        body: '【友链同道】\n环绕浑天仪的五座浮空星碑，分别通往 xvsf、Piggy Sprint、bxhhf、huangdi 与 CurlySean 的博客小站，轻点即可开启跨次元星门。'
      }
    ]
  },
  {
    id: 'book-ai',
    title: '《LangChain & PentAGI 炼丹录》',
    shortTitle: 'LangChain',
    tag: 'AI AGENT',
    seal: '赛博炼丹',
    location: '东厢茶寮书阁',
    color: 0x1c4f66,
    accent: '#4ef2ff',
    pos: [8.965, 1.578, 3.350],
    ry: -Math.PI / 2,
    pullDir: [-.40, .06, 0],
    approach: [7.95, .34, 3.35],
    link: '/categories/Langchain%E5%BC%80%E5%8F%91/',
    linkLabel: '查看 LangChain 实战 ↗',
    pages: [
      {
        chapter: '卷一 · 工具与编排',
        body: '「让大模型长出手脚，靠的是清晰的 Tool 与 Runtime 编排。」\n\n从 Prompt 模板、结构化输出，到 MCP 协议与中间件拦截，AI 工程化正让一人成军成为现实。'
      },
      {
        chapter: '卷二 · 记忆分层',
        body: '【短期与长期记忆】\n会话窗口负责即时上下文，摘要与向量检索负责跨轮沉淀；合理划分状态与记忆边界，Agent 才不会在长链路里迷失目标。'
      },
      {
        chapter: '卷三 · 安全边界',
        body: '【PentAGI 审视】\n自动化安全工具链既需要沙箱隔离与权限收敛，也需要清晰的人机审批节点——可控的自主性，远比盲目放权更可靠。'
      },
      {
        chapter: '卷四 · 夜茶随想',
        body: '【工程心得】\n写 Agent 最怕过度设计：先让工具链跑通闭环、把可观测日志打全，再逐层打磨记忆与容错，就像沏一壶好茶，水温与投茶量恰到好处才是真功夫。'
      }
    ]
  },
  {
    id: 'book-spring',
    title: '《SpringBoot 内核架构札记》',
    shortTitle: 'SpringBoot',
    tag: '后端架构',
    seal: '架构心法',
    location: '西厢暖炉藏书阁',
    color: 0x6e4a22,
    accent: '#ffcf70',
    pos: [-12.430, 1.558, -3.300],
    ry: Math.PI / 2,
    pullDir: [.40, .06, 0],
    approach: [-11.35, .34, -3.30],
    link: '/categories/%E8%8B%8D%E7%A9%B9%E5%A4%96%E5%8D%96%E5%AE%9E%E6%88%98/',
    linkLabel: '翻阅后端实战笔记 ↗',
    pages: [
      {
        chapter: '卷一 · 自动装配揭秘',
        body: '「自动装配并非魔法，只是 SPI 与条件注解的精妙协奏。」\n\n顺着 @SpringBootApplication 追进 AutoConfigurationImportSelector，再看 @ConditionalOnClass 与 @ConditionalOnMissingBean，启动流程立刻清晰起来。'
      },
      {
        chapter: '卷二 · 三级缓存与代理',
        body: '【循环依赖化解】\n通过 singletonObjects、earlySingletonObjects 与 singletonFactories 三级缓存，Spring 在提前暴露代理对象时依然保持 AOP 语义完整。'
      },
      {
        chapter: '卷三 · 事务与线程上下文',
        body: '【常见踩坑】\n同类内部自调用绕过代理导致 @Transactional 失效、异步线程丢失 ThreadLocal 上下文，都是真实业务里最值得记录的经验教训。'
      },
      {
        chapter: '卷四 · 暖炉夜读',
        body: '【劳逸结合】\n读源码之余别忘了给小狗抛个球，看看它转圈追尾、翻肚皮撒娇，或一起在正厅蒲团上品一壶热茶。'
      }
    ]
  }
];

export const FORTUNES = [
  { id: 'ssr-clean', tier: 'SSR', badge: '大吉 · SSR', title: '代码一遍过', color: '#ffd36b', text: '今日编译零报错，Bug 自动退散，重构丝滑如风！', affection: 5, energy: 10 },
  { id: 'sr-audit', tier: 'SR', badge: '上上签 · SR', title: '洞穿利用链', color: '#5ceeff', text: '审计灵感如泉涌，一眼看穿关键 Gadget 与核心逻辑！', affection: 4, energy: 8 },
  { id: 'sr-osmanthus', tier: 'SR', badge: '烟雨吉签 · SR', title: '赛博桂花落', color: '#ff90c8', text: '小狗叼来一朵发光桂花落在案头，今夜好运值拉满！', affection: 4, energy: 6 },
  { id: 'sr-star', tier: 'SR', badge: '星渊密签 · SR', title: '星灯偏爱录', color: '#b894ff', text: '今夜星灯偏爱勤勉之人，新写的技术笔记必成佳作！', affection: 3, energy: 8 },
  { id: 'r-tea', tier: 'R', badge: '茶轩福签 · R', title: '热茶解千愁', color: '#78f5a8', text: '一盏热茶暖心窝，愿你永远保持少年般的好奇与热爱！', affection: 3, energy: 10 },
  { id: 'ssr-secret', tier: 'SSR', badge: '隐藏彩蛋 · SSR', title: '听雨双响谱', color: '#ffad68', text: '听说抚琴西斋、点亮祈愿灯再沏一壶工夫茶，小狗会解锁满级开心！', affection: 6, energy: 12 }
];

export function buildSecretSanctuary(ctx) {
  const { B, M, T, scene, dyn, neon, tex, sign, disposables, anim } = ctx;
  const root = frameAt(0, 0, 0, 0);
  const extraHitProxies = [];

  const proxyMat = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false, colorWrite: false
  });
  disposables.push(proxyMat);

  const addProxy = (x, y, z, rx, ry, rz, userData) => {
    const geo = new THREE.BoxGeometry(rx, ry, rz);
    const mesh = new THREE.Mesh(geo, proxyMat);
    mesh.position.set(x, y + ry / 2, z);
    mesh.userData = userData;
    mesh.layers.set(1);
    scene.add(mesh);
    extraHitProxies.push(mesh);
    disposables.push(geo);
    return mesh;
  };

  // =========================================================================
  // 1. CYBER VORTEX PORTAL AT NORTH BACK WALL (x = 7.0, z = -13.0)
  // =========================================================================
  const px = 7.0, pz = -13.0, py = 1.18;

  // Sculpted cyber-titanium portal jambs, arched lintel & threshold plate
  B.box('paint', .18, 2.38, .62, px - .98, 0, pz, { color: 1844278 });
  B.box('paint', .18, 2.38, .62, px + .98, 0, pz, { color: 1844278 });
  B.box('paint', 2.22, .20, .64, px, 2.32, pz, { color: 1514538 });
  B.box('stone', 2.10, .05, .84, px, 0, pz, { color: 3687756, uv: 2 });
  // Glowing cyan/magenta portal threshold strips on both north & south sides
  neon('neonC', [px - .92, .055, pz - .36], [px + .92, .055, pz - .36], 'cyan', .024);
  neon('neonB', [px - .92, .055, pz + .36], [px + .92, .055, pz + .36], 'mag', .024);
  neon('neonC', [px - .88, .12, pz - .32], [px - .88, 2.30, pz - .32], 'cyan', .024);
  neon('neonB', [px + .88, .12, pz - .32], [px + .88, 2.30, pz - .32], 'mag', .024);
  neon('neonC', [px - .88, .12, pz + .32], [px - .88, 2.30, pz + .32], 'vio', .024);
  neon('neonB', [px + .88, .12, pz + .32], [px + .88, 2.30, pz + .32], 'cyan', .024);

  // Swirling GLSL Cyber Vortex Disc
  const vortexMat = createVortexPortalMaterial();
  const vortexGeo = new THREE.CircleGeometry(.98, 48);
  const vortexMesh = new THREE.Mesh(vortexGeo, vortexMat);
  vortexMesh.position.set(px, py, pz);
  vortexMesh.layers.set(1);
  dyn.add(vortexMesh);
  disposables.push(vortexGeo, vortexMat);

  // Counter-rotating 3D cyber rune rings framing the vortex
  const ringOuterMat = new THREE.MeshBasicMaterial({ color: 0x38eeff, toneMapped: false });
  const ringInnerMat = new THREE.MeshBasicMaterial({ color: 0xc468ff, toneMapped: false });
  const shardMat = new THREE.MeshBasicMaterial({ color: 0xffd878, toneMapped: false });
  const ringOuter = new THREE.Group();
  ringOuter.position.set(px, py, pz);
  const roMesh = new THREE.Mesh(new THREE.TorusGeometry(.96, .026, 10, 40), ringOuterMat);
  ringOuter.add(roMesh);
  const notchGeo = new THREE.BoxGeometry(.05, .14, .05);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const n = new THREE.Mesh(notchGeo, i % 2 ? ringOuterMat : shardMat);
    n.position.set(Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0);
    n.rotation.z = a + Math.PI / 2;
    ringOuter.add(n);
  }
  ringOuter.traverse(o => o.layers.set(1));
  dyn.add(ringOuter);

  const ringInner = new THREE.Group();
  ringInner.position.set(px, py, pz);
  const riMesh = new THREE.Mesh(new THREE.TorusGeometry(.78, .018, 8, 32), ringInnerMat);
  riMesh.rotation.x = .22;
  ringInner.add(riMesh);
  const shardGeo = new THREE.OctahedronGeometry(.045, 0);
  const shards = [];
  for (let i = 0; i < 8; i++) {
    const sh = new THREE.Mesh(shardGeo, i % 2 ? shardMat : ringOuterMat);
    const a = (i / 8) * TAU;
    sh.position.set(Math.cos(a) * .84, Math.sin(a) * .84, (i % 2 ? 1 : -1) * .12);
    ringInner.add(sh);
    shards.push(sh);
  }
  ringInner.traverse(o => o.layers.set(1));
  dyn.add(ringInner);
  disposables.push(ringOuterMat, ringInnerMat, shardMat, roMesh.geometry, riMesh.geometry, notchGeo, shardGeo);

  // Portal luminous overhead nameplate on north alley side + guide chevrons from Deep Alley!
  B.box('paint', 1.62, .44, .08, px, 2.54, pz - .22, { color: 1317416 });
  sign(tex('neonTex', '星渊虫洞', 3533055, { w: 512, h: 160, size: 92, font: FONT_KAI }), 1.50, .38, px, 2.76, pz - .27, {
    ry: Math.PI, additive: true, gain: 2.0, side: THREE.FrontSide
  });
  sign(tex('neonTex', '深巷出口', 16757575, { w: 512, h: 160, size: 84, font: FONT_KAI }), 1.44, .36, px, 2.76, pz + .27, {
    additive: true, gain: 1.85, side: THREE.FrontSide
  });
  // Glowing guide sign at NE alley corner so visitors spot the secret portal immediately!
  B.cyl('paint', .035, .045, 1.95, 9.65, 0, -14.15, { seg: 8, color: 2436420 });
  B.box('paint', 1.24, .42, .07, 9.65, 1.65, -14.15, { color: 1317416 });
  sign(tex('neonTex', '← 秘境虫洞', 3533055, { w: 512, h: 160, size: 82, font: FONT_KAI }), 1.16, .36, 9.65, 1.86, -14.105, {
    additive: true, gain: 2.0, side: THREE.FrontSide
  });
  sign(tex('neonTex', '秘境虫洞 →', 16757575, { w: 512, h: 160, size: 82, font: FONT_KAI }), 1.16, .36, 9.65, 1.86, -14.195, {
    ry: Math.PI, additive: true, gain: 2.0, side: THREE.FrontSide
  });
  // Luminous floor chevrons curving from Deep Alley north end into the Vortex!
  for (const [cx, cz, rz] of [[10.6, -14.2, Math.PI / 2], [8.8, -14.2, Math.PI / 2], [7.0, -14.1, Math.PI]]) {
    sign(tex('neonTex', '↑', 3533055, { w: 128, h: 128, size: 96 }), .58, .58, cx, .016, cz, {
      rx: -Math.PI / 2, rz, additive: true, gain: 1.25, side: THREE.FrontSide
    });
  }

  const portalLight = new THREE.PointLight(0x5ee4ff, 26, 11, 2);
  portalLight.position.set(px, 1.5, pz);
  scene.add(portalLight);
  addProxy(px, .12, pz, 1.66, 2.12, .24, {
    secretProp: 'portal',
    activityTitle: '穿越赛博虫洞 · 进入友链星渊'
  });

  // =========================================================================
  // 2. SECRET SANCTUARY INTERIOR (x: 4.8..9.2, z: -12.6..-5.5)
  // =========================================================================
  const scx = 7.0, scz = -9.1;

  // Sanctuary atmospheric lighting (glows gently through East Alley flower windows too!)
  const sanctLight1 = new THREE.PointLight(0x4ee8ff, 26, 11, 2);
  sanctLight1.position.set(scx, 2.85, scz);
  const sanctLight2 = new THREE.PointLight(0xffbe68, 22, 10, 2);
  sanctLight2.position.set(scx, 2.55, -6.5);
  scene.add(sanctLight1, sanctLight2);

  // Bespoke AI Celestial Star-Map Floor Mandala (courtyard-secret-mandala.webp)
  const mandalaMat = new THREE.MeshStandardMaterial({
    map: tex('secretMandalaTex'),
    emissiveMap: tex('secretMandalaTex'),
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: .68,
    roughness: .42,
    metalness: .18,
    transparent: false
  });
  const mandalaGeo = new THREE.CircleGeometry(1.78, 48);
  mandalaGeo.rotateX(-Math.PI / 2);
  const mandalaMesh = new THREE.Mesh(mandalaGeo, mandalaMat);
  mandalaMesh.position.set(scx, .016, scz);
  addStyledMesh(scene, mandalaMesh);
  disposables.push(mandalaGeo, mandalaMat);
  // Glowing cyan ring framing the floor star-map
  B.torus('neonC', 1.80, .022, scx, .024, scz, { rx: Math.PI / 2, seg: 48, rseg: 6, color: 3533055, mul: 2.2 });

  // Bespoke AI Cyber-Ink Koi & Bamboo Sanctuary Mural on West Wall (Main Hall east exterior wall, x = 4.72)
  B.box('wood', .07, 1.98, 2.88, 4.74, .88, scz, { color: PALETTE.woodD });
  B.box('paint', .04, 1.88, 2.78, 4.775, .93, scz, { color: PALETTE.gold });
  sign(tex('secretMuralTex'), 2.66, 1.76, 4.805, 1.87, scz, {
    ry: Math.PI / 2, lit: true, emissive: .62, side: THREE.FrontSide
  });
  neon('neonC', [4.79, 2.86, scz - 1.44], [4.79, 2.86, scz + 1.44], 'cyan', .022);
  neon('neonD', [4.79, .88, scz - 1.44], [4.79, .88, scz + 1.44], 'warm', .020);

  // South wall glowing banner above the hero friend shrine
  B.box('wood', 2.48, .50, .06, scx, 2.42, -5.44, { color: PALETTE.woodD });
  sign(tex('neonTex', '听雨秘境 · 友链星渊', 16765808, { w: 768, h: 160, size: 78, font: FONT_KAI }), 2.34, .44, scx, 2.67, -5.49, {
    ry: Math.PI, additive: true, gain: 1.85, side: THREE.FrontSide
  });

  // =========================================================================
  // 3. CENTERPIECE 3D SURPRISE: FLOATING CELESTIAL ARMILLARY FOUNTAIN (赛博浑天仪)
  // =========================================================================
  // Carved dark jade-stone lotus basin
  B.cyl('stone', .54, .60, .14, scx, 0, scz, { seg: 16, color: 3687756, uv: 2 });
  B.cyl('stone', .46, .52, .30, scx, .14, scz, { seg: 16, color: 4872808, uv: 2 });
  B.torus('paint', .49, .042, scx, .44, scz, { rx: Math.PI / 2, seg: 20, rseg: 8, color: PALETTE.gold });
  const basinWater = new THREE.Mesh(
    new THREE.CircleGeometry(.45, 24),
    createWaterSurfaceMaterial({ col: 0x0b2a4a, sky: 0x45d8ff, warm: 0xffc864 })
  );
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.set(scx, .42, scz);
  addStyledMesh(scene, basinWater);
  disposables.push(basinWater.geometry, basinWater.material);
  ctx.waters.push({ x: scx, z: scz, r: .45, y: .42, slot: 0, mat: basinWater.material });

  // Levitating 3-axis rotating Chinese Armillary Sphere + Glowing Star Core
  const armillary = new THREE.Group();
  armillary.position.set(scx, 1.38, scz);
  const armGoldMat = new THREE.MeshStandardMaterial({ color: 0xffd47a, emissive: 0xd99226, emissiveIntensity: .65, metalness: .72, roughness: .26 });
  const armCyanMat = new THREE.MeshBasicMaterial({ color: 0x4ef2ff, toneMapped: false });
  const armCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff0b8, toneMapped: false });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(.44, .018, 10, 36), armGoldMat);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(.36, .015, 10, 32), armCyanMat);
  const r3 = new THREE.Mesh(new THREE.TorusGeometry(.27, .014, 10, 28), armGoldMat);
  const coreOct = new THREE.Mesh(new THREE.OctahedronGeometry(.13, 0), armCoreMat);
  const coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: T.glow, color: 0x62f0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .78
  }));
  coreHalo.scale.setScalar(.85);
  coreHalo.layers.set(1);
  r1.layers.set(1); r2.layers.set(1); r3.layers.set(1); coreOct.layers.set(1);

  // Orbiting miniature golden planets on the armillary
  const miniSatGeo = new THREE.SphereGeometry(.032, 10, 8);
  const sat1 = new THREE.Mesh(miniSatGeo, armCoreMat);
  sat1.position.set(.44, 0, 0);
  r1.add(sat1);
  const sat2 = new THREE.Mesh(miniSatGeo, armCyanMat);
  sat2.position.set(0, .36, 0);
  r2.add(sat2);

  armillary.add(r1, r2, r3, coreOct, coreHalo);
  dyn.add(armillary);

  // Tight shape-matched armillary hit targets (compact core + actual spinning rings + low lotus basin)
  // so clicking friend-link avatars near or behind the armillary is NEVER hijacked by an oversized box!
  const armUserData = {
    secretProp: 'armillary',
    activityTitle: '赛博浑天仪 · 点亮星象共振'
  };
  r1.userData = armUserData;
  r2.userData = armUserData;
  r3.userData = armUserData;
  coreOct.userData = armUserData;
  const armCoreHitGeo = new THREE.SphereGeometry(.22, 12, 10);
  const armCoreHit = new THREE.Mesh(armCoreHitGeo, proxyMat);
  armCoreHit.userData = armUserData;
  armCoreHit.layers.set(1);
  armillary.add(armCoreHit);

  const basinHitGeo = new THREE.CylinderGeometry(.49, .56, .44, 16);
  const basinHit = new THREE.Mesh(basinHitGeo, proxyMat);
  basinHit.position.set(scx, .22, scz);
  basinHit.userData = armUserData;
  basinHit.layers.set(1);
  scene.add(basinHit);
  extraHitProxies.push(armCoreHit, r1, r2, r3, coreOct, basinHit);

  disposables.push(
    armGoldMat, armCyanMat, armCoreMat, coreHalo.material,
    r1.geometry, r2.geometry, r3.geometry, coreOct.geometry, miniSatGeo,
    armCoreHitGeo, basinHitGeo
  );

  // =========================================================================
  // 4. 3D SURPRISE #2: CRYSTAL WISHING TREE & KONGMING SKY LANTERN LAUNCHER (5.40, -5.92)
  // =========================================================================
  const wtx = 5.42, wtz = -5.92;
  B.cyl('stone', .36, .42, .22, wtx, 0, wtz, { seg: 12, color: 4872808, uv: 2 });
  B.torus('neonC', .39, .016, wtx, .22, wtz, { rx: Math.PI / 2, seg: 20, rseg: 6, color: 3533055, mul: 2.2 });
  // Twisted sculpted bonsai trunk & glowing crystal canopy
  root.taper(B, 'wood', [
    [wtx, .20, wtz],
    [wtx + .08, .72, wtz - .06],
    [wtx - .06, 1.24, wtz + .04],
    [wtx + .04, 1.72, wtz - .02]
  ], t => lerpVal(.11, .035, t), { color: 3417638, radial: 10 });
  const branchTips = [
    [wtx + .42, 1.56, wtz + .12],
    [wtx - .34, 1.66, wtz - .18],
    [wtx + .16, 1.96, wtz - .26],
    [wtx - .18, 1.92, wtz + .26],
    [wtx + .04, 2.08, wtz]
  ];
  for (let i = 0; i < branchTips.length; i++) {
    const tip = branchTips[i];
    root.taper(B, 'wood', [[wtx, 1.28, wtz], tip], t => lerpVal(.045, .016, t), { color: 3417638, radial: 7 });
    // Glowing crystalline blossom clusters + hanging crimson-gold wishing slips!
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * TAU + i;
      B.sph(j % 2 ? 'neonC' : 'neonB', rand(.09, .14), tip[0] + Math.cos(a) * .16, tip[1] + rand(-.06, .12), tip[2] + Math.sin(a) * .16, {
        color: j % 2 ? 0x52f0ff : 0xff9ad8, mul: 1.95, seg: 8, rings: 6
      });
    }
    B.box('paint', .035, .16, .012, tip[0], tip[1] - .22, tip[2], { color: 0xe64a38 });
    B.box('neonD', .022, .022, .022, tip[0], tip[1] - .24, tip[2], { color: 0xffd870, mul: 2.2 });
  }
  addProxy(wtx, 0, wtz, .84, 2.12, .84, {
    secretProp: 'wishingTree',
    activityTitle: '星光祈愿晶树 · 放飞孔明灯'
  });

  // Pool of rising 3D Kongming Sky Lanterns (supports custom colors from Wish Lantern Workshop!)
  const skyLanterns = [];
  const klBodyGeo = new THREE.CylinderGeometry(.11, .078, .24, 10, 1, false);
  const klRimGeo = new THREE.TorusGeometry(.08, .009, 6, 12);
  klRimGeo.rotateX(Math.PI / 2);
  const klRimMat = new THREE.MeshBasicMaterial({ color: 0xffe8a0, toneMapped: false });
  disposables.push(klBodyGeo, klRimGeo, klRimMat);

  const disposeLantern = item => {
    dyn.remove(item.g);
    item.bodyMat?.dispose();
    item.glowMat?.dispose();
  };

  const launchSkyLantern = (opts = {}) => {
    if (skyLanterns.length >= 10) {
      disposeLantern(skyLanterns.shift());
    }
    const color = opts.color ?? 0xffb854;
    const glowColor = opts.glowColor ?? color;
    const origin = opts.origin || [wtx, 1.85, wtz];
    const bodyMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .92, toneMapped: false });
    const glowMat = new THREE.SpriteMaterial({
      map: T.glow, color: glowColor, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .88
    });
    const g = new THREE.Group();
    const body = new THREE.Mesh(klBodyGeo, bodyMat);
    const rim = new THREE.Mesh(klRimGeo, klRimMat);
    rim.position.y = -.12;
    const glow = new THREE.Sprite(glowMat);
    glow.scale.setScalar(.92);
    g.add(body, rim, glow);
    g.traverse(o => o.layers.set(1));
    g.position.set(origin[0] + (Math.random() - .5) * .35, origin[1], origin[2] + (Math.random() - .5) * .35);
    dyn.add(g);
    skyLanterns.push({
      g, glow, bodyMat, glowMat,
      age: 0,
      driftX: (Math.random() - .5) * .35,
      driftZ: (Math.random() - .5) * .35,
      ph: Math.random() * TAU
    });
  };

  // =========================================================================
  // 5. 3D SURPRISE #3: NEON CYBER GACHAPON FORTUNE MACHINE (听雨祈运扭蛋机, 8.58, -5.92)
  // =========================================================================
  const gx = 8.58, gz = -5.92;
  // Base cabinet facing NW toward center
  const gFrame = frameAt(gx, 0, gz, Math.PI * .82);
  gFrame.box(B, 'paint', .66, .92, .56, 0, 0, 0, { color: 1844290 });
  gFrame.box(B, 'paint', .72, .07, .62, 0, .92, 0, { color: 3687764 });
  // Chute slot & neon trim
  gFrame.box(B, 'paint', .26, .20, .06, 0, .18, .28, { color: 856602 });
  gFrame.box(B, 'neonC', .30, .022, .03, 0, .39, .29, { color: 0x35e8ff, mul: 2.4 });
  // Transparent glass capsule dome filled with colorful glowing capsules!
  const domeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8f6ff, transparent: true, opacity: .28, roughness: .1, metalness: .1, clearcoat: 1
  });
  const domeGeo = new THREE.CylinderGeometry(.28, .28, .66, 20);
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.set(gx, 1.32, gz);
  dome.layers.set(1);
  scene.add(dome);
  disposables.push(domeGeo, domeMat);
  // Top cap & glowing marquee
  B.cyl('paint', .31, .31, .10, gx, 1.65, gz, { seg: 20, color: 2436426 });
  B.torus('neonB', .31, .022, gx, 1.71, gz, { rx: Math.PI / 2, seg: 24, rseg: 6, color: 0xff62c8, mul: 2.5 });
  const capCols = [0x35e8ff, 0xff6ac8, 0xffd268, 0x7effa8, 0xb886ff];
  for (let i = 0; i < 16; i++) {
    const a = (i * 2.39996) % TAU;
    const rad = .06 + (i % 4) * .048;
    const cy2 = 1.06 + Math.floor(i / 5) * .125 + (i % 2) * .04;
    B.sph('neonD', .062, gx + Math.cos(a) * rad, cy2, gz + Math.sin(a) * rad, {
      color: capCols[i % capCols.length], mul: 1.5, seg: 9, rings: 7
    });
  }
  const mqPos = gFrame.P(0, 1.88, .12);
  sign(tex('gachaponTex'), .62, .27, mqPos[0], mqPos[1], mqPos[2], { ry: Math.PI * .82, gain: 1.5, side: THREE.FrontSide });

  // Animated 3D golden crank handle
  const crankPivot = new THREE.Group();
  const crankWorld = gFrame.P(0, .62, .30);
  crankPivot.position.set(crankWorld[0], crankWorld[1], crankWorld[2]);
  crankPivot.rotation.y = Math.PI * .82;
  const crankMat = new THREE.MeshStandardMaterial({ color: 0xffd47a, emissive: 0xc28020, emissiveIntensity: .4, metalness: .7, roughness: .25 });
  const cBar = new THREE.Mesh(new THREE.BoxGeometry(.18, .032, .035), crankMat);
  const cKnob = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .04, 12), crankMat);
  cKnob.rotation.x = Math.PI / 2;
  crankPivot.add(cBar, cKnob);
  crankPivot.traverse(o => o.layers.set(1));
  dyn.add(crankPivot);
  disposables.push(crankMat, cBar.geometry, cKnob.geometry);
  addProxy(gx, 0, gz, .76, 1.96, .76, {
    secretProp: 'gachapon',
    activityTitle: '听雨祈运机 · 摇一枚彩蛋签'
  });

  // =========================================================================
  // 6. FIVE LEVITATING FRIEND-LINK AVATAR SHRINES (友链星碑)
  // =========================================================================
  const friendShrines = [];
  const medallionGeo = new THREE.CircleGeometry(.30, 36);
  const backSealGeo = new THREE.CircleGeometry(.29, 28);
  const haloRingGeo = new THREE.TorusGeometry(.345, .014, 8, 36);
  const namePlaneGeo = new THREE.PlaneGeometry(.76, .24);
  const avatarHitGeo = new THREE.CylinderGeometry(.38, .38, .12, 24);
  avatarHitGeo.rotateX(Math.PI / 2);
  const pedestalHitGeo = new THREE.CylinderGeometry(.30, .33, .76, 12);
  disposables.push(medallionGeo, backSealGeo, haloRingGeo, namePlaneGeo, avatarHitGeo, pedestalHitGeo);

  for (let i = 0; i < FRIEND_LINKS.length; i++) {
    const f = FRIEND_LINKS[i];
    const [fx, fy, fz] = f.pos;
    const friendUserData = {
      friendKey: f.key,
      activityTitle: `友链 · ${f.name}（点击拜访）`
    };

    // Carved hexagonal obsidian-and-gold shrine pedestal
    B.cyl('stone', .28, .32, .10, fx, fy, fz, { seg: 6, color: 2436426, uv: 2 });
    B.cyl('stone', .21, .24, .56, fx, fy + .10, fz, { seg: 6, color: 3687764, uv: 2 });
    B.cyl('paint', .27, .23, .08, fx, fy + .66, fz, { seg: 6, color: 2041664 });
    B.torus('neonC', .26, .016, fx, fy + .75, fz, { rx: Math.PI / 2, seg: 20, rseg: 6, color: f.accentHex, mul: 2.5 });
    B.torus('paint', .29, .014, fx, fy + .11, fz, { rx: Math.PI / 2, seg: 18, rseg: 5, color: PALETTE.gold });

    // Levitating Avatar Medallion + Rotating Holographic Bezel Ring + Nameplate
    const floatGrp = new THREE.Group();
    floatGrp.position.set(fx, 1.38, fz);
    floatGrp.rotation.y = f.ry;
    floatGrp.userData = friendUserData;

    const avTex = tex('friendAvatarTex', f.key, f.name, f.accent);
    const avMat = new THREE.MeshBasicMaterial({
      map: avTex, transparent: true, side: THREE.FrontSide, toneMapped: false
    });
    const frontFace = new THREE.Mesh(medallionGeo, avMat);
    frontFace.position.z = .012;
    frontFace.userData = friendUserData;
    const backFace = new THREE.Mesh(backSealGeo, avMat);
    backFace.position.z = -.012;
    backFace.rotation.y = Math.PI;
    backFace.userData = friendUserData;

    const ringMat = new THREE.MeshBasicMaterial({ color: f.accentHex, toneMapped: false });
    const ringMesh = new THREE.Mesh(haloRingGeo, ringMat);
    ringMesh.userData = friendUserData;

    // Tight disc hit proxy inside floatGrp so clicking anywhere on the levitating avatar/bezel hits cleanly
    const avatarHit = new THREE.Mesh(avatarHitGeo, proxyMat);
    avatarHit.userData = friendUserData;

    const glowSp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.glow, color: f.accentHex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .45
    }));
    glowSp.scale.setScalar(1.05);

    const npTex = tex('friendNameplateTex', f.name, f.desc.slice(0, 14), f.accent);
    const npMat = new THREE.MeshBasicMaterial({ map: npTex, transparent: true, side: THREE.DoubleSide, toneMapped: false });
    const npMesh = new THREE.Mesh(namePlaneGeo, npMat);
    npMesh.position.set(0, -.46, .04);
    npMesh.userData = friendUserData;

    floatGrp.add(frontFace, backFace, ringMesh, avatarHit, glowSp, npMesh);
    floatGrp.traverse(o => o.layers.set(1));
    dyn.add(floatGrp);
    disposables.push(avMat, ringMat, glowSp.material, npMat);

    // Separate tight cylinder hit proxy for the stone pillar so foreground boxes never steal clicks behind them
    const pedestalHit = new THREE.Mesh(pedestalHitGeo, proxyMat);
    pedestalHit.position.set(fx, fy + .38, fz);
    pedestalHit.userData = friendUserData;
    pedestalHit.layers.set(1);
    scene.add(pedestalHit);
    extraHitProxies.push(avatarHit, frontFace, backFace, ringMesh, npMesh, pedestalHit);

    friendShrines.push({ friend: f, floatGrp, ringMesh, baseY: 1.38, ph: i * 1.25 });
  }

  // =========================================================================
  // 7. SIX INTERACTIVE PULL-OUT 3D BOOKSHELF BOOKS (可抽出翻阅的 3D 藏书!)
  // =========================================================================
  const makeBookTexture = (w, h, drawFn) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    drawFn(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    disposables.push(t);
    return t;
  };

  const makePageEdgeTex = () => makeBookTexture(128, 256, (g, w, h) => {
    g.fillStyle = '#f3e8d0';
    g.fillRect(0, 0, w, h);
    for (let x = 2; x < w; x += 4) {
      g.fillStyle = x % 8 === 0 ? 'rgba(130, 98, 56, 0.22)' : 'rgba(165, 130, 82, 0.12)';
      g.fillRect(x, 0, 1.5, h);
    }
    const edgeGrad = g.createLinearGradient(0, 0, w, 0);
    edgeGrad.addColorStop(0, 'rgba(92, 66, 36, 0.28)');
    edgeGrad.addColorStop(.12, 'rgba(92, 66, 36, 0)');
    edgeGrad.addColorStop(.88, 'rgba(92, 66, 36, 0)');
    edgeGrad.addColorStop(1, 'rgba(92, 66, 36, 0.28)');
    g.fillStyle = edgeGrad;
    g.fillRect(0, 0, w, h);
  });

  const makeBookSpineTex = cfg => {
    const baseHex = '#' + cfg.color.toString(16).padStart(6, '0');
    return makeBookTexture(128, 512, (g, w, h) => {
      g.fillStyle = baseHex;
      g.fillRect(0, 0, w, h);
      // Silk brocade weave texture
      g.fillStyle = 'rgba(255,255,255,0.06)';
      for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 2);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(0, 0, 10, h);
      g.fillRect(w - 10, 0, 10, h);
      // Gold top & bottom spine bands
      g.fillStyle = '#e8c474';
      for (const gy of [36, 54, h - 54, h - 36]) g.fillRect(10, gy, w - 20, 6);
      // Vertical cream xuan-paper calligraphy title slip
      g.fillStyle = '#f7eed8';
      g.fillRect(26, 86, w - 52, 276);
      g.strokeStyle = '#c9a252';
      g.lineWidth = 4;
      g.strokeRect(30, 90, w - 60, 268);
      // Vertical title text
      const chars = [...cfg.shortTitle.slice(0, 6)];
      const fontSize = chars.length > 5 ? 30 : 36;
      g.fillStyle = '#1d1612';
      g.font = `700 ${fontSize}px ${FONT_KAI}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const step = Math.min(44, 224 / Math.max(1, chars.length));
      const startY = 224 - ((chars.length - 1) * step) / 2;
      chars.forEach((ch, idx) => g.fillText(ch, w / 2, startY + idx * step));
      // Tiny vermilion seal chop below title
      g.fillStyle = '#b9312a';
      g.fillRect(w / 2 - 15, 384, 30, 30);
      g.strokeStyle = '#f4d9a6';
      g.lineWidth = 2;
      g.strokeRect(w / 2 - 12, 387, 24, 24);
      // Subtle glowing accent dot at upper spine
      g.fillStyle = cfg.accent;
      g.beginPath();
      g.arc(w / 2, 20, 6, 0, TAU);
      g.fill();
    });
  };

  const makeBookCoverTex = cfg => {
    const baseHex = '#' + cfg.color.toString(16).padStart(6, '0');
    return makeBookTexture(384, 512, (g, w, h) => {
      g.fillStyle = baseHex;
      g.fillRect(0, 0, w, h);
      // Subtle silk diamond brocade pattern
      g.strokeStyle = 'rgba(255, 232, 184, 0.09)';
      g.lineWidth = 1.5;
      for (let y = -w; y < h + w; y += 26) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + w); g.stroke();
        g.beginPath(); g.moveTo(w, y); g.lineTo(0, y + w); g.stroke();
      }
      // Double gold ornamental border frame
      g.strokeStyle = '#e4be6c';
      g.lineWidth = 6;
      g.strokeRect(20, 20, w - 40, h - 40);
      g.lineWidth = 2;
      g.strokeRect(32, 32, w - 64, h - 64);
      // Traditional Chinese 4-point thread-stitching seam along left (spine, +Z / u=0) edge
      g.strokeStyle = 'rgba(248, 236, 204, 0.72)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(50, 20);
      g.lineTo(50, h - 20);
      g.stroke();
      for (const sy of [92, 198, 314, 420]) {
        g.beginPath();
        g.moveTo(18, sy);
        g.lineTo(50, sy);
        g.stroke();
      }
      // Classic vertical cream title slip on upper-right cover (clear of spine stitching)
      g.fillStyle = '#f8f0dc';
      g.fillRect(228, 58, 96, 320);
      g.strokeStyle = '#c59d4a';
      g.lineWidth = 4;
      g.strokeRect(234, 64, 84, 308);
      const chars = [...cfg.shortTitle.slice(0, 6)];
      const fontSize = chars.length > 5 ? 34 : 42;
      g.fillStyle = '#1b1410';
      g.font = `700 ${fontSize}px ${FONT_KAI}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const step = Math.min(48, 256 / Math.max(1, chars.length));
      const startY = 218 - ((chars.length - 1) * step) / 2;
      chars.forEach((ch, idx) => g.fillText(ch, 276, startY + idx * step));
      // Vermilion seal stamp
      g.fillStyle = '#bd3028';
      g.fillRect(108, 366, 62, 62);
      g.strokeStyle = '#f5dfb2';
      g.lineWidth = 2.5;
      g.strokeRect(113, 371, 52, 52);
      g.fillStyle = '#f9e8c6';
      g.font = `700 20px ${FONT_KAI}`;
      const sealChars = [...(cfg.seal || '听雨轩').slice(0, 4)];
      if (sealChars.length >= 4) {
        g.fillText(sealChars[0], 151, 387);
        g.fillText(sealChars[1], 151, 411);
        g.fillText(sealChars[2], 127, 387);
        g.fillText(sealChars[3], 127, 411);
      }
      // Subtle cyber-accent emblem in lower-left field
      g.strokeStyle = cfg.accent;
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(139, 210, 40, 0, TAU);
      g.stroke();
      g.beginPath();
      g.arc(139, 210, 26, 0, TAU);
      g.stroke();
    });
  };

  const books = [];
  const bookBodyW = .054, bookH = .295, bookD = .215;
  const coverThick = .008;
  const pageEdgeTex = makePageEdgeTex();
  const pagesMat = new THREE.MeshStandardMaterial({ map: pageEdgeTex, color: 0xf6edd8, roughness: .78 });
  const innerPageMat = new THREE.MeshStandardMaterial({ color: 0xf7efdc, roughness: .82 });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffd57c, emissive: 0xb87c1e, emissiveIntensity: .32, metalness: .72, roughness: .28
  });
  const headbandMat = new THREE.MeshStandardMaterial({ color: 0x9b2d26, roughness: .6 });
  disposables.push(pagesMat, innerPageMat, goldTrimMat, headbandMat);

  // Shared refined sub-geometries across all 6 hero books
  const spineCoreGeo = new THREE.CylinderGeometry(bookBodyW / 2, bookBodyW / 2, bookH, 12, 1, false, -Math.PI / 2, Math.PI);
  const spineBandGeo = new THREE.BoxGeometry(bookBodyW + .004, .009, .016);
  const headbandGeo = new THREE.BoxGeometry(bookBodyW - .014, .008, .016);
  const boardGeo = new THREE.BoxGeometry(coverThick, bookH, bookD);
  const cornerGuardGeo = new THREE.BoxGeometry(coverThick + .003, .024, .024);
  const pagesGeo = new THREE.BoxGeometry(bookBodyW - coverThick * 2 - .002, bookH - .014, bookD - .014);
  const ribbonTopGeo = new THREE.BoxGeometry(.006, .004, .024);
  const ribbonDropGeo = new THREE.BoxGeometry(.006, .060, .003);
  const ribbonCharmGeo = new THREE.OctahedronGeometry(.009, 0);
  disposables.push(
    spineCoreGeo, spineBandGeo, headbandGeo, boardGeo, cornerGuardGeo,
    pagesGeo, ribbonTopGeo, ribbonDropGeo, ribbonCharmGeo
  );

  for (let i = 0; i < INTERACTIVE_BOOKS.length; i++) {
    const cfg = INTERACTIVE_BOOKS[i];
    const grp = new THREE.Group();
    grp.position.set(...cfg.pos);
    grp.rotation.y = cfg.ry;

    const spineTex = makeBookSpineTex(cfg);
    const coverTex = makeBookCoverTex(cfg);
    const covMat = new THREE.MeshStandardMaterial({
      color: cfg.color,
      emissive: new THREE.Color(cfg.accent),
      emissiveIntensity: .14,
      roughness: .46,
      metalness: .16
    });
    const spineMat = new THREE.MeshStandardMaterial({
      map: spineTex,
      emissiveMap: spineTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: .18,
      roughness: .44,
      metalness: .12
    });
    const frontFaceMat = new THREE.MeshStandardMaterial({
      map: coverTex,
      emissiveMap: coverTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: .16,
      roughness: .44,
      metalness: .12
    });
    const frontBoardMats = [frontFaceMat, innerPageMat, covMat, covMat, covMat, covMat];
    disposables.push(covMat, spineMat, frontFaceMat);

    // Sculpted rounded brocade spine facing +Z (out from bookshelf)
    const spine = new THREE.Mesh(spineCoreGeo, spineMat);
    spine.scale.set(1, 1, .34);
    spine.position.set(0, bookH / 2, bookD / 2 - .002);

    // Four raised gold spine ribs + traditional silk headbands at top & bottom of spine
    for (const fy of [.12, .22, .78, .88]) {
      const band = new THREE.Mesh(spineBandGeo, goldTrimMat);
      band.position.set(0, bookH * fy, bookD / 2 + .001);
      grp.add(band);
    }
    for (const hy of [.009, bookH - .009]) {
      const hb = new THREE.Mesh(headbandGeo, headbandMat);
      hb.position.set(0, hy, bookD / 2 - .006);
      grp.add(hb);
    }

    // Back hardcover board + corner guards
    const backCov = new THREE.Mesh(boardGeo, covMat);
    backCov.position.set(-bookBodyW / 2 + coverThick / 2, bookH / 2, 0);
    for (const cy of [.012, bookH - .012]) {
      const cg = new THREE.Mesh(cornerGuardGeo, goldTrimMat);
      cg.position.set(-bookBodyW / 2 + coverThick / 2, cy, -bookD / 2 + .012);
      grp.add(cg);
    }

    // Recessed striated cream xuan-paper page block (overhung by hard cover boards!)
    const pages = new THREE.Mesh(pagesGeo, pagesMat);
    pages.position.set(0, bookH / 2, -.004);

    // Hinged front cover board with calligraphy brocade face + brass corner guards + inner endpaper
    const coverPivot = new THREE.Group();
    coverPivot.position.set(bookBodyW / 2 - coverThick / 2, bookH / 2, bookD / 2);
    const frontCov = new THREE.Mesh(boardGeo, frontBoardMats);
    frontCov.position.set(0, 0, -bookD / 2);
    for (const cy of [-bookH / 2 + .012, bookH / 2 - .012]) {
      const cg = new THREE.Mesh(cornerGuardGeo, goldTrimMat);
      cg.position.set(0, cy, -bookD + .012);
      coverPivot.add(cg);
    }
    coverPivot.add(frontCov);

    // Short matte silk bookmark tucked to the spine edge, clear of the calligraphy title slip.
    const markMat = new THREE.MeshStandardMaterial({
      color: 0x9b2d26,
      roughness: .78
    });
    const ribbonTop = new THREE.Mesh(ribbonTopGeo, markMat);
    const ribbonX = -bookBodyW * .36;
    ribbonTop.position.set(ribbonX, bookH - .004, bookD / 2 - .006);
    const ribbonDrop = new THREE.Mesh(ribbonDropGeo, markMat);
    ribbonDrop.position.set(ribbonX, bookH - .034, bookD / 2 + .012);
    ribbonDrop.rotation.x = -.04;
    const ribbonCharm = new THREE.Mesh(ribbonCharmGeo, goldTrimMat);
    ribbonCharm.position.set(ribbonX, bookH - .070, bookD / 2 + .015);
    disposables.push(markMat);

    // Soft refined breathing aura on the spine so special books stay subtly eye-catching without looking blocky
    const bookHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.glow, color: cfg.accent, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .22
    }));
    bookHalo.position.set(0, bookH * .54, bookD / 2 + .022);
    bookHalo.scale.setScalar(.24);

    grp.add(spine, backCov, pages, coverPivot, ribbonTop, ribbonDrop, ribbonCharm, bookHalo);
    grp.traverse(o => o.layers.set(1));
    dyn.add(grp);
    disposables.push(bookHalo.material);

    // Accurate, comfortable hit proxy centered on the book resting inside its bookshelf cubby
    const hit = addProxy(cfg.pos[0], cfg.pos[1] - .02, cfg.pos[2], .28, .34, .30, {
      bookId: cfg.id,
      activityTitle: `翻阅藏书 · ${cfg.title}`
    });

    books.push({
      cfg, grp, coverPivot, bookHalo, covMat, spineMat, hit,
      basePos: new THREE.Vector3(...cfg.pos),
      pullVec: new THREE.Vector3(...cfg.pullDir),
      baseRy: cfg.ry,
      openMix: 0,
      isOpen: false,
      ph: i * 1.1
    });
  }

  // =========================================================================
  // 8. INTERACTIVE BRONZE EAVE WIND CHIME + EXTRA COURTYARD PROP PROXIES
  // =========================================================================
  const chimePivot = new THREE.Group();
  chimePivot.position.set(-4.0, 3.25, -5.1);
  const chimeGroup = buildSubGroup(M, (b, f) => {
    f.cyl(b, 'paint', .008, .008, .28, 0, -.28, 0, { seg: 6, color: PALETTE.gold });
    f.cyl(b, 'paint', .095, .072, .16, 0, -.44, 0, { seg: 14, color: 0xb68b44 });
    f.torus(b, 'paint', .095, .012, 0, -.44, 0, { rx: Math.PI / 2, seg: 14, rseg: 5, color: PALETTE.gold });
    f.cyl(b, 'paint', .006, .006, .28, 0, -.72, 0, { seg: 6, color: 0xc23828 });
    f.box(b, 'paint', .055, .18, .008, 0, -.84, 0, { color: 0xd94432 });
    f.box(b, 'neonD', .040, .12, .012, 0, -.84, 0, { color: 0xffcf70, mul: 1.5 });
  });
  chimePivot.add(chimeGroup);
  chimePivot.traverse(o => o.layers.set(1));
  dyn.add(chimePivot);
  addProxy(-4.0, 2.25, -5.1, .52, .95, .52, {
    secretProp: 'windChime',
    activityTitle: '檐下青铜风铃 · 轻摇听清音'
  });

  // Extra interactive proxies on existing iconic courtyard landmarks!
  addProxy(-8.92, .48, -12.36, 1.25, .95, .58, {
    secretProp: 'guqin',
    activityTitle: '西斋古琴 · 轻拨一曲雨夜清商'
  });
  addProxy(-4.35, 0, 8.25, .92, 1.45, 1.05, {
    secretProp: 'lionWest',
    activityTitle: '雄狮戏绣球 · 轻抚纳福'
  });
  addProxy(.85, 0, 8.25, .92, 1.45, 1.05, {
    secretProp: 'lionEast',
    activityTitle: '雌狮护幼崽 · 摇尾问好'
  });
  addProxy(7.0, 0, 5.2, 1.12, 1.98, .78, {
    secretProp: 'vending',
    activityTitle: '赛博茶饮机 · 来罐冰镇桂花乌龙'
  });

  // Musical wave rings for Guqin interaction
  const waveRings = [];
  const waveGeo = new THREE.RingGeometry(.10, .14, 28);
  waveGeo.rotateX(-Math.PI / 2);
  disposables.push(waveGeo);
  const spawnMusicWaves = (x, y, z, col = 0x5ceeff) => {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 1 ? 0xffcf70 : col, transparent: true, opacity: .85,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
      const m = new THREE.Mesh(waveGeo, mat);
      m.position.set(x, y + i * .06, z);
      m.layers.set(1);
      dyn.add(m);
      waveRings.push({ m, mat, age: -i * .16 });
    }
  };

  // Interactive runtime state
  let armillaryBoost = 0;
  let crankSpin = 0;
  let chimeSwing = 0;
  let portalBoost = 0;
  let activeBookId = null;

  anim.push((t, dt, sw) => {
    // 1. Cyber Vortex Portal rotation & energy surge
    portalBoost = Math.max(0, portalBoost - dt * 1.2);
    vortexMat.uniforms.uBoost.value = portalBoost;
    ringOuter.rotation.z = -t * (.45 + portalBoost * 1.4) * sw;
    ringInner.rotation.z = t * (.78 + portalBoost * 2.1) * sw;
    ringInner.rotation.y = Math.sin(t * .7 * sw) * .25;
    for (let i = 0; i < shards.length; i++) {
      shards[i].rotation.x = t * 2.4 * sw + i;
      shards[i].rotation.y = t * 1.9 * sw + i;
    }
    portalLight.intensity = 22 + sw * (4 * Math.sin(t * 2.6) + portalBoost * 28);

    // 2. Floating Celestial Armillary Sphere
    armillaryBoost = Math.max(0, armillaryBoost - dt * .48);
    const armRate = (1 + armillaryBoost * 4.5) * sw;
    armillary.position.y = 1.38 + Math.sin(t * 1.4 * sw) * .065;
    r1.rotation.x = t * .55 * armRate;
    r1.rotation.y = t * .38 * armRate;
    r2.rotation.y = -t * .72 * armRate;
    r2.rotation.z = t * .46 * armRate;
    r3.rotation.x = -t * .88 * armRate;
    r3.rotation.z = -t * .62 * armRate;
    coreOct.rotation.y = t * 1.6 * armRate;
    coreOct.rotation.x = t * .9 * armRate;
    const coreScale = 1 + .14 * Math.sin(t * 3.2 * sw) + armillaryBoost * .35;
    coreOct.scale.setScalar(coreScale);
    coreHalo.scale.setScalar(.82 + armillaryBoost * .68);
    sanctLight1.intensity = 24 + armillaryBoost * 28 + sw * Math.sin(t * 2.1) * 3;

    // 3. Levitating Friend-Link Shrines
    for (const s of friendShrines) {
      s.floatGrp.position.y = s.baseY + Math.sin(t * 1.35 * sw + s.ph) * .055;
      s.ringMesh.rotation.z = t * .65 * sw + s.ph;
    }

    // 4. Rising Kongming Sky Lanterns
    for (let i = skyLanterns.length - 1; i >= 0; i--) {
      const kl = skyLanterns[i];
      kl.age += dt;
      kl.g.position.y += dt * .72 * (sw || 1);
      kl.g.position.x += Math.sin(t * 1.1 + kl.ph) * dt * .18 + kl.driftX * dt * .22;
      kl.g.position.z += Math.cos(t * .9 + kl.ph) * dt * .18 + kl.driftZ * dt * .22;
      kl.g.rotation.y += dt * .5;
      if (kl.age > 16) {
        disposeLantern(kl);
        skyLanterns.splice(i, 1);
      }
    }

    // 5. Gachapon crank spin
    if (crankSpin > 0) {
      crankPivot.rotation.z -= dt * 11 * Math.min(1, crankSpin);
      crankSpin = Math.max(0, crankSpin - dt * 1.1);
    }

    // 6. Bronze Eave Wind Chime sway
    chimeSwing = Math.max(0, chimeSwing - dt * .55);
    const sway = (Math.sin(t * 2.1) * .05 + Math.sin(t * 6.8) * chimeSwing * .36) * sw;
    chimePivot.rotation.z = sway;
    chimePivot.rotation.x = sway * .45;

    // 7. Pull-out 3D Interactive Books animation
    for (const b of books) {
      const target = b.cfg.id === activeBookId ? 1 : 0;
      b.openMix += (target - b.openMix) * Math.min(1, dt * 6.5);
      const e = b.openMix * b.openMix * (3 - 2 * b.openMix);
      b.grp.position.copy(b.basePos).addScaledVector(b.pullVec, e);
      b.grp.position.y += e * Math.sin(t * 2.4 * sw + b.ph) * .018;
      b.grp.rotation.y = b.baseRy + e * .38;
      b.grp.rotation.x = -e * .22;
      b.coverPivot.rotation.y = -e * 1.75; // Physically opens the book cover!
      b.bookHalo.material.opacity = .16 + .10 * Math.sin(t * 2.4 * sw + b.ph) + e * .38;
      b.covMat.emissiveIntensity = .14 + e * .55;
      b.spineMat.emissiveIntensity = .18 + e * .42;
    }

    // 8. Expanding musical / resonance wave rings
    for (let i = waveRings.length - 1; i >= 0; i--) {
      const w = waveRings[i];
      w.age += dt;
      if (w.age < 0) continue;
      const u = w.age / 1.35;
      if (u >= 1) {
        dyn.remove(w.m);
        w.mat.dispose();
        waveRings.splice(i, 1);
      } else {
        w.m.scale.setScalar(1 + u * 6.5);
        w.m.position.y += dt * .55;
        w.mat.opacity = (1 - u) * .82;
      }
    }
  });

  disposables.push({
    dispose() {
      while (skyLanterns.length) disposeLantern(skyLanterns.shift());
      while (waveRings.length) {
        const w = waveRings.pop();
        dyn.remove(w.m);
        w.mat.dispose();
      }
    }
  });

  return {
    hitProxies: extraHitProxies,
    friends: FRIEND_LINKS,
    books: INTERACTIVE_BOOKS,
    fortunes: FORTUNES,
    spawnMusicWaves,
    launchSkyLantern,
    setActiveBook(id) {
      activeBookId = id || null;
    },
    triggerPortalPulse() {
      portalBoost = 1.4;
      spawnMusicWaves(px, .45, pz, 0x35e8ff);
    },
    triggerArmillary() {
      armillaryBoost = 1.8;
      spawnMusicWaves(scx, 1.25, scz, 0xffd268);
    },
    triggerWishingTree(opts = {}) {
      launchSkyLantern(opts);
      spawnMusicWaves(wtx, 1.4, wtz, opts.color ?? 0xffb854);
    },
    triggerGachapon() {
      crankSpin = 1.8;
      spawnMusicWaves(gx, .95, gz, 0xff70d0);
      return FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
    },
    triggerWindChime() {
      chimeSwing = 1.5;
      spawnMusicWaves(-4.0, 2.55, -5.1, 0xffcf70);
    },
    triggerGuqin(colorHex = 0x5ceeff) {
      spawnMusicWaves(-8.92, 1.28, -12.36, colorHex);
    },
    triggerTeaCeremonyFx(colorHex = 0xffcf70) {
      spawnMusicWaves(-2.0, .92, -9.2, colorHex);
    },
    triggerLion(side) {
      const lx = side === 'west' ? -4.35 : .85;
      spawnMusicWaves(lx, .75, 8.25, 0xffcf70);
    },
    triggerVending(colorHex = 0x35e8ff) {
      spawnMusicWaves(7.0, 1.15, 5.55, colorHex);
    }
  };
}
