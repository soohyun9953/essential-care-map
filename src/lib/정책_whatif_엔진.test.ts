import { describe, it, expect } from 'vitest';
import {
  지역_정책_시뮬레이션_실행,
  자연어_시나리오_파싱,
  전국_예산배분_시뮬레이션_실행,
} from './정책_whatif_엔진';
import { 전국_시군구_진단_데이터 } from './시군구_데이터셋';

describe('정책 What-If 시뮬레이션 샌드박스 엔진', () => {
  const 영월 = 전국_시군구_진단_데이터.find((r) => r.시군구명 === '영월군')!;

  it('투입이 0일 때는 Baseline과 시뮬레이션 취약도 점수가 동일하다', () => {
    const res = 지역_정책_시뮬레이션_실행({
      시군구코드: 영월.시군구코드,
      기관명: '강원특별자치도 영월의료원',
      기능보강_투자액_억: 0,
      필수전문의_증원_명: 0,
      분만소아_24시보강: false,
      CP_추가도입_개수: 0,
      퇴원돌봄_연계강화_퍼센트: 0,
    });

    expect(res.예상_취약도점수).toBe(res.현재_취약도점수);
    expect(res.취약도_개선폭).toBe(0);
    expect(res.신포괄_연간증가_만원).toBe(0);
  });

  it('기능보강·전문의·분만보강·CP 추가 투입 시 취약도가 완화되고 자체충족률·신포괄 가산이 증가한다', () => {
    const res = 지역_정책_시뮬레이션_실행({
      시군구코드: 영월.시군구코드,
      기관명: '강원특별자치도 영월의료원',
      기능보강_투자액_억: 60,
      필수전문의_증원_명: 3,
      분만소아_24시보강: true,
      CP_추가도입_개수: 5,
      퇴원돌봄_연계강화_퍼센트: 20,
    });

    expect(res.예상_취약도점수).toBeLessThan(res.현재_취약도점수);
    expect(res.취약도_개선폭).toBeGreaterThan(0);
    expect(res.예상_자체충족률).toBeGreaterThan(res.현재_자체충족률);
    expect(res.신포괄_연간증가_만원).toBeGreaterThan(0);
    expect(res.레이더_차트데이터).toHaveLength(5);
    expect(res.마크다운_보고서).toContain('시뮬레이션 가정');
  });

  it('자연어 시나리오 문장에서 시군구·투자액·전문의·분만보강·CP 개수를 파싱한다', () => {
    const { 입력, 해석요약 } = 자연어_시나리오_파싱(
      '삼척시 75억 투자하고 전문의 4명 배치, 분만실 24시간 보강하고 CP 6개 돌봄 20% 강화',
      {
        시군구코드: 영월.시군구코드,
        기능보강_투자액_억: 20,
        필수전문의_증원_명: 1,
        분만소아_24시보강: false,
        CP_추가도입_개수: 0,
        퇴원돌봄_연계강화_퍼센트: 0,
      }
    );

    expect(입력.기능보강_투자액_억).toBe(75);
    expect(입력.필수전문의_증원_명).toBe(4);
    expect(입력.분만소아_24시보강).toBe(true);
    expect(입력.CP_추가도입_개수).toBe(6);
    expect(입력.퇴원돌봄_연계강화_퍼센트).toBe(20);
    expect(해석요약.length).toBeGreaterThanOrEqual(5);
  });

  it('NMC 전국 기능보강 예산배분 시뮬레이션은 총예산이 기관별로 배분되고 3대 표준전략 비교를 반환한다', () => {
    const res = 전국_예산배분_시뮬레이션_실행(500, 10, { 수요: 60, 활용: 20, 유지비: 20 });

    expect(res.사용자전략.기관별배분목록).toHaveLength(10);
    expect(res.표준전략비교).toHaveLength(3);
    const 배분합 = res.사용자전략.기관별배분목록.reduce((s, r) => s + r.추천배분액_억, 0);
    expect(배분합).toBeGreaterThan(495);
    expect(배분합).toBeLessThan(505);
    expect(res.사용자전략.평균_취약도_개선폭).toBeGreaterThan(0);
    expect(res.마크다운_보고서).toContain('NMC 전국 기능보강 예산 배분 What-If');
  });
});
