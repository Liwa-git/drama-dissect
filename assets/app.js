/* =========================================================
   拆剧台 · 界面与交互
   依赖 data.js / engine.js
   ========================================================= */

const state = {
  mode: "paste",
  styles: new Set(["hook","analysis"]),
  api: { base:"", model:"", key:"" },
  activeTab: 0
};

/* ---------------- 状态与设置 ---------------- */
function readAPI(){
  try{
    const s = JSON.parse(localStorage.getItem("dj_api")||"{}");
    state.api = { base:s.base||"", model:s.model||"", key:s.key||"" };
  }catch(e){ state.api={base:"",model:"",key:""}; }
  $("#apiBase").value = state.api.base;
  $("#apiModel").value = state.api.model;
  $("#apiKey").value = state.api.key;
  paintApiState();
}
function paintApiState(){
  const el=$("#apiState");
  if(state.api.base && state.api.key){
    el.innerHTML = `已接入：<b style="color:#5fbf9c">${esc(state.api.model||"默认模型")}</b> · 剧名模式可用`;
  }else{
    el.innerHTML = `未接入：剧名模式将输出「结构提纲」而非完整文本稿。`;
  }
}

function paintChips(){
  const box=$("#styleChips");
  box.innerHTML = STYLE_ORDER.map(k=>{
    const s=STYLES[k];
    const on=state.styles.has(k);
    return `<button class="chip ${on?"on":""}" data-style="${k}" style="${on?`background:linear-gradient(135deg,${s.color},${s.color}bb);`:""}"><i class="dot" style="background:${on?'#141019':s.color}"></i>${s.name}</button>`;
  }).join("");
  box.querySelectorAll(".chip").forEach(el=>{
    el.onclick=()=>{
      const k=el.dataset.style;
      if(state.styles.has(k)){
        if(state.styles.size===1) return toast("至少留一种风格");
        state.styles.delete(k);
      } else state.styles.add(k);
      paintChips();
    };
  });
}

/* ---------------- 渲染 ---------------- */
function drawCurve(d){
  const cv=$("#curve");
  if(!cv || !cv.clientWidth) return;
  const dpr=window.devicePixelRatio||1;
  const w=cv.clientWidth, h=120;
  cv.width=w*dpr; cv.height=h*dpr;
  const ctx=cv.getContext("2d");
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);

  const pad=6, n=d.beats.length;
  const xs = i => pad + (w-pad*2)*(n===1?0.5:i/(n-1));
  const ys = v => h-pad - (h-pad*2)*v;

  ctx.strokeStyle="rgba(255,255,255,.06)"; ctx.lineWidth=1;
  for(let i=1;i<4;i++){ ctx.beginPath(); ctx.moveTo(0,h*i/4); ctx.lineTo(w,h*i/4); ctx.stroke(); }

  const grad=ctx.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,"rgba(233,180,92,.34)");
  grad.addColorStop(1,"rgba(226,104,140,.02)");
  ctx.beginPath();
  ctx.moveTo(xs(0), ys(d.beats[0].inten));
  d.beats.forEach((b,i)=>{ if(i>0) ctx.lineTo(xs(i),ys(b.inten)); });
  ctx.lineTo(xs(n-1),h-pad); ctx.lineTo(xs(0),h-pad); ctx.closePath();
  ctx.fillStyle=grad; ctx.fill();

  ctx.beginPath();
  d.beats.forEach((b,i)=>{ i?ctx.lineTo(xs(i),ys(b.inten)):ctx.moveTo(xs(i),ys(b.inten)); });
  ctx.strokeStyle="#e9b45c"; ctx.lineWidth=2; ctx.lineJoin="round"; ctx.stroke();

  d.beats.forEach((b,i)=>{
    const c = b.sc.twist>0 ? "#e2688c" : b.tone==="sad" ? "#9a86e8" : b.tone==="warm" ? "#5fbf9c" : "#e9b45c";
    ctx.beginPath(); ctx.arc(xs(i),ys(b.inten), b.sc.twist>0?4:2.8, 0, Math.PI*2);
    ctx.fillStyle=c; ctx.fill();
    ctx.strokeStyle="rgba(11,10,15,.9)"; ctx.lineWidth=1.4; ctx.stroke();
  });
}

function renderOverview(meta, d){
  return `<div class="overview">
    <div class="panel ovcard">
      <div class="ovtitle">${esc(meta.drama)} · ${esc(meta.ep)}</div>
      <div class="ovsub">${d.beats.length} BEATS / ${d.totalLen} CHARS / ${meta.minutes} MIN</div>
      <div class="stats">
        <div class="stat"><div class="n">${d.beats.length}</div><div class="t">节拍</div></div>
        <div class="stat"><div class="n">${d.totalLen}</div><div class="t">素材字数</div></div>
        <div class="stat"><div class="n">${d.twistCount}</div><div class="t">反转点</div></div>
        <div class="stat"><div class="n">${Math.round(d.avgInten*100)}</div><div class="t">平均强度</div></div>
      </div>
      <div class="verdict">${verdictOf(d, meta)}</div>
    </div>
    <div class="panel chartcard">
      <div style="font-size:11px;letter-spacing:.16em;color:#6f6b80;margin-bottom:6px">情绪曲线 / TENSION CURVE</div>
      <canvas id="curve"></canvas>
      <div class="chartlegend"><span>00:00</span><span>${fmtTime(meta.minutes*60)}</span></div>
    </div>
  </div>`;
}

function renderKeys(d){
  const it=(label,c,txt,time)=>`<div class="key"><div class="kt"><i style="background:${c}"></i>${label}<span style="margin-left:auto;font-family:var(--mono);color:#4e4a5c">${time}</span></div><div class="kv">${esc(txt)}</div></div>`;
  return `<div class="keys">
    ${it("最大反转","#e2688c",d.key.twist.text,d.key.twist.time)}
    ${it("核心冲突","#e9b45c",d.key.clash.text,d.key.clash.time)}
    ${it("情感落点","#9a86e8",d.key.feel.text,d.key.feel.time)}
    ${it("悬念钩子","#6fb6e8",d.key.sus.text,d.key.sus.time)}
  </div>`;
}

function renderScriptSheet(rs){
  const st=STYLES[rs.style];
  return `<div class="sheet">
    <div class="sheet-head">
      <div class="ico" style="color:${st.color}">${st.icon}</div>
      <div class="meta">
        <h2>${st.name}</h2>
        <div class="desc">${st.desc}</div>
      </div>
      <div class="acts">
        <button class="btn-mini" data-copy="${rs.style}">复制这一版</button>
        <button class="btn-mini" data-md="${rs.style}">导出 MD</button>
      </div>
    </div>

    <div class="sec">
      <div class="sec-t">标题备选</div>
      <div class="titles">${rs.titles.map((t,i)=>`<div class="tline"><span class="idx">0${i+1}</span><span>${esc(t)}</span></div>`).join("")}</div>
    </div>

    <div class="sec">
      <div class="sec-t">封面文案</div>
      <div class="p">${esc(rs.cover)}</div>
    </div>

    <div class="sec">
      <div class="sec-t">开场钩子（前 3 秒）</div>
      <div class="p">${esc(rs.hook)}</div>
    </div>

    <div class="sec">
      <div class="sec-t">分节正文</div>
      ${rs.sections.map(s=>`<div class="beat">
        <div class="beat-h">
          <span class="beat-time">${s.time}</span>
          <span class="beat-name">${esc(s.head)}</span>
          <span class="beat-tone">${s.tone}</span>
        </div>
        ${s.paras.map(p=>`<div class="p">${p}</div>`).join("")}
      </div>`).join("")}
    </div>

    <div class="sec">
      <div class="sec-t">结尾引导</div>
      <div class="p">${esc(rs.outro)}</div>
    </div>

    <div class="sec">
      <div class="sec-t">话题标签</div>
      <div class="tags">${rs.tags.map(t=>`<span class="tagpill">${esc(t)}</span>`).join("")}</div>
    </div>
  </div>`;
}

function renderAll(res){
  const {meta, d, scripts} = res;
  const out=$("#out");
  const tabs = scripts.map((s,i)=>{
    const c=STYLES[s.style].color;
    const bg = i===state.activeTab ? `background:linear-gradient(135deg,${c},${c}bb);` : "";
    return `<button class="tab ${i===state.activeTab?"on":""}" data-tab="${i}" style="${bg}">${STYLES[s.style].icon} ${STYLES[s.style].name}<span style="opacity:.6;font-family:var(--mono);font-size:11px">${s.words}字</span></button>`;
  }).join("");
  out.innerHTML = renderOverview(meta,d) + renderKeys(d)
    + `<div class="tabs">${tabs}</div><div id="sheetWrap">${renderScriptSheet(scripts[state.activeTab])}</div>`;
  drawCurve(d);
  bindResultEvents(res);
}

function bindResultEvents(res){
  $$(".tab").forEach(el=>{
    el.onclick=()=>{ state.activeTab=+el.dataset.tab; renderAll(res); };
  });
  $$("[data-copy]").forEach(btn=>{
    btn.onclick=()=>{
      const rs = res.scripts.find(s=>s.style===btn.dataset.copy);
      copyText(toMarkdown(rs, res.meta));
      toast("已复制 "+rs.name+" 全文");
    };
  });
  $$("[data-md]").forEach(btn=>{
    btn.onclick=()=>{
      const rs = res.scripts.find(s=>s.style===btn.dataset.md);
      download(`${res.meta.drama}${res.meta.ep}_${rs.name}.md`, toMarkdown(rs, res.meta));
    };
  });
}

/* ---------------- 导出 ---------------- */
const stripTags = s => s.replace(/<[^>]+>/g,"");

function toMarkdown(rs, meta){
  const lines=[];
  lines.push(`# ${meta.drama} ${meta.ep}｜${rs.name} 解说稿`);
  lines.push("");
  lines.push("## 标题备选");
  rs.titles.forEach((t,i)=>lines.push(`${i+1}. ${t}`));
  lines.push("");
  lines.push("## 封面文案");
  lines.push(rs.cover);
  lines.push("");
  lines.push("## 开场钩子");
  lines.push(rs.hook);
  lines.push("");
  lines.push("## 分节正文");
  rs.sections.forEach(s=>{
    lines.push("");
    lines.push(`### [${s.time}] ${s.head}（${s.tone}）`);
    s.paras.forEach(p=>{ lines.push(stripTags(p)); lines.push(""); });
  });
  lines.push("");
  lines.push("## 结尾引导");
  lines.push(rs.outro);
  lines.push("");
  lines.push("## 话题标签");
  lines.push(rs.tags.join(" "));
  return lines.join("\n");
}

function copyText(txt){
  if(navigator.clipboard && window.isSecureContext){
    navigator.clipboard.writeText(txt).catch(()=>fallbackCopy(txt));
  } else fallbackCopy(txt);
}
function fallbackCopy(txt){
  const ta=document.createElement("textarea");
  ta.value=txt; ta.style.position="fixed"; ta.style.opacity="0";
  document.body.appendChild(ta); ta.select();
  try{ document.execCommand("copy"); }catch(e){ toast("复制失败，请手动选择"); }
  document.body.removeChild(ta);
}
function download(name, txt){
  const blob=new Blob([txt],{type:"text/markdown;charset=utf-8"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },200);
  toast("已导出 "+name);
}

/* ---------------- 大模型 ---------------- */
const AI_SYS = `你是一位资深电视剧解说编剧，擅长把剧集剧情拆成可开拍的口播脚本。文风要求：口语、具体、有画面感，不说空话套话。严格按用户给的结构输出，不要额外解释。`;

function aiUserPrompt(style, meta, srcText){
  const st=STYLES[style];
  let base = `请为剧集《${meta.drama}》${meta.ep}写一版「${st.name}」风格的详细解说稿。\n风格要求：${st.desc}\n成片时长约 ${meta.minutes} 分钟，语速约 ${meta.wpm} 字/分钟。\n`;
  if(srcText && srcText.trim().length>30){
    base += `\n可用剧情素材如下（必须以此为准，不要编造素材里没有的人物和事件）：\n"""\n${srcText.slice(0,6000)}\n"""\n`;
  }else{
    base += `\n请基于你对这部剧的已有认知来写；如果无法确认具体剧情，就写通用但具体可信的剧情走向，并在开头用一行注明「剧情基于公开资料整理，请核对」。\n`;
  }
  base += `\n输出格式（用 Markdown）：\n## 标题备选\n5 条，每条不超过 24 字，带钩子。\n## 封面文案\n1 条。\n## 开场钩子\n3 秒内抓住人的一段，不超过 60 字。\n## 分节正文\n按【时间码】小节标题 + 正文 的形式，6~10 节，每节 120~200 字，要具体到人物动作和台词。\n## 结尾引导\n一段，引导评论互动。\n## 话题标签\n8 个。`;
  return base;
}

async function callAI(messages){
  const base=(state.api.base||"").replace(/\/+$/,"");
  const res=await fetch(base+"/chat/completions",{
    method:"POST",
    headers:{ "Content-Type":"application/json", "Authorization":"Bearer "+state.api.key },
    body:JSON.stringify({
      model: state.api.model || "deepseek-chat",
      messages,
      temperature:0.85,
      max_tokens:2600
    })
  });
  if(!res.ok){
    const t=await res.text().catch(()=>"");
    throw new Error("接口返回 "+res.status+" "+(t.slice(0,120)||""));
  }
  const j=await res.json();
  const txt=j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if(!txt) throw new Error("接口未返回内容");
  return txt.trim();
}

/* ---------------- 剧名模式：结构提纲 ---------------- */
function frameworkScript(style, meta){
  const st=STYLES[style];
  const secs=[
    ["00:00","开场钩子","用一句反常识的判断开场，直接给出本集最大的信息点，不要铺垫。"],
    ["00:12","背景一句带过","人物是谁、关系是什么、上一集留下了什么，控制在一句话内。"],
    ["00:35","第一个节点","本集第一个改变局面的动作。写清：谁做了什么 → 谁受影响。"],
    ["01:20","矛盾升级","阻力出现，人物第一次尝试失败。这里要点明他为什么会失败。"],
    ["02:40","中段转折","信息被重新排列的那一下。写清观众和人物各自知道什么。"],
    ["03:50","情绪落点","本集最重的一场戏。写清人物的具体动作，而不是「他很伤心」。"],
    ["04:30","结尾留钩","把最大的问题留到下一集，用一个具体画面收尾。"],
    ["04:55","引导互动","一句提问，把判断权交给观众。"]
  ];
  return `<div class="sheet">
    <div class="sheet-head">
      <div class="ico" style="color:${st.color}">${st.icon}</div>
      <div class="meta"><h2>${st.name} · 结构提纲</h2>
      <div class="desc">未接大模型，当前输出的是可直接填写的拍摄提纲。补完素材后重新拆解，就会变成完整文本稿。</div></div>
      <div class="acts"><button class="btn-mini" data-copy-fw="1">复制提纲</button></div>
    </div>
    <div class="sec"><div class="sec-t">标题备选（把 __ 换成具体信息）</div>
      <div class="titles">
        <div class="tline"><span class="idx">01</span><span>${esc(meta.drama)}${esc(meta.ep)}：__，这一刀藏到最后</span></div>
        <div class="tline"><span class="idx">02</span><span>看到这里我才反应过来，${esc(meta.drama)}在骗我</span></div>
        <div class="tline"><span class="idx">03</span><span>${esc(meta.drama)}${esc(meta.ep)}最狠的一句台词，只有__个字</span></div>
      </div>
    </div>
    ${secs.map(s=>`<div class="beat"><div class="beat-h"><span class="beat-time">${s[0]}</span><span class="beat-name">${s[1]}</span></div>
      <div class="p" style="color:#8b8799">写什么：${s[2]}</div>
      <div class="p" style="color:#4e4a5c">素材：＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿</div></div>`).join("")}
    <div class="sec"><div class="sec-t">接下来</div><div class="p">把上面「素材」栏补完，粘进左栏的剧情文本框，重新点「开始拆解」，就能得到带时间码、带钩子的完整口播稿。想省这一步，就在左栏接一个大模型接口。</div></div>
  </div>`;
}

/* ---------------- 主流程 ---------------- */
let generating=false;

async function generate(){
  if(generating) return;

  const meta={
    drama: ($("#dramaName").value||"").trim() || "未命名剧集",
    ep: ($("#epName").value||"").trim() || "第1集",
    minutes: clamp(parseFloat($("#duration").value)||5, 1, 90),
    wpm: clamp(parseInt($("#wpm").value)||320, 160, 480),
    beats: clamp(parseInt($("#beats").value)||0, 0, 16)
  };
  const raw=$("#srcText").value;
  const chosen=STYLE_ORDER.filter(k=>state.styles.has(k));
  const aiReady = !!(state.api.base && state.api.key);

  // ① 剧名模式 + 没有大模型 → 结构提纲
  if(state.mode==="title" && !aiReady){
    $("#out").innerHTML = chosen.map(s=>frameworkScript(s,meta)).join("");
    const btn=$("[data-copy-fw]");
    if(btn) btn.onclick=()=>{ copyText($("#out").innerText); toast("已复制提纲"); };
    toast("未接大模型，已输出结构提纲");
    return;
  }

  const btn=$("#genBtn");

  // ② 有大模型 → AI 主笔（两种模式都走这里）
  if(aiReady){
    generating=true; btn.disabled=true; btn.textContent="AI 生成中…";
    const out=$("#out");
    let head="";
    let d=null;
    if(state.mode==="paste"){
      d = analyze(raw, meta);
      if(d){ head = renderOverview(meta,d)+renderKeys(d); }
    }
    out.innerHTML = (head||`<div class="panel ovcard"><div class="ovtitle">${esc(meta.drama)} · ${esc(meta.ep)}</div></div>`)
      + `<div class="panel ovcard"><div class="progress" id="prog">准备中…</div></div>`;

    try{
      const blocks=[];
      for(let i=0;i<chosen.length;i++){
        $("#prog").textContent = `正在生成 ${i+1}/${chosen.length}：${STYLES[chosen[i]].name}…`;
        const txt = await callAI([
          {role:"system",content:AI_SYS},
          {role:"user",content:aiUserPrompt(chosen[i],meta,raw)}
        ]);
        blocks.push({style:chosen[i], txt});
      }
      out.innerHTML = head || `<div class="panel ovcard"><div class="ovtitle">${esc(meta.drama)} · ${esc(meta.ep)}</div></div>`;
      if(d) drawCurve(d);
      renderAIBlocks(blocks, meta);
      toast("已用大模型生成 "+blocks.length+" 版");
    }catch(e){
      if(d){
        const scripts = chosen.map(s=>renderScript(s,meta,d));
        state.activeTab=0;
        renderAll({meta,d,scripts});
        toast("大模型调用失败，已回退本地引擎");
      }else{
        out.innerHTML = `<div class="panel ovcard"><div class="ovtitle">生成失败</div><div class="verdict">${esc(e.message)}<br><br>常见原因：浏览器跨域（CORS）被接口拒绝、Key 无效、余额不足。可以换一个 OpenAI 兼容的中转地址，或直接在左栏粘贴剧情走本地引擎。</div></div>`;
      }
    }finally{
      generating=false; btn.disabled=false; btn.textContent="开 始 拆 解";
    }
    return;
  }

  // ③ 粘贴模式 + 本地引擎
  const d = analyze(raw, meta);
  if(!d){
    toast("剧情文本太短了，至少给 20 个字");
    $("#srcText").focus();
    return;
  }
  generating=true; btn.disabled=true; btn.textContent="拆解中…";
  await new Promise(r=>setTimeout(r,60));

  const scripts = chosen.map(s=>renderScript(s,meta,d));
  state.activeTab=0;
  renderAll({meta,d,scripts});
  generating=false; btn.disabled=false; btn.textContent="开 始 拆 解";
  toast("已生成 "+scripts.length+" 版解说稿");
}

function renderAIBlocks(blocks, meta){
  const out=$("#out");
  const tabs = blocks.map((b,i)=>{
    const c=STYLES[b.style].color;
    return `<button class="tab ${i===0?"on":""}" data-ai-tab="${i}" style="${i===0?`background:linear-gradient(135deg,${c},${c}bb);`:""}">${STYLES[b.style].icon} ${STYLES[b.style].name}</button>`;
  }).join("");
  const sheets = blocks.map((b,i)=>`<div class="ai-sheet" data-ai-panel="${i}" style="display:${i===0?"block":"none"}">
    <div class="sheet">
      <div class="sheet-head">
        <div class="ico" style="color:${STYLES[b.style].color}">${STYLES[b.style].icon}</div>
        <div class="meta"><h2>${STYLES[b.style].name} · 大模型稿</h2><div class="desc">由接入的大模型生成，发布前请人工核对剧情细节。</div></div>
        <div class="acts"><button class="btn-mini" data-ai-copy="${i}">复制</button><button class="btn-mini" data-ai-md="${i}">导出 MD</button></div>
      </div>
      <div class="p" style="white-space:pre-wrap;line-height:2.05">${esc(b.txt)}</div>
    </div>
  </div>`).join("");

  out.insertAdjacentHTML("beforeend", `<div class="tabs">${tabs}</div>${sheets}`);

  $$("[data-ai-tab]").forEach(el=>{
    el.onclick=()=>{
      const i=+el.dataset.aiTab;
      const c=STYLES[blocks[i].style].color;
      $$("[data-ai-tab]").forEach(x=>{ x.classList.remove("on"); x.style.background=""; });
      el.classList.add("on");
      el.style.background=`linear-gradient(135deg,${c},${c}bb)`;
      $$("[data-ai-panel]").forEach(p=>{ p.style.display = (+p.dataset.aiPanel===i)?"block":"none"; });
    };
  });
  $$("[data-ai-copy]").forEach(el=>{
    el.onclick=()=>{ copyText(blocks[+el.dataset.aiCopy].txt); toast("已复制"); };
  });
  $$("[data-ai-md]").forEach(el=>{
    el.onclick=()=>{
      const b=blocks[+el.dataset.aiMd];
      download(`${meta.drama}${meta.ep}_${STYLES[b.style].name}.md`, b.txt);
    };
  });
}

/* =========================================================
   示例剧本（原创虚构，非真实剧集）
   ========================================================= */
const DEMO = {
  drama: "暗涌",
  ep: "第7集",
  text: `第二天一早，周岚照常做早饭。她把碗放在桌上，才看见许征的椅子还是空的。她说了一句“等他起来再热”，然后自己先坐下，一口没动。
许征回来的时候已经中午。他外套上有股陌生的香水味。周岚没问，只是把他的外套挂在最外面，像是要让它晾着。
饭桌上，许征提起要卖掉老房子。周岚的筷子停在半空。她说那是我妈留下的。许征说，妈走的时候欠的钱，是我们一起还的。
两个人从卖房子吵到十年前的那场手术。周岚质问他为什么当年签字之前不打一个电话。许征拍了下桌子，说打了，你关机。
客厅安静下来。孩子从房间里探出头，又缩回去。周岚起身去洗碗，水开得很大，盖住了她的声音。
徐岸是下午来的。他提着水果，进门先看了一眼走廊尽头那扇关着的门。他说路过，顺便看看。周岚给他倒水，他说不用，站着就好。
徐岸走之前，从包里拿出一张旧照片放在桌上。照片上是三个人，站在老房子门口。周岚认出中间那个是她妈，两边是徐岸和一个她不认识的年轻女人。
“你妈走之前，让我在你最撑不住的时候再给你。”徐岸说。
周岚把照片翻过来。背面有一行字，字迹是她妈的：房子别卖，里面有你不知道的东西。
那天夜里，许征在阳台上抽了一整包烟。周岚在客厅把照片看了很久，最后走进储物间，搬开了那口旧箱子。箱子底下压着一个信封，和一个不属于这个家的钥匙。
她抬头的时候，许征就站在门口。两个人都没有说话。`
};

/* ---------------- 初始化 ---------------- */
function init(){
  paintChips();
  readAPI();

  $$("#modeSeg button").forEach(b=>{
    b.onclick=()=>{
      $$("#modeSeg button").forEach(x=>x.classList.remove("on"));
      b.classList.add("on");
      state.mode=b.dataset.mode;
      const note=$("#modeNote");
      if(state.mode==="paste"){
        note.textContent="把剧情梗概、分集简介、台词或字幕粘进来，工具负责拆结构、出手稿。";
        $("#textBlock").style.display="";
      }else{
        note.textContent="只填剧名和集数：接了大模型就自动生成完整稿；没接则输出可直接填写的结构提纲。";
        $("#textBlock").style.display="none";
      }
    };
  });

  $("#srcText").addEventListener("input",()=>{
    $("#charCount").textContent = $("#srcText").value.replace(/\s/g,"").length+" 字";
  });

  $("#loadDemo").onclick=()=>{
    $("#dramaName").value=DEMO.drama;
    $("#epName").value=DEMO.ep;
    $("#srcText").value=DEMO.text;
    $("#srcText").dispatchEvent(new Event("input"));
    toast("已载入示例剧本");
  };
  $("#clearAll").onclick=()=>{
    $("#dramaName").value=""; $("#epName").value="";
    $("#srcText").value=""; $("#srcText").dispatchEvent(new Event("input"));
  };

  $("#genBtn").onclick=generate;

  $("#apiToggle").onclick=()=>{ $("#apiDrawer").classList.toggle("open"); };
  $("#apiSave").onclick=()=>{
    state.api={
      base:$("#apiBase").value.trim(),
      model:$("#apiModel").value.trim(),
      key:$("#apiKey").value.trim()
    };
    localStorage.setItem("dj_api",JSON.stringify(state.api));
    paintApiState();
    toast((state.api.base&&state.api.key)?"接口已保存":"已保存，但地址或 Key 为空");
  };
  $("#apiClear").onclick=()=>{
    localStorage.removeItem("dj_api");
    state.api={base:"",model:"",key:""};
    $("#apiBase").value=""; $("#apiModel").value=""; $("#apiKey").value="";
    paintApiState(); toast("已清除");
  };

  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){ e.preventDefault(); generate(); }
  });

  // 恢复上次输入
  try{
    const saved=JSON.parse(localStorage.getItem("dj_input")||"{}");
    if(saved.src){ $("#srcText").value=saved.src; $("#srcText").dispatchEvent(new Event("input")); }
    if(saved.drama) $("#dramaName").value=saved.drama;
    if(saved.ep) $("#epName").value=saved.ep;
  }catch(e){}
  window.addEventListener("beforeunload",()=>{
    localStorage.setItem("dj_input",JSON.stringify({
      src:$("#srcText").value, drama:$("#dramaName").value, ep:$("#epName").value
    }));
  });
}

init();
