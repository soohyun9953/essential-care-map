'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  FileText,
  Download,
  Copy,
  Check,
  Mail,
  ArrowRight,
  Sparkles,
  Server,
} from 'lucide-react';
import { use업무자동화 } from '@/context/업무자동화_컨텍스트';
import {
  KST_일시_포맷,
  업무유형_메타,
  type 자동화_실행_로그,
} from '@/lib/업무자동화_엔진';
import { copy_text_to_clipboard } from '@/lib/유틸리티';

function 남은시간_포맷(sec: number): string {
  if (sec <= 0) return '곧 실행';
  if (sec < 60) return `00:${String(sec).padStart(2, '0')}`;
  if (sec < 3600) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}시간 ${m}분`;
}

/**
 * 글로벌 헤더 우측에 표시되는 실시간 예약 자동화 알림 벨 & 카운트다운 팝오버
 */
export const 업무자동화_헤더_알림: React.FC = () => {
  const {
    logs,
    runningJobIds,
    unreadCount,
    nextUpcomingJob,
    markAllRead,
    markLogRead,
    setSelectedLog,
    onOpenAutomationCenter,
  } = use업무자동화();

  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const isRunning = runningJobIds.length > 0;
  const isImminent = Boolean(nextUpcomingJob && nextUpcomingJob.remainingSec <= 60);

  return (
    <div className="relative" ref={popRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
          isRunning
            ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
            : isImminent
              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700 ring-2 ring-amber-300/60'
              : unreadCount > 0
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200 border-blue-200 dark:border-blue-800 hover:bg-blue-100'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
        }`}
        title="예약 업무 자동화 실시간 알림 및 카운트다운"
      >
        {isRunning ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Bell className={`w-3.5 h-3.5 ${unreadCount > 0 ? 'text-blue-600 dark:text-blue-300' : ''}`} />
        )}

        {isRunning ? (
          <span className="text-[11px] font-black">자동실행중</span>
        ) : isImminent && nextUpcomingJob ? (
          <span className="font-mono text-[11px] font-black">
            ⏰ {남은시간_포맷(nextUpcomingJob.remainingSec)}
          </span>
        ) : (
          <span className="hidden min-[1800px]:inline">자동화 알림</span>
        )}

        {unreadCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden z-[90] animate-in fade-in zoom-in-95">
          {/* 상단 헤더 */}
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-400" />
              <div>
                <div className="text-xs font-black">예약 업무 자동화 실시간 알림</div>
                <div className="text-[10px] text-slate-400">
                  {nextUpcomingJob
                    ? `다음 실행: ${남은시간_포맷(nextUpcomingJob.remainingSec)} 후`
                    : '활성 예약 대기 중'}
                </div>
              </div>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-[10px] font-bold px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-sky-200 cursor-pointer"
              >
                모두 읽음
              </button>
            )}
          </div>

          {/* 임박 예약 안내 배너 */}
          {nextUpcomingJob && (
            <div className="px-4 py-2.5 bg-indigo-50/80 dark:bg-indigo-950/40 border-b border-indigo-100 dark:border-indigo-900/60 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                  다음 예정 작업
                </div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                  {nextUpcomingJob.job.제목}
                </div>
              </div>
              <span className="shrink-0 font-mono text-xs font-black px-2 py-1 rounded-lg bg-indigo-600 text-white">
                {남은시간_포맷(nextUpcomingJob.remainingSec)}
              </span>
            </div>
          )}

          {/* 최근 실행 이력 5건 */}
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {logs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                아직 실행된 예약 자동화 이력이 없습니다.
              </div>
            ) : (
              logs.slice(0, 6).map((log) => (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => {
                    markLogRead(log.id);
                    setSelectedLog(log);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition cursor-pointer ${
                    !log.읽음 ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {log.상태 === 'alert' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {log.jobTitle}
                      </span>
                    </div>
                    {!log.읽음 && (
                      <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 whitespace-normal">
                    {log.한줄요약}
                  </p>
                  <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400">
                    <span>{KST_일시_포맷(log.실행시각_ISO)}</span>
                    <span className="font-bold text-blue-600 dark:text-blue-400">
                      결과 보기 →
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* 하단 바로가기 */}
          <div className="p-2.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAutomationCenter('hospital');
              }}
              className="flex-1 flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer transition"
            >
              <span>🏥 의료기관 2-7</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAutomationCenter('nmc');
              }}
              className="flex-1 flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold cursor-pointer transition"
            >
              <span>🏛️ NMC 3-5</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * 전역 실시간 완료 토스트 + 실행 결과 보고서 상세 모달 (어느 화면에 있든 표시)
 */
export const 업무자동화_전역_오버레이: React.FC = () => {
  const {
    activeToast,
    dismissToast,
    selectedLog,
    setSelectedLog,
    markLogRead,
    downloadHwpx,
  } = use업무자동화();

  const [modalTab, setModalTab] = useState<'report' | 'email'>('report');
  const [copied, setCopied] = useState(false);
  const [hwpxLoading, setHwpxLoading] = useState(false);

  const handleCopy = async (log: 자동화_실행_로그) => {
    await copy_text_to_clipboard(log.마크다운_보고서);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleHwpx = async (log: 자동화_실행_로그) => {
    setHwpxLoading(true);
    try {
      await downloadHwpx(log);
    } finally {
      setHwpxLoading(false);
    }
  };

  return (
    <>
      {/* 1. 우측 하단 실시간 완료 토스트 */}
      {activeToast && (
        <div className="fixed bottom-5 right-5 z-[110] w-[360px] max-w-[calc(100vw-2rem)] bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-2xl border border-indigo-500/50 p-4 animate-in slide-in-from-bottom-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  activeToast.상태 === 'alert' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {activeToast.상태 === 'alert' ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
              </div>
              <div>
                <div className="text-[11px] font-black text-sky-300 flex items-center gap-1.5">
                  <span>⏰ 예약 자동화 실행 완료</span>
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] text-slate-200">
                    {activeToast.소요시간_ms}ms
                  </span>
                </div>
                <div className="text-xs font-extrabold text-white line-clamp-1 mt-0.5">
                  {activeToast.jobTitle}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissToast}
              className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
              aria-label="알림 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[11px] text-slate-300 mt-2 leading-relaxed line-clamp-2">
            {activeToast.한줄요약}
          </p>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                markLogRead(activeToast.id);
                setModalTab('report');
                setSelectedLog(activeToast);
                dismissToast();
              }}
              className="flex-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>결과 보고서 보기</span>
            </button>
            <button
              type="button"
              onClick={() => void handleHwpx(activeToast)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>HWPX</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. 실행 결과 보고서 상세 모달 */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 헤더 */}
            <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/30 text-indigo-200 border border-indigo-400/40">
                    {업무유형_메타[selectedLog.업무유형].짧은라벨}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-slate-200 flex items-center gap-1">
                    <Server className="w-3 h-3" />
                    {selectedLog.실행엔진 === 'vercel_cron'
                      ? 'Vercel Cron 정기 배치'
                      : selectedLog.실행엔진 === 'server_api'
                        ? 'Next.js 실행 API (/api/automation/run)'
                        : '클라이언트 폴백 엔진'}
                  </span>
                  {selectedLog.AI모델 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/30 text-purple-200 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {selectedLog.AI모델}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-black">{selectedLog.jobTitle}</h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  실행 시각: {KST_일시_포맷(selectedLog.실행시각_ISO)} · 소요 {selectedLog.소요시간_ms}ms · 트리거: {selectedLog.트리거}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                aria-label="모달 닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* KPI 스트립 */}
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {selectedLog.핵심지표.map((kpi, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    {kpi.라벨}
                  </div>
                  <div
                    className={`text-sm font-black mt-0.5 ${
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
                  </div>
                </div>
              ))}
            </div>

            {/* 탭 바 & 액션 */}
            <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setModalTab('report')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                    modalTab === 'report'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  📄 자동 생성 보고서 본문
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('email')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition flex items-center gap-1 ${
                    modalTab === 'email'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>자동 발송 알림·메일 미리보기</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy(selectedLog)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? '복사됨' : '본문 복사'}</span>
                </button>
                <button
                  type="button"
                  disabled={hwpxLoading}
                  onClick={() => void handleHwpx(selectedLog)}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                >
                  {hwpxLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>한컴 HWPX 다운로드</span>
                </button>
              </div>
            </div>

            {/* 본문 영역 */}
            <div className="flex-1 overflow-y-auto p-5">
              {modalTab === 'report' ? (
                <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  {selectedLog.마크다운_보고서}
                </pre>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-950/50">
                  <div className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                    <div className="flex gap-2">
                      <span className="w-16 font-bold text-slate-400">발송 채널</span>
                      <span className="font-bold text-indigo-600 dark:text-indigo-400">
                        {selectedLog.발송_미리보기.채널라벨}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <span className="w-16 font-bold text-slate-400">수신 대상</span>
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {selectedLog.발송_미리보기.수신자}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <span className="w-16 font-bold text-slate-400">제목</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {selectedLog.발송_미리보기.제목}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <span className="w-16 font-bold text-slate-400">발송 시각</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {selectedLog.발송_미리보기.발송시각}
                      </span>
                    </div>
                  </div>
                  <div className="p-4 text-xs sm:text-sm text-slate-700 dark:text-slate-200 space-y-3">
                    <p className="font-bold">{selectedLog.발송_미리보기.본문요약}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      ※ 본 화면은 자동 발송되는 공무메일·포털 알림 전문 미리보기입니다. 상단 [한컴 HWPX 다운로드] 버튼으로 첨부 보고서 원본을 즉시 저장할 수 있습니다.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
