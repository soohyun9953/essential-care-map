// 공공의료정보시스템 업무담당자 포털: 외부 공식 사이트 4곳의 연결 정보
// - 주소 출처: 공공보건의료지원센터(www.ppm.or.kr) 첫 화면의 관련 사이트 링크, 2026-12-30 접속 확인
// - 메뉴 이름은 각 사이트 첫 화면에 표시된 상단 메뉴 그대로 옮김
// - 메뉴 url은 직접 열리는 주소가 확인된 것만 둔다 (없으면 이름만 표시하고 첫 화면으로 연결)

export type 대외포털_사이트_키 = 'cp' | 'resource' | 'management' | 'healthmap';

export interface 대외포털_메뉴 {
  이름: string;
  url?: string;
}

export interface 대외포털_사이트 {
  키: 대외포털_사이트_키;
  이름: string; // 메뉴에 쓰는 짧은 이름
  정식명칭: string; // 사이트에 표시된 이름
  url: string;
  설명: string;
  로그인_전용: boolean; // 첫 화면부터 로그인이 필요한 사이트
  // true면 새 창 대신 이 플랫폼 화면 안에 표시한다. 켜기 전에 확인할 것:
  // - 사이트가 X-Frame-Options 등으로 막으면 빈 화면이 된다 (헬스맵: SAMEORIGIN으로 차단, 2026-12-30 확인)
  // - 화면 안에서는 브라우저가 그 사이트의 로그인 쿠키를 막으므로 로그인이 필요한 업무는 새 창에서 해야 한다
  화면_안에_표시: boolean;
  메뉴: 대외포털_메뉴[];
  관련_서브탭_ids: string[]; // 이 플랫폼에서 같은 업무를 다루는 서브탭
}

export const 대외포털_이름 = '공공의료정보시스템 업무담당자 포털';

export const 대외포털_사이트_목록: 대외포털_사이트[] = [
  {
    키: 'cp',
    이름: 'CP모니터링',
    정식명칭: '공공의료 CP 모니터링',
    url: 'https://www.pubcp.or.kr/introduce/intro.do',
    설명: '공공의료 표준진료지침(CP) 조회와 병원별 CP 운영 지표 모니터링',
    로그인_전용: false,
    화면_안에_표시: true,
    메뉴: [{ 이름: '공공의료 CP 소개' }, { 이름: 'CP 기본정보' }, { 이름: '통합모니터링' }, { 이름: '업무지원' }],
    관련_서브탭_ids: ['2-4'],
  },
  {
    키: 'resource',
    이름: '자원관리',
    정식명칭: '공공병원 자원관리시스템',
    url: 'https://www.pubrm.or.kr/main/mainForm.do',
    설명: '지방의료원·적십자병원의 인력·시설·장비 현황과 기능보강 사업 관리',
    로그인_전용: false,
    화면_안에_표시: false,
    메뉴: [{ 이름: '사업소개' }, { 이름: '시설 장비 정보 관리' }, { 이름: '사업 관리' }, { 이름: '정보 광장' }],
    관련_서브탭_ids: ['3-2', '2-3'],
  },
  {
    키: 'management',
    이름: '경영모니터링',
    정식명칭: '지역거점공공병원 경영정보 모니터링',
    url: 'https://www.pubhos.or.kr/',
    설명: '지역거점공공병원의 경영정보 모니터링',
    로그인_전용: true,
    화면_안에_표시: false,
    메뉴: [],
    관련_서브탭_ids: ['2-3', '3-3'],
  },
  {
    키: 'healthmap',
    이름: '헬스맵',
    정식명칭: '헬스맵(HMAP)',
    url: 'https://www.healthmap.or.kr/',
    설명: '지역별 의료 통계지표의 지도 조회와 공공의료기관용 지역진단',
    로그인_전용: false,
    화면_안에_표시: false,
    메뉴: [
      { 이름: '서비스 소개', url: 'https://www.healthmap.or.kr/introduce/info' },
      { 이름: '지역지표 지도로 보기', url: 'https://www.healthmap.or.kr/indicator/' },
      { 이름: '스마트 진단 서비스', url: 'https://www.healthmap.or.kr/smartDiagnosis/' },
      { 이름: '통계지도 활용', url: 'https://www.healthmap.or.kr/report/map' },
      { 이름: '정보 광장', url: 'https://www.healthmap.or.kr/board/board?BOARD_ID=1' },
    ],
    관련_서브탭_ids: ['2-2', '3-1'],
  },
];
