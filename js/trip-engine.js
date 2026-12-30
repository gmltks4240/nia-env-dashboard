/* js/trip-engine.js (Scope 3 출장 2/3) — 산정·분류 엔진 (순수 함수)
   화면도 DB도 건드리지 않는다. 엑셀 한 행 → 구간·횟수·거리·배출량과 판정 등급을 내는 규칙만 둔다.
   tests/test_trip_rail.py 와 tools/scope3-trip/build_trip_seen.py 가 이 파일을 그대로 읽어 브라우저에 넣고 돌린다.
   js/trip-data.js 의 TRIP_REF·TRIP_FARE·TRIP_SEEN·TRIP_LABELS 를 입력으로 받는다. */
  /* @trip-start ── 출장(철도) Scope 3 산정 (순수 함수: 검증 스크립트에서도 이 코드를 그대로 사용) ── */
  // 한 행 = 출장 1건(1인) · 기본 왕복 1회 · 교통비가 왕복 운임의 n배이고 출장 일수가 n일 이상이면 왕복 n회 · 교통비 0원은 미이동으로 제외
  // 판정 등급  A 업무상 확정(사용자 확인 라벨 · 또는 구간·횟수가 가정 없이 하나로 정해짐 — 2026-11-20 재정의)
  //            → B 운임표+구간 일치 · B 기관 판정기준(장소 미확인) → C 운임표만 일치 → D 추정
  const TRIP_RATE = 43500 / 286.7;           // 운임 역산: 원/km (동대구–서울 일반실)
  const TRIP_STOP_STEPS = 5;                 // 정차역 할인 단계 수 (0.2% × 1~5)
  const TRIP_SEAT_DK = 9;                    // 입석·자유석은 정차역 변형보다 뒤에 보도록 주는 가중치
  //  **A 는 거리가 완전히 같을 때만 준다** (2026-12-14 사용자 규칙: "난 그냥 오차가 없었음 좋겠어").
  //   종전에는 2% 까지 봐 줬다. 그 폭은 '옆 역' 을 품으려고 둔 것인데(동대구–서울 286.7 vs 서대구–서울 293.1 = 2.2%),
  //   실제로는 1.9% 짜리는 A 가 되고 2.2% 짜리는 안 되는 어정쩡한 선이었다. 외부 공시에서 A 는 '하나로 설명된다' 는
  //   뜻이라 '거의 같다' 가 섞이면 안 된다. 0 으로 두면 후보들의 거리가 **딱 같을 때만** A 다.
  //   넓히는 쪽도 재 봤다 — 3% 는 A +148, 5% 는 A +742, 무제한은 A +919. 어느 쪽이든 **총 배출량은 507.4t 그대로**였다.
  //   이 값은 거리를 고르는 데 쓰이지 않고 이름표만 정하기 때문이다. 그래서 늘리는 쪽을 버리고 0 으로 좁혔다.
  const TRIP_A_KM_TOL = 0;                   // A 로 볼 때 다른 설명과의 거리 차이 허용 폭 (0 = 완전히 같아야 함)
  const TRIP_DK_MAX = 2 * (TRIP_SEAT_DK + TRIP_STOP_STEPS);   // 폭은 그대로 — 왕복에서 한 편만 입석·자유석인 조합이 이 안에 들어와야 한다 (두 편 모두 할인 좌석인 왕복은 classifyRail 에서 후보로 만들지 않음)
  const TRIP_RT_KM = 573.4;                  // 대구↔서울 왕복 (km) — 운임 역산 상한의 하루치 기준
  const TRIP_KM_CAP = 573.4 * 1.5;           // 운임 역산 상한 (km) — 장소를 아예 모를 때
  // 강릉선 역 — 서울역 기점 영업거리(km). 국토교통부고시 제2017-428호 철도거리표(위키백과 '강릉선 KTX' 역 목록에서 옮김) ·
  //  코레일 운영노선 '원주~강릉 120.7km'(2026-09-01 기준)와 대조함. 기준표(@trip-ref)의 거리표에는 강릉선 역이 없어 여기에 둠
  const TRIP_GANG_KM = { 강릉: 223.2, 진부: 182.9, 평창: 166.6, 둔내: 146.6, 횡성: 126.0 };
  // 수서(SRT) 역간 영업거리 — (주)에스알 '경부선 영업거리' (공공데이터포털 식별자 15040194, 2021년 1분기 기준).
  //  기준표(@trip-ref)의 거리표는 한국철도공사 자료라 수서가 없어 2026-11-30 까지 '서울까지 거리 − 17.5km' 로 추정했다.
  //  공식 표를 받아 대조하니 거리표에 있는 7개 역(천안아산·오송·대전·김천구미·동대구·울산·부산)이 소수점까지 전부 같았다.
  //  즉 거리가 틀린 게 아니라 '추정' 표시 때문에 A 조건 ④(공식 거리)에서 탈락하던 것이다 — docs/decisions/053
  //  '신경주' 는 2021년에 **경주역으로 이름이 바뀌었다** — SR 표는 옛 이름, 코레일 거리표·운임표는 새 이름을 쓴다.
  //   이름이 어긋나 경주–수서가 추정으로 떨어지고 있었다(2026-12-02). 추정값(서울–경주 335.7 − 17.5 = 318.2)이
  //   공식값과 소수점까지 같아 숫자는 처음부터 맞았다 — 053·058 과 같은 상황이다. 두 이름 모두 등록한다.
  const TRIP_SUSEO_KM = { 동탄: 32.4, 지제: 53.4, 천안아산: 78.5, 오송: 107.2, 대전: 142.3,
    김천구미: 216.1, 동대구: 269.2, 신경주: 318.2, 경주: 318.2, 울산: 348.2, 부산: 399.9 };
  //  **공식 거리표에 없던 네 쌍** — 사용자 승차권이 이 역들을 보여 줘서 넣었다 (2026-12-13 · docs/decisions/081).
  //   전부 한국철도공사 '철도운행거리 2024-09-01' 의 수치를 경로대로 이어 붙인 값이다.
  //     청량리–안동  219.4  = 14-중앙 시트 청량리 행의 안동 칸 그대로
  //     서울–행신     14.9  = 7-경의 시트 서울 행의 행신 칸 그대로
  //     서울–서대전  160.8  = 오송–서울 124.7 + 오송–대전조차장 30.4(1-경부KTX) + 대전조차장–서대전 5.7(10-호남)
  //     동대구–동탄  236.8  = SR 공식 수서–동대구 269.2 − 수서–동탄 32.4 (같은 수서평택고속선 위라 차가 역간거리다)
  //   용산 쪽은 경부선 서울–용산 3.2 를 빼고 더한다(동대구–서울 286.7 − 동대구–용산 283.5 로 확인된 값).
  const TRIP_EXTRA_KM = [['청량리', '안동', 219.4], ['서울', '행신', 14.9], ['서울', '서대전', 160.8],
    ['용산', '서대전', 157.6], ['동대구', '동탄', 236.8], ['수서', '동탄', 32.4]];
  // 서대구는 KTX 운행거리 시트에 없다. 거리는 같은 엑셀(한국철도공사 '철도운행거리 2024-09-01')의
  //  공식 수치를 **경로대로 이어 붙여** 구한다 — 서대구 정차 열차는 고속선을 직통하지 않고 연결선으로 우회한다.
  //  근거: docs/decisions/060-서대구-연결선-우회거리.md
  //    1-경부KTX운행거리(경부고속선): 서울–대구북연결선 278.9 · 대구북연결선–대구 4.6 · –동대구 7.8
  //       (278.9+4.6 = 283.5 = 서울–대구 ✓ · 278.9+7.8 = 286.7 = 서울–동대구 ✓ 시트 자체 검산)
  //    3-연결선 · 1-경부KTX운행거리(블록2): 대구북연결선 북단–남단 = 3.5
  //    1-경부KTX운행거리(블록2): 남단–지천 5.1 · 남단–대구 14.9 · 지천–대구 9.8
  //    5-경부(2): 서대구–대구 4.2 · 서대구–동대구 7.4 · 대구–동대구 3.2
  //  남단–서대구 = 14.9 − 4.2 = 10.7 = 5.1 + (9.8 − 4.2)   ← 두 경로가 같은 값
  //  북쪽 역에서 서대구까지 = (그 역–동대구 고속선 거리) − 7.8 + 3.5 + 10.7 = **동대구 거리 + 6.4**
  //    서울 : 286.7 + 6.4 = 293.1   ·   수서 : 269.2 + 6.4 = 275.6
  //  수원 — 거리표(@trip-ref)에 없다. 승차권 표본에서 **수원 승하차가 실재**하는 것이 확인돼(docs/decisions/061·062)
  //   같은 엑셀(한국철도공사 '철도운행거리 2024-09-01')의 4-경부(1) 시트에서 가져왔다.
  //     블록A(서울-수원): 서울–수원 41.5  ·  블록B(서울-수원-대전): 수원–대전 124.8
  //     검산 41.5 + 124.8 = 166.3 = 서울–대전(경부선 일반선) ✓ 시트 자체 검산
  //   수원 경유 KTX 는 경부선 일반선으로 대전까지 가서 고속선에 붙으므로
  //     수원–동대구 = 수원–대전 124.8 + 대전–동대구(고속선) 126.9 = 251.7
  //     (대전–동대구 = 서울–동대구 286.7 − 서울–대전 159.8)
  //   운임 교차검증: 동대구–영등포 34,200 ÷ 277.6km = 123.2원/km → 251.7km 는 31,009원.
  //     승차권은 31,300원 — 0.9% 차이로 맞는다(같은 2025년판·같은 열차 종류).
  const TRIP_SUWON_KM = { 서울: 41.5, 영등포: 32.4, 대전: 124.8, 동대구: 251.7 };
  const TRIP_SEODAEGU_UP = 6.4;      // 북쪽 역: 동대구까지 거리에 더한다 (연결선 우회)
  //  남쪽 역에서 서대구까지는 우회가 없다 — 열차는 동대구·대구를 지나 서대구에 선다
  const TRIP_SEODAEGU_DN = 7.4;      // 남쪽 역: 동대구까지 거리에 더한다 (서대구–동대구 역간거리)
  //  일반선(KTX 가 안 가는 노선) 기준 운임 — 사용자가 승차권으로 확인한 값(2026-12-09 장소_질의.xlsx).
  //   그 역의 운임만 '확인'이고 같은 노선 다른 역은 거리에 비례해 추정한다(강릉선과 같은 방식).
  //   대표역을 남춘천·홍성으로 둔 근거: 확인된 승차권이 강원스마트쉼센터(도청사)=남춘천↔용산 9,600,
  //   충남스마트쉼센터(충남도청)=홍성↔아산 4,800 이었다
  const TRIP_LINE_REF = {
    경춘선: { stn: '남춘천', fare: 9600, alt: [9100], note: 'ITX-청춘 남춘천↔용산 9,600(자유석 9,100)' },
    장항선: { stn: '홍성', fare: 4800, alt: [], note: '새마을 홍성↔아산 4,800' },
  };
  const TRIP_GANG_FARE = 27600;              // 서울–강릉 KTX 일반실 편도 — 편도·왕복을 가르는 데만 씀(역별 운임은 거리에 비례한다고 봄)
  const TRIP_STN_CITY = { 서울: '서울', 용산: '서울', 광명: '서울', 수서: '서울', 영등포: '서울', 동대구: '대구', 서대구: '대구', 오송: '세종' };
  // 같은 도시의 '부역' — 금액이 여러 역과 맞을 때는 대표역(서울·동대구)을 먼저 본다
  //  (2026-11-17 사용자 확인: 서울→서울 41,300 은 광명 좌석이 아니라 서울역 자유석이다. 직원들은 서울역을 쓴다)
  const TRIP_SUB_STN = ['광명', '영등포', '용산', '서대구', '수원'];
  //  **방문처 권역으로 서울권 역을 고른다** — 2026-12-08 사용자 지시.
  //   같은 금액이 수서역(269.2km)과 서울역(286.7km) 둘로 읽히는 행(37,000원 계열)을 가리는 데 쓴다.
  //   확정(A) 행으로 먼저 검증했다: **강남권 방문처는 수서 58%(951/1,626) · 도심권은 수서 10%(454/4,534)**.
  //   도심권은 신호가 세지만 강남권은 58% 로 반반에 가깝다 — 그래도 사용자 지시에 따라 둘 다 쓴다.
  //   **확률에 기댄 판정이므로 근거 문구에 '방문처 기준' 을 남겨 나중에 가려낼 수 있게 한다.** docs/decisions/069
  const TRIP_AREA_SUSEO = /강남|서초|송파|강동|역삼|삼성동|대치|도곡|양재|수서|문정|가락|잠실|코엑스|성남|판교|분당|정자|수지|용인|과천|위례|브랜드콘텐츠|딥로딩/;
  const TRIP_AREA_SEOUL = /광화문|중구|종로|용산|마포|여의도|서대문|남대문|을지로|충무로|명동|시청|정동|회현|서울역|공덕|아현|순화|프레스센터|무교/;
  //  자주 적히는 건물 이름 — 권역 글자가 안 적힌 방문처를 가른다. 공개된 공공시설만 넣는다.
  //   `서울사무소`·`서울청사`·`NIA청사`: 기관 서울사무소 — **광화문**이다(2026-12-09 사용자 확인: "무조건 서울역").
  //   `정부서울청사`도 광화문이라 같은 글자로 걸린다. `정부세종청사`는 '서울청사' 가 아니므로 안 걸린다.
  const TRIP_BLDG_SEOUL = /서울사무소|서울청사|NIA\s*청사|국방부|국회|[kK]-?DATA|[kK]-?data|데이터산업진흥원|버텍스코리아|PCN컨소시엄|운영사업장|대한체육회관|KCC\s*IT\s*타워|바비엥|미드시티|에티버스|[Hh][Jj][Bb][Cc]|HJ\s*비즈니스센터|웨슬리퀘스트|스페이스에이드/;         // 광화문 · 용산 · 여의도
  const TRIP_BLDG_SUSEO = /엘타워|과학기술회관|무역센터|세텍|SETEC/;            // 양재 · 역삼 · 삼성동
  const tripVisitArea = t => {
    const x = String(t ?? '');
    const g = TRIP_AREA_SUSEO.test(x) || TRIP_BLDG_SUSEO.test(x), d = TRIP_AREA_SEOUL.test(x) || TRIP_BLDG_SEOUL.test(x);
    return g && !d ? '수서' : d && !g ? '서울역' : '';
  };
  const TRIP_HOME_RE = /자택|사택|관사|^집$|집$/;   // 거주지를 뜻하는 장소 표기 — 주소(참고용)로 바꿔 푼다 (docs/decisions/068)
  const TRIP_HOME = '대구';                  // 본원이 있는 도시 — '서울→서울'처럼 같은 도시로 적힌 행(선이동 관행)은 이 도시와의 구간으로 본다
  const TRIP_NORTH = ['서울', '용산', '광명', '천안아산', '오송', '대전', '김천구미', '영등포'];   // 서대구 기준 북쪽 역
  // 표준 지점(도시) — AI 분류 함수도 이 목록 안에서만 고름
  const TRIP_POINTS = ['대구', '서울', '세종', '대전', '부산', '천안아산', '김천구미', '경주', '울산', '포항', '광주송정', '나주', '익산', '전주',
    '목포', '여수EXPO', '순천', '진주', '창원', '밀양', '공주', '정읍', '강릉선', '춘천권', '홍성권', '제주',
    //  2026-12-13 — 운임표에 운임·거리가 모두 있어 확정(A)까지 갈 수 있는데
    //   글자로는 읽히지 않던 역. 동탄은 사용자가 준 승차권(동대구-동탄 236.8km)으로 확인됐다.
    '동탄', '계룡', '논산', '김제', '기타'];
  // 글자가 우연히 겹치는 함정을 피함: '해운대구'의 대구 · '연수원'의 수원 · '경기장'의 경기 · 다른 도시의 혁신도시·중구 · 세종대(서울) · 정부서울/대전/과천청사 · 경기 광주
  // 2026-11-18 추가: 경산(→대구, 인수인계 기준) · 수도권 시·지명 · 세종·대전·김천 소재 기관 · 자료에 반복해 나오는 오타(사울·서욻·새종·댜구 등)
  const TRIP_PAT = [
    ['대구', /(?<!해운)대구|본원|신서|경산|경북대학교|댜구|데구|동데구|때구|대국|댁구|댇구|동댁|^동대$|^동대수$|동대궁겨|엑스코|EXCO|^(?!.*(서울|무교|사무소|글로벌센터|제주)).*NIA|^(?!.*(김천|나주|충북|진천|음성|전북|전주|완주|원주|진주|경남|울산|부산|제주)).*혁신도시/],
    ['서울', /서울|광화문|용산|국회|프레스센터|가산|의정부|부천|파주|김포|군포|남양주|하남|의왕|안산|시흥|평촌|킨텍스|행신|을지로|충무로|남대문|공덕|삼성동|삼성역|가락동|국방부|KISA\s*안전교육센터|국립국악원|대한체육회|포스트타워|은행회관|누리꿈스퀘어|과학기술회관|생산성본부|삼일회계|대한상공회의소|숙대|숙명여|중앙대|사울|서욻|사을|서룰|서율|국토지리정보원|LW컨벤션|한전아트센터|DMC|여의도|강남|마포|종로|코엑스|상암|판교|성남|분당|수서|과천|양재|무교|서초|송파|영등포|잠실|명동|광명|(?<!연)수원|인천|경기(?!장)|고양|일산|안양|용인|과기정통부서울|^(?!.*(세종|오송|대전|과천)).*(정통부|과기부|과학기술정보통신부)|[kK]-?DATA|[kK]-?data|데이터산업진흥원|디플정|버텍스코리아|순화빌딩|PCN컨소시엄|운영사업장|KCC\s*IT\s*타워|바비엥|미드시티|에티버스|[Hh][Jj][Bb][Cc]|HJ\s*비즈니스센터|선도소프트|웨슬리퀘스트|클로잇|[Kk][Tt]컨소시엄|브랜드콘텐츠|딥로딩|스페이스에이드|[Tt]3[Qq]|삼성SDS|글로벌지식협력단지|KLID|한국지역정보개발원|KOTRA|대한무역투자진흥공사|한국산업기술진흥원|한국임업진흥원|우체국금융개발원|재정정보원|KAIT|동북아역사재단|여성인권진흥원|경찰청\s*인권보호센터|방송통신위원회|한국능률협회|국가AI전략위원회|AI위원회|DPG\s*위원회|DPG위원회|DPG통합테스트베드|디지털플랫폼정부위원회|아모레퍼시픽|SKT타워|SKB\s*남산|남산\s*사옥|남산빌딩|동아일보|커뮤니케이션북스|네이버클라우드|COEX|에스플렉스|오픈스퀘어D|교보빌딩|도렴빌딩|하나로\s*빌딩|종각|재능빌딩|육군회관|웨스틴\s*조선|스위스\s*그랜드|삼정호텔|고속버스터미널|마곡|부평|성북구|스페이스쉐어|상연재|세종대(?!전)|세종문화|세종호텔|^(?!.*(대구|대전|부산|울산|광주)).*중구/],
    ['세종', /세종(?!대(?!전)|문화|호텔)|오송|행정안전부|식품의약품안전처|식약처|우정사업본부|국토부|국토교통부|오창|충북스마트쉼센터|식품안전관리인증원|새종|기재부|^(?!.*(서울|무교|광화문)).*(과기부|정통부|과학기술정보통신부)|행안부|청주|기획재정부|조치원|^(?!.*(서울|대전|과천)).*정부청사/],
    ['대전', /대전|유성|대덕|소상공인시장진흥공단|한국철도공사|국가정보자원관리원|한국화학연구원|유클리드소프트|^(?!.*서울).*ETRI|한밭/], ['부산', /(?<!양산)부산|해운대|벡스코|일주지앤에스/], ['천안아산', /천안|아산(?!병원|정책|나눔|재단)/], ['김천구미', /김천|구미|한국도로공사/],
    ['경주', /경주/], ['울산', /울산|울주/], ['포항', /포항|경북스마트쉼센터|경북센터/], ['광주송정', /^(?!.*경기).*광주|나주(?=$)/], ['나주', /나주|빛가람/], ['익산', /익산/],
    ['전주', /전주|완주|^(?!.*(정읍|익산|군산|무주|남원|김제|고창|부안)).*전북/], ['목포', /목포|무안/], ['여수EXPO', /여수|전남스마트쉼센터/], ['순천', /순천/], ['진주', /진주/],
    ['창원', /창원|마산|진해|경남스마트쉼센터/], ['밀양', /밀양/], ['공주', /공주/], ['정읍', /정읍/], ['강릉선', /강릉|평창|진부|횡성|둔내/],
    //  2026-12-11 — KTX 가 안 가는 노선(경춘선·장항선). 넣기 전에는 어느 도시로도 안 잡혀 교통비가
    //   엉뚱한 KTX 구간으로 설명됐다('춘천→서울 19,200원' → 'KTX 용산→천안아산 편도 특실').
    //   '예산'(돈)·'청소'·'신성' 처럼 다른 뜻으로 읽힐 역 이름은 일부러 뺐다
    //  '동탄' 이라고 적힌 것만 동탄으로 읽는다. 동탄역은 화성시에 있지만 **'화성' 만으로는 동탄이 아니다** —
    //   화성이라 적힌 행 중 승차권으로 확인된 넷(L29·L31·L40·L46)은 전부 **수원**이었다. 2026-12-13 에
    //   `^(?!.*(안산|시흥|수원)).*화성시?$` 로 넓게 읽어 봤더니 그 라벨들의 열쇠(도시 모음)에 '동탄' 이
    //   끼어 L40(31,300 수원→동대구 251.7km)이 A 에서 D 로 떨어졌다. 추정 A 둘을 얻자고 확인된 A 를 잃는 셈이라 되돌렸다.
    ['동탄', /동탄/],
    ['춘천권', /춘천|가평|청평|강촌|김유정|굴봉산|백양리|대성리|강원스마트쉼센터|강원도청|강원특별자치도(?!.*(?:강릉|평창|진부|횡성|둔내|[가-힣]{2}[시군]))/],
    ['홍성권', /홍성|홍북|보령|광천역|삽교|충남스마트쉼센터|충남도청/], ['제주', /제주|서귀포|^(?!.*서울).*글로벌센터/]
  ];
  //  **전국 철도역 사전으로 장소를 읽는다** — 2026-12-13 사용자 요청.
  //   TRIP_PAT 은 NIA 가 가는 곳만 담은 키워드 목록이라 새 장소가 생길 때마다 손으로 늘려야 했다.
  //   window.TRIP_STATIONS(국가철도공단 철도역 정보, tools/build_trip_stations.py 가 생성)에서
  //   역 이름 → 권역 표를 만들어 **키워드로 못 읽은 글자에만** 쓴다. 기존 규칙을 덮지 않는다.
  //
  //   **느슨하게 맞추면 안 된다.** 글자 어디든 걸리게 했더니 바로 이렇게 나왔다 —
  //     '중앙교육연수원 배움관' → 수원역 (연'수원')
  //     '원주 인터불고, KT 연수원' → 수원역 (원주인데)
  //     '양산부산대병원' → 부산역 (양산이다)
  //     '지평 그랜드센트럴 26층' → 지평역 (그랜드센트럴은 서울 중구)
  //   그래서 **둘 중 하나일 때만** 역으로 읽는다:
  //     ① '○○역' 처럼 '역' 이 붙어 있다      ② 칸 값이 그 이름 하나뿐이다(시·도 접두어는 떼고 본다)
  //   거리·운임이 역마다 다르므로(동대구 286.7 · 수서 269.2), 어림짐작으로 역을 고르면
  //   거리가 통째로 틀린다. 확실할 때만 읽고 나머지는 못 읽은 채로 둔다.
  const TRIP_SIDO = /^(서울(특별시)?|경기(도)?|강원(도|특별자치도)?|충(청)?(남|북)(도)?|전(라)?(남|북)(도|특별자치도)?|경(상)?(남|북)(도)?|대구|부산|인천|광주|대전|울산|세종(특별자치시)?|제주(특별자치도)?)\s*/;
  const TRIP_STN_AREA = (() => {
    const m = Object.create(null);
    for (const r of (typeof window !== 'undefined' && window.TRIP_STATIONS) || []) {
      if (r && r[0] && r[2]) m[r[0]] = r[2];
    }
    return m;
  })();
  //  글자에서 역을 읽는다 — 못 읽으면 빈 문자열
  function tripStationArea(text) {
    const t = String(text ?? '').trim();
    if (!t) return '';
    //  ① '○○역' 이 글자 안에 있다 (가장 긴 이름부터 — '서대전역' 이 '대전역' 보다 먼저)
    const names = Object.keys(TRIP_STN_AREA).sort((a, b) => b.length - a.length);
    for (const n of names) if (t.includes(n + '역')) return TRIP_STN_AREA[n];
    //  ② 칸 값이 그 이름 하나뿐이다 — 시·도 접두어와 시·군·구 접미어만 떼고 본다
    const bare = t.replace(TRIP_SIDO, '').replace(/\s*(시|군|구)$/, '').trim();
    if (bare && TRIP_STN_AREA[bare]) return TRIP_STN_AREA[bare];
    return '';
  }
  const tripR1 = x => Math.round(x * 10) / 10;
  const tripCity = s => TRIP_STN_CITY[s] || s;
  const tripPairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
  // 장소명 → 표준 지점 목록 · 사전(placeMap: AI·사람 확정)에 있으면 그 값, 없으면 내장 키워드 규칙
  function tripCities(text, placeMap) {
    const t = String(text ?? '').trim();
    if (!t) return [];
    const e = placeMap && placeMap[t];
    if (Array.isArray(e)) return e;   // 옛 형식(배열)은 확정으로 본다 — 하위호환
    // 2026-11-20 사용자 결정: 장소를 안다는 것은 확신 high 일 때뿐. low·unknown 은 미확정 → 빈 목록(source 는 보지 않음)
    if (e && typeof e === 'object') return e.confidence === 'high' && Array.isArray(e.points) ? e.points : [];
    const byPat = TRIP_PAT.filter(([, re]) => re.test(t)).map(([c]) => c);
    if (byPat.length) return byPat;          // 키워드 규칙이 먼저다 — 역 사전이 덮지 않는다
    const byStn = tripStationArea(t);        // 못 읽었을 때만 전국 역 사전을 본다
    if (byStn) return [byStn];
    const byTypo = tripTypoArea(t);          // 그래도 못 읽으면 오타인지 자모로 재 본다
    return byTypo ? [byTypo] : [];
  }
  //  **오타 교정 — 목록 없이 한글 자모로 잰다** (2026-12-14).
  //   종전에는 오타를 키워드 표에 하나씩 적었다(댜구·사울·새종…). 그 방식은 적어 둔 것만 읽혀서
  //   계속 빠뜨린다 — 손으로 찾은 것은 '대수'·'셔울' 둘뿐이었는데 실제로는 11가지였다.
  //   '대수' 와 '대구' 는 글자로는 전혀 다르지만 자모로 풀면 초성 하나(ㅅ↔ㄱ) 차이다.
  //     대수 → ㄷㅐ  ㅅㅜ        대구 → ㄷㅐ  ㄱㅜ
  //   AI 를 부르지 않는다 — 계산이라 누가 돌려도 같은 답이 나오고 테스트로 고정된다(docs/decisions/050).
  const TRIP_CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
  const TRIP_JUNG = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
  const TRIP_JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
  function tripJamo(s) {
    const out = [];
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      if (c >= 0xAC00 && c <= 0xD7A3) {
        const k = c - 0xAC00;
        out.push(TRIP_CHO[Math.floor(k / 588)], TRIP_JUNG[Math.floor((k % 588) / 28)], TRIP_JONG[k % 28]);
      } else out.push(ch);
    }
    return out;
  }
  //  편집거리 — 1 을 넘으면 더 세지 않고 멈춘다
  function tripEdit1(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++)
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (Math.min(...cur) > 1) return 2;
      prev = cur;
    }
    return prev[b.length];
  }
  //  **고칠 대상은 권역 이름뿐이다.** 역 이름 145개를 전부 대상으로 삼아 봤더니 오탐이 났다 —
  //   '양산'(경남)→용산 · '사천'(경남)→서천 · '강원'→창원. 전부 오타가 아니라 실재하는 지명이다.
  //   권역 이름으로 좁히면 셋 다 사라진다: 용산·서천은 역 이름이고 권역 이름이 아니기 때문이다.
  //  **손대지 않을 이름** — 역 이름 · 역 주소의 시·군·구 · 광역시·도. 실재하는 지명을 오타로 보지 않기 위한 것이다.
  const TRIP_SIDO_NAMES = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원',
    '충북', '충남', '전북', '전남', '경북', '경남', '제주', '충청북', '충청남', '전라북', '전라남', '경상북', '경상남'];
  const TRIP_TYPO = (() => {
    const stations = (typeof window !== 'undefined' && window.TRIP_STATIONS) || [];
    const guard = new Set(TRIP_SIDO_NAMES);
    for (const r of stations) {
      if (r && r[0]) guard.add(r[0]);
      for (const w of String((r && r[1]) || '').split(/\s+/))
        if (/(시|군|구)$/.test(w) && w.length > 2) guard.add(w.slice(0, -1));
    }
    const area = TRIP_POINTS.filter(p => p !== '기타');
    return { guard, area, ja: new Map(area.map(n => [n, tripJamo(n)])) };
  })();
  function tripTypoArea(text) {
    //  칸 값 전체가 그 이름일 때만 본다 — 문장 속 글자를 고치면 엉뚱한 곳이 걸린다
    const bare = String(text ?? '').trim().replace(TRIP_SIDO, '').replace(/\s*(시|군|구)$/, '').trim();
    if (bare.length < 2 || TRIP_TYPO.guard.has(bare) || TRIP_TYPO.area.includes(bare)) return '';
    const jt = tripJamo(bare);
    const hit = TRIP_TYPO.area.filter(n => n.length === bare.length && tripEdit1(jt, TRIP_TYPO.ja.get(n)) === 1);
    return hit.length === 1 ? hit[0] : '';   // 후보가 둘 이상이면 고르지 않는다
  }
  //  FARE(코레일 KTX 운임표, 기간별)가 있으면: 2026-08-31 까지는 [옛 기준표 + 2025년판], 2026-09-01 부터는 [2026년판]만 씀(통합 뒤 SRT 운임표·옛 판정기준은 쓰지 않음)
  function tripBuildRef(REF, FARE) {
    const DT = new Map([...REF.dist, ...TRIP_EXTRA_KM].map(([a, b, km]) => [tripPairKey(a, b), km]));
    const official = (a, b) => DT.get(tripPairKey(a, b));
    // 역간 거리: 공식 거리표 → 수서는 SR 공식표(TRIP_SUSEO_KM) → 서대구는 참고값으로 추정
    const dist = (a, b) => {
      if (a === b) return null;
      const d = official(a, b);
      if (d != null) return { km: d, q: '공식' };
      if (a === '수원' || b === '수원') {
        const o = a === '수원' ? b : a;
        if (TRIP_SUWON_KM[o]) return { km: TRIP_SUWON_KM[o], q: '공식' };
        return null;
      }
      if (a === '수서' || b === '수서') {
        const o = a === '수서' ? b : a;
        if (TRIP_SUSEO_KM[o]) return { km: TRIP_SUSEO_KM[o], q: '공식' };   // SR 공식 영업거리 (2026-11-30)
        //  서대구–수서: SR 공식 수서–동대구 269.2 에 연결선 우회분 +6.4 를 더한다 → 275.6 (docs/decisions/060).
        //   우회분은 전부 코레일 공식 수치이고 수서 열차와 서울 열차가 대구북연결선 이후 **같은 선로**를 쓴다
        if (o === '서대구') return { km: tripR1(TRIP_SUSEO_KM.동대구 + TRIP_SEODAEGU_UP), q: '공식' };
        //  그 밖에 공식표에 없는 역은 참고값으로 추정 (수서–서울 17.5km 를 뺀 값)
        const v = official(o, '서울') != null ? official(o, '서울') - 17.5 : null;
        if (v && v > 0) return { km: tripR1(v), q: '추정' };
      }
      if (a === '서대구' || b === '서대구') {
        //  서대구는 KTX 운행거리 시트에 없지만 **공식 수치로 계산된다** (2026-12-01 사용자가 원본 엑셀 제공):
        //   한국철도공사 '철도운행거리 2024-09-01' — 1-경부KTX운행거리: 서울–대구 283.5 · 서울–동대구 286.7 ·
        //   5-경부(2) 역간거리: 서대구–대구 4.2 · 서대구–동대구 7.4 · 대구–동대구 3.2.
        //   두 시트의 대구–동대구(3.2)가 일치해 서로 검증된다 → 서울–서대구 = 283.5−4.2 = 286.7−7.4 = 279.3km.
        //   남쪽 역은 더한다(서대구–부산 130.7+7.4 = 138.1 = 서울–부산 417.4 − 279.3 ✓).
        //   거리표와 **같은 출처**라 출처가 하나로 유지된다. 종전에는 같은 값을 '추정' 으로 달아 A 조건 ④에서 탈락시켰다.
        //   경위: docs/decisions/058-서대구-공식-운행거리.md
        const o = a === '서대구' ? b : a, d0 = official(o, '동대구');
        if (d0 == null) return null;
        return { km: tripR1(d0 + (TRIP_NORTH.includes(o) ? TRIP_SEODAEGU_UP : TRIP_SEODAEGU_DN)), q: '공식' };
      }
      return null;
    };
    //  rows : 코레일 운임표 [역, 역, 일반실, 특실 계] · legacy : 옛 기준표(REF.fares·판정기준)를 함께 쓸지
    const build = (rows, legacy) => {
    const segs = [], have = new Set(), topFare = new Map();
    const bump = (a, b, f) => { const k = tripPairKey(a, b); if (!(topFare.get(k) >= f)) topFare.set(k, f); };
    (rows || []).forEach(([a, b, fare]) => bump(a, b, fare));
    if (legacy) REF.fares.forEach(f => bump(f.a, f.b, f.fare));
    //  special : 숫자 = 운임표의 특실 금액 · true = 일반실 × 1.4 산식(운임표에 없는 옛 기준표 행) · false = 특실 없음
    //  vary : 같은 구간·좌석이라도 금액이 조금씩 다름 — 운임표의 금액에서 파생시켜 함께 둠
    //    정차역 수: 중간 정차역 4개부터 1개당 0.2% 할인 → 0.2~1.0%. 일반실·특실 모두 깎인다(2026-11-17 사용자 확인)
    //      통합 뒤 KTX·SRT 의 공식 산정 방식이고, 통합 전 KTX 금액도 같은 폭(±100원)으로 흩어져 있어 모든 기간에 적용한다
    //    'nonstop' (통합 전 KTX) 도중 정차역 2개 이하 열차 0.6% 할증 (2025년판 운임표 주석)
    //    좌석 종류: 입석 = 일반실 좌석운임의 15% 할인 · 자유석 = 5% 할인 (코레일 운임 안내) — 정차역 변형에도 각각 붙음
    //    dk = 운임표 금액에서 몇 단계 파생된 것인지(0 = 표 그대로). 후보가 여럿이면 dk 가 작은 것을 먼저 본다
    const add = (a, b, fare, train, special, vary) => {
      //  2026-12-01: 'SRT 는 서대구에 서지 않는다' 고 보아 이 조합을 걸러냈으나 **그 판단이 틀렸다**.
      //   SRT 는 2022-03-31 부터 서대구에 하루 10회 정차한다(경부고속선 → 신동 부근 대구북연결선 → 경부선 → 서대구 → 동대구).
      //   SR 공식 거리표에 서대구가 없는 것은 서대구가 고속선 '본선' 역이 아니기 때문이고, 정차하지 않는다는 뜻이 아니었다.
      //   되돌린 경위와 두 번째 근거(운임 일치)가 왜 증거가 못 되는지: docs/decisions/059-SRT-서대구-정차-정정.md
      const d = dist(a, b), base = { a, b, train, km: d?.km ?? null, q: d?.q ?? null, main: !TRIP_SUB_STN.includes(a) && !TRIP_SUB_STN.includes(b) };
      //  그 역쌍의 대표 운임(가장 높은 일반실 운임)보다 10% 이상 싼 행에서는 입석·자유석을 파생시키지 않는다
      //  (예: 동대구–서울 34,500 은 수원 경유 완행 KTX 운임 — 여기서 입석 29,200 까지 만들면 우연히 맞는 금액이 늘어난다)
      const seatOK = fare >= 0.9 * (topFare.get(tripPairKey(a, b)) || fare);
      //  100원 단위 처리 — 코레일 여객운송약관 제8조①: 기준운임을 할인하는 등으로 생기는 100원 미만은 50원까지 버리고 50원 초과는 100원
      //   (39,000 × 0.994 = 38,766 → 38,800 · 43,500 × 1.006 = 43,761 → 43,800 · 43,500 × 0.95 = 41,325 → 41,300)
      const r100 = v => { const x = Math.round(v * 1000) / 1000, q = Math.floor(x / 100 + 1e-9); return (x - q * 100 > 50 + 1e-9 ? q + 1 : q) * 100; };
      //  정차역 수에 따른 변형 — SR 할인제도 '정차역 당 운임 0.2% 할인'(SRT · 통합 뒤 KTX), 통합 전 KTX 는 무정차 0.6% 할증
      const genStops = f0 => {
        const arr = [[f0, 0, '']];
        if (vary === 'stops') for (let k = 1; k <= TRIP_STOP_STEPS; k++) arr.push([r100(f0 * (1 - 0.002 * k)), k, ` 정차역 할인 ${(0.2 * k).toFixed(1)}%`]);
        if (vary === 'nonstop') arr.push([r100(f0 * 1.006), 1, ' 무정차 할증 0.6%']);   // 2025년판 주석: 도중 정차역 2개 이하 열차는 운임·요금의 0.6% 할증
        return arr;
      };
      //  s14: 이 금액이 '일반실 × 1.4' 산식에서 나왔는가(2026-11-21). 산식은 코레일 공식 특실 운임표와 대조되지 않은 가정이라 A 가 될 수 없다 — 운임표에 적힌 특실 금액은 가정이 아니다.
      //   cls 만으로는 못 가른다: 운임표에 특실이 있는 구간도 plain × 1.4 를 같은 '특실' 로 넣는다.
      const mk = (cls, s14 = false, seen = new Set()) => { return (v, dk, note, seat = '') => { if (!(v > 0) || seen.has(v)) return; seen.add(v); segs.push({ ...base, fare: v, cls, dk, note, seat, s14 }); }; };
      const plain = genStops(fare), putG = mk('일반');
      plain.forEach(([v, dk, note]) => putG(v, dk, note));
      //  입석·자유석은 운임표 금액(정차역 변형 전)에서만 파생시킨다 — 변형까지 겹쳐 쓰면 우연히 맞는 금액이 너무 늘어난다
      //  **15% 할인 금액은 입석만이 아니다** (2026-12-02 사용자가 확인): 코레일 'KTX 365' 할인상품도
      //   최대 15% 할인(2일 전까지 구매)이라 금액이 입석과 똑같이 나온다. 승차권 표본에서 37,000원 행이
      //   입석이 아니라 **365 할인 좌석**이었다(43,500 × 0.85 = 36,975 → 37,000).
      //   좌석 종류는 거리를 바꾸지 않으므로 배출량에는 영향이 없다 — 그래서 **근거 문구만** 정직하게 고친다.
      //   경위: docs/decisions/064-365-할인.md
      //  **할인율은 5·10·15·30% 네 가지다** — 2026-12-02 승차권 2차 표본 30장에서 확인했다(docs/decisions/065).
      //    5%  자유석(코레일 안내) · **전환 할인**(#5: 43,500 × 0.95 = 41,325 → 41,300)
      //    10% **365 할인의 하단**(#30: 43,500 × 0.90 = 39,150 → 39,100). 365 는 '최대 15%' 라 10% 도 있다
      //    15% 입석(코레일 안내) · 365 할인 상단(#7)
      //    30% **P22 할인**(#6 43,500 × 0.70 = 30,450 → 30,400 · #8 24,800 × 0.70 = 17,360 → 17,400 · #19)
      //  30%·10% 를 넣는 것이 **A 를 깎지 않는다**(측정: A 를 잃는 행 0 · D 2,983 → 2,299 · A +801행).
      //   할인을 모르면 '왕복 운임의 절반 수준' 판정이 어긋나 **왕복을 편도로 보고 거리가 절반이 된다** —
      //   표본 #6(60,800 = 30,400×2)이 그 예다. 그래서 할인율을 넣는 것은 과소 계상을 바로잡는 일이다.
      //  **50% 는 아직 넣지 않았다** — #17(21,700 = 43,500 × 0.499)에 이름이 적혀 있지 않다. 018 참조
      if (seatOK) {
        putG(r100(fare * 0.85), TRIP_SEAT_DK, ' 15% 할인(입석 또는 365 할인)', '입석');
        putG(r100(fare * 0.95), TRIP_SEAT_DK, ' 5% 할인(자유석 또는 전환 할인)', '자유석');
        putG(r100(fare * 0.90), TRIP_SEAT_DK, ' 10% 할인(365 할인)', '할인');
        putG(r100(fare * 0.70), TRIP_SEAT_DK, ' 30% 할인(P22)', '할인');
        putG(r100(fare * 0.50), TRIP_SEAT_DK, ' 50% 할인', '할인50');
      }
      //  특실 = 운임표의 특실 금액 + 일반실 금액 × 1.4 (특실요금 = 운임의 40%, 100원 단위)
      //   할증·할인이 붙은 일반실에서도 다시 계산한다: 60,800 = 43,400(43,100 + 0.6% 할증) × 1.4
      if (special) {
        const tbl = special !== true, sSeen = new Set(), putS = mk(tbl ? '특실' : '특실(×1.4 산식)', !tbl, sSeen), putF = mk('특실', true, sSeen);   // 운임표 특실은 s14 false, 산식은 true
        if (tbl) genStops(special).forEach(([v, dk, note]) => putS(v, dk, note));
        //  putF 는 putS 와 같은 seen 을 쓴다 — 운임표 특실과 금액이 같으면 기존처럼 운임표 쪽(s14 false)이 남고 산식 쪽은 건너뛴다(후보 집합 불변)
        plain.forEach(([v, dk, note]) => (tbl ? putF : putS)(r100(v * 1.4), dk + (tbl ? 1 : 0), note + (tbl && note ? ' (일반실 × 1.4)' : '')));
      }
    };
    (rows || []).forEach(([a, b, fare, sp]) => { have.add(tripPairKey(a, b) + '|' + fare); add(a, b, fare, 'KTX', sp || false, legacy ? 'nonstop' : 'stops'); });
    if (legacy) {
      REF.fares.filter(f => f.train === 'KTX' && !have.has(tripPairKey(f.a, f.b) + '|' + f.fare)).forEach(f => add(f.a, f.b, f.fare, 'KTX', true));
      //  옛 기준표의 SRT 시트에 섞여 있는 **서울·광명 착발** 행은 통합 전 기간에 쓰지 않는다 — 통합 전 SRT 는
      //   수서에서만 다녔고 서울역·광명역에 들어오지 않았으므로, 그 금액은 통합 전 SRT 승차권이 될 수 없다(구조적 근거).
      //   **서대구는 다르다**: SRT 는 2022-03-31 부터 서대구에 하루 10회 정차하므로 막지 않는다(docs/decisions/059).
      //  2026-12-01 해보고 되돌린 것 — '2026년판 운임표와만 일치하는 SRT 금액은 통합 뒤 금액' 이라는 규칙을 넣어 봤다.
      //   코레일 역끼리인 140건 중 80건이 걸려 A 가 76.6% → 75.7% 로 내려갔다. 그러나 **근거가 반대로 읽힌다**:
      //   통합 후 최저운임 7,500 은 통합 전 SR 의 최저운임이기도 하다 — 2026년판 운임표에 아예 없는 동탄–수서(32.4km)가
      //   기준표에 7,500, 평택지제–수서(53.4km)가 7,700 으로 적혀 있으니 그 7,500 은 2026년판에서 올 수 없다.
      //   즉 통합 운임이 더 싼 SR 수준으로 맞춰진 것이고, 겹치는 금액은 **벤치마크의 결과**이지 통합 뒤 금액의 증거가 아니다.
      //   게다가 그 규칙은 승차권으로 확인된 46,900(= KTX 24,800 + SRT 22,100 · 1,453행 · 설계서 §12)까지 깨뜨렸다.
      REF.fares.filter(f => f.train !== 'KTX' && ![f.a, f.b].some(x => x === '서울' || x === '광명')).forEach(f => add(f.a, f.b, f.fare, f.train, false, 'stops'));
      // 판정기준표의 편도 운임은 '두 구간 합' 계산의 재료로도 씀 (예: 80,400 = 43,500 + 36,900)
      [36900, 37000, 37100, 37200, 37300].forEach(f => segs.push({ a: '동대구', b: '수서', fare: f, train: 'SRT', cls: '일반', km: TRIP_SUSEO_KM.동대구, q: '공식', dk: 0, note: '', main: true, seat: '' }));
      //  **수원 운임은 운임표에 하나도 없다**(docs/decisions/062). 승차권으로 확인된 한 건만 넣는다 —
      //   동대구–수원 31,300(2025년판 기간). 할인·특실 파생은 만들지 않는다: 062 의 (나)대로 후보를 늘리면
      //   A 조건 ③(같은 순위 후보가 2% 안에 하나)을 깨 A 가 오히려 내려간다. main:false 라 대표역보다 뒤에 본다
      segs.push({ a: '동대구', b: '수원', fare: 31300, train: 'KTX', cls: '일반', km: TRIP_SUWON_KM.동대구,
        q: '공식', dk: 0, note: ' 승차권 확인(docs/decisions/062)', main: false, seat: '' });
      add('동대구', '서울', 43300, 'KTX(오송 환승)', true, 'nonstop');   // 판정기준표의 오송 환승 운임 — 특실·할증도 같이 만든다
    }
    const one = new Map(), two = new Map(), byCity = new Map(), push = (m, k, v) => { const l = m.get(k); l ? l.push(v) : m.set(k, [v]); };
    segs.forEach(s => {
      if (!s.km) return;
      push(one, s.fare, s);
      push(byCity, tripPairKey(tripCity(s.a), tripCity(s.b)), s);
      s.c1 = tripCity(s.a); s.c2 = tripCity(s.b);
    });
    // 두 구간 합: 같은 도시쌍·같은 좌석끼리. 정차역 변형 때문에 조합이 많아지므로 [합계·거리·좌석]이 같은 것은 가장 단순한 조합(변형이 적고 KTX인 것) 하나만 둠
    byCity.forEach(L0 => {
      if (L0[0].c1 === L0[0].c2) return;
      //  **50% 할인은 왕복 조합에 넣지 않는다**(편도 후보로만 쓴다) — 2026-12-03.
      //   반값은 '두 배 하면 다른 운임' 이라 왕복까지 열면 같은 금액이 편도·왕복 둘로 읽힌다
      //   (24,800 = 동대구–오송 편도 162km 또는 양쪽 50% 왕복 324km → 거리가 2배 차이).
      //   섞인 조합도 생긴다('동대구-영등포 + 서대구-수서 50% 왕복' 같은 것이 깨끗한 P22 왕복을 밀어냈다).
      //   경위: docs/decisions/067
      const L = [...L0].filter(s => s.seat !== '할인50').sort((x, y) => x.dk - y.dk || (x.train !== 'KTX') - (y.train !== 'KTX')), seen = new Set();
      for (let i = 0; i < L.length; i++) for (let j = i; j < L.length; j++) {
        if (L[i].cls !== L[j].cls) continue;
        const sum = L[i].fare + L[j].fare, sig = sum + '|' + tripR1(L[i].km + L[j].km) + '|' + L[i].cls + '|' + (L[i].q === '공식' && L[j].q === '공식');
        if (!seen.has(sig)) { seen.add(sig); push(two, sum, [L[i], L[j]]); }
      }
    });
    //  판정기준표의 거리 품질 보정 — 생성기(build_trip_ref.py)는 SRT 행의 거리를 출처가 없어 전부 '추정' 으로 적었다.
    //   2026-11-30 SR 공식 영업거리표가 들어왔으므로, 그 표에 있는 거리와 같은 값은 '공식' 으로 본다.
    //   생성기도 같이 고쳤으니 기준표를 다시 만들면 이 보정은 아무것도 바꾸지 않는다(그때까지의 다리).
    const suseoKm = new Set(Object.values(TRIP_SUSEO_KM));
    //  옛 기준표의 '동대구/서대구↔수서' 는 한쪽을 서대구로 잡아 531km(= 269.2 + 261.8) 추정으로 두었다.
    //   승차권 30장에서 **서대구는 0장, 수서 21장 · 동대구 30장**이었다(docs/decisions/061) — 서대구가 섞인
    //   조합은 쓰이지 않는다. 73,700(통합 전)·73,800(통합 뒤) 승차권이 둘 다 '동대구↔수서' 였다.
    //   그래서 동대구↔수서 왕복 **538.4km(= 269.2 × 2) 공식**으로 고친다. 거리만 고치는 것이고 등급 사유
    //   '장소 미확인' 은 그대로 남는다 — 라벨이 없는 기간의 행은 여전히 B 다(docs/decisions/063).
    const suseoRt = tripR1(TRIP_SUSEO_KM.동대구 * 2);
    const fixJ = j => j.train === 'SRT' && j.legs === 2 && /서대구/.test(j.label || '') && j.kmQ !== '공식'
      ? { ...j, km: suseoRt, kmQ: '공식', label: '동대구↔수서' } : j;
    const J = new Map(legacy ? REF.judgment.map(j => [j.fare, (x =>
      x.kmQ !== '공식' && x.train === 'SRT' && suseoKm.has(x.km) ? { ...x, kmQ: '공식' } : x)(fixJ(j))]) : []);
    return { one, two, byCity, J, pairs: new Map(), factors: REF.factors, version: REF.version, gang: FARE ? FARE.gangneung : null };
    };
    const ref = build(FARE ? FARE.periods[0].rows : null, true);
    if (FARE) { ref.post = build(FARE.periods[1].rows, false); ref.cutover = FARE.cutover; ref.version = `${REF.version} · 운임표 ${FARE.version}`; ref.post.version = ref.version; }
    return ref;
  }
  // 그 출장에 적용할 기준표 — 출장시작일이 운임 개편일(2026-09-01) 이후면 새 운임표
  const tripRefFor = (ref, row) => ref.post && row && row.date && String(row.date) >= ref.cutover ? ref.post : ref;
  //  row : { origin, via, dest, fare, days }  →  { grade, gradeLabel, legs, km, factor, kg, basis, check? }
  //  왕복 횟수: 대개 1회. 교통비가 왕복 운임(등급 A·B·C)의 정확히 n배(2~5)면 n회 후보 — 출장 일수가 n일 이상일 때만 n회로 산정하고,
  //  일수가 모자라거나 일수를 모르면 일수만큼(모르면 1회)만 산정하고 check 로 표시해 사람이 확인
  //  교통비 칸 읽기 → { fare, note } — note 가 있으면 산정하지 못한 까닭이다.
  //   2026-12-29: '87,000원' 처럼 글자가 섞이면 0원이 되어 '미이동' 으로 조용히 빠졌다. 읽을 수 있는 것은 읽고,
  //   못 읽은 것·빈칸·음수는 실제 0원과 갈라 화면에 알린다 (docs/decisions/095)
  function tripFareOf(v) {
    const t = String(v ?? '').replace(/[\s,원₩￦]/g, '');
    if (!t || t === '-') return { fare: 0, note: '빈칸' };
    const n = Number(t);
    return !Number.isFinite(n) ? { fare: 0, note: '못 읽음' } : { fare: n, note: n < 0 ? '음수' : '' };
  }
  const TRIP_FARE_NOTE = { '빈칸': '교통비가 빈칸', '못 읽음': '교통비를 읽지 못함', '음수': '교통비가 음수' };
  //  **오송에서 갈아타는 구간** (2026-12-29 · docs/decisions/098). 대구에서 전주·광주로 가는 KTX·SRT 는 오송 환승뿐인데
  //   운임표에는 한 번에 가는 구간만 있어 '대구→전주' 가 엉뚱한 서울 왕복으로 설명되고 있었다.
  //   운임은 표의 일반실 금액과 승차권에서 본 금액만 쓴다(할인은 넣지 않는다). 아무 금액이나 넣어도 29~41% 가 맞아 A 는 주지 않는다 — A 는 라벨로만.
  const TRIP_VIA_HUB = [21900, 22100, 22300, 24400, 24800];   // 동대구–오송 162.0km
  const TRIP_VIA = {
    전주: { km: 277.3, fares: [14800, 16600] },                // 162 + 오송–익산 89.8 + 익산–전주 25.5
    광주송정: { km: 344.3, fares: [23500, 25200, 25600, 28200] }   // 162 + 오송–광주송정 182.3
  };
  function tripVia(f, O, D) {
    const cs = [...new Set([...O, ...D])], x = cs.find(c => TRIP_VIA[c]);
    if (cs.length !== 2 || !cs.includes('대구') || !x || O.some(c => D.includes(c))) return null;
    const v = TRIP_VIA[x], won = n => n.toLocaleString('ko-KR'), one = [];
    for (const a of TRIP_VIA_HUB) for (const b of v.fares) one.push([a + b, `${won(a)} + ${won(b)}`]);
    const s = one.find(q => q[0] === f);
    if (s) return { legs: 2, km: v.km, basis: `동대구-오송-${x} 편도 (${s[1]})` };
    for (const p of one) for (const q of one) if (p[0] + q[0] === f) return { legs: 4, km: tripR1(v.km * 2), basis: `동대구-오송-${x} 왕복 (${p[1]} · ${q[1]})` };
    return null;
  }
  //  37,000 은 KTX 동대구–서울 15% 할인(43,500 × 0.85)과 SRT 동대구–수서 정가가 같다. 승차권에서 둘 다 나왔다 → 방문처로 가른다.
  //   36,700 은 승차권에서 SRT 수서 운임으로만 나왔다 → 대구–서울은 승차권 세 장으로 라벨(A), 세종이 함께 적힌 행만 여기서 B.
  //   건물 이름은 다른 행에 역·동네가 함께 적힌 것으로 확인했다. 이 두 금액에만 쓴다.
  const TRIP_37_SEOUL = /대한상공회의소|대한상의|포스트\s*타워|삼경교육|비앤디파트너스|인스파이어\s*(회의실|나인)|오케스트로|은행회관|사파이어볼룸|종각|외교부|바비앵/;
  const TRIP_37_SUSEO = /애플타워/;
  function tripSame37(f, cs, txt) {
    if (f !== 37000 && f !== 36700) return null;
    const has = c => cs.includes(c), only = (...a) => cs.length > 0 && cs.every(c => a.includes(c));
    if (f === 37000 && has('제주') && has('세종') && only('제주', '서울', '세종'))
      return { grade: 'B', label: 'B 운임표+구간 일치', legs: 2, km: 249.4, basis: '서울↔오송 왕복 18,500×2(KTX). 124.7×2 = 249.4 — 제주에서 서울로 온 뒤 오송을 다녀온 것으로 봄' };
    if (!has('서울')) return null;
    const v = tripVisitArea(txt), a = TRIP_37_SEOUL.test(txt), b = TRIP_37_SUSEO.test(txt);
    const both = (a && b) || (a && v === '수서') || (b && v === '서울역');
    const area = both ? '' : v || (a ? '서울역' : b ? '수서' : '');
    if (f === 36700) return area === '서울역' && has('대구') && only('대구', '서울', '세종')
      ? { grade: 'B', label: 'B 승차권에서 본 운임(방문처와 어긋남)', legs: 1, km: 269.2, basis: 'SRT 동대구↔수서 편도 36,700 — 승차권에서 확인된 수서 운임. 방문처는 도심' } : null;
    if (!only('대구', '서울')) return null;
    if (area === '서울역') return { grade: 'A', label: 'A 업무상 확정(방문처 기준 · 좌석·할인 종류)', legs: 1, km: 286.7, basis: 'KTX 동대구↔서울 편도 일반 15% 할인(입석 또는 365 할인)' };
    if (area === '수서') return { grade: 'A', label: 'A 업무상 확정(방문처 기준 · 운임표)', legs: 1, km: 269.2, basis: 'SRT 동대구↔수서 편도 일반' };
    return { grade: 'B', label: 'B 운임표+구간 일치(방문처를 몰라 역을 못 가림)', legs: 1, km: 269.2, basis: 'SRT 동대구↔수서 편도 일반 — 같은 금액이 KTX 동대구–서울 15% 할인일 수도 있음' };
  }
  //  바로 이 도시·금액의 승차권·경로표끼리 거리가 갈렸으면(5% 넘게) 모른다고 둔다(081 사용자 결정) — 많이 나온 쪽으로 덮지 않는다.
  //   갈린 것 가운데 긴 쪽을 돌려준다(D 의 자리값)
  function tripSplit(key, f) {
    const own = [...(window.TRIP_LABELS?.items || []).filter(l => l.key === `${key}|${f}` && !l.norail && !l.est), ...((window.TRIP_ROUTES || {}).items || []).filter(t => t.fare === f)]
      .filter(t => t.period !== '후').sort((a, b) => b.km - a.km);
    return own.length && own[0].km - own[own.length - 1].km > 0.05 * own[0].km ? { hi: own[0], lo: own[own.length - 1].km } : null;
  }
  //  같은 도시 조합의 승차권에서 나온 경로 가운데 구간별 운임 합이 교통비와 같은 것. 여럿이면 많이 나온 쪽, 같으면 긴 쪽
  function tripPathSeen(key, f) {
    const P = window.TRIP_PATHS, L = window.TRIP_LABELS?.items || [];
    if (!P || !L.length) return null;
    if (tripSplit(key, f)) return null;
    const fits = legs => {
      let sums = new Set([0]);
      legs.forEach(k => { const next = new Set(); sums.forEach(a => (P.fares[k] || []).forEach(b => { if (a + b <= f) next.add(a + b); })); sums = next; });
      return sums.has(f);
    };
    return P.items.filter(t => t.key === key && fits(t.legs)).sort((a, b) => b.n - a.n || b.km - a.km)[0] || null;
  }
  //  서울 왕복 + 오송 왕복 (2026-12-30 · docs/decisions/099). 할인 없는 운임 네 장의 합일 때만 — 할인까지 풀면 100,000 도 897km 로 맞아 버린다
  function tripTwoCity(f) {
    const S = [43100, 43300, 43500, 43800], G = [21800, 21900, 22000, 22100, 22300, 24400, 24800, 24900];
    for (const a of S) for (const b of S) for (const c of G) for (const d of G) if (a + b + c + d === f) return [a + b, c + d];
    return null;
  }
  //  대구–서울 특실 왕복 (2026-12-30 · docs/decisions/099). SRT 특실 = 일반실 × 1.45(100원 반올림) — 통합 운임표의 37,100→53,800 · 37,500→54,400 과
  //   승차권 53,100(36,600) · 54,200(37,400) 이 모두 맞는다. 11만 원대를 운임÷km당 운임으로 나누면 750km 가 되는데 실제로는 특실 두 장이다.
  //   편도(5만 원대)는 두 구간을 탄 금액과 겹쳐 여기서 다루지 않는다
  //  특실로 볼 수 있는 KTX 금액 (2026-12-30 사용자 지시: "특실 왕복 거의 없다니까" · docs/decisions/099). 특실을 되풀이해 타는 출장에서 나온 대구–서울 금액만이다.
  //   그 밖의 금액이 특실 운임과 맞는 것은 우연으로 본다 — 67,300 은 '오송 특실 왕복' 으로 A 였는데 승차권은 일반실 SRT 세 장이었다
  const TRIP_BIZ_SEEN = new Set([53900, 54100, 54200, 56300, 56400, 57800, 60300, 60900, 97200, 103500, 104000, 104400, 107500, 109200, 112100, 112600, 112700, 112800, 113400, 114600, 115100, 115600, 118700, 120600, 121200, 121600, 121800, 122200]);
  const TRIP_SRT_SEEN = [36300, 36500, 36600, 36700, 36800, 36900, 37000, 37100, 37200, 37300, 37400];
  function tripSpecialPair(f) {
    const srt = TRIP_SRT_SEEN.map(v => Math.round(v * 1.45 / 100) * 100), w = v => v.toLocaleString('ko-KR');
    for (const k of [60900, 60300]) if (srt.includes(f - k)) return { km: 555.9, basis: `동대구-서울 특실 ${w(k)}(KTX) + 동대구-수서 특실 ${w(f - k)}(SRT)로 추정. 286.7 + 269.2 = 555.9 — 이 행의 승차권은 아님` };
    const a = srt.find(v => srt.includes(f - v));
    return a ? { km: 538.4, basis: `동대구↔수서 왕복 특실 ${w(a)} + ${w(f - a)}(SRT)로 추정. 269.2×2 = 538.4 — 이 행의 승차권은 아님` } : null;
  }
  //  고정 할인 명단(row.disc = 50) — 사용자가 확인한 출장자만 (2026-12-30 · docs/decisions/099). 명단은 DB(trip_discounts)에 있고 저장소에는 없다.
  //   대구–서울만, 개편 전만 본다. 정가 편도와 금액이 똑같거나 거리가 둘로 갈리면 정하지 않고 null
  const TRIP_KTX_SEEN = [43100, 43300, 43500, 43800];
  function tripHalfFare(f) {
    if (TRIP_KTX_SEEN.includes(f)) return null;
    const h = v => Math.floor(v / 200) * 100, w = v => v.toLocaleString('ko-KR'), seen = new Map();
    TRIP_KTX_SEEN.forEach(v => seen.set('동대구–서울|' + h(v), { n: '동대구–서울', t: 'KTX', f: h(v), km: 286.7 }));
    seen.set('동대구–행신|22400', { n: '동대구–행신', t: 'KTX', f: 22400, km: 301.6 });
    TRIP_SRT_SEEN.forEach(v => seen.set('동대구–수서|' + h(v), { n: '동대구–수서', t: 'SRT', f: h(v), km: 269.2 }));
    const L = [...seen.values()];
    let sol = L.filter(a => a.f === f).map(a => [a]);
    if (!sol.length) L.forEach((a, i) => L.slice(i).forEach(b => { if (a.f + b.f === f) sol.push([a, b]); }));
    const kms = new Set(sol.map(s => tripR1(s.reduce((t, a) => t + a.km, 0))));
    if (kms.size !== 1) return null;
    return { legs: sol[0].length, km: [...kms][0], basis: sol[0].map(a => `${a.n} ${w(a.f)}(${a.t} · 50% 할인)`).join(' + ') + ` = ${[...kms][0]}km — 고정 할인 명단 적용. 이 행의 승차권은 아님` };
  }
  function classifyRail(row, ref, placeMap) {
    const period = tripRefFor(ref, row) === ref ? '전' : '후';   // 운임 개편(2026-09-01) 전·후
    ref = tripRefFor(ref, row);
    const f = Math.round(Number(row.fare) || 0);
    const bad = TRIP_FARE_NOTE[row.fareNote];
    if (bad) return { grade: '제외', gradeLabel: `제외(${bad})`, legs: 0, km: 0, factor: 0, kg: 0, basis: `${bad} — 이동 여부를 알 수 없음` };
    if (f <= 0) return { grade: '제외', gradeLabel: '제외(교통비 0원)', legs: 0, km: 0, factor: 0, kg: 0, basis: '교통비 0원 — 미이동' };
    //  **'자택'·'관사'·'집' 은 그 사람의 거주지다** — 2026-12-04 양식에 '주소(참고용)' 가 들어왔다.
    //   장소 이름으로는 풀 수 없던 칸(자택 322 · 관사 9 · 집 3)을 **주소 문자열로 바꿔** 기존 키워드 규칙에 통과시킨다.
    //   가정이 아니라 사실이므로 A 조건 ①을 정상적으로 통과할 수 있다.
    //   '현지'·'현지출근'(14건)은 넣지 않았다 — 거주지인지 출장지인지 뜻이 갈린다. 경위: docs/decisions/068
    const homeTxt = t => TRIP_HOME_RE.test(String(t ?? '')) && row.addr ? row.addr : t;
    const O = tripCities(homeTxt(row.origin), placeMap), D = [...new Set([...tripCities(homeTxt(row.dest), placeMap), ...tripCities(homeTxt(row.via), placeMap)])];
    const gang = O.includes('강릉선') || D.includes('강릉선'), factor = gang ? ref.factors.gangneung : ref.factors.rail;
    //  x14: 특실 금액이 '일반실 × 1.4' 산식에서 나왔는가 — 후보에서만 올라온다(작업 5 의 aLabel 이 !c.x14 로 쓴다)
    const out = (grade, gradeLabel, legs, km, basis, x14 = false) => ({ grade, gradeLabel, legs, km, factor, kg: Math.round(km * factor * 1000) / 1000, basis, x14 });
    //  사용자가 확인한 설명(라벨) — [도시 모음(방향 무관) | 교통비 | 운임 개편 전/후]로 찾아 그대로 쓴다. 장소명은 들어 있지 않다(@trip-labels 블록)
    const labs = typeof window !== 'undefined' && window.TRIP_LABELS;
    //  nobiz = 금액은 특실과 같지만 특실을 되풀이해 타는 출장이 아닌 행(날짜로 지정). 운임 개편 뒤는 새 운임의 승차권 근거가 없어 손대지 않는다(099)
    const nobiz = !!labs && (labs.items || []).some(l => l.nobiz && l.date === String(row.date ?? '').slice(0, 10) && l.key === `${[...new Set([...O, ...D])].sort().join('|')}|${f}`);
    const bizOk = (v, pairs) => period !== '전' || (!nobiz && TRIP_BIZ_SEEN.has(v) && pairs.every(x => x === TRIP_HOME || x === '서울'));
    if (labs) {
      const cities = [...new Set([...O, ...D])].sort(), lk = `${cities.join('|')}|${f}`;   // 방향 무관(2026-11-20)
      //  도시가 둘 이상인 라벨은 출발·목적 도시가 겹치지 않을 때만 — 서울→(경유 대구)→서울 같은 왕복 모양 행이 편도 라벨로 접혀
      //  거리가 2배 틀린 A 가 되는 것을 막는다(2026-11-21). 도시 하나짜리 라벨(서울→서울 선이동)에는 겹침 요건이 없다
      //  date 가 있는 라벨은 그 한 행의 승차권을 본 것이라 겹쳐도 쓴다(2026-12-30 · 099)
      const apart = cities.length < 2 || !O.some(x => D.includes(x));
      //  라벨은 글자에 적힌 역을 덮어쓰지 않는다 — l.unless 에 걸리면 그 행은 라벨을 쓰지 않고 규칙으로 간다.
      //   2026-12-11: L56(서대구↔서울 84,600)이 '동대구역 → 서울역' 이라고 적힌 행 4개에도 걸렸다.
      //   라벨은 금액과 도시로만 찾으므로 역 이름을 보지 못한다
      const ptxt = [row.origin, row.via, row.dest, row.visit].map(t => String(t ?? '')).join(' ');
      //  date = 그 날짜 행에만 (승차권으로 그 한 행을 확인한 경우) · only = 글자에 이 말이 있어야 쓴다
      const rdate = String(row.date ?? '').slice(0, 10);
      const hit = labs.items.find(l => (apart || l.date) && l.key === lk && !l.near && !l.nobiz && (!l.period || l.period === period)
        && !(l.unless && new RegExp(l.unless).test(ptxt))
        && (!l.date || l.date === rdate)
        && (!l.only || new RegExp(l.only).test(ptxt)));
      //  고정 할인 명단은 날짜 라벨(그 행의 승차권) 다음, 금액 라벨보다 먼저 — 금액 라벨은 정가로 탄 다른 출장에서 본 것이다
      const near2 = t => t.length > 0 && t.every(x => x === '대구' || x === '서울');
      const half = row.disc === 50 && period === '전' && !hit?.date && near2(O) && near2(D) ? tripHalfFare(f) : null;
      if (half) return out('A', 'A 업무상 확정(고정 할인)', half.legs, half.km, half.basis);
      //  norail = 승차권을 보니 철도를 타지 않은 행(시외버스 등). 0km 인 A 로 두면 확정 비율만 부풀어 산정에서 뺀다
      if (hit?.norail) return { grade: '제외', gradeLabel: '제외(철도 이용 없음)', legs: 0, km: 0, factor: 0, kg: 0, basis: hit.basis, label: hit.id };
      if (hit?.est) return { ...out('B', /↔|편도 특실|왕복 특실/.test(hit.basis) && !/일반실 승차권/.test(hit.basis) ? 'B 특실 운임으로 추정' : 'B 일반실 승차권 조합으로 추정', hit.legs, hit.km, hit.basis), label: hit.id };   // est = 승차권을 보지 않은 추정
      if (hit) return { ...out('A', 'A 업무상 확정(사용자 확인)', hit.legs, hit.km, hit.basis), label: hit.id };
    }
    //  37,000 · 36,700 — 같은 금액이 서울역·수서역·오송 왕복으로 읽힌다 (2026-12-30 사용자 결정 · docs/decisions/099)
    const amb = period === '전' && O.length && D.length ? tripSame37(f, [...new Set([...O, ...D])], [row.visit, row.dest].map(t => String(t ?? '')).join(' ')) : null;
    if (amb) return out(amb.grade, amb.label, amb.legs, amb.km, amb.basis);
    //  일반선(경춘선·장항선) — KTX 가 안 가는 노선. 거리는 공식(@trip-lines · 철도운행거리 2024-09-01),
    //   노선 운임은 사용자가 승차권으로 확인한 역 하나(TRIP_LINE_REF)만 '확인'이고 나머지 역은 거리에 비례해 추정한다.
    //   KTX 쪽과 계수가 같아(일반철도 0.0219) 강릉선처럼 구간별로 계수를 나누지 않는다.
    const lines = (typeof window !== 'undefined' && window.TRIP_LINES) ? window.TRIP_LINES.lines : [];
    const line = lines.find(l => O.includes(l.city) || D.includes(l.city));
    if (line && TRIP_LINE_REF[line.id]) {
      const rf = TRIP_LINE_REF[line.id], stns = Object.keys(line.km);
      //  환승역 이름은 지우고 본다 — '천안아산' 안의 '아산'(0km)·'천안' 이 목적 역으로 읽혀 0 으로 나눈 거리(NaN)가 나왔다(095)
      const txt = [row.origin, row.via, row.dest, row.visit].map(t => String(t ?? '')).join(' ').split(line.hub).join(' ');
      const hubArea = tripCity(line.hub), atHub = t => !(line.km[t] > 0) || tripCities(t + '역').includes(hubArea);
      //  글자에 그 노선 역 이름이 적혀 있으면 그 역(여럿이면 먼 역), 없으면 승차권으로 확인된 대표역.
      //   권역 이름과 같은 역(춘천권의 '춘천')은 글자가 도시를 뜻할 때가 많아 역으로 읽지 않는다 —
      //   그렇게 읽으면 '춘천→서울 19,200' 이 춘천역(98km) 거리비례 추정 운임 9,900 과 어긋나 D 로 떨어졌다
      const cityWord = line.city.replace(/권$/, '');
      const named = stns.filter(t => t !== line.hub && t !== cityWord && !atHub(t) && txt.includes(t)).sort((x, y) => line.km[y] - line.km[x]);
      const far = named[0] || rf.stn, kmL = line.km[far], exact = far === rf.stn;
      const lf = exact ? rf.fare : Math.round(rf.fare * kmL / line.km[rf.stn] / 100) * 100;
      const others = [...new Set([...O, ...D])].filter(c => c !== line.city), hubCity = tripCity(line.hub);
      //  반대쪽 도시에서 환승역(용산·천안아산)까지 KTX·SRT — 대표역 먼저
      const F = others.filter(c => c !== hubCity)
        .flatMap(c => (ref.byCity.get(tripPairKey(c, hubCity)) || []).filter(s => s.cls === '일반'))
        .sort((x, y) => (y.main ? 1 : 0) - (x.main ? 1 : 0) || y.km - x.km || y.fare - x.fare);
      if (others.length && !F.length && !others.includes(hubCity))   // 반대쪽이 어딘지 몰라 이을 수 없음
        return out('D', 'D 추정', f < 1.5 * lf ? 1 : 2, tripR1(Math.min(f / TRIP_RATE, TRIP_KM_CAP)),
          `${line.id}(${far} ${kmL}km): 반대쪽 장소를 몰라 운임÷km당 운임`);
      const LF = exact ? [rf.fare, ...(rf.alt || [])] : [lf];          // 확인된 역은 좌석 종류까지 후보로
      const tail = l => `${line.hub}-${far} ${kmL}km(${exact ? 'ITX·새마을 운임 ' + l.toLocaleString('ko-KR') + ' 확인' : rf.stn + ' 운임 기준 거리비례 추정'})`;
      //  KTX 쪽 후보를 전부 돌린다 — 대표역 하나만 보면 같은 구간의 다른 운임(43,500 vs 43,800)을 놓친다.
      //   왕복은 갈 때와 올 때 운임이 다를 수 있어(29,300 + 28,200) 두 겹으로 돈다. 강릉선 분기와 같은 방식
      const mk = (ss, l) => {
        //  ④ 거리 — 노선 쪽도 KTX 쪽도 공식이어야 한다. 왕복은 **갈 때와 올 때 거리가 같을 때만** A:
        //   역쌍이 다르면 어느 역에서 탔는지 고른 셈이라 추측이다. 2026-12-11 이 가드 없이는 '동대구→홍성
        //   67,100' 이 동대구+서대구 짝으로 488.0km A 가 됐는데 사용자 확인값은 481.6km 였다.
        //   같은 역쌍의 할인만 다른 짝(29,500 + 29,100)은 거리가 같으므로 A 로 둔다 — 처음에 객체가 다르다는
        //   이유로 막았더니 '68,200 = 동대구↔천안아산 왕복' 이 B 로 떨어졌다
        const sym = ss.length < 2 || (ss[0] ? ss[0].km : 0) === (ss[1] ? ss[1].km : 0);
        const okKm = exact && sym && ss.every(x => !x || x.q === '공식');
        const km = tripR1(ss.reduce((t, x) => t + (x ? x.km : 0), 0) + kmL * ss.length);
        const trunk = ss.filter(Boolean).map(x => `${x.a}-${x.b} ${x.km}km`).join(' + ');
        const why = okKm ? `A 업무상 확정(${line.id} 공식거리 + 확인 운임)`
          : !exact ? 'B 운임표+구간 일치(노선 운임 추정)'
          : !sym ? 'B 운임표+구간 일치(갈 때·올 때 구간이 달라 확정 못 함)' : 'B 운임표+구간 일치(거리 추정)';
        return out(okKm ? 'A' : 'B', why,
          ss.length, km, `${line.id} ${ss.length === 2 ? '왕복' : '편도'}: ${trunk ? trunk + ' + ' : ''}${tail(l)}`
          + ` · 운임 ${ss.map(x => ((x ? x.fare : 0) + l).toLocaleString('ko-KR')).join(' + ')}`);
      };
      const cand = F.length ? F : [null];
      //  맞는 조합을 **전부** 모은다. 짝 찾기가 자유로워서 합만 맞는 다른 조합이 쉽게 나오고,
      //   거리가 서로 다르면 어느 것이 그 행의 이동인지 알 수 없다 — 그때는 A 가 아니라 B 다(026 과 같은 기준).
      //   2026-12-11: 이 가드 없이는 '동대구→홍성 67,100' 이 사용자 확인값 481.6km 가 아닌 488.0km 로 A 가 됐다
      const found = [];
      for (const l of LF) for (const s1 of cand) if ((s1 ? s1.fare : 0) + l === f) found.push([[s1], l]);
      for (const l of LF) for (const s1 of cand) for (const s2 of cand)
        if ((s1 ? s1.fare : 0) + (s2 ? s2.fare : 0) + 2 * l === f) found.push([[s1, s2], l]);
      if (found.length) {
        const kmOf = ([ss]) => tripR1(ss.reduce((t, x) => t + (x ? x.km : 0), 0) + kmL * ss.length);
        const kms = [...new Set(found.map(kmOf))];
        //  대표역 조합을 먼저 — 거리가 하나로 모일 때 어느 것을 적든 같지만 근거 문구가 읽기 쉬워진다
        const symOf = ([ss]) => ss.length < 2 || (ss[0] ? ss[0].km : 0) === (ss[1] ? ss[1].km : 0);
        const pick = found.sort((x, y) => x[0].length - y[0].length
          || (symOf(y) ? 1 : 0) - (symOf(x) ? 1 : 0)
          || y[0].filter(z => z && z.main).length - x[0].filter(z => z && z.main).length)[0];
        if (kms.length === 1) return mk(pick[0], pick[1]);
        const r = mk(pick[0], pick[1]);
        return { ...r, grade: 'B', gradeLabel: 'B 운임표+구간 일치(설명이 여러 개)',
          basis: r.basis + ` — 같은 금액을 설명하는 조합이 ${found.length}개이고 거리가 ${kms.sort((x, y) => x - y).map(k => k + 'km').join(' / ')} 로 달라 확정 못 함` };
      }
      const rep = F[0], one = (rep ? rep.fare : 0) + lf, kmOne = tripR1((rep ? rep.km : 0) + kmL);
      //  교통비가 편도 운임과 너무 동떨어지면 그 경로를 갔다고 볼 수 없다 — 운임으로 거리를 역산한다.
      //   밑으로 벗어난 쪽(부분 정산·버스)을 안 막았을 때 '11,800원 대구→춘천' 이 77.8km → 382km 로
      //   4.9배 과대가 됐다. 위로 벗어난 쪽은 028 과 같은 2.5배 기준
      const rate = rep ? TRIP_RATE : lf / kmL;      // 노선만 타는 행은 그 노선의 km당 운임으로
      if (f < 0.9 * one || f >= 2.5 * one)
        return out('D', 'D 추정', f < 1.5 * one ? 1 : 2, tripR1(Math.min(f / rate, TRIP_KM_CAP)),
          `${line.id}(${far} ${kmL}km): 교통비 ${f.toLocaleString('ko-KR')} 가 편도 ${one.toLocaleString('ko-KR')} 의 `
          + `${(f / one).toFixed(1)}배라 그 경로로 볼 수 없음 — 운임÷km당 운임(${Math.round(rate * 10) / 10}원/km)`);
      const legs = f < 1.5 * one ? 1 : 2;
      return out('D', 'D 추정', legs, tripR1(kmOne * legs),
        `${line.id} ${legs === 2 ? '왕복' : '편도'}: ${rep ? `${rep.a}-${rep.b} ${rep.km}km + ` : ''}${tail(lf)}`
        + ` · 교통비 ${f.toLocaleString('ko-KR')} 는 편도 ${one.toLocaleString('ko-KR')} 의 ${(f / one).toFixed(1)}배(운임 불일치)`);
    }
    if (gang) {
      // 타는 역·내리는 역을 추정: 강릉선 쪽은 장소 글자의 역(여럿이면 가장 먼 역 · 글자에 없으면 강릉), 반대쪽은 그 도시에서 서울까지 간 뒤 강릉선으로 갈아탐
      // 계수는 구간별로: 서울까지는 기본 계수, 서울–강릉선 역만 강릉선 계수
      const stn = t => (String(t ?? '').match(/강릉|진부|평창|둔내|횡성/g) || []);
      const gs = [...new Set([row.origin, row.dest, row.via].flatMap(stn))].sort((a, b) => TRIP_GANG_KM[b] - TRIP_GANG_KM[a]);
      const far = gs[0] || '강릉', others = [...new Set([...O, ...D])].filter(c => c !== '강릉선');
      //  대표역 먼저 — 서대구 거리가 연결선 우회로 동대구보다 길어졌으므로 'km 큰 것' 만 보면 안 된다(docs/decisions/060)
      const feed = others.filter(c => c !== '서울').flatMap(c => (ref.byCity.get(tripPairKey(c, '서울')) || []).filter(s => s.cls === '일반' && s.train === 'KTX'))
        .sort((x, y) => (y.main ? 1 : 0) - (x.main ? 1 : 0) || y.km - x.km || y.fare - x.fare)[0];
      const within = !others.length && O.includes('강릉선') && D.includes('강릉선') && gs.length >= 2;
      if (!feed && !others.includes('서울') && !within)   // 반대쪽이 어딘지 모름 → 운임으로 거리 역산
        return out('D', 'D 추정', f < 40000 ? 1 : 2, tripR1(Math.min(f / TRIP_RATE, TRIP_KM_CAP)), `강릉선(${far}): 반대쪽 장소를 몰라 운임÷km당 운임`);
      const kmG = within ? tripR1(TRIP_GANG_KM[far] - TRIP_GANG_KM[gs[gs.length - 1]]) : TRIP_GANG_KM[far];
      // 강릉선 역 운임: 운임표(서울–역, 일반실)가 있으면 그 값, 없으면 서울–강릉 운임을 거리에 비례
      const gFare = within || !ref.gang ? TRIP_GANG_FARE * kmG / TRIP_GANG_KM.강릉 : ref.gang[far];
      if (!within && ref.gang && gs.length) {   // 교통비가 [서울까지 운임 + 강릉선 역 운임]의 편도·왕복과 정확히 같으면 운임표+구간 일치(B)
        const F = feed ? (ref.byCity.get(tripPairKey(feed.c1, feed.c2)) || []).filter(s => s.cls === '일반' && s.train === 'KTX') : [null];
        const mk = (ss) => { const k1 = ss.reduce((t, s) => t + (s ? s.km : 0), 0), k2 = kmG * ss.length, kg = Math.round((k1 * ref.factors.rail + k2 * ref.factors.gangneung) * 1000) / 1000, km = tripR1(k1 + k2);
          return { grade: 'B', gradeLabel: 'B 운임표+구간 일치', legs: ss.length, km, factor: Math.round(kg / km * 10000) / 10000, kg,
            basis: `강릉선 ${ss.length === 2 ? '왕복' : '편도'}: ` + (ss[0] ? `${ss[0].a}-${ss[0].b} ${ss[0].km}km(계수 ${ref.factors.rail}) + ` : '') + `서울-${far} ${kmG}km(계수 ${ref.factors.gangneung}) · 운임 ${ss.map(s => ((s ? s.fare : 0) + gFare).toLocaleString('ko-KR')).join(' + ')}` }; };
        for (const s1 of F) if ((s1 ? s1.fare : 0) + gFare === f) return mk([s1]);
        for (const s1 of F) for (const s2 of F) if ((s1 ? s1.fare : 0) + (s2 ? s2.fare : 0) + 2 * gFare === f) return mk([s1, s2]);
      }
      const one = (feed ? feed.fare : 0) + gFare, legs = f < 1.5 * one ? 1 : 2;
      const k1 = feed ? feed.km * legs : 0, k2 = kmG * legs, km = tripR1(k1 + k2), kg = Math.round((k1 * ref.factors.rail + k2 * ref.factors.gangneung) * 1000) / 1000;
      const way = legs === 2 ? '왕복' : '편도', a = within ? gs[gs.length - 1] : '서울';
      return { grade: 'D', gradeLabel: 'D 추정', legs, km, factor: km ? Math.round(kg / km * 10000) / 10000 : factor, kg,
        basis: `강릉선 ${way}: ` + (feed ? `${feed.a}-${feed.b} ${feed.km}km(계수 ${ref.factors.rail}) + ` : '') + `${a}-${far} ${kmG}km(계수 ${ref.factors.gangneung})` };
    }
    // 판정기준표에 '왕복 운임 × 2'로 올라 있는 금액(174,000 = 87,000 × 2)은 여기서 확정하지 않고 아래 왕복 횟수 판정으로 보냄
    const doubled = g => { const a = ref.J.get(g), b = ref.J.get(g / 2); return !!(a && b && /↔/.test(b.label) && a.km === b.km && a.train === b.train); };
    const base = (f, sub) => {
    const j = doubled(f) ? null : ref.J.get(f);
    //  기관 판정기준표는 더 이상 여기서 A 로 확정하지 않는다 (2026-11-20 사용자 결정 — 새 A 는 구간·횟수를 직접 검증한 행만).
    //   금액이 기준표에 있다는 사실만으로는 그 행의 장소가 그 구간이라는 근거가 없어서다. 대신 등급만 B 로 내리고
    //   거리는 기준표의 legs·km 을 그대로 쓴다(설계서 §11.2-ㄱ) — 기준표 거리는 운임 역산보다 강한 근거이고,
    //   버리면 이 유형 전체(45.1%)의 거리가 움직여 총 배출량이 조용히 바뀐다. 아래 후보 경로를 먼저 돌린 뒤에 쓴다.
    const jOut = () => out('B', 'B 기관 판정기준(장소 미확인)' + (j.kmQ === '공식' ? '' : '(거리 추정)'), j.legs, j.km, `${j.train} ${j.label}`);
    //  **같은 도시로 적힌 행(선이동 관행)은 본원(대구)과의 구간으로 본다** — 2026-12-03 사용자 확인:
    //   *"그냥 서울 서울로 쓰는 거야. 관례라고 볼 수 있어."*
    //   자료가 그것을 뒷받침한다 — 출발·목적이 모두 서울인 1,999건 중 교통비 0원 1,016건은 미이동이고,
    //   금액이 있는 983건은 **1만원 미만이 0건**(시내 교통 수준 금액이 하나도 없다)이며 2만원 이상이 970건으로
    //   금액이 동대구–서울 운임과 일치한다. 서울 안에서만 움직였다면 그 금액이 나올 수 없다.
    //   종전에는 '선이동은 가정이므로 A 가 아니다'(2026-11-20)로 두었는데, 기관 확인을 받았으므로
    //   운임으로 장소를 역추정하는 것이 아니라 **기록 관행을 반영하는 것**이 된다. 경위: docs/decisions/066
    //   점수 계산에만 쓴다 — 라벨 키·강릉선 경로는 건드리지 않아 영향 범위를 좁혔다.
    const oneCityHome = O.length === 1 && D.length === 1 && O[0] === D[0] && O[0] !== TRIP_HOME && f > 0;
    const Oe0 = oneCityHome ? [TRIP_HOME] : O;
    const sc2 = (L, c1, c2) => (L.includes(c1) && D.includes(c2)) || (L.includes(c2) && D.includes(c1));
    //  **대구로 적힌 출발지라도 실제로는 서울에서 떠난 행이 있다** (2026-12-18 사용자 지시:
    //   *"출발지가 대구로 기재되어있어도 서울 등에서 출발하는 경우도 있잖아? 그것도 감안해줬음 좋겠어"*).
    //   승차권이 보여 줬다 — 라벨 L89(37,000 = 서울↔오송 왕복) · L93(36,700 = 서울→오송 + 오송→용산)은
    //   엑셀에 `대구 → 세종` 이라 적혀 있는데 실제 승하차역이 서울·오송이었다. 066 의 선이동 관행
    //   (서울→서울로 적고 실제로는 대구에서 출발)과 같은 현상이 반대 방향으로도 일어난다.
    //   **다만 조건을 셋 건다** — 안 그러면 A 가 줄어든다(아래 실측).
    //    ① 적힌 출발 도시로는 그 금액을 설명할 방법이 **하나도 없을 때만** 연다. 그냥 열어 두면
    //       후보가 늘어 '설명이 여러 개'(A 조건 ③)에 걸려 A 45,479 → 44,999(-480)로 **줄었다**.
    //    ② 서울 출발로만 성립하는 설명은 **운임표 금액이 그대로일 때만**(dk 0) 쓴다 — 085·086 과 같은 기준.
    //       안 걸면 '부산↔서울 왕복 5% 할인 × 2회' 같은 할인 범벅 설명이 075 의 역산을 밀어냈다.
    //    ③ 왕복 n회(×N) 경로에서는 열지 않는다(`sub`) — 배수 추론 위에 출발지 추정을 또 얹지 않는다.
    //       실제 자료에서 이 경로로 오는 행은 2행뿐이라 잃는 것도 거의 없다(합계 -31km).
    //   목적지가 서울이거나 대구인 행은 애초에 열지 않는다 — 전자는 이미 맞고, 후자(대구→대구)는
    //   반대쪽을 알 수 없어 A 가 되면 안 되는 자리다.
    const anyHit = (L, exact) => [...(ref.one.get(f) || []).map(s => [s.c1, s.c2, s.dk]),
                                 ...(ref.two.get(f) || []).map(([s1, s2]) => [s1.c1, s1.c2, s1.dk + s2.dk])]
                                .some(([c1, c2, dk]) => (!exact || dk === 0) && sc2(L, c1, c2));
    const Oe = (!sub && !oneCityHome && Oe0.length === 1 && Oe0[0] === TRIP_HOME
                && D.length && !D.includes('서울') && !D.includes(TRIP_HOME)
                && !anyHit(Oe0, false) && anyHit([TRIP_HOME, '서울'], true)) ? [TRIP_HOME, '서울'] : Oe0;
    const seoulOpen = Oe !== Oe0;
    //  서울 출발로만 성립하는 설명은 운임표 금액이 그대로 맞을 때만 쓴다 (085·086 과 같은 기준)
    const viaSeoul = (c1, c2) => seoulOpen && sc2(['서울'], c1, c2) && !sc2(Oe0, c1, c2);
    const score = (c1, c2) => sc2(Oe, c1, c2) ? 2 : [c1, c2].some(c => Oe.includes(c) || D.includes(c)) ? 1 : 0;
    //  장소 글자에 부역 이름이 적혀 있으면 그 역을 대표역보다 먼저 본다 (2026-12-01 사용자 기준).
    //   2026-12-01 승차권 판별: 41,300원은 목적지가 '광명' 인 행에서는 광명역, '서울사무소' 인 행에서는 서울역이었다.
    //   종전에는 대표역(서울) 후보만 보아 광명이 후보에서 빠졌다 — 2026-11-17 '직원들은 서울역을 쓴다' 의 부작용이다.
    //   글자에 역 이름이 있는 것은 **가정이 아니라 기록된 증거**이므로, 그 역을 쓰는 설명이 먼저다. docs/decisions/057
    const namedSub = new Set(TRIP_SUB_STN.filter(st => [row.origin, row.via, row.dest].some(t => String(t ?? '').includes(st))));
    const named = (a, b) => namedSub.size > 0 && (namedSub.has(a) || namedSub.has(b));
    //  **부역(서대구 등)은 운임표 금액 그대로일 때만 쓴다** (2026-12-15 사용자 규칙:
    //   "기준은 무조건 동대구. 그리고 서대구랑 금액이 일치하는경우만 서대구로하는것으로하자").
    //   편마다 따로 본다 — 왕복 중 한 편만 부역이면 **그 편의 파생 단계**를 본다.
    //   할인·할증을 붙여 억지로 부역을 맞추는 설명을 끊는 것이 목적이다.
    const subDer = s => !!s && s.main === false && s.dk > 0 && ['서대구', '영등포'].some(x => s.a === x || s.b === x);
    const cands = [];
    (ref.one.get(f) || []).forEach(s => cands.push({ sc: score(s.c1, s.c2), nm: named(s.a, s.b), legs: 1, km: s.km, q: s.q, train: s.train, cls: s.cls, dk: s.dk, main: s.main, c1: s.c1, c2: s.c2, stn: [s.a, s.b], subDer: subDer(s), seats: [s.seat].filter(Boolean), x14: !!s.s14, basis: `${s.train} ${s.a}→${s.b} 편도 ${s.cls}${s.note}` }));
    (ref.two.get(f) || []).forEach(([s1, s2]) => cands.push({
      sc: score(s1.c1, s1.c2), nm: named(s1.a, s1.b) || named(s2.a, s2.b), legs: 2, km: tripR1(s1.km + s2.km), q: s1.q === '공식' && s2.q === '공식' ? '공식' : '추정', train: s1.train, cls: s1.cls,
      same: s1.a === s2.a && s1.b === s2.b, sym: s1 === s2, main: s1.main && s2.main, dk: s1.dk + s2.dk, c1: s1.c1, c2: s1.c2, stn: [s1.a, s1.b, s2.a, s2.b], subDer: subDer(s1) || subDer(s2), seats: [s1.seat, s2.seat].filter(Boolean), x14: !!(s1.s14 || s2.s14), basis: (s1 === s2 ? `${s1.train} ${s1.a}↔${s1.b} 왕복 ${s1.cls}${s1.note}` : s1.a === s2.a && s1.b === s2.b && s1.train === s2.train
        ? `${s1.train} ${s1.a}↔${s1.b} 왕복 ${s1.cls} (${s1.fare.toLocaleString('ko-KR')}${s1.note} + ${s2.fare.toLocaleString('ko-KR')}${s2.note})`
        : `${s1.train} ${s1.a}-${s1.b}${s1.note} + ${s2.train} ${s2.a}-${s2.b}${s2.note} 왕복 ${s1.cls}`)
    }));
    const od = [];
    O.forEach(co => D.forEach(cd => { if (co !== cd) od.push(...(ref.byCity.get(tripPairKey(co, cd)) || [])); }));
    //  가는 편·오는 편이 모두 입석·자유석인 왕복은 후보로 만들지 않는다 (2026-11-20 사용자 확인: 그런 출장은 실제로 없다 — 11-17 의 '전부 입석도 있음' 은 철회).
    //  한쪽만 할인 좌석인 왕복(입석+일반실)은 그대로 둔다. 남겨 두면 멀쩡한 금액이 '설명이 여러 개'라 내려간다 (60,900 이 특실 편도 286.7km 가 아닌 입석 두 편 왕복 546.8km 로 잡혔음)
    //  양쪽 모두 **할인 좌석**(입석·자유석)인 왕복은 후보에서 뺀다 — 2026-11-20 사용자 확인.
    //   **상품 할인(P22·365)은 다르다**: 승차권 2차 표본 #6(60,800 = 30,400×2) · #8(34,800 = 17,400×2)이
    //   **양쪽 모두 30% 할인인 왕복**이었다. 왕복을 한 번에 할인가로 끊은 것이다(docs/decisions/065).
    //   종전 규칙을 그대로 두면 엔진이 증거가 있는 '양쪽 모두 P22' 를 막고 증거가 없는 '한 편만 P22'(929행)를
    //   대신 쓴다 — 승차권과 정반대였다. 그래서 좌석 종류(입석·자유석)만 세어 막는다.
    const seatOnly = c => c.seats.filter(x => x === '입석' || x === '자유석').length;
    //  상품 할인(P22·365)이 든 왕복은 **양쪽이 똑같을 때만** 둔다(sym) — 승차권이 보여 준 모양이 그것이다
    //   (#6 동대구↔서울 30,400 × 2 · #8 동대구↔오송 17,400 × 2). 섞인 조합을 열어 두면
    //   '동대구–서울 30% + 동대구–수서 30%' 처럼 **두 역·두 할인을 겹친 억지 설명**이 A 로 올라간다 —
    //   실제로 56,600(통합 뒤 특실 금액)·61,800 이 그렇게 A 가 되는 것을 보고 막았다(docs/decisions/065).
    const okAll = cands.filter(c => c.dk <= TRIP_DK_MAX && (c.cls === '일반' || sub || bizOk(f, [c.c1, c.c2])) && !(c.legs === 2 && seatOnly(c) === 2)
      && !c.subDer
      && !(c.dk > 0 && viaSeoul(c.c1, c.c2))
      && !(c.legs === 2 && c.seats.includes('할인') && !c.sym));
    //  후보가 여럿이면 가정 개수가 적은 설명부터 (f7aaad4 의 원칙 복구, 2026-11-20 — 사용자가 세 차례 확정: 60,900 은 특실 편도다).
    //  '특실은 왠만하면 없다'를 특실 후보를 뒤로 미루는 분기로 구현했더니 특실 편도(좌석 가정 1개)가 입석 두 편 왕복(2개)에 졌다.
    //  특실이 드물다는 사실은 2순위 선호로만 쓴다 — 아래 best 정렬: 파생 단계 dk(가정 수) → 일반실 > 입석·자유석 > 특실 → 대표역·공식거리 → KTX
    const okc = okAll;
    if (okc.length) {
      const top = Math.max(...okc.map(c => c.sc));
      //  운임표 금액에 가까운 설명(파생 단계 dk 가 작은 것)을 먼저 — 그래야 '특실 정차역 할인 편도'가 '입석 왕복'보다 앞선다
      //  같은 도시로 적힌 행은 본원(대구)과의 구간을 먼저 본다 — 전날 올라가서 '서울 → 서울'로 적는 관행
      const oneCity = O.length === 1 && D.length === 1 && O[0] === D[0];
      const home = x => (oneCity && (x.c1 === TRIP_HOME || x.c2 === TRIP_HOME) ? 0 : 1);
      const best = okc.filter(c => c.sc === top).sort((x, y) => home(x) - home(y) || (!x.nm) - (!y.nm) || (x.dk > 0) - (y.dk > 0) || (!x.main) - (!y.main) || x.dk - y.dk || (x.cls !== '일반') - (y.cls !== '일반') || (x.q !== '공식') - (y.q !== '공식') || (x.train !== 'KTX') - (y.train !== 'KTX'));
      // 같은 금액을 설명하는 가장 단순한 방법부터: 운임표 금액 그대로(dk 0) → 편도 한 장 → 같은 구간 왕복 → 서로 다른 두 구간 왕복
      //  (예: 서울→서울 41,300 은 '광명-동대구 편도'와 '광명-대전 + 대전-수서 왕복' 둘 다 맞지만 편도로 본다)
      const tier = x => (x.legs === 1 ? 0 : x.same ? 1 : 2);
      const h0 = Math.min(...best.map(home)), hb = best.filter(c => home(c) === h0);
      //  장소 글자에 적힌 역을 쓰는 후보가 있으면 그것만 본다 → 없으면 대표역 후보만 본다
      const n0 = hb.some(c => c.nm), nb0 = hb.filter(c => !!c.nm === n0);
      //  **방문처 권역으로 서울권 역을 가린다** (2026-12-08 사용자 지시 · docs/decisions/069).
      //   장소 글자에 역 이름이 적힌 후보(nm)가 있으면 그것이 먼저다 — 권역은 그 다음 수단이다.
      //   수서역을 쓰는 후보와 서울·광명·영등포를 쓰는 후보가 함께 있을 때만 작동한다.
      const area = tripVisitArea(`${row.visit ?? ''} ${row.dest ?? ''}`);
      //  후보가 쓰는 서울권 역이 **전부 수서인지 · 수서가 하나도 없는지 · 섞였는지** 를 가른다.
    //   섞인 왕복(가는 편 수서 · 오는 편 서울)이 실제로 있다 — 2026-12-09 사용자 제공:
    //   버텍스코리아(종로) 77,100 = 동대구→수서 34,000(입석) + 서울→동대구 43,100.
    //   그래서 섞인 후보는 **양쪽 권역에 모두 남긴다** — 한쪽으로 몰아 거르면 맞는 설명이 사라진다.
    const TRIP_SEOUL_STN = ['수서', '서울', '광명', '영등포', '수원', '용산'];
    const seoulSide = c => {
      const st = (c.stn || []).filter(x => TRIP_SEOUL_STN.includes(x));
      if (!st.length) return 'none';
      const su = st.filter(x => x === '수서').length;
      return su === st.length ? '수서' : su === 0 ? '서울' : '섞임';
    };
    if (typeof window !== 'undefined') window.__seoulSide = seoulSide;   // 테스트용 — 판정에는 쓰이지 않는다
      const areaPick = (() => {
        if (!area || top !== 2) return null;     // 구간이 확정된 행만 — 장소를 모르는 행(C)의 후보를 흔들면 거리 폭이 벌어져 D 로 내려간다
        const su = nb0.filter(c => seoulSide(c) === '수서'), se = nb0.filter(c => seoulSide(c) === '서울');
        if (!su.length || !se.length) return null;          // 한쪽만 있으면 가릴 것이 없다
        const mix = nb0.filter(c => seoulSide(c) === '섞임');
        return [...(area === '수서' ? su : se), ...mix];
      })();
      const nb = areaPick || nb0;
      //  **운임표에 있는 금액 그대로인 설명(파생 단계 dk 가 작은 것)을 대표역 선호보다 먼저 본다**
      //   (2026-12-09 사용자 결정 "운임표 그대로로 하자" · docs/decisions/073 — 2026-11-17 의 '41,300 은 서울역' 을 뒤집는다).
      //   사용자 승차권: 선도소프트·클로잇 84,800 = 광명–동대구 41,300 + 동대구–서울 43,500 = 551.4km.
      //   종전에는 대표역 필터가 먼저여서 광명 후보(운임표 그대로)가 걷히고 '43,500 의 5% 할인' 이 남아 573.4km 였다.
      //   대표역 선호는 **같은 파생 단계 안에서만** 쓴다 — 서대구(293.1)가 동대구(286.7)를 이기는 것은 그대로 막힌다(060).
      const z0 = top === 2 && nb.some(c => c.dk === 0) ? nb.filter(c => c.dk === 0) : nb;   // 운임표 그대로가 있으면 그것만
      //  **대표역 기본값 — 애매하면 동대구·서울로 본다** (2026-12-11 사용자 규칙:
      //   "우리회사는 동대구역이 기준이고 서울은 서울사무소(무교동 소재)가 기본이야. 애매한거는 일단 동대구-서울로 때려맞추면돼").
      //   026 의 'dk 0 먼저' 를 뒤집지 않는다 — 그 길이 거리를 하나로 모으면 그대로 간다(승차권으로 확인된 길이다 · 078).
      //   거리가 갈려 어차피 확정 못 하는 행에서만, 대표역만 쓰는 후보가 거리를 하나로 모으면 그것으로 때려맞춘다.
      const oneKm = arr => {
        if (!arr.length) return false;
        const k = arr.map(x => x.km), hi = Math.max(...k);
        return hi - Math.min(...k) <= TRIP_A_KM_TOL * hi;
      };
      let z = z0;
      if (top === 2 && !oneKm(z0)) {
        const mo = nb.filter(c => c.main);
        if (oneKm(mo)) z = mo;
      }
      const m0 = z.some(c => c.main), mm = z.filter(c => !!c.main === m0);
      const dkm = Math.min(...mm.map(c => c.dk)), lo = mm.filter(c => c.dk === dkm);
      const t0 = Math.min(...lo.map(tier)), exact = lo.filter(c => tier(c) === t0);
      const kms = exact.map(c => c.km), spread = (Math.max(...kms) - Math.min(...kms)) / Math.max(...kms), c = exact[0];
      const tag = (c.cls !== '일반' ? '(특실 가정)' : '') + (c.seats.length ? '(좌석 종류 가정)' : '') + (c.q === '공식' ? '' : '(거리 추정)');
      //  A 업무상 확정 — "출발지·목적지·교통운임을 대조했을 때 그 구간의 철도를 이용한 게 99.9% 이상 확실한 것"
      //   (2026-11-20 사용자 결정). 99.9% 는 확률로 검증할 수 없으므로 "가정을 하나도 하지 않았다"는 구조 조건으로 번역했다.
      //   배출량 = 거리 × 계수 · 거리 = 구간거리 × 횟수 이고 계수에는 좌석 구분이 없다(설계서 §2.1). 그래서
      //   좌석 종류(입석·자유석·운임표 특실) · 무정차 할증 0.6% · 정차역 할인 0.2%/역은 거리를 바꾸지 않아 A 탈락 사유가 아니다.
      //   거리를 바꾸는 위험은 둘뿐이다 — 구간 오판(①)과 횟수 오판(③). 네 조건을 모두 만족해야 A 다:
      //   ① 구간: 출발·목적 둘 다 도시가 확정되고(장소 사전 confidence high 또는 키워드 규칙) 그 구간과 일치 — 선이동(서울→서울) 예외는 없앴다(가정이므로)
      //   ② 금액: 그 구간의 운임 계열로 설명된다 — 할증·정차역 할인·입석·자유석·운임표 특실 모두 허용하고,
      //      일반실 × 1.4 산식으로 만든 특실 금액(x14)만 배제한다. 그 산식은 코레일 특실 운임표와 대조되지 않은 가정이다(설계서 §11.2-ㄴ)
      //   ③ 횟수: 편도냐 왕복 1회냐가 하나로 정해진다 — 같은 순위의 후보(mm) 전체가 횟수가 같고 거리가 2% 안에서 같다.
      //      왕복 1회(편도 운임 × 2)는 산술이라 가정으로 보지 않고, 왕복 n회(n ≥ 2)는 가정으로 본다(아래 왕복 횟수 판정에서 B 로 내린다)
      //   ④ 거리: 공식 거리표에 있는 구간이다 — 추정 거리(수서·서대구·강릉선)는 탈락
      let seenKey = '';
      const aLabel = (() => {
        if (!(O.length && D.length && top === 2)) return '';          // ① 구간
        if (c.x14) return '';                                          // ② 금액 — 0원 '제외' 행은 x14 키가 없으므로 참거짓으로 본다
        const same = mm.every(x => x.legs === c.legs && Math.abs(x.km - c.km) <= TRIP_A_KM_TOL * Math.max(x.km, c.km));
        if (!same) return '';                                          // ③ 횟수
        if (c.q !== '공식') return '';                                  // ④ 거리
        //  seenKey 는 등급에 쓰지 않는다 — 생성 도구(tools/scope3-trip/build_trip_seen.py)가 파생 금액의 반복 횟수를 세어 라벨 우선순위를 매기는 열쇠다(설계서 §10)
        const der = !c.seats.length && c.dk > 0;
        if (der) seenKey = tripPairKey(c.c1, c.c2) + '|' + period + '|' + f;
        const why = (areaPick ? '방문처 기준 · ' : '')
          + (c.seats.length ? '좌석·할인 종류' : c.cls !== '일반' ? '운임표 특실' : der ? '운임표 · 할증/정차역' : '운임표');
        return 'A 업무상 확정(' + why + ')' + (c.q === '공식' ? '' : '(거리 추정)');   // ④ 때문에 '(거리 추정)' 은 서지 않지만 접미사 규칙은 남긴다
      })();
      const keep = r => { if (seenKey) r.seenKey = seenKey; r.pair = tripPairKey(c.c1, c.c2); return r; };   // seenKey: 생성 도구(tools/scope3-trip/build_trip_seen.py)가 반복 횟수를 세는 열쇠
      if (aLabel) return keep(out('A', aLabel, c.legs, c.km, c.basis, c.x14));
      if (j) return jOut();   // A 가 아니면 기준표 거리가 운임 역산보다 강한 근거다
      if (top === 2) return keep(out('B', 'B 운임표+구간 일치' + tag, c.legs, c.km, c.basis, c.x14));
      if (!od.length && spread <= 0.05) return out('C', 'C 운임표만 일치' + tag, c.legs, c.km, c.basis, c.x14);
    }
    if (j) return jOut();   // 후보가 아예 없을 때도 기준표 거리를 쓴다
    //  **경로표** — 사용자가 승차권으로 확인해 준 '그 금액의 실제 이동경로' 를 쌓아 둔 표(@trip-routes).
    //   라벨(TRIP_LABELS)은 [도시 모음 | 금액] 이 똑같아야 걸리지만, 경로표는 **금액으로 찾고 도시로 거른다**:
    //   경로가 지나는 도시가 이 행의 출발·경유·목적 도시를 **모두 품으면** 그 경로로 본다.
    //   승차권이 보여 준 실제 이동이 그런 모양이기 때문이다 — 61,800 = 오송→서울→오송→동대구 는
    //   양 끝이 세종·대구인데 기록에는 '대구 → 서울' 이라고 적힌다. 끝만 맞춰 보면 영영 못 찾는다.
    //  **거리가 하나로 모일 때만 쓴다** (2026-12-13 사용자 결정 — "(가)로 하는게 맞지").
    //   같은 금액이 여러 경로인 일이 실제로 있었다(84,600 이 586.2·573.4·551.4 세 가지였다 · docs/decisions/078).
    //   거리가 갈리면 **모른다고 두고** D 로 내린다. 긴 쪽·짧은 쪽을 고르면 근거를 댈 수 없다.
    const rts = typeof window !== 'undefined' && window.TRIP_ROUTES;
    if (rts) {
      //  **목적지 글자로 거르지 않는다** — 믿을 수 없다는 것이 승차권으로 드러났다 (2026-12-13).
      //   `동대구-동탄-동대구` 인 행 셋이 목적지에 **'서울'** 이라고 적혀 있다. 동탄은 화성이고 그 경로는
      //   서울을 지나지도 않는다. '수도권에 간다' 는 뜻으로 서울이라 적은 것이다.
      //   그래서 "경로가 적힌 도시를 모두 품어야 한다" 로 거르면 **사용자가 확인해 준 경로가 탈락**한다.
      //  대신 두 가지만 본다 —
      //   ① **출발 도시**는 품어야 한다. 어디서 출발했는지는 사무실 자리라 어긋나지 않는다
      //   ② 그 금액의 **모든 경로가 같은 거리**여야 한다. 하나라도 다르면 모른다고 둔다
      //   ②를 금액 전체로 보는 이유: 도시로 먼저 걸러 한 개만 남기면 '남은 하나' 가 맞는 줄 알게 된다.
      //   64,800 은 대전 경유(446.5)와 동탄 왕복(473.6) 둘 다 실재하고, 둘 다 '대구→서울' 이라 적혀 있다
      const all = rts.items.filter(t => t.fare === f && (!t.period || t.period === period));
      if (all.length) {
        const ks = all.map(t => t.km), lo = Math.min(...ks), hi = Math.max(...ks);
        const t = all.find(x => O.every(c => x.cities.includes(c)));
        if (t && hi - lo <= TRIP_A_KM_TOL * hi) {
          return { ...out('B', 'B 경로표(사용자 확인 경로)', t.legs, t.km, `${t.path} — ${t.basis}`), route: t.id };
        }
        //  갈리면 쓰지 않는다. 무엇 때문에 못 쓰는지는 D 문구가 말해 준다
      }
    }
    // 운임 불일치 — 출발·목적 도시의 구간 거리를 쓰고, 기준 편도 운임의 1.5배 미만이면 편도
    const plain = od.filter(s => s.cls === '일반'), ktx = plain.filter(s => s.train === 'KTX'), L = ktx.length ? ktx : plain;
    if (L.length) {
      //  대표역(동대구·서울)을 부역(서대구·광명·영등포·용산)보다 먼저 본다 — 2026-11-17 사용자 확인("직원들은 대표역을 쓴다").
      //   2026-12-01: 서대구 거리가 연결선 우회로 293.1 이 되어 동대구 286.7 보다 길어졌다. 'km 큰 것' 만 보면
      //   대구–서울 D 행의 기준 구간이 동대구 → 서대구 로 바뀐다. 그건 거리 변경이 의도한 바가 아니다(docs/decisions/060)
      const s = [...L].sort((x, y) => (y.main ? 1 : 0) - (x.main ? 1 : 0) || y.km - x.km || y.fare - x.fare)[0], legs = f < 1.5 * s.fare ? 1 : 2;
      //  **기준 편도 운임의 2.5배를 넘으면 그 구간 왕복으로는 설명이 안 된다** — 세 구간 이상 돈 여정이다
      //   (2026-12-09 · docs/decisions/075). 종전에는 배수를 보지 않고 왕복 2회에서 멈춰 심하게 과소했다:
      //   일주지앤에스 206,600원(기준 편도 17,200 의 12배)을 동대구-부산 왕복 261.4km 로 잡았는데
      //   사용자 확인 실제 거리는 1,408.2km 였다(5.4배 과소).
      //   그 경우 운임 역산을 쓴다 — 사용자가 준 네 건에서 역산이 −0.4%~−4.8% 로 맞았다.
      //   상한은 일수에 맞춘다: 하루에 대구↔서울 왕복(573.4km) 하나를 넘기기 어렵다는 상식 선이다.
      //  **왕복 특실을 다구간으로 오해하지 않는다** — 특실은 같은 거리에 1.4배이므로 일반 편도의 2.8배가 된다.
      //   운임을 1.4 로 나눈 값이 그 구간 왕복 운임과 2% 안으로 맞으면 다구간이 아니라 특실 왕복이다.
      //   예: 122,970 ÷ 1.4 = 87,836 ≈ 동대구↔서울 왕복 87,600(+0.3%) → 573.4km 가 맞고,
      //   역산을 쓰면 810.5km 로 41% 과대가 된다. 1일 출장에 830km 가 찍히던 자리다.
      //   2% 로 좁힌 이유: 5% 로 하면 웨슬리퀘스트 127,100(실제 879.9km)이 +3.6% 로 걸려 573.4km 로 틀린다
      const biz = Math.abs(f / 1.4 / (2 * s.fare) - 1) <= 0.02;
      //  **운임 비례(배수 × 구간거리)는 걷어냈다** (2026-12-13 · docs/decisions/081).
      //   2026-12-11 에 1.2~1.5배 구간을 `배수 × 구간거리` 로 세도록 넣었다가 뺐다. 사용자 판단:
      //   "금액당 거리환산은 너무 추정이라 아닌거 같고." 맞다 — 승차권 22행에 맞춘 비례식이고,
      //   그 구간의 km당 운임이 다른 구간에도 통한다는 근거가 없다. 총량 +1.12t 을 되돌린다.
      if (f >= 2.5 * s.fare && !biz) {
        const cap = TRIP_RT_KM * ((Number(row.days) || 1) + 1);
        return out('D', 'D 추정', 2, tripR1(Math.min(f / TRIP_RATE, cap)),
          `구간 ${s.a}-${s.b} 왕복으로 설명 안 됨(기준 편도 ${s.fare.toLocaleString('ko-KR')} 의 ${(f / s.fare).toFixed(1)}배) — 운임÷km당 운임(151.7원/km)`);
      }
      //  **그 구간을 '이동한 구간' 이라고 적지 않는다** (2026-12-13 · 081). 종전 문구는
      //   `구간 동대구-서울 거리 적용(운임 불일치)` 이었는데, 운임이 안 맞으면 그 구간이 아니다.
      //   사용자 지적: "운임표랑 안맞는 라벨은 무조건 틀린거야." 거리는 그 구간 값을 자리값으로 쓰되,
      //   무엇을 모르는지 문구에 적는다 — 검증자가 이 행을 '미확정' 으로 읽어야 한다.
      return out('D', 'D 추정', legs, tripR1(s.km * legs),
        `교통비 ${f.toLocaleString('ko-KR')} 를 운임표로 설명하지 못함 — 실제 경로 미확인, ${s.a}-${s.b} 거리를 자리값으로 둠(기준 편도 ${s.fare.toLocaleString('ko-KR')})`);
    }
    return out('D', 'D 추정', f < 65000 ? 1 : 2, tripR1(Math.min(f / TRIP_RATE, TRIP_KM_CAP)), '운임÷km당 운임(151.7원/km)');
    };
    //  같은 도시·금액의 승차권 경로(B). 승차권끼리 거리가 5% 안에서 다르면 모른다고 하지 않고 긴 쪽을 쓴다 — B 는 추정이라 허용한다(A 의 오차 0 은 그대로 · 099)
    const nearHit = () => {
      if (!labs || nobiz) return null;
      const cs = [...new Set([...O, ...D])].sort(), k = `${cs.join('|')}|${f}`, inP = t => !t.period || t.period === period;
      const near = cs.length > 1 && !O.some(x => D.includes(x)) ? labs.items.filter(l => l.key === k && inP(l) && !l.noext) : [];
      if (!near.length || !near.every(l => (l.date || l.near) && !l.only && !l.unless)) return null;
      const kms = [...near, ...((window.TRIP_ROUTES || {}).items || []).filter(t => t.fare === f && inP(t))].map(t => t.km);
      const hi = Math.max(...kms), l = near.find(t => t.km === hi);
      if (!l || hi - Math.min(...kms) > 0.05 * hi) return null;
      return { ...out('B', 'B 같은 도시·금액의 승차권 확인 경로', l.legs, l.km, `${l.basis} · 이 행의 승차권은 아님(같은 도시·금액)`), near: l.id };
    };
    const twoCity = () => {
      const t = period === '전' && Number(row.days) >= 2 && [...new Set([...O, ...D])].sort().join('|') === '대구|서울|세종' ? tripTwoCity(f) : null;
      return t && out('B', 'B 서울·오송 왕복 합으로 추정', 4, 897.4, `동대구↔서울 왕복 ${t[0].toLocaleString('ko-KR')} + 동대구↔오송 왕복 ${t[1].toLocaleString('ko-KR')}로 추정. 286.7×2 + 162×2 = 897.4 — 이 행의 승차권은 아님`);
    };
    const r0 = base(f);
    //  승차권에서 본 경로가 운임표만 보고 맞춘 조합(B·C)보다 앞선다 — 77,300 은 '광명+서대구' 로 맞춰 두었는데 승차권은 서울+영등포였다
    if (r0.grade !== 'A') { const h = nearHit(); if (h) return h; }
    if (r0.grade === 'C' || r0.grade === 'D') { const v = tripVia(f, O, D); if (v && period === '전') return out('B', 'B 오송 환승 운임 합', v.legs, v.km, v.basis); }
    if (r0.grade !== 'D') return r0;
    for (let k = 2; k <= 5; k++) {
      if (f % k) continue;
      const rb = base(f / k, true);
      if (/특실/.test(rb.basis) && period === '전' && (nobiz || !TRIP_BIZ_SEEN.has(f / k))) continue;
      if (rb.grade === 'D' || rb.legs !== 2 || !/↔|왕복/.test(rb.basis)) continue;
      const days = Number(row.days) >= 1 ? Math.floor(Number(row.days)) : null, n = Math.min(k, days || 1), check = n < k;
      //  서울과 세종을 함께 간 여러 날 출장은 '할인 왕복 × n' 보다 서울 왕복 + 오송 왕복이 먼저다 — 136,600 을 수서 왕복 2회(할인)로 보았는데
      //   승차권은 서울 43,500×2 + 오송 24,800×2 였다(2026-12-30 · docs/decisions/099)
      if (labs && days >= 2 && /할인/.test(rb.basis)) { const t = twoCity(); if (t) return t; }
      //  왕복 n회(n ≥ 2)는 교통비 배수와 출장 일수로 추론한 것이라 가정이다 — 새 A 정의에서는 A 가 될 수 없다(설계서 §4, 2026-11-20 사용자 결정).
      //   그래서 한 번 왕복이 A 로 서 있어도 등급만 B 로 내린다. 거리(2 × n 회분)는 종전 그대로 두고 승격 경로는 사용자 라벨뿐이다.
      const nKey = rb.pair ? `${rb.pair}|${period}|${f}|×${k}` : '';   // 생성 도구가 '왕복 n회' 조합의 반복 횟수를 세는 열쇠
      const demote = rb.grade === 'A';
      const g = demote ? 'B' : rb.grade, gl = demote ? 'B 운임표+구간 일치' : rb.gradeLabel;
      const r = out(g, gl + (n > 1 ? ` · 왕복 ${n}회` : '') + (check ? ' · 횟수 확인 필요' : ''), 2 * n, tripR1(rb.km * n),
        `${rb.basis} × ${n}회 (교통비 = 왕복 운임 × ${k} · 출장 ${days ? days + '일' : '일수 모름'})`, rb.x14);
      if (check) r.check = true;
      if (demote && !check) r.seenKey = nKey;
      return r;
    }
    //  **그래도 D 면 승차권에서 나온 적 있는 경로로 추정한다** (2026-12-30 사용자 설계 · docs/decisions/099) — 자리값보다 오차가 작다(11.7% → 6.8%).
    //   정확히 맞는 것은 절반 정도라 A 로는 쓰지 않는다
    const key = [...new Set([...O, ...D])].sort().join('|'), split = labs && period === '전' && key.includes('|') ? tripSplit(key, f) : null;
    const sp = period === '전' && !nobiz && key === '대구|서울' ? tripSpecialPair(f) : null;
    if (sp) return out('B', 'B 특실 운임으로 추정', 2, sp.km, sp.basis);
    //  실제로 나온 경로를 아는데 운임표 자리값을 쓸 까닭이 없다 — 41,800 은 승차권 셋이 270.9~288.9 인데 자리값은 324 였다
    const tc = labs ? twoCity() : null;
    if (tc) return tc;
    if (split) return out('D', 'D 추정', split.hi.legs, split.hi.km, `같은 도시·금액의 승차권마다 경로가 달라(${split.lo}~${split.hi.km}km) 확정하지 못함 — 긴 쪽을 자리값으로 둠`);
    const h = labs && period === '전' ? tripPathSeen(key, f) : null;
    if (h) return out('B', 'B 승차권 경로 이력으로 추정', h.legs.length, h.km,
      `${h.legs.map(k => k.replace('|', '-')).join(' + ')} — 같은 구간의 승차권에서 나온 적 있는 경로(${h.n}장)로 추정. 이 행의 승차권은 아님`);
    return r0;
  }
  /* 운임 대조 — 분류(사람·AI·규칙)가 맞는지 교통비로 검산. 장소를 정하는 데는 쓰지 않음(등급 B가 자기 자신을 확인하게 되므로) */
  // 그 금액이 가리키는 도시쌍 — 판정기준표에 있으면 그 구간 하나, 없으면 운임표 금액 그대로인 편도 → 그대로인 같은 구간 왕복 → 정차역 변형 편도 → 변형 왕복 → 두 구간 합 순으로 처음 나오는 것
  function tripFarePairs(fare, ref) {
    const f = Math.round(Number(fare) || 0);
    let p = ref.pairs.get(f);
    if (!p) {
      const keys = new Set(), j = ref.J.get(f);
      if (j?.cities) keys.add(tripPairKey(j.cities[0], j.cities[1]));   // 판정기준표에 있는 금액은 그 구간으로 확정(등급 A) — 다른 후보를 보지 않음
      else {
        // 운임표가 커지면 우연히 같은 금액이 늘어남 → 가장 단순한 설명부터: 편도 운임 하나 → 같은 구간 왕복 → 서로 다른 두 운임의 합
        const two = ref.two.get(f) || [];
        const one = ref.one.get(f) || [], same = two.filter(([x, y]) => x.a === y.a && x.b === y.b), plain = ([x, y]) => !x.dk && !(y || x).dk;
        for (const tier of [one.filter(x => !x.dk), same.filter(plain).map(([x]) => x), one, same.map(([x]) => x), two.map(([x]) => x)]) {
          tier.forEach(s => keys.add(tripPairKey(s.c1, s.c2)));
          if (keys.size) break;
        }
      }
      ref.pairs.set(f, p = [...keys].map(k => k.split('|')));
    }
    return p;
  }
  //  rows : [{ origin, dest, fare }]  →  Map<장소, { hit, votes: { 도시: 건수 } }>
  //  한 행은 양쪽 장소 각각의 증거가 됨: 반대편 도시를 알 때, 그 도시에서 이 운임으로 닿는 곳이 한 군데면 그곳에 한 표
  //  세지 않는 경우 — 반대편을 모름 · 두 장소가 같은 도시(선이동 관행) · 분류된 도시까지의 운임표가 없음 · 경유지
  function tripPlaceEvidence(rows, ref, placeMap) {
    const memo = new Map(), cities = t => { let c = memo.get(t); if (!c) memo.set(t, c = tripCities(t, placeMap)); return c; };
    const ev = new Map();
    const all = ref;
    rows.forEach(r => {
      if (!(Number(r.fare) > 0)) return;
      const ref = tripRefFor(all, r);
      let pairs = null;
      [[r.dest, r.origin], [r.origin, r.dest]].forEach(([u, o]) => {
        if (!u || !o) return;
        const mine = cities(u), other = cities(o);
        if (!other.length || mine.some(c => other.includes(c))) return;
        if (mine.length && !mine.some(c => other.some(k => ref.byCity.has(tripPairKey(c, k))))) return;
        const hits = new Set();
        (pairs ||= tripFarePairs(r.fare, ref)).forEach(([a, b]) => {
          if (other.includes(a) && !other.includes(b)) hits.add(b);
          else if (other.includes(b) && !other.includes(a)) hits.add(a);
        });
        if (hits.size !== 1) return;                    // 운임표에 없거나 후보가 여러 곳이면 증거로 안 씀
        let e = ev.get(u); if (!e) ev.set(u, e = { hit: 0, votes: {} });
        const c = [...hits][0]; e.votes[c] = (e.votes[c] || 0) + 1; e.hit++;
      });
    });
    return ev;
  }
  // 분류(points)와 운임 증거의 대조 — '다름'은 틀렸다는 뜻이 아니라 먼저 볼 곳 (운임표에 없는 구간·다른 곳에서 탄 경우에도 나옴)
  function tripEvidenceMark(points, e) {
    if (!e || !e.hit) return '대조 불가';
    if (!points || !points.length) return '참고';
    const agree = points.reduce((s, c) => s + (e.votes[c] || 0), 0);
    return agree * 2 >= e.hit ? '일치' : e.hit >= 3 ? '다름' : '다름(건수 적음)';
  }
  // 엑셀 한 시트(2차원 배열) → 출장 행 · 양식: 머리글에 출발지·목적지·교통편·교통비, 그 아래 번호가 숫자인 행
  function tripParseSheet(name, grid) {
    const norm = v => String(v ?? '').replace(/\s/g, '');
    const hi = grid.slice(0, 6).findIndex(r => { const h = (r || []).map(norm); return h.includes('출발지') && h.includes('목적지') && h.includes('교통편') && h.includes('교통비'); });
    if (hi < 0) return { rows: [], error: `'${name}' 시트는 출장 양식이 아니에요 (머리글에 출발지·목적지·교통편·교통비가 있어야 해요)` };
    const h = grid[hi].map(norm), col = k => h.indexOf(k);
    // 출장 일수: '일' 칸(머리글이 두 줄이면 아랫줄에 있음) → 없으면 시작일·종료일로 계산 → 그래도 없으면 null(왕복 1회로 봄)
    const h2 = (grid[hi + 1] || []).map(norm), iDay = h.indexOf('일') >= 0 ? h.indexOf('일') : h2.indexOf('일');
    // 출장시작일도 머리글 아랫줄에 있을 수 있다 (2026-11-23 양식: 윗줄 '출장시간' · 아랫줄 '출장시작일')
    const iS = [h, h2].map(x => x.findIndex(v => /시작일/.test(v))).find(i => i >= 0) ?? -1;
    const iEnd = [h, h2].map(x => x.findIndex(v => /종료일/.test(v))).find(i => i >= 0) ?? -1;
    //  '주소(참고용)' — 2026-12-04 양식에 들어온 **출장자 거주지**(읍면동까지). 있으면 읽고 없으면 -1.
    //   '자택'·'관사'·'집' 처럼 적힌 칸을 이 주소로 바꿔 장소를 푼다(docs/decisions/068). 개인정보라 화면·근거에는 남기지 않는다
    //  '사번(가명)' — 고정 할인 명단과 맞춰 보는 데만 쓴다. 화면·근거·저장 행에 넣지 않는다(068)
    const iPid = h.findIndex(v => /^사번/.test(v));
    const iAddr = [h, h2].map(x => x.findIndex(v => /^주소/.test(v))).find(i => i >= 0) ?? -1;
    const c = { o: col('출발지'), v: col('경유지'), d: col('목적지'), m: col('교통편'), f: col('교통비'), s: iS >= 0 ? iS : 1, vi: col('방문처') };
    const toDate = v => {
      if (v instanceof Date) return isNaN(v) ? '' : new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);   // 엑셀 날짜 일련번호
      const m = /(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/.exec(String(v ?? ''));   // 2025-01-02 · 2025.1.2 · 2025년 1월 2일
      return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
    };
    const sheetYear = /^\d{4}$/.test(String(name).trim()) ? String(name).trim() : '';
    const rows = [];
    grid.slice(hi + 1).forEach(r => {
      if (!r || norm(r[c.m]) === '교통편' || !norm(r[c.m])) return;   // 머리글 아랫줄·빈 줄·합계 줄
      const date = toDate(r[c.s]), { fare, note: fareNote } = tripFareOf(r[c.f]);
      // 자료 행인지: 번호가 숫자이거나(첫 양식) 날짜가 읽히면(번호 칸이 없는 양식, 2026-11-23) 자료 행으로 본다
      const seq = Number(String(r[0] ?? '').replace(/,/g, ''));
      if (!(seq > 0) && !date) return;
      const end = iEnd >= 0 ? toDate(r[iEnd]) : '', dn = iDay >= 0 ? Number(String(r[iDay] ?? '').trim() || NaN) : NaN;
      const span = date && end ? Math.round((Date.parse(end) - Date.parse(date)) / 86400000) + 1 : NaN;
      const days = dn >= 1 ? Math.floor(dn) : span >= 1 ? span : null;
      rows.push({ year: sheetYear || date.slice(0, 4), seq: seq > 0 ? seq : null, date, origin: String(r[c.o] ?? '').trim(), via: c.v >= 0 ? String(r[c.v] ?? '').trim() : '',
        dest: String(r[c.d] ?? '').trim(), mode: norm(r[c.m]), fare, fareNote, fareRaw: fareNote === '못 읽음' ? String(r[c.f]).trim() : '', days,
        addr: iAddr >= 0 ? String(r[iAddr] ?? '').trim() : '', pid: iPid >= 0 ? String(r[iPid] ?? '').trim() : '', visit: c.vi >= 0 ? String(r[c.vi] ?? '').trim() : '' });
    });
    return { rows, error: rows.length ? '' : `'${name}' 시트에 출장 행이 없어요` };
  }
  //  results : [{ row, res }] (철도 행만)  →  연도별·월별 합계
  function tripSummarize(results) {
    const byYear = {}, byMonth = {};
    results.forEach(({ row, res }) => {
      const y = byYear[row.year] ||= { n: 0, excluded: 0, A: 0, B: 0, C: 0, D: 0, km: 0, kg: 0, kgD: 0, kgEst: 0, bad: 0 };
      if (res.grade === '제외') { y.excluded++; return; }
      //  거리를 숫자로 내지 못한 행 하나가 그 해 합계 전체를 NaN 으로 만들지 않게 — 빼고 센다
      if (!Number.isFinite(res.km) || !Number.isFinite(res.kg)) { y.bad++; return; }
      y.n++; y[res.grade]++; y.km += res.km; y.kg += res.kg; if (res.grade === 'D') y.kgD += res.kg;
      if (res.grade !== 'A') y.kgEst += res.kg;   // 추정 = B·C·D (화면의 추정 건수와 같은 범위)
      const mk = row.date ? row.date.slice(0, 7) : `${row.year}-00`, m = byMonth[mk] ||= { n: 0, km: 0, kg: 0 };
      m.n++; m.km += res.km; m.kg += res.kg;
    });
    return { byYear, byMonth };
  }
  /* @trip-end */
