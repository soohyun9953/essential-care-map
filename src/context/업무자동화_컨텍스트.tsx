'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import {
  type 자동화_업무_정의,
  type 자동화_실행_로그,
  type 실행_트리거,
  type 자동화_페르소나,
  type 자동화_업무_유형,
  type 예약_주기_유형,
  type 알림_채널,
  기본_샘플_예약_생성,
  기본_샘플_실행로그_생성,
  Cron_표현식_생성,
  다음_실행시각_계산,
  자동화_업무_코어_실행,
} from '@/lib/업무자동화_엔진';
import { API키_불러오기 } from '@/lib/API키_저장소';

const JOBS_STORAGE_KEY = 'healthmap_automation_jobs_v1';
const LOGS_STORAGE_KEY = 'healthmap_automation_logs_v1';

export interface 새_예약_입력 {
  제목: string;
  설명?: string;
  페르소나: 자동화_페르소나;
  업무유형: 자동화_업무_유형;
  대상_시도: string;
  대상_시군구: string;
  대상_기관명: string;
  사용자_지시문: string;
  주기유형: 예약_주기_유형;
  실행시각: string;
  요일?: number;
  일자?: number;
  분?: number;
  초후?: number;
  직접지정_ISO?: string;
  알림채널: 알림_채널[];
  수신자: string;
}

export interface 서버_Cron_테스트_응답 {
  ok: boolean;
  mode?: string;
  schedule?: string;
  executed_at_kst?: string;
  executed_count?: number;
  alert_total?: number;
  logs?: 자동화_실행_로그[];
  message?: string;
}

interface 업무자동화_컨텍스트_값 {
  jobs: 자동화_업무_정의[];
  logs: 자동화_실행_로그[];
  runningJobIds: string[];
  nowMs: number;
  unreadCount: number;
  nextUpcomingJob: { job: 자동화_업무_정의; remainingSec: number } | null;
  activeToast: 자동화_실행_로그 | null;
  selectedLog: 자동화_실행_로그 | null;
  setSelectedLog: (log: 자동화_실행_로그 | null) => void;
  dismissToast: () => void;
  createJob: (input: 새_예약_입력, runImmediately?: boolean) => 자동화_업무_정의;
  toggleJob: (jobId: string) => void;
  deleteJob: (jobId: string) => void;
  rescheduleInSeconds: (jobId: string, seconds: number) => void;
  executeJob: (job: 자동화_업무_정의, trigger?: 실행_트리거) => Promise<자동화_실행_로그 | null>;
  markAllRead: () => void;
  markLogRead: (logId: string) => void;
  resetSamples: () => void;
  downloadHwpx: (log: 자동화_실행_로그) => Promise<void>;
  testServerCron: () => Promise<서버_Cron_테스트_응답>;
  onOpenAutomationCenter: (persona?: 자동화_페르소나) => void;
}

const 업무자동화_컨텍스트 = createContext<업무자동화_컨텍스트_값 | null>(null);

export function 업무자동화Provider({
  children,
  onOpenAutomationCenter,
}: {
  children: React.ReactNode;
  onOpenAutomationCenter: (persona?: 자동화_페르소나) => void;
}) {
  const [jobs, setJobs] = useState<자동화_업무_정의[]>([]);
  const [logs, setLogs] = useState<자동화_실행_로그[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [runningJobIds, setRunningJobIds] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [activeToast, setActiveToast] = useState<자동화_실행_로그 | null>(null);
  const [selectedLog, setSelectedLog] = useState<자동화_실행_로그 | null>(null);

  const runningRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 1. 초기 로드 (localStorage 복원 또는 6종 샘플 생성)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedJobs = localStorage.getItem(JOBS_STORAGE_KEY);
      const savedLogs = localStorage.getItem(LOGS_STORAGE_KEY);
      if (savedJobs) {
        const parsedJobs = JSON.parse(savedJobs) as 자동화_업무_정의[];
        if (Array.isArray(parsedJobs) && parsedJobs.length > 0) {
          setJobs(parsedJobs);
        } else {
          setJobs(기본_샘플_예약_생성());
        }
      } else {
        setJobs(기본_샘플_예약_생성());
      }

      if (savedLogs) {
        const parsedLogs = JSON.parse(savedLogs) as 자동화_실행_로그[];
        if (Array.isArray(parsedLogs)) {
          setLogs(parsedLogs);
        }
      } else {
        const samples = 기본_샘플_예약_생성();
        setLogs(기본_샘플_실행로그_생성(samples));
      }
    } catch {
      const samples = 기본_샘플_예약_생성();
      setJobs(samples);
      setLogs(기본_샘플_실행로그_생성(samples));
    } finally {
      setInitialized(true);
    }
  }, []);

  // 2. 상태 변경 시 localStorage 영속 저장
  useEffect(() => {
    if (!initialized || typeof window === 'undefined') return;
    try {
      localStorage.setItem(JOBS_STORAGE_KEY, JSON.stringify(jobs));
    } catch {
      // storage quota 무시
    }
  }, [jobs, initialized]);

  useEffect(() => {
    if (!initialized || typeof window === 'undefined') return;
    try {
      localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(logs.slice(0, 50)));
    } catch {
      // storage quota 무시
    }
  }, [logs, initialized]);

  // 토스트 표시 헬퍼
  const showToast = useCallback((log: 자동화_실행_로그) => {
    setActiveToast(log);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setActiveToast((curr) => (curr?.id === log.id ? null : curr));
    }, 9000);
  }, []);

  const dismissToast = useCallback(() => {
    setActiveToast(null);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  // 3. 핵심 실행 함수 (방안 B: 실제 Next.js /api/automation/run 호출 + 안전한 fallback)
  const executeJob = useCallback(
    async (
      job: 자동화_업무_정의,
      trigger: 실행_트리거 = 'manual'
    ): Promise<자동화_실행_로그 | null> => {
      if (runningRef.current.has(job.id)) return null;
      runningRef.current.add(job.id);
      setRunningJobIds((prev) => (prev.includes(job.id) ? prev : [...prev, job.id]));

      let resultLog: 자동화_실행_로그 | null = null;
      try {
        const geminiKey = typeof window !== 'undefined' ? API키_불러오기('google_gemini_api_key') : '';
        const res = await fetch('/api/automation/run', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(geminiKey ? { 'x-gemini-api-key': geminiKey } : {}),
          },
          body: JSON.stringify({ job, trigger }),
        });

        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; log?: 자동화_실행_로그 };
          if (data.ok && data.log) {
            resultLog = data.log;
          }
        }
      } catch {
        // 오프라인/네트워크 오류 시 클라이언트 내장 엔진으로 안전 폴백
      }

      if (!resultLog) {
        resultLog = 자동화_업무_코어_실행(job, {
          트리거: trigger,
          실행엔진: 'client_fallback',
        });
      }

      const finalLog = resultLog;

      // 로그 추가
      setLogs((prev) => [finalLog, ...prev].slice(0, 50));

      // 작업 상태 갱신 (1회 예약은 실행 후 완료 처리, 반복 예약은 다음 실행시각 계산)
      const nowDate = new Date();
      setJobs((prev) =>
        prev.map((item) => {
          if (item.id !== job.id) return item;
          const nextIso =
            trigger === 'manual' && item.주기유형 !== 'once'
              ? item.다음실행_ISO
              : item.주기유형 === 'once'
                ? null
                : 다음_실행시각_계산(item.주기유형, item.실행시각, {
                    요일: item.요일,
                    일자: item.일자,
                    분: item.분,
                    기준시각: new Date(nowDate.getTime() + 1500),
                  });

          return {
            ...item,
            마지막실행_ISO: finalLog.실행시각_ISO,
            실행횟수: item.실행횟수 + 1,
            다음실행_ISO: nextIso,
            활성: item.주기유형 === 'once' && trigger !== 'manual' ? false : item.활성,
          };
        })
      );

      showToast(finalLog);

      runningRef.current.delete(job.id);
      setRunningJobIds((prev) => prev.filter((id) => id !== job.id));

      return finalLog;
    },
    [showToast]
  );

  // 4. 전역 1초 스케줄러 루프 (어느 화면에 있더라도 백그라운드 감시)
  const jobsRef = useRef<자동화_업무_정의[]>(jobs);
  jobsRef.current = jobs;

  useEffect(() => {
    if (!initialized) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setNowMs(now);

      for (const job of jobsRef.current) {
        if (!job.활성 || !job.다음실행_ISO) continue;
        if (runningRef.current.has(job.id)) continue;

        const targetMs = new Date(job.다음실행_ISO).getTime();
        if (!Number.isNaN(targetMs) && targetMs <= now) {
          const lagSec = (now - targetMs) / 1000;
          const trigger: 실행_트리거 = lagSec > 30 ? 'catchup' : 'scheduled';
          void executeJob(job, trigger);
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [initialized, executeJob]);

  // 5. 작업 생성 / 수정 / 재예약 / 삭제
  const createJob = useCallback(
    (input: 새_예약_입력, runImmediately = false): 자동화_업무_정의 => {
      const now = new Date();
      const nextIso = input.직접지정_ISO
        ? input.직접지정_ISO
        : runImmediately && input.주기유형 === 'once'
          ? null
          : 다음_실행시각_계산(input.주기유형, input.실행시각, {
              요일: input.요일,
              일자: input.일자,
              분: input.분,
              초후: input.초후,
              기준시각: now,
            });

      const newJob: 자동화_업무_정의 = {
        id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        제목: input.제목.trim() || `${input.대상_시군구} 자동화 업무`,
        설명: input.설명?.trim() || input.사용자_지시문.trim(),
        페르소나: input.페르소나,
        업무유형: input.업무유형,
        대상_시도: input.대상_시도,
        대상_시군구: input.대상_시군구,
        대상_기관명: input.대상_기관명,
        사용자_지시문: input.사용자_지시문.trim(),
        주기유형: input.주기유형,
        실행시각: input.실행시각,
        요일: input.요일,
        일자: input.일자,
        분: input.분,
        cron표현식: Cron_표현식_생성(input.주기유형, input.실행시각, {
          요일: input.요일,
          일자: input.일자,
          분: input.분,
          다음실행_ISO: nextIso,
        }),
        다음실행_ISO: nextIso,
        활성: !(runImmediately && input.주기유형 === 'once'),
        알림채널: input.알림채널.length > 0 ? input.알림채널 : ['portal'],
        수신자: input.수신자.trim() || '담당자 포털 알림함',
        생성일시_ISO: now.toISOString(),
        마지막실행_ISO: null,
        실행횟수: 0,
        샘플여부: false,
      };

      setJobs((prev) => [newJob, ...prev]);

      if (runImmediately) {
        setTimeout(() => {
          void executeJob(newJob, 'manual');
        }, 50);
      }

      return newJob;
    },
    [executeJob]
  );

  const toggleJob = useCallback((jobId: string) => {
    setJobs((prev) =>
      prev.map((j) => {
        if (j.id !== jobId) return j;
        const nextActive = !j.활성;
        let nextIso = j.다음실행_ISO;
        if (nextActive && (!nextIso || new Date(nextIso).getTime() <= Date.now())) {
          nextIso =
            j.주기유형 === 'once'
              ? 다음_실행시각_계산('once', j.실행시각, { 초후: 15 })
              : 다음_실행시각_계산(j.주기유형, j.실행시각, {
                  요일: j.요일,
                  일자: j.일자,
                  분: j.분,
                });
        }
        return { ...j, 활성: nextActive, 다음실행_ISO: nextIso };
      })
    );
  }, []);

  const deleteJob = useCallback((jobId: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  }, []);

  const rescheduleInSeconds = useCallback((jobId: string, seconds: number) => {
    const nextIso = new Date(Date.now() + seconds * 1000).toISOString();
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              활성: true,
              다음실행_ISO: nextIso,
            }
          : j
      )
    );
  }, []);

  const markAllRead = useCallback(() => {
    setLogs((prev) => prev.map((l) => (l.읽음 ? l : { ...l, 읽음: true })));
  }, []);

  const markLogRead = useCallback((logId: string) => {
    setLogs((prev) => prev.map((l) => (l.id === logId ? { ...l, 읽음: true } : l)));
  }, []);

  const resetSamples = useCallback(() => {
    const samples = 기본_샘플_예약_생성();
    setJobs(samples);
    setLogs(기본_샘플_실행로그_생성(samples));
  }, []);

  // 6. HWPX 보고서 즉시 다운로드 (기존 /api/report/hwpx 재사용)
  const downloadHwpx = useCallback(async (log: 자동화_실행_로그) => {
    const safeFileName = `${log.jobTitle.replace(/[^\w가-힣\s-]/g, '').trim().slice(0, 40) || '자동화_보고서'}.hwpx`;
    const res = await fetch('/api/report/hwpx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: log.jobTitle,
        fileName: safeFileName,
        markdownContent: log.마크다운_보고서,
      }),
    });
    if (!res.ok) throw new Error('HWPX 생성 요청 실패');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, []);

  // 7. Vercel Cron 서버 엔드포인트 수동 시연 호출
  const testServerCron = useCallback(async (): Promise<서버_Cron_테스트_응답> => {
    const res = await fetch('/api/automation/cron', { method: 'GET', cache: 'no-store' });
    const data = (await res.json()) as 서버_Cron_테스트_응답;
    if (data.ok && Array.isArray(data.logs) && data.logs.length > 0) {
      setLogs((prev) => [...data.logs!, ...prev].slice(0, 50));
      showToast(data.logs[0]);
    }
    return data;
  }, [showToast]);

  const unreadCount = useMemo(() => logs.filter((l) => !l.읽음).length, [logs]);

  const nextUpcomingJob = useMemo(() => {
    let best: { job: 자동화_업무_정의; remainingSec: number } | null = null;
    for (const j of jobs) {
      if (!j.활성 || !j.다음실행_ISO) continue;
      const diffSec = Math.max(0, Math.ceil((new Date(j.다음실행_ISO).getTime() - nowMs) / 1000));
      if (!best || diffSec < best.remainingSec) {
        best = { job: j, remainingSec: diffSec };
      }
    }
    return best;
  }, [jobs, nowMs]);

  const value: 업무자동화_컨텍스트_값 = {
    jobs,
    logs,
    runningJobIds,
    nowMs,
    unreadCount,
    nextUpcomingJob,
    activeToast,
    selectedLog,
    setSelectedLog,
    dismissToast,
    createJob,
    toggleJob,
    deleteJob,
    rescheduleInSeconds,
    executeJob,
    markAllRead,
    markLogRead,
    resetSamples,
    downloadHwpx,
    testServerCron,
    onOpenAutomationCenter,
  };

  return <업무자동화_컨텍스트.Provider value={value}>{children}</업무자동화_컨텍스트.Provider>;
}

export function use업무자동화() {
  const ctx = useContext(업무자동화_컨텍스트);
  if (!ctx) {
    throw new Error('use업무자동화는 업무자동화Provider 내부에서 사용해야 합니다.');
  }
  return ctx;
}
