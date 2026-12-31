// Demo start: the first question from app-preview.html (Gemini) drives app-flow.js on top of the full website.
// Loaded last by app-demo.html. The page opens on the question; a choice goes straight to step 2.
(()=>{
  const {el}=Studio,$=id=>document.getElementById(id),dialog=$('studio-dialog');
  const LOGO='<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 2.5l18 10.4v22.2L24 45.5 6 35.1V12.9z" fill="#F59E0B"/><path d="M24 10.5l11 6.4v12.7L24 36l-11-6.4V16.9z" fill="#111827"/><path d="M16.8 26.4L24 20l7.2 6.4V31H16.8z" fill="#FBBF24"/><path d="M22 31v-4.4h4V31z" fill="#111827"/></svg>';

  function entry(parent,choose,current){
    const top=el(parent,'div',null,'start-top');
    const h=el(top,'h1',L('Bạn muốn bắt đầu dự án nào?','What would you like to do?'));h.tabIndex=-1;
    el(top,'p',L('Lên ý tưởng ngôi nhà đơn giản, từng bước một.','Simple, guided home planning, one step at a time.'));
    const row=el(parent,'div',null,'start-cards');
    for(const [value,image,name,note] of [
      ['newbuild','assets/preview-new-home.jpg',L('Xây nhà mới','Build a New Home'),L('Từ khu đất trống hoặc nhà cũ đến ngôi nhà thiết kế riêng.','From an empty lot or teardown to a custom residence.')],
      ['remodel','assets/preview-remodel.jpg',L('Cải tạo nhà','Remodel My Home'),L('Làm mới bếp, phòng tắm, không gian sống hoặc cơi nới thêm phòng.','Transform your kitchen, bath, living space, or add a room.')]
    ]){
      const card=Studio.button(row,'',()=>choose(value),'start-card');card.id='flow-project-'+value;card.setAttribute('aria-pressed',String(current===value));
      const media=el(card,'span',null,'start-media'),img=el(media,'img');img.src=image;img.alt='';
      const body=el(card,'span',null,'start-body'),copy=el(body,'span');el(copy,'b',name);el(copy,'span',note);el(body,'i','→').setAttribute('aria-hidden','true');
    }
  }

  // Top bar inside the dialog header. The style sheet shows it only while the flow is open.
  const bar=document.createElement('div');bar.id='flow-topbar';dialog.querySelector('header').prepend(bar);
  const brand=el(bar,'span',null,'flow-brand');brand.innerHTML=LOGO;
  const name=el(brand,'span');el(name,'b','Beehive');el(name,'small','Design & Build');
  const langs=el(bar,'span',null,'flow-langs');langs.setAttribute('role','group');langs.setAttribute('aria-label','Language');
  for(const code of ['vi','en']){
    const b=Studio.button(langs,code.toUpperCase(),async()=>{
      if(code===LANG)return;
      if(AppFlow.hasLookup()&&!await Studio.ask(L('Đổi ngôn ngữ sẽ đóng phần tra cứu địa chỉ. Nhu cầu đã nhập vẫn được giữ. Tiếp tục?','Changing the language closes the address lookup. Your other answers are kept. Continue?')))return;
      setLang(code);sync();AppFlow.open();
    });
    b.dataset.code=code;
  }

  const back=Studio.button(document.body,'',()=>AppFlow.open());back.id='flow-return';
  function sync(){
    langs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.code===LANG)));
    back.textContent='←';el(back,'span',L(' Các bước',' My steps'));back.setAttribute('aria-label',L('Quay lại các bước','Back to my steps'));
  }
  // The website's own language buttons, below the dialog, change the same setting.
  document.querySelectorAll('#top-nav .lang-btn').forEach(b=>b.addEventListener('click',sync));
  // Nothing sits behind the first question yet, so Escape does not leave it.

  // T7: the photo gallery is the landing page; the steps open from a card or the gallery's button.
  sync();$('app-cover')?.remove();

  // BH-APP-06: Customer needs & lot comparison bar inside the 2D design workspace.
  // Reads entered needs passively from the guided flow DOM without modifying index.html or app-flow.js.
  const brief={project:'',rules:'',area:'',stories:'',beds:'',baths:'',budgetIdx:0,budgetText:'',touched:false};
  const num=v=>{const n=Number(v);return Number.isFinite(n)&&n>0?n:null;};
  const fmtSf=v=>Number.isFinite(v)?Math.round(v).toLocaleString('en-US')+' ft²':L('Chưa nhập','Not set');
  const fmtDelta=d=>(d>0?'+':d<0?'−':'')+Math.round(Math.abs(d)).toLocaleString('en-US')+' ft²';

  function captureFlowInputs(){
    const area=$('flow-area'),stories=$('flow-stories'),beds=$('flow-beds'),baths=$('flow-baths'),budget=$('flow-budget');
    if(area){brief.area=area.value.trim();brief.touched=true;}
    if(stories){brief.stories=stories.value;brief.touched=true;}
    if(beds){brief.beds=beds.value.trim();brief.touched=true;}
    if(baths){brief.baths=baths.value.trim();brief.touched=true;}
    if(budget){
      brief.budgetIdx=budget.selectedIndex;
      brief.budgetText=budget.selectedIndex>0?budget.options[budget.selectedIndex].textContent.trim():'';
      brief.touched=true;
    }
  }
  function resetBrief(){Object.assign(brief,{project:'',rules:'',area:'',stories:'',beds:'',baths:'',budgetIdx:0,budgetText:'',touched:false});}

  dialog.addEventListener('click',e=>{
    const btn=e.target.closest('button');if(!btn)return;
    if(btn.id==='flow-project-newbuild'){brief.project='newbuild';brief.touched=true;}
    else if(btn.id==='flow-project-remodel'){brief.project='remodel';brief.touched=true;}
    else if(btn.id==='flow-rules-yes'){brief.rules='yes';brief.touched=true;}
    else if(btn.id==='flow-rules-no'||btn.id==='flow-skip'){brief.rules='no';brief.touched=true;}
    else if(btn.id==='flow-restart'){resetBrief();}
    else if(btn.id==='flow-next'||btn.id.startsWith('flow-tool-')){captureFlowInputs();}
    setTimeout(renderBrief,40);
  });
  dialog.addEventListener('input',e=>{if(/^flow-(area|beds|baths)$/.test(e.target.id))captureFlowInputs();});
  dialog.addEventListener('change',e=>{if(/^flow-(stories|budget)$/.test(e.target.id))captureFlowInputs();});

  const centerCol=$('cad-center-col'),parcelBar=$('cad-parcel-bar');
  const briefBar=document.createElement('section');
  briefBar.id='app-design-brief';
  briefBar.setAttribute('aria-label',L('Tóm tắt khu đất và nhu cầu','Lot and needs summary'));
  const compact=matchMedia('(max-width: 767px), (min-width: 1024px) and (max-height: 700px)');
  briefBar.classList.toggle('collapsed',compact.matches);
  compact.addEventListener('change',()=>{
    briefBar.classList.toggle('collapsed',compact.matches);
    syncBriefToggle();
  });
  if(centerCol&&parcelBar){centerCol.insertBefore(briefBar,parcelBar);document.body.classList.add('has-app-brief');}

  const head=el(briefBar,'div',null,'ab-head');
  const titleWrap=el(head,'div',null,'ab-title-wrap');
  const badge=el(titleWrap,'span',null,'ab-badge');
  const meta=el(titleWrap,'span',null,'ab-meta');
  const acts=el(head,'div',null,'ab-actions');
  const statusPill=el(acts,'span',null,'ab-pill-ok');
  const toggleBtn=Studio.button(acts,'',()=>{
    briefBar.classList.toggle('collapsed');
    syncBriefToggle();
  },'ab-toggle');
  const briefBody=el(briefBar,'div',null,'ab-body');
  const grid=el(briefBody,'div',null,'ab-grid');
  const card=(cls,label)=>{const c=el(grid,'div',null,'ab-card '+cls),l=el(c,'span',label,'ab-label'),v=el(c,'b','—','ab-value'),s=el(c,'span','','ab-sub');return {l,v,s};};
  const cLot=card('',''),cTarget=card('ab-card-target',''),cActual=card('ab-card-actual',''),cBuild=card('','');
  const roomsRow=el(briefBody,'div',null,'ab-rooms');
  const chips=el(roomsRow,'div',null,'ab-chips');
  const colors=el(roomsRow,'div',null,'ab-colors');
  const warnBox=el(briefBody,'div',null,'ab-warns');warnBox.setAttribute('role','status');

  function syncBriefToggle(){
    const c=briefBar.classList.contains('collapsed');
    toggleBtn.setAttribute('aria-expanded',String(!c));
    toggleBtn.textContent=c?L('Chi tiết ▾','Details ▾'):L('Thu gọn ▴','Hide ▴');
  }

  function renderBrief(){
    if(!briefBar.isConnected)return;
    const sum=Studio.lotSummary(cadState);
    const ev=evalCAD();
    // T15: an option picked in the steps fills the area without a keystroke, so read the steps' state as well.
    const targetArea=num(brief.area)||(typeof AppFlow!=='undefined'&&AppFlow.brief?num(AppFlow.brief().area):0);
    const actualArea=ev.overlaps.length?null:ev.condSf;
    const buildable=Number.isFinite(sum.buildableArea)?sum.buildableArea:null;
    // Both floors; a WC without a shower counts as half a bathroom.
    const placed=[...cadState.rooms,...(Parcel.upper(cadState)||[])];
    const placedBeds=placed.filter(r=>r.type==='bedroom').length;
    const placedBaths=placed.reduce((n,r)=>n+(r.type==='bath'?r.half?.5:1:0),0);
    const wantBeds=brief.beds!==''?Number(brief.beds):null;
    const wantBaths=brief.baths!==''?Number(brief.baths):null;
    const wantStories=brief.stories==='3'?3:(num(brief.stories)||null);

    briefBar.setAttribute('aria-label',L('Tóm tắt khu đất và nhu cầu','Lot and needs summary'));
    const projLabel=brief.project==='remodel'?L('Cải tạo nhà','Remodel'):brief.project==='newbuild'?L('Xây nhà mới','Build new'):L('Thiết kế 2D','2D Plan');
    badge.textContent=projLabel;
    const budgetPart=brief.budgetIdx>0&&$('lf-budget')?.options[brief.budgetIdx]?$('lf-budget').options[brief.budgetIdx].textContent.trim():brief.budgetText;
    const parts=[
      sum.zone||L('Chưa rõ Zoning','Zone not set'),
      sum.apn?'APN '+sum.apn:null,
      budgetPart||null
    ].filter(Boolean);
    meta.textContent=parts.join(' · ');

    // 4 key comparison cards
    cLot.l.textContent=L('Diện tích lô đất','Lot area');
    cLot.v.textContent=fmtSf(sum.lotArea);
    cLot.s.textContent=sum.apn?('APN '+sum.apn):L('Chưa nạp APN thực tế','No verified APN yet');
    cLot.s.className='ab-sub';

    cTarget.l.textContent=L('Diện tích mong muốn','Target area');
    cTarget.v.textContent=targetArea?fmtSf(targetArea):L('Chưa nhập','Not set');
    cTarget.s.textContent=brief.project==='remodel'?L('Theo nhu cầu cải tạo','Customer remodel goal'):L('Theo nhu cầu khách nhập','Customer target goal');
    cTarget.s.className='ab-sub';

    cActual.l.textContent=L('Thiết kế 2D thực tế','Actual 2D design');
    cActual.v.textContent=actualArea!=null?fmtSf(actualArea):L('Đang chồng lấn','Overlap');
    if(actualArea!=null&&targetArea){
      const d=actualArea-targetArea;
      const pct=Math.abs(d)/targetArea;
      cActual.s.textContent=Math.abs(d)<1?L('Khớp nhu cầu','Matches target'):L('Lệch ','Diff ')+fmtDelta(d)+(pct>0.1?' ('+Math.round(pct*100)+'%)':'');
      cActual.s.className='ab-sub '+(pct>0.1&&Math.abs(d)>150?'warn':'ok');
    }else{
      cActual.s.textContent=L('Tổng diện tích phòng ở 2D','Total 2D living area');
      cActual.s.className='ab-sub';
    }

    cBuild.l.textContent=L('Vùng có thể xây','Buildable area');
    cBuild.v.textContent=buildable!=null?fmtSf(buildable):L('Chưa tính','Not calc.');
    cBuild.s.textContent=sum.mode==='studied'?(sum.unconfirmed?L('Mô phỏng — cần xác nhận','Simulation — unconfirmed'):L('Theo ranh & quy hoạch','From parcel & zoning')):L('Khoảng lùi tham khảo','Reference setbacks');
    cBuild.s.className='ab-sub '+(sum.mode!=='studied'||sum.unconfirmed?'warn':'ok');

    // Room & story count vs customer needs
    chips.replaceChildren();
    const addChip=(text,cls='')=>el(chips,'span',text,'ab-chip '+cls);
    const bedText=L('Phòng ngủ: ','Bedrooms: ')+placedBeds+(wantBeds!=null?' / '+wantBeds:'');
    addChip(bedText,wantBeds!=null?(placedBeds===wantBeds?'ok':'warn'):'');
    const bathText=L('Phòng tắm: ','Bathrooms: ')+placedBaths+(wantBaths!=null?' / '+wantBaths:'');
    addChip(bathText,wantBaths!=null?(placedBaths>=wantBaths&&Math.abs(placedBaths-wantBaths)<1?'ok':'warn'):'');
    const stText=L('Số tầng: ','Stories: ')+cadState.stories+(wantStories!=null?' / '+(wantStories===3?'3+':wantStories):'');
    addChip(stText,wantStories!=null?(wantStories===3||cadState.stories!==wantStories?'warn':'ok'):'');

    // Unified 3-color legend
    colors.replaceChildren();
    for(const [sw,txt] of [
      ['sw-blue',L('Ranh đất thực tế','Lot boundary')],
      ['sw-green',L('Vùng có thể xây','Buildable area')],
      ['sw-red',L('Khoảng lùi','Setback')]
    ]){const sp=el(colors,'span',null,'ab-swatch');el(sp,'i',null,sw);el(sp,'span',txt);}

    // Clear mismatch warnings
    const warns=[];
    if(ev.overlaps.length)warns.push(L('Phòng đang chồng lấn: ','Overlapping rooms: ')+ev.overlaps.join(', ')+'.');
    if(ev.parcel?.outside)warns.push(L('Có ','')+ev.parcel.outside+L(' phòng nằm ngoài ranh đất hoặc vùng xây dựng.',' room(s) sit outside the lot or buildable area.'));
    if(actualArea!=null&&targetArea){
      const d=actualArea-targetArea;
      if(Math.abs(d)>150&&Math.abs(d)/targetArea>0.1){
        const absStr=Math.round(Math.abs(d)).toLocaleString('en-US')+' ft²';
        warns.push(L(`Diện tích thiết kế 2D (${fmtSf(actualArea)}) đang ${d>0?'lớn hơn':'nhỏ hơn'} nhu cầu (${fmtSf(targetArea)}) khoảng ${absStr}.`,
          `Actual 2D area (${fmtSf(actualArea)}) is ${absStr} ${d>0?'above':'below'} your target (${fmtSf(targetArea)}).`));
      }
    }
    if(wantBeds!=null&&placedBeds!==wantBeds){
      warns.push(L(`Mẫu hiện có ${placedBeds} phòng ngủ, nhu cầu bạn nhập là ${wantBeds}.`,`Plan has ${placedBeds} bedroom(s); your target is ${wantBeds}.`));
    }
    if(wantBaths!=null&&Math.abs(placedBaths-wantBaths)>=0.5){
      warns.push(L(`Mẫu hiện có ${placedBaths} phòng tắm, nhu cầu bạn nhập là ${wantBaths}.`,`Plan has ${placedBaths} bathroom(s); your target is ${wantBaths}.`));
    }
    if(wantStories===3)warns.push(L('Bạn chọn 3 tầng trở lên nhưng bản vẽ 2D/3D hiện hỗ trợ tối đa 2 tầng.','You requested 3+ stories; 2D/3D tools currently support up to 2.'));
    else if(wantStories!=null&&cadState.stories!==wantStories){
      warns.push(L(`Mẫu hiện là ${cadState.stories} tầng, nhu cầu bạn nhập là ${wantStories} tầng.`,`Plan is ${cadState.stories} story(ies); your target is ${wantStories}.`));
    }
    if(actualArea!=null&&buildable!=null&&actualArea>buildable&&cadState.stories===1){
      warns.push(L(`Diện tích 1 tầng (${fmtSf(actualArea)}) vượt vùng có thể xây (${fmtSf(buildable)}).`,`Single-story area (${fmtSf(actualArea)}) exceeds buildable area (${fmtSf(buildable)}).`));
    }
    if(sum.warning)warns.push(sum.warning);

    warnBox.replaceChildren();
    warnBox.hidden=!warns.length;
    for(const w of warns)el(warnBox,'div','⚠ '+w);
    statusPill.className=warns.length?'ab-pill-warn':'ab-pill-ok';
    statusPill.textContent=warns.length?L(warns.length+' lưu ý',''+warns.length+' note'+(warns.length>1?'s':'')):L('Phù hợp','On target');
    syncBriefToggle();
  }

  // Re-sync whenever 2D canvas stats or language change without monkey-patching index.html.
  const obs=new MutationObserver(renderBrief);
  for(const id of ['cad-total-sf','cad-pm-apn','cad-pm-zone','cad-pm-lot','cad-pm-build','cad-status-badges']){
    const n=$(id);if(n)obs.observe(n,{childList:true,characterData:true,subtree:true});
  }
  document.querySelectorAll('#top-nav .lang-btn').forEach(b=>b.addEventListener('click',()=>setTimeout(renderBrief,30)));
  renderBrief();
})();
