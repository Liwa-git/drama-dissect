/* =========================================================
   拆剧台 · 拆解引擎
   输入一段剧情文本，输出结构化的节拍、情绪曲线与多风格成稿。
   依赖 data.js（LEX / STYLES / FUNC ...）。
   ========================================================= */

/* ---------------- 基础工具 ---------------- */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const clamp = (v,a,b)=>Math.min(b,Math.max(a,v));
const esc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

function pick(arr,seed){
  if(typeof arr==="string") return arr;
  if(!arr || !arr.length) return "";
  return arr[Math.abs(seed)%arr.length];
}
function hash(str){
  let h=2166136261;
  for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619); }
  return Math.abs(h);
}
function fmtTime(sec){
  sec=Math.max(0,Math.round(sec));
  const m=Math.floor(sec/60), s=sec%60;
  return String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");
}
let toastTimer=null;
function toast(msg){
  const t=$("#toast");
  if(!t) return;
  t.textContent=msg; t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>t.classList.remove("show"),1900);
}

/* ---------------- 情绪打分 ---------------- */
function scoreText(t){
  const o={};
  for(const k in LEX){
    let c=0;
    for(const w of LEX[k]){
      let i=-1;
      while((i=t.indexOf(w,i+1))!==-1) c++;
    }
    o[k]=c;
  }
  return o;
}
function weigh(sc){
  let s=0;
  for(const k in sc) s+=sc[k]*(TONE_W[k]||1);
  return s;
}
function dominant(sc){
  let best="flat", bv=0;
  for(const k in sc){
    if(k==="twist" && sc.twist<2) continue;   // 单个反转词不算“翻面”
    const v=sc[k]*(TONE_W[k]||1);
    if(v>bv){ bv=v; best=k; }
  }
  return bv===0?"flat":best;
}

/* ---------------- 分段 ---------------- */
function splitSentences(text){
  let parts = text
    .replace(/\r/g,"")
    .replace(/[ \t]+/g," ")
    .split(/(?<=[。！？!?…；;\n])/g)
    .map(s=>s.trim())
    .filter(s=>s.replace(/[。！？!?…；;\s]/g,"").length>1);
  if(parts.length<4){
    parts = text.split(/[，,]/).map(s=>s.trim()).filter(s=>s.length>1).map(s=>s+"，");
  }
  return parts;
}

function buildBeats(sentences, wantBeats){
  const total = sentences.join("").length;
  const target = wantBeats>0 ? wantBeats : clamp(Math.round(total/270)+3, 5, 14);
  const per = Math.max(26, Math.ceil(total/target));
  const SCENE = /^(与此同时|此时|同一时间|另一边|镜头一转|画面一转|转场|次日|第二天|当晚|夜里|深夜|凌晨|几天后|一周后|半个月后|三个月后|一年后|若干年后|回到|闪回|回忆)/;

  const raw=[]; let cur=[], len=0;
  for(const s of sentences){
    if(cur.length && (len>=per || SCENE.test(s))){ raw.push(cur); cur=[]; len=0; }
    cur.push(s); len+=s.length;
  }
  if(cur.length) raw.push(cur);

  // 过长的段再对半拆一刀
  const out=[];
  for(const grp of raw){
    if(grp.join("").length > per*2.2 && grp.length>2){
      const mid=Math.ceil(grp.length/2);
      out.push(grp.slice(0,mid)); out.push(grp.slice(mid));
    } else out.push(grp);
  }
  // 不足 12 字的碎块并回上一段
  const merged=[];
  for(const g of out){
    const t=g.join("");
    if(t.length<12 && merged.length){ merged[merged.length-1]=merged[merged.length-1].concat(g); }
    else merged.push(g);
  }
  return merged;
}

function bestSentence(grp, keys){
  let best=grp[0], bv=-1;
  for(const s of grp){
    let v=0;
    for(const k of keys){ for(const w of LEX[k]){ if(s.indexOf(w)!==-1) v+=2; } }
    v += Math.min(s.length,60)/90;
    if(v>bv){ bv=v; best=s; }
  }
  return best;
}

/* ---------------- 主分析 ---------------- */
function analyze(rawText, opt){
  const text = (rawText||"").trim();
  if(text.replace(/\s/g,"").length < 20) return null;

  const sentences = splitSentences(text);
  const groups = buildBeats(sentences, opt.beats);

  const beats = groups.map((grp,i)=>{
    const t = grp.join("");
    const sc = scoreText(t);
    const tone = dominant(sc);
    const inten = clamp(weigh(sc)/Math.max(6, t.length/16) + 0.12, 0.08, 1);
    return {
      i, text:t, sentences:grp, sc, tone, inten, len:t.length,
      best: bestSentence(grp, [tone,"twist","sus"]),
      twistLine: bestSentence(grp, ["twist"]),
      quote: bestSentence(grp, [tone])
    };
  });

  // 时间轴：按字数权重把成片时长分配到各节拍
  const totalLen = beats.reduce((a,b)=>a+b.len,0);
  const totalSec = opt.minutes*60;
  let acc=0;
  beats.forEach(b=>{
    b.start = totalSec*(acc/totalLen);
    acc += b.len;
    b.end = totalSec*(acc/totalLen);
  });

  // 四类关键点：在原始句子上找分数最高的那句，并回填所属节拍的时间码
  const findTop = keys => {
    let best="", bv=-1;
    sentences.forEach(s=>{
      let v=0;
      for(const k of keys){ for(const w of LEX[k]){ if(s.indexOf(w)!==-1) v+=2; } }
      v += Math.min(s.length,50)/120;
      if(v>bv){ bv=v; best=s; }
    });
    let start=0;
    for(const b of beats){
      if(b.sentences.indexOf(best)!==-1){ start=b.start; break; }
    }
    return { text:best, time:fmtTime(start) };
  };

  const keyTwist = findTop(["twist"]);
  const keyClash = findTop(["clash","tense"]);
  const keyFeel  = findTop(["sad","warm"]);
  const keySus   = findTop(["sus"]);

  // 全集定位
  const toneCount = {};
  beats.forEach(b=>toneCount[b.tone]=(toneCount[b.tone]||0)+1);
  const mainTone = Object.keys(toneCount).sort((a,b)=>toneCount[b]-toneCount[a])[0] || "flat";
  const avgInten = beats.reduce((a,b)=>a+b.inten,0)/beats.length;
  const twistCount = beats.filter(b=>b.sc.twist>0).length;

  return {
    beats, totalLen, sentences,
    key:{ twist:keyTwist, clash:keyClash, feel:keyFeel, sus:keySus },
    mainTone, avgInten, twistCount
  };
}

function verdictOf(d, meta){
  const pace = d.avgInten>0.62 ? "整体强度偏高，几乎不留喘息"
             : d.avgInten>0.38 ? "强度中等，松紧交替"
             : "整体偏平缓，靠情绪而不是事件推进";
  const twistTxt = d.twistCount>=2 ? `全段有 ${d.twistCount} 处信息翻转，适合做预告式开场`
                 : d.twistCount===1 ? "只有一处关键翻转，要把它留到中段抖出来"
                 : "几乎没有硬反转，得靠人物和细节撑住";
  return `这一集的主色是「${TONE_CN[d.mainTone]}」，${pace}；${twistTxt}。共切成 ${d.beats.length} 个可独立成段的节拍，${meta.minutes} 分钟成片平均每节 ${(meta.minutes*60/d.beats.length).toFixed(1)} 秒。`;
}

/* ---------------- 文本摘取 ---------------- */
function clean(s){
  return s.replace(/^[“”"'「」『』\s]+|[“”"'「」『』\s]+$/g,"")
          .replace(/\n/g," ")
          .replace(/[。！？…，、；：]+$/,"");
}
function summaryOf(b){
  let s = clean(b.best);
  if(s.length>62) s = s.slice(0,62)+"…";
  return s+"。";
}
function quoteOf(b){
  let s = clean(b.quote);
  if(s.length>46) s = s.slice(0,46)+"…";
  return "「"+s+"」";
}
function altOf(b){
  const bb = clean(b.best), bq = clean(b.quote);
  const other = b.sentences.find(s=>{
    const c = clean(s);
    return c.length>6 && c!==bb && c!==bq;
  });
  if(!other) return "";
  let s = clean(other);
  if(s.length>52) s = s.slice(0,52)+"…";
  return s;
}

/* ---------------- 句式池 ---------------- */
const HOOK_TAIL = ["而真正让局面失控的，是下一段。","别急，重头还在后面。","下一秒，这层平静就被撕开了。"];
const EMP_TAIL  = ["故事还在往下走，可有些东西，从这一刻起就已经不一样了。","后来他们都以为这件事过去了，其实没有。","有些裂缝，就是从这样一句轻描淡写开始的。"];
const CHAR_READ = [
  "注意他处理这件事的顺序——先解决情绪，再解决事情。这是长期在不安里生活的人才有的本能：先让自己看起来没事，事情才有得谈。",
  "他的反应全在防守，不在进攻。真有底气的人，不需要把话说这么满。",
  "看他先看谁。人在最慌的时候，视线会自己跑向最在意的那个人。"
];
const ANA_TAIL  = [
  "这一段没有给任何解释性的镜头，判断权全交给观众。",
  "它把因果关系剪掉了，只留下反应——中间的线，观众得自己接上。",
  "镜头没有替人物辩解，也没有审判他，这种中立是刻意的。"
];
const ALT_NOTE = [
  "它在这里没有解释，只是摆着——但观众怎么理解前面，全被它决定了。",
  "这句看似随手，其实是整段的支点：信息靠它落位，情绪也靠它兜住。",
  "把它单独拎出来听，味道完全不一样——话是说给对面那个人，也是说给观众。"
];

/* ---------------- 标题 / 封面 / 钩子 ---------------- */
function buildTitles(style, meta, d){
  const {drama, ep} = meta;
  const twist = d.key.twist.text.replace(/[。！？…，、；]$/g,"");
  const short = twist.length>18 ? twist.slice(0,18).replace(/[，、。；]$/,"")+"…" : twist;
  const num = ep.replace(/[^0-9]/g,"") || "";
  const T = {
    hook: [
      `${drama}${ep}：${short}｜这一刀藏到最后才落`,
      `看到第${num||"几"}分钟我才反应过来，${drama}这集在骗我`,
      `${drama}${ep}最狠的一句台词，只有六个字`,
      `以为看懂了？${drama}${ep}把前面全推翻了`,
      `${drama}${ep}：所有人都在演，只有他信了`
    ],
    analysis: [
      `${drama}${ep}拉片：一场戏里埋了三层信息差`,
      `拆解${drama}${ep}：留白比台词更狠`,
      `${drama}${ep}调度分析：为什么这场戏必须一镜到底`,
      `${drama}${ep}：伏笔从第一个镜头就开始了`,
      `${drama}${ep}结构复盘：三段式如何收口`
    ],
    roast: [
      `${drama}${ep}：编剧你出来，我们聊聊`,
      `看完${drama}${ep}，我血压和弹幕一起上去了`,
      `${drama}${ep}迷惑行为大赏，第一名的操作我看不懂`,
      `${drama}${ep}：全剧最会演的是道具`,
      `${drama}${ep}观后感：我笑得很礼貌`
    ],
    empathy: [
      `${drama}${ep}：有些告别，真的没有台词`,
      `${drama}${ep}里那个转身，我看哭了三次`,
      `如果你也当过那个先低头的人，这集别一个人看`,
      `${drama}${ep}：我们都以为自己在等一个答案`,
      `${drama}${ep}：最难的是把日子过下去`
    ],
    character: [
      `${drama}${ep}：他所有的退让，都是算过的`,
      `${drama}${ep}人物拆解：攻击性最强的人最怕被看穿`,
      `${drama}${ep}：他为什么不肯问那一句`,
      `${drama}${ep}：一个用体面活命的人`,
      `${drama}${ep}：他的善良是有条件的`
    ],
    brief: [
      `${drama}${ep}三分钟看完：${d.twistCount>=2?"两次反转":"一次反转"}改变了所有人`,
      `${drama}${ep}剧情梳理：四个关键节点`,
      `${drama}${ep}完整剧情+隐藏细节，一次讲清`,
      `${drama}${ep}速览：谁在说谎，谁在替谁扛`,
      `${drama}${ep}全剧情拆解，结尾有个细节别错过`
    ]
  };
  return T[style] || T.hook;
}

function coverOf(style, meta, d){
  const map = {
    hook:      `${meta.drama}${meta.ep}｜最高能的一段，只有 ${Math.round(d.beats.length*0.6)} 秒`,
    analysis:  `拉片 · ${meta.drama}${meta.ep}｜信息差从第 1 场就开始了`,
    roast:     `${meta.drama}${meta.ep}｜建议边看边备降压药`,
    empathy:   `${meta.drama}${meta.ep}｜建议一个人安静地看完`,
    character: `人物拆解 · ${meta.drama}${meta.ep}｜他不是坏人，他只是怕`,
    brief:     `${meta.drama}${meta.ep}｜全部关键剧情 + ${d.beats.length} 个节点`
  };
  return map[style] || map.hook;
}

function hookLineOf(style, meta, d){
  const tw = d.key.twist.text.replace(/[。！？…]$/g,"");
  const twShort = tw.length>38 ? tw.slice(0,38)+"…" : tw;
  const su = d.key.sus.text.replace(/[。！？…]$/g,"");
  const suShort = su.length>38 ? su.slice(0,38)+"…" : su;
  const map = {
    hook:      `「${twShort}」——就这一句，把前面二十分钟全推翻了。`,
    analysis:  `先看一个细节：${suShort}。这一集所有的调度，都在为这句话服务。`,
    roast:     `开场先声明：${twShort}。好，现在我们可以开始笑了。`,
    empathy:   `有一句话我反复听了很多遍：${twShort}。`,
    character: `先把结论放这：${twShort}。接下来我们看这个结论是怎么被逼出来的。`,
    brief:     `这集的核心其实一句话：${twShort}。下面按时间顺序拆开讲。`
  };
  return map[style] || map.hook;
}

/* ---------------- 分节正文 ---------------- */
function beatHead(style, b){
  const st = STYLES[style];
  const base = st.head[b.tone] || "推进";
  if(style==="analysis") return `第 ${b.i+1} 场 · ${base}`;
  if(style==="brief")    return `${b.i+1}. ${base}`;
  if(style==="character")return `第 ${b.i+1} 段 · ${base}`;
  return base;
}

function beatBody(style, b, meta, d, seed){
  const st = STYLES[style];
  const pool = st.tone[b.tone] || st.tone.flat;
  const line = pick(pool, seed + b.i*7);
  const sum = summaryOf(b);
  const q = quoteOf(b);
  const alt = altOf(b);
  const isLast = b.i === d.beats.length-1;
  const idx = b.i;

  if(style==="hook"){
    const arr = [`先说这一段：${sum}`];
    if(alt) arr.push(`紧跟着还有一句：${alt}。${line}`);
    else arr.push(line);
    if(b.sc.twist>=2) arr.push(`<b>这里是整集的分水岭</b>：从这里开始，前面所有你以为的“事实”，都得重新过一遍。`);
    if(!isLast) arr.push(pick(HOOK_TAIL, seed+idx));
    return arr;
  }

  if(style==="analysis"){
    const arr = [`【原片】${q}`, FUNC[b.tone]];
    if(alt) arr.push(`顺带留意这一句：${alt}。${pick(ALT_NOTE, seed+idx)}`);
    arr.push(pick(ANA_TAIL, seed+idx));
    return arr;
  }

  if(style==="roast"){
    const arr = [`${sum}（此处应有掌声，或者报警电话。）`, line];
    if(alt) arr.push(`哦对了，还有一句更绝的：${alt}。编剧写的时候是不是在憋笑。`);
    if(b.sc.twist>=2) arr.push(`行，前面十几分钟当我白看。编剧：都埋好了。观众：你早说你埋的是雷啊。`);
    return arr;
  }

  if(style==="empathy"){
    const arr = [`如果你也经历过——${sum}`, line];
    if(alt) arr.push(`那句话是这么说的：${alt}。轻得像日常，可分量一点都不轻。`);
    if(!isLast) arr.push(pick(EMP_TAIL, seed+idx));
    return arr;
  }

  if(style==="character"){
    const arr = [`把镜头停在这里：${sum}`, pick(CHAR_READ, seed+idx)];
    if(alt) arr.push(`再看这一句：${alt}。它的信息量不在内容，在于他选择在这个时候说。`);
    return arr;
  }

  const arr = [`${sum}`, `一句话：${line}`];
  if(alt) arr.push(`细节：${alt}。`);
  if(b.sc.twist>=2) arr.push(`<b>关键转折</b>：这里信息揭晓，前面所有铺垫在此收束。`);
  return arr;
}

function tagsOf(style, meta){
  const base = ["#剧集解说","#影视解说","#一口气看完"];
  const extra = {
    hook:["#高能片段","#追剧推荐","#结局反转"],
    analysis:["#拉片","#镜头语言","#剧作分析"],
    roast:["#吐槽","#迷惑行为","#观后感"],
    empathy:["#情感共鸣","#意难平","#成年人的崩溃"],
    character:["#人物分析","#角色弧光","#人性"],
    brief:["#剧情梳理","#三分钟看完","#追剧"]
  }[style] || [];
  return [...new Set(["#"+meta.drama.replace(/\s/g,""), ...base, ...extra])];
}

/* ---------------- 成稿 ---------------- */
function renderScript(style, meta, d){
  const st = STYLES[style];
  const seed = hash(style + meta.drama + d.beats.length);
  const titles = buildTitles(style, meta, d);
  const cover = coverOf(style, meta, d);
  const hook = hookLineOf(style, meta, d);
  const sections = d.beats.map(b=>({
    time: fmtTime(b.start),
    head: beatHead(style, b),
    tone: TONE_CN[b.tone],
    paras: beatBody(style, b, meta, d, seed)
  }));
  const plain = s => s.replace(/<[^>]+>/g,"");
  return {
    style, name:st.name, icon:st.icon, color:st.color, desc:st.desc,
    titles, cover, hook, sections,
    outro: OUTRO[style],
    tags: tagsOf(style, meta),
    words: sections.reduce((a,s)=>a+s.paras.map(plain).join("").length,0) + hook.length + OUTRO[style].length
  };
}
