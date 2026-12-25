// The classifier can only select a topic. All numbers and links come from the current design and local guides.
const Advisor=(()=>{
  const corpus={
    setbacks:'khoảng lùi ranh đất lùi trước lùi sau cạnh khoảng cách dịch nhà vượt ranh mặt tiền setback boundary front rear side move shift yard fit',
    area:'diện tích sàn mật độ xây dựng tổng sàn chiếm đất diện tích đất rộng bao nhiêu floor area coverage FAR square footage lot size',
    height:'chiều cao độ cao cao bao nhiêu số tầng mấy tầng tầng lầu height tall stories floors storeys levels',
    adu:'adu jadu nhà phụ căn phụ nhà sau nhà nhỏ sân sau granny cottage accessory dwelling secondary unit',
    cost:'giá tiền dự toán chi phí xây nhà ngân sách estimates cost price budget dollars money',
    permit:'giấy phép xin phép miễn phép lệ phí cấp phép thủ tục hồ sơ permit exemption permits approval fees filing',
    site:'quy hoạch mã vùng khu vực quy định ngoại lệ vị trí zoning district overlays restrictions location',
    review:'kết quả kiểm tra gợi ý sửa lỗi vấn đề thiết kế phương án report review plan improve issue help fix changes'
  };
  // Multinomial naive Bayes with Vietnamese accent folding and equal topic priors.
  const words=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d').match(/[a-z0-9]+/g)||[];
  const vocabulary=new Set(words(Object.values(corpus).join(' ')));
  const model=Object.entries(corpus).map(([key,phrase])=>{
    const tokens=words(phrase),counts=new Map();
    tokens.forEach(w=>counts.set(w,1+(counts.get(w)||0)));
    return {key,counts,n:tokens.length};
  });
  // Words that carry no topic: "bao nhiêu", "nhà", and English "can"/"do" (same as "căn"/"độ" after accent folding).
  const stop=new Set(['bao','nhieu','nha','can','do']);
  // The guides cover fences only under permits. Never answer other fence questions with house limits.
  const fence=query=>/\b(hang rao|fences?|fencing)\b/.test(words(query).join(' '));
  function classify(query){
    if(fence(query))return words(query).some(w=>['permit','permits','phep'].includes(w))?'permit':null;
    const phrase=words(query).join(' ').replace(/\b(toi da|toi thieu|maximum|minimum|max|min)\b/g,' ');
    const tokens=words(phrase).filter(t=>vocabulary.has(t)&&!stop.has(t));
    if(!tokens.length)return null;
    if(/\b(khoang lui|setbacks?|ranh dat)\b/.test(phrase))return 'setbacks';
    if(/\b(do cao|chieu cao|may tang|so tang|height|stories|storeys)\b/.test(phrase))return 'height';
    if(/\b(j?adu|nha phu)\b/.test(phrase)&&!tokens.some(t=>['permit','permits','phep','gia','cost','price','phi'].includes(t)))return 'adu';
    const ratings=model.map(({key,n,counts})=>[key,tokens.reduce((a,w)=>a+Math.log(((counts.get(w)||0)+1)/(n+vocabulary.size)),0)]);
    return ratings.sort((a,b)=>b[1]-a[1])[0][0];
  }
  const topics={setbacks:[2],area:[1,5,6],height:[3,4],adu:[7],permit:[9,10],site:[0,11],cost:[10],review:[]};
  const topicVi={Zoning:'Quy hoạch', 'Lot size':'Diện tích lô', Setbacks:'Khoảng lùi', Height:'Chiều cao', Stories:'Số tầng', 'Lot coverage':'Mật độ xây dựng', 'Floor area':'Hệ số sàn (FAR)', 'Accessory dwellings':'Nhà phụ ADU', 'Construction codes & methods':'Quy chuẩn xây dựng', 'Permit exemptions':'Miễn giấy phép', 'Fees & filing':'Lệ phí & hồ sơ', 'Exceptions & timing':'Ngoại lệ & hiệu lực'};
  function open(){
    const root=Studio.open(L('Hỏi về bản vẽ','Ask about this design'));
    const {el,button}=Studio;
    const guide=currentGuide();
    el(root,'small',(guide?guide.city+' · '+guideScope(guide):L('Chưa chọn khu quy hoạch','No district selected'))+' · '+L('AI chọn chủ đề trên máy. Kết quả dùng quy tắc và nguồn đã lưu.','Local AI selects a topic. Answers use saved sources and rules.'));
    const chips=el(root,'div',null,'row');
    const form=el(root,'form',null,'row');
    const input=el(form,'input');input.placeholder=L('Ví dụ: Nhà cần dịch bao nhiêu để đủ khoảng lùi?','How far should I move the house?');
    input.setAttribute('aria-label',input.placeholder);input.maxLength=400;input.style.flex='1 0 180px';
    const send=el(form,'button',L('Hỏi','Ask'),'primary');
    const result=el(root,'article');result.id='answer';result.setAttribute('aria-live','polite');
    const labels={review:L('Tổng quan','Review'),setbacks:L('Khoảng lùi','Setbacks'),area:L('Diện tích','Area'),height:L('Chiều cao','Height'),adu:'ADU',cost:L('Dự toán','Estimate'),permit:L('Giấy phép','Permits'),site:L('Quy hoạch','Zoning')};
    function answer(key,method=''){
      result.replaceChildren();
      const say=t=>el(result,'p',t);
      if(!key){say(L('Chưa xác định được chủ đề. Hãy chọn một nút phía trên.','Topic unclear. Choose a topic above.'));return;}
      el(result,'h3',labels[key]);
      const ev=evalCAD(),p=ev.parcel;
      const included={area:['lot','floor','coverage'],height:['height'],adu:['adu','lot'],review:p.checks.map(c=>c.key)}[key]||[];
      const checks=p.checks.filter(c=>included.includes(c.key));
      const names={lot:L('Lô đất','Lot'),height:L('Chiều cao','Height'),coverage:L('Chiếm đất','Footprint'),floor:L('Sàn ước tính','Estimated floor area'),adu:'ADU'};
      if(key==='review'||key==='setbacks'){
        say(p.status);
        if(p.bounds&&p.hasHouse)for(const [edge,m] of Object.entries(p.margins)){
          if(m.actual<m.min)say(({top:L('Trên','Top'),bottom:L('Dưới','Bottom'),left:L('Trái','Left'),right:L('Phải','Right')})[edge]+' · '+m.actual+' ft / '+m.min+' ft · '+L('thiếu ','short by ')+(m.min-m.actual)+' ft');
        }
        if(!p.bounds)say(L('Chưa có phép so khoảng lùi cho loại lô hoặc công trình này.','Setback comparison unavailable for this site or project.'));
        if(p.move)say(L('Dùng nút dịch bên dưới số đo để xem phương án. ','Use the shift button below measurements to preview the move. ')+p.notes.find(t=>t.includes(' ft')&&/[↑←↓→]/.test(t)));
        else if(p.attempted)say(L('Không đủ khoảng trống để dịch cả khối. Cần đổi bố cục.','No clear translation. Revise the layout.'));
        if(p.overlap)say(L('Có phòng chồng lấn. Hãy tách chúng trước khi kiểm tra diện tích.','Resolve room overlaps before comparing area.'));
      }
      if(key==='area')say(L('Diện tích lô','Lot area')+' · '+p.area+' ft²');
      if(key==='cost')say(ev.total==null?L('Chưa có dự toán phù hợp. Kiểm tra vùng giá và phòng chồng lấn.','Cost unavailable. Check regional coverage and overlaps.'):L('Ước tính theo mô hình ZIP California','California ZIP model estimate')+' '+cadState.zip+' · '+fmt(ev.total)+'. '+L('Đây là số tham khảo, cần báo giá và xác nhận phí địa phương.','Confirm local fees and obtain a contractor quote.'));
      if(key==='height')say(L('Bản vẽ có ','Plan has ')+cadState.stories+L(' tầng. Chưa xác minh giới hạn tầng.',' floor(s). Story limit unverified.'));
      if(key==='adu'&&cadState.service!=='adu')say(L('Chọn ADU tách rời để so diện tích trên bản vẽ.','Choose Detached ADU to compare its area.'));
      if(key==='adu'&&p.adu?.mainShare&&!cadState.primaryFt)say(L('Nhập diện tích ở hợp lệ của nhà chính để tính ngưỡng.','Enter qualifying primary living area to calculate the limit.'));
      for(const c of checks){
        const delta=c.state==='high'?c.value-c.max:c.state==='low'?c.min-c.value:0;
        const range=c.max==null?'≥ '+c.min:c.min?c.min+'–'+Number(c.max.toFixed(2)):'≤ '+Number(c.max.toFixed(2));
        say(names[c.key]+' · '+(c.value??'?')+' '+c.unit+' / '+range+' '+c.unit+
          (delta?' · '+(c.state==='high'?L('vượt ','over by '):L('thiếu ','short by '))+Number(delta.toFixed(2))+' '+c.unit:c.value==null?L(' · thiếu dữ liệu',' · missing input'):L(' · trong ngưỡng mẫu',' · within sample range')));
      }
      if(!guide)say(L('Chọn khu quy hoạch mẫu để xem nguồn phù hợp.','Select a sample zone for local sources.'));
      else {
        const ids=key==='review'?guide.topics.map((t,i)=>p.sources.includes(t.url)?i:-1).filter(i=>i>=0):topics[key];
        const seen=new Set();
        for(const i of ids){
          const t=guide.topics[i];
          if(!t?.url||!t.summary||seen.has(t.url))continue;
          seen.add(t.url);
          const link=el(result,'a',topicLabel(t.topic)+' ↗');link.href=t.url;link.target='_blank';link.rel='noopener';
          if(key!=='review'&&LANG==='vi'){
            const details=el(result,'details');
            el(details,'summary','Xem ghi chú nguồn bằng tiếng Anh');
            el(details,'p',t.summary);
          }else if(key!=='review')say(t.summary);
          else el(result,'br');
        }
        if(!seen.size)say(L('Chưa có nguồn đầy đủ cho nội dung này.','Further source verification needed.'));
      }
      el(result,'small',method+' · '+L('Thông tin sơ bộ. Kiểm tra địa chỉ, ngoại lệ và ngày hiệu lực trước khi áp dụng.','Preliminary only. Check address, exceptions and effective dates.'));
    }
    for(const [k,v] of Object.entries(labels))button(chips,v,()=>answer(k,L('Tra trực tiếp','Direct lookup')));
    form.onsubmit=async e=>{
      e.preventDefault();
      const query=input.value.trim();if(!query)return;
      let key=classify(query),method=L('Phân loại cục bộ','Local classifier');
      let session;
      send.disabled=true;
      try{
        // Never trigger a model download or send the question or project to a remote model.
        const lm=window.LanguageModel,signal=AbortSignal.timeout(6500);
        const text=[{type:'text',languages:['en']}],langs={expectedInputs:text,expectedOutputs:text};
        if(LANG==='en'&&lm&&!fence(query)&&await lm.availability(langs)==='available'){
          session=await lm.create({...langs,signal,initialPrompts:[{role:'system',content:'Classify a building question. Return exactly one label from '+Object.keys(labels).join(', ')+', or unknown. No advice.'}]});
          const topic=(await session.prompt(query,{signal})).trim().toLowerCase();
          if(Object.hasOwn(labels,topic)){key=topic;method='On-device language model';}
        }
      }catch{}finally{session?.destroy();send.disabled=false;}
      if(result.isConnected)answer(key,method);
    };
    answer('review',L('Tra trực tiếp','Direct lookup'));
    input.focus();
  }
  return {open,classify};
})();
if(typeof module!=='undefined')module.exports=Advisor;
