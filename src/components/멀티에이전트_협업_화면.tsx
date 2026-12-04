'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Bot,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ArrowRight,
  FileDown,
  Clock,
  Sliders,
  Sparkles,
  BookOpen,
  Building2,
  MapPin,
  Cpu,
  Layers,
  Terminal,
  Check,
} from 'lucide-react';
import {
  멀티에이전트_미션_프리셋_목록,
  멀티에이전트_오케스트레이션_실행,
  type 멀티에이전트_미션_프리셋,
  type 멀티에이전트_미션_유형,
  type 멀티에이전트_페르소나,
  type 멀티에이전트_실행_결과,
  type 에이전트_단계_결과,
} from '@/lib/멀티에이전트_엔진';
import { 전국_시군구_진단_데이터 } from '@/lib/시군구_데이터셋';
import { 알리미_기관_공시_목록 } from '@/lib/알리미_경영공시_데이터셋';
import { 알리미_소재지 } from '@/lib/알리미_경영지표';
import { API키_불러오기 } from '@/lib/API키_저장소';
import { use업무자동화 } from '@/context/업무자동화_컨텍스트';

interface 멀티에이전트_협업_화면_Props {
  defaultPersona?: 멀티에이전트_페르소나;
  onOpenWhatIfSimulator?: (regionCode: string, hospitalName: string) => void;
}

const 색상_테마_스타일: Record<
  에이전트_단계_결과['colorTheme'],
  {
    ring: string;
    bg: string;
    badge: string;
    iconText: string;
    border: string;
  }
> = {
  blue: {
    ring: 'ring-blue-500/40',
    bg: 'bg-blue-50/70 dark:bg-blue-950/30',
    badge: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200',
    iconText: 'text-blue-600 dark:text-blue-400',
    border: 'border-blue-200 dark:border-blue-800',
  },
  emerald: {
    ring: 'ring-emerald-500/40',
    bg: 'bg-emerald-50/70 dark:bg-emerald-950/30',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    border: 'border-emerald-200 dark:border-emerald-800',
  },
  amber: {
    ring: 'ring-amber-500/40',
    bg: 'bg-amber-50/70 dark:bg-amber-950/30',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
    iconText: 'text-amber-600 dark:text-amber-400',
    border: 'border-amber-200 dark:border-amber-800',
  },
  violet: {
    ring: 'ring-violet-500/40',
    bg: 'bg-violet-50/70 dark:bg-violet-950/30',
    badge: 'bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200',
    iconText: 'text-violet-600 dark:text-violet-400',
    border: 'border-violet-200 dark:border-violet-800',
  },
};

const KPI_강조_클래스 = (강조?: 'normal' | 'good' | 'warn' | 'danger') => {
  switch (강조) {
    case 'danger':
      return 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800';
    case 'warn':
      return 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800';
    case 'good':
      return 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800';
    default:
      return 'text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700';
  }
};

export function 멀티에이전트_협업_화면({
  defaultPersona = 'hospital',
  onOpenWhatIfSimulator,
}: 멀티에이전트_협업_화면_Props) {
  const { createJob, onOpenAutomationCenter } = use업무자동화();

  const [personaFilter, setPersonaFilter] = useState<'all' | 멀티에이전트_페르소나>('all');
  const [selectedMissionId, setSelectedMissionId] = useState<멀티에이전트_미션_유형>(
    defaultPersona === 'nmc' ? 'nmc_investment_brief' : 'grant_package'
  );
  const [activePersona, setActivePersona] = useState<멀티에이전트_페르소나>(defaultPersona);

  const 기본지역 = useMemo(
    () => 전국_시군구_진단_데이터.find((r) => r.시군구명 === '영월군') ?? 전국_시군구_진단_데이터[0],
    []
  );
  const [selectedRegionCode, setSelectedRegionCode] = useState<string>(기본지역.시군구코드);
  const [regionQuery, setRegionQuery] = useState<string>('');
  const [selectedHospital, setSelectedHospital] = useState<string>('강원특별자치도 영월의료원');
  const [goalText, setGoalText] = useState<string>(
    멀티에이전트_미션_프리셋_목록[0].기본_지시문
  );

  // 실행 상태 및 실시간 단계 reveal 상태
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [activeStage, setActiveStage] = useState<number>(0); // 0: 대기, 1~4: 실행 중 단계, 5: 전체 완료
  const [result, setResult] = useState<멀티에이전트_실행_결과 | null>(null);
  const [focusedAgentIdx, setFocusedAgentIdx] = useState<number>(0);
  const [activeOutputTab, setActiveOutputTab] = useState<'agents' | 'handoff' | 'report'>('agents');
  const [isDownloadingHwpx, setIsDownloadingHwpx] = useState<boolean>(false);
  const [scheduledSuccessMsg, setScheduledSuccessMsg] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const filteredPresets = useMemo(() => {
    if (personaFilter === 'all') return 멀티에이전트_미션_프리셋_목록;
    return 멀티에이전트_미션_프리셋_목록.filter((p) => p.페르소나 === personaFilter);
  }, [personaFilter]);

  const filteredRegions = useMemo(() => {
    const q = regionQuery.trim();
    if (!q) return 전국_시군구_진단_데이터.slice(0, 60);
    return 전국_시군구_진단_데이터.filter(
      (r) => r.시군구명.includes(q) || r.시도명.includes(q)
    ).slice(0, 60);
  }, [regionQuery]);

  const selectedRegionObj = useMemo(
    () =>
      전국_시군구_진단_데이터.find((r) => r.시군구코드 === selectedRegionCode) ?? 기본지역,
    [selectedRegionCode, 기본지역]
  );

  const handleSelectPreset = (preset: 멀티에이전트_미션_프리셋) => {
    setSelectedMissionId(preset.id);
    setActivePersona(preset.페르소나);
    setGoalText(preset.기본_지시문);
    const region = 전국_시군구_진단_데이터.find((r) => r.시군구명 === preset.기본_시군구);
    if (region) setSelectedRegionCode(region.시군구코드);
    setSelectedHospital(preset.기본_기관명);
  };

  const handleHospitalChange = (hospitalName: string) => {
    setSelectedHospital(hospitalName);
    const inst = 알리미_기관_공시_목록.find((h) => h.기관명 === hospitalName);
    if (inst) {
      const loc = 알리미_소재지(inst);
      if (loc) {
        const reg = 전국_시군구_진단_데이터.find(
          (r) => r.시도명 === loc.시도명 && r.시군구명 === loc.시군구명
        );
        if (reg) setSelectedRegionCode(reg.시군구코드);
      }
    }
  };

  const handleRunOrchestration = async () => {
    if (!goalText.trim() || isRunning) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    setIsRunning(true);
    setResult(null);
    setScheduledSuccessMsg(null);
    setActiveStage(1);
    setActiveOutputTab('agents');
    setFocusedAgentIdx(0);

    const payload = {
      미션유형: selectedMissionId,
      페르소나: activePersona,
      대상_시군구코드: selectedRegionCode,
      대상_기관명: selectedHospital,
      목표_지시문: goalText.trim(),
    };

    // 서버 API 호출 (331쪽 원문 RAG + Gemini 전략 보강 포함), 실패 시 내장 엔진 fallback
    let finalData: 멀티에이전트_실행_결과;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const savedKey = API키_불러오기('google_gemini_api_key');
      if (savedKey) headers['x-gemini-api-key'] = savedKey;

      const res = await fetch('/api/multi-agent/run', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { ok: boolean; result?: 멀티에이전트_실행_결과 };
      if (!json.ok || !json.result) throw new Error('응답 형식 오류');
      finalData = json.result;
    } catch {
      finalData = 멀티에이전트_오케스트레이션_실행(payload, {
        실행엔진: 'client_fallback',
      });
    }

    // 4개 에이전트가 순차적으로 실행·핸드오프되는 과정을 시각적으로 단계별 표현
    setResult(finalData);
    const stepDelays = [420, 880, 1340, 1800];
    stepDelays.forEach((delay, idx) => {
      const t = window.setTimeout(() => {
        const nextStage = idx + 2; // 2, 3, 4, 5(완료)
        setActiveStage(nextStage);
        setFocusedAgentIdx(Math.min(idx + 1, 3));
        if (nextStage === 5) {
          setIsRunning(false);
        }
      }, delay);
      timersRef.current.push(t);
    });
  };

  const handleDownloadHwpx = async () => {
    if (!result || isDownloadingHwpx) return;
    setIsDownloadingHwpx(true);
    try {
      const res = await fetch('/api/report/hwpx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `[멀티에이전트 협업] ${result.미션제목}`,
          fileName: `멀티에이전트_${result.대상_지역라벨.replace(/\s+/g, '_')}_종합보고서.hwpx`,
          markdownContent: result.최종_마크다운_보고서,
        }),
      });
      if (!res.ok) throw new Error('HWPX 생성 실패');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `멀티에이전트_${result.대상_지역라벨.replace(/\s+/g, '_')}_종합보고서.hwpx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // HWPX 실패 시 마크다운 다운로드 fallback
      const blob = new Blob([result.최종_마크다운_보고서], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `멀티에이전트_${result.대상_지역라벨.replace(/\s+/g, '_')}_종합보고서.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setIsDownloadingHwpx(false);
    }
  };

  const handleRegisterAutomation = () => {
    if (!result) return;
    const regParts = result.대상_지역라벨.split(' ');
    createJob(
      {
        제목: result.예약추천_제목,
        설명: `멀티 에이전트 협업 결과(${result.미션제목}) 정기 자동 추적`,
        페르소나: result.페르소나,
        업무유형: result.페르소나 === 'nmc' ? 'vulnerable_briefing' : 'custom_ai_report',
        대상_시도: regParts[0] || '강원특별자치도',
        대상_시군구: regParts.slice(1).join(' ') || '영월군',
        대상_기관명: result.대상_기관명,
        사용자_지시문: result.예약추천_지시문,
        주기유형: 'weekly',
        실행시각: '08:30',
        요일: 1,
        알림채널: ['portal', 'hwpx_ready'],
        수신자: result.페르소나 === 'nmc' ? 'NMC 정책기획팀' : `${result.대상_기관명} 기획조정실`,
      },
      false
    );
    setScheduledSuccessMsg(
      `"${result.예약추천_제목}" 업무가 AI 예약 자동화 스케줄러(매주 월 08:30)에 등록되었습니다.`
    );
  };

  const visibleSteps = useMemo(() => {
    if (!result) return [];
    if (activeStage >= 5) return result.단계결과;
    return result.단계결과.slice(0, Math.max(0, activeStage));
  }, [result, activeStage]);

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* 상단 히어로 & ISP AS-IS vs TO-BE 배너 */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 shadow-xl border border-indigo-500/30">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-semibold">
              <Bot className="w-3.5 h-3.5" />
              <span>ISP TO-BE 차세대 AI 오케스트레이션 · 목표 기반 원스톱 협업</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              AI 멀티 에이전트 협업 워크플로우 센터
            </h1>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              예약 자동화(2-7·3-5)가 <strong className="text-sky-300">시간 기반 정기 실행</strong>이라면,
              멀티 에이전트 협업은 <strong className="text-violet-300">목표 1줄 입력만으로</strong>{' '}
              진단·경영·지침(331쪽 RAG)·공문서 4개 전문 AI가 실제 탑재 데이터를 주고받으며 최종 HWPX 보고서까지 완성하는
              통합 플랫폼 비전을 시연합니다.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 shrink-0">
            <div className="rounded-2xl bg-white/5 border border-white/10 px-3.5 py-2.5">
              <div className="text-[11px] text-rose-300 font-semibold">AS-IS (분절 업무)</div>
              <div className="text-xs text-slate-200 mt-0.5 leading-snug">
                헬스맵·알리미·신포괄·지침 PDF를<br />담당자가 개별 조회 후 수기 취합
              </div>
            </div>
            <div className="rounded-2xl bg-indigo-500/20 border border-indigo-400/40 px-3.5 py-2.5">
              <div className="text-[11px] text-emerald-300 font-semibold">TO-BE (멀티 에이전트)</div>
              <div className="text-xs text-white mt-0.5 leading-snug">
                4개 전문 AI가 순차 핸드오프 협업<br />근거 출처 + HWPX 초안 원클릭 완성
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 메인 2열 워크벤치 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* 좌측: 미션 설정 & 실행 컨트롤러 (5 cols) */}
        <div className="xl:col-span-5 space-y-4">
          {/* 1. 대표 미션 프리셋 */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                1. 협업 미션 프리셋 선택
              </h2>
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
                {(['all', 'hospital', 'nmc'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setPersonaFilter(tab)}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      personaFilter === tab
                        ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {tab === 'all' ? '전체' : tab === 'hospital' ? '의료기관' : '중앙·NMC'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {filteredPresets.map((preset) => {
                const isSelected = selectedMissionId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 bg-slate-50/50 dark:bg-slate-950/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          preset.페르소나 === 'nmc'
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200'
                            : 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-200'
                        }`}
                      >
                        {preset.페르소나 === 'nmc' ? '③ NMC·복지부' : '② 의료기관'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {preset.참여_에이전트_요약.length}개 에이전트
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {preset.제목}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      {preset.설명}
                    </p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {preset.참여_에이전트_요약.map((a) => (
                        <span
                          key={a}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        >
                          {a}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. 대상 지역·기관 & 목표 지시문 */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              2. 대상 범위 및 목표 지시문
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-blue-500" />
                  대상 공공병원 (알리미 42개소)
                </label>
                <select
                  value={selectedHospital}
                  onChange={(e) => handleHospitalChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {알리미_기관_공시_목록.map((h) => (
                    <option key={h.기관명} value={h.기관명}>
                      {h.기관명}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  대상 시군구 (250개 진단 DB)
                </label>
                <input
                  type="text"
                  value={regionQuery}
                  onChange={(e) => setRegionQuery(e.target.value)}
                  placeholder="지역 검색 (예: 영월, 삼척, 진안)"
                  className="w-full mb-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-800 dark:text-slate-100"
                />
                <select
                  value={selectedRegionCode}
                  onChange={(e) => setSelectedRegionCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {!filteredRegions.some((r) => r.시군구코드 === selectedRegionObj.시군구코드) && (
                    <option value={selectedRegionObj.시군구코드}>
                      {selectedRegionObj.시도명} {selectedRegionObj.시군구명}
                    </option>
                  )}
                  {filteredRegions.map((r) => (
                    <option key={r.시군구코드} value={r.시군구코드}>
                      {r.시도명} {r.시군구명}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  코디네이터에게 전달할 목표 (자유 수정 가능)
                </label>
                <button
                  type="button"
                  onClick={() => setSelectedMissionId('custom_mission')}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  자유 입력 모드
                </button>
              </div>
              <textarea
                rows={3}
                value={goalText}
                onChange={(e) => setGoalText(e.target.value)}
                placeholder="예: 영월의료원 2027 기능보강 공모 대응 패키지와 신포괄 가산 확대 방안을 통합 작성해줘"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleRunOrchestration}
                disabled={isRunning || !goalText.trim()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 shadow-md transition cursor-pointer"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>4개 에이전트 협업 실행 중 ({Math.min(activeStage, 4)}/4)...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>멀티 에이전트 원스톱 협업 실행</span>
                  </>
                )}
              </button>
              {result && !isRunning && (
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setActiveStage(0);
                    setScheduledSuccessMsg(null);
                  }}
                  title="결과 초기화"
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 우측: 실시간 오케스트레이션 파이프라인 & 결과 뷰 (7 cols) */}
        <div className="xl:col-span-7 space-y-4">
          {/* 오케스트레이션 진행 파이프라인 카드 */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  실시간 멀티 에이전트 오케스트레이션 파이프라인
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  코디네이터가 목표를 4단계로 분해하고, 각 전문 AI가 실데이터 엔진 결과를 다음 에이전트에 핸드오프합니다.
                </p>
              </div>
              {result && activeStage >= 5 && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    협업 완료 ({(result.총소요시간_ms / 1000).toFixed(1)}초
                    {result.AI모델 ? ` · ${result.AI모델}` : ' · 실데이터+RAG'})
                  </span>
                </div>
              )}
            </div>

            {/* 4단계 스텝퍼 노드 */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              {[
                { idx: 1, label: 'Agent 1', title: '진단·DW 분석', sub: '취약지·OD·2030' },
                { idx: 2, label: 'Agent 2', title: '경영·투자 분석', sub: '알리미·회계·신포괄' },
                { idx: 3, label: 'Agent 3', title: '지침·심사 검증', sub: '331p RAG·100점표' },
                { idx: 4, label: 'Agent 4', title: '공문서 종합', sub: '실행과제·HWPX' },
              ].map((node, i) => {
                const isDone = activeStage > node.idx;
                const isActive = isRunning && activeStage === node.idx;
                const isFocused = result && focusedAgentIdx === i && activeStage > node.idx;
                return (
                  <button
                    key={node.idx}
                    type="button"
                    disabled={!isDone}
                    onClick={() => {
                      if (isDone) {
                        setFocusedAgentIdx(i);
                        setActiveOutputTab('agents');
                      }
                    }}
                    className={`relative rounded-xl p-3 border text-left transition ${
                      isFocused
                        ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 ring-2 ring-indigo-500/30 cursor-pointer'
                        : isDone
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 hover:border-indigo-400 cursor-pointer'
                        : isActive
                        ? 'border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/30 animate-pulse'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        {node.label}
                      </span>
                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      ) : isActive ? (
                        <Loader2 className="w-4 h-4 text-indigo-600 animate-spin" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-700" />
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{node.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{node.sub}</div>
                  </button>
                );
              })}
            </div>

            {/* 실행 전 안내 빈 상태 */}
            {!result && !isRunning && (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-8 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                  <Bot className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  좌측에서 미션 프리셋 또는 목표를 선택한 뒤 실행 버튼을 눌러주세요
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  실행 시 250개 시군구 진단 엔진, 2024 환자 유출입 OD, 알리미 42개소 결산공시,
                  14대 회계산식, 신포괄 CP 산식, 2026 책임의료기관 331쪽 원문 RAG가 실시간 연동됩니다.
                </p>
              </div>
            )}
          </div>

          {/* 실행 결과 본문 영역 */}
          {result && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              {/* 종합 KPI 요약 바 */}
              {activeStage >= 5 && (
                <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {result.종합_핵심지표.map((kpi) => (
                      <div
                        key={kpi.라벨}
                        className={`rounded-xl border px-3 py-2 ${KPI_강조_클래스(kpi.강조)}`}
                      >
                        <div className="text-[11px] opacity-80">{kpi.라벨}</div>
                        <div className="text-sm font-extrabold mt-0.5 truncate">{kpi.값}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 출력 탭 전환 */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1">
                  {[
                    { id: 'agents', label: '에이전트별 상세 분석', icon: Bot },
                    { id: 'handoff', label: '핸드오프·실행 로그', icon: Terminal },
                    { id: 'report', label: '최종 종합 보고서', icon: BookOpen },
                  ].map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveOutputTab(t.id as typeof activeOutputTab)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition cursor-pointer ${
                          activeOutputTab === t.id
                            ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300'
                            : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pb-2">
                  대상: <strong className="text-slate-800 dark:text-slate-200">{result.대상_지역라벨}</strong> ·{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{result.대상_기관명}</strong>
                </div>
              </div>

              {/* 탭 1: 에이전트별 상세 카드 */}
              {activeOutputTab === 'agents' && (
                <div className="p-5 space-y-4">
                  {visibleSteps.map((step) => {
                    const theme = 색상_테마_스타일[step.colorTheme];
                    return (
                      <div
                        key={step.agentId}
                        className={`rounded-2xl border p-4 space-y-3 ${theme.bg} ${theme.border}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${theme.badge}`}>
                                STEP {step.stepIndex}
                              </span>
                              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                                {step.agentName}
                              </h3>
                              {step.상태 === 'warning' ? (
                                <AlertTriangle className="w-4 h-4 text-amber-500" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                              )}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              {step.roleTitle}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {step.호출엔진목록.map((eng) => (
                              <span
                                key={eng}
                                className="text-[10px] px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                              >
                                {eng}
                              </span>
                            ))}
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed bg-white/80 dark:bg-slate-900/70 rounded-xl p-3 border border-slate-200/70 dark:border-slate-800">
                          {step.핵심요약}
                        </p>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {step.핵심지표.map((kpi) => (
                            <div
                              key={kpi.라벨}
                              className={`rounded-xl border px-2.5 py-2 ${KPI_강조_클래스(kpi.강조)}`}
                            >
                              <div className="text-[10px] opacity-80">{kpi.라벨}</div>
                              <div className="text-xs font-extrabold mt-0.5 truncate">{kpi.값}</div>
                            </div>
                          ))}
                        </div>

                        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                          {step.발견사항.map((f, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {f}
                            </li>
                          ))}
                        </ul>

                        {/* 서버 RAG 331쪽 원문 발췌 (Agent 3) */}
                        {step.지침발췌 && step.지침발췌.length > 0 && (
                          <div className="rounded-xl bg-white/90 dark:bg-slate-900/90 border border-amber-200 dark:border-amber-800 p-3 space-y-2">
                            <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                              <BookOpen className="w-3.5 h-3.5" />
                              「2026년 책임의료기관 통합 사업 안내」 331쪽 원문 RAG 근거 발췌
                            </div>
                            <div className="space-y-1.5">
                              {step.지침발췌.map((g) => (
                                <div
                                  key={g.번호}
                                  className="text-[11px] text-slate-700 dark:text-slate-300 bg-amber-50/50 dark:bg-amber-950/30 rounded-lg p-2 border border-amber-100 dark:border-amber-900/50"
                                >
                                  <div className="font-bold text-amber-900 dark:text-amber-200 mb-0.5">
                                    [{g.번호}] {g.쪽_표시} · {g.구분}
                                  </div>
                                  <div className="line-clamp-3 leading-relaxed">{g.발췌}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {step.핸드오프_대상 && step.핸드오프_메시지 && (
                          <div className="flex items-center gap-2 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-white/80 dark:bg-slate-900/80 rounded-lg px-3 py-1.5 border border-indigo-200/70 dark:border-indigo-800/70">
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              <strong>{step.핸드오프_대상}</strong>로 전달: {step.핸드오프_메시지}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 탭 2: 핸드오프 & 실행 로그 콘솔 */}
              {activeOutputTab === 'handoff' && (
                <div className="p-5 space-y-3">
                  <div className="rounded-xl bg-slate-950 text-slate-100 p-4 font-mono text-xs space-y-3 overflow-x-auto">
                    <div className="text-indigo-400 font-bold">
                      [ORCHESTRATOR] Run ID: {result.runId} | Engine: {result.실행엔진}
                    </div>
                    {visibleSteps.map((step) => (
                      <div key={step.agentId} className="space-y-1 border-l-2 border-slate-700 pl-3">
                        <div className="text-emerald-400 font-bold">
                          ▶ STEP {step.stepIndex} · {step.agentName} ({step.소요시간_ms}ms)
                        </div>
                        {step.실행로그.map((line, i) => (
                          <div key={i} className="text-slate-300">
                            · {line}
                          </div>
                        ))}
                        {step.핸드오프_메시지 && (
                          <div className="text-amber-300">
                            ↳ HANDOFF → {step.핸드오프_메시지}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 탭 3: 최종 종합 보고서 */}
              {activeOutputTab === 'report' && (
                <div className="p-5 space-y-4">
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      우선 실행과제 (Action Plan)
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {result.우선_실행과제.map((task) => (
                        <div
                          key={task.순위}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-3 flex items-start gap-3"
                        >
                          <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {task.순위}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              {task.제목}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              [{task.담당영역}] · 근거: {task.근거}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-800 dark:text-slate-200 leading-relaxed max-h-[420px] overflow-y-auto font-sans">
                    {result.최종_마크다운_보고서}
                  </pre>
                </div>
              )}

              {/* 하단 원클릭 연동 액션 바 */}
              {activeStage >= 5 && (
                <div className="px-5 py-4 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleDownloadHwpx}
                      disabled={isDownloadingHwpx}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs transition cursor-pointer"
                    >
                      {isDownloadingHwpx ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5" />
                      )}
                      <span>HWPX 종합 보고서 다운로드</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRegisterAutomation}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white shadow-xs transition cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>AI 예약 스케줄러에 정기 추적 등록</span>
                    </button>

                    {onOpenWhatIfSimulator && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenWhatIfSimulator(result.대상_시군구코드, result.대상_기관명)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>정책 What-If 시뮬레이터로 효과 검증 →</span>
                      </button>
                    )}
                  </div>

                  {scheduledSuccessMsg && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 px-3 py-2 text-xs text-sky-800 dark:text-sky-200">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Check className="w-3.5 h-3.5 text-sky-600" />
                        {scheduledSuccessMsg}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenAutomationCenter(result.페르소나)}
                        className="text-xs font-bold underline hover:text-sky-600 cursor-pointer"
                      >
                        예약 스케줄러 열기 →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
