'use client';

import React, { useState, useMemo } from 'react';
import {
  Clock,
  Play,
  Plus,
  Sparkles,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Trash2,
  RotateCcw,
  FileText,
  Download,
  Server,
  Bell,
  Power,
  Timer,
  Sliders,
  ChevronDown,
  ChevronUp,
  Zap,
  Building2,
  Landmark,
  ShieldCheck,
} from 'lucide-react';
import {
  use업무자동화,
  type 서버_Cron_테스트_응답,
} from '@/context/업무자동화_컨텍스트';
import {
  업무유형_메타,
  요일_라벨,
  주기_설명_포맷,
  Cron_표현식_생성,
  KST_일시_포맷,
  자연어_예약_해석,
  type 자동화_페르소나,
  type 자동화_업무_유형,
  type 예약_주기_유형,
  type 알림_채널,
} from '@/lib/업무자동화_엔진';
import { 전국_시군구_진단_데이터 } from '@/lib/시군구_데이터셋';
import { 알리미_기관_공시_목록 } from '@/lib/알리미_경영공시_데이터셋';

interface 업무자동화_스케줄러_화면_속성 {
  defaultPersona?: 'all' | 자동화_페르소나;
}

const 빠른_시연_프롬프트_예시 = [
  '강원 영월군 필수의료 취약지 진단하고 개선안 보고서 만들어줘 10초 뒤',
  '강원특별자치도 영월의료원 알리미 공시 14대 회계산식 사전검증 10초 후',
  '강원 영월군 E-Gen 응급실 병상 실시간 모니터링 점검',
  '삼척의료원 퇴원환자 48시간 미회신 기관 자동 추적 및 독촉 안내문 작성',
];

function 카운트다운_텍스트(targetIso: string | null, nowMs: number): {
  라벨: string;
  임박여부: boolean;
  남은초: number;
} {
  if (!targetIso) return { 라벨: '1회 실행 완료', 임박여부: false, 남은초: -1 };
  const diffSec = Math.max(0, Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000));
  if (diffSec === 0) return { 라벨: '지금 실행 중...', 임박여부: true, 남은초: 0 };
  if (diffSec < 60) {
    return {
      라벨: `00:${String(diffSec).padStart(2, '0')} 후 실행`,
      임박여부: true,
      남은초: diffSec,
    };
  }
  if (diffSec < 3600) {
    const m = Math.floor(diffSec / 60);
    const s = diffSec % 60;
    return {
      라벨: `${m}분 ${String(s).padStart(2, '0')}초 후`,
      임박여부: diffSec <= 120,
      남은초: diffSec,
    };
  }
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  if (h < 24) {
    return { 라벨: `${h}시간 ${m}분 후`, 임박여부: false, 남은초: diffSec };
  }
  const d = Math.floor(h / 24);
  return { 라벨: `${d}일 ${h % 24}시간 후`, 임박여부: false, 남은초: diffSec };
}

export const 업무자동화_스케줄러_화면: React.FC<업무자동화_스케줄러_화면_속성> = ({
  defaultPersona = 'all',
}) => {
  const {
    jobs,
    logs,
    runningJobIds,
    nowMs,
    nextUpcomingJob,
    createJob,
    toggleJob,
    deleteJob,
    rescheduleInSeconds,
    executeJob,
    setSelectedLog,
    markLogRead,
    resetSamples,
    downloadHwpx,
    testServerCron,
  } = use업무자동화();

  // 메인 탭: 스케줄 관리 | 실행 이력 | 하이브리드 Cron 검증
  const [activeTab, setActiveTab] = useState<'schedules' | 'logs' | 'architecture'>('schedules');
  const [personaFilter, setPersonaFilter] = useState<'all' | 자동화_페르소나>(defaultPersona);

  // 1. 자연어 빠른 예약 입력 상태
  const [quickInput, setQuickInput] = useState('');
  const quickParsed = useMemo(
    () => (quickInput.trim() ? 자연어_예약_해석(quickInput, 10) : null),
    [quickInput]
  );

  // 2. 상세 직접 입력 폼 상태
  const [showDetailForm, setShowDetailForm] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formPersona, setFormPersona] = useState<자동화_페르소나>(
    defaultPersona === 'nmc' ? 'nmc' : 'hospital'
  );
  const [formType, setFormType] = useState<자동화_업무_유형>('custom_ai_report');
  const [formSido, setFormSido] = useState('강원특별자치도');
  const [formSigungu, setFormSigungu] = useState('영월군');
  const [formHospital, setFormHospital] = useState('강원특별자치도 영월의료원');
  const [formPrompt, setFormPrompt] = useState(
    '강원 영월군 필수의료 취약 지표와 영월의료원 경영 현황을 분석하고 금주 우선 대응 과제를 3가지로 정리해 주세요.'
  );
  const [formScheduleMode, setFormScheduleMode] = useState<
    'in_10s' | 'in_30s' | 'custom_datetime' | 'daily' | 'weekly' | 'monthly' | 'hourly'
  >('in_10s');
  const [formTime, setFormTime] = useState('08:30');
  const [formWeekday, setFormWeekday] = useState(1);
  const [formMonthDay, setFormMonthDay] = useState(25);
  const [formHourlyMin, setFormHourlyMin] = useState(0);
  const [formCustomDateTime, setFormCustomDateTime] = useState(() => {
    const d = new Date(Date.now() + 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [formRecipient, setFormRecipient] = useState('담당 실무자 (portal-alert@nmc.or.kr)');
  const [formChannels, setFormChannels] = useState<알림_채널[]>(['portal', 'email_preview', 'hwpx_ready']);

  // 3. 서버 Cron 테스트 상태
  const [cronTesting, setCronTesting] = useState(false);
  const [cronResponse, setCronResponse] = useState<서버_Cron_테스트_응답 | null>(null);

  // 시·도 및 시·군·구 옵션 (250개 실데이터 기반)
  const sidoOptions = useMemo(
    () => Array.from(new Set(전국_시군구_진단_데이터.map((r) => r.시도명))),
    []
  );
  const sigunguOptions = useMemo(
    () => 전국_시군구_진단_데이터.filter((r) => r.시도명 === formSido).map((r) => r.시군구명),
    [formSido]
  );
  const hospitalOptions = useMemo(
    () => 알리미_기관_공시_목록.map((h) => h.기관명),
    []
  );

  // 필터된 목록
  const filteredJobs = useMemo(
    () => (personaFilter === 'all' ? jobs : jobs.filter((j) => j.페르소나 === personaFilter)),
    [jobs, personaFilter]
  );
  const filteredLogs = useMemo(
    () => (personaFilter === 'all' ? logs : logs.filter((l) => l.페르소나 === personaFilter)),
    [logs, personaFilter]
  );

  // 통계 KPI
  const activeJobCount = jobs.filter((j) => j.활성).length;
  const totalAlertCount = logs.reduce((acc, l) => acc + (l.상태 === 'alert' ? 1 : 0), 0);

  // 빠른 자연어 예약 실행 핸들러
  const handleQuickSchedule = (seconds: number | 'now') => {
    const rawText = quickInput.trim() || 빠른_시연_프롬프트_예시[0];
    const parsed = 자연어_예약_해석(rawText, seconds === 'now' ? 10 : seconds);

    createJob(
      {
        제목: parsed.제목,
        페르소나: personaFilter === 'all' ? parsed.페르소나 : personaFilter,
        업무유형: parsed.업무유형,
        대상_시도: parsed.대상_시도,
        대상_시군구: parsed.대상_시군구,
        대상_기관명: parsed.대상_기관명,
        사용자_지시문: parsed.사용자_지시문,
        주기유형: seconds === 'now' ? 'once' : parsed.주기유형,
        실행시각: parsed.실행시각,
        요일: parsed.요일,
        일자: parsed.일자,
        초후: seconds === 'now' ? undefined : seconds,
        알림채널: ['portal', 'email_preview', 'hwpx_ready'],
        수신자: `${parsed.대상_시군구} 담당자 (시연 자동 발송)`,
      },
      seconds === 'now'
    );

    setQuickInput('');
    setActiveTab('schedules');
  };

  // 상세 폼 등록 핸들러
  const handleDetailSubmit = (runImmediately: boolean) => {
    let 주기유형: 예약_주기_유형 = 'once';
    let 초후: number | undefined;
    let 직접지정_ISO: string | undefined;

    if (formScheduleMode === 'in_10s') {
      주기유형 = 'once';
      초후 = 10;
    } else if (formScheduleMode === 'in_30s') {
      주기유형 = 'once';
      초후 = 30;
    } else if (formScheduleMode === 'custom_datetime') {
      주기유형 = 'once';
      const parsed = new Date(formCustomDateTime);
      직접지정_ISO = Number.isNaN(parsed.getTime())
        ? new Date(Date.now() + 15000).toISOString()
        : parsed.toISOString();
    } else {
      주기유형 = formScheduleMode;
    }

    const title =
      formTitle.trim() || `[직접등록] ${formSigungu} ${업무유형_메타[formType].짧은라벨}`;

    createJob(
      {
        제목: title,
        페르소나: formPersona,
        업무유형: formType,
        대상_시도: formSido,
        대상_시군구: formSigungu,
        대상_기관명: formHospital,
        사용자_지시문: formPrompt.trim() || title,
        주기유형,
        실행시각: formTime,
        요일: formWeekday,
        일자: formMonthDay,
        분: formHourlyMin,
        초후,
        직접지정_ISO,
        알림채널: formChannels,
        수신자: formRecipient,
      },
      runImmediately
    );

    setFormTitle('');
    setShowDetailForm(false);
    setActiveTab('schedules');
  };

  const toggleChannel = (ch: 알림_채널) => {
    setFormChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]
    );
  };

  const previewCron = useMemo(() => {
    if (formScheduleMode === 'in_10s' || formScheduleMode === 'in_30s') {
      return '1회 카운트다운 시연 예약 (실시간 타이머)';
    }
    if (formScheduleMode === 'custom_datetime') {
      return Cron_표현식_생성('once', formTime, {
        다음실행_ISO: new Date(formCustomDateTime).toISOString(),
      });
    }
    return Cron_표현식_생성(formScheduleMode, formTime, {
      요일: formWeekday,
      일자: formMonthDay,
      분: formHourlyMin,
    });
  }, [formScheduleMode, formTime, formWeekday, formMonthDay, formHourlyMin, formCustomDateTime]);

  const handleRunServerCronTest = async () => {
    setCronTesting(true);
    try {
      const res = await testServerCron();
      setCronResponse(res);
    } catch (e) {
      setCronResponse({ ok: false, message: String(e) });
    } finally {
      setCronTesting(false);
    }
  };

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* 1. 상단 히어로 헤더 */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white p-6 shadow-lg border border-indigo-500/30">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-sky-500/20 text-sky-300 border border-sky-400/30 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                방안 B · 하이브리드 예약 자동화 센터
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1">
                <Server className="w-3 h-3" />
                Next.js 실행 API + Vercel Cron 연동
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              공공보건의료 AI 예약 업무 자동화 스케줄러
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl">
              취약지 진단 브리핑, E-Gen 병상 감시, 알리미 14대 회계 사전검증, 퇴원연계 미회신 추적, 시행계획 100점 심사 집계를
              예약 시각에 자동 실행하고 <strong className="text-white">실시간 헤더 알림·토스트·HWPX 보고서</strong>로 전달합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('architecture');
                void handleRunServerCronTest();
              }}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 flex items-center gap-1.5 cursor-pointer transition"
            >
              <Server className="w-3.5 h-3.5 text-sky-300" />
              <span>서버 Cron 즉시 검증</span>
            </button>
            <button
              type="button"
              onClick={resetSamples}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-bold border border-white/15 flex items-center gap-1.5 cursor-pointer transition"
              title="기본 6종 샘플 예약 및 초기 이력으로 복원"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>샘플 6종 초기화</span>
            </button>
          </div>
        </div>

        {/* 실시간 요약 KPI 4개 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/10">
            <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-sky-300" />
              활성 예약 작업
            </div>
            <div className="text-2xl font-black mt-1">
              {activeJobCount}
              <span className="text-xs font-semibold text-slate-300 ml-1">/ 총 {jobs.length}건</span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/10">
            <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-amber-300" />
              다음 자동 실행까지
            </div>
            <div className="text-lg sm:text-xl font-black font-mono mt-1 text-amber-300 truncate">
              {runningJobIds.length > 0
                ? '⚡ AI 실행 중...'
                : nextUpcomingJob
                  ? 카운트다운_텍스트(nextUpcomingJob.job.다음실행_ISO, nowMs).라벨
                  : '예정 없음'}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/10">
            <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
              자동 실행 완료 이력
            </div>
            <div className="text-2xl font-black mt-1">
              {logs.length}
              <span className="text-xs font-semibold text-slate-300 ml-1">건 (HWPX 연동)</span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/10">
            <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />
              자동 탐지 경보 건수
            </div>
            <div className="text-2xl font-black mt-1 text-rose-300">
              {totalAlertCount}
              <span className="text-xs font-semibold text-slate-300 ml-1">건 경보 알림</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. ⚡ 직접 입력 → 즉석 시연용 자연어 빠른 예약 등록 바 */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-indigo-200 dark:border-indigo-900/70 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-blue-500 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                직접 입력해서 바로 예약 실행 시연하기 (자연어 빠른 등록)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                원하는 지역·기관·업무를 자유롭게 입력하고 <strong>[+10초 뒤 예약]</strong>을 누르면 카운트다운 후 자동 실행되어 헤더 알림과 보고서가 생성됩니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowDetailForm((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer transition"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>상세 폼 직접 입력</span>
            {showDetailForm ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* 자연어 입력창 + 시연 버튼 */}
        <div className="flex flex-col lg:flex-row gap-2.5">
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && quickInput.trim()) {
                handleQuickSchedule(10);
              }
            }}
            placeholder="예: 강원 영월군 필수의료 취약지 진단하고 정책 권고안 만들어줘 10초 뒤"
            className="flex-1 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleQuickSchedule(10)}
              className="px-4 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs font-black shadow-sm flex items-center gap-1.5 cursor-pointer transition active:scale-95"
            >
              <Timer className="w-4 h-4" />
              <span>+10초 뒤 시연 예약</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickSchedule(30)}
              className="px-3.5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black shadow-sm flex items-center gap-1.5 cursor-pointer transition active:scale-95"
            >
              <Clock className="w-4 h-4" />
              <span>+30초 뒤</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickSchedule('now')}
              className="px-3.5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm flex items-center gap-1.5 cursor-pointer transition active:scale-95"
            >
              <Zap className="w-4 h-4" />
              <span>즉시 실행</span>
            </button>
          </div>
        </div>

        {/* 실시간 자연어 인식 프리뷰 */}
        {quickParsed && (
          <div className="mt-2.5 px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-black text-indigo-700 dark:text-indigo-300">🤖 자동 인식 결과:</span>
            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 font-bold">
              유형: {업무유형_메타[quickParsed.업무유형].짧은라벨}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 font-bold">
              지역: {quickParsed.대상_시도} {quickParsed.대상_시군구}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 font-bold">
              기관: {quickParsed.대상_기관명}
            </span>
          </div>
        )}

        {/* 원클릭 시연 예시 프롬프트 칩 */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 mr-1">시연 예시 클릭:</span>
          {빠른_시연_프롬프트_예시.map((ex, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setQuickInput(ex)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              “{ex}”
            </button>
          ))}
        </div>

        {/* 접이식 상세 직접 입력 폼 */}
        {showDetailForm && (
          <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                예약 업무명
              </label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="예: 강원 영월군 주간 취약지 자동 브리핑"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                담당 페르소나
              </label>
              <select
                value={formPersona}
                onChange={(e) => setFormPersona(e.target.value as 자동화_페르소나)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value="hospital">② 의료기관 담당자</option>
                <option value="nmc">③ 국립중앙의료원·복지부 (NMC)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                자동화 업무 유형 (실제 엔진 연동)
              </label>
              <select
                value={formType}
                onChange={(e) => {
                  const next = e.target.value as 자동화_업무_유형;
                  setFormType(next);
                  setFormPersona(업무유형_메타[next].기본페르소나);
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {(Object.keys(업무유형_메타) as 자동화_업무_유형[]).map((k) => (
                  <option key={k} value={k}>
                    {업무유형_메타[k].라벨}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                대상 시·도 (250개 시군구 실데이터)
              </label>
              <select
                value={formSido}
                onChange={(e) => {
                  const nextSido = e.target.value;
                  setFormSido(nextSido);
                  const first = 전국_시군구_진단_데이터.find((r) => r.시도명 === nextSido);
                  if (first) setFormSigungu(first.시군구명);
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {sidoOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                대상 시·군·구
              </label>
              <select
                value={formSigungu}
                onChange={(e) => setFormSigungu(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {sigunguOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                대상 공공의료기관 (알리미 42개소)
              </label>
              <select
                value={formHospital}
                onChange={(e) => setFormHospital(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {hospitalOptions.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                예약 실행 주기 / 시연 타이머
              </label>
              <select
                value={formScheduleMode}
                onChange={(e) => setFormScheduleMode(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold"
              >
                <option value="in_10s">⚡ 시연용: 지금부터 10초 후 자동 실행</option>
                <option value="in_30s">⏱️ 시연용: 지금부터 30초 후 자동 실행</option>
                <option value="custom_datetime">📅 특정 날짜·시각 1회 예약</option>
                <option value="daily">🔁 매일 반복 예약</option>
                <option value="weekly">🔁 매주 반복 예약</option>
                <option value="monthly">🔁 매월 반복 예약</option>
                <option value="hourly">🔁 매시간 반복 예약</option>
              </select>
            </div>

            {/* 주기별 세부 시각 입력 */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                세부 시각 설정
              </label>
              {formScheduleMode === 'custom_datetime' ? (
                <input
                  type="datetime-local"
                  value={formCustomDateTime}
                  onChange={(e) => setFormCustomDateTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              ) : formScheduleMode === 'hourly' ? (
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={formHourlyMin}
                  onChange={(e) => setFormHourlyMin(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  placeholder="매시간 실행 분 (0~59)"
                />
              ) : formScheduleMode === 'daily' || formScheduleMode === 'weekly' || formScheduleMode === 'monthly' ? (
                <div className="flex gap-2">
                  {formScheduleMode === 'weekly' && (
                    <select
                      value={formWeekday}
                      onChange={(e) => setFormWeekday(Number(e.target.value))}
                      className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    >
                      {요일_라벨.map((d, i) => (
                        <option key={d} value={i}>
                          {d}요일
                        </option>
                      ))}
                    </select>
                  )}
                  {formScheduleMode === 'monthly' && (
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={formMonthDay}
                      onChange={(e) => setFormMonthDay(Number(e.target.value))}
                      className="w-20 px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  )}
                  <input
                    type="time"
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-800 dark:text-amber-200">
                  등록 즉시 카운트다운이 시작됩니다
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                수신자 & 자동 생성 Cron
              </label>
              <input
                type="text"
                value={formRecipient}
                onChange={(e) => setFormRecipient(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 mt-1">
                Cron: {previewCron}
              </div>
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                AI 자동화 지시문 (직접 입력)
              </label>
              <textarea
                rows={2}
                value={formPrompt}
                onChange={(e) => setFormPrompt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            <div className="md:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-bold text-slate-500">결과 전달 채널:</span>
                {(
                  [
                    ['portal', '포털 실시간 헤더 알림'],
                    ['email_preview', '공무메일 발송 미리보기'],
                    ['hwpx_ready', '한컴 HWPX 보고서 준비'],
                  ] as Array<[알림_채널, string]>
                ).map(([ch, label]) => (
                  <label key={ch} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formChannels.includes(ch)}
                      onChange={() => toggleChannel(ch)}
                      className="rounded border-slate-300"
                    />
                    <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
                  </label>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDetailSubmit(false)}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>예약 등록하기</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDetailSubmit(true)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>등록 후 즉시 실행</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. 탭 네비게이션 + 페르소나 필터 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-2xl border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('schedules')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
              activeTab === 'schedules'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            📅 예약 스케줄 목록 ({filteredJobs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            📊 실행 이력 & 산출물 ({filteredLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('architecture')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
              activeTab === 'architecture'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            ⚙️ 하이브리드 아키텍처 & 서버 Cron
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              ['all', '전체 역할'],
              ['hospital', '🏥 의료기관'],
              ['nmc', '🏛️ NMC·복지부'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPersonaFilter(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                personaFilter === key
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. 탭 1: 예약 스케줄 카드 그리드 */}
      {activeTab === 'schedules' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredJobs.map((job) => {
            const meta = 업무유형_메타[job.업무유형];
            const isRunning = runningJobIds.includes(job.id);
            const countdown = 카운트다운_텍스트(job.다음실행_ISO, nowMs);

            return (
              <div
                key={job.id}
                className={`rounded-2xl bg-white dark:bg-slate-900 border p-5 shadow-xs transition flex flex-col justify-between gap-4 ${
                  isRunning
                    ? 'border-indigo-500 ring-2 ring-indigo-300 dark:ring-indigo-800'
                    : countdown.임박여부 && job.활성
                      ? 'border-amber-400 ring-2 ring-amber-200 dark:ring-amber-900/60'
                      : job.활성
                        ? 'border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700'
                        : 'border-slate-200/70 dark:border-slate-800/70 opacity-75'
                }`}
              >
                <div>
                  {/* 상단 배지 줄 */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black inline-flex items-center gap-1 ${
                          job.페르소나 === 'nmc'
                            ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                            : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                        }`}
                      >
                        {job.페르소나 === 'nmc' ? (
                          <Landmark className="w-3 h-3" />
                        ) : (
                          <Building2 className="w-3 h-3" />
                        )}
                        {job.페르소나 === 'nmc' ? 'NMC' : '의료기관'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${meta.배지색상}`}>
                        {meta.짧은라벨}
                      </span>
                      {job.샘플여부 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500">
                          기본 샘플
                        </span>
                      )}
                    </div>

                    {/* 실시간 상태 / 카운트다운 뱃지 */}
                    {isRunning ? (
                      <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[11px] font-black flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        서버 API 실행 중...
                      </span>
                    ) : job.활성 ? (
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-black flex items-center gap-1 ${
                          countdown.임박여부
                            ? 'bg-amber-500 text-white animate-pulse'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {countdown.라벨}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 text-[11px] font-bold">
                        {job.주기유형 === 'once' && job.실행횟수 > 0 ? '✅ 1회 완료' : '일시정지'}
                      </span>
                    )}
                  </div>

                  {/* 제목 & 설명 */}
                  <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    {job.제목}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {job.설명}
                  </p>

                  {/* 메타 정보 */}
                  <div className="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    <div>
                      <span className="text-slate-400 font-bold">대상: </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {job.대상_시도} {job.대상_시군구}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold">주기: </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {주기_설명_포맷(job)}{' '}
                        <code className="text-[10px] text-indigo-600 dark:text-indigo-400">
                          ({job.cron표현식})
                        </code>
                      </span>
                    </div>
                    <div className="sm:col-span-2 truncate">
                      <span className="text-slate-400 font-bold">연동 엔진: </span>
                      <span className="text-slate-600 dark:text-slate-300">{meta.연동엔진}</span>
                    </div>
                    <div className="sm:col-span-2 flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                      <span>
                        최근 실행: {job.마지막실행_ISO ? KST_일시_포맷(job.마지막실행_ISO) : '아직 없음'}
                      </span>
                      <span className="font-bold text-slate-600 dark:text-slate-300">
                        누적 {job.실행횟수}회
                      </span>
                    </div>
                  </div>
                </div>

                {/* 하단 액션 버튼 */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => rescheduleInSeconds(job.id, 10)}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-xs font-black flex items-center gap-1 cursor-pointer transition"
                      title="시연용: 지금으로부터 10초 뒤 자동 실행되도록 카운트다운 시작"
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>+10초 시연 예약</span>
                    </button>
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => void executeJob(job, 'manual')}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                    >
                      {isRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>지금 즉시 실행</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleJob(job.id)}
                      className={`p-2 rounded-xl border transition cursor-pointer ${
                        job.활성
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                      }`}
                      title={job.활성 ? '예약 일시정지' : '예약 활성화'}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteJob(job.id)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 text-slate-400 transition cursor-pointer"
                      title="예약 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. 탭 2: 실행 이력 & 산출물 리포트 */}
      {activeTab === 'logs' && (
        <div className="space-y-3">
          {filteredLogs.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-400">
              실행 이력이 없습니다. 예약 스케줄에서 <strong>[+10초 시연 예약]</strong> 또는 <strong>[지금 즉시 실행]</strong>을 눌러보세요.
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs hover:border-blue-300 dark:hover:border-blue-700 transition"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {log.상태 === 'alert' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          경보/보완 감지
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          정상 완료
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        트리거: {log.트리거 === 'scheduled' ? '⏰ 예약 자동' : log.트리거 === 'cron' ? '🖥️ Vercel Cron' : log.트리거 === 'catchup' ? '🔄 보정 실행' : '👆 즉시 실행'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {KST_일시_포맷(log.실행시각_ISO)} · {log.소요시간_ms}ms
                      </span>
                    </div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                      {log.jobTitle}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{log.한줄요약}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        markLogRead(log.id);
                        setSelectedLog(log);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>보고서·메일 보기</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadHwpx(log)}
                      className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>HWPX</span>
                    </button>
                  </div>
                </div>

                {/* KPI 칩 */}
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {log.핵심지표.map((kpi, idx) => (
                    <div
                      key={idx}
                      className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs"
                    >
                      <span className="text-slate-500 text-[11px]">{kpi.라벨}</span>
                      <span
                        className={`font-black ${
                          kpi.강조 === 'danger'
                            ? 'text-rose-600 dark:text-rose-400'
                            : kpi.강조 === 'warn'
                              ? 'text-amber-600 dark:text-amber-400'
                              : kpi.강조 === 'good'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {kpi.값}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 6. 탭 3: 방안 B 하이브리드 아키텍처 & Vercel Cron 라이브 검증 */}
      {activeTab === 'architecture' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-300 flex items-center justify-center">
                <Bell className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                1. 전역 실시간 스케줄러 & 헤더 알림
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                포털 어느 메뉴에 있더라도 1초 단위 스케줄러가 예약 시각을 감시합니다. 임박 예약은 헤더에 실시간 카운트다운으로 노출되고, 실행 완료 시 토스트와 알림 배지가 즉시 갱신됩니다.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
                <Server className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                2. Next.js 하이브리드 실행 API
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                예약 트리거 시 <code className="font-mono text-indigo-600">POST /api/automation/run</code>을 호출해 250개 시군구 진단·14대 회계산식·E-Gen 병상·Gemini AI 요약을 서버에서 실행하고 HWPX로 변환합니다.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                3. Vercel Cron 서버 정기 배치
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <code className="font-mono text-emerald-600">vercel.json</code>에 등록된 <code className="font-mono">0 23 * * *</code> (매일 08:00 KST) Cron이 <code className="font-mono">GET /api/automation/cron</code>을 무인 호출해 일일 브리핑을 생성합니다.
              </p>
            </div>
          </div>

          {/* 라이브 Cron API 검증 패널 */}
          <div className="rounded-2xl bg-slate-900 text-white p-5 border border-slate-700 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-black flex items-center gap-2">
                  <Server className="w-4 h-4 text-sky-400" />
                  <span>Vercel Cron 서버 배치 엔드포인트 실시간 검증 (/api/automation/cron)</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  실제 배포 서버에서 매일 08:00 KST에 호출되는 Cron API를 지금 수동 호출하여 JSON 응답과 자동 생성 로그를 확인합니다.
                </p>
              </div>
              <button
                type="button"
                disabled={cronTesting}
                onClick={() => void handleRunServerCronTest()}
                className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer transition"
              >
                {cronTesting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>서버 Cron API 지금 호출</span>
              </button>
            </div>

            {cronResponse && (
              <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-72">
                {JSON.stringify(
                  {
                    ok: cronResponse.ok,
                    mode: cronResponse.mode,
                    schedule: cronResponse.schedule,
                    executed_at_kst: cronResponse.executed_at_kst,
                    executed_count: cronResponse.executed_count,
                    alert_total: cronResponse.alert_total,
                    summaries: cronResponse.logs?.map((l) => ({
                      jobTitle: l.jobTitle,
                      status: l.상태,
                      elapsed_ms: l.소요시간_ms,
                      summary: l.한줄요약,
                    })),
                  },
                  null,
                  2
                )}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
