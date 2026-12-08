import { describe, it, expect } from 'vitest';
import { 페르소나_목록, 오분류_교정_내역, 서브탭_찾기, 메뉴_소속_서브탭 } from './페르소나_메뉴_구조';
import { 신규_메뉴_구조_데이터, 레거시_AS_IS_메뉴_데이터 } from '@/components/대상자별_좌측_사이드바';

const AS_IS_ids = new Set(레거시_AS_IS_메뉴_데이터.map((m) => m.id));

describe('3대 사용자 그룹 메뉴 구조', () => {
  it('대국민 4 · 의료기관 9 · NMC 7, 서브탭 id는 그룹 번호로 시작하고 중복이 없다', () => {
    expect(페르소나_목록.map((p) => p.서브탭.length)).toEqual([4, 9, 7]);
    const ids = 페르소나_목록.flatMap((p, i) => p.서브탭.map((s) => {
      expect(s.id.startsWith(`${i + 1}-`)).toBe(true);
      return s.id;
    }));
    expect(new Set(ids).size).toBe(20);
  });

  it('좌측 사이드바(신규_메뉴_구조_데이터)는 상단/중앙 페르소나 서브탭과 100% 동일하게 20개로 일치한다', () => {
    expect(신규_메뉴_구조_데이터.map((g) => g.menus.length)).toEqual([4, 9, 7]);
    const sidebarSubtabIds = 신규_메뉴_구조_데이터.flatMap((g) => g.menus.map((m) => m.subtabId));
    const personaSubtabIds = 페르소나_목록.flatMap((p) => p.서브탭.map((s) => s.id));
    expect(sidebarSubtabIds).toEqual(personaSubtabIds);
  });

  it('AS-IS 메뉴 id는 모두 실제 레거시 데이터에 있고, 모든 AS-IS 메뉴가 TO-BE 어딘가에 대응된다', () => {
    const 참조 = new Set(페르소나_목록.flatMap((p) => p.서브탭.flatMap((s) => s.as_is_메뉴_ids)));
    참조.forEach((id) => expect(AS_IS_ids.has(id), id).toBe(true));
    AS_IS_ids.forEach((id) => expect(참조.has(id), `미대응 AS-IS 메뉴 ${id}`).toBe(true));
  });

  it('준비 중 서브탭만 전용 안내 화면을 쓰고, 구현된 서브탭은 실제 화면으로 연결된다', () => {
    for (const p of 페르소나_목록)
      for (const s of p.서브탭) {
        if (s.상태 === '준비 중') expect(s.대상).toEqual({ 종류: '전용화면', 화면: '준비중' });
        else expect(s.대상.종류 === '워크스페이스' || (s.대상.종류 === '전용화면' && s.대상.화면 !== '준비중')).toBe(true);
      }
  });

  it('오분류 교정 내역은 6건이며 TO-BE·AS-IS 대상이 모두 실재한다', () => {
    expect(오분류_교정_내역).toHaveLength(6);
    for (const c of 오분류_교정_내역) {
      for (const t of c.to_be.split('·')) expect(서브탭_찾기(t.trim()), t).not.toBeNull();
      for (const id of c.as_is_메뉴_ids) expect(AS_IS_ids.has(id), id).toBe(true);
    }
  });
});

describe('기존 화면 → 소속 사용자 그룹 서브탭 (홈 배너)', () => {
  const 메뉴_id = (ws: string, sub?: string) =>
    레거시_AS_IS_메뉴_데이터.find((m) => m.workspace === ws && (m.subtab ?? undefined) === sub)?.id ?? '';

  it('운영평가 대시보드는 ③ 3-3, 시행계획 AI 평가는 ③ 3-4, 5종 진단보고서·병원진단은 ② 2-3에 속한다', () => {
    expect(메뉴_소속_서브탭(메뉴_id('medical_institution', 'operation_eval'))?.서브탭.id).toBe('3-3');
    expect(메뉴_소속_서브탭(메뉴_id('policy_planning', 'evaluation'))?.서브탭.id).toBe('3-4');
    expect(메뉴_소속_서브탭(메뉴_id('hospital_ai_diagnosis', 'profile_report'))?.서브탭.id).toBe('2-3');
    expect(메뉴_소속_서브탭(메뉴_id('hospital_ai_diagnosis', 'diagnosis'))?.서브탭.id).toBe('2-3');
  });

  it('퇴원환자 돌봄자원 AI 매칭은 ② 2-1로 연결된다', () => {
    expect(메뉴_소속_서브탭('mn_04_07')?.서브탭.id).toBe('2-1');
  });

  it('환자 의료이용 유출입 OD 분석은 ② 2-2로 연결된다', () => {
    expect(메뉴_소속_서브탭('mn_01_04')?.서브탭.id).toBe('2-2');
  });

  it('지역비교(mn_01_05), 미래수요(mn_02_02), AI정책대안(mn_03_01), 사업계획(mn_03_02)은 의료기관 우선 시 ② 2-2에 속한다', () => {
    expect(메뉴_소속_서브탭('mn_01_05', 'hospital')?.서브탭.id).toBe('2-2');
    expect(메뉴_소속_서브탭('mn_02_02', 'hospital')?.서브탭.id).toBe('2-2');
    expect(메뉴_소속_서브탭('mn_03_01', 'hospital')?.서브탭.id).toBe('2-2');
    expect(메뉴_소속_서브탭('mn_03_02', 'hospital')?.서브탭.id).toBe('2-2');
  });

  it('신포괄수가 정책가산 인센티브 계산기는 ② 2-4에 속한다', () => {
    expect(메뉴_소속_서브탭('mn_04_04')?.서브탭.id).toBe('2-4');
  });

  it('여러 서브탭에 걸친 메뉴는 우선 그룹에서 먼저 찾는다 (알리미 공시: 대국민 1-3, NMC 3-3)', () => {
    expect(메뉴_소속_서브탭('mn_04_08')?.서브탭.id).toBe('1-3');
    expect(메뉴_소속_서브탭('mn_04_08', 'nmc')?.서브탭.id).toBe('3-3');
  });

  it('active_subtab_id가 주어지면 사이드바 20개 메뉴 중 오직 일치하는 1개만 활성화된다 (다중 선택 방지)', () => {
    const allMenus = 신규_메뉴_구조_데이터.flatMap((g) => g.menus);
    expect(allMenus).toHaveLength(20);

    for (const target of allMenus) {
      const activeId = target.subtabId;
      const activeCount = allMenus.filter((item) => {
        // 사이드바의 활성화 판별 로직과 동일
        return activeId
          ? item.subtabId === activeId
          : item.workspace !== 'persona_page' && item.workspace === target.workspace;
      }).length;

      expect(activeCount).toBe(1);
    }
  });
});
