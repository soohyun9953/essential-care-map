'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Sliders,
  Sparkles,
  TrendingDown,
  TrendingUp,
  FileDown,
  BookmarkPlus,
  Trash2,
  Building2,
  MapPin,
  Info,
  Scale,
  Loader2,
  CheckCircle2,
  Bot,
  Wand2,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  지역_정책_시뮬레이션_실행,
  자연어_시나리오_파싱,
  전국_예산배분_시뮬레이션_실행,
  지역_WhatIf_프리셋_목록,
  NMC_배분_전략_프리셋,
  시뮬레이션_가정_안내,
  type 지역_WhatIf_입력,
  type 지역_WhatIf_결과,
} from '@/lib/정책_whatif_엔진';
import { 전국_시군구_진단_데이터 } from '@/lib/시군구_데이터셋';
import { 알리미_기관_공시_목록 } from '@/lib/알리미_경영공시_데이터셋';
import { 알리미_소재지 } from '@/lib/알리미_경영지표';
import type { 취약도_등급 } from '@/lib/필수의료_타입';

interface 정책_whatif_시뮬레이터_화면_Props {
  defaultTab?: 'regional' | 'national';
  initialRegionCode?: string;
  initialHospitalName?: string;
  onOpenMultiAgent?: () => void;
}

interface 저장된_시나리오_스냅샷 {
  id: string;
  이름: string;
  결과: 지역_WhatIf_결과;
}

const 등급_배지_스타일 = (등급: 취약도_등급) => {
  switch (등급) {
    case '심각':
      return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800';
    case '취약':
      return 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-800';
    case '관찰':
      return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800';
    case '정상':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800';
  }
};

export function 정책_whatif_시뮬레이터_화면({
  defaultTab = 'regional',
  initialRegionCode,
  initialHospitalName,
  onOpenMultiAgent,
}: 정책_whatif_시뮬레이터_화면_Props) {
  const [activeTab, setActiveTab] = useState<'regional' | 'national'>(defaultTab);
  const [showAssumptions, setShowAssumptions] = useState<boolean>(false);
  const [isDownloadingHwpx, setIsDownloadingHwpx] = useState<boolean>(false);

  // =========================================================================
  // TAB 1: 지역·기관 기능보강 What-If 상태
  // =========================================================================
  const 기본지역 = useMemo(
    () => 전국_시군구_진단_데이터.find((r) => r.시군구명 === '영월군') ?? 전국_시군구_진단_데이터[0],
    []
  );
  const [regionQuery, setRegionQuery] = useState<string>('');
  const [regionalInput, setRegionalInput] = useState<지역_WhatIf_입력>({
    시군구코드: initialRegionCode || 기본지역.시군구코드,
    기관명: initialHospitalName || '강원특별자치도 영월의료원',
    기능보강_투자액_억: 45,
    필수전문의_증원_명: 3,
    분만소아_24시보강: true,
    CP_추가도입_개수: 4,
    퇴원돌봄_연계강화_퍼센트: 15,
  });

  useEffect(() => {
    if (initialRegionCode) {
      setRegionalInput((prev) => ({
        ...prev,
        시군구코드: initialRegionCode,
        기관명: initialHospitalName || prev.기관명,
      }));
      setActiveTab('regional');
    }
  }, [initialRegionCode, initialHospitalName]);

  const [nlPrompt, setNlPrompt] = useState<string>('');
  const [nlFeedback, setNlFeedback] = useState<string[] | null>(null);
  const [snapshots, setSnapshots] = useState<저장된_시나리오_스냅샷[]>([]);

  const regionalResult = useMemo(
    () => 지역_정책_시뮬레이션_실행(regionalInput),
    [regionalInput]
  );

  const filteredRegions = useMemo(() => {
    const q = regionQuery.trim();
    if (!q) return 전국_시군구_진단_데이터.slice(0, 60);
    return 전국_시군구_진단_데이터.filter(
      (r) => r.시군구명.includes(q) || r.시도명.includes(q)
    ).slice(0, 60);
  }, [regionQuery]);

  const selectedRegionObj = useMemo(
    () =>
      전국_시군구_진단_데이터.find((r) => r.시군구코드 === regionalInput.시군구코드) ?? 기본지역,
    [regionalInput.시군구코드, 기본지역]
  );

  const handleApplyNaturalLanguage = (sampleText?: string) => {
    const text = (sampleText ?? nlPrompt).trim();
    if (!text) return;
    if (sampleText) setNlPrompt(sampleText);
    const { 입력, 해석요약 } = 자연어_시나리오_파싱(text, regionalInput);
    setRegionalInput(입력);
    setNlFeedback(해석요약);
  };

  const handleSaveSnapshot = () => {
    const label = `안 ${String.fromCharCode(65 + snapshots.length)} (${regionalResult.지역라벨.split(' ').pop()} · ${regionalInput.기능보강_투자액_억}억/${regionalInput.필수전문의_증원_명}명)`;
    setSnapshots((prev) => [
      ...prev.slice(-3),
      { id: `snap_${Date.now()}`, 이름: label, 결과: regionalResult },
    ]);
  };

  const handleHospitalSelect = (hospitalName: string) => {
    const inst = 알리미_기관_공시_목록.find((h) => h.기관명 === hospitalName);
    let nextCode = regionalInput.시군구코드;
    if (inst) {
      const loc = 알리미_소재지(inst);
      if (loc) {
        const reg = 전국_시군구_진단_데이터.find(
          (r) => r.시도명 === loc.시도명 && r.시군구명 === loc.시군구명
        );
        if (reg) nextCode = reg.시군구코드;
      }
    }
    setRegionalInput((prev) => ({ ...prev, 기관명: hospitalName, 시군구코드: nextCode }));
  };

  // =========================================================================
  // TAB 2: NMC 전국 기능보강 예산 배분 What-If 상태
  // =========================================================================
  const [totalBudget, setTotalBudget] = useState<number>(500);
  const [targetCount, setTargetCount] = useState<number>(10);
  const [weights, setWeights] = useState<{ 수요: number; 활용: number; 유지비: number }>({
    수요: 55,
    활용: 25,
    유지비: 20,
  });

  const nationalResult = useMemo(
    () => 전국_예산배분_시뮬레이션_실행(totalBudget, targetCount, weights),
    [totalBudget, targetCount, weights]
  );

  const strategyChartData = useMemo(() => {
    return [
      {
        전략: '현재 설정',
        평균취약도개선: nationalResult.사용자전략.평균_취약도_개선폭,
        등급완화기관수: nationalResult.사용자전략.등급완화_기관수 * 3, // 차트 시각적 균형용 스케일 없이 별도 축 대신 원본표시
        등급완화_원본: nationalResult.사용자전략.등급완화_기관수,
        백억당개선합: nationalResult.사용자전략.예산100억당_취약도개선합,
      },
      ...nationalResult.표준전략비교.map((s) => ({
        전략: s.전략명.replace('형', ''),
        평균취약도개선: s.평균_취약도_개선폭,
        등급완화_원본: s.등급완화_기관수,
        백억당개선합: s.예산100억당_취약도개선합,
      })),
    ];
  }, [nationalResult]);

  // 공통 HWPX 보고서 다운로드
  const handleDownloadHwpx = async () => {
    if (isDownloadingHwpx) return;
    setIsDownloadingHwpx(true);
    const isRegional = activeTab === 'regional';
    const title = isRegional
      ? `[정책 What-If 시뮬레이션] ${regionalResult.지역라벨} · ${regionalResult.연계기관명}`
      : `[NMC 전국 기능보강 예산배분 What-If] 총 ${totalBudget}억 원 배분 분석`;
    const fileName = isRegional
      ? `정책WhatIf_${regionalResult.지역라벨.replace(/\s+/g, '_')}.hwpx`
      : `NMC_예산배분_WhatIf_${totalBudget}억.hwpx`;
    const markdownContent = isRegional
      ? regionalResult.마크다운_보고서
      : nationalResult.마크다운_보고서;

    try {
      const res = await fetch('/api/report/hwpx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, fileName, markdownContent }),
      });
      if (!res.ok) throw new Error('HWPX 실패');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      const blob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName.replace('.hwpx', '.md');
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setIsDownloadingHwpx(false);
    }
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* 상단 히어로 배너 */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white p-6 shadow-xl border border-emerald-500/30">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold">
              <Sliders className="w-3.5 h-3.5" />
              <span>ISP TO-BE 과학적 정책 의사결정 · Data-Driven Policy Sandbox</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              정책 &ldquo;What-If&rdquo; 시뮬레이션 샌드박스
            </h1>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              예산·전문의·24시간 분만/소아·CP 도입 또는 전국 기능보강 배분 전략을 바꾸면{' '}
              <strong className="text-emerald-300">취약지 등급·자체충족률(RI)·신포괄 정책가산액·수혜 인구</strong>가
              어떻게 달라지는지 실데이터 기준선(Baseline) 위에서 즉시 시뮬레이션하고 비교합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAssumptions((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-emerald-300" />
              <span>산출 근거·가정 모형 {showAssumptions ? '접기' : '보기'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadHwpx}
              disabled={isDownloadingHwpx}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shadow-md cursor-pointer"
            >
              {isDownloadingHwpx ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span>시뮬레이션 HWPX 다운로드</span>
            </button>
          </div>
        </div>

        {/* 모형 투명성 안내 (접기/펼치기) */}
        {showAssumptions && (
          <div className="mt-4 rounded-2xl bg-black/30 border border-emerald-400/30 p-4 text-xs text-slate-200 space-y-1.5">
            <div className="font-bold text-emerald-300 mb-1">
              투명성 원칙: 실데이터 기준선(Baseline) vs 플랫폼 시뮬레이션 가정 모형(What-If)
            </div>
            {시뮬레이션_가정_안내.map((line, i) => (
              <div key={i} className="leading-relaxed">
                • {line}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2대 샌드박스 모드 전환 탭 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl bg-slate-100 dark:bg-slate-800/80 p-1 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setActiveTab('regional')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeTab === 'regional'
                ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>① 지역·공공병원 기능보강 What-If</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('national')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeTab === 'national'
                ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Scale className="w-4 h-4" />
            <span>② NMC 전국 기능보강 예산배분 전략 What-If</span>
          </button>
        </div>

        {onOpenMultiAgent && (
          <button
            type="button"
            onClick={onOpenMultiAgent}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>멀티 에이전트 협업 워크플로우로 이동 →</span>
          </button>
        )}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: 지역·기관 기능보강 What-If 샌드박스                           */}
      {/* =================================================================== */}
      {activeTab === 'regional' && (
        <div className="space-y-6">
          {/* 자연어 시나리오 입력 바 */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Wand2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={nlPrompt}
                  onChange={(e) => setNlPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleApplyNaturalLanguage();
                  }}
                  placeholder='자연어로 가정 입력 (예: "영월군에 60억 투자하고 전문의 3명 배치, 분만실 24시간 보강하고 CP 5개 늘리면?")'
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <button
                type="button"
                onClick={() => handleApplyNaturalLanguage()}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>시나리오 즉시 적용</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400 font-semibold">빠른 예시:</span>
              {[
                '영월군에 50억 투자하고 전문의 3명 배치, 분만실 보강',
                '삼척시 80억 기능보강 의사 4명 CP 6개 돌봄 25%',
                '진안군 30억 투자 의사 2명 분만 24시간 보강',
              ].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => handleApplyNaturalLanguage(ex)}
                  className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-300 transition cursor-pointer"
                >
                  &ldquo;{ex}&rdquo;
                </button>
              ))}
            </div>
            {nlFeedback && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="font-bold">자연어 자동 반영:</span>
                {nlFeedback.map((item, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* 좌측: 정책 레버 컨트롤 패널 (5 cols) */}
            <div className="xl:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  정책 투입 레버 설정
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setRegionalInput((prev) => ({
                      ...prev,
                      기능보강_투자액_억: 0,
                      필수전문의_증원_명: 0,
                      분만소아_24시보강: false,
                      CP_추가도입_개수: 0,
                      퇴원돌봄_연계강화_퍼센트: 0,
                    }))
                  }
                  className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  기준선 초기화
                </button>
              </div>

              {/* 지역·기관 선택 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-blue-500" />
                    연계 공공병원
                  </label>
                  <select
                    value={regionalInput.기관명 || ''}
                    onChange={(e) => handleHospitalSelect(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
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
                    대상 시군구
                  </label>
                  <input
                    type="text"
                    value={regionQuery}
                    onChange={(e) => setRegionQuery(e.target.value)}
                    placeholder="시군구 필터..."
                    className="w-full mb-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 text-[11px]"
                  />
                  <select
                    value={regionalInput.시군구코드}
                    onChange={(e) =>
                      setRegionalInput((prev) => ({ ...prev, 시군구코드: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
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

              {/* 원클릭 정책 프리셋 3종 */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  원클릭 정책 패키지 프리셋
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {지역_WhatIf_프리셋_목록.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setRegionalInput((prev) => ({
                          ...prev,
                          ...p.입력,
                        }))
                      }
                      className="text-left rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 bg-slate-50/70 dark:bg-slate-950/40 px-3 py-2 transition cursor-pointer"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{p.라벨}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{p.설명}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 5대 조절 슬라이더 */}
              <div className="space-y-4 pt-1 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-700 dark:text-slate-300">기능보강 시설·장비 투자액</span>
                    <span className="text-emerald-700 dark:text-emerald-300 font-extrabold">
                      {regionalInput.기능보강_투자액_억}억 원
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    step={5}
                    value={regionalInput.기능보강_투자액_억}
                    onChange={(e) =>
                      setRegionalInput((prev) => ({
                        ...prev,
                        기능보강_투자액_억: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>0억</span>
                    <span>75억</span>
                    <span>150억</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-700 dark:text-slate-300">필수 전문의(응급·분만·소아) 추가 배치</span>
                    <span className="text-blue-700 dark:text-blue-300 font-extrabold">
                      +{regionalInput.필수전문의_증원_명}명
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={1}
                    value={regionalInput.필수전문의_증원_명}
                    onChange={(e) =>
                      setRegionalInput((prev) => ({
                        ...prev,
                        필수전문의_증원_명: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>0명</span>
                    <span>3명</span>
                    <span>6명</span>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 bg-slate-50/70 dark:bg-slate-950/40">
                  <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      분만실·소아과 24시간 운영 보강
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      분만 접근성 및 60분 내 분만 이용률 집중 개선
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={regionalInput.분만소아_24시보강}
                    onChange={(e) =>
                      setRegionalInput((prev) => ({
                        ...prev,
                        분만소아_24시보강: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-700 dark:text-slate-300">신포괄 표준진료지침(CP) 추가 도입</span>
                    <span className="text-indigo-700 dark:text-indigo-300 font-extrabold">
                      +{regionalInput.CP_추가도입_개수}개 질환
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={regionalInput.CP_추가도입_개수}
                    onChange={(e) =>
                      setRegionalInput((prev) => ({
                        ...prev,
                        CP_추가도입_개수: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-700 dark:text-slate-300">퇴원환자 돌봄연계 강화율</span>
                    <span className="text-violet-700 dark:text-violet-300 font-extrabold">
                      +{regionalInput.퇴원돌봄_연계강화_퍼센트}%p
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={5}
                    value={regionalInput.퇴원돌봄_연계강화_퍼센트}
                    onChange={(e) =>
                      setRegionalInput((prev) => ({
                        ...prev,
                        퇴원돌봄_연계강화_퍼센트: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-violet-600 cursor-pointer"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveSnapshot}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition cursor-pointer"
              >
                <BookmarkPlus className="w-4 h-4" />
                <span>현재 조건을 비교 스냅샷으로 저장 ({snapshots.length}/4)</span>
              </button>
            </div>

            {/* 우측: 실시간 시뮬레이션 결과 대시보드 (7 cols) */}
            <div className="xl:col-span-7 space-y-5">
              {/* 한줄 요약 & 등급 변화 하이라이트 */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {regionalResult.지역라벨} (인구 {regionalResult.인구수.toLocaleString()}명) ·{' '}
                      {regionalResult.연계기관명}
                    </div>
                    <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                      실시간 정책 투입 전/후 시뮬레이션 결과
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full border ${등급_배지_스타일(regionalResult.현재_등급)}`}
                    >
                      현재: {regionalResult.현재_등급}
                    </span>
                    <span className="text-slate-400 font-bold">→</span>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full border ${등급_배지_스타일(regionalResult.예상_등급)}`}
                    >
                      예상: {regionalResult.예상_등급}
                    </span>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-3.5 leading-relaxed">
                  {regionalResult.요약문장}
                </p>

                {/* 핵심 KPI 4종 */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/60 dark:bg-slate-950/40">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">종합 취약도 점수</div>
                    <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {regionalResult.현재_취약도점수} →{' '}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {regionalResult.예상_취약도점수}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-0.5 mt-0.5">
                      <TrendingDown className="w-3 h-3" />
                      -{regionalResult.취약도_개선폭}점 완화
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/60 dark:bg-slate-950/40">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">관내 자체충족률(RI)</div>
                    <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {regionalResult.현재_자체충족률}% →{' '}
                      <span className="text-blue-600 dark:text-blue-400">
                        {regionalResult.예상_자체충족률}%
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-blue-600 dark:text-blue-400 inline-flex items-center gap-0.5 mt-0.5">
                      <TrendingUp className="w-3 h-3" />+
                      {Math.round((regionalResult.예상_자체충족률 - regionalResult.현재_자체충족률) * 10) / 10}%p
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/60 dark:bg-slate-950/40">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">신포괄 추가 가산(연)</div>
                    <div className="text-lg font-extrabold text-indigo-700 dark:text-indigo-300 mt-0.5">
                      +{regionalResult.신포괄_연간증가_만원.toLocaleString()}만
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      5년 누적 약 {regionalResult.신포괄_5년누적증가_억}억
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/60 dark:bg-slate-950/40">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">투자 10억당 개선효율</div>
                    <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {regionalResult.투자10억당_취약도개선}점
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      분만: {regionalResult.현재_분만등급 ?? '미해당'} →{' '}
                      {regionalResult.예상_분만등급 ?? '해소'}
                    </div>
                  </div>
                </div>
              </div>

              {/* 시각화 2종: 레이더 차트 + 전/후 세부 비교표 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                    5대 지역완결 안전도 프로파일 (높을수록 양호)
                  </div>
                  <div className="h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={regionalResult.레이더_차트데이터}>
                        <PolarGrid stroke="#cbd5e1" />
                        <PolarAngleAxis dataKey="영역" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 10 }} />
                        <Radar
                          name="현재 (Baseline)"
                          dataKey="현재"
                          stroke="#94a3b8"
                          fill="#94a3b8"
                          fillOpacity={0.35}
                        />
                        <Radar
                          name="투입 후 (What-If)"
                          dataKey="시뮬레이션"
                          stroke="#10b981"
                          fill="#10b981"
                          fillOpacity={0.45}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Tooltip />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                    핵심 지표 전/후 정량 비교표
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2 text-left font-semibold">지표</th>
                          <th className="py-2 text-right font-semibold">현재</th>
                          <th className="py-2 text-right font-semibold">What-If</th>
                          <th className="py-2 text-right font-semibold">변화</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {regionalResult.세부지표비교.map((m) => {
                          const isPositive =
                            m.개선방향 === '낮을수록좋음' ? m.변화량 < 0 : m.변화량 > 0;
                          return (
                            <tr key={m.라벨}>
                              <td className="py-2 font-medium text-slate-700 dark:text-slate-300">
                                {m.라벨}
                              </td>
                              <td className="py-2 text-right text-slate-500">
                                {m.현재값.toLocaleString()}
                                {m.단위}
                              </td>
                              <td className="py-2 text-right font-bold text-slate-900 dark:text-white">
                                {m.시뮬레이션값.toLocaleString()}
                                {m.단위}
                              </td>
                              <td
                                className={`py-2 text-right font-bold ${
                                  isPositive
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-400'
                                }`}
                              >
                                {m.변화량 > 0 ? '+' : ''}
                                {m.변화량.toLocaleString()}
                                {m.단위}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* 시나리오 스냅샷 나란히 비교표 */}
              {snapshots.length > 0 && (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      저장된 정책 대안 나란히 비교 (기재부·복지부 보고용)
                    </div>
                    <button
                      type="button"
                      onClick={() => setSnapshots([])}
                      className="text-[11px] text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      전체 삭제
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                          <th className="px-3 py-2 text-left">시나리오</th>
                          <th className="px-3 py-2 text-right">기능보강</th>
                          <th className="px-3 py-2 text-right">전문의</th>
                          <th className="px-3 py-2 text-right">취약도 변화</th>
                          <th className="px-3 py-2 text-center">등급</th>
                          <th className="px-3 py-2 text-right">자체충족률</th>
                          <th className="px-3 py-2 text-right">신포괄 추가(연)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {snapshots.map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">
                              {s.이름}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {s.결과.입력.기능보강_투자액_억}억
                            </td>
                            <td className="px-3 py-2 text-right">
                              +{s.결과.입력.필수전문의_증원_명}명
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-emerald-600 dark:text-emerald-400">
                              {s.결과.현재_취약도점수} → {s.결과.예상_취약도점수} (-
                              {s.결과.취약도_개선폭})
                            </td>
                            <td className="px-3 py-2 text-center">
                              {s.결과.현재_등급} → <strong>{s.결과.예상_등급}</strong>
                            </td>
                            <td className="px-3 py-2 text-right">
                              {s.결과.예상_자체충족률}%
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-indigo-600 dark:text-indigo-400">
                              +{s.결과.신포괄_연간증가_만원.toLocaleString()}만
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: NMC 전국 기능보강 예산 배분 전략 What-If 샌드박스             */}
      {/* =================================================================== */}
      {activeTab === 'national' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* 좌측: 전국 예산·가중치 컨트롤러 (4 cols) */}
          <div className="xl:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              전국 기능보강 예산·배분 가중치 설정
            </h2>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-slate-700 dark:text-slate-300">총 투입 예산 규모</span>
                  <span className="text-indigo-700 dark:text-indigo-300 font-extrabold">
                    {totalBudget.toLocaleString()}억 원
                  </span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={1500}
                  step={50}
                  value={totalBudget}
                  onChange={(e) => setTotalBudget(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>100억</span>
                  <span>500억</span>
                  <span>1,500억</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-slate-700 dark:text-slate-300">집중 지원 지방의료원 수</span>
                  <span className="text-emerald-700 dark:text-emerald-300 font-extrabold">
                    상위 {targetCount}개소
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={25}
                  step={1}
                  value={targetCount}
                  onChange={(e) => setTargetCount(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                3대 표준 정책 전략 프리셋
              </div>
              {NMC_배분_전략_프리셋.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setWeights({ ...preset.가중치 })}
                  className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 bg-slate-50/70 dark:bg-slate-950/40 p-3 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {preset.이름}
                    </span>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                      수요 {preset.가중치.수요} · 활용 {preset.가중치.활용} · 유지비{' '}
                      {preset.가중치.유지비}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {preset.설명}
                  </div>
                </button>
              ))}
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                가중치 직접 미세 조정 (알리미 공시 실데이터 기준)
              </div>
              {(
                [
                  { key: '수요', label: '지역 취약수요 가중치', accent: 'accent-rose-600' },
                  { key: '활용', label: '자체충족·활용률 가중치', accent: 'accent-blue-600' },
                  { key: '유지비', label: '유지비 재정건전성 가중치', accent: 'accent-emerald-600' },
                ] as const
              ).map((axis) => (
                <div key={axis.key}>
                  <div className="flex justify-between text-xs font-semibold mb-0.5">
                    <span className="text-slate-700 dark:text-slate-300">{axis.label}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {weights[axis.key]}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={weights[axis.key]}
                    onChange={(e) =>
                      setWeights((prev) => ({ ...prev, [axis.key]: Number(e.target.value) }))
                    }
                    className={`w-full ${axis.accent} cursor-pointer`}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 우측: 전략 동시 비교 차트 + 기관별 배분안 TOP N (8 cols) */}
          <div className="xl:col-span-8 space-y-5">
            {/* 전략별 핵심 성과 요약 카드 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                <div className="text-[11px] text-slate-500">평균 취약도 개선</div>
                <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  -{nationalResult.사용자전략.평균_취약도_개선폭}점
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  지원 {nationalResult.사용자전략.지원기관수}개소 평균
                </div>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                <div className="text-[11px] text-slate-500">취약등급 완화 기관</div>
                <div className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {nationalResult.사용자전략.등급완화_기관수}개소
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">고시 기준 1단계 이상 완화</div>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                <div className="text-[11px] text-slate-500">직접 수혜 시군구 인구</div>
                <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {nationalResult.사용자전략.총수혜인구_만명.toLocaleString()}만 명
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">지원 기관 소재지 합계</div>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                <div className="text-[11px] text-slate-500">예산 100억당 개선합</div>
                <div className="text-xl font-extrabold text-blue-600 dark:text-blue-400 mt-0.5">
                  {nationalResult.사용자전략.예산100억당_취약도개선합}점
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">투자 효율 지수</div>
              </div>
            </div>

            {/* 3대 전략 동시 비교 BarChart */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    동일 예산({totalBudget.toLocaleString()}억) 기준 배분 전략별 효과 동시 비교
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    현재 설정 전략과 3대 표준 전략의 평균 취약도 개선폭 및 100억당 개선 효율 비교
                  </p>
                </div>
              </div>
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={strategyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="전략" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="평균취약도개선"
                      name="평균 취약도 개선(점)"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="백억당개선합"
                      name="100억당 개선합(점)"
                      fill="#6366f1"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 기관별 추천 배분 TOP N 테이블 */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  우선 배분 추천 지방의료원 TOP {nationalResult.사용자전략.지원기관수} (클릭 시 지역 What-If로 이동)
                </h3>
                <span className="text-[11px] text-slate-500">
                  알리미 실공시 + 헬스맵 250개 시군구 연계
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                      <th className="px-2.5 py-2 text-center">순위</th>
                      <th className="px-2.5 py-2 text-left">지방의료원</th>
                      <th className="px-2.5 py-2 text-left">소재 시군구</th>
                      <th className="px-2.5 py-2 text-right">우선점수</th>
                      <th className="px-2.5 py-2 text-right">추천 배분액</th>
                      <th className="px-2.5 py-2 text-right">취약도 변화</th>
                      <th className="px-2.5 py-2 text-center">등급 변화</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {nationalResult.사용자전략.기관별배분목록.map((row) => (
                      <tr
                        key={row.기관명}
                        onClick={() => {
                          handleHospitalSelect(row.기관명);
                          setRegionalInput((prev) => ({
                            ...prev,
                            기관명: row.기관명,
                            기능보강_투자액_억: Math.min(150, Math.round(row.추천배분액_억)),
                          }));
                          setActiveTab('regional');
                        }}
                        className="hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 transition cursor-pointer"
                      >
                        <td className="px-2.5 py-2 text-center font-bold text-indigo-600 dark:text-indigo-400">
                          {row.순위}
                        </td>
                        <td className="px-2.5 py-2 font-bold text-slate-900 dark:text-white">
                          {row.기관명}
                        </td>
                        <td className="px-2.5 py-2 text-slate-600 dark:text-slate-400">
                          {row.시군구}
                        </td>
                        <td className="px-2.5 py-2 text-right font-semibold">
                          {row.우선순위점수}점
                        </td>
                        <td className="px-2.5 py-2 text-right font-extrabold text-indigo-700 dark:text-indigo-300">
                          {row.추천배분액_억}억
                        </td>
                        <td className="px-2.5 py-2 text-right text-emerald-600 dark:text-emerald-400 font-bold">
                          {row.현재_취약도} → {row.예상_취약도} (-{row.취약도_개선폭})
                        </td>
                        <td className="px-2.5 py-2 text-center">
                          <span className="text-[11px]">
                            {row.현재_등급} →{' '}
                            <strong
                              className={
                                row.등급완화
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-700 dark:text-slate-300'
                              }
                            >
                              {row.예상_등급}
                            </strong>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
