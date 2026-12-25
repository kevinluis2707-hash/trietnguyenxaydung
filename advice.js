// T6: advice engine. Matches the sourced San Diego rules (housing-data) against one studied lot.
// Deterministic: no guessing. Every condition carries its law section and page, or says who must confirm it.
// Verdicts: yes = allowed outright; cond = allowed if the listed conditions are met; no = not allowed; verify = the app cannot decide.
// "yes" is only given when nothing is left to confirm, which in practice is rare.
// Item kinds: rule (what the law says), ask (the owner must confirm), city (only the City can confirm), stop (a reason it is not allowed).
const Advice=(()=>{
  const PROJECTS=['newbuild','adu','garage','jadu','sb9','remodel'];
  const T={
    newbuild:['Xây nhà mới / cơi nới','New house / addition'],
    adu:['ADU tách rời (nhà phụ sân sau)','Detached ADU (backyard home)'],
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
      fire:r.fire==='yes',coastal:r.coastal==='yes',coastalHeight:r.coastalHeight==='yes',
      sfha:!!flood?.sfha,floodway:/FLOODWAY/i.test(flood?.sub||''),floodZone:flood?.zone||''};
  }
  // Items about the place that matter to anything built or enlarged.
  function placeItems(c,{building=true}={}){
    const d=c.data,out=[];
    if(c.coastal)out.push(from('city',d.coastal?.permit));
    if(building&&c.coastalHeight)out.push(from('rule',d.coastal?.heightLimit));
    // Overlays the app cannot read from a map stay open, so nothing built is ever a plain "yes".
    if(building&&d.overlays?.notCovered)out.push(item('city',d.overlays.notCovered.vi+' Thành phố xác nhận khi xét hồ sơ.',d.overlays.notCovered.en+' The City confirms them at plan review.'));
    if(building&&c.lot&&d.zoning.steepHillside?.appliesTo?.includes(c.zone)&&!['yes','no'].includes(c.lot.risks?.steep))out.push(item('ask','Lô có phần sườn dốc đứng (steep hillside) không? Nếu hơn nửa lô là sườn dốc thì FAR và mật độ xây dựng bị giảm.','Does the lot have steep hillsides? If more than half of it does, FAR and lot coverage are reduced.',d.zoning.steepHillside?.source));
    if(c.sfha)out.push(item('city','Lô nằm trong vùng ngập lụt đặc biệt của FEMA (Zone '+c.floodZone+'). Xây hoặc sửa lớn phải theo quy định chống lũ; thành phố xác nhận yêu cầu cụ thể.',
      'The lot is in a FEMA special flood hazard area (Zone '+c.floodZone+'). New or substantial work must follow flood rules; the City confirms the details.',{id:'fema-nfhl',section:'NFHL',page:null}));
    return out.filter(Boolean);
  }
  // A verdict for an option that needs a confirmed residential zone.
  function gate(c,list){
    if(!c.lot)return {verdict:'verify',items:[item('city','Chưa có lô đất. Nhập địa chỉ để app đối chiếu luật với lô của bạn.','No lot yet. Enter the address so the app can match the rules to your lot.')]};
    if(c.lot.block||!c.zone)return {verdict:'verify',items:[item('city','Chưa xác định chắc chắn khu quy hoạch của lô. Cần đối chiếu với thành phố (ZAPP) trước.','The lot zone is not settled. Check it with the City (ZAPP) first.')]};
    if(!c.residential)return {verdict:'no',items:[item('stop','Khu '+c.zone+' không phải khu nhà ở mà app hỗ trợ (RS, RX, RT, RM).','Zone '+c.zone+' is not a residential zone the app covers (RS, RX, RT, RM).')]};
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
      if(sb)list.push(item('rule','Khoảng lùi: trước '+sb.frontFt+' ft, bên '+sb.sideFt+' ft, bên giáp đường '+sb.streetSideFt+' ft, sau '+sb.rearFt+' ft'+(sb.rearRule==='depth-share'?' (lùi sau có thể khác theo chiều sâu lô)':'')+'.',
        'Setbacks: front '+sb.frontFt+' ft, side '+sb.sideFt+' ft, street side '+sb.streetSideFt+' ft, rear '+sb.rearFt+' ft'+(sb.rearRule==='depth-share'?' (rear may vary with lot depth)':'')+'.',sb.source));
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
      list.push(item('rule','Khoảng lùi bên và sau: ADU cao đến '+s.lowHeightFt+' ft lùi '+s.low.ft+' ft. ADU cao hơn '+s.lowHeightFt+' ft lùi '+s.tall.ft+' ft, nhưng '+s.tall.nextToResidentialFt+' ft nếu giáp lô nhà ở. Lùi bên giáp đường không cần quá '+s.streetSide.maxFt+' ft; lùi trước theo khu.',
        'Side and rear setbacks: an ADU up to '+s.lowHeightFt+' ft tall may be '+s.low.ft+' ft from the line; taller ones '+s.tall.ft+' ft, or '+s.tall.nextToResidentialFt+' ft next to a residential lot. Street side at most '+s.streetSide.maxFt+' ft; front follows the zone.',s.low.source));
      if(c.fire)list.push(item('rule','Lô trong vùng nguy cơ cháy: ADU phải lùi ít nhất '+s.fireZone.ft+' ft khỏi ranh bên và sau.','In a fire hazard zone the ADU must be at least '+s.fireZone.ft+' ft from side and rear lines.',s.fireZone.source));
      list.push(from('city',d.aduParking.exception));
      list.push(from('rule',d.aduUnits.rentalMinDays),from('rule',d.aduUnits.ownerOnSite));
      list.push(item('ask','Lô chưa từng dùng SB 9 (lô đã dùng SB 9 thì không được thêm ADU, trừ trường hợp luật cho phép).','The lot has not used SB 9 (a lot that used SB 9 cannot add an ADU, except where the law allows).',d.aduUnits.notWithSb9.source));
      list.push(...placeItems(c));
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
      return gate(c,list);
    },
    jadu(c){
      const d=c.data,j=d.jadu,list=[];
      if(!c.single)list.push(item('city','JADU dành cho nhà một hộ. Lô ở khu RM cần thành phố xác nhận.','JADUs are for single-family homes. RM lots need City confirmation.'));
      list.push(item('rule','Tối đa '+j.perLot.value+' JADU mỗi lô.','At most '+j.perLot.value+' JADU per lot.',j.perLot.source));
      list.push(from('rule',j.location),from('rule',j.floorArea),from('rule',j.countsTowardFar),from('rule',j.entryExpansionSqFt),from('rule',j.separateEntry),from('rule',j.kitchen));
      list.push(from('ask',j.ownerOccupancy));
      list.push(from('city',j.parking));
      list.push(...placeItems(c,{building:false}));
      return gate(c,list);
    },
    sb9(c){
      const d=c.data,s=d.sb9,list=[],l=c.lot||{};
      if(c.zone&&c.residential&&!s.zones.prefixes.includes(prefix(c.zone))){
        return gate(c,[item('stop','SB 9 chỉ áp dụng cho lô nhà một hộ ở khu RS, RX, RT. Khu '+c.zone+' không thuộc diện này.','SB 9 only applies to single-family lots in RS, RX and RT zones. Zone '+c.zone+' is not one of them.',s.zones.source)]);
      }
      list.push(from('rule',s.zones));
      const ex=id=>s.exclusions.find(e=>e.id===id);
      if(c.fire)list.push(item('stop','Lô nằm trong vùng nguy cơ cháy Very High: SB 9 không áp dụng, trừ khi công trình xây theo Chương 7A Bộ luật Xây dựng California.','The lot is in a Very High fire zone: SB 9 does not apply unless the work meets California Building Code Chapter 7A.',ex('veryHighFire')?.source));
      if(c.floodway)list.push(item('stop','Lô nằm trong hành lang thoát lũ của FEMA: SB 9 không áp dụng, trừ khi có chứng nhận không làm dâng mực lũ.','The lot is in a FEMA regulatory floodway: SB 9 does not apply without a no-rise certification.',ex('floodway')?.source));
      else if(c.sfha)list.push(item('stop','Lô nằm trong vùng ngập lụt đặc biệt của FEMA: SB 9 không áp dụng, trừ khi có LOMR hoặc công trình đạt tiêu chuẩn NFIP.','The lot is in a FEMA special flood hazard area: SB 9 does not apply unless there is a LOMR or the work meets NFIP criteria.',ex('floodZone')?.source));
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
      if(c.coastal)list.push(from('city',d.coastal?.permit));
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
  function evaluate(lot,data,{project='newbuild'}={}){
    const c=context(lot,data);
    if(!data)return [];
    const base=project==='remodel'?['remodel','garage','jadu','adu','newbuild','sb9']:['newbuild','adu','garage','jadu','sb9','remodel'];
    const order=rules[project]?[project,...base.filter(x=>x!==project)]:base;
    return order.map(id=>({id,title:{vi:T[id][0],en:T[id][1]},...rules[id](c)}));
  }
  return {evaluate,PROJECTS};
})();
if(typeof module!=='undefined')module.exports=Advice;
