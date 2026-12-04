import { describe, it, expect } from 'vitest';
import {
  멀티에이전트_오케스트레이션_실행,
  멀티에이전트_미션_프리셋_목록,
  목표문장_대상_추출,
} from './멀티에이전트_엔진';

describe('멀티 에이전트 협업 워크플로우 엔진', () => {
  it('자유 목표 문장에서 대상 시군구와 지방의료원을 자동 인식한다', () => {
    const res = 목표문장_대상_추출('삼척의료원 경영개선 및 분만 취약 해소 보고서 작성해줘');
    expect(res.기관명).toContain('삼척');
    expect(res.시군구코드).toBeTruthy();
  });

  it('의료기관 기능보강 공모 프리셋 실행 시 4개 에이전트 단계·핸드오프·보고서를 생성한다', () => {
    const preset = 멀티에이전트_미션_프리셋_목록[0];
    const result = 멀티에이전트_오케스트레이션_실행({
      미션유형: preset.id,
      페르소나: 'hospital',
      목표_지시문: preset.기본_지시문,
    });

    expect(result.단계결과).toHaveLength(4);
    expect(result.단계결과[0].핸드오프_메시지).toBeTruthy();
    expect(result.단계결과[1].핸드오프_메시지).toBeTruthy();
    expect(result.단계결과[2].핸드오프_메시지).toBeTruthy();
    expect(result.단계결과[3].핸드오프_메시지).toBeNull();
    expect(result.우선_실행과제.length).toBeGreaterThanOrEqual(3);
    expect(result.최종_마크다운_보고서).toContain('AI 멀티 에이전트 협업 종합 보고서');
  });

  it('NMC 전국 투자배분 프리셋 실행 시 전국 취약지 집계와 투자 우선순위 TOP 5를 포함한다', () => {
    const preset = 멀티에이전트_미션_프리셋_목록.find((p) => p.id === 'nmc_investment_brief')!;
    const result = 멀티에이전트_오케스트레이션_실행(
      {
        미션유형: preset.id,
        페르소나: 'nmc',
        목표_지시문: preset.기본_지시문,
      },
      {
        실행엔진: 'server_api',
        지침근거목록: [
          {
            번호: 1,
            쪽_표시: '본문 16쪽',
            구분: 'PART Ⅰ',
            발췌: '책임의료기관 필수보건의료 협력사업 추진 근거 테스트 발췌',
            점수: 4.5,
          },
        ],
      }
    );

    expect(result.실행엔진).toBe('server_api');
    expect(result.단계결과[2].지침발췌).toHaveLength(1);
    expect(result.최종_마크다운_보고서).toContain('본문 16쪽');
    expect(result.단계결과[1].발견사항[0]).toContain('투자 우선순위 TOP 5');
  });
});
