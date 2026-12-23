import fs from "fs";

const stub = `
const document={querySelector:()=>null,querySelectorAll:()=>([]),addEventListener:()=>{},body:{appendChild(){},removeChild(){}},createElement:()=>({style:{}})};
const window={devicePixelRatio:1,addEventListener:()=>{},isSecureContext:false};
const navigator={};
const localStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
`;
const code = fs.readFileSync("assets/data.js", "utf8") + "\n" + fs.readFileSync("assets/engine.js", "utf8");
const api = new Function(stub + code + "\nreturn {analyze,renderScript,STYLE_ORDER,STYLES,verdictOf,fmtTime};")();

const DEMO = `第二天一早，周岚照常做早饭。她把碗放在桌上，才看见许征的椅子还是空的。她说了一句“等他起来再热”，然后自己先坐下，一口没动。
许征回来的时候已经中午。他外套上有股陌生的香水味。周岚没问，只是把他的外套挂在最外面，像是要让它晾着。
饭桌上，许征提起要卖掉老房子。周岚的筷子停在半空。她说那是我妈留下的。许征说，妈走的时候欠的钱，是我们一起还的。
两个人从卖房子吵到十年前的那场手术。周岚质问他为什么当年签字之前不打一个电话。许征拍了下桌子，说打了，你关机。
客厅安静下来。孩子从房间里探出头，又缩回去。周岚起身去洗碗，水开得很大，盖住了她的声音。
徐岸是下午来的。他提着水果，进门先看了一眼走廊尽头那扇关着的门。他说路过，顺便看看。周岚给他倒水，他说不用，站着就好。
徐岸走之前，从包里拿出一张旧照片放在桌上。照片上是三个人，站在老房子门口。周岚认出中间那个是她妈，两边是徐岸和一个她不认识的年轻女人。
“你妈走之前，让我在你最撑不住的时候再给你。”徐岸说。
周岚把照片翻过来。背面有一行字，字迹是她妈的：房子别卖，里面有你不知道的东西。
那天夜里，许征在阳台上抽了一整包烟。周岚在客厅把照片看了很久，最后走进储物间，搬开了那口旧箱子。箱子底下压着一个信封，和一个不属于这个家的钥匙。
她抬头的时候，许征就站在门口。两个人都没有说话。`;

const meta = { drama: "暗涌", ep: "第7集", minutes: 5, wpm: 320, beats: 0 };
const d = api.analyze(DEMO, meta);
if (!d) throw new Error("analyze 返回空");

console.log(`节拍 ${d.beats.length} / 字数 ${d.totalLen} / 主色 ${d.mainTone} / 反转点 ${d.twistCount}`);
console.log("时间轴: " + d.beats.map(b => api.fmtTime(b.start) + "→" + api.fmtTime(b.end)).join("  "));
console.log("定位: " + api.verdictOf(d, meta));
console.log("");

for (const s of api.STYLE_ORDER) {
  const rs = api.renderScript(s, meta, d);
  console.log("===== " + rs.name + " · " + rs.words + " 字 =====");
  console.log("标题: " + rs.titles[0]);
  console.log("钩子: " + rs.hook);
  rs.sections.slice(0, 2).forEach(x => {
    console.log(`[${x.time}] ${x.head}（${x.tone}）`);
    x.paras.forEach(p => console.log("  " + p.replace(/<[^>]+>/g, "")));
  });
  console.log("");
}

// 边界：极短文本
console.log("极短文本: " + JSON.stringify(api.analyze("他走了。她哭了。", meta)));
// 边界：单段无标点
const d2 = api.analyze("这是一段没有任何标点的超长剧情描述用来测试分段逻辑是否会把整段当成一个节拍处理而没有崩溃", meta);
console.log("无标点文本 → 节拍数 " + (d2 ? d2.beats.length : "null"));
