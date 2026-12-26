// City of San Diego rules added for the free advice flow (ticket T1).
// Every number below was checked against the SDMC PDFs, edition (9-2026), supplied on 2026-12-25.
// Each entry carries {id, section, page}; page is the printed page of that code division.
// Anything the app cannot check from the map or the address is marked check:'ask' (ask the person) or check:'city' (only the City can confirm).
(function () {
  if (typeof HousingData === 'undefined' || !HousingData['0666000']) return;
  const sd = HousingData['0666000'];
  const src = (id, section, page) => ({ id, section, page });
  const A = 'sdmc-141-03', D = 'sdmc-143-13', P = 'sdmc-129-02';

  sd.sources.sources[D] = {
    title: 'SDMC Ch.14 Art.3 Div.13 Multi-Dwelling Unit and Urban Lot Split Regulations for Single Family Zones',
    url: 'https://docs.sandiego.gov/municode/municodechapter14/ch14art03division13.pdf',
    edition: '9-2026', retrieved: '2026-12-25', type: 'law'
  };

  // ---------------------------------------------------------------------------
  // ADUs on a lot with one house: how many, and the conversion rules
  // ---------------------------------------------------------------------------
  sd.aduUnits = {
    singleLot: {
      insideExisting: 1, attachedOrDetached: 1, jadu: 1,
      vi: 'Lô có một nhà ở: được 1 ADU nằm trong nhà hoặc trong công trình phụ có sẵn, cộng 1 ADU gắn liền hoặc tách rời, cộng 1 JADU.',
      en: 'A lot with one house may have 1 ADU inside the house or an existing accessory structure, plus 1 attached or detached ADU, plus 1 JADU.',
      source: src(A, '§141.0302(b)(1), (c)(1)', '3, 8')
    },
    notWithSb9: {
      vi: 'Không được xây ADU hoặc JADU trên lô đã dùng quy định SB 9 (Ch.14 Art.3 Div.13), trừ trường hợp ở §143.1305(c)(1).',
      en: 'No ADU or JADU on a lot that has used the SB 9 rules (Ch.14 Art.3 Div.13), except as allowed by §143.1305(c)(1).',
      source: src(A, '§141.0302(a)(3)', 1)
    },
    rentalMinDays: { value: 31, appliesTo: 'adu', jaduExempt: true,
      vi: 'ADU không được cho thuê dưới 31 ngày liên tục. JADU không bị giới hạn này.',
      en: 'An ADU may not be rented for less than 31 consecutive days. JADUs have no rental term limit.',
      source: src(A, '§141.0302(a)(8)', 3) },
    ownerOnSite: { required: false,
      vi: 'Chủ nhà không bắt buộc phải sống tại lô có ADU.',
      en: 'The owner does not have to live on a lot with an ADU.',
      source: src(A, '§141.0302(b)(11)', 8) }
  };

  // Converting a garage or another existing accessory structure into an ADU
  sd.garageConversion = {
    keepSetbacks: {
      vi: 'ADU chuyển từ công trình có sẵn (ví dụ gara), hoặc xây lại đúng vị trí và trong khối cũ, được giữ khoảng lùi hiện có và không phải theo khoảng lùi ADU mới.',
      en: 'An ADU converted from an existing structure (such as a garage), or rebuilt in the same place within the same envelope, keeps the existing setbacks instead of the new ADU setbacks.',
      source: src(A, '§141.0302(a)(5)', 1)
    },
    noMaxArea: {
      vi: 'ADU nằm trong công trình phụ có sẵn của lô một nhà không bị giới hạn diện tích tối đa.',
      en: 'An ADU inside an existing accessory structure on a single-house lot has no maximum floor area.',
      source: src(A, '§141.0302(b)(7)(D)', 4)
    },
    entryExpansionSqFt: { value: 150,
      vi: 'Được nới thêm tối đa 150 sq ft chỉ để làm lối ra vào.',
      en: 'It may add up to 150 sq ft only for ingress and egress.',
      source: src(A, '§141.0302(b)(1)(A)(i), (b)(7)(D)', 3) },
    separateEntry: { required: true,
      vi: 'ADU phải có lối vào riêng từ bên ngoài, tách với nhà chính.',
      en: 'The ADU needs its own exterior entry, separate from the house.',
      source: src(A, '§141.0302(b)(1)(A)(ii)', 3) },
    parking: {
      replaceGarage: false,
      exception: { area: 'beachImpactOutsideTPA', check: 'city' },
      vi: 'Phá hoặc chuyển gara / mái che xe thành ADU thì không phải làm lại chỗ đậu xe, trừ khi lô nằm trong Beach Impact Area của Parking Impact Overlay Zone và ngoài khu ưu tiên giao thông công cộng (transit priority area).',
      en: 'Replacing the parking lost when a garage or carport is demolished or converted to an ADU is not required, unless the lot is in the Beach Impact Area of the Parking Impact Overlay Zone and outside a transit priority area.',
      source: src(A, '§141.0302(b)(10)(C)', 7)
    },
    uncoveredParking: { replace: false,
      vi: 'Chỗ đậu xe ngoài trời bị mất do xây ADU không phải làm lại.',
      en: 'Uncovered parking lost to an ADU does not have to be replaced.',
      source: src(A, '§141.0302(b)(10)(D)', 7) }
  };

  // ADU parking in general (new ADU, not a conversion)
  sd.aduParking = {
    required: false,
    exception: {
      area: 'beachImpactOutsideTPA', check: 'city', perAdu: 1,
      waivedIf: ['adu<=500', 'historicDistrict', 'attached', 'permitParkingDistrict', 'carShareWithinOneBlock'],
      vi: 'Chỉ ở Beach Impact Area và ngoài khu ưu tiên giao thông công cộng mới cần 1 chỗ đậu xe cho mỗi ADU. Không cần nếu ADU từ 500 sq ft trở xuống, nằm trong khu di tích, gắn liền với nhà hoặc công trình phụ, nằm trong khu đậu xe có giấy phép, hoặc có xe chia sẻ trong vòng một dãy phố.',
      en: 'Only in the Beach Impact Area and outside a transit priority area is 1 space per ADU required. It is waived for an ADU of 500 sq ft or less, in a designated historical district, attached to the house or an accessory structure, in a residential permit parking district, or with a car share vehicle within one block.',
      source: src(A, '§141.0302(b)(10)(A)-(B)', '6-7')
    }
  };

  // ---------------------------------------------------------------------------
  // JADU (inside the house or an attached garage)
  // ---------------------------------------------------------------------------
  sd.jadu = {
    perLot: { value: 1, source: src(A, '§141.0302(c)(1)', 8) },
    location: {
      allowed: ['house', 'attachedGarage'],
      vi: 'JADU phải nằm trong nhà ở (có sẵn hoặc xây mới) hoặc trong gara gắn liền với nhà. Gara tách rời không làm JADU được (khi đó xét làm ADU).',
      en: 'A JADU must be inside the house (existing or proposed) or an attached garage. A detached garage cannot be a JADU (consider an ADU instead).',
      source: src(A, '§141.0302(c)(1)(A)', 8)
    },
    floorArea: { minSqFt: 150, maxSqFt: 500,
      vi: 'Rộng từ 150 đến 500 sq ft.', en: 'Between 150 and 500 sq ft.',
      source: src(A, '§141.0302(c)(4)(B)', 9) },
    countsTowardFar: { value: false,
      vi: 'Diện tích JADU không tính vào FAR của lô.', en: 'JADU floor area does not count toward the lot FAR.',
      source: src(A, '§141.0302(c)(4)(A)', 9) },
    entryExpansionSqFt: { value: 150,
      vi: 'Được nới nhà thêm tối đa 150 sq ft chỉ để làm lối ra vào.',
      en: 'The house may grow up to 150 sq ft only for ingress and egress.',
      source: src(A, '§141.0302(c)(1)(B)', 8) },
    separateEntry: { required: true,
      vi: 'Phải có lối vào riêng từ bên ngoài.', en: 'Needs its own exterior entry.',
      source: src(A, '§141.0302(c)(1)(C), (c)(5)', 8) },
    kitchen: {
      vi: 'Phải có bếp nấu có thiết bị, mặt bàn sơ chế và tủ chứa đồ với kích thước hợp lý.',
      en: 'Needs a cooking facility with appliances, a food preparation counter and storage cabinets of reasonable size.',
      source: src(A, '§141.0302(c)(6)', 9) },
    ownerOccupancy: { required: true, check: 'ask',
      vi: 'Chủ nhà phải sống trong nhà chính hoặc trong JADU. JADU không được bán riêng. Phải ký thỏa thuận với Thành phố và đăng ký tại Văn phòng Lục sự Quận trước khi được cấp giấy phép xây dựng. Cơ quan nhà nước, quỹ đất và tổ chức nhà ở đủ điều kiện được miễn.',
      en: 'The owner must live in the house or the JADU. The JADU cannot be sold separately. An agreement with the City must be recorded with the County Recorder before the building permit. Government agencies, land trusts and qualified housing organizations are exempt.',
      source: src(A, '§141.0302(c)(1)(D)-(G)', '8-9') },
    parking: {
      required: false, replaceAttachedGarage: false,
      exception: { area: 'beachImpactOutsideTPA', check: 'city' },
      vi: 'JADU không cần chỗ đậu xe. Chuyển gara gắn liền thành JADU thì không phải làm lại chỗ đậu xe, trừ khi ở Beach Impact Area và ngoài khu ưu tiên giao thông công cộng.',
      en: 'No parking is required for a JADU. Converting an attached garage to a JADU does not require replacement parking, unless in the Beach Impact Area and outside a transit priority area.',
      source: src(A, '§141.0302(c)(7)(A)-(B)', 10) }
  };

  // ---------------------------------------------------------------------------
  // SB 9: two units on a single-family lot, and urban lot splits
  // ---------------------------------------------------------------------------
  sd.sb9 = {
    zones: {
      prefixes: ['RS', 'RX', 'RT'],
      vi: 'Áp dụng cho lô ở khu RS, RX, RT (và Planned District) chỉ cho phép nhà một hộ, không cho phép nhà nhiều hộ.',
      en: 'Applies to lots in RS, RX, RT (and Planned District) zones that allow single but not multiple dwelling units.',
      source: src(D, '§143.1303(a)', 1)
    },
    // Each exclusion is a reason the SB 9 rules do not apply. The app checks the ones it has maps for and asks about the rest.
    exclusions: [
      { id: 'farmland', check: 'city', vi: 'Đất nông nghiệp chính, đất nông nghiệp quan trọng cấp bang, hoặc đất được cử tri địa phương khoanh vùng bảo vệ nông nghiệp.', en: 'Prime farmland, farmland of statewide importance, or land zoned for agricultural protection by a local ballot measure.', source: src(D, '§143.1303(b)(1)(A)', 1) },
      { id: 'wetlands', check: 'city', vi: 'Đất ngập nước.', en: 'Wetlands.', source: src(D, '§143.1303(b)(1)(B)', 2) },
      { id: 'veryHighFire', check: 'map', unless: 'CBC Chapter 7A', vi: 'Vùng nguy cơ cháy Very High, trừ khi xây theo Chương 7A Bộ luật Xây dựng California.', en: 'Very High Fire Hazard Severity Zone, unless built to California Building Code Chapter 7A.', source: src(D, '§143.1303(b)(1)(C)', 2) },
      { id: 'hazardousWaste', check: 'city', vi: 'Khu chất thải nguy hại đã được liệt kê, trừ khi đã được cơ quan bang cho phép dùng làm nhà ở.', en: 'A listed hazardous waste site, unless cleared by the State for residential use.', source: src(D, '§143.1303(b)(1)(D)', 2) },
      { id: 'faultZone', check: 'city', unless: 'seismic code', vi: 'Vùng đứt gãy động đất đã khoanh định, trừ khi theo tiêu chuẩn chống động đất.', en: 'A delineated earthquake fault zone, unless the seismic building standards are met.', source: src(D, '§143.1303(b)(1)(E)', 2) },
      { id: 'floodZone', check: 'map', unless: 'LOMR or NFIP criteria', vi: 'Vùng nguy cơ lũ đặc biệt (Special Flood Hazard Area), trừ khi có LOMR của FEMA hoặc đáp ứng tiêu chí NFIP.', en: 'A Special Flood Hazard Area, unless there is a FEMA Letter of Map Revision or NFIP criteria are met.', source: src(D, '§143.1303(b)(1)(F)', 2) },
      { id: 'floodway', check: 'map', unless: 'no-rise certification', vi: 'Hành lang thoát lũ (regulatory floodway) của FEMA, trừ khi có chứng nhận no-rise.', en: 'A FEMA regulatory floodway, unless there is a no-rise certification.', source: src(D, '§143.1303(b)(1)(G)', 3) },
      { id: 'mhpa', check: 'city', vi: 'Khu bảo tồn MHPA thuộc kế hoạch MSCP.', en: 'The MHPA of the MSCP Subarea Plan.', source: src(D, '§143.1303(b)(1)(H)', 3) },
      { id: 'conservedEsl', check: 'city', vi: 'Đất nhạy cảm môi trường đã được bảo tồn bằng chuyển nhượng hoặc quyền địa dịch.', en: 'Environmentally Sensitive Lands conserved by dedication or easement.', source: src(D, '§143.1303(b)(1)(I)', 3) },
      { id: 'historic', check: 'city', vi: 'Khu di tích đã công nhận, hoặc lô có công trình di tích.', en: 'A designated historical district, or a lot with a designated historical resource.', source: src(D, '§143.1303(b)(1)(J)', 3) },
      { id: 'tenantOrAffordable', check: 'ask', vi: 'Phải phá hoặc sửa một căn nhà có giới hạn giá thuê cho người thu nhập thấp, hoặc một căn có người thuê trong 3 năm qua.', en: 'The work would demolish or alter a rent-restricted unit, or a unit occupied by a tenant in the last 3 years.', source: src(D, '§143.1303(b)(2)', 3) },
      { id: 'ellisAct', check: 'ask', vi: 'Lô có căn đã bị rút khỏi thị trường cho thuê theo luật Ellis trong 15 năm trước khi nộp hồ sơ.', en: 'The lot had units withdrawn from rent under the Ellis Act in the 15 years before the application.', source: src(D, '§143.1303(b)(3)', 3) }
    ],
    twoUnits: {
      maxUnitsPerLot: { value: 2, source: src(D, '§143.1310(a)(1)', 6) },
      guaranteedUnitSqFt: { value: 800,
        vi: 'Được phép tối đa 2 căn, mỗi căn tối đa 800 sq ft, kể cả khi chưa đạt một số quy định của khu. Vẫn phải theo FAR; nếu công trình có sẵn đã vượt FAR hoặc còn dưới 800 sq ft so với FAR thì vẫn được một căn thứ hai đến 800 sq ft.',
        en: 'Up to 2 units of at most 800 sq ft each are allowed even if some zone rules are not met. FAR still applies; if an existing structure already exceeds FAR or is less than 800 sq ft under it, a second unit of up to 800 sq ft is still allowed.',
        source: src(D, '§143.1310(b)', 8) },
      setbacks: {
        convertedExisting: 0,
        lowOneStoryMaxHeightFt: 16,
        interiorSideRearLow: 0,
        interiorSideRearOtherwise: 0,
        nextToResidentialFt: 4,
        vi: 'Công trình có sẵn chuyển thành căn ở: không cần khoảng lùi. Căn mới: lùi trước và lùi bên giáp đường theo khu. Lùi bên trong và lùi sau: nhà một tầng cao không quá 16 ft được 0 ft; nhà cao hơn 16 ft hoặc nhiều tầng được 0 ft, trừ khi giáp lô nhà ở thì 4 ft.',
        en: 'An existing structure converted to a unit needs no setback. New units follow the zone front and street side setbacks. Interior side and rear: one story up to 16 ft may be 0 ft; taller or multi-story may be 0 ft unless next to a residential lot, then 4 ft.',
        source: src(D, '§143.1310(a)(2)', 6) },
      parking: {
        vi: 'Trong Sustainable Development Area hoặc khu ưu tiên giao thông công cộng: không cần chỗ đậu xe. Ngoài các khu đó: 2 căn đầu không cần, căn thứ 3 và thứ 4 mỗi căn 1 chỗ; nếu còn nằm trong Beach Impact Area thì mỗi căn 1 chỗ, trừ khi có xe chia sẻ trong vòng một dãy phố.',
        en: 'Inside a Sustainable Development Area or transit priority area: no parking. Outside them: none for the first 2 units, 1 space each for the 3rd and 4th; if also in the Beach Impact Area, 1 space per unit unless a car share is within one block.',
        check: 'city', source: src(D, '§143.1310(a)(3)', '6-7') },
      withAdus: { maxAdus: 2, maxTotalUnits: 4,
        vi: 'Chỉ dùng phần 2 căn (không tách thửa): được thêm tối đa 2 ADU gắn liền hoặc tách rời (không có JADU), tổng cộng không quá 4 căn trên lô.',
        en: 'Using only the two-unit rule (no lot split): up to 2 attached or detached ADUs (no JADU) may be added, never more than 4 units in total.',
        source: src(D, '§143.1305(c)(1)', '4-5') }
    },
    lotSplit: {
      minShareOfOriginal: { value: 0.40, source: src(D, '§143.1315(f)(1)(A)', 10) },
      minLotSqFt: { value: 1200, source: src(D, '§143.1315(f)(1)(B)', 10) },
      vi: 'Tách một lô thành tối đa 2 lô gần bằng nhau; lô nhỏ không dưới 40% diện tích lô gốc, và mỗi lô ít nhất 1,200 sq ft.',
      en: 'Split one lot into at most 2 roughly equal lots; the smaller is at least 40% of the original and each is at least 1,200 sq ft.',
      onceOnly: { vi: 'Lô đã tách theo SB 9 thì không được tách tiếp. Không dùng được nếu chủ (hoặc người cùng phe) đã tách một lô liền kề theo SB 9.', en: 'A lot created by an SB 9 split cannot be split again. Not available if the owner (or anyone acting with them) already split an adjacent lot under SB 9.', check: 'ask', source: src(D, '§143.1315(c)', 9) },
      ownerOccupancy: { years: 3, check: 'ask', vi: 'Chủ phải ký cam kết sống tại một trong các căn ít nhất 3 năm kể từ ngày được duyệt tách thửa (trừ quỹ đất cộng đồng và tổ chức phi lợi nhuận đủ điều kiện).', en: 'The owner must sign an affidavit to live in one of the units for at least 3 years from approval (community land trusts and qualified nonprofits excepted).', source: src(D, '§143.1315(e)', 9) },
      residentialOnly: { vi: 'Lô sau khi tách chỉ được dùng để ở.', en: 'Lots created by the split are residential only.', source: src(D, '§143.1315(d)', 9) },
      noAduJadu: { maxTotalUnits: 4, vi: 'Dùng cả tách thửa và 2 căn thì không được có ADU hoặc JADU; tổng cộng không quá 4 căn trên hai lô.', en: 'Using both the lot split and the two-unit rule allows no ADU or JADU, and no more than 4 units across the two lots.', source: src(D, '§143.1305(c)(2)', 5) },
      guaranteedUnitSqFt: { value: 800, vi: 'Mỗi lô sau khi tách được bảo đảm thêm một căn thứ hai đến 800 sq ft, vẫn phải theo FAR và kích thước lô tối thiểu.', en: 'Each new lot is guaranteed a second unit of up to 800 sq ft, still subject to FAR and the minimum lot sizes.', source: src(D, '§143.1315(g)', 10) }
    },
    rentalMinDays: { value: 31, vi: 'Căn xây theo SB 9 không được cho thuê dưới 31 ngày.', en: 'Units built under SB 9 may not be rented for fewer than 31 days.', source: src(D, '§143.1307', 5) }
  };

  // RT zones: height depends on stories and floor type (Table 131-04F, p.39). The old data had none.
  ['RT-1-1', 'RT-1-2', 'RT-1-3', 'RT-1-4', 'RT-1-5'].forEach(z => {
    const zn = sd.residential && sd.residential.zones[z];
    if (zn) zn.heightFt = { upTo2Stories: { slab: 21, raised: 25 }, threeStories: { slab: 31, raised: 35 }, source: src('sdmc-131-04', '§131.0431, Table 131-04F', 39) };
  });

  // T5: FEMA flood zones (federal). Checked live on 2026-12-25: 4502 Texas St = X, Mission Valley point = AE.
  sd.sources.sources['fema-nfhl'] = { title: 'FEMA National Flood Hazard Layer', url: 'https://msc.fema.gov/portal/home', edition: 'live', retrieved: '2026-12-25', type: 'map' };
  sd.sources.services.flood = {
    url: 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28', field: 'FLD_ZONE', verified: true, checked: '2026-12-25',
    note: 'FEMA National Flood Hazard Layer. SFHA_TF = T means a special flood hazard area (1% annual chance). Official map viewer: https://msc.fema.gov/portal/home'
  };

  // T3: the app's zoning file (sd-zones.data.js) compared with the City's live layer at random interior points.
  sd.sources.services.localZones = {
    file: 'housing-data/sd-zones.data.js', source: 'City of San Diego, Zoning Base SD (data.sandiego.gov/datasets/gis-zoning)',
    comparedWith: 'https://webmaps.sandiego.gov/arcgis/rest/services/DSD/Zoning_Base/MapServer/0',
    checked: '2026-12-25', points: 21, matched: 21,
    note: 'The app also asks the City layer for every parcel; when the two disagree the answer is "verify with the city".'
  };

  // Coastal overlays, checked against the 9-2026 / 10-2026 PDFs.
  sd.sources.sources['sdmc-132-04'].retrieved = '2026-12-25';
  sd.sources.sources['sdmc-132-05'].retrieved = '2026-12-25';
  sd.coastal = {
    permit: {
      vi: 'Trong lớp phủ ven biển, công trình không được miễn thường cần Coastal Development Permit (Process Two hoặc Three). Nếu dự án nằm một phần hoặc toàn bộ trong thẩm quyền của Coastal Commission hoặc Deferred Certification Area, Coastal Commission và Thành phố mỗi bên cấp phép cho phần của mình.',
      en: 'In the Coastal Overlay Zone, development that is not exempt usually needs a Coastal Development Permit (Process Two or Three). If the project is partly or wholly in Coastal Commission jurisdiction or the Deferred Certification Area, the Commission and the City each issue a permit for their part.',
      source: src('sdmc-132-04', '§132.0402(b), Table 132-04A', 2)
    },
    viewCorridor: {
      maxFt: 10,
      vi: 'Lô nằm giữa bờ biển và con đường công cộng đầu tiên có thể phải chừa hành lang tầm nhìn chạy hết chiều sâu lô, rộng ít nhất bằng khoảng lùi bên và không quá 10 ft.',
      en: 'A lot between the shoreline and the first public roadway may have to keep a view corridor the full depth of the lot, at least the side setback wide and at most 10 ft.',
      check: 'map', source: src('sdmc-132-04', '§132.0403(b)', 4)
    },
    seaLevelRise: {
      vi: 'Nhà mới nằm ngoài vùng ngập lụt đặc biệt (FEMA) nhưng trong vùng nước biển dâng tương lai (75 năm) phải theo quy định chống lũ §143.0146(c) và chủ nhà phải ký cam kết; không được xây kè cứng bảo vệ.',
      en: 'New homes outside a Special Flood Hazard Area but in a future sea level rise area (75-year horizon) must meet the §143.0146(c) flood rules and the owner must sign an acknowledgment; hard shoreline armoring is not allowed.',
      check: 'city', source: src('sdmc-132-04', '§132.0404(a)', 5)
    },
    heightLimit: {
      maxFt: 30,
      vi: 'Trong vùng giới hạn chiều cao ven biển, không công trình hay phần cơi nới nào được cao quá 30 ft. Chỉ cử tri mới sửa được luật này.',
      en: 'In the Coastal Height Limit area, no building or addition may be taller than 30 ft. Only the voters can change this rule.',
      source: src('sdmc-132-05', '§132.0505(a), (i)', '3-4')
    },
    pendingAmendment: {
      vi: 'Sửa đổi O-22141 (hiệu lực 29-10-2026) chưa áp dụng trong lớp phủ ven biển cho đến khi Coastal Commission chứng nhận. Cần xác minh với thành phố.',
      en: 'Amendment O-22141 (effective 10-29-2026) does not apply in the Coastal Overlay Zone until the Coastal Commission certifies it. Verify with the City.',
      check: 'city', source: src('sdmc-132-05', '§132.0505, Editor\'s Note', 4)
    }
  };

  // JADUs are not a permitted use in any RM zone (Table 131-04B, p.20). Added after the independent review.
  sd.jadu.notInRm = { vi: 'JADU không được phép ở các khu RM (Bảng 131-04B ghi "–" cho mọi khu RM).', en: 'JADUs are not a permitted use in RM zones (Table 131-04B shows "–" for every RM zone).', source: src('sdmc-131-04', '§131.0422, Table 131-04B', 20) };
  // Coastal Overlay Zone: recent ADU and SB 9 amendments are not in force there until the Coastal Commission certifies them.
  sd.coastal.aduAmendments = { vi: 'Các sửa đổi gần đây của luật ADU (O-21989, O-22109) chưa áp dụng trong lớp phủ ven biển cho tới khi Coastal Commission chứng nhận; có thể quy định cũ vẫn áp dụng. Cần xác minh với thành phố.', en: 'Recent ADU amendments (O-21989, O-22109) do not apply in the Coastal Overlay Zone until the Coastal Commission certifies them; older rules may apply. Verify with the City.', check: 'city', source: src('sdmc-141-03', '§141.0302, Editor\'s Note', 20) };
  sd.coastal.sb9Amendments = { vi: 'Các sửa đổi O-22109 của luật SB 9 chưa áp dụng trong lớp phủ ven biển cho tới khi Coastal Commission chứng nhận; có thể quy định cũ vẫn áp dụng. Cần xác minh với thành phố.', en: 'The O-22109 amendments to the SB 9 rules do not apply in the Coastal Overlay Zone until the Coastal Commission certifies them; older rules may apply. Verify with the City.', check: 'city', source: src('sdmc-143-13', '§143.1303, §143.1305, §143.1310, Editor\'s Notes', '4-5, 8') };

  sd.coastal.existingConversion = { vi: 'Trong lớp phủ ven biển, gara hoặc công trình có sẵn chỉ được chuyển thành ADU hoặc JADU nếu công trình đó đạt các quy định về đất ngập nước, vách đá ven biển, bãi biển và quy định bổ sung của lớp phủ ven biển (§132.0403).', en: 'In the Coastal Overlay Zone, an existing garage or structure may only become an ADU or JADU if it meets the wetland, coastal bluff, coastal beach and Coastal Overlay supplemental regulations (§132.0403).', check: 'city', source: src('sdmc-141-03', '§141.0302(a)(7)(A)', 2) };

  // Attached ADU: an ADU joined to the primary dwelling. Same ADU code section; the differences are counted here.
  sd.aduAttached = {
    count: { vi: 'Lô một nhà ở được 1 ADU gắn liền hoặc tách rời (ngoài ADU làm trong nhà hay công trình phụ sẵn có).', en: 'A single-dwelling lot may have 1 attached or detached ADU (besides an ADU inside the house or an existing accessory structure).', source: src('sdmc-141-03', '§141.0302(b)(1)(B)', 3) },
    floorArea: { minSqFt: 150, maxSqFt: 1200, vi: 'ADU gắn liền rộng từ 150 đến 1,200 sq ft.', en: 'An attached ADU is 150 to 1,200 sq ft.', source: src('sdmc-141-03', '§141.0302(b)(7)(A)-(B)', 4) },
    small: { maxSqFt: 800, vi: 'ADU gắn liền từ 800 sq ft trở xuống không bị tính FAR, mật độ xây dựng, khoảng lùi trước và diện tích sân trống tối thiểu.', en: 'An attached ADU of 800 sq ft or less is not subject to FAR, lot coverage, the front setback or minimum open space.', source: src('sdmc-141-03', '§141.0302(b)(4)', 4) },
    insideHouse: { vi: 'ADU làm bên trong nhà ở (có sẵn hoặc xây mới) không có giới hạn diện tích tối đa.', en: 'An ADU built within an existing or proposed house has no maximum floor area.', source: src('sdmc-141-03', '§141.0302(b)(7)(C)', 4) },
    parking: { required: false, vi: 'ADU gắn liền không phải làm chỗ đậu xe, kể cả trong Beach Impact Area.', en: 'An attached ADU needs no parking space, even in the Beach Impact Area.', source: src('sdmc-141-03', '§141.0302(b)(10)(A)-(B)(iii)', 7) },
    setbacks: { vi: 'Khoảng lùi cho công trình ADU: lùi trước theo khu (ADU từ 800 sq ft trở xuống không cần lùi trước); lùi bên giáp đường 4 ft hoặc theo khu, lấy số nhỏ hơn; lùi bên và sau theo chiều cao ADU và vùng cháy.', en: 'ADU setbacks: front per the zone (none for an ADU of 800 sq ft or less); street side 4 ft or the zone setback, whichever is less; interior side and rear depend on ADU height and fire zone.', source: src('sdmc-141-03', '§141.0302(b)(9)', 5) }
  };

  // Correction: the 400 sq ft garage exclusion for RS-1-8..14 is in §131.0446(b) on p.66, not in Table 131-04D (p.35).
  ['RS-1-8', 'RS-1-9', 'RS-1-10', 'RS-1-11', 'RS-1-12', 'RS-1-13', 'RS-1-14'].forEach(z => {
    const zn = sd.zoning.zones[z];
    if (zn && zn.garageExclusionSqFt === 400) zn.garageExclusionSqFtSource = src('sdmc-131-04', '§131.0446(b)', 66);
  });

  // ---------------------------------------------------------------------------
  // Remodels: when a building permit is needed (§129.0202-0203)
  // ---------------------------------------------------------------------------
  sd.permits.required = {
    vi: 'Mọi công trình xây mới, mở rộng, sửa đổi, sửa chữa, cải tạo, chuyển đổi, di dời hoặc phá dỡ một phần đều cần giấy phép xây dựng, trừ các trường hợp được miễn.',
    en: 'Erecting, enlarging, altering, repairing, improving, converting, relocating or partly demolishing any structure needs a building permit, unless exempt.',
    source: src(P, '§129.0202(a)', 1)
  };
  sd.permits.tradePermits = {
    vi: 'Được miễn giấy phép xây dựng không có nghĩa là được miễn giấy phép điện, nước, cơ khí. Các giấy phép này có thể vẫn cần riêng.',
    en: 'A building permit exemption is not an exemption from electrical, plumbing and mechanical permits. Those may still be required separately.',
    source: src(P, '§129.0203(b)', 5)
  };
  sd.permits.historicOrSensitive = sd.permits.exclusions; // already sourced in the bundle (§129.0203(a))
  // Exemptions that matter for interior remodels. Repairs over $1,000 or touching electrical or mechanical work are not exempt.
  sd.permits.remodelExemptions = [
    { id: 'finish', vi: 'Sơn, dán giấy tường và các công việc hoàn thiện tương tự.', en: 'Painting, papering and similar finish work.', source: src(P, '§129.0203(a)(8)', 2) },
    { id: 'floorCabinet', vi: 'Lát sàn và làm tủ (không giới hạn giá trị).', en: 'Floor covering and cabinet work (no value limit).', source: src(P, '§129.0203(a)(17)(B)-(C)', 4) },
    { id: 'fixtures', maxHeightIn: 69, vi: 'Đồ đạc di động; quầy, kệ, vách ngăn cao không quá 5 ft 9 in.', en: 'Movable fixtures; counters, racks and partitions not over 5 ft 9 in.', source: src(P, '§129.0203(a)(4)', 2) },
    { id: 'smallRepair', maxValueUsd: 1000, vi: 'Sửa chữa bảo trì thay vật liệu tương tự, tổng giá trị không quá $1,000 và không đụng tới điện hay cơ khí. Không bao gồm thêm mới hay thay đổi kết cấu, lối thoát hiểm hoặc thiết bị cố định.', en: 'Maintenance repairs with similar materials, total value not over $1,000 and not affecting electrical or mechanical work. Not any addition or change to construction, exits or permanent fixtures.', source: src(P, '§129.0203(a)(17)', 3) },
    { id: 'reroof', vi: 'Thay lớp phủ mái khi không thay đổi kết cấu mái.', en: 'Renewing roof coverings when the roof structure is not altered.', source: src(P, '§129.0203(a)(16)', 3) },
    { id: 'windowsDoors', vi: 'Thay cửa sổ, cửa đi bên ngoài trong đúng ô cửa cũ ở nhà một hoặc hai hộ tách riêng hoặc nhà phố (townhouse), khi không phải sửa lớp chống thời tiết của tường, cửa không bắt buộc chống cháy, và không sửa khung ô cửa.', en: 'Replacing exterior windows and doors in existing openings of detached one- and two-family dwellings or townhouses, when the weather-resistive envelope is untouched, the units need not be fire-rated, and rough openings are unchanged.', source: src(P, '§129.0203(a)(21)', 4) }
  ];
})();
