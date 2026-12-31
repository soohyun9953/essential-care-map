import { describe, it, expect } from 'vitest';
import { 대외포털_사이트_목록 } from './대외포털_구조';
import { 서브탭_찾기 } from './페르소나_메뉴_구조';

describe('업무담당자 포털 연결 정보', () => {
  it('CP모니터링·자원관리·경영모니터링·헬스맵 4곳을 순서대로 제공한다', () => {
    expect(대외포털_사이트_목록.map((s) => s.이름)).toEqual(['CP모니터링', '자원관리', '경영모니터링', '헬스맵']);
  });

  it('모든 주소는 https이고, 하위 메뉴 주소는 그 사이트 안의 주소다', () => {
    for (const s of 대외포털_사이트_목록) {
      const 본사이트 = new URL(s.url);
      expect(본사이트.protocol, s.이름).toBe('https:');
      for (const m of s.메뉴) if (m.url) expect(new URL(m.url).origin, m.이름).toBe(본사이트.origin);
    }
    expect(new Set(대외포털_사이트_목록.map((s) => s.url)).size).toBe(4);
  });

  it('화면 안에 표시하는 곳은 CP모니터링뿐이다 (헬스맵은 사이트가 막고, 로그인 전용 사이트는 화면 안에서 로그인할 수 없다)', () => {
    expect(대외포털_사이트_목록.filter((s) => s.화면_안에_표시).map((s) => s.키)).toEqual(['cp']);
  });

  it('관련 화면으로 연결한 서브탭이 모두 실재한다', () => {
    for (const s of 대외포털_사이트_목록)
      for (const id of s.관련_서브탭_ids) expect(서브탭_찾기(id), `${s.이름} → ${id}`).not.toBeNull();
  });
});
