// T6: advice engine. Matches the sourced San Diego rules (housing-data) against one studied lot.
// Deterministic: no guessing. Every condition carries its law section and page, or says who must confirm it.
// Verdicts: yes = allowed outright; cond = allowed if the listed conditions are met; no = not allowed; verify = the app cannot decide.
// "yes" is only given when nothing is left to confirm, which in practice is rare.
// Item kinds: rule (what the law says), ask (the owner must confirm), city (only the City can confirm), stop (a reason it is not allowed).
const Advice=(()=>{
  const PROJECTS=['newbuild','adu','aduAttached','garage','jadu','sb9','remodel'];
  const T={
    newbuild:['Xây nhà mới / cơi nới','New house / addition'],
    adu:['ADU tách rời (nhà phụ sân sau)','Detached ADU (backyard home)'],
    aduAttached:['ADU gắn liền với nhà chính','Attached ADU (joined to the house)'],
    garage:['Chuyển gara thành ADU','Garage to ADU'],
    jadu:['JADU (căn nhỏ trong nhà)','JADU (small unit inside the house)'],
    sb9:['SB 9: thêm căn hoặc tách lô','SB 9: second home or lot split'],
    remodel:['Sửa nhà bên trong','Interior remodel']
  };
  const item=(kind,vi,en,source)=>({kind,vi,en,source:source||null});
  const from=(kind,rule)=>rule?item(kind,rule.vi,rule.en,rule.source):null;
  const sf=n=>Math.round(n).toLocaleString('en-US')+' sq ft';
  const prefix=z=>String(z||'').slice(0,2);

  // Facts about the lot that every option needs.
  function context(lot,data){
    const zone=lot?.zoneCode||'';
    const residential=!!zone&&!!data&&[...Object.keys(data.zoning.zones),...Object.keys(data.residential?.zones||{})].includes(zone);
    const r=lot?.risks||{},flood=r.flood||null;
    return {lot,data,zone,residential,
      confirmed:!!lot&&!lot.block&&!lot.unconfirmed&&!!zone,
      single:['RS','RX','RT'].includes(prefix(zone)),
      fire:r.fire==='yes',fireVeryHigh:r.fireVeryHigh===true,coastal:r.coastal==='yes',coastalHeight:r.coastalHeight==='yes',
      sfha:!!flood?.sfha,floodway:/FLOODWAY/i.test(flood?.sub||''),floodZone:flood?.zone||''};
  }
  // Items about the place that matter to anything built or enlarged.
  function placeItems(c,{building=true}={}){
    const d=c.data,out=[];
    if(c.coastal)out.push(from('city',d.coastal?.permit));
    if(building&&c.coastalHeight)out.push(from('rule',d.coastal?.heightLimit));
    // Overlays the app cannot read from a map stay open, so nothing built is ever a plain "yes".
    if(building&&d.overlays?.notCovered)out.push(item('city',d.overlays.notCovered.vi+' Thành phố xác nhận khi xét hồ sơ.',d.overlays.notCovered.en+' The City confirms them at plan review.'));
    if(building&&c.lot&&d.zoning.steepHillside?.appliesTo?.includes(c.zone)&&!['yes','no'].includes(c.lot.risks?.steep))out.push(item('ask','Lô có phần sườn dốc đứng (steep hillside) không? Nếu hơn nửa lô là sườn dốc thì mật độ xây dựng tối đa 50%'+(d.zoning.steepHillside?.farAppliesTo?.includes(c.zone)?', và FAR có thể bị giảm nếu lô lớn hơn diện tích tối thiểu của khu':'')+'.','Does the lot have steep hillsides? If more than half of it does, lot coverage is capped at 50%'+(d.zoning.steepHillside?.farAppliesTo?.includes(c.zone)?', and FAR may be reduced on lots larger than the zone minimum':'')+'.',d.zoning.steepHillside?.source));
    if(c.sfha)out.push(item('city','Lô nằm trong vùng ngập lụt đặc biệt của FEMA (Zone '+c.floodZone+'). Xây hoặc sửa lớn phải theo quy định chống lũ; thành phố xác nhận yêu cầu cụ thể.',
      'The lot is in a FEMA special flood hazard area (Zone '+c.floodZone+'). New or substantial work must follow flood rules; the City confirms the details.',{id:'fema-nfhl',section:'NFHL',page:null}));
    return out.filter(Boolean);
  }
  // Recent ADU and SB 9 amendments do not apply in the Coastal Overlay Zone until certified (Editor's Notes).
  function coastalAmend(c,key){return c.coastal?from('city',c.data.coastal?.[key]):null;}
  // A verdict for an option that needs a confirmed residential zone.
  function gate(c,list){
    if(!c.lot)return {verdict:'verify',items:[item('city','Chưa có lô đất. Nhập địa chỉ để app đối chiếu luật với lô của bạn.','No lot yet. Enter the address so the app can match the rules to your lot.')]};
    if(c.lot.block||!c.zone)return {verdict:'verify',items:[item('city','Chưa xác định chắc chắn khu quy hoạch của lô. Cần đối chiếu với thành phố (ZAPP) trước.','The lot zone is not settled. Check it with the City (ZAPP) first.')]};
    if(!c.residential)return {verdict:'verify',items:[item('city','Chưa hỗ trợ khu '+c.zone+': app chỉ có luật cho khu nhà ở RS, RX, RT, RM. Hỏi thành phố về khu này.','Zone '+c.zone+' is not supported yet: the app only has rules for RS, RX, RT and RM residential zones. Ask the City about this zone.')]};
    const items=list.filter(Boolean);
    if(!c.confirmed)items.unshift(item('city','Khu '+c.zone+' chưa được bản đồ thành phố xác nhận cho thửa này. Kết quả chỉ để tham khảo.','Zone '+c.zone+' is not confirmed by the City map for this parcel. For reference only.'));
    const stop=items.some(i=>i.kind==='stop'),open=items.some(i=>i.kind==='ask'||i.kind==='city');
    return {verdict:stop?'no':!c.confirmed?'verify':open?'cond':'yes',items};
  }

  const rules={
    newbuild(c){
      const d=c.data,l=c.lot||{},z=d.zoning.zones[c.zone],x=d.residential?.zones[c.zone],sb=d.setbacks.zones[c.zone],list=[];
      if(l.limits?.maxFloor!=null)list.push(item('rule','Tổng diện tích sàn tối đa khoảng '+sf(l.limits.maxFloor)+' (tính theo FAR của khu '+c.zone+' và diện tích lô).',
        'Maximum floor area about '+sf(l.limits.maxFloor)+' (zone '+c.zone+' FAR times lot area).',z?.far?.table?d.zoning.farTables[z.far.table].source:(z||x)?{...(z?.source||d.residential.source),page:x?.page||z?.source?.page}:null));
      else if(l.lotArea>0&&z?.far){
        // FAR by lot size (Table 131-04J) holds only when steep hillsides cover at most half the lot, so it is stated with that condition.
        const t=z.far.table&&d.zoning.farTables[z.far.table],far=z.far.value??t?.rows.find(r=>r.upToSqFt==null||l.lotArea<=r.upToSqFt)?.far;
        if(far!=null){
          const steepRule=d.zoning.steepHillside?.farAppliesTo?.includes(c.zone);
          list.push(item(steepRule?'ask':'rule',(steepRule?'Nếu sườn dốc đứng không chiếm quá nửa lô: ':'')+'tổng diện tích sàn tối đa khoảng '+sf(l.lotArea*far)+' (FAR '+far.toFixed(2)+' × lô '+sf(l.lotArea)+').',
            (steepRule?'If steep hillsides cover no more than half the lot: ':'')+'maximum floor area about '+sf(l.lotArea*far)+' (FAR '+far.toFixed(2)+' × '+sf(l.lotArea)+' lot).',t?t.source:z.source));
        }
      }
      if(l.limits?.garageExclusion)list.push(item('rule','Được trừ tối đa '+l.limits.garageExclusion+' sq ft gara khỏi tổng sàn.','Up to '+l.limits.garageExclusion+' sq ft of garage is excluded from floor area.',z?.garageExclusionSqFtSource));
      if(z?.heightFt)list.push(item('rule','Chiều cao tối đa '+z.heightFt.max+' ft'+(z.heightFt.atSetback?' ('+z.heightFt.atSetback+' ft tại đường khoảng lùi)':'')+'.','Maximum height '+z.heightFt.max+' ft'+(z.heightFt.atSetback?' ('+z.heightFt.atSetback+' ft at the setback line)':'')+'.',z.source));
      else if(x?.heightFt)list.push(item('rule','Chiều cao tối đa: nhà 1–2 tầng '+x.heightFt.upTo2Stories.slab+' ft (sàn trên nền) hoặc '+x.heightFt.upTo2Stories.raised+' ft (sàn nâng); nhà 3 tầng '+x.heightFt.threeStories.slab+' / '+x.heightFt.threeStories.raised+' ft.',
        'Maximum height: 1–2 stories '+x.heightFt.upTo2Stories.slab+' ft (slab) or '+x.heightFt.upTo2Stories.raised+' ft (raised floor); 3 stories '+x.heightFt.threeStories.slab+' / '+x.heightFt.threeStories.raised+' ft.',x.heightFt.source));
      else if(x?.height)list.push(item('rule','Chiều cao tối đa '+x.height+' ft.','Maximum height '+x.height+' ft.',{...d.residential.source,page:x.page}));
      else if(x&&prefix(c.zone)==='RM')list.push(item('rule','Bảng 131-04G không đặt chiều cao tối đa cho khu '+c.zone+'. Nếu lô nằm trong vùng giới hạn chiều cao ven biển thì giới hạn của vùng đó vẫn áp dụng.','Table 131-04G sets no maximum height for zone '+c.zone+'. The Coastal Height Limit Overlay Zone still applies if the lot is in it.',{id:'sdmc-131-04',section:'Table 131-04G',page:42}));
      if(sb)list.push(item('rule','Khoảng lùi: trước '+sb.frontFt+' ft, bên '+sb.sideFt+' ft, bên giáp đường '+sb.streetSideFt+' ft, sau '+sb.rearFt+' ft'+(sb.rearRule==='depth-share'?' (lùi sau có thể khác theo chiều sâu lô)':'')+'.',
        'Setbacks: front '+sb.frontFt+' ft, side '+sb.sideFt+' ft, street side '+sb.streetSideFt+' ft, rear '+sb.rearFt+' ft'+(sb.rearRule==='depth-share'?' (rear may vary with lot depth)':'')+'.',sb.source));
      else if(x){
        // T17: RX, RT and RM setbacks depend on lot width, depth or height, so buildable.js works them out per lot (§131.0443(b)-(h)).
        const pre=prefix(c.zone),g=Number(c.zone[3]);
        const sec=pre==='RX'?['(b)',50]:pre==='RT'?['(c)',52]:[['','(d)','(e)','(f)','(g)','(h)'][g],[0,54,56,57,59,59][g]];
        const src={id:'sdmc-131-04',section:'§131.0443'+sec[0],page:sec[1]},k=l.limits?.setbacks,ft=n=>Math.round(n*10)/10+' ft';
        if(pre==='RX')list.push(item('ask','Khoảng lùi RX ở đây dành cho nhà tách rời. Dự án RX trên 4 căn phải dùng lùi trước thay đổi 10, 15 và 20 ft theo tỷ lệ số căn.','RX setbacks here are for detached homes. RX projects over 4 units must use varied 10, 15 and 20 ft front setbacks by share of units.',{id:'sdmc-131-04',section:'§131.0443(b)(1)',page:'50-51'}));
        if(pre==='RM'&&g===4)list.push(item('city','Khu '+c.zone+': hai mặt liền nhau ở phía Bắc và phía Đông phải lùi ít nhất 15 ft. Lùi bên và sau phải bằng quy định của khu nhà ở liền kề nếu khu đó chặt hơn. App chưa vẽ được vùng xây cho khu này; thành phố xác nhận.','Zone '+c.zone+': the two contiguous yards on the northerly and easterly elevations need at least 15 ft. Side and rear yards must match the adjacent residential zone where it is stricter. The app cannot draw the buildable area for this zone yet; the City confirms.',src));
        else if(k)list.push(item('rule','Khoảng lùi tính cho lô này: trước '+ft(k.front)+', bên '+ft(k.side)+', bên giáp đường '+ft(k.street)+', sau '+ft(k.rear)+' (dùng mức tiêu chuẩn, chưa tính các phần được phép lùi ít hơn).','Setbacks worked out for this lot: front '+ft(k.front)+', side '+ft(k.side)+', street side '+ft(k.street)+', rear '+ft(k.rear)+' (standard yards, before any partial reductions).',src));
        else list.push(item('ask','Khoảng lùi của khu '+c.zone+' tùy theo bề rộng, chiều sâu lô'+(pre==='RM'&&g===5?' và chiều cao nhà':'')+'. Đặt loại cho các cạnh lô và trả lời câu hỏi ở bước 1 để app tính.','Setbacks in zone '+c.zone+' depend on lot width and depth'+(pre==='RM'&&g===5?' and building height':'')+'. Set the lot edges and answer the questions in step 1 so the app can work them out.',src));
      }
      else list.push(item('city','Khoảng lùi của khu '+c.zone+' chưa có trong dữ liệu của app. Cần đối chiếu với thành phố.','Setbacks for zone '+c.zone+' are not in the app data yet. Check with the City.'));
      if(x?.perUnit)list.push(item('rule','Mật độ: 1 căn cho mỗi '+sf(x.perUnit)+' diện tích lô (chưa tính ưu đãi).','Density: 1 unit per '+sf(x.perUnit)+' of lot area (before bonuses).',{...d.residential.source,page:x.page}));
      list.push(from('rule',d.permits.required));
      list.push(...placeItems(c));
      return gate(c,list);
    },
    adu(c){
      const d=c.data,a=d.adu,s=a.setbacks,list=[];
      list.push(from('rule',d.aduUnits.singleLot));
      if(!c.single)list.push(item('city','Lô ở khu nhiều căn (RM) có quy định số ADU khác. Cần thành phố xác nhận.','Multi-unit (RM) lots have different ADU counts. The City must confirm.'));
      list.push(item('rule','Diện tích ADU từ '+a.floorArea.minSqFt+' đến '+a.floorArea.maxSqFt+' sq ft và có tính vào FAR.','ADU size from '+a.floorArea.minSqFt+' to '+a.floorArea.maxSqFt+' sq ft, counted toward FAR.',a.floorArea.source));
      list.push(item('rule','ADU từ '+a.smallExemption.maxSqFt+' sq ft trở xuống được miễn giới hạn FAR, mật độ xây dựng và khoảng lùi trước.','An ADU of '+a.smallExemption.maxSqFt+' sq ft or less is exempt from FAR, lot coverage and the front setback.',a.smallExemption.source));
      list.push(item('rule','ADU tách rời tối đa '+a.detachedMaxStories.value+' tầng.','A detached ADU may have up to '+a.detachedMaxStories.value+' stories.',a.detachedMaxStories.source));
      list.push(item('rule','Khoảng lùi bên và sau (ngoài vùng cháy High/Very High): ADU cao đến '+s.lowHeightFt+' ft không bắt buộc lùi. ADU cao hơn '+s.lowHeightFt+' ft cũng không bắt buộc, trừ khi giáp lô nhà ở thì lùi '+s.tall.nextToResidentialFt+' ft hoặc khoảng lùi của khu, lấy số nhỏ hơn. Cơ quan phòng cháy có thể yêu cầu lùi nhiều hơn.',
        'Side and rear setbacks (outside a High or Very High fire zone): an ADU up to '+s.lowHeightFt+' ft tall needs none. A taller ADU needs none either, unless the line abuts a residential lot, then '+s.tall.nextToResidentialFt+' ft or the zone setback, whichever is less. The Fire Code Official may require more.',{...s.low.source,section:'§141.0302(b)(9)(C)-(D)',page:'5-6'}));
      list.push(item('rule','Lùi bên giáp đường: '+s.streetSide.maxFt+' ft hoặc khoảng lùi của khu, lấy số nhỏ hơn. Lùi trước theo khu (ADU từ '+a.smallExemption.maxSqFt+' sq ft trở xuống không cần).','Street side setback: '+s.streetSide.maxFt+' ft or the zone setback, whichever is less. Front setback follows the zone (none for an ADU of '+a.smallExemption.maxSqFt+' sq ft or less).',s.streetSide.source));
      if(c.fire)list.push(item('rule','Lô trong vùng nguy cơ cháy cao hoặc rất cao (High/Very High): ADU phải lùi ít nhất '+s.fireZone.ft+' ft khỏi ranh bên và sau.','In a High or Very High fire hazard zone the ADU must be at least '+s.fireZone.ft+' ft from side and rear lines.',s.fireZone.source));
      list.push(from('city',d.aduParking.exception));
      list.push(from('rule',d.aduUnits.rentalMinDays),from('rule',d.aduUnits.ownerOnSite));
      list.push(item('ask','Lô chưa từng dùng SB 9 (lô đã dùng SB 9 thì không được thêm ADU, trừ trường hợp luật cho phép).','The lot has not used SB 9 (a lot that used SB 9 cannot add an ADU, except where the law allows).',d.aduUnits.notWithSb9.source));
      list.push(...placeItems(c),coastalAmend(c,'aduAmendments'));
      return gate(c,list);
    },
    aduAttached(c){
      const d=c.data,x=d.aduAttached,list=[];
      if(!x)return gate(c,[item('city','Chưa có dữ liệu ADU gắn liền.','No attached ADU data yet.')]);
      list.push(from('rule',x.count));
      if(!c.single)list.push(item('city','Lô ở khu nhiều căn (RM) có quy định số ADU khác. Cần thành phố xác nhận.','Multi-unit (RM) lots have different ADU counts. The City must confirm.'));
      list.push(from('rule',x.floorArea),from('rule',x.small),from('rule',x.insideHouse),from('rule',x.setbacks));
      if(c.fire)list.push(item('rule','Lô trong vùng nguy cơ cháy cao hoặc rất cao (High/Very High): ADU phải lùi ít nhất '+d.adu.setbacks.fireZone.ft+' ft khỏi ranh bên và sau.','In a High or Very High fire hazard zone the ADU must be at least '+d.adu.setbacks.fireZone.ft+' ft from side and rear lines.',d.adu.setbacks.fireZone.source));
      list.push(from('rule',x.parking));
      list.push(from('rule',d.aduUnits.rentalMinDays),from('rule',d.aduUnits.ownerOnSite));
      list.push(item('ask','Lô chưa từng dùng SB 9 (lô đã dùng SB 9 thì không được thêm ADU, trừ trường hợp luật cho phép).','The lot has not used SB 9 (a lot that used SB 9 cannot add an ADU, except where the law allows).',d.aduUnits.notWithSb9.source));
      list.push(from('rule',d.permits.required));
      list.push(...placeItems(c),coastalAmend(c,'aduAmendments'));
      return gate(c,list);
    },
    garage(c){
      const d=c.data,g=d.garageConversion,list=[];
      list.push(item('ask','Lô có gara hoặc công trình phụ đang có sẵn để chuyển đổi.','The lot has an existing garage or accessory structure to convert.'));
      list.push(from('rule',g.keepSetbacks),from('rule',g.noMaxArea),from('rule',g.entryExpansionSqFt),from('rule',g.separateEntry));
      list.push(from('city',g.parking),from('rule',g.uncoveredParking));
      list.push(item('rule','Gara gắn liền với nhà có thể làm JADU thay vì ADU (xem mục JADU).','An attached garage can become a JADU instead of an ADU (see JADU).',d.jadu.location.source));
      list.push(from('rule',d.aduUnits.rentalMinDays));
      list.push(...placeItems(c,{building:false}));
      if(c.coastal)list.push(from('city',d.coastal?.existingConversion),coastalAmend(c,'aduAmendments'));
      return gate(c,list);
    },
    jadu(c){
      const d=c.data,j=d.jadu,list=[];
      if(prefix(c.zone)==='RM'&&c.residential)return gate(c,[from('stop',j.notInRm)]);
      list.push(item('rule','Tối đa '+j.perLot.value+' JADU mỗi lô.','At most '+j.perLot.value+' JADU per lot.',j.perLot.source));
      list.push(from('rule',j.location),from('rule',j.floorArea),from('rule',j.countsTowardFar),from('rule',j.entryExpansionSqFt),from('rule',j.separateEntry),from('rule',j.kitchen));
      list.push(from('ask',j.ownerOccupancy));
      list.push(from('city',j.parking));
      list.push(...placeItems(c,{building:false}));
      if(c.coastal)list.push(from('city',d.coastal?.existingConversion),coastalAmend(c,'aduAmendments'));
      return gate(c,list);
    },
    sb9(c){
      const d=c.data,s=d.sb9,list=[],l=c.lot||{};
      if(c.zone&&c.residential&&!s.zones.prefixes.includes(prefix(c.zone))){
        return gate(c,[item('stop','SB 9 chỉ áp dụng cho lô nhà một hộ ở khu RS, RX, RT. Khu '+c.zone+' không thuộc diện này.','SB 9 only applies to single-family lots in RS, RX and RT zones. Zone '+c.zone+' is not one of them.',s.zones.source)]);
      }
      list.push(from('rule',s.zones));
      const ex=id=>s.exclusions.find(e=>e.id===id);
      if(c.fireVeryHigh)list.push(item('city','Bản đồ cho thấy lô nằm trong vùng nguy cơ cháy Very High: SB 9 chỉ được dùng nếu công trình xây theo Chương 7A Bộ luật Xây dựng California. Thành phố xác nhận.','The map shows the lot in a Very High fire zone: SB 9 is only available if the work meets California Building Code Chapter 7A. The City confirms.',ex('veryHighFire')?.source));
      else if(c.fire)list.push(item('city','Lô ở vùng nguy cơ cháy: nếu là vùng Very High thì SB 9 chỉ được dùng khi công trình xây theo Chương 7A Bộ luật Xây dựng California (vùng High không bị loại trừ). Thành phố xác nhận.','The lot is in a fire hazard zone: if it is Very High, SB 9 is only available when the work meets California Building Code Chapter 7A (High zones are not excluded). The City confirms.',ex('veryHighFire')?.source));
      if(c.floodway)list.push(item('city','Lô nằm trong hành lang thoát lũ của FEMA: SB 9 chỉ được dùng khi có chứng nhận không làm dâng mực lũ (no-rise). Thành phố xác nhận.','The lot is in a FEMA regulatory floodway: SB 9 is only available with a no-rise certification. The City confirms.',ex('floodway')?.source));
      else if(c.sfha)list.push(item('city','Lô nằm trong vùng ngập lụt đặc biệt của FEMA: SB 9 chỉ được dùng khi có LOMR hoặc công trình đạt tiêu chuẩn NFIP. Thành phố xác nhận.','The lot is in a FEMA special flood hazard area: SB 9 is only available with a LOMR or when the work meets NFIP criteria. The City confirms.',ex('floodZone')?.source));
      const rest=s.exclusions.filter(e=>e.check!=='map');
      list.push(item('city','Còn '+rest.length+' trường hợp loại trừ app không tự kiểm được: '+rest.map(e=>e.vi.replace(/\.$/,'')).join('; ')+'.',
        rest.length+' exclusions the app cannot check: '+rest.map(e=>e.en.replace(/\.$/,'')).join('; ')+'.',rest[0]?.source&&{...rest[0].source,section:'§143.1303(b)'}));
      list.push(from('rule',s.twoUnits.guaranteedUnitSqFt),from('rule',s.twoUnits.setbacks),from('city',s.twoUnits.parking),from('rule',s.twoUnits.withAdus));
      const min=s.lotSplit.minLotSqFt.value;
      if(l.lotArea>0){
        const can=l.lotArea>=min*2;
        list.push(item('rule',can?'Tách lô: lô '+sf(l.lotArea)+' đủ để tách thành 2 lô (mỗi lô ít nhất '+sf(min)+' và không dưới 40% lô gốc).':'Tách lô: lô '+sf(l.lotArea)+' nhỏ hơn '+sf(min*2)+', không đủ để tách thành 2 lô mỗi lô ít nhất '+sf(min)+'. Vẫn có thể xét phần 2 căn.',
          can?'Lot split: the '+sf(l.lotArea)+' lot is large enough for 2 lots (each at least '+sf(min)+' and at least 40% of the original).':'Lot split: the '+sf(l.lotArea)+' lot is under '+sf(min*2)+', too small for 2 lots of at least '+sf(min)+' each. The two-unit rule may still apply.',s.lotSplit.minLotSqFt.source));
        if(can)list.push(from('ask',s.lotSplit.ownerOccupancy),from('rule',s.lotSplit.noAduJadu));
      }
      list.push(from('rule',s.rentalMinDays));
      if(c.coastal)list.push(from('city',d.coastal?.permit),coastalAmend(c,'sb9Amendments'));
      return gate(c,list);
    },
    remodel(c){
      const d=c.data,p=d.permits,list=[];
      list.push(from('rule',p.required));
      list.push(item('rule','Không cần giấy phép xây dựng cho: '+p.remodelExemptions.map(e=>e.vi.replace(/\.$/,'')).join('; ')+'.','No building permit for: '+p.remodelExemptions.map(e=>e.en.replace(/\.$/,'')).join('; ')+'.',{...p.remodelExemptions[0].source,section:'§129.0203(a)'}));
      list.push(from('rule',p.tradePermits));
      list.push(from('city',p.historicOrSensitive));
      if(c.sfha)list.push(...placeItems(c,{building:false}).filter(i=>/FEMA/.test(i.en)));
      // Remodels do not depend on the zone, so they are not blocked by it.
      const items=list.filter(Boolean);
      return {verdict:'cond',items};
    }
  };
  // T8: house options for a new build, from the lot's legal limits only (FAR floor area, footprint inside setbacks, ADU rules).
  // Each number is law × this lot. Layout ideas (rooms) are left to the owner; nothing here is an estimate of cost.
  function options(lot,data){
    const c=context(lot,data);
    if(!data||!c.residential||lot?.block)return {list:[],missing:'zone'};
    const d=data,l=lot.limits||{},z=d.zoning.zones[c.zone],a=d.adu,out=[];
    // Floor area: the calculator's value, or the FAR table value with the steep-hillside condition (see rules.newbuild).
    let floor=l.maxFloor,floorAsk=false,farSrc=z?.far?.table?d.zoning.farTables[z.far.table].source:{...(d.residential?.source||{}),page:d.residential?.zones[c.zone]?.page};
    if(floor==null&&lot.lotArea>0&&z?.far){
      const t=z.far.table&&d.zoning.farTables[z.far.table],far=z.far.value??t?.rows.find(r=>r.upToSqFt==null||lot.lotArea<=r.upToSqFt)?.far;
      if(far!=null){floor=lot.lotArea*far;floorAsk=!!d.zoning.steepHillside?.farAppliesTo?.includes(c.zone);}
    }
    if(floor==null&&lot.lotArea>0&&d.residential?.zones[c.zone]?.far){floor=lot.lotArea*d.residential.zones[c.zone].far;}
    if(!(floor>0))return {list:[],missing:'floor'};
    const foot=l.maxFootprint>0?l.maxFootprint:null,down=n=>Math.floor(n);
    const setbackSrc=d.setbacks.zones[c.zone]?.source||z?.source;
    const footNote=foot?null:item('ask','Chưa tính được chỗ đặt nhà: hãy chọn cạnh mặt tiền và các cạnh khác ở bước 1 để app trừ khoảng lùi.','Footprint not worked out yet: set the front and other edges in step 1 so the app can subtract setbacks.');
    const floorItem=item(floorAsk?'ask':'rule',(floorAsk?'Nếu sườn dốc đứng không chiếm quá nửa lô: ':'')+'tổng sàn tối đa của lô là '+sf(floor)+'.',(floorAsk?'If steep hillsides cover no more than half the lot: ':'')+'the lot allows up to '+sf(floor)+' of floor area.',farSrc);
    const footItem=foot?item('rule','Vùng đặt nhà sau khi trừ khoảng lùi'+(l.maxFootprint<l.envelopeArea?' và giới hạn chiếm đất':'')+': '+sf(foot)+'.','Buildable footprint after setbacks'+(l.maxFootprint<l.envelopeArea?' and coverage limits':'')+': '+sf(foot)+'.',setbackSrc):footNote;
    const height=l.maxHeight||z?.heightFt?.max;
    const atSb=!l.maxHeight&&z?.heightFt?.atSetback;
    const heightItem=height?item('rule','Chiều cao tối đa '+height+' ft'+(atSb?' ('+atSb+' ft tại đường khoảng lùi)':'')+'.','Maximum height '+height+' ft'+(atSb?' ('+atSb+' ft at the setback line)':'')+'.',z?.source||d.residential?.zones[c.zone]?.heightFt?.source):null;
    // One story: limited by the footprint, or by the floor area when the footprint is larger.
    const one=foot?Math.min(floor,foot):floor;
    out.push({id:'one',stories:1,title:['Nhà 1 tầng','One-story house'],floor:down(one),footprint:foot?down(one):null,
      items:[floorItem,footItem,foot&&floor>foot?item('rule','Một tầng chỉ dùng được '+sf(one)+' vì vùng đặt nhà nhỏ hơn tổng sàn cho phép. Làm 2 tầng sẽ dùng hết phần còn lại.','One story can only use '+sf(one)+' because the footprint is smaller than the allowed floor area. Two stories use the rest.'):null,heightItem].filter(Boolean)});
    // Two stories: up to the full floor area if half of it fits in the footprint.
    const two=foot?Math.min(floor,foot*2):floor;
    out.push({id:'two',stories:2,title:['Nhà 2 tầng','Two-story house'],floor:down(two),footprint:foot?down(two/2):null,
      items:[floorItem,footItem,foot?item('rule','Chia đều 2 tầng: mỗi tầng khoảng '+sf(down(two/2))+'.','Split evenly: about '+sf(down(two/2))+' per floor.'):null,heightItem].filter(Boolean)});
    // House plus a small ADU: an ADU of up to 800 sq ft is exempt from FAR and lot coverage, so it adds to the house.
    const small=a.smallExemption.maxSqFt,main=Math.max(one,two);
    out.push({id:'adu',stories:two>one?2:1,title:['Nhà chính + ADU nhỏ','House + small ADU'],floor:down(main),adu:small,
      items:[floorItem,item('rule','ADU từ '+small+' sq ft trở xuống được miễn FAR và giới hạn chiếm đất, nên cộng thêm vào nhà chính: tổng khoảng '+sf(down(main)+small)+'.','An ADU of '+small+' sq ft or less is exempt from FAR and lot coverage, so it adds to the house: about '+sf(down(main)+small)+' in total.',a.smallExemption.source),
        c.fire?item('ask','Sân sau phải còn đủ chỗ cho ADU. Lô trong vùng nguy cơ cháy cao hoặc rất cao: ADU phải lùi ít nhất '+a.setbacks.fireZone.ft+' ft khỏi ranh bên và sau.','The backyard must have room for the ADU. In a High or Very High fire zone the ADU must be at least '+a.setbacks.fireZone.ft+' ft from side and rear lines.',a.setbacks.fireZone.source)
          :item('ask','Sân sau phải còn đủ chỗ cho ADU. ADU cao đến '+a.setbacks.lowHeightFt+' ft không bắt buộc lùi khỏi ranh bên và sau (cơ quan phòng cháy có thể yêu cầu lùi thêm).','The backyard must have room for the ADU. An ADU up to '+a.setbacks.lowHeightFt+' ft tall needs no side or rear setback (the Fire Code Official may require one).',a.setbacks.low.source),
        from('rule',d.aduUnits.rentalMinDays)].filter(Boolean)});
    // SB 9: two homes of at most 800 sq ft each (FAR applies), when SB 9 is not ruled out on this lot.
    // T25: how a garage shares the floor area. SDMC §131.0446(b): RS-1-8 to RS-1-14 exclude up to 400 sq ft;
    // (d): RT excludes up to 525 sq ft; other zones count the whole garage. App garages: 1 car 240–390, 2 cars 400–530 sq ft.
    const ex=l.garageExclusion||0,gsrc={id:'sdmc-131-04',section:ex===525?'§131.0446(d)':'§131.0446(b)',page:65};
    const garageNote=ex?['Gara được trừ khỏi tổng sàn tối đa '+ex+' ft²; phần gara lớn hơn tính vào tổng sàn (SDMC §131.0446).','Up to '+ex+' sq ft of garage is excluded from floor area; any more counts (SDMC §131.0446).']
      :['Khu '+c.zone+' không được trừ gara: gara nằm trong tổng sàn này, nên phần nhà ở nhỏ hơn khi có gara (SDMC §131.0446). Chọn số xe ở ô "Gara" bên dưới.','Zone '+c.zone+' has no garage exclusion: the garage is part of this floor area, so the living area is smaller with a garage (SDMC §131.0446). Pick the garage size below.'];
    const garageItem=item('rule',garageNote[0],garageNote[1],gsrc);
    for(const o of out)if(o.id==='one'||o.id==='two'){o.garageNote=garageNote;o.items.push(garageItem);}
    const sb=rules.sb9(c);
    if(sb.verdict!=='no'){
      const g=d.sb9.twoUnits.guaranteedUnitSqFt;
      out.push({id:'sb9',stories:two>one?2:1,title:['SB 9: 2 căn','SB 9: two homes'],floor:down(main),units:2,
        items:[item('rule','2 căn trên lô, mỗi căn tối đa '+g.value+' sq ft. Vẫn phải theo FAR, trừ khi công trình có sẵn đã vượt FAR hoặc còn dưới '+g.value+' sq ft so với FAR.','Two homes on the lot, each at most '+g.value+' sq ft. FAR still applies, unless an existing structure already exceeds FAR or is less than '+g.value+' sq ft under it.',g.source),
          item('city','Còn các trường hợp loại trừ của SB 9 cần thành phố xác nhận (xem thẻ SB 9 ở bước tư vấn).','SB 9 exclusions still need City confirmation (see the SB 9 card in the advice step).')]});
    }
    return {list:out,missing:foot?'':'edges',floor:down(floor),footprint:foot?down(foot):null};
  }
  // T9: interior remodel by room. Rule (SDMC §129.0202(a)): every alteration needs a building permit unless an exemption in
  // §129.0203(a) covers it. So a task is either matched to one listed exemption, or it needs a permit. Tasks touching
  // plumbing, electrical, gas or ventilation are flagged for trade permits (§129.0203(b)), which the City confirms.
  // ex: id of the exemption that covers the task; trade: which trade permit may apply.
  const ROOMS={
    kitchen:['Nhà bếp','Kitchen',[
      ['paint','Sơn tường, trần','Paint walls and ceiling','finish'],
      ['floor','Thay sàn','New flooring','floorCabinet'],
      ['cabinets','Thay tủ bếp, mặt bàn','New cabinets and countertops','floorCabinet'],
      ['sinkSame','Thay bồn rửa, vòi nước tại chỗ cũ','Replace sink and faucet in place','smallRepair','plumbing'],
      ['moveSink','Dời bồn rửa hoặc bếp sang chỗ khác','Move the sink or range',null,'plumbing'],
      ['gas','Thêm hoặc dời đường gas','Add or move a gas line',null,'mechanical'],
      ['hood','Lắp máy hút mùi có ống thoát ra ngoài','Install a vented range hood',null,'mechanical',true],
      ['outlets','Thêm ổ cắm, đèn','Add outlets or lights',null,'electrical',true]]],
    bathroom:['Phòng tắm','Bathroom',[
      ['paint','Sơn tường, trần','Paint walls and ceiling','finish'],
      ['floor','Thay sàn','New flooring','floorCabinet'],
      ['vanity','Thay tủ lavabo','Replace the vanity cabinet','floorCabinet'],
      ['fixturesSame','Thay bồn cầu, lavabo tại chỗ cũ','Replace toilet or sink in place','smallRepair','plumbing'],
      ['shower','Làm lại buồng tắm (đổ sàn, ốp tường, chống thấm)','Rebuild the shower (pan, wall tile, waterproofing)',null,'plumbing'],
      ['moveFixtures','Dời bồn cầu, bồn tắm hoặc vòi sen','Move the toilet, tub or shower',null,'plumbing'],
      ['fan','Lắp quạt hút','Install an exhaust fan',null,'electrical',true]]],
    living:['Phòng khách','Living room',[
      ['paint','Sơn tường, trần','Paint walls and ceiling','finish'],
      ['floor','Thay sàn','New flooring','floorCabinet'],
      ['shelves','Kệ, vách ngăn thấp (không quá 5 ft 9 in)','Shelves or low partitions (up to 5 ft 9 in)','fixtures'],
      ['wall','Dời, phá hoặc xây tường','Move, remove or build a wall',null],
      ['window','Thay cửa sổ, cửa đi đúng ô cửa cũ','Replace a window or door in the same opening','windowsDoors'],
      ['newOpening','Mở cửa sổ, cửa đi mới','Cut a new window or door opening',null],
      ['outlets','Thêm ổ cắm, đèn','Add outlets or lights',null,'electrical',true]]],
    bedroom:['Phòng ngủ','Bedroom',[
      ['paint','Sơn tường, trần','Paint walls and ceiling','finish'],
      ['floor','Thay sàn','New flooring','floorCabinet'],
      ['closet','Tủ quần áo, kệ (không quá 5 ft 9 in)','Wardrobe or shelving (up to 5 ft 9 in)','fixtures'],
      ['wall','Dời, phá hoặc xây tường (kể cả làm thêm phòng)','Move, remove or build a wall (including a new room)',null],
      ['window','Thay cửa sổ đúng ô cửa cũ','Replace a window in the same opening','windowsDoors'],
      ['newOpening','Mở cửa sổ mới','Cut a new window opening',null],
      ['outlets','Thêm ổ cắm, đèn','Add outlets or lights',null,'electrical',true]]]
  };
  const TRADE={plumbing:['nước','plumbing'],electrical:['điện','electrical'],mechanical:['cơ khí (gas, thông gió)','mechanical (gas, ventilation)']};
  function remodel(data){
    const p=data?.permits;if(!p)return [];
    const ex=id=>p.remodelExemptions.find(e=>e.id===id);
    return Object.entries(ROOMS).map(([id,[vi,en,tasks]])=>({id,title:{vi,en},tasks:tasks.map(([tid,tvi,ten,exId,trade,tradeOnly])=>{
      const e=exId&&ex(exId),items=[];
      if(e){
        items.push(item('rule','Không cần giấy phép xây dựng: '+e.vi,'No building permit needed: '+e.en,e.source));
        // Exemptions never cover historical resources, sensitive lands or unreinforced masonry (§129.0203(a)).
        items.push(from('city',p.historicOrSensitive));
        if(exId==='windowsDoors')items.push(item('ask','Chỉ được miễn khi không đụng lớp chống thời tiết của tường, cửa không bắt buộc chống cháy và không sửa khung ô cửa.','Only exempt if the weather-resistive envelope is untouched, the units need not be fire-rated, and the rough opening is unchanged.',e.source));
        if(exId==='smallRepair')items.push(item('ask','Chỉ được miễn khi thay đúng loại cũ và tổng giá trị không quá $'+e.maxValueUsd.toLocaleString('en-US')+'. Vượt mức này thì cần giấy phép.','Only exempt for like-for-like work totalling no more than $'+e.maxValueUsd.toLocaleString('en-US')+'. Above that a permit is needed.',e.source));
      }else if(tradeOnly){
        // Mostly electrical or mechanical work: it has its own permit type, and the data does not say whether a building permit is also needed.
        items.push(item('city','Việc này chủ yếu là '+TRADE[trade][0]+', thường có giấy phép '+TRADE[trade][0]+' riêng. Nó không có trong danh sách miễn giấy phép xây dựng. Thành phố xác nhận cần loại giấy phép nào.',
          'This is mostly '+TRADE[trade][1]+' work, which usually has its own '+TRADE[trade][1]+' permit. It is not on the building permit exemption list. The City confirms which permits apply.',p.tradePermits.source));
      }else items.push(item('rule','Cần giấy phép xây dựng: việc này không nằm trong danh sách được miễn.','Building permit needed: this work is not on the exemption list.',p.required.source));
      if(trade&&!tradeOnly)items.push(item('city','Có thể cần thêm giấy phép '+TRADE[trade][0]+'. Thành phố xác nhận.','A separate '+TRADE[trade][1]+' permit may be needed. The City confirms.',p.tradePermits.source));
      const status=tradeOnly?'check':!e?'permit':(trade||exId==='smallRepair'||exId==='windowsDoors')?'check':'exempt';
      return {id:tid,title:{vi:tvi,en:ten},status,items};
    })}));
  }
  function evaluate(lot,data,{project='newbuild'}={}){
    const c=context(lot,data);
    if(!data)return [];
    const base=project==='remodel'?['remodel','garage','jadu','aduAttached','adu','newbuild','sb9']:['newbuild','adu','aduAttached','garage','jadu','sb9','remodel'];
    const order=rules[project]?[project,...base.filter(x=>x!==project)]:base;
    return order.map(id=>({id,title:{vi:T[id][0],en:T[id][1]},...rules[id](c)}));
  }
  return {evaluate,options,remodel,PROJECTS};
})();
if(typeof module!=='undefined')module.exports=Advice;
