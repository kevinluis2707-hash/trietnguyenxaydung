// Guided start: project type -> check rules? -> address and lot -> needs -> summary and the right tool.
// Runs inside the existing studio dialog and reuses Site, Studio, Advisor, the 2D sheet and the quote form as they are.
// Load it after site.js, then call AppFlow.open(). No sign-in. A page may draw its own first question with
// open({entry:(parent,choose,current)=>{}}), where choose('newbuild'|'remodel') goes straight to step 2.
// Answers and the studied lot stay in memory until the page closes. The typed address stays inside Site's own fields.
const AppFlow=(()=>{
  const {el,button}=Studio,$=id=>document.getElementById(id);
  // T7 order: address and lot -> advice and project choice -> needs -> summary. The project can be preset from a gallery card.
  const fresh=()=>({step:'address',project:'',rules:'yes',area:'',stories:'',beds:'',baths:'',garage:'2',budget:0,lot:null,option:'',optionFloor:'',rooms:{}});
  // study: handle of the Site dialog used here. sent: the last lot this flow knows to be on the 2D sheet.
  let state=fresh(),head,foot,nav,entry=null,site=[],study=null,sent=null,lang='',lastNote='',lastNeed='';
  const path=()=>['address','advice','needs','result'];
  const PROJECT_NAMES={newbuild:['Xây nhà mới / cơi nới','New house / addition'],adu:['ADU tách rời','Detached ADU'],aduAttached:['ADU gắn liền','Attached ADU'],garage:['Gara thành ADU','Garage to ADU'],garageNew:['Xây gara mới','Build a garage'],jadu:['JADU','JADU'],sb9:['SB 9','SB 9'],remodel:['Sửa nhà bên trong','Interior remodel']};
  const projectName=()=>state.project?L(...PROJECT_NAMES[state.project]):L('Chưa chọn','Not chosen');
  const names=()=>({project:L('Loại công trình','Project type'),advice:L('Tư vấn và chọn công trình','Advice and project'),address:L('Địa chỉ và thửa đất','Address and lot'),
    needs:L('Nhu cầu','Your needs'),result:L('Tổng hợp','Summary')});
  const title=()=>L('Bắt đầu dự án','Start a project');
  const siteOpen=()=>site.length>0&&site[0].isConnected;

  function open(options){
    entry=options?.entry||entry;take();
    if(options?.project&&PROJECT_NAMES[options.project]){state.project=options.project;if(options.stories)state.stories=String(options.stories);}
    if(options?.room){state.rooms=state.rooms||{};state.rooms[options.room]=state.rooms[options.room]||[];state.openRoom=options.room;}
    // The buildable-area tool on the 2D sheet may have sent another lot since. That one is newer.
    if(Site.sent()!==sent){sent=Site.sent();if(sent!==state.lot&&Site.onSheet(sent)){state.lot=sent;study=null;}}
    const body=Studio.open(title());
    // The lookup comes back as it was left. Its text cannot follow a language change, so then only the lot is kept.
    if(study&&lang===LANG){body.append(...site);study.resume();}else{site=[];study=null;}
    lang=LANG;frame();render();
  }
  function take(){const lot=study?.lot();if(lot!==undefined)state.lot=lot;}
  // Flow parts sit around whatever Site has put in the dialog.
  function frame(){
    const body=$('studio-content');
    head=document.createElement('section');head.id='flow-head';body.prepend(head);
    foot=el(body,'section');foot.id='flow-foot';
    nav=el(body,'div',null,'row');nav.id='flow-nav';
    nav.style.cssText='position:sticky;bottom:0;z-index:1;margin:12px 0 0;padding:10px 0;background:var(--bg-canvas);border-top:1px solid #95a6b541';
  }
  // Site opens as a new-house study without touching the drawing's own project type or height.
  function openSite(){
    const {service,heightFt}=cadState;
    $('studio-dialog').close();
    Object.assign(cadState,{service:'newbuild',heightFt:null});
    // A check that finishes after the person moved on changes what the summary may offer.
    try{study=Site.open(()=>{if(state.step==='result'&&siteOpen())render();});}finally{Object.assign(cadState,{service,heightFt});}
    $('studio-dialog').querySelector('h2').textContent=title();
    site=[...$('studio-content').children];frame();
  }
  function go(step){state.step=step;render();}
  function move(by){const p=path();go(p[p.indexOf(state.step)+by]);}

  function render(){
    const {step}=state;head.dataset.step=step;take();
    if(step==='address'&&!siteOpen())openSite();
    for(const n of site)n.hidden=!(step==='address'||step==='result'&&state.rules==='yes'&&n.id==='site-result');
    head.replaceChildren();foot.replaceChildren();nav.replaceChildren();
    // The lot goes to the 2D sheet from the last step, so nobody leaves the flow halfway.
    el(head,'style','#site-transfer{display:none}'+(step==='result'?'#site-result>h3{display:none}':''));
    const p=path(),i=p.indexOf(step),label=L('Bước ','Step ')+(i+1)+'/'+p.length+' · '+names()[step];
    const h=el(head,'h3',label);h.id='flow-step';h.tabIndex=-1;h.style.cssText='font-weight:750;font-size:15px;outline:none';
    const bar=el(head,'div');bar.id='flow-progress';bar.style.cssText='height:8px;margin:6px 0 14px;border-radius:4px;background:#8da1c555;overflow:hidden';
    for(const [k,v] of Object.entries({role:'progressbar','aria-label':label,'aria-valuemin':0,'aria-valuemax':p.length,'aria-valuenow':i+1}))bar.setAttribute(k,v);
    el(bar,'div').style.cssText='height:100%;background:#2563eb;width:'+100*(i+1)/p.length+'%';
    if(i>0)button(nav,L('← Quay lại','← Back'),()=>move(-1)).id='flow-back';
    steps[step]();
    nav.hidden=!nav.childElementCount;nav.style.display=nav.hidden?'none':'';
    $('studio-dialog').scrollTop=0;
    if(step!=='address')(head.querySelector('h1')||h).focus({preventScroll:true});
  }
  const next=(text,click=()=>move(1))=>{const b=button(nav,text||L('Tiếp tục →','Continue →'),click,'primary');b.id='flow-next';b.style.marginLeft='auto';};
  function choices(question,key,options){
    el(head,'p',question,'flow-question');
    const row=el(head,'div',null,'cards');
    for(const [value,name,note] of options){
      const b=button(row,name,()=>{state[key]=value;move(1);},state[key]===value?'primary':'');
      b.id='flow-'+key+'-'+value;b.setAttribute('aria-pressed',String(state[key]===value));
      b.style.cssText='padding:14px;text-align:left;font-size:14px';el(b,'small',note);
    }
    if(state[key])next();
  }
  const steps={
    address(){
      if(state.project)el(head,'p',L('Loại công trình bạn chọn: ','Project you picked: ')+projectName()+L('. Bạn vẫn đổi được ở bước sau.','. You can still change it in the next step.'));
      if(state.project==='remodel')el(head,'p',remodelNote(),'warn');
      el(head,'p',L('Tra địa chỉ, chọn cạnh mặt tiền và trả lời câu hỏi ở mục 3. Thiếu mục nào vẫn tiếp tục được.','Look up the address, set the front edge and answer the questions in section 3. You can continue with gaps.'));
      button(nav,L('Bỏ qua kiểm tra','Skip the check'),()=>{state.rules='no';go('advice');}).id='flow-skip';
      next(L('Xem tư vấn →','See advice →'),()=>{state.rules='yes';move(1);});
    },
    advice(){
      take();
      advice({choose:true});
      if(state.project)next();
    },
    needs(){
      const remodel=state.project==='remodel';
      el(head,'p',remodel?L('Bạn muốn cải tạo như thế nào?','What should the remodel include?'):L('Ngôi nhà bạn muốn như thế nào?','What should the new house be like?'),'flow-question');
      el(head,'p',L('Chưa biết mục nào thì để trống.','Leave anything you do not know yet blank.'));
      if(state.project==='newbuild')houseOptions();
      if(state.project==='remodel')remodelRooms();
      const form=el(head,'form',null,'cards'),fields=[];form.noValidate=true;form.style.cssText='align-items:end;margin:12px 0';
      const add=(key,text,node)=>{const l=el(form,'label',text);l.append(node);node.id='flow-'+key;return node;};
      const number=(key,text,min,max,step)=>{
        const n=add(key,text+' · '+min+'–'+max.toLocaleString('en-US'),document.createElement('input'));
        Object.assign(n,{type:'number',inputMode:'decimal',min,max,step,value:state[key]});
        n.oninput=()=>{state[key]=n.value;};fields.push(n);
        if(key==='area')n.placeholder=L('Để trống: app tự tính','Blank: app works it out');
      };
      const select=(key,text,options)=>{
        const n=add(key,text,document.createElement('select'));n.style.cssText='display:block;width:100%;background:var(--bg-canvas)';
        for(const [v,t] of options)n.add(new Option(t,v));
        n.value=state[key];n.onchange=()=>{state[key]=n.value;};
      };
      // T28: three standard garage sizes as big buttons, so the person sees the size they get; the plan uses exactly that size.
      const garagePick=none=>{
        const box=el(head,'div');box.id='flow-garage';box.style.cssText='margin:14px 0 4px';
        el(box,'div',L('Gara','Garage')).style.cssText='font-weight:600;font-size:14px;margin-bottom:6px';
        const row=el(box,'div');row.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px';
        const opts=[['1',L('Gara 1 xe','1-car garage'),'12 × 22 ft · 264 ft²'],['2',L('Gara 2 xe','2-car garage'),'20 × 22 ft · 440 ft²'],['3',L('Gara 3 xe','3-car garage'),'32 × 22 ft · 704 ft²']];
        if(none)opts.push(['0',L('Không gara','No garage'),L('nhà rộng hơn','bigger house')]);
        const all=[];
        for(const [v,name,size] of opts){
          const b=button(row,'',()=>{state.garage=v;for(const x of all)x.className=x.dataset.v===state.garage?'primary':'';},state.garage===v?'primary':'');
          b.dataset.v=v;b.id='flow-garage-'+v;b.style.cssText='display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 8px;min-height:58px';
          el(b,'span',name).style.fontWeight='600';el(b,'span',size).style.cssText='font-size:12px;opacity:.75';all.push(b);
        }
        el(box,'p',L('Cỡ thông dụng, không phải số của luật.','Common sizes, not code numbers.')).style.cssText='font-size:12px;opacity:.7;margin:6px 0 0';
      };
      // T26: a new garage only asks how many cars.
      if(state.project==='garageNew'){
        if(state.garage==='0')state.garage='2';
        garagePick(false);
      }else{
      number('area',remodel?L('Diện tích cần cải tạo (ft²)','Area to remodel (ft²)'):L('Diện tích muốn xây (ft²)','Floor area wanted (ft²)'),50,20000,'any');
      select('stories',L('Số tầng','Stories'),[['',L('Chưa rõ','Not sure')],['1','1'],['2','2'],['3',L('3 trở lên','3 or more')]]);
      number('beds',L('Phòng ngủ','Bedrooms'),0,20,1);
      number('baths',L('Phòng tắm','Bathrooms'),0,20,.5);
      // T25: garage choice. Default 2 cars, as the client asked; "none" gives the house more floor area.
      select('budget',L('Ngân sách dự kiến','Planned budget'),budgets());
      if(!remodel)garagePick(true);
      }
      const error=el(head,'p','','warn');error.id='flow-error';error.setAttribute('role','alert');
      const submit=()=>{
        const bad=fields.filter(n=>{const no=!n.checkValidity();n.setAttribute('aria-invalid',String(no));return no;});
        if(!bad.length)return move(1);
        error.textContent=L('Kiểm tra lại số đã nhập: ','Check these numbers: ')+bad.map(n=>n.parentNode.firstChild.textContent).join('; ')+'.';bad[0].focus();
      };
      form.onsubmit=e=>{e.preventDefault();submit();};
      // Lets Enter submit the form; the visible button is in the navigation row.
      const enter=el(form,'button');enter.type='submit';enter.hidden=true;
      // The sticky navigation row must not cover the last fields.
      el(head,'div').style.height='72px';
      next(L('Xem tổng hợp →','See summary →'),submit);
    },
    result(){
      const card=el(head,'article');card.id='flow-summary';card.style.marginBottom='12px';
      for(const [k,v] of [...facts(),...lotFacts()]){const p=el(card,'p',k+': ');el(p,'b',v);}
      if(state.rules==='yes'){
        el(head,'h3',L('Quy định xây dựng cho khu đất','Building rules for this lot')).style.fontWeight='750';
        if(state.project==='remodel')el(head,'p',remodelNote(),'warn');
        if(siteOpen()&&state.project!=='remodel'&&typeof LayoutEngine!=='undefined')el(head,'p',L('Bản thiết kế của app theo vùng xây, tổng sàn và diện tích xây trên đất. Chiều cao và các quy định khác vẫn cần đối chiếu.','The design made by the app follows the buildable area, floor area and lot coverage. Height and other rules still need checking.'));
        else if(siteOpen())el(head,'p',L('App chưa tự so nhu cầu với giới hạn bên dưới. Hãy đối chiếu diện tích và số tầng.','The app does not compare your needs with these limits. Check floor area and stories against them.'));
        else{
          el(head,'p',state.lot?L('Phần tra cứu chi tiết đã đóng. Khu đất ở trên vẫn được giữ.','The detailed lookup is closed. The lot above is kept.'):L('Chưa tra cứu khu đất.','No lot has been looked up yet.'));
          button(head,L('Tra cứu lại','Look up again'),()=>go('address')).id='flow-again';
        }
      }
      remodelSummary();
      advice({choose:false});
      tools();
      const restart=button(nav,L('Làm lại từ đầu','Start over'),()=>{state=fresh();site=[];study=null;open();});restart.id='flow-restart';restart.style.marginLeft='auto';
    }
  };
  // T9: remodel by room. Each task shows whether it needs a building permit, from the exemption list (SDMC §129.0203(a)).
  const STATUS=()=>({exempt:[L('Không cần giấy phép xây dựng','No building permit'),'#15803d'],check:[L('Cần kiểm với thành phố','Check with the City'),'#b45309'],permit:[L('Cần giấy phép xây dựng','Building permit needed'),'#b91c1c']});
  function remodelRooms(){
    if(typeof Advice==='undefined'||typeof HousingData==='undefined')return;
    const data=HousingData['0666000'];if(!data)return;
    state.rooms=state.rooms||{};
    const rooms=Advice.remodel(data),badge=STATUS();
    const box=el(head,'section');box.id='flow-rooms';box.style.cssText='margin:10px 0 4px';
    el(box,'h3',L('Bạn muốn sửa khu vực nào?','Which rooms are you remodeling?')).style.cssText='font-weight:750;font-size:15px';
    const chips=el(box,'div');chips.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:8px 0';
    for(const r of rooms){
      const on=!!state.rooms[r.id];
      const b=button(chips,(on?'✓ ':'')+L(r.title.vi,r.title.en),()=>{if(on)delete state.rooms[r.id];else{state.rooms[r.id]=[];state.openRoom=r.id;}render();},on?'primary':'');
      b.id='flow-room-'+r.id;b.setAttribute('aria-pressed',String(on));
    }
    const note=el(box,'p',L('Tích các việc bạn định làm. Mỗi việc cho biết có cần giấy phép xây dựng không, theo danh sách miễn giấy phép của thành phố.','Tick the work you plan. Each item says whether it needs a building permit, from the City exemption list.'));note.style.cssText='font-size:13px;opacity:.8';
    for(const r of rooms.filter(r=>state.rooms[r.id])){
      const d=el(box,'details');d.open=state.openRoom===r.id||Object.keys(state.rooms).length===1;d.dataset.room=r.id;
      d.style.cssText='border:1px solid #95a6b555;border-radius:12px;padding:10px 12px;margin:8px 0';
      el(d,'summary',L(r.title.vi,r.title.en)+' · '+state.rooms[r.id].length+L(' việc',' items')).style.cssText='cursor:pointer;font-weight:700';
      for(const t of r.tasks){
        const row=el(d,'div');row.style.cssText='display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:start;padding:6px 0;border-top:1px solid #95a6b522';
        const cb=document.createElement('input');cb.type='checkbox';cb.id='flow-task-'+r.id+'-'+t.id;cb.checked=state.rooms[r.id].includes(t.id);cb.style.marginTop='4px';
        cb.onchange=()=>{const list=state.rooms[r.id];if(cb.checked)list.push(t.id);else list.splice(list.indexOf(t.id),1);state.openRoom=r.id;render();};
        row.append(cb);
        const right=el(row,'div');const lab=document.createElement('label');lab.htmlFor=cb.id;lab.textContent=L(t.title.vi,t.title.en);lab.style.fontWeight='600';right.append(lab);
        const [txt,color]=badge[t.status];const bg=el(right,'span',txt);bg.className='flow-permit';bg.dataset.status=t.status;bg.style.cssText='display:inline-block;margin-left:8px;font-size:11px;font-weight:700;color:#fff;background:'+color+';padding:1px 7px;border-radius:999px';
        const why=el(right,'details');el(why,'summary',L('Căn cứ','Why')).style.cssText='cursor:pointer;font-size:12px;opacity:.8';
        for(const it of t.items){const p=el(why,'p',L(it.vi,it.en));p.style.cssText='font-size:12.5px;margin:3px 0';const s=it.source&&data.sources.sources[it.source.id];if(s){const a=document.createElement('a');a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=' (SDMC '+(it.source.section||'')+(it.source.page?L(', tr. ',', p. ')+it.source.page:'')+')';p.append(a);}}
      }
    }
    const ex=data.permits.historicOrSensitive;
    if(Object.keys(state.rooms).length){const w=el(box,'p',L('Lưu ý: ','Note: ')+L(ex.vi,ex.en)+L(' Khi đó các việc "không cần giấy phép" vẫn có thể cần.',' In that case "no permit" items may still need one.'),'warn');w.style.fontSize='13px';}
  }
  function remodelSummary(){
    if(state.project!=='remodel'||typeof Advice==='undefined')return;
    const data=HousingData['0666000'],chosen=Object.entries(state.rooms||{}).filter(([,l])=>l.length);if(!data||!chosen.length)return;
    const rooms=Advice.remodel(data),badge=STATUS();
    const box=el(head,'section');box.id='flow-remodel-summary';box.style.cssText='margin:12px 0';
    el(box,'h3',L('Việc sửa nhà bạn chọn','Your remodel work')).style.cssText='font-weight:750;font-size:15px;margin-bottom:4px';
    for(const [rid,list] of chosen){const r=rooms.find(x=>x.id===rid);if(!r)continue;
      el(box,'b',L(r.title.vi,r.title.en)).style.cssText='display:block;margin-top:6px';
      const ul=el(box,'ul');ul.style.cssText='padding-left:18px;margin:2px 0';
      for(const tid of list){const t=r.tasks.find(x=>x.id===tid);if(!t)continue;const li=el(ul,'li',L(t.title.vi,t.title.en)+' · ');const sp=el(li,'b',badge[t.status][0]);sp.style.color=badge[t.status][1];}
    }
  }
  // T8: house options from the lot's limits. Picking one fills the floor area and stories below.
  function houseOptions(){
    if(typeof Advice==='undefined'||typeof HousingData==='undefined')return;
    const data=HousingData['0666000'];if(!data)return;
    const box=el(head,'section');box.id='flow-options';box.style.cssText='margin:10px 0 4px';
    el(box,'h3',L('Phương án theo luật cho lô của bạn','Options the rules allow on your lot')).style.cssText='font-weight:750;font-size:15px';
    const r=state.lot?Advice.options(state.lot,data):{list:[],missing:'lot'};
    if(!r.list.length){el(box,'p',r.missing==='lot'?L('Nhập địa chỉ ở bước 1 để app tính phương án theo luật cho lô của bạn.','Enter the address in step 1 so the app can work out options for your lot.'):L('Chưa đủ dữ liệu lô để tính phương án. Bạn vẫn nhập nhu cầu bên dưới được.','Not enough lot data for options yet. You can still enter your needs below.'),'warn');return;}
    if(r.missing==='edges'){
      // Say what is actually missing: the calculator lists it in lot.missing.
      const m=state.lot.missing||[],need=[];
      if(m.includes('edges'))need.push(L('đặt loại cho các cạnh (mặt tiền, bên, sau)','set the edge types (front, side, rear)'));
      if(m.includes('steep')||m.includes('steepArea'))need.push(L('trả lời câu "hơn nửa lô có phải sườn dốc đứng không"','answer whether steep hillsides cover more than half the lot'));
      el(box,'p',L('Để app tính chỗ đặt nhà, quay lại bước 1 và ','To work out the footprint, go back to step 1 and ')+(need.length?need.join(L(' và ',' and ')):L('kiểm tra mục 2 và 3','check sections 2 and 3'))+L('. Các số dưới đây mới theo tổng sàn.','. The numbers below use floor area only.'),'warn');
    }
    const sf=n=>Math.round(n).toLocaleString('en-US')+' ft²';
    const grid=el(box,'div',null,'cards');grid.style.cssText='margin:8px 0';
    for(const o of r.list){
      const card=el(grid,'div');card.className='flow-option';card.dataset.option=o.id;
      const on=state.option===o.id;card.style.cssText='border:1px solid '+(on?'#2563eb':'#95a6b555')+';border-radius:12px;padding:10px 12px';
      el(card,'b',L(...o.title));
      const big=el(card,'p',(o.units?o.units+L(' căn · ',' homes · '):'')+L('Luật cho phép tối đa ','Rules allow up to ')+sf(o.floor)+(o.adu?' + ADU '+sf(o.adu):''));big.style.cssText='font-size:16px;font-weight:700;margin:4px 0';
      if(o.footprint)el(card,'small',L('Chiếm đất khoảng ','Footprint about ')+sf(o.footprint)+' · '+o.stories+L(' tầng',' stor'+(o.stories>1?'ies':'y'))).style.display='block';
      // T25: say how the garage shares this floor area (SDMC §131.0446(b) and (d)).
      if(o.garageNote)el(card,'small',L(...o.garageNote)).style.cssText='display:block;margin-top:2px;color:#475569';
      const det=el(card,'details');el(det,'summary',L('Căn cứ luật','Why')).style.cssText='cursor:pointer;font-size:12.5px;margin-top:4px';
      const ul=el(det,'ul');ul.style.cssText='padding-left:16px;font-size:12.5px;display:grid;gap:4px';
      for(const it of o.items){const li=el(ul,'li',L(it.vi,it.en));const s=it.source&&data.sources.sources[it.source.id];if(s){const a=document.createElement('a');a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=' ('+(it.source.id.startsWith('sdmc')?'SDMC ':'')+(it.source.section||'')+(it.source.page?L(', tr. ',', p. ')+it.source.page:'')+')';li.append(a);}}
      const pick=button(card,on?L('✓ Đã chọn','✓ Chosen'):L('Chọn phương án này','Use this option'),()=>{
        // T28: the option sets the kind of house only. The size comes from the needs below; the maximum is information.
        if(state.optionFloor&&state.area===state.optionFloor)state.area='';
        state.option=o.id;state.optionFloor='';state.stories=String(o.stories);render();},on?'primary':'');
      pick.id='flow-option-'+o.id;pick.style.cssText='margin-top:8px;width:100%';
      const full=on&&state.optionFloor===String(o.floor)&&state.area===state.optionFloor;
      const most=button(card,full?L('✓ Đang xây hết mức cho phép','✓ Building the full allowed area'):L('Tôi muốn xây hết mức cho phép','I want the full allowed area'),()=>{
        if(full){state.area='';state.optionFloor='';}else{state.option=o.id;state.area=String(o.floor);state.optionFloor=String(o.floor);state.stories=String(o.stories);}render();},'');
      most.id='flow-option-max-'+o.id;most.style.cssText='margin-top:6px;width:100%;font-size:12.5px';
    }
    el(box,'small',L('Số tối đa theo luật, tính từ lô của bạn, chỉ để tham khảo. App thiết kế theo nhu cầu bạn nhập bên dưới, không tự xây hết mức. Diện tích sàn tính theo cách đo của luật (gồm tường).','Legal maximums from your lot. Floor area is measured as the code defines it (walls included). You can enter less.')).style.cssText='display:block;opacity:.75';
  }
  // T6: one card per project type, verdict first, every condition with its law section.
  function advice({choose=false}={}){
    if(typeof Advice==='undefined'||typeof HousingData==='undefined')return;
    const data=HousingData['0666000'];if(!data)return;
    const box=el(head,'section');box.id='flow-advice';box.style.cssText='margin:14px 0';
    el(box,'h3',L('Tư vấn cho lô đất của bạn','Advice for your lot')).style.cssText='font-weight:750;font-size:15px;margin-bottom:4px';
    if(!state.lot){el(box,'p',L('Nhập địa chỉ ở bước "Địa chỉ và thửa đất" để app đối chiếu luật với lô của bạn. Phần sửa nhà bên trong vẫn xem được bên dưới.','Enter the address in "Address and lot" so the app can match the rules to your lot. Interior remodel advice is below.'),'warn');}
    const badge={yes:[L('Được','Allowed'),'#15803d'],cond:[L('Được nếu đáp ứng điều kiện','Allowed if conditions are met'),'#b45309'],no:[L('Không được','Not allowed'),'#b91c1c'],verify:[L('Cần xác minh','Needs verification'),'#475569']};
    const kind={rule:L('Luật','Rule'),ask:L('Bạn cần xác nhận','You confirm'),city:L('Thành phố xác nhận','City confirms'),stop:L('Lý do','Reason')};
    const cite=src=>{
      const s=src&&data.sources.sources[src.id];if(!s)return null;
      const a=document.createElement('a');a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';
      a.textContent=(src.id.startsWith('sdmc')?'SDMC ':s.title+' ')+(src.section||'')+(src.page?L(', tr. ',', p. ')+src.page:'');
      return a;
    };
    if(choose)el(box,'p',L('Chọn loại công trình bạn muốn làm. Mỗi thẻ cho biết luật có cho phép trên lô của bạn không và cần điều kiện gì.','Pick the project you want. Each card says whether the rules allow it on your lot and what it needs.'));
    const list=Advice.evaluate(state.lot,data,{project:state.project||(state.lot?'':'newbuild')});
    list.forEach((o,i)=>{
      const d=el(box,'details');d.className='flow-advice-card';d.dataset.option=o.id;d.open=i===0;
      d.style.cssText='border:1px solid #95a6b555;border-radius:12px;padding:10px 12px;margin:8px 0';
      const sum=el(d,'summary');sum.style.cssText='cursor:pointer;display:flex;flex-wrap:wrap;align-items:center;gap:8px';
      const [label,color]=badge[o.verdict];
      const b=el(sum,'span',label);b.className='flow-verdict';b.style.cssText='font-size:11.5px;font-weight:700;color:#fff;background:'+color+';padding:2px 8px;border-radius:999px';
      el(sum,'b',L(o.title.vi,o.title.en));
      if(o.id===state.project)d.style.borderColor='#2563eb';
      if(choose){
        // In the summary row so it shows while the card is closed; the click must not also open or close the card.
        const pick=button(sum,o.id===state.project?L('✓ Đã chọn','✓ Chosen'):L('Chọn →','Pick →'),e=>{e?.preventDefault?.();state.project=o.id;move(1);},o.id===state.project?'primary':'');
        pick.id='flow-pick-'+o.id;pick.style.cssText='margin-left:auto;padding:4px 12px;font-size:12.5px';
        pick.addEventListener('click',e=>e.preventDefault());
        if(o.verdict==='no')pick.title=L('Luật không cho phép trên lô này. Vẫn chọn được để xem chi tiết.','The rules do not allow this on this lot. You can still pick it to see details.');
      }
      const ul=el(d,'ul');ul.style.cssText='margin:8px 0 0;padding-left:18px;display:grid;gap:6px';
      for(const it of o.items){
        const li=el(ul,'li');li.dataset.kind=it.kind;
        const k=el(li,'b',kind[it.kind]+': ');if(it.kind==='stop')k.style.color='#b91c1c';
        li.append(L(it.vi,it.en));
        const a=cite(it.source);if(a){const sm=el(li,'small');sm.style.cssText='display:block;opacity:.75';sm.append(a);}
      }
    });
    el(box,'small',L('Thông tin sơ bộ, dựa trên Bộ luật thành phố San Diego (bản 9-2026 và 10-2026) và bản đồ công khai của thành phố, County và FEMA. Không thay cho xác nhận của thành phố hay tư vấn pháp lý.',
      'Preliminary information based on the San Diego Municipal Code (9-2026 and 10-2026 editions) and public City, County and FEMA maps. Not a substitute for City confirmation or legal advice.')).style.cssText='display:block;opacity:.75;margin-top:6px';
  }
  const remodelNote=()=>L('Phần tra cứu tính theo luật cho nhà mới. Cải tạo nhà hiện có cần thành phố xác nhận riêng.','The lookup uses the rules for a new house. The city must confirm what applies to remodeling an existing one.');
  // Same budget bands and wording as the quote form.
  const budgets=()=>[...$('lf-budget').options].map((o,i)=>[i,o.textContent.trim()]);
  function facts(){
    const none=L('Chưa rõ','Not sure'),area=Number(state.area);
    return [
      [names().project,projectName()],
      ...(state.option&&state.project==='newbuild'?[[L('Phương án','Option'),{one:L('Nhà 1 tầng','One-story house'),two:L('Nhà 2 tầng','Two-story house'),adu:L('Nhà chính + ADU nhỏ','House + small ADU'),sb9:L('SB 9: 2 căn','SB 9: two homes')}[state.option]||state.option]]:[]),
      [state.project==='remodel'?L('Diện tích cần cải tạo','Area to remodel'):L('Diện tích muốn xây','Floor area wanted'),area?area.toLocaleString('en-US')+' ft²':none],
      [L('Số tầng','Stories'),state.stories==='3'?L('3 trở lên','3 or more'):state.stories||none],
      [L('Phòng ngủ','Bedrooms'),state.beds||none],[L('Phòng tắm','Bathrooms'),state.baths||none],
      ...(state.project==='remodel'?[]:[[L('Gara','Garage'),{3:L('3 xe','3 cars'),2:L('2 xe','2 cars'),1:L('1 xe','1 car'),0:L('Không','None')}[state.garage??'2']]]),
      [L('Ngân sách dự kiến','Planned budget'),Number(state.budget)?budgets()[state.budget][1]:none]
    ];
  }

  const feet=o=>o.lotW+' × '+o.lotD+' ft',area=v=>Math.round(v).toLocaleString('en-US')+' ft²';
  const service=()=>state.project==='remodel'?'remodel':state.lot?.service||'newbuild';
  // The studied lot is already on the sheet, exactly as studied.
  const placed=()=>!!state.lot&&Site.sent()===state.lot&&Site.onSheet(state.lot);
  // The lot a new plan goes on. Null means the sheet's own lot: nothing was studied, or the person has since changed the lot there.
  const target=()=>state.lot&&!state.lot.block&&(Site.sent()!==state.lot||placed())?state.lot:null;
  function lotFacts(){
    const l=state.lot;
    if(!l)return [];
    return [
      [L('Khu đất','Lot'),[feet(l),area(l.lotArea),l.apn&&'APN '+l.apn].filter(Boolean).join(' · ')],
      ['Zoning',l.block?Site.reason(l.block):l.zoneCode?l.zoneCode+(l.unconfirmed?L(' · chưa xác nhận',' · unconfirmed'):''):L('Chưa xác định','Not set')],
      [L('Mặt tiền','Front edge'),l.front?L('Đã chọn','Set'):L('Chưa chọn','Not set')],
      [L('Vùng xây','Buildable area'),l.block||l.buildableArea==null?L('Chưa tính','Not calculated'):area(l.buildableArea)]
    ];
  }
  // A sample plan that fits the buildable area and floor limits, closest to the floor area wanted. The lot is never resized.
  function pick(){
    const lot=target(),kind=service(),sum=lot?null:Studio.lotSummary();
    const outline=lot?lot.outline:sum.lotPoly,build=lot?lot.poly||outline:sum.buildPoly||outline,limits=lot?.limits||{};
    const plans=[...(kind==='remodel'?[['remodel',L('Mẫu cải tạo','Remodel plan')]]:kind==='adu'?[]:[['villa',L('Nhà mới','New house')]]),
      ['adu',kind==='adu'?'ADU':L('Nhà nhỏ','Small house')],['studio','Studio']];
    const found=[];
    for(const [key,name] of plans){
      const base=key==='studio'?Studio.compact():templatePlan(key),house=base.rooms.filter(Parcel.isBuilding);
      let plan=Studio.seat(base,build,outline),yard=true;
      if(!plan){plan=Studio.seat({...base,rooms:house},build,outline);yard=house.length===base.rooms.length;}
      if(!plan)continue;
      const wanted=Number(state.stories);
      for(const stories of wanted?[Math.min(2,wanted)]:[...new Set([base.stories,1])]){
        if(limits.adu&&stories>limits.adu.stories)continue;
        const c=Buildable.checkPlan({lotW:0,lotD:0,...(lot||cadState),outline,rooms:plan.rooms,stories,service:kind,walls:[]},limits,build);
        if(c.floorState==='high'||c.footprintState==='high'||['low','high'].includes(c.aduState))continue;
        const count=t=>plan.rooms.filter(r=>r.type===t).length;
        found.push({key,name,yard,plan:{...plan,service:kind,stories},beds:count('bedroom'),baths:count('bath'),
          floor:stories*plan.rooms.filter(r=>ROOM_COLORS[r.type].cond).reduce((a,r)=>a+r.w*r.d,0)});
        break;
      }
    }
    // For a remodel the area asked for is only the part being changed, so it does not rank the plans.
    const want=kind==='remodel'?0:Number(state.area);
    return want?found.sort((a,b)=>Math.abs(a.floor-want)-Math.abs(b.floor-want))[0]:found[0];
  }

  // A sample plan is only offered when it already is what the person asked for.
  const meets=c=>{
    const want=(v,got)=>v===''||Number(v)===got,a=Number(state.area);
    return state.project==='remodel'||(!a||Math.abs(c.floor-a)<=a*.1)&&(!state.stories||Number(state.stories)===c.plan.stories)&&want(state.beds,c.beds)&&want(state.baths,c.baths);
  };
  const BUDGET=[0,1e5,25e4,5e5,1e6,0];
  // A plan drawn for these needs on this lot. Drawing takes a moment, so the answer is kept until something changes.
  let drawn={};
  function draw(){
    if(state.project==='remodel'||typeof LayoutEngine==='undefined')return null;
    if(state.project==='garageNew')return garagePlan();
    const lot=target(),sum=lot?null:Studio.lotSummary(),kind=service(),zip=lot?lot.zip??cadState.zip:cadState.zip;
    // Without setbacks there is no telling where a house may stand on a real lot, so none is drawn.
    if(lot&&!lot.poly)return {ok:false,code:'no-setbacks'};
    if(lot)Site.knowZip(lot.zip);
    // T10: no cost-based sizing in v1 (the local rates have no source), so the budget does not shrink the design.
    const max=BUDGET[state.budget]||0,afford=null;
    // When FAR is only known with the steep-hillside condition, the conditional floor area still caps the design.
    const limits={...(lot?.limits||{})};
    if(lot&&limits.maxFloor==null&&typeof Advice!=='undefined'){const o=Advice.options(lot,HousingData['0666000']);if(o.floor)limits.maxFloor=o.floor;}
    // T25: a picked "largest house" option keeps its garage: the garage's counted area comes out of the living area.
    const fill=!!state.option&&state.optionFloor!==''&&state.area===state.optionFloor;
    // T28: the garage is attached; the engine moves it behind the house only when attached would make hall-like rooms.
    const g=state.garage??'2';
    const needs={area:state.area,stories:state.stories,beds:state.beds,baths:state.baths,garage:g,fill},site={build:lot?lot.poly||lot.outline:sum.buildPoly||sum.lotPoly,limits,service:kind,afford};
    const key=JSON.stringify([needs,site]);
    if(drawn.key!==key){
      // T28: no rooms are added on the person's behalf. Too few rooms for the area gives a suggestion instead.
      drawn={key,...LayoutEngine.design(needs,site)};
    }
    return {...drawn,zip,budget:max,afford,limits,setbacks:!!(lot||sum.buildPoly),cost:null};
  }
  // T26: a garage on its own: one room, at the back of the buildable area (inside the setbacks, the safe place).
  // A detached garage may also go in the side or rear yard under SDMC §131.0461(a)(12); the card lists those conditions.
  function garagePlan(){
    const lot=target(),sum=lot?null:Studio.lotSummary();
    if(lot&&!lot.poly)return {ok:false,code:'no-setbacks'};
    const build=lot?lot.poly||lot.outline:sum.buildPoly||sum.lotPoly,limits={...(lot?.limits||{})};
    if(!(build?.length>2))return {ok:false,code:'no-area'};
    const cars=state.garage==='1'?1:state.garage==='3'?3:2,w=cars===3?32:cars===2?20:12,d=22,xs=build.map(p=>p.x),ys=build.map(p=>p.y);
    const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
    let at=null;
    for(let y=Math.ceil(t);y+d<=b&&!at;y++)for(let k=0;k<=r-l&&!at;k++)for(const x of [Math.round((l+r-w)/2)-k,Math.round((l+r-w)/2)+k])if(x>=l&&x+w<=r&&Parcel.fitsOutline(build,{x,y,w,d})){at={x,y};break;}
    if(!at)return {ok:false,code:'narrow',width:Math.floor(r-l),depth:Math.floor(b-t)};
    const name=cars===3?'Gara 3 xe':cars===2?'Gara 2 xe':'Gara';
    const plan={service:'newbuild',stories:1,roof:'gable',rooms:[{id:1,type:'garage',name,x:at.x,y:at.y,w,d}],
      layout:{version:1,upper:[],links:{1:[{a:1,b:'out',kind:'garage',side:'bottom'}]},needs:{area:w*d,stories:1,beds:0,baths:0}}};
    const a=w*d;
    return {ok:true,plan,notes:[],assumed:[],needs:{area:a,stories:1,beds:0,baths:0},limits,setbacks:true,zip:lot?.zip,cost:null,
      summary:{floors:[{level:1,living:0,garage:a,gross:a}],living:0,garage:a,gross:a,footprint:a,beds:0,baths:0}};
  }
  // T10: the drawn design checked against the lot's legal limits, so the person sees it stays inside them.
  function lawCheck(d,note){
    const s=d.summary,l=d.limits||{},sf=n=>Math.round(n).toLocaleString('en-US')+' ft²',rows=[];
    const ex=Math.min(s.garage||0,l.garageExclusion||0),counted=s.living+(s.garage||0)-ex;
    // T26: a garage alone cannot be checked against the cap without the existing house, so the row only states the sum to check.
    if(state.project==='garageNew'&&l.maxFloor!=null)rows.push([null,L('Gara tính vào tổng sàn: '+sf(counted)+(ex?' (đã trừ '+sf(ex)+')':'')+'. Cộng với nhà đang có phải không quá '+sf(Math.floor(l.maxFloor)),'Garage counted toward floor area: '+sf(counted)+(ex?' ('+sf(ex)+' excluded)':'')+'. With the existing house it must stay within '+sf(Math.floor(l.maxFloor)))]);
    else if(l.maxFloor!=null)rows.push([counted<=l.maxFloor+0.5,L('Tổng sàn tính FAR ','Floor area for FAR ')+sf(counted)+L(' / tối đa ',' / max ')+sf(Math.floor(l.maxFloor))+(ex?L(' (đã trừ '+sf(ex)+' gara)',' ('+sf(ex)+' garage excluded)'):'')]);
    const foot=s.floors?.[0]?(s.floors[0].living+(s.garage||0)):null;
    if(foot!=null&&l.maxFootprint!=null)rows.push([foot<=l.maxFootprint+0.5,L('Chiếm đất ','Footprint ')+sf(foot)+L(' / vùng đặt nhà ',' / buildable ')+sf(l.maxFootprint)]);
    if(d.setbacks)rows.push([true,state.project==='garageNew'?L('Gara nằm trong vùng sau khoảng lùi','The garage sits inside the setbacks'):L('Nhà nằm trong vùng sau khoảng lùi','The house sits inside the setbacks')]);
    if(l.maxHeight)rows.push([null,L('Chiều cao tối đa '+l.maxHeight+' ft: kiểm khi chọn chiều cao ở bước 1','Maximum height '+l.maxHeight+' ft: check it when you set the height in step 1')]);
    if(!rows.length)return;
    const box=note(L('Đối chiếu bản thiết kế với luật của lô:','Design checked against the lot rules:'));box.id='flow-law-check';box.style.fontWeight='600';
    const ul=document.createElement('ul');ul.style.cssText='font-weight:400;padding-left:18px;margin:4px 0';
    for(const [ok,text] of rows){const li=document.createElement('li');li.textContent=(ok===true?'✓ ':ok===false?'✗ ':'• ')+text;if(ok===false)li.style.color='#b91c1c';ul.append(li);}
    box.append(ul);
    if(state.option==='adu')note(L('ADU nhỏ của phương án này chưa vẽ cùng nhà chính. Sau khi đưa nhà sang 2D, chọn "ADU tách rời" ở mục 3 bước 1 để thiết kế ADU riêng.','The small ADU of this option is not drawn with the house. After sending the house to 2D, pick "Detached ADU" in step 1, section 3 to design the ADU.')).id='flow-adu-note';
  }
  function drawnNote(d){
    const s=d.summary,n=d.plan.stories;
    // T26: a garage alone is described by its size, not by floors and bedrooms.
    if(state.project==='garageNew'){const g=d.plan.rooms[0];return [g.name,g.w+' × '+g.d+' ft',area(s.garage)].join(' · ');}
    return [n+L(' tầng',n===1?' floor':' floors'),area(s.living)+(n>1?' ('+s.floors.map(f=>L('tầng ','floor ')+f.level+': '+area(f.living)).join(', ')+')':''),s.beds+L(' phòng ngủ',' bed'),s.baths+L(' phòng tắm',' bath'),
      s.garage?L('gara ','garage ')+area(s.garage):L('không có gara','no garage')].join(' · ');
  }

  function sheet(){$('studio-dialog').close();ws3Step=1;switchWorkspace(3);}
  async function template(choice){
    const lot=target(),own=choice.key==='design';
    // The kept answer must not change when the person edits the drawing.
    choice={...choice,plan:structuredClone(choice.plan)};
    if(!lot){
      // apply() asks first and leaves the dialog open when the person cancels.
      if(await Studio.apply(choice.key,choice.plan))sheet();
      return;
    }
    if(!await Studio.ask((lot.unconfirmed?L('Mô phỏng, chưa xác nhận quy hoạch. ','Simulation, zoning is unconfirmed. '):'')+
      L('Đưa khu đất '+feet(lot)+' cùng '+(own?'bản thiết kế':'mẫu')+' này sang bản vẽ 2D? Kích thước đất giữ nguyên. Phòng, vách, cửa, ghim, ranh và lịch sử hoàn tác cũ sẽ được thay. Chọn Hủy để giữ nguyên.',
        'Open the '+feet(lot)+' lot with this '+(own?'design':'plan')+' on the 2D sheet? The lot size does not change. Old rooms, partitions, doors, pin, boundary and undo history are replaced. Cancel to keep everything.')))return;
    // The plan first: loading it clears the planned height, which belongs to the lot study.
    loadCADTemplate(choice.key,choice.plan);
    Site.place(lot,choice.plan.service);sent=lot;
    sheet();syncCADControls();Studio.toolbar();drawCAD();
  }
  async function sendLot(){
    if(!await Site.transfer(state.lot,service()))return false;
    sent=state.lot;return true;
  }
  function quote(){
    $('studio-dialog').close();
    // Without a drawing source the form does not attach the sample plan as if it were the customer's.
    openLeadForm('flow');
    setChips('lf-needs',[...new Set([...chipValues('lf-needs').filter(v=>v!==lastNeed),state.project])]);lastNeed=state.project;
    if(Number(state.budget))$('lf-budget').selectedIndex=Number(state.budget);
    const note=$('lf-note');
    // A note the person typed or changed is never replaced.
    if(!note.value.trim()||note.value===lastNote)note.value=lastNote=facts().map(f=>f.join(': ')).join('\n');
  }
  function tools(){
    el(foot,'h3',L('Bước tiếp theo','Next step')).style.cssText='font-weight:750;margin-top:12px';
    const row=el(foot,'div',null,'cards');row.id='flow-tools';
    const add=(id,name,note,click)=>{
      const b=button(row,name,click,row.childElementCount?'':'primary');b.id='flow-tool-'+id;b.style.cssText='padding:12px;text-align:left';el(b,'small',note);
    };
    // A zoning conflict stops the design on that lot. An unconfirmed zone only makes it a simulation.
    const l=state.lot,blocked=!!l?.block,pending=!!l&&!blocked&&!placed(),note=(text,cls)=>{const p=el(foot,'p',text,cls);foot.insertBefore(p,row);return p;};
    if(blocked)note(L('Chưa thể thiết kế trên khu đất này. ','This lot cannot be designed on yet. ')+Site.reason(l.block)+' '+L('Bản vẽ đang mở là lô khác, '+feet(cadState)+'.','The open drawing is a different lot, '+feet(cadState)+'.'),'warn').id='flow-lot-note';
    else if(!l)note(L('Chưa có khu đất từ phần tra cứu. Bản vẽ đang dùng lô '+feet(cadState)+'.','No lot from the lookup yet. The drawing uses a '+feet(cadState)+' lot.')).id='flow-lot-note';
    else if(!l.poly)note(L('Chưa có vùng xây vì thiếu mặt tiền hoặc thông tin quy hoạch. Ranh đất thực tế vẫn được chuyển sang 2D.','No buildable area yet: the front edge or zoning details are missing. The actual lot still goes to 2D.'),'warn').id='flow-lot-note';
    else if(l.unconfirmed)note(L('Thiết kế mô phỏng. Quy hoạch của thửa đất chưa được xác nhận.','Simulation only. The parcel zoning is unconfirmed.'),'warn').id='flow-lot-note';
    const d=blocked?null:draw(),choice=blocked?null:pick();
    if(d?.ok){
      add('design',L('Thiết kế theo nhu cầu của bạn','Design from my needs'),drawnNote(d),()=>template({key:'design',plan:d.plan}));
      const names={area:L('diện tích','area'),stories:L('số tầng','floors'),beds:L('phòng ngủ','bedrooms'),baths:L('phòng tắm','bathrooms')},say=[];
      if(d.assumed.length)say.push(L('App tự chọn vì bạn để trống: ','Chosen by the app because it was left blank: ')+d.assumed.map(k=>names[k]).join(', ')+'.');
      // T28: the legal maximum is only a ceiling; say how much is left, so the person can choose to build more.
      const l=d.limits||{},cnt=d.summary.living+(d.summary.garage||0)-Math.min(d.summary.garage||0,l.garageExclusion||0);
      if(l.maxFloor!=null&&!d.needs?.fill){const left=Math.floor(l.maxFloor)-cnt;
        say.push(L('Luật cho phép tối đa '+area(Math.floor(l.maxFloor))+'. Nhà theo nhu cầu của bạn tính '+area(cnt)+(left>0?', còn dư '+area(left)+'. Muốn lớn hơn thì nhập diện tích hoặc bấm "Tôi muốn xây hết mức cho phép".':'.'),
          'The rules allow up to '+area(Math.floor(l.maxFloor))+'. The house for your needs counts '+area(cnt)+(left>0?', leaving '+area(left)+'. For more, enter an area or press "I want the full allowed area".':'.')));}
      if(d.notes.includes('detached')){const ap=d.plan.layout.detached?.apron||24;say.push(L('Gara tách rời phía sau nhà, đường xe chạy dọc một bên. Khoảng sân trước cửa gara '+ap+' ft để lùi xe và lối xe rộng 10 ft là cỡ thiết kế thường dùng, không phải số của luật.',
        'Detached garage behind the house, driveway along one side. The '+ap+' ft apron in front of the garage doors and the 10 ft lane are usual design sizes, not code numbers.'));}
      if(d.notes.includes('detached-auto'))say.push(L('Gara gắn liền sẽ làm phòng dài như hành lang, nên app đặt gara tách rời. Có thể kéo gara về chỗ khác trong bản vẽ 2D.','An attached garage would make hall-like rooms, so the app put the garage behind the house. You can move it in the 2D plan.'));
      if(d.notes.includes('detached-nofit'))say.push(L('Lô không đủ chỗ cho gara tách rời cùng nhà này, nên gara gắn liền nhà.','The lot has no room for a detached garage with this house, so the garage is attached.'));
      if(d.notes.includes('area-cut'))say.push(L('Diện tích nhà được giảm cho vừa mức sàn tối đa khi tính cả gara.','The house area was reduced to fit the floor-area cap with the garage counted.'));
      if(d.notes.includes('garage-two'))say.push(state.garage==='3'?L('Gara 3 xe không đặt vừa lô này mà không làm phòng dài như hành lang, nên bản thiết kế có gara 2 xe.',
        'A 3-car garage does not fit this lot without hall-like rooms, so the design has a 2-car garage.'):L('Chỉ đủ chỗ cho gara 2 xe.','Only a 2-car garage fits.'));
      if(d.notes.includes('garage-one'))say.push(L('Chỉ đủ chỗ cho gara 1 xe.','Only a 1-car garage fits.'));
      if(d.notes.includes('garage-none'))say.push(L('Bản thiết kế này không có gara.','This design has no garage.'));
      if(d.notes.includes('bed-down'))say.push(L('Có phòng ngủ ở tầng 1 vì tầng 2 không đủ chỗ.','A bedroom is on floor 1 because floor 2 has no room for all of them.'));
      if(d.notes.includes('no-bath-down'))say.push(L('Tầng 1 không có WC vì bạn chỉ chọn 1 phòng tắm.','Floor 1 has no bathroom because only 1 was asked for.'));
      if(!d.setbacks)say.push(L('Chưa trừ khoảng lùi vì chưa tra quy định cho lô này.','Setbacks are not taken off because the rules for this lot were not looked up.'));
      if(say.length)note(say.join(' ')).id='flow-design-note';
      lawCheck(d,note);
    }else if(d)note(LayoutSync.why(d),'warn').id='flow-no-plan';
    if(choice&&(!d||meets(choice)))add('template',state.project==='remodel'?L('Bắt đầu từ mẫu cải tạo','Start from the remodel plan'):L('Dùng mẫu có sẵn phù hợp','Use a sample plan that fits'),
      [choice.name,choice.plan.stories+L(' tầng',choice.plan.stories===1?' floor':' floors'),area(choice.floor),choice.beds+L(' phòng ngủ',' bed'),choice.baths+L(' phòng tắm',' bath')].join(' · ')+
      (choice.yard?'':L('. Bỏ hồ bơi, pergola vì không đủ chỗ','. Pool and pergola left out, no room'))+L('. Chỉnh phòng tiếp trong 2D','. Edit the rooms in 2D'),()=>template(choice));
    else if(!blocked&&!d)note(L('Chưa có mẫu nào vừa vùng xây và giới hạn sàn với số tầng đã chọn. Kích thước đất không bị đổi.','No sample plan fits the buildable area and floor limit with these stories. The lot size is not changed.'),'warn').id='flow-no-plan';
    if(pending)add('lot',L('Đưa khu đất sang bản vẽ 2D','Send the lot to the 2D sheet'),L('Giữ các phòng đang có trên bản vẽ','Keeps the rooms already on the drawing'),sendLot);
    if(!blocked)add('library',L('Xem thư viện mặt bằng','Browse the plan library'),l?L('So các mẫu trên khu đất này','Compare plans on this lot'):L('So các mẫu trên khu đất hiện tại','Compare plans on the current lot'),async()=>{
      if(pending){if(!await sendLot())return;}else sheet();
      $('tool-library').click();
    });
    if(!pending)add('sheet',L('Mở bản vẽ hiện tại','Open the current drawing'),L('Không thay đổi gì','Nothing is changed'),sheet);
    add('quote',L('Gửi yêu cầu báo giá','Request a quote'),L('Nhu cầu và ngân sách được điền sẵn','Your needs and budget are filled in'),quote);
    add('ask',L('Hỏi trợ lý','Ask the assistant'),L('Giải thích quy định và bản vẽ','Questions about rules and drawings'),()=>{$('studio-dialog').close();Advisor.open();});
    if(state.stories==='3')el(foot,'p',L('Bản vẽ 2D và 3D hiện chỉ hỗ trợ tối đa 2 tầng.','The 2D and 3D tools currently support up to 2 stories.'),'warn').id='flow-stories-note';
  }
  // Opening again after a language change closes the detailed lookup and keeps the lot, so a page can check hasLookup() first.
  return {open,isOpen:()=>!!head?.isConnected,hasLookup:siteOpen,brief:()=>({area:state.area,stories:state.stories,project:state.project})};
})();
