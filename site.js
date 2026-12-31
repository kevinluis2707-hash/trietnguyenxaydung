// Site study dialog: address lookup, lot lines, zone, buildable area and transfer to the 2D sheet.
// The typed address stays in this dialog. It is never saved with the design.
const Site=(()=>{
  const {el,button}=Studio;
  const ft=n=>String(+n.toFixed(1)),sf=n=>Math.round(n).toLocaleString('en-US')+' ft²';
  let run=0,last=null;
  const blocks=()=>({
    'zone-industrial':L('Đất công nghiệp: không áp dụng luật nhà ở RS cho thửa này.','Industrial land: the RS housing rules are not applied to this parcel.'),
    'zone-split':L('Thửa chạm hoặc giao nhiều khu quy hoạch. Cần thành phố xác minh.','The parcel touches or crosses several zones. The city must confirm it.'),
    'zone-mismatch':L('Mã khu không khớp với bản đồ.','The zone code does not match the map.'),
    'zone-no-rules':L('Khu này chưa có dữ liệu luật trong app.','The app has no rules on file for this zone.'),
    'zone-commercial':L('Đây không phải đất ở. Beehive chỉ nhận nhà ở: ADU, nhà mới và sửa nhà. Không nhận công trình thương mại.','This is not residential land. Beehive only takes homes: ADUs, new houses and remodels. We do not take commercial projects.')
  });
  // Why a lot may not go to the 2D sheet.
  const reason=code=>blocks()[code]||(code==='size'?L('Lô quá 400 ft, bản vẽ 2D chưa hỗ trợ.','Lots over 400 ft are not supported on the 2D sheet.'):L('Đang đối chiếu quy hoạch…','Checking zoning…'));
  const sketch=()=>L('Mô phỏng, chưa xác nhận quy hoạch.','Simulation, zoning is unconfirmed.');
  const onSheet=lot=>cadState.lotW===lot.lotW&&cadState.lotD===lot.lotD&&JSON.stringify(cadState.outline)===JSON.stringify(lot.outline);
  // San Diego County ZIPs start with 919, 920 or 921 and use the app's San Diego rate. Other ZIPs get no rate, never a borrowed one.
  function knowZip(zip){
    if(!/^\d{5}$/.test(zip||''))return;
    if(!ZIP_DATA[zip]&&/^9(19|20|21)/.test(zip))ZIP_DATA[zip]={...ZIP_DATA['92101']};
    const list=document.getElementById('cad-zip');
    if(![...list.options].some(o=>o.value===zip))list.add(new Option(zip+' — '+(ZIP_DATA[zip]?'San Diego ('+ZIP_DATA[zip].mult+'x)':L('chưa có đơn giá','no local rate')),zip));
  }
  // Puts a lot from handle.lot() on the 2D sheet as it is. The caller asks first and redraws.
  function place(lot,service=lot.service){
    const {outline,lotW,lotD,corner,zip,site,heightFt}=lot;
    Studio.reset();knowZip(zip);
    Object.assign(cadState,structuredClone({outline,lotW,lotD,corner,site,heightFt}),{frontEdge:'bottom',zone:lot.city,zip:zip??cadState.zip,service,primaryFt:null});
    // Public parcel facts only. The typed address, the county address and owner details never go in here.
    // The area was studied for lot.service, so for another kind of project it stays a simulation.
    cadState.envelope=structuredClone({poly:lot.poly,zone:lot.zone,zoneCode:lot.zoneCode,apn:lot.apn,lotArea:lot.lotArea,buildableArea:lot.buildableArea,
      lotRing:lot.lotRing,envelopeRing:lot.envelopeRing,limits:lot.limits||null,unconfirmed:lot.unconfirmed||service!==lot.service,missing:lot.missing,key:Studio.envelopeKey(cadState)});
    document.getElementById('cad-lot-w').value=lotW;document.getElementById('cad-lot-d').value=lotD;
    last=lot;
  }
  async function transfer(lot,service){
    if(lot.block){showToast(reason(lot.block));return false;}
    if(!await Studio.ask((lot.unconfirmed?sketch()+' ':'')+L('Đưa ranh này sang bản vẽ 2D? Ranh, ghim, khu quy hoạch và lịch sử hoàn tác cũ sẽ được thay. Phòng, vách và cửa được giữ. Chọn Hủy để giữ nguyên.',
      'Send this lot to the 2D sheet? It replaces the old boundary, pin, zone and undo history. Rooms, partitions and doors stay. Cancel to keep everything.')))return false;
    place(lot,service);
    document.getElementById('studio-dialog').close();
    ws3Step=1;switchWorkspace(3);syncCADControls();Studio.toolbar();drawCAD();
    const c=Buildable.checkPlan(cadState,lot.limits,lot.poly),bad=[];
    if(c.overlap)bad.push(L('phòng chồng lấn','overlapping rooms'));
    if(c.outside)bad.push(c.outside+L(' phòng ngoài vùng xây',' room(s) outside the buildable area'));
    if(c.floorState==='high')bad.push(L('tổng sàn vượt FAR','floor area over FAR'));
    if(c.footprintState==='high')bad.push(L('chiếm đất vượt mức','footprint over the limit'));
    if(['low','high'].includes(c.aduState))bad.push(L('diện tích ADU ngoài mức','ADU size out of range'));
    showToast(bad.length?L('Đã đưa ranh sang 2D. Cần sửa: ','Lot sent to 2D. Fix: ')+bad.join(', ')+'.':!lot.poly?L('Đã đưa ranh sang 2D. Chưa có vùng xây.','Lot sent to 2D. No buildable area yet.'):
      L('Đã đưa ranh sang 2D. Nét xanh lá là vùng xây sơ bộ.','Lot sent to 2D. The green line is the preliminary buildable area.'));
    return true;
  }
  // changed runs after every recalculation. The returned handle keeps working after the dialog closes.
  function open(changed){
    const root=Studio.open(L('Khả năng xây dựng','Buildable area'));
    const token=()=>++run,job={id:token()};
    const model={point:null,geoid:'',zone:'',service:['newbuild','adu'].includes(cadState.service)?cadState.service:'newbuild',
      heightFt:cadState.heightFt,poly:null,roles:[],origin:'',apn:'',answers:{}};
    const data=()=>HousingData[model.geoid];
    let countyRing=null,cityCodes=null,local=null,entered='',checking=false,revision=0;
    // mapRing: the lot in WGS84, only when it came from the county map or GeoJSON. The map loads after a click.
    let mapRing=null,frame=null,overlay=null,fitted=null;
    function resetEvidence(){
      revision++;countyRing=null;cityCodes=null;local=null;entered='';checking=false;
    }
    // T30: a parcel on two residential zones with rules, and the person picked one of them: an estimate, not a conflict.
    const allCodes=()=>[...new Set([...(local?.codes||[]),...(cityCodes||[])])];
    const splitOk=()=>{const j=data(),c=allCodes();return !!j&&c.length>1&&c.includes(model.zone)&&(!entered||entered===model.zone)&&
      c.every(z=>/^R[SXTM]-/.test(z)&&Buildable.zoneCodes(j).includes(z));};
    function conflict(){
      if(splitOk())return false;
      return local?.boundary||local?.codes.length>1||(local?.codes.length===1&&local.codes[0]!==model.zone)
        || cityCodes?.length>1 || (cityCodes?.length===1 && cityCodes[0]!==model.zone)
        || (entered && entered!==model.zone);
    }
    // T6: the zone counts as confirmed when the City map returned exactly that one code for the parcel (T3), or the person typed it from ZAPP.
    const cityOk=()=>!!cityCodes&&cityCodes.length===1&&cityCodes[0]===model.zone;
    const scenario=()=>!!model.point && (checking||conflict()||splitOk()||!(entered?entered===model.zone:cityOk()));
    const field=(parent,title,node)=>{const l=el(parent,'label',title);l.append(node);return node;};
    const input=(parent,title,value='')=>{const n=document.createElement('input');n.value=value;return field(parent,title,n);};
    const select=(parent,title,options,value,change)=>{
      const n=document.createElement('select');n.style.cssText='display:block;width:100%;background:var(--bg-canvas)';
      for(const [v,t] of options)n.add(new Option(t,v));
      n.value=value;n.onchange=()=>change(n.value);return field(parent,title,n);
    };
    const section=title=>{const a=el(root,'article');a.style.marginBottom='12px';el(a,'h3',title);return a;};

    // 1. Location
    const s1=section(L('1. Địa chỉ','1. Address'));
    el(s1,'small',L('Khi bấm Tra cứu, địa chỉ và tọa độ được gửi tới dịch vụ miễn phí của U.S. Census. Địa chỉ ở San Diego được gửi thêm tới bản đồ công khai của Quận San Diego, và ranh thửa công khai được gửi tới bản đồ quy hoạch của thành phố. Tọa độ được gửi tới bản đồ ngập lụt của FEMA. Bản vẽ không được gửi và địa chỉ không được lưu.',
      'Look up sends the address and its coordinates to free U.S. Census services. San Diego addresses also go to the County of San Diego public map, and the public parcel boundary goes to the city zoning map. The coordinates go to the FEMA flood map. Your drawing is not sent and the address is not saved.'));
    const f1=el(s1,'form',null,'row'),address=input(f1,L('Địa chỉ đầy đủ tại Mỹ','Full U.S. address'));
    address.maxLength=120;address.autocomplete='off';address.id='site-address';
    address.placeholder='6881 Newberry St, San Diego, CA 92120';
    address.style.userSelect='text';address.style.webkitUserSelect='text';
    const go=el(f1,'button',L('Tra cứu','Look up'),'primary');
    // Keep native single-line paste (including undo) and normalize multiline street addresses.
    const cleanAddress=text=>text.replace(/[\u200B\uFEFF]/g,'').replace(/\s+/g,' ').trim();
    const pasteHint=el(s1,'small','');
    pasteHint.setAttribute('role','status');pasteHint.hidden=true;
    function insertAddress(text,replace){
      const value=cleanAddress(text);
      const start=replace?0:address.selectionStart,end=replace?address.value.length:address.selectionEnd;
      address.focus();
      if(!value||address.value.length-(end-start)+value.length>address.maxLength){
        pasteHint.hidden=false;
        pasteHint.textContent=value?L('Địa chỉ dài quá 120 ký tự.','Address exceeds 120 characters.'):L('Hãy sao chép địa chỉ trước.','Copy an address first.');
        return;
      }
      address.setRangeText(value,start,end,'end');
      address.dispatchEvent(new Event('input',{bubbles:true}));
    }
    address.addEventListener('paste',e=>{
      const text=e.clipboardData?.getData('text/plain');
      if(!text||text===cleanAddress(text))return;
      e.preventDefault();insertAddress(text,false);
    });
    const paste=button(f1,L('Dán','Paste'),async()=>{
      const previous=address.value;
      try{
        const text=await navigator.clipboard.readText();
        if(address.isConnected&&previous===address.value)insertAddress(text,true);
      }catch{
        address.focus();address.select();pasteHint.hidden=false;
        pasteHint.textContent=L('Nhấn Ctrl+V hoặc ⌘V. Trên điện thoại, nhấn giữ ô địa chỉ rồi chọn Dán.',
          'Press Ctrl+V or ⌘V. On mobile, touch and hold the address field and choose Paste.');
      }
    });
    paste.id='site-paste';paste.setAttribute('aria-label',L('Dán địa chỉ','Paste address'));
    go.style.order='1';
    const steps=el(s1,'div');steps.id='site-steps';steps.setAttribute('aria-live','polite');
    const city=select(s1,L('Cơ quan quản lý (tự chọn nếu không tra địa chỉ)','Jurisdiction (choose it if you skip the address)'),
      [['',L('Chưa xác định','Not set')],...Object.entries(HousingData).map(([k,j])=>[k,j.name+', '+j.state])],'',v=>{
        resetEvidence();model.geoid=v;model.zone='';
        if(model.origin==='geojson'&&v==='0666000')detectLocal(mapRing,job.id);
        else{drawZone();update();}
      });
    city.id='site-city';
    const reasons={network:['không kết nối được','could not connect'],refused:['dịch vụ từ chối','the service refused'],off:['chưa có nguồn chính thức dùng được','no working official source yet'],
      none:['không có kết quả','no result'],ambiguous:['có nhiều kết quả, cần tự chọn','several results, choose manually'],format:['dữ liệu không hợp lệ','invalid data']};
    const why=e=>L(...(reasons[e.code]||reasons.refused));
    // T23: ?timing=1 adds the time since the button press to each line, and a list of the map calls at the end.
    const TIMING=new URLSearchParams(location.search).has('timing');let t0=0;
    const since=()=>TIMING?' ['+Math.round(performance.now()-t0)+' ms]':'';
    const step=(name,text,ok)=>el(steps,'p',(ok?'✓ ':'• ')+name+': '+text+since(),ok?'':'warn');
    const timingReport=()=>{
      if(!TIMING)return;
      const box=el(steps,'pre',null,'timing');box.id='site-timing';box.style.cssText='font-size:11px;white-space:pre-wrap';
      box.textContent='TIMING total '+Math.round(performance.now()-t0)+' ms\n'+Lookup.log.map(e=>e.name+' start '+Math.round(e.start-t0)+' ms, took '+Math.round(e.ms)+' ms').join('\n');
    };
    async function locate(point,id){
      model.point=point;
      step(L('Tọa độ','Coordinates'),point.lat.toFixed(6)+', '+point.lng.toFixed(6),true);
      try{
        const j=await Lookup.jurisdiction(point);if(id!==job.id)return;
        const known=j&&HousingData[j.geoid];city.disabled=true;
        model.geoid=known?j.geoid:'';city.value=model.geoid;
        step(L('Cơ quan quản lý','Jurisdiction'),(j?j.name:L('ngoài ranh các thành phố, thuộc quận','outside city limits, county area'))+(known?'':' · '+L('Chưa hỗ trợ khu vực này','This area is not supported yet')),!!known);
      }catch(e){if(id!==job.id)return;step(L('Cơ quan quản lý','Jurisdiction'),why(e),false);}
      if(data()){
        const services=data().sources.services;
        let on=null,p;
        try{
          on=await Lookup.locate(services.locator,point.address,point);if(id!==job.id)return;
          model.point={...on,zip:point.zip};
          p=await Lookup.parcel(services.parcels,on,point.address);
        }catch(e){
          if(id!==job.id)return;
          // The County locator knows every address on file. No candidate usually means the house number does not exist.
          let around=null;
          // T35: also when the County knows the address but no parcel sits under its point (museums, public land, a point on
          // the street): look 60 m around, so the person can still tap their lot on the map.
          if(e.code==='none'){try{around=await Lookup.parcel(services.parcels,on||point,point.address,60);}catch{}}
          if(id!==job.id)return;
          if(around){
            const text=String(point.address||'').toUpperCase(),no=Number(text.match(/^\s*(\d+)/)?.[1]);
            const sameStreet=o=>{const st=o.situs.replace(/^\d+\s+/,'');return !!st&&(' '+text+' ').replaceAll(',',' ').includes(' '+st+' ');};
            const rank=o=>(sameStreet(o)?0:1e6)+Math.abs((Number(o.situs.match(/^\d+/)?.[0])||1e5)-no);
            p={list:around.list.filter(o=>o.ring).sort((a,b)=>rank(a)-rank(b)),exact:null,missing:!on};
            if(!p.list.length)p=null;
          }
          if(!p){
            // T35: nothing to pick: say so plainly and take the person to the lot size fields, so the flow goes on.
            const line=step(L('Thửa đất / APN','Parcel / APN'),L('Không tìm thấy lô nào quanh địa chỉ này trong dữ liệu của County. Nhập kích thước lô ở mục 2 để tính tiếp.','No lot was found around this address in the County data. Enter the lot size in step 2 to go on.'),false);
            const go=button(line,L('Nhập kích thước lô','Enter the lot size'),()=>{const w=document.getElementById('site-w');w?.scrollIntoView({block:'center'});w?.focus();});
            go.id='site-enter-lot';go.style.cssText='margin-left:8px;padding:4px 12px;font-size:12.5px';
          }
        }
        if(id!==job.id)return;
        // T23: fire, coastal and flood maps start now and run while the parcel and zone steps go on.
        // The coastal map is slow (about 9 s), so the zone result no longer waits for it.
        // T32: no map line may wait for ever. After 12 s a map that has not answered counts as "did not answer", and the
        // line says to verify, with the official map to check, instead of staying on "checking the map…".
        const cap=(pr,late)=>Promise.race([pr,new Promise(r=>setTimeout(()=>r(late),12000))]);
        const hintEach=(data().sources.hints||[]).map(h=>cap(Lookup.inside(h,on||point).then(value=>({status:'fulfilled',value}),reason=>({status:'rejected',reason})),{status:'rejected',reason:'timeout'}));
        const flP=cap(Lookup.flood(on||point).then(v=>({v}),()=>null),null);
        const use=async o=>{
          setPoly(Buildable.fromLngLat(o.ring),'gis',-1,o.ring);
          if(!model.poly)return;
          model.apn=o.apns.join(', ');countyRing=o.ring;
          if(model.geoid!=='0666000')return;
          // T23: the city zoning map is asked at the same time as the app's own zoning map is read.
          const cz=Lookup.cityZones(countyRing).catch(()=>null);
          await detectLocal(mapRing,id);if(id!==job.id)return;
          await zoneStep(id,cz);
        };
        const label=o=>'APN '+o.apns.slice(0,2).join(', ')+(o.apns.length>2?' +'+(o.apns.length-2):'')+(o.situs?' · '+o.situs:' · '+L('không ghi địa chỉ','no address on file'));
        if(p?.exact){
          step(L('Thửa đất','Parcel'),label(p.exact)+'. '+L('Ranh từ dữ liệu quận, không phải bản đo đạc.','County map data, not a survey.'),true);
          await use(p.exact);if(id!==job.id)return;
        }else if(p){
          step(L('Thửa đất / APN','Parcel / APN'),p.missing
            ?L('số nhà này không có trong sổ địa chỉ của County, có thể gõ chưa đúng. Chọn nhà của bạn trong các thửa gần đó, hoặc nhập ranh ở mục 2.','this house number is not in the County address records and may be mistyped. Pick your home from the nearby parcels, or enter the lot in step 2.')
            :L('không khớp chắc chắn với địa chỉ. Chọn thửa đúng hoặc nhập ranh ở mục 2.','no certain match with the address. Pick the right parcel or enter the lot in step 2.'),false);
          // T31: the person taps their lot on a small map instead of picking a parcel number they may not know.
          pickOnMap(steps,p.list.filter(o=>o.ring).slice(0,12),on||point,o=>{if(id!==job.id)return;steps.querySelector('#site-zone-wait')?.remove();step(L('Thửa đất','Parcel'),label(o)+'. '+L('Bạn đã chọn lô này trên bản đồ.','You picked this lot on the map.'),true);use(o);});
        }
        // T23: each map result shows as soon as it arrives, in a fixed place, so a slow map does not hold back the others.
        const hintList=data().sources.hints||[];
        const mapName=h=>({fire:L('Nguy cơ cháy','Fire hazard'),coastal:L('Ven biển','Coastal')}[h.overlay]||h.overlay);
        const slots=[...hintList.map(h=>el(steps,'p','• '+mapName(h)+': '+L('đang tra bản đồ…','checking the map…'))),el(steps,'p','• '+L('Ngập lụt (FEMA): đang tra bản đồ…','Flood (FEMA): checking the map…'))];
        const into=(slot,show)=>{if(id!==job.id)return;const before=steps.lastElementChild;show();const added=steps.lastElementChild;if(added!==before)slot.replaceWith(added);else slot.remove();drawZone();update();};
        // T16 (H6): every mapped risk shows Yes, "not in the mapped area" or Unknown. Outside a map is never shown as a No.
        const showHint=(h,r)=>{
          const name={fire:L('Nguy cơ cháy','Fire hazard'),coastal:L('Ven biển','Coastal')}[h.overlay]||h.overlay;
          if(r?.status!=='fulfilled'){
            const line=step(name,L('bản đồ không trả lời · Không kiểm tra được, cần xác minh. Trả lời ở mục 3 nếu bạn biết.','the map did not answer · Not checked, needs verification. Answer in step 3 if you know.'),false);
            if(h.overlay==='coastal'){line.append(' ');const a=el(line,'a',L('Xem trên ZAPP của thành phố ↗','Check on the City ZAPP map ↗'));a.href='https://www.sandiego.gov/zapp';a.target='_blank';a.rel='noopener noreferrer';}
            return;}
          if(r.value){
            model.answers[h.overlay]='yes';
            // The fire map is Very High only; SB 9 excludes Very High, while ADU setbacks apply to High too.
            if(h.overlay==='fire')model.fireVeryHigh=true;
            step(name,(h.overlay==='fire'?L('vùng Very High · ','Very High zone · '):L('lớp phủ ven biển · ','Coastal Overlay Zone · '))+L('điểm nằm trong vùng trên bản đồ. Đã điền “Có” ở mục 3.','the point is inside the mapped area. Set to “Yes” in step 3.'),true);
            return;
          }
          const out=step(name,h.overlay==='fire'
            ?L('không nằm trong vùng Very High đã lập bản đồ. App chưa có bản đồ vùng High; trả lời ở mục 3 nếu bạn biết.','not in the mapped Very High zone. The app has no High zone map; answer in step 3 if you know.')
            :L('không nằm trong lớp phủ ven biển đã lập bản đồ. Thành phố xác nhận khi xét hồ sơ.','not in the mapped Coastal Overlay Zone. The City confirms at plan review.'),true);
          // T24: "outside" on the first map is checked on the second map in the background. If they disagree, the
          // answer is left for the person and the line asks to verify; it never turns into a "No".
          if(h.second)Lookup.inside({...h.second,overlay:h.overlay},on||point).then(yes=>{
            if(!yes||id!==job.id||!out.isConnected)return;
            const warn=step(name,L('bản đồ thành phố nói không, bản đồ của County nói có · Không rõ. Cần xác minh với thành phố, hoặc trả lời ở mục 3.','the City map says no, the County map says yes · Unknown. Verify with the City, or answer in step 3.'),false);
            out.replaceWith(warn);drawZone();update();
          },()=>{});
        };
        const showFlood=fl=>{
          const floodName=L('Ngập lụt (FEMA)','Flood (FEMA)');
          model.flood=fl?.v||null;
          if(!fl){const line=step(floodName,L('bản đồ FEMA không trả lời · Không kiểm tra được, cần xác minh.','the FEMA map did not answer · Not checked, needs verification.'),false);
            line.append(' ');const a=el(line,'a',L('Xem trên msc.fema.gov ↗','Check on msc.fema.gov ↗'));a.href='https://msc.fema.gov/portal/search';a.target='_blank';a.rel='noopener noreferrer';}
          else if(!fl.v)step(floodName,L('FEMA không có bản đồ cho điểm này.','FEMA has no map for this point.'),false);
          else if(fl.v.sfha)step(floodName,L('Zone ','Zone ')+fl.v.zone+' · '+L('vùng ngập lụt đặc biệt (khả năng ngập 1% mỗi năm). Thường phải mua bảo hiểm lũ nếu vay thế chấp, và xây sửa phải theo quy định chống lũ. Cần xác minh với thành phố.','special flood hazard area (1% annual chance). Flood insurance is usually required with a mortgage, and work must follow flood rules. Verify with the city.'),false);
          else if(/0\.2/.test(fl.v.sub))step(floodName,L('Zone ','Zone ')+fl.v.zone+' · '+L('nguy cơ ngập vừa (khả năng 0,2% mỗi năm).','moderate flood risk (0.2% annual chance).'),true);
          else step(floodName,L('Zone ','Zone ')+fl.v.zone+' · '+L('nguy cơ ngập thấp.','minimal flood hazard.'),true);
        };
        await Promise.all([
          ...hintList.map((h,i)=>hintEach[i].then(r=>into(slots[i],()=>showHint(h,r)))),
          flP.then(fl=>into(slots.at(-1),()=>showFlood(fl)))]);
        if(id!==job.id)return;
        if(model.geoid==='0666000'&&!countyRing)step(L('Khu quy hoạch','Zone'),L('cần biết thửa đất trước. Chọn thửa ở trên hoặc nhập ranh ở mục 2.','the parcel is needed first. Pick it above or enter the lot in step 2.'),false).id='site-zone-wait';
      }
      drawZone();update();timingReport();
    }
    // T31: nearby County parcels drawn as a tap-to-pick map around the address point. No base map: the outlines, house
    // numbers from the County records and the address pin are enough to find one's own lot, and need no other source.
    function pickOnMap(parent,list,point,done){
      const box=el(parent,'div');box.id='site-pick-map';box.style.cssText='margin:8px 0 12px;max-width:520px';
      el(box,'p',L('Bấm vào lô nhà bạn trên bản đồ (chấm đỏ là địa chỉ bạn nhập), rồi bấm "Đúng lô này".','Tap your lot on the map (the red dot is the address you entered), then press "This is my lot".')).style.cssText='font-size:13.5px;margin:0 0 6px';
      const lat0=point.lat,k=111320,cx=Math.cos(lat0*Math.PI/180);
      const xy=([lng,lat])=>[(lng-point.lng)*cx*k,(lat0-lat)*k];
      const shapes=list.map(o=>({o,pts:o.ring.map(xy)}));
      const all=[...shapes.flatMap(s=>s.pts),[0,0]],xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
      const pad=6,x0=Math.min(...xs)-pad,y0=Math.min(...ys)-pad,w=Math.max(...xs)-x0+pad,h=Math.max(...ys)-y0+pad,u=Math.max(w,h)/100;
      const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg');
      svg.setAttribute('viewBox',[x0,y0,w,h].join(' '));svg.setAttribute('role','group');svg.setAttribute('aria-label',L('Bản đồ các lô gần địa chỉ','Map of lots near the address'));
      svg.style.cssText='width:100%;height:auto;max-height:420px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;touch-action:manipulation';
      const make=(tag,attrs,parentNode=svg)=>{const n=document.createElementNS(NS,tag);for(const [a,v] of Object.entries(attrs))n.setAttribute(a,v);parentNode.append(n);return n;};
      const inside=(pts,[x,y])=>{let c=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [xi,yi]=pts[i],[xj,yj]=pts[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}return c;};
      let chosen=null;const polys=[],lots=make('g',{}),labels=make('g',{'pointer-events':'none'});
      const ok=button(box,L('Đúng lô này','This is my lot'),()=>{if(chosen){box.remove();done(chosen.o);}},'primary');
      const info=el(box,'small','');info.style.cssText='display:block;opacity:.75;margin-top:4px';
      const paint=()=>{for(const {s,g} of polys){const on=s===chosen;g.setAttribute('fill',on?'#93c5fd':'#ffffff');g.setAttribute('stroke',on?'#1d4ed8':'#475569');g.setAttribute('stroke-width',u*(on?1.1:.5));if(on)lots.append(g);}
        ok.disabled=!chosen;info.textContent=chosen?(chosen.o.situs||L('Không ghi địa chỉ','No address on file'))+' · APN '+chosen.o.apns.slice(0,2).join(', '):L('Chưa chọn lô.','No lot picked yet.');};
      for(const sh of shapes){
        const g=make('polygon',{points:sh.pts.map(p=>p.join(',')).join(' '),stroke:'#475569','stroke-width':u*.5,fill:'#fff',tabindex:'0',role:'button',
          'aria-label':(sh.o.situs||'APN '+sh.o.apns[0])},lots);
        g.style.cursor='pointer';
        const pick=()=>{chosen=sh;paint();};g.addEventListener('click',pick);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();}});
        polys.push({s:sh,g});
        const n=sh.pts.length,c=sh.pts.reduce((a,p)=>[a[0]+p[0]/n,a[1]+p[1]/n],[0,0]);
        // House number and street from the County records, so the person can find their own lot.
        const [no,...st]=(sh.o.situs||'').split(' ');
        if(no){const t=make('text',{x:c[0],y:c[1]-u*1.2,'font-size':u*3.6,'font-weight':'700','text-anchor':'middle','dominant-baseline':'middle',fill:'#0f172a'},labels);t.textContent=no;
          const t2=make('text',{x:c[0],y:c[1]+u*2.6,'font-size':u*2.4,'text-anchor':'middle','dominant-baseline':'middle',fill:'#475569'},labels);t2.textContent=st.join(' ');}
      }
      make('circle',{cx:0,cy:0,r:u*1.8,fill:'#dc2626',stroke:'#fff','stroke-width':u*.6,'pointer-events':'none'});
      const north=make('text',{x:x0+w-u*3,y:y0+u*5,'font-size':u*4,'text-anchor':'end',fill:'#334155','pointer-events':'none'});north.textContent=L('↑ Bắc','↑ N');
      box.insertBefore(svg,ok);
      // The lot under the address pin starts out picked, so most people only confirm.
      chosen=shapes.find(sh=>inside(sh.pts,[0,0]))||null;paint();
      ok.style.cssText='margin-top:8px';ok.id='site-pick-ok';
    }
    // T3: both zoning sources are checked for the parcel. One code from both means a confirmed zone; anything else needs review.
    async function zoneStep(id,pending){
      const j=data();if(!j||!countyRing)return;
      let codes=null;
      try{codes=await (pending||Lookup.cityZones(countyRing));}catch{}
      if(id!==job.id)return;
      if(codes)cityCodes=codes;
      const mine=local?.codes||[],res=Buildable.resolveZone({detected:local,cityCodes:codes},j);
      model.zone=res.zone;
      const all=[...new Set([...mine,...(codes||[])])],name=L('Khu quy hoạch','Zone');
      const homes=all.filter(z=>/^R[SXTM]-/.test(z)),other=all.filter(z=>!/^R[SXTM]-/.test(z));
      if(res.block==='zone-industrial'||res.block==='zone-commercial'||(all.length===1&&!Buildable.zoneCodes(j).includes(all[0])&&!/^R[SXTME]/.test(all[0]))){
        // T30: say plainly that only homes are taken, and offer another address.
        const s=step(name,all.join(' / ')+' · '+L('Đây không phải đất ở. Beehive chỉ nhận nhà ở: ADU, nhà mới và sửa nhà. Không nhận công trình thương mại.','This is not residential land. Beehive only takes homes: ADUs, new houses and remodels. We do not take commercial projects.'),false);
        const again=button(s,L('Thử địa chỉ khác','Try another address'),()=>{clearAddress();address.value='';address.focus();});again.id='site-other-address';again.style.cssText='margin-left:8px;padding:4px 12px;font-size:12.5px';
      }
      else if(res.block==='zone-split'&&homes.length>1&&!other.length&&homes.every(z=>Buildable.zoneCodes(j).includes(z)))
        step(name,homes.join(' / ')+' · '+L('Thửa nằm trên 2 khu nhà ở. Chọn khu nơi đặt công trình ở mục 3 để tính sơ bộ. Thành phố phải xác nhận.','The parcel is on two residential zones. Pick the zone where the building goes in section 3 for an estimate. The City must confirm.'),false).id='site-zone-split';
      else if(res.block==='zone-split'&&other.length&&homes.length)
        step(name,all.join(' / ')+' · '+L('Thửa có phần đất không phải đất ở ('+other.join(', ')+'). Cần thành phố xác minh. Beehive chỉ nhận nhà ở.','Part of the parcel is not residential ('+other.join(', ')+'). The City must confirm. Beehive only takes homes.'),false);
      else if(res.block==='zone-split'||res.block==='zone-mismatch')
        step(name,all.join(' / ')+' · '+L('Thửa chạm ranh hai khu hoặc hai bản đồ không khớp. Cần xác minh với thành phố.','The parcel touches two zones or the two maps disagree. Verify with the city.'),false);
      else if(res.block==='zone-no-rules')
        step(name,all[0]+' · '+L('Chưa có luật cho khu này. Cần xác minh.','No rules for this zone yet. Verify with the city.'),false);
      else if(res.zone&&codes)
        step(name,res.zone+' · '+L('bản đồ thành phố và bản đồ trong app khớp nhau.','the city map and the app map agree.'),true);
      else if(res.zone)
        step(name,res.zone+' · '+L('chỉ theo bản đồ trong app, bản đồ thành phố không trả lời. Nên đối chiếu ZAPP.','from the app map only; the city map did not answer. Check ZAPP.'),false);
      else step(name,L('không xác định được. Đối chiếu trên ZAPP của thành phố ở mục 3.','could not be found. Check the city ZAPP map in step 3.'),false);
      drawZone();update();
    }
    async function detectLocal(ring,id){
      const stamp=++revision;
      checking=true;drawZone();update();
      let found;
      try{const s=performance.now();found=await LocalZoning.match(ring);Lookup.log.push({name:'localZones',start:s,ms:performance.now()-s});}
      catch{found={codes:[],unavailable:true};}
      if(stamp!==revision||id!==job.id||mapRing!==ring)return;
      local=found;checking=false;
      if(model.origin==='geojson'&&found.codes.length)city.value=model.geoid='0666000';
      model.zone=data()?Buildable.resolveZone({detected:found},data()).zone:'';
      drawZone();update();
    }
    function clearAddress(){
      job.id=token();city.disabled=false;go.disabled=false;
      Object.assign(model,{point:null,geoid:'',zone:'',apn:'',answers:{},flood:null,fireVeryHigh:false});city.value='';setPoly(null,'');drawZone();
      steps.replaceChildren();
    }
    // T23: the app's zoning map (9 MB) starts loading as soon as an address is typed.
    address.oninput=()=>{LocalZoning.preload?.().catch(()=>{});pasteHint.hidden=true;if(model.point||go.disabled||steps.childElementCount)clearAddress();};
    f1.onsubmit=async e=>{
      e.preventDefault();
      const text=address.value.trim();if(!text)return;
      // A new address must never keep the previous lot, zone or answers.
      clearAddress();const id=job.id;go.disabled=true;t0=performance.now();Lookup.log.length=0;
      try{
        const list=await Lookup.geocode(text);if(id!==job.id)return;
        if(!list.length)step(L('Địa chỉ','Address'),L('không tìm thấy. Kiểm tra số nhà, thành phố, bang.','not found. Check number, city and state.'),false);
        else if(list.length===1){step(L('Địa chỉ','Address'),list[0].address,true);await locate(list[0],id);}
        else{
          step(L('Địa chỉ','Address'),L('chọn đúng địa chỉ','choose the right match'),false);
          const row=el(steps,'div',null,'row');
          for(const m of list)button(row,m.address,()=>{steps.replaceChildren();step(L('Địa chỉ','Address'),m.address,true);locate(m,id);});
        }
      }catch(err){if(id===job.id)step(L('Địa chỉ','Address'),why(err),false);}
      finally{if(id===job.id)go.disabled=false;}
    };

    // 2. Lot
    const s2=section(L('2. Ranh đất và loại cạnh','2. Lot lines'));
    const r2=el(s2,'div',null,'row');
    const w=input(r2,L('Rộng (ft)','Width (ft)')),d=input(r2,L('Sâu (ft)','Depth (ft)'));
    w.type=d.type='number';w.min=d.min='1';w.step=d.step='any';w.id='site-w';d.id='site-d';
    button(r2,L('Dùng lô chữ nhật','Use rectangle'),()=>{
      const a=w.valueAsNumber,b=d.valueAsNumber;
      if(!(a>=10&&b>=10&&a<=2000&&b<=2000))return showToast(L('Nhập chiều rộng và sâu từ 10 đến 2000 ft.','Enter width and depth from 10 to 2000 ft.'));
      setPoly([{x:0,y:b},{x:a,y:b},{x:a,y:0},{x:0,y:0}],'manual',0);
    }).id='site-rect';
    button(r2,L('Lấy ranh đang vẽ','Use current drawing'),()=>{
      const s=cadState,front=['bottom','right','top','left'].indexOf(s.frontEdge);
      if(s.outline)setPoly(Buildable.clean(s.outline),'drawing');
      else setPoly([{x:0,y:s.lotD},{x:s.lotW,y:s.lotD},{x:s.lotW,y:0},{x:0,y:0}],'drawing',front);
    }).id='site-current';
    const gj=el(s2,'details');el(gj,'summary',L('Dán ranh GeoJSON từ bản đồ thửa đất','Paste a GeoJSON parcel boundary'));
    const area=el(gj,'textarea');area.rows=3;area.id='site-geojson';area.setAttribute('aria-label','GeoJSON');area.style.cssText='width:100%;border:1px solid #8da1c555;border-radius:9px;padding:8px;background:var(--glass-strong)';
    button(gj,L('Dùng ranh này','Use this boundary'),()=>{
      try{
        const ring=Lookup.geojson(area.value),poly=Buildable.fromLngLat(ring);
        if(!Parcel.simple(poly))throw Error('format');
        // A pasted polygon replaces the address, APN, overlay answers and any prior verification.
        clearAddress();address.value='';
        setPoly(poly,'geojson',-1,ring);
        detectLocal(mapRing,job.id);
      }
      catch(e){showToast(L('Không đọc được ranh: ','Could not read the boundary: ')+why(e));}
    }).id='site-geojson-use';
    const canvas=el(s2,'canvas');canvas.width=760;canvas.height=420;canvas.hidden=true;canvas.style.marginTop='10px';canvas.id='site-canvas';canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',L('Sơ đồ ranh đất, vùng có thể xây dựng và khoảng lùi','Diagram of the lot, buildable area and setback'));
    const legend=el(s2,'div',null,'cad-legend');legend.id='site-legend';legend.style.marginBottom='10px';
    const mapBox=el(s2,'div');mapBox.id='site-map-box';mapBox.hidden=true;
    const mapButton=button(mapBox,L('Xem ranh trên bản đồ','Show the lot on the map'),loadMap);mapButton.id='site-map-load';
    el(mapBox,'small',L('Bản đồ tải ảnh chụp của County San Diego (dự phòng: USGS) và thư viện từ unpkg. Tại đây bản đồ chỉ để xem, không đặt ghim.','The map loads County of San Diego imagery (USGS as fallback) and a library from unpkg. Here it is view-only and sets no pin.'));
    const hint=el(s2,'p'),edges=el(s2,'div',null,'row');edges.id='site-edges';
    const roleNames=()=>({'':L('Chưa chọn','Not set'),front:L('Mặt tiền','Front'),side:L('Cạnh bên','Interior side'),rear:L('Phía sau','Rear'),street:L('Cạnh giáp đường','Street side')});
    function setPoly(poly,origin,front=-1,ring=null){
      // Replacing a drawing does not change the looked-up address. A known
      // industrial or split zone must still block an RS estimate there.
      const previousCodes=model.point&&origin!=='gis'?cityCodes:null;
      const previousLocal=model.point&&origin!=='gis'?local:null;
      resetEvidence();cityCodes=previousCodes;local=previousLocal;model.apn='';
      if(model.point){model.zone='';drawZone();}
      const ok=poly&&Parcel.simple(poly);
      if(poly&&!ok)showToast(L('Ranh đất tự cắt hoặc quá nhỏ.','The boundary crosses itself or is too small.'));
      model.poly=ok?poly:null;model.origin=ok?origin:'';
      mapRing=ok&&ring?ring.map(([lng,lat])=>[lng,lat]):null;
      if(mapRing&&String(mapRing[0])!==String(mapRing.at(-1)))mapRing.push([...mapRing[0]]);
      model.roles=!ok?[]:front>=0?Buildable.guessRoles(poly,front):poly.map(()=>'');
      drawEdges();update();
    }
    function drawEdges(){
      edges.replaceChildren();
      const p=model.poly;canvas.hidden=!p;
      hint.textContent=!p?L('Chưa có ranh đất.','No boundary yet.'):model.roles.includes('front')?L('Kiểm tra lại từng cạnh. Lô góc: mặt tiền là cạnh giáp đường ngắn hơn.','Check every edge. On a corner lot the front is the narrower street edge.'):
        L('Chọn cạnh mặt tiền trước. Các cạnh khác được gợi ý để kiểm tra lại.','Set the front edge first. The other edges are then suggested for review.');
      if(!p)return;
      p.forEach((a,i)=>{
        const b=p[(i+1)%p.length];
        select(edges,L('Cạnh ','Edge ')+(i+1)+' · '+ft(Math.hypot(b.x-a.x,b.y-a.y))+' ft',Object.entries(roleNames()),model.roles[i],v=>{
          if(v==='front'&&!model.roles.includes('front')&&model.roles.every(r=>!r))model.roles=Buildable.guessRoles(p,i);
          else model.roles[i]=v;
          drawEdges();update();
        });
      });
    }

    // 3. Zone and questions
    const s3=section(L('3. Quy hoạch và công trình','3. Zoning and project')),z3=el(s3,'div');
    function drawZone(){
      z3.replaceChildren();
      const j=data();
      if(!j){
        if(model.origin==='geojson')el(z3,'p',checking?L('Đang dò mã khu…','Looking up zoning…'):local?.unavailable?L('Không tải được bản đồ cục bộ.','Local map unavailable.'):L('Không tìm thấy mã khu San Diego cho ranh này.','No San Diego zone found for this boundary.'));
        el(z3,'p',L('Chọn cơ quan quản lý có dữ liệu trước.','Choose a jurisdiction with rules on file first.'));return;
      }
      const row=el(z3,'div',null,'row');
      const codes=Buildable.zoneCodes(j);
      select(row,L('Mã khu để tính thử','Zone for estimate'),[['',L('Chưa xác định','Not set')],...codes.map(z=>[z,z])],model.zone,v=>{model.zone=v;drawZone();update();}).id='site-zone';
      select(row,L('Công trình','Project'),[['newbuild',L('Nhà mới','New house')],['adu',L('ADU tách rời','Detached ADU')]],model.service,v=>{model.service=v;drawZone();update();}).id='site-service';
      const h=input(row,L('Chiều cao dự kiến (ft)','Planned height (ft)'),model.heightFt??'');h.type='number';h.min='1';h.step='any';h.id='site-height';
      h.oninput=()=>{model.heightFt=h.valueAsNumber>0?h.valueAsNumber:null;update();};
      if(j.sources.zoningLookup){const a=el(z3,'a',L('Tra mã khu trên trang thành phố ↗','Find the zone on the city site ↗'));a.href=j.sources.zoningLookup;a.target='_blank';a.rel='noopener';}
      if((model.point||model.origin==='geojson') && model.geoid==='0666000'){
        if(local){
          const codes=local.codes;
          const label=local.unavailable?L('Không tải được bản đồ cục bộ.','Local map unavailable.'):
            !codes.length?L('Không tìm thấy khu cho thửa này.','No zone found for this parcel.'):
            codes.join(' / ')+(local.boundary||codes.length>1?
              L(' · Ranh chạm hoặc giao vùng quy hoạch. Cần xác minh.',' · Parcel touches or crosses a zone boundary. Verify with the city.'):
              !Buildable.zoneCodes(j).includes(codes[0])?L(' · Chưa có luật cho khu này.',' · No rules for this zone yet.'):
              L(' · Đã chọn để tính thử.',' · Selected for an estimate.'));
          const line=el(z3,'p',L('Quy hoạch theo ranh thửa · ','Parcel zoning · ')+label);
          line.id='site-local-zone';line.setAttribute('aria-live','polite');
          const source=el(z3,'a',L('Nguồn bản đồ cục bộ · San Diego ↗','Local map source · San Diego ↗'));
          source.href='https://data.sandiego.gov/datasets/gis-zoning/';source.target='_blank';source.rel='noopener noreferrer';
        }
        if(countyRing){
          el(z3,'small',L('Nút dưới gửi riêng ranh thửa công khai đến bản đồ thành phố.','This check sends only the public parcel boundary to the city map.'));
          const check=button(z3,checking?L('Đang tra…','Checking…'):L('Tra quy hoạch theo ranh','Check parcel zoning'),async()=>{
            const stamp=++revision;checking=true;entered='';drawZone();update();
            try{
              const codes=await Lookup.cityZones(countyRing);
              if(stamp!==revision)return;
              cityCodes=codes;
              model.zone=Buildable.resolveZone({detected:local,cityCodes:codes},j).zone;
            }catch(e){
              if(stamp!==revision)return;
              step(L('Bản đồ thành phố','City map'),why(e)+'. '+L('Tra lại bằng ZAPP.','Check ZAPP manually.'),false);
            }
            checking=false;drawZone();update();
          });
          check.id='site-city-check';check.disabled=checking;
        }
        if(cityCodes)el(z3,'p',L('Mã khu giao hoặc chạm ranh thửa của quận: ','Zones touching or intersecting the County parcel: ')+cityCodes.join(', '));
        const a=el(z3,'a',L('Đối chiếu trên ZAPP của thành phố ↗','Verify on the city’s ZAPP map ↗'));
        a.href='https://www.sandiego.gov/zapp';a.target='_blank';a.rel='noopener noreferrer';
        if(model.point){
        const code=input(z3,L('Nhập mã đã đối chiếu trên ZAPP cho thửa này','Enter the code you checked on ZAPP for this parcel'),entered);
        code.id='site-confirm-zone';code.autocomplete='off';code.disabled=checking;
        code.oninput=()=>{entered=code.value.trim().toUpperCase();update();};
        }
      }
      const q=el(z3,'div',null,'row');
      const ask=(id,text)=>{select(q,text,[['',L('Chưa biết','Unknown')],['yes',L('Có','Yes')],['no',L('Không','No')]],model.answers[id]||'',v=>{model.answers[id]=v;update();}).id='site-q-'+id;};
      const zone=model.zone,extra=j.residential?.zones[zone];
      if(extra&&model.service==='adu')return;
      const choose=(id,label,options)=>select(q,label,[['',L('Chưa biết','Unknown')],...options],model.answers[id]||'',v=>{model.answers[id]=v;update();}).id='site-q-'+id;
      if(zone.startsWith('RX-')){
        ask('detachedRX',L('Nhà tách rời, dự án tối đa 4 căn?','Detached home in a project of up to 4 units?'));
        ask('alley',L('Có lối vào từ hẻm?','Alley access?'));
        const slope=input(q,L('Diện tích có độ dốc dưới 10% (ft²)','Area below 10% grade (ft²)'),model.answers.lowSlope??'');
        slope.type='number';slope.min='0';slope.id='site-q-lowSlope';
        slope.oninput=()=>{model.answers.lowSlope=slope.value===''?null:slope.valueAsNumber;update();};
      }
      if(zone.startsWith('RT-')){
        choose('rtStories',L('Số tầng dự kiến','Proposed stories'),[['low','1–2'],['three','3']]);
        choose('rtFloor',L('Loại nền','Floor type'),[['slab',L('Nền bê tông','Slab')],['raised',L('Sàn nâng','Raised')]]);
        ask('rtPitch',L('Mái dốc từ 3:12?','Roof pitch at least 3:12?'));
        ask('rtAdjacent',L('Mọi cạnh bên trong đều giáp đất RT?','Do all interior sides adjoin RT lots?'));
      }
      if(/^RM-[12]-/.test(zone)){
        choose('rmUnits',L('Số căn dự kiến','Proposed dwelling units'),[['oneTwo','1–2'],['threeSeven','3–7'],['eight','8+']]);
        if(zone==='RM-2-4')ask('rmPlan',L('Thuộc Peninsula hoặc Ocean Beach?','In Peninsula or Ocean Beach?'));
        if(zone!=='RM-1-2')ask('rmHistoric',L('Thuộc khu hoặc tài sản lịch sử?','Historic district or historical property?'));
      }
      if(zone==='RM-5-12'){
        ask('rmCoastPlan',L('Thuộc La Jolla, Pacific Beach hoặc Torrey Pines?','In La Jolla, Pacific Beach or Torrey Pines?'));
        ask('rmLowRise',L('Không quá 4 tầng và 48 ft?','At most 4 stories and 48 ft?'));
      }
      for(const o of j.overlays.overlays)if((o.id!=='fire'||model.service==='adu')&&(!extra||o.id!=='steep'))ask(o.id,L(o.vi,o.en));
      if(model.service==='adu')ask('residentialNext',L('Cạnh bên hoặc phía sau giáp đất ở?','Does a side or rear line abut residential property?'));
    }

    // 4. Result
    const s4=section(L('4. Kết quả sơ bộ','4. Preliminary result'));s4.id='site-result';
    const out=el(s4,'div');out.setAttribute('aria-live','polite');
    const missing=()=>({
      otherADU:L('Chưa hỗ trợ ADU cho mã khu này. Cần kiểm tra riêng.','ADUs in this zone require separate review.'),
      detachedRX:L('Chỉ tính ranh RX cho nhà tách rời trong dự án tối đa 4 căn.','RX setbacks here cover detached homes in projects of up to 4 units.'),
      alley:L('Xác nhận lối vào từ hẻm.','Confirm alley access.'),
      lowSlope:L('Nhập diện tích dốc dưới 10%, không vượt diện tích lô.','Enter area below 10% grade within the lot area.'),
      rtStories:L('Chọn số tầng nhà RT.','Select the RT story count.'),
      rtPitch:L('Xác nhận độ dốc mái.','Confirm the roof pitch.'),
      rtFloor:L('Chọn loại nền.','Select the floor type.'),
      rtAdjacent:L('Xác nhận khu của đất giáp cạnh bên.','Confirm adjoining zoning.'),
      rtSides:L('Cạnh giáp khu ngoài RT cần lùi ít nhất 3 ft. Kiểm từng cạnh.','Check sides individually. Allow at least 3 ft next to non-RT land.'),
      rtFront:L('Khoảng lùi theo chiều sâu vượt mức 10 ft của RT-1-5. Cần xác minh.','Depth rule exceeds the RT-1-5 front limit of 10 ft. Verify with the city.'),
      rmPlan:L('Xác nhận khu quy hoạch cộng đồng để tính FAR.','Confirm the community plan for FAR.'),
      rmCoastPlan:L('Xác nhận khu quy hoạch cộng đồng để tính mật độ.','Confirm the community plan for density.'),
      rmHistoric:L('Xác nhận tình trạng lịch sử trước khi tăng FAR.','Check historic status before increasing FAR.'),
      rmUnits:L('Chọn số căn để tính FAR.','Choose the unit count for FAR.'),
      rmDensity:L('Số căn vượt mật độ cơ sở. Phải kiểm ưu đãi riêng.','Unit count exceeds base density. Check bonus eligibility separately.'),
      rmOrientation:L('RM-4 cần xác định cạnh Bắc và Đông lùi 15 ft và kiểm khu ở liền kề. Chưa vẽ vùng xây.','RM-4 requires 15 ft north and east yards and adjacent residential zoning checks. No envelope drawn.'),
      rmLowRise:L('Chỉ tính FAR và mật độ chiếm đất RM-5-12 đến 4 tầng và 48 ft.','RM-5-12 FAR and coverage estimates cover up to 4 stories and 48 ft only.'),
      noBaseHeight:L('Bảng khu không ghi chiều cao cụ thể. Kiểm các lớp quy định khác.','No numeric height in the base table. Check other applicable controls.'),
      jurisdiction:L('Chọn cơ quan quản lý có dữ liệu.','Choose a jurisdiction with rules on file.'),zone:L('Chọn mã khu quy hoạch.','Choose the zone code.'),
      service:L('Loại công trình này chưa hỗ trợ.','This project type is not supported.'),boundary:L('Nhập ranh đất.','Enter the lot boundary.'),
      edges:L('Đặt loại cho mọi cạnh, gồm một mặt tiền và một phía sau. Lô tam giác hoặc hai mặt tiền cần kiểm riêng.','Set every edge, with one front and one rear. Triangular and double-fronted lots need separate review.'),
      steep:L('Cho biết hơn nửa lô có phải sườn dốc đứng không.','State whether steep hillsides cover more than half of the lot.'),
      steepArea:L('Lô dốc đứng: cần diện tích phần không dốc để tính tổng sàn.','Steep lot: the non-steep area is needed for the floor limit.'),
      fire:L('Cho biết lô có nằm trong vùng nguy cơ cháy cao hoặc rất cao (High / Very High) không.','State whether the lot is in a High or Very High fire hazard zone.'),height:L('Nhập chiều cao dự kiến.','Enter the planned height.'),
      residentialNext:L('Cho biết ADU cao hơn 16 ft có giáp đất ở không.','State whether an ADU over 16 ft abuts residential property.'),
      coastalHeight:L('Cho biết lô có trong vùng giới hạn chiều cao ven biển không.','State whether the coastal height limit applies.'),
      ...blocks(),
      concave:L('Ranh lõm phức tạp, không tính chắc chắn được vùng xây. Cần chuyên gia vẽ.','This concave boundary cannot be computed reliably. A professional must draw it.')
    });
    const notes=()=>({
      'rear-short':L('Lô sâu dưới 100 ft: lùi sau bằng 10% chiều sâu, ít nhất 5 ft.','Lot under 100 ft deep: rear setback is 10% of depth, at least 5 ft.'),
      'rear-long':L('Lô sâu trên 150 ft: lùi sau ít nhất 10% chiều sâu.','Lot over 150 ft deep: rear setback is at least 10% of depth.'),
      'side-narrow':L('Lô hẹp hơn chuẩn khu: lùi bên bằng 8% chiều rộng.','Lot narrower than the zone standard: side setback is 8% of width.'),
      'street-narrow':L('Lô góc hẹp: giữ khoảng lùi cạnh đường theo bảng. Cần xác nhận với thành phố.','Narrow corner lot: the table street-side setback is kept. Confirm with the city.'),
      'adu-front':L('ADU từ 800 ft² trở xuống được miễn lùi trước, FAR và chiếm đất. Vùng vẽ vẫn giữ khoảng lùi trước.','An ADU up to 800 ft² is exempt from front setback, FAR and coverage. The drawn area still keeps the front setback.'),
      'adu-fire-official':L('Cơ quan phòng cháy có thể yêu cầu ADU lùi nhiều hơn.','The Fire Code Official may require a larger ADU setback.'),
      'angled-plane':L('Phần cao hơn 24 ft phải nằm dưới mặt phẳng nghiêng. App chưa kiểm hình khối này.','Anything above 24 ft must stay under the angled plane. The app does not check that shape.'),
      coastal:L('Trong Coastal Overlay Zone: cần kiểm Coastal Development Permit.','In the Coastal Overlay Zone: check Coastal Development Permit rules.')
    });
    let result=null,sheetLot=null;
    const zoneChecked=()=>!!model.point&&!scenario();
    const stopped=r=>r.missing.find(m=>blocks()[m])||'zone-mismatch';
    const paused=r=>L('Tạm dừng tính. ','Calculation paused. ')+blocks()[stopped(r)];
    // One line for the map: the first thing that keeps the drawn area from being final.
    function warning(r,blocked){
      if(checking)return L('Đang đối chiếu quy hoạch…','Checking zoning…');
      if(blocked)return paused(r);
      if(r.missing.length)return L('Còn thiếu: ','Still needed: ')+r.missing.map(m=>missing()[m]).join(' ');
      if(r.envelopeArea===0)return L('Khoảng lùi chiếm hết lô, không còn chỗ xây.','Setbacks take the whole lot; nothing is left to build on.');
      return zoneChecked()?'':L('Chỉ tính thử. Chưa xác nhận quy hoạch của thửa đất.','Simulation only. Parcel zoning is unconfirmed.');
    }
    function send(){
      if(!overlay||!frame?.contentWindow)return;
      frame.contentWindow.postMessage({...overlay,fit:fitted!==mapRing},'*');
      fitted=mapRing;
    }
    function syncMap(r,blocked){
      mapBox.hidden=!mapRing;
      if(!mapRing){frame?.remove();frame=overlay=fitted=null;mapButton.hidden=false;return;}
      const seen=[...new Set([...(local?.codes||[]),...(cityCodes||[])])];
      overlay={type:'beehive-overlay',lang:LANG,lotRing:mapRing,envelopeRing:Buildable.toLngLat(r.envelope,mapRing),apn:model.apn,
        zone:r.zone||seen.join(' / '),lotArea:r.lotArea??null,buildableArea:r.envelopeArea,unconfirmed:!zoneChecked(),warning:warning(r,blocked)};
      send();
    }
    function loadMap(){
      if(!mapRing)return;
      const view=frame=el(mapBox,'iframe'),off=new AbortController(),{signal}=off;
      view.id='site-map';view.title=L('Bản đồ ranh đất','Lot map');mapButton.hidden=true;
      // Tall enough on a phone for the lot to stay visible above the map's info box.
      view.style.height='max(36vh,440px)';
      window.addEventListener('message',e=>{
        if(!view.isConnected)off.abort();
        else if(e.source===view.contentWindow&&e.data?.type==='map-ready'){fitted=null;send();}
      },{signal});
      document.getElementById('studio-dialog').addEventListener('close',()=>{if(!view.isConnected)off.abort();},{signal});
      // Zoom 16 only centres the view. The map draws a pin from zoom 17, and the overlay then fits the lot.
      view.src='map.html?lang='+LANG+'&mode=preview#'+mapRing[0][1]+','+mapRing[0][0]+',16';
    }
    function update(){
      if(!root.isConnected)return;
      sheetLot=null;
      const j=data();
      const georeferenced=!!model.point||model.origin==='geojson';
      const blocked=georeferenced&&conflict();
      // A code typed from ZAPP that differs from the chosen zone also stops the estimate.
      const typed=model.point&&entered&&entered!==model.zone;
      result=Buildable.calculate({...model,zone:typed||checking?'':model.zone,detected:georeferenced?local:null,cityCodes:model.point?cityCodes:null,data:j});
      const r=result,row=(k,v)=>{const p=el(out,'p',k+': ');el(p,'b',v);};
      out.replaceChildren();paint();syncMap(r,blocked);
      if(georeferenced){
        if(checking)el(out,'p',L('Đang đối chiếu quy hoạch…','Checking zoning…'));
        else if(blocked)el(out,'p',paused(r),'warn');
        else if(!model.point)el(out,'p',L('Ranh tự nhập. Mã khu chỉ dùng để tính thử.','Pasted boundary. Zoning is unconfirmed and for estimates only.'),'warn');
        else if(splitOk())el(out,'p',L('Thửa nằm trên 2 khu ('+allCodes().join(' / ')+'). App tính sơ bộ theo '+model.zone+' bạn chọn. Thành phố phải xác nhận phần lô đặt công trình thuộc khu nào.','The parcel is on two zones ('+allCodes().join(' / ')+'). This estimate uses '+model.zone+', which you picked. The City must confirm which zone the building area is in.'),'warn').id='site-split-note';
        else if(scenario())el(out,'p',L('Chỉ tính thử. Chưa xác nhận quy hoạch của thửa đất. Có thể vẽ thử ở 2D, đối chiếu mã ở mục 3 trước khi dùng kết quả.','Simulation only. Parcel zoning is unconfirmed. You can sketch in 2D; check the code in step 3 before relying on it.'),'warn');
        // T12: say where the confirmation came from (the person's ZAPP entry or the City map), never a blank.
        else el(out,'small',entered?L('Mã khu bạn đã đối chiếu trên ZAPP: ','Zone you checked on ZAPP: ')+entered:L('Mã khu ','Zone ')+model.zone+L(' đã được bản đồ quy hoạch của thành phố xác nhận cho thửa này.',' is confirmed for this parcel by the City zoning map.'));
      }
      const none=L('chưa tính','not calculated'),val=(n,f)=>n==null?none:f(n);
      if(r.lotArea){
        if(r.minimumLot)row(L('Diện tích lô tối thiểu cơ sở','Base minimum lot area'),sf(r.minimumLot));
        if(r.baseUnits!=null)row(L('Số căn theo mật độ cơ sở, chưa tính ưu đãi','Base dwelling units before bonuses'),String(r.baseUnits)+(r.perUnit?' · '+sf(r.perUnit)+L('/căn',' per unit'):''));
        row(L('Diện tích lô','Lot area'),sf(r.lotArea)+(r.width?' · '+L('rộng ','width ')+ft(r.width)+' · '+L('sâu ','depth ')+ft(r.depth)+' ft':''));
        // T34: past 1 acre (43,560 ft²) the parcel is likely a school, park or public land, not a house lot. The 1 acre mark
        // is the app's own choice, not a code number: most San Diego house lots are a few thousand square feet.
        if(r.lotArea>43560)el(out,'p',L('Lô rất lớn ('+sf(r.lotArea)+', hơn 1 acre). Có thể đây không phải lô nhà ở thường (trường học, công viên, đất công). Kết quả sơ bộ có thể không áp dụng. Hãy kiểm tra lại địa chỉ hoặc chọn đúng lô nhà bạn.','Very large lot ('+sf(r.lotArea)+', over 1 acre). It may not be an ordinary house lot (a school, park or public land). This estimate may not apply. Check the address or pick your own lot.'),'warn').id='site-big-lot';
        const n=r.setbacks,g=(k,vi,en)=>L(vi,en)+' '+(n[k]==null?'?':ft(n[k]));
        if(n)row(L('Khoảng lùi (ft)','Setbacks (ft)'),[g('front','trước','front'),g('side','bên','side'),g('rear','sau','rear'),...(model.roles.includes('street')?[g('street','cạnh đường','street side')]:[])].join(' · '));
        row(L('Vùng trong khoảng lùi','Area inside setbacks'),r.envelopeArea===0?L('không còn chỗ xây','nothing left to build on'):val(r.envelopeArea,sf));
        row(r.profile?L('Chiếm đất ước tính','Estimated footprint'):L('Chiếm đất tối đa','Maximum footprint'),val(r.maxFootprint,sf)+(r.maxFootprint==null?'':r.coverageCap?' · '+Math.round(r.coverageCap*100)+'%':' · '+L('theo khoảng lùi','based on setbacks')));
        row(L('Tổng sàn tối đa','Maximum floor area'),val(r.maxFloor,v=>sf(v)+' · FAR '+r.far.toFixed(2)+(r.garageExclusion?' · '+L('không tính tối đa ','excludes up to ')+r.garageExclusion+' ft² garage':'')));
        row(L('Chiều cao tối đa','Maximum height'),val(r.maxHeight,v=>(r.heightAtSetback?r.heightAtSetback+'/':'')+v+' ft'));
        if(r.stories){
          const t=r.stories.third;
          row(L('Số tầng','Stories'),L('luật khu không ghi số tầng tối đa; giới hạn theo chiều cao và FAR','no story cap listed for this zone; height and FAR set the limit')+
            (t?' · '+L('tầng 3 rộng tối đa ','third story up to ')+ft(t.width)+L(' ft, sâu tối đa ',' ft wide and ')+ft(t.depth)+L(' ft',' ft deep'):''));
        }
        if(r.heightState==='high')el(out,'p',L('Chiều cao dự kiến vượt giới hạn.','Planned height is over the limit.'),'warn');
        if(r.heightState==='review')el(out,'p',L('Chiều cao dự kiến cần kiểm mặt phẳng nghiêng.','Planned height needs an angled-plane check.'),'warn');
        if(r.adu)row('ADU',r.adu.min+'–'+r.adu.max.toLocaleString('en-US')+' ft² · '+L('tối đa ','up to ')+r.adu.stories+L(' tầng',' stories'));
        const size={area:L('diện tích','area'),width:L('chiều rộng','width'),depth:L('chiều sâu','depth')};
        if(r.sizeIssues?.length)el(out,'p',L('Lô nhỏ hơn chuẩn khu về ','Lot is below the zone standard for ')+r.sizeIssues.map(k=>size[k]).join(', ')+'. '+L('Cần xác minh lô hợp pháp.','Verify legal lot status.'),'warn');
      }
      const needed=blocked?[]:r.missing;
      if(needed.length){
        el(out,'p',L('Còn thiếu:','Still needed:'),'warn');
        const ul=el(out,'ul');ul.style.cssText='list-style:disc;padding-left:20px;margin-bottom:10px';
        for(const m of needed)el(ul,'li',missing()[m]);
      }
      for(const n of r.notes)el(out,'small','• '+notes()[n]);
      if(j&&r.lotArea&&r.zone){
        if(model.service==='newbuild'){
          if(!r.profile)for(const n of j.setbacks.notAutomated)el(out,'small','• '+L(n.vi,n.en));
          else{
            if(r.profile==='RX')el(out,'small',L('RX dùng lùi bên thông thường. Kiểm thêm khoảng cách giữa nhà, tường chung và phần hẻm.','RX uses standard yards. Check building separation, side wall and alley rules.'));
            if(r.profile==='RT')el(out,'small',L('RT cần kiểm vị trí mặt đứng, cửa bên, sân trong và phần gara được miễn.','Check RT façade placement, side openings, courtyards and garage exclusions.'));
            if(r.profile==='RM')el(out,'small',L('RM dùng khoảng lùi tiêu chuẩn, chưa xét giảm từng phần, diện tích mở hoặc thưởng mật độ.','RM uses standard yards before partial reductions, open-space checks or bonuses.'));
          }
          el(out,'small',L('Nhà mới cần kiểm giấy phép xây dựng và các phê duyệt theo vị trí.','Check building permits and site-specific approvals for new construction.'));
        }
        el(out,'small','• '+L(j.overlays.notCovered.vi,j.overlays.notCovered.en));
      }
      if(r.sources.length){
        const box=el(out,'details');el(box,'summary',L('Nguồn luật','Sources')+' ('+r.sources.length+')');
        for(const s of r.sources){
          const meta=j.sources.sources[s.id],p=el(box,'p'),a=el(p,'a',s.section+' · '+L('bản ','edition ')+meta.edition+' ↗');
          a.href=meta.url+'#page='+parseInt(s.page,10);a.target='_blank';a.rel='noopener';
        }
      }
      // An unconfirmed zone may go as a simulation. A conflict or a check still running may not.
      if(r.envelope?.length&&!checking&&!blocked){
        const c=el(out,'div',null,'row');
        button(c,L('Đưa ranh sang bản vẽ 2D','Send to the 2D sheet'),()=>transfer(lot()),'primary').id='site-transfer';
      }
      if(r.lotArea)el(out,'small',L('Kết quả sơ bộ, chưa thay thế khảo sát và thẩm định của thành phố.','Preliminary. This does not replace a survey or city review.'));
      changed?.();
    }
    function paint(){
      const p=model.poly;legend.replaceChildren();if(!p)return;
      const c=canvas.getContext('2d'),xs=p.map(q=>q.x),ys=p.map(q=>q.y),x0=Math.min(...xs),y0=Math.min(...ys);
      const k=Math.min(680/(Math.max(...xs)-x0),340/(Math.max(...ys)-y0));
      const ox=(760-k*(Math.max(...xs)-x0))/2-x0*k,oy=(420-k*(Math.max(...ys)-y0))/2-y0*k;
      // Lines carry the three area colours. The edge type shows on the numbered dots, so neither uses the other's colour.
      const colors={front:'#0f172a',rear:'#7c3aed',side:'#64748b',street:'#b45309','':'#fff'};
      const key=(name,cls,color)=>{const s=el(legend,'span',null,'cad-leg-item'),i=el(s,'i',null,cls);if(color)i.style.cssText='width:11px;height:11px;border-radius:50%;border:1.5px solid '+(color==='#fff'?'#2563eb':color)+';background:'+color;el(s,'span',name);};
      key(L('Ranh đất thực tế','Actual lot boundary'),'sw-lot');key(L('Vùng có thể xây dựng','Buildable area'),'sw-build');key(L('Khoảng lùi','Setback'),'sw-sb');
      for(const role of ['front','side','street','rear',''])if(model.roles.includes(role))key(roleNames()[role],'',colors[role]);
      c.fillStyle='#eef3f9';c.fillRect(0,0,760,420);
      Studio.path(c,p,ox,oy,k);c.fillStyle='#fff';c.fill();
      if(result.envelope){
        const inner=result.envelope;
        Studio.path(c,p,ox,oy,k);
        inner.forEach((q,i)=>c[i?'lineTo':'moveTo'](ox+q.x*k,oy+q.y*k));if(inner.length)c.closePath();
        c.fillStyle='rgba(239,68,68,.22)';c.fill('evenodd');
        if(inner.length){Studio.path(c,inner,ox,oy,k);c.fillStyle='rgba(34,197,94,.24)';c.fill();c.strokeStyle='#16A34A';c.lineWidth=2.5;c.setLineDash([7,5]);c.stroke();c.setLineDash([]);}
      }
      Studio.path(c,p,ox,oy,k);c.strokeStyle='#2563EB';c.lineWidth=4;c.stroke();
      p.forEach((a,i)=>{
        const b=p[(i+1)%p.length],mx=ox+(a.x+b.x)/2*k,my=oy+(a.y+b.y)/2*k;
        const role=model.roles[i]||'';
        c.fillStyle=colors[role];c.beginPath();c.arc(mx,my,13,0,7);c.fill();
        if(!role){c.strokeStyle='#2563EB';c.lineWidth=2;c.stroke();}
        c.fillStyle=role?'#fff':'#1e3a8a';c.font='bold 15px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(i+1,mx,my);
      });
    }
    // Everything the 2D sheet needs, kept apart from the dialog so the lot outlives it. No typed or county address.
    // undefined: nothing entered yet. null: a lookup without a lot.
    function lot(){
      if(!model.poly)return address.value.trim()||model.geoid?null:undefined;
      if(sheetLot)return sheetLot;
      const r=result,j=data(),sheet=Buildable.toSheet(model.poly,model.roles,r.envelope),{point}=model;
      const block=checking?'checking':(point||model.origin==='geojson')&&conflict()?stopped(r):sheet.lotW>400||sheet.lotD>400?'size':'';
      // The app's San Diego sample zone is RS-1-7, so other zones must not borrow its limits.
      const sample=j&&r.zone&&zoneGuides.find(g=>g.city===j.name&&g.scope.startsWith(r.zone+' '));
      return sheetLot={block,outline:sheet.outline,lotW:sheet.lotW,lotD:sheet.lotD,poly:r.envelope&&!r.envelope.length?[]:sheet.extra,
        front:model.roles.includes('front'),corner:model.roles.includes('street'),city:sample?sample.city:'',
        // The ZIP of the address, or none. The city's sample ZIP is only for a lot typed in by hand.
        zip:point?point.zip||'':cityZip[j?.name]??null,
        zone:j&&r.zone?j.name+' '+r.zone:'',zoneCode:r.zone,apn:model.apn,lotArea:r.lotArea??Parcel.surface(model.poly),buildableArea:r.envelopeArea,
        lotRing:mapRing,envelopeRing:Buildable.toLngLat(r.envelope,mapRing),unconfirmed:!zoneChecked(),missing:[...r.missing],
        site:point?{lat:point.lat,lng:point.lng,label:''}:null,service:model.service,heightFt:model.heightFt,
        limits:{adu:r.adu,maxFloor:r.maxFloor,maxFootprint:r.maxFootprint,garageExclusion:r.garageExclusion,envelopeArea:r.envelopeArea,maxHeight:r.maxHeight,far:r.far,setbacks:r.setbacks||null},
        risks:{flood:model.flood||null,fire:model.answers.fire||'',fireVeryHigh:!!model.fireVeryHigh&&model.answers.fire==='yes',coastal:model.answers.coastal||'',coastalHeight:model.answers.coastalHeight||'',steep:model.answers.steep||''},
        zoneSource:entered&&entered===model.zone?'zapp':cityOk()?'city':''};
    }
    drawEdges();drawZone();update();address.focus();
    // A page that puts this dialog's nodes back calls resume(): a map frame does not survive leaving the page.
    return {lot,resume(){frame?.remove();frame=fitted=null;mapButton.hidden=false;}};
  }
  return {open,place,knowZip,transfer,reason,onSheet,sent:()=>last};
})();
