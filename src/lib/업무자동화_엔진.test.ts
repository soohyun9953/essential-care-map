import { describe, it, expect } from 'vitest';
import {
  기본_샘플_예약_생성,
  기본_샘플_실행로그_생성,
  Cron_표현식_생성,
  다음_실행시각_계산,
  자연어_예약_해석,
  자동화_업무_코어_실행,
} from './업무자동화_엔진';

describe('업무자동화 엔진 (방안 B 하이브리드)', () => {
  it('6종 도메인 샘플 예약을 생성하며 의료기관 3건·NMC 3건으로 구성된다', () => {
    const samples = 기본_샘플_예약_생성(new Date('2026-12-03T08:00:00+09:00'));
    expect(samples).toHaveLength(6);
    expect(samples.filter((s) => s.페르소나 === 'hospital')).toHaveLength(3);
    expect(samples.filter((s) => s.페르소나 === 'nmc')).toHaveLength(3);
    for (const s of samples) {
      expect(s.다음실행_ISO).toBeTruthy();
      expect(s.cron표현식.split(' ')).toHaveLength(5);
    }
  });

  it('주기 유형별 표준 5필드 Cron 표현식을 정확히 생성한다', () => {
    expect(Cron_표현식_생성('daily', '08:30')).toBe('30 8 * * *');
    expect(Cron_표현식_생성('weekly', '09:00', { 요일: 1 })).toBe('0 9 * * 1');
    expect(Cron_표현식_생성('monthly', '18:00', { 일자: 25 })).toBe('0 18 25 * *');
    expect(Cron_표현식_생성('hourly', '00:00', { 분: 15 })).toBe('15 * * * *');
  });

  it('초후 옵션을 주면 기준시각에서 정확히 지정 초 뒤 ISO 시각을 계산한다', () => {
    const base = new Date('2026-12-03T08:00:00.000Z');
    const next = 다음_실행시각_계산('once', '08:00', { 기준시각: base, 초후: 10 });
    expect(new Date(next).getTime() - base.getTime()).toBe(10_000);
  });

  it('자연어 빠른 예약 입력에서 지역·기관·업무유형·초후 타이머를 자동 파싱한다', () => {
    const parsed1 = 자연어_예약_해석('강원 영월군 필수의료 취약지 진단하고 개선안 보고서 만들어줘 15초 뒤');
    expect(parsed1.대상_시군구).toBe('영월군');
    expect(parsed1.업무유형).toBe('vulnerable_briefing');
    expect(parsed1.초후).toBe(15);

    const parsed2 = 자연어_예약_해석('강원특별자치도 삼척의료원 알리미 공시 14대 회계산식 사전검증 10초 후');
    expect(parsed2.대상_기관명).toContain('삼척의료원');
    expect(parsed2.업무유형).toBe('alimi_accounting_audit');
    expect(parsed2.초후).toBe(10);
  });

  it('6종 샘플 업무 모두 실제 헬스맵2 엔진으로 실행되어 KPI·마크다운 보고서·발송 미리보기를 생성한다', () => {
    const samples = 기본_샘플_예약_생성();
    for (const job of samples) {
      const log = 자동화_업무_코어_실행(job, {
        트리거: 'scheduled',
        실행엔진: 'server_api',
      });
      expect(log.jobId).toBe(job.id);
      expect(log.핵심지표.length).toBeGreaterThanOrEqual(3);
      expect(log.마크다운_보고서.length).toBeGreaterThan(100);
      expect(log.발송_미리보기.제목).toBeTruthy();
      expect(log.한줄요약.length).toBeGreaterThan(10);
    }
  });

  it('초기 샘플 실행 로그 2건을 정상 생성한다', () => {
    const samples = 기본_샘플_예약_생성();
    const initLogs = 기본_샘플_실행로그_생성(samples);
    expect(initLogs).toHaveLength(2);
    expect(initLogs.every((l) => l.읽음 === true)).toBe(true);
  });
});
