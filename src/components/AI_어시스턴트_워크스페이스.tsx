'use client';

// 2-9·3-7 공공의료 AI 어시스턴트 — AI 서비스 도입 시 가능한 일을 한 화면에서 시연
// 1. 채팅: 250개 시군구 실데이터 + 331쪽 지침 원문 근거 질의응답 (Gemini 연결 시 문장형 답변)
// 2. 에이전트 실행: 한 줄 요청 → 4개 전문 AI가 순차 협업해 보고서(HWPX)까지 완성 (2-8 엔진 재사용)
// 3. 예약 작업: 자연어로 정기 업무 예약 → 예약 시각 자동 실행 · 결과 확인 (2-7·3-5 스케줄러와 같은 목록)

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  MessageSquare,
  Bot,
  CalendarClock,
  Plus,
  Send,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  ChevronDown,
  ChevronRight,
  Wrench,
  BookOpen,
  FileDown,
  Play,
  Pause,
  Clock,
  Key,
  Copy,
  Check,
  ArrowRight,
  Cpu,
  MapPin,
  X,
  Zap,
  History,
} from 'lucide-react';
import {
  의도_분류,
  대상_인식,
  미션_추천,
  미션_제목,
  내장_답변_생성,
  후속_제안_생성,
  추천_프롬프트_목록,
  대화_제목_생성,
  의도_메타,
  type 어시스턴트_페르소나,
  type 어시스턴트_의도,
  type 어시스턴트_입력_모드,
  type 어시스턴트_채팅_응답,
  type 도구_호출,
  type 어시스턴트_근거,
  type 후속_제안,
} from '@/lib/AI_어시스턴트_엔진';
import {
  멀티에이전트_미션_프리셋_목록,
  멀티에이전트_오케스트레이션_실행,
  type 멀티에이전트_미션_유형,
  type 멀티에이전트_실행_결과,
} from '@/lib/멀티에이전트_엔진';
import {
  자연어_예약_해석,
  업무유형_메타,
  주기_설명_포맷,
  KST_일시_포맷,
  type 자연어_예약_해석_결과,
  type 자동화_업무_정의,
} from '@/lib/업무자동화_엔진';
import { API키_불러오기 } from '@/lib/API키_저장소';
import { copy_text_to_clipboard } from '@/lib/유틸리티';
import { use업무자동화 } from '@/context/업무자동화_컨텍스트';
import { 구글_api키_설정_모달 } from './구글_api키_설정_모달';

// ─────────────────────────────────────────────────────────────
// 타입
// ─────────────────────────────────────────────────────────────

type 화면_뷰 = 'chat' | 'agents' | 'schedules';

interface 에이전트_상태 {
  미션유형: 멀티에이전트_미션_유형;
  미션제목: string;
  상태: 'running' | 'done' | 'error';
  표시단계: number; // 0~4 (완료된 에이전트 수)
  결과?: 멀티에이전트_실행_결과;
}

interface 예약_상태 {
  해석: 자연어_예약_해석_결과;
  상태: 'proposed' | 'registered' | 'cancelled';
  jobId?: string;
}

interface 메시지 {
  id: string;
  role: 'user' | 'assistant';
  시각: string;
  종류: 'text' | 'agent' | 'schedule';
  본문: string;
  대기?: boolean;
  도구?: 도구_호출[];
  근거?: 어시스턴트_근거[];
  모델?: string;
  실행엔진?: 'gemini' | 'builtin';
  후속?: 후속_제안[];
  소요_ms?: number;
  사유?: string;
  agent?: 에이전트_상태;
  schedule?: 예약_상태;
}

interface 대화 {
  id: string;
  제목: string;
  갱신: string;
  메시지: 메시지[];
}

interface Props {
  defaultPersona?: 어시스턴트_페르소나;
  onOpenAutomationCenter?: () => void;
  onOpenMultiAgent?: () => void;
}

const 저장_키 = (p: 어시스턴트_페르소나) => `healthmap_ai_assistant_threads_v1_${p}`;
const 최대_대화 = 15;
const 새_id = (접두: string) => `${접두}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const 의도_아이콘: Record<어시스턴트_의도, React.ReactNode> = {
  chat: <MessageSquare className="w-4 h-4" />,
  agent: <Bot className="w-4 h-4" />,
  schedule: <CalendarClock className="w-4 h-4" />,
};

const 의도_색상: Record<어시스턴트_의도, string> = {
  chat: 'text-sky-600 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-950/40 dark:border-sky-800',
  agent: 'text-violet-600 bg-violet-50 border-violet-200 dark:text-violet-300 dark:bg-violet-950/40 dark:border-violet-800',
  schedule: 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800',
};

const 에이전트_색상 = ['bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-violet-500'];

function 남은시간(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return '-';
  const sec = Math.max(0, Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000));
  if (sec <= 0) return '곧 실행';
  if (sec < 60) return `${sec}초 후`;
  if (sec < 3600) return `${Math.floor(sec / 60)}분 ${sec % 60}초 후`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}시간 ${Math.floor((sec % 3600) / 60)}분 후`;
  return `${Math.floor(sec / 86400)}일 후`;
}

function 예약_주기_라벨(h: 자연어_예약_해석_결과): string {
  if (h.주기유형 === 'once') return h.초후 ? `${h.초후}초 후 1회 실행` : `1회 · ${h.실행시각}`;
  return 주기_설명_포맷({ 주기유형: h.주기유형, 실행시각: h.실행시각, 요일: h.요일, 일자: h.일자, 분: 0 });
}

// ─────────────────────────────────────────────────────────────
// 간이 마크다운 (굵게 · 목록 · 제목 · 근거 번호)
// ─────────────────────────────────────────────────────────────

function 인라인(text: string, key: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\[\d+\])/g).filter(Boolean);
  return parts.map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={`${key}-${i}`} className="font-bold text-slate-900 dark:text-white">{p.slice(2, -2)}</strong>;
    if (/^\[\d+\]$/.test(p))
      return (
        <sup key={`${key}-${i}`} className="mx-0.5 px-1 rounded bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-200 text-[10px] font-bold">
          {p.slice(1, -1)}
        </sup>
      );
    return <React.Fragment key={`${key}-${i}`}>{p}</React.Fragment>;
  });
}

function 간이_마크다운({ text }: { text: string }) {
  const lines = text.split('\n');
  const out: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = (k: string) => {
    if (!list) return;
    const Tag = list.ordered ? 'ol' : 'ul';
    out.push(
      <Tag key={k} className={`${list.ordered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1 my-1.5`}>
        {list.items.map((it, i) => (
          <li key={i}>{인라인(it, `${k}-${i}`)}</li>
        ))}
      </Tag>
    );
    list = null;
  };
  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const num = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (bullet || num) {
      const ordered = !!num && !bullet;
      if (list && list.ordered !== ordered) flush(`l${idx}`);
      if (!list) list = { ordered, items: [] };
      list.items.push((bullet ?? num)![1]);
      return;
    }
    flush(`l${idx}`);
    if (!line.trim()) {
      out.push(<div key={`s${idx}`} className="h-2" />);
      return;
    }
    const h = line.match(/^#{1,4}\s+(.*)$/);
    if (h) {
      out.push(<div key={idx} className="font-extrabold text-slate-900 dark:text-white mt-2 mb-1">{인라인(h[1], `h${idx}`)}</div>);
      return;
    }
    const em = line.match(/^_(.+)_$/);
    if (em) {
      out.push(<p key={idx} className="text-[11px] text-slate-400 dark:text-slate-500 italic">{em[1]}</p>);
      return;
    }
    out.push(<p key={idx}>{인라인(line, `p${idx}`)}</p>);
  });
  flush('end');
  return <div className="text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200 space-y-0.5">{out}</div>;
}

// ─────────────────────────────────────────────────────────────
// 본 화면
// ─────────────────────────────────────────────────────────────

export const AI_어시스턴트_워크스페이스: React.FC<Props> = ({
  defaultPersona = 'hospital',
  onOpenAutomationCenter,
  onOpenMultiAgent,
}) => {
  const persona = defaultPersona;
  const { jobs, logs, runningJobIds, nowMs, createJob, toggleJob, executeJob, setSelectedLog } = use업무자동화();

  const [view, setView] = useState<화면_뷰>('chat');
  const [threads, setThreads] = useState<대화[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<어시스턴트_입력_모드>('auto');
  const [busy, setBusy] = useState(false);
  const [geminiKey, setGeminiKey] = useState('');
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [typing, setTyping] = useState<{ msgId: string; len: number } | null>(null);
  const [openTools, setOpenTools] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const timersRef = useRef<number[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 1. 대화 기록 복원 / 저장 (역할별 분리)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(저장_키(persona));
      const parsed = saved ? (JSON.parse(saved) as 대화[]) : [];
      // 새로고침으로 끊긴 실행 중 상태는 정리
      const cleaned = Array.isArray(parsed)
        ? parsed.map((t) => ({
            ...t,
            메시지: t.메시지.map((m) =>
              m.대기
                ? { ...m, 대기: false, 본문: m.본문 || '응답 도중 화면이 새로 고쳐져 중단되었습니다.' }
                : m.agent && m.agent.상태 === 'running'
                  ? { ...m, agent: { ...m.agent, 상태: m.agent.결과 ? 'done' : 'error', 표시단계: m.agent.결과 ? 4 : 0 } as 에이전트_상태 }
                  : m
            ),
          }))
        : [];
      setThreads(cleaned);
      setActiveId(cleaned[0]?.id ?? null);
    } catch {
      setThreads([]);
    }
    setGeminiKey(API키_불러오기('google_gemini_api_key'));
    setLoaded(true);
  }, [persona]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(저장_키(persona), JSON.stringify(threads.slice(0, 최대_대화)));
    } catch {
      // 저장 공간 초과 무시
    }
  }, [threads, loaded, persona]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(fn, ms);
    timersRef.current.push(t);
  };

  const active = useMemo(() => threads.find((t) => t.id === activeId) ?? null, [threads, activeId]);

  // 2. 타이핑 효과
  useEffect(() => {
    if (!typing) return;
    const msg = active?.메시지.find((m) => m.id === typing.msgId);
    if (!msg) {
      setTyping(null);
      return;
    }
    if (typing.len >= msg.본문.length) {
      setTyping(null);
      return;
    }
    const t = window.setTimeout(() => setTyping({ msgId: typing.msgId, len: typing.len + 7 }), 14);
    return () => window.clearTimeout(t);
  }, [typing, active]);

  // 3. 새 메시지 시 스크롤
  const 마지막_길이 = active?.메시지.length ?? 0;
  const 마지막_단계 = active?.메시지[마지막_길이 - 1]?.agent?.표시단계 ?? 0;
  const 타이핑_길이 = typing?.len ?? 0;
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [마지막_길이, 타이핑_길이, 마지막_단계]);

  // ── 대화 상태 헬퍼
  const patchMsg = useCallback((threadId: string, msgId: string, patch: Partial<메시지> | ((m: 메시지) => Partial<메시지>)) => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id !== threadId
          ? t
          : {
              ...t,
              갱신: new Date().toISOString(),
              메시지: t.메시지.map((m) => (m.id === msgId ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) } : m)),
            }
      )
    );
  }, []);

  const pushMsgs = useCallback((threadId: string, msgs: 메시지[]) => {
    setThreads((prev) => {
      const t = prev.find((x) => x.id === threadId);
      if (!t) return prev;
      const updated = { ...t, 갱신: new Date().toISOString(), 메시지: [...t.메시지, ...msgs] };
      return [updated, ...prev.filter((x) => x.id !== threadId)];
    });
  }, []);

  const newThread = () => {
    setActiveId(null);
    setView('chat');
    setInput('');
    later(() => textareaRef.current?.focus(), 50);
  };

  const deleteThread = (id: string) => {
    setThreads((prev) => prev.filter((t) => t.id !== id));
    if (activeId === id) setActiveId(null);
  };

  // ─────────────────────────────────────────────────────────────
  // 전송 (의도별 처리)
  // ─────────────────────────────────────────────────────────────

  const send = async (raw: string, override?: { 의도?: 어시스턴트_의도; 미션?: 멀티에이전트_미션_유형; 새대화?: boolean }) => {
    const text = raw.trim();
    if (!text || busy) return;
    const 의도: 어시스턴트_의도 = override?.의도 ?? (mode === 'auto' ? 의도_분류(text) : mode);

    // 대화 확보
    let threadId = override?.새대화 ? null : activeId;
    const 기존 = threadId ? threads.find((t) => t.id === threadId) : null;
    const 이력 = (기존?.메시지 ?? [])
      .filter((m) => m.종류 === 'text' && !m.대기 && m.본문)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.본문 }));
    if (!기존) {
      threadId = 새_id('thread');
      const t: 대화 = { id: threadId, 제목: 대화_제목_생성(text), 갱신: new Date().toISOString(), 메시지: [] };
      setThreads((prev) => [t, ...prev].slice(0, 최대_대화));
      setActiveId(threadId);
    }
    const tid = threadId!;
    setView('chat');
    setInput('');

    const userMsg: 메시지 = { id: 새_id('m'), role: 'user', 시각: new Date().toISOString(), 종류: 'text', 본문: text };
    const aiId = 새_id('m');

    // ── 예약: 자연어 해석 → 확인 카드 (등록은 사용자가 확인 후)
    if (의도 === 'schedule') {
      const 해석 = { ...자연어_예약_해석(text, 30), 페르소나: persona };
      pushMsgs(tid, [
        userMsg,
        {
          id: aiId,
          role: 'assistant',
          시각: new Date().toISOString(),
          종류: 'schedule',
          본문: `요청을 예약 작업으로 이해했습니다. 아래 내용으로 등록할까요?`,
          schedule: { 해석, 상태: 'proposed' },
        },
      ]);
      return;
    }

    setBusy(true);

    // ── 에이전트 실행
    if (의도 === 'agent') {
      const 미션 = override?.미션 ?? 미션_추천(text, persona);
      const 대상 = 대상_인식(text);
      pushMsgs(tid, [
        userMsg,
        {
          id: aiId,
          role: 'assistant',
          시각: new Date().toISOString(),
          종류: 'agent',
          본문: '',
          agent: { 미션유형: 미션, 미션제목: 미션_제목(미션), 상태: 'running', 표시단계: 0 },
        },
      ]);
      const payload = {
        미션유형: 미션,
        페르소나: persona,
        목표_지시문: text,
        ...(대상.명시 ? { 대상_시군구코드: 대상.시군구코드, 대상_기관명: 대상.기관명 ?? undefined } : {}),
      };
      let 결과: 멀티에이전트_실행_결과;
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (geminiKey) headers['x-gemini-api-key'] = geminiKey;
        const res = await fetch('/api/multi-agent/run', { method: 'POST', headers, body: JSON.stringify(payload) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { ok: boolean; result?: 멀티에이전트_실행_결과 };
        if (!json.ok || !json.result) throw new Error('응답 형식 오류');
        결과 = json.result;
      } catch {
        결과 = 멀티에이전트_오케스트레이션_실행(payload, { 실행엔진: 'client_fallback' });
      }
      patchMsg(tid, aiId, (m) => ({ agent: { ...m.agent!, 결과, 미션제목: 결과.미션제목 } }));
      [1, 2, 3, 4].forEach((step, i) => {
        later(() => {
          patchMsg(tid, aiId, (m) => ({
            agent: { ...m.agent!, 표시단계: step, 상태: step === 4 ? 'done' : 'running' },
            본문: step === 4 ? 결과.단계결과[3]?.핵심요약 ?? '' : m.본문,
          }));
          if (step === 4) setBusy(false);
        }, 650 * (i + 1));
      });
      return;
    }

    // ── 채팅
    pushMsgs(tid, [userMsg, { id: aiId, role: 'assistant', 시각: new Date().toISOString(), 종류: 'text', 본문: '', 대기: true }]);
    let 응답: 어시스턴트_채팅_응답;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (geminiKey) headers['x-gemini-api-key'] = geminiKey;
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({ 질문: text, 이력, 페르소나: persona }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      응답 = (await res.json()) as 어시스턴트_채팅_응답;
      if (!응답.ok) throw new Error('응답 오류');
    } catch {
      // 서버 연결 실패 시 화면 내장 엔진 (지침 원문 검색 제외)
      const 대상 = 대상_인식(text);
      응답 = {
        ok: true,
        답변: 내장_답변_생성(text, 대상, []),
        실행엔진: 'builtin',
        모델: '내장 AI 엔진 (브라우저)',
        도구: [
          { 이름: '대상 인식', 설명: '질문에서 시군구·공공병원 추출', 결과: `${대상.시도명} ${대상.시군구명}`, 상태: 'done' },
          { 이름: '필수의료 진단 엔진', 설명: '헬스맵 250개 시군구 실데이터 진단', 결과: `종합 취약도 '${대상.진단.종합_취약도_등급}'`, 상태: 'done' },
          { 이름: '지침 원문 검색 (RAG)', 설명: '서버 연결 실패로 생략', 결과: '생략', 상태: 'skip' },
        ],
        근거: [],
        대상: { 명시: 대상.명시, 시도명: 대상.시도명, 시군구명: 대상.시군구명, 기관명: 대상.기관명, 종합_취약도_등급: 대상.진단.종합_취약도_등급 },
        후속_제안: 후속_제안_생성(text, 대상, persona),
        소요시간_ms: 0,
        사유: '서버 연결 실패 → 브라우저 내장 엔진',
      };
    }
    patchMsg(tid, aiId, {
      대기: false,
      본문: 응답.답변,
      도구: 응답.도구,
      근거: 응답.근거,
      모델: 응답.모델,
      실행엔진: 응답.실행엔진,
      후속: 응답.후속_제안,
      소요_ms: 응답.소요시간_ms,
      사유: 응답.사유,
    });
    setTyping({ msgId: aiId, len: 0 });
    setBusy(false);
  };

  // ── 예약 카드 처리
  const registerSchedule = (threadId: string, msg: 메시지) => {
    if (!msg.schedule) return;
    const h = msg.schedule.해석;
    const job = createJob(
      {
        제목: h.제목,
        설명: `AI 어시스턴트 대화에서 등록: ${h.사용자_지시문}`,
        페르소나: persona,
        업무유형: h.업무유형,
        대상_시도: h.대상_시도,
        대상_시군구: h.대상_시군구,
        대상_기관명: h.대상_기관명,
        사용자_지시문: h.사용자_지시문,
        주기유형: h.주기유형,
        실행시각: h.실행시각,
        요일: h.요일,
        일자: h.일자,
        분: 0,
        초후: h.초후,
        알림채널: ['portal', 'hwpx_ready'],
        수신자: persona === 'nmc' ? 'NMC 공공보건의료본부 정책기획팀' : `${h.대상_기관명} 기획조정실`,
      },
      false
    );
    patchMsg(threadId, msg.id, { schedule: { ...msg.schedule, 상태: 'registered', jobId: job.id } });
  };

  const downloadReport = async (msgId: string, 결과: 멀티에이전트_실행_결과) => {
    if (downloadingId) return;
    setDownloadingId(msgId);
    const 파일 = `AI어시스턴트_${결과.대상_지역라벨.replace(/\s+/g, '_')}_종합보고서`;
    try {
      const res = await fetch('/api/report/hwpx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: `[AI 에이전트] ${결과.미션제목}`, fileName: `${파일}.hwpx`, markdownContent: 결과.최종_마크다운_보고서 }),
      });
      if (!res.ok) throw new Error('HWPX 생성 실패');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${파일}.hwpx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      const blob = new Blob([결과.최종_마크다운_보고서], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${파일}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingId(null);
    }
  };

  const copyMsg = async (m: 메시지) => {
    await copy_text_to_clipboard(m.agent?.결과?.최종_마크다운_보고서 ?? m.본문);
    setCopiedId(m.id);
    later(() => setCopiedId(null), 1500);
  };

  // ── 파생 데이터
  const myJobs = jobs.filter((j) => j.페르소나 === persona);
  const myLogs = logs.filter((l) => l.페르소나 === persona).slice(0, 12);
  const activeJobs = myJobs.filter((j) => j.활성);
  const nextJob =
    activeJobs
      .filter((j) => j.다음실행_ISO)
      .sort((a, b) => new Date(a.다음실행_ISO!).getTime() - new Date(b.다음실행_ISO!).getTime())[0] ?? null;
  const agentRuns = useMemo(
    () =>
      threads.flatMap((t) =>
        t.메시지.filter((m) => m.종류 === 'agent' && m.agent).map((m) => ({ thread: t, msg: m }))
      ),
    [threads]
  );
  const presets = 멀티에이전트_미션_프리셋_목록.filter((p) => p.페르소나 === persona);
  const 추천 = 추천_프롬프트_목록(persona);
  const 판별 = input.trim() ? (mode === 'auto' ? 의도_분류(input) : mode) : null;
  const 역할_라벨 = persona === 'nmc' ? 'NMC 정책 담당자' : '의료기관 담당자';
  const 메뉴_번호 = persona === 'nmc' ? '3-7' : '2-9';

  // ─────────────────────────────────────────────────────────────
  // 렌더 조각
  // ─────────────────────────────────────────────────────────────

  const 도구_타임라인 = (m: 메시지) => {
    if (!m.도구?.length) return null;
    const open = openTools[m.id];
    return (
      <div className="mb-2">
        <button
          onClick={() => setOpenTools((p) => ({ ...p, [m.id]: !open }))}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <Wrench className="w-3.5 h-3.5" />
          AI가 거친 단계 {m.도구.length}개
          {m.소요_ms !== undefined && m.소요_ms > 0 && <span className="text-slate-400">· {(m.소요_ms / 1000).toFixed(1)}초</span>}
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
        {open && (
          <ol className="mt-2 ml-1 border-l-2 border-slate-200 dark:border-slate-700 pl-3 space-y-1.5">
            {m.도구.map((d, i) => (
              <li key={i} className="text-[11.5px]">
                <div className="flex items-center gap-1.5">
                  {d.상태 === 'done' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <span className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                  )}
                  <span className="font-bold text-slate-700 dark:text-slate-200">{d.이름}</span>
                  <span className="text-slate-400">· {d.설명}</span>
                </div>
                <div className="ml-5 text-slate-500 dark:text-slate-400">{d.결과}</div>
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  };

  const 근거_목록 = (m: 메시지) =>
    m.근거?.length ? (
      <div className="mt-3 grid gap-1.5">
        <div className="flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
          <BookOpen className="w-3.5 h-3.5" /> 2026 책임의료기관 통합 사업 안내 원문 근거
        </div>
        {m.근거.map((g) => (
          <details key={g.번호} className="group rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-2.5 py-1.5">
            <summary className="cursor-pointer list-none flex items-center gap-1.5 text-[11.5px]">
              <span className="px-1 rounded bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-200 text-[10px] font-bold">{g.번호}</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">{g.쪽_표시}</span>
              <span className="text-slate-400 truncate">{g.구분}</span>
              <ChevronRight className="w-3 h-3 ml-auto text-slate-400 group-open:rotate-90 transition-transform" />
            </summary>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{g.발췌}</p>
          </details>
        ))}
      </div>
    ) : null;

  const 후속_버튼 = (m: 메시지) =>
    m.후속?.length && !(typing?.msgId === m.id) ? (
      <div className="mt-3 flex flex-wrap gap-1.5">
        {m.후속.map((s, i) => (
          <button
            key={i}
            disabled={busy}
            onClick={() => send(s.입력문, { 의도: s.종류 })}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-semibold hover:shadow-sm disabled:opacity-50 ${의도_색상[s.종류]}`}
          >
            {의도_아이콘[s.종류]}
            {s.라벨}
          </button>
        ))}
      </div>
    ) : null;

  const 에이전트_카드 = (m: 메시지) => {
    const a = m.agent!;
    const preset = 멀티에이전트_미션_프리셋_목록.find((p) => p.id === a.미션유형);
    const names = a.결과?.단계결과.map((s) => s.agentName) ?? preset?.참여_에이전트_요약 ?? ['진단 AI', '경영 AI', '지침 AI', '종합 AI'];
    return (
      <div className="rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-2.5 bg-violet-50/80 dark:bg-violet-950/40 border-b border-violet-100 dark:border-violet-900 flex items-center gap-2">
          <Bot className="w-4 h-4 text-violet-600 dark:text-violet-300" />
          <span className="text-[13px] font-bold text-violet-900 dark:text-violet-100">에이전트 실행 · {a.미션제목}</span>
          <span className="ml-auto text-[11px] font-semibold">
            {a.상태 === 'running' ? (
              <span className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> {a.표시단계}/4 진행
              </span>
            ) : a.상태 === 'done' ? (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> 완료
              </span>
            ) : (
              <span className="text-rose-500">중단됨</span>
            )}
          </span>
        </div>
        <div className="p-4 space-y-2.5">
          {a.결과 && (
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <MapPin className="w-3 h-3" /> {a.결과.대상_지역라벨} · {a.결과.대상_기관명}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <Cpu className="w-3 h-3" /> {a.결과.실행엔진 === 'server_api' ? '서버 실행' : '브라우저 실행'}
                {a.결과.AI모델 ? ` · ${a.결과.AI모델}` : ''}
              </span>
            </div>
          )}
          {names.map((name, i) => {
            const step = a.결과?.단계결과[i];
            const done = a.표시단계 > i;
            const current = a.상태 === 'running' && a.표시단계 === i;
            return (
              <div key={i} className={`flex gap-3 ${!done && !current ? 'opacity-45' : ''}`}>
                <div className="flex flex-col items-center">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-white text-[11px] font-bold ${done ? 에이전트_색상[i] : 'bg-slate-300 dark:bg-slate-600'}`}>
                    {current ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : i + 1}
                  </div>
                  {i < 3 && <div className="w-px flex-1 bg-slate-200 dark:bg-slate-700 my-1" />}
                </div>
                <div className="flex-1 pb-1 min-w-0">
                  <div className="text-[12.5px] font-bold text-slate-800 dark:text-slate-100">
                    {name}
                    {step && done && <span className="ml-1.5 font-normal text-slate-400">· {step.roleTitle}</span>}
                  </div>
                  {current && <div className="text-[11.5px] text-violet-600 dark:text-violet-300">실데이터 분석 중…</div>}
                  {step && done && (
                    <>
                      <div className="text-[12px] text-slate-600 dark:text-slate-300 leading-snug mt-0.5">{step.핵심요약}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {step.호출엔진목록.slice(0, 3).map((e) => (
                          <span key={e} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-500 dark:text-slate-400">
                            {e}
                          </span>
                        ))}
                      </div>
                      {step.핸드오프_대상 && (
                        <div className="mt-1 text-[11px] text-slate-400 inline-flex items-center gap-1">
                          <ArrowRight className="w-3 h-3" /> {step.핸드오프_대상}에게 전달
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {a.상태 === 'done' && a.결과 && (
            <div className="mt-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3">
              <div className="text-[12px] font-bold text-slate-800 dark:text-slate-100 mb-1.5">우선 실행과제</div>
              <ol className="space-y-1">
                {a.결과.우선_실행과제.slice(0, 3).map((t) => (
                  <li key={t.순위} className="text-[12px] text-slate-600 dark:text-slate-300">
                    <span className="font-bold text-violet-600 dark:text-violet-300 mr-1">{t.순위}.</span>
                    {t.제목} <span className="text-slate-400">({t.담당영역})</span>
                  </li>
                ))}
              </ol>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  onClick={() => downloadReport(m.id, a.결과!)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[12px] font-bold"
                >
                  {downloadingId === m.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                  종합 보고서 (HWPX)
                </button>
                <button
                  disabled={busy}
                  onClick={() => send(`${a.결과!.예약추천_지시문} 매주 월요일 8시 30분에 예약해줘`, { 의도: 'schedule' })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-bold disabled:opacity-50 ${의도_색상.schedule}`}
                >
                  <CalendarClock className="w-3.5 h-3.5" /> 매주 자동 실행 예약
                </button>
                {onOpenMultiAgent && (
                  <button
                    onClick={onOpenMultiAgent}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[12px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                  >
                    2-8 상세 화면 <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const 예약_카드 = (threadId: string, m: 메시지) => {
    const s = m.schedule!;
    const h = s.해석;
    const job: 자동화_업무_정의 | undefined = s.jobId ? jobs.find((j) => j.id === s.jobId) : undefined;
    const jobLogs = s.jobId ? logs.filter((l) => l.jobId === s.jobId) : [];
    const running = s.jobId ? runningJobIds.includes(s.jobId) : false;
    return (
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-2.5 bg-emerald-50/80 dark:bg-emerald-950/40 border-b border-emerald-100 dark:border-emerald-900 flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
          <span className="text-[13px] font-bold text-emerald-900 dark:text-emerald-100">예약 작업</span>
          <span className="ml-auto text-[11px] font-semibold">
            {s.상태 === 'proposed' && <span className="text-amber-600 dark:text-amber-400">확인 대기</span>}
            {s.상태 === 'cancelled' && <span className="text-slate-400">취소됨</span>}
            {s.상태 === 'registered' && !job && <span className="text-slate-400">스케줄러에서 삭제됨</span>}
            {s.상태 === 'registered' && job && (
              <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> 등록됨
              </span>
            )}
          </span>
        </div>
        <div className="p-4">
          <dl className="grid grid-cols-[80px_1fr] gap-y-1.5 text-[12px]">
            <dt className="text-slate-400">작업</dt>
            <dd className="font-semibold text-slate-800 dark:text-slate-100">{업무유형_메타[h.업무유형].라벨}</dd>
            <dt className="text-slate-400">대상</dt>
            <dd className="text-slate-700 dark:text-slate-200">
              {h.대상_시도} {h.대상_시군구} · {h.대상_기관명}
            </dd>
            <dt className="text-slate-400">일정</dt>
            <dd className="text-slate-700 dark:text-slate-200">{예약_주기_라벨(h)}</dd>
            <dt className="text-slate-400">연동 엔진</dt>
            <dd className="text-slate-500 dark:text-slate-400">{업무유형_메타[h.업무유형].연동엔진}</dd>
            <dt className="text-slate-400">결과 전달</dt>
            <dd className="text-slate-500 dark:text-slate-400">포털 알림 · HWPX 보고서</dd>
          </dl>

          {s.상태 === 'proposed' && (
            <div className="mt-3 flex gap-1.5">
              <button
                onClick={() => registerSchedule(threadId, m)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold"
              >
                <Check className="w-3.5 h-3.5" /> 예약 등록
              </button>
              <button
                onClick={() => patchMsg(threadId, m.id, { schedule: { ...s, 상태: 'cancelled' } })}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[12px] font-semibold text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                취소
              </button>
            </div>
          )}

          {s.상태 === 'registered' && job && (
            <div className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3 space-y-2">
              <div className="flex items-center gap-2 text-[12px]">
                {running ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> 지금 실행 중…
                  </span>
                ) : job.활성 && job.다음실행_ISO ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                    <Clock className="w-3.5 h-3.5 text-emerald-500" /> 다음 실행 {남은시간(job.다음실행_ISO, nowMs)}
                    <span className="font-normal text-slate-400">({KST_일시_포맷(job.다음실행_ISO)})</span>
                  </span>
                ) : (
                  <span className="text-slate-500">대기 중인 실행 없음 (실행 {job.실행횟수}회)</span>
                )}
                <button
                  disabled={running}
                  onClick={() => void executeJob(job, 'manual')}
                  className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <Play className="w-3 h-3" /> 지금 실행
                </button>
              </div>
              {jobLogs.slice(0, 2).map((log) => (
                <button
                  key={log.id}
                  onClick={() => setSelectedLog(log)}
                  className="w-full text-left rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-2 hover:border-emerald-300 dark:hover:border-emerald-700"
                >
                  <div className="flex items-center gap-1.5 text-[11px]">
                    {log.상태 === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                    )}
                    <span className="font-bold text-slate-700 dark:text-slate-200">실행 결과</span>
                    <span className="text-slate-400">{KST_일시_포맷(log.실행시각_ISO)}</span>
                    {log.경보건수 > 0 && <span className="text-amber-600 font-semibold">경보 {log.경보건수}건</span>}
                    <span className="ml-auto text-emerald-600 dark:text-emerald-400 font-semibold">보고서 보기 →</span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-slate-600 dark:text-slate-300 line-clamp-2">{log.한줄요약}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const 메시지_렌더 = (threadId: string, m: 메시지) => {
    if (m.role === 'user') {
      return (
        <div key={m.id} className="flex justify-end">
          <div className="max-w-[78%] rounded-2xl rounded-br-md bg-slate-800 dark:bg-slate-700 text-white px-4 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap">
            {m.본문}
          </div>
        </div>
      );
    }
    const isTyping = typing?.msgId === m.id;
    const shown = isTyping ? m.본문.slice(0, typing!.len) : m.본문;
    return (
      <div key={m.id} className="flex gap-3">
        <div className="w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-sky-500 to-violet-600 flex items-center justify-center text-white shadow-sm">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0 pt-1">
          {m.종류 === 'text' && (
            <>
              {m.대기 ? (
                <div className="flex items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" /> 실데이터와 지침 원문을 찾는 중…
                </div>
              ) : (
                <>
                  {도구_타임라인(m)}
                  <간이_마크다운 text={shown} />
                  {!isTyping && 근거_목록(m)}
                  {!isTyping && (
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded ${
                          m.실행엔진 === 'gemini'
                            ? 'bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        <Cpu className="w-3 h-3" /> {m.모델}
                      </span>
                      {m.사유 && <span title={m.사유}>{m.사유}</span>}
                      <button onClick={() => copyMsg(m)} className="ml-auto inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-200">
                        {copiedId === m.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} 복사
                      </button>
                    </div>
                  )}
                  {후속_버튼(m)}
                </>
              )}
            </>
          )}
          {m.종류 === 'agent' && (
            <>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 mb-2">
                요청을 <strong>에이전트 실행</strong>으로 처리합니다. 4개 전문 AI가 실데이터를 주고받으며 순서대로 일합니다.
              </p>
              {에이전트_카드(m)}
            </>
          )}
          {m.종류 === 'schedule' && (
            <>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 mb-2">{m.본문}</p>
              {예약_카드(threadId, m)}
            </>
          )}
        </div>
      </div>
    );
  };

  // ─────────────────────────────────────────────────────────────
  // 화면
  // ─────────────────────────────────────────────────────────────

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
      {/* 상단 안내 */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300 text-[11px] font-bold">
            <Sparkles className="w-3.5 h-3.5" /> {메뉴_번호} · ISP TO-BE 생성형 AI 서비스 도입 시연
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">공공의료 AI 어시스턴트</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            범용 생성형 AI 서비스처럼 <strong className="text-sky-600 dark:text-sky-300">채팅</strong>으로 묻고,{' '}
            <strong className="text-violet-600 dark:text-violet-300">에이전트</strong>에게 보고서를 맡기고,{' '}
            <strong className="text-emerald-600 dark:text-emerald-300">예약</strong>으로 반복 업무를 자동화합니다. 답변은 플랫폼 실데이터·지침 원문을 근거로 합니다.
          </p>
        </div>
        <div className="flex gap-2 text-[11px] shrink-0">
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/20 px-3 py-2">
            <div className="font-bold text-rose-600 dark:text-rose-400">AS-IS</div>
            <div className="text-slate-600 dark:text-slate-300">메뉴별로 화면을 찾아 조회·취합</div>
          </div>
          <div className="rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/60 dark:bg-sky-950/20 px-3 py-2">
            <div className="font-bold text-sky-600 dark:text-sky-400">TO-BE</div>
            <div className="text-slate-600 dark:text-slate-300">한 줄 요청 → AI가 조회·작성·예약까지</div>
          </div>
        </div>
      </div>

      {/* 앱 프레임 */}
      <div className="flex h-[calc(100vh-330px)] min-h-[560px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121317] shadow-sm overflow-hidden">
        {/* 좌측 레일 */}
        <aside className="w-[250px] shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0f1013] flex flex-col">
          <div className="p-3">
            <button
              onClick={newThread}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-900 text-[13px] font-bold shadow-sm"
            >
              <Plus className="w-4 h-4" /> 새 대화
            </button>
          </div>
          <nav className="px-2 space-y-0.5">
            {(
              [
                { id: 'chat', label: '채팅', icon: <MessageSquare className="w-4 h-4" />, badge: null },
                { id: 'agents', label: '에이전트', icon: <Bot className="w-4 h-4" />, badge: agentRuns.length || null },
                { id: 'schedules', label: '예약 작업', icon: <CalendarClock className="w-4 h-4" />, badge: activeJobs.length || null },
              ] as { id: 화면_뷰; label: string; icon: React.ReactNode; badge: number | null }[]
            ).map((n) => (
              <button
                key={n.id}
                onClick={() => setView(n.id)}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[13px] font-semibold transition-colors ${
                  view === n.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800/60'
                }`}
              >
                {n.icon}
                {n.label}
                {n.badge !== null && (
                  <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">{n.badge}</span>
                )}
              </button>
            ))}
          </nav>
          <div className="mt-4 px-4 text-[10.5px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
            <History className="w-3 h-3" /> 최근 대화
          </div>
          <div className="flex-1 overflow-y-auto px-2 py-1.5 space-y-0.5">
            {threads.length === 0 && <div className="px-2.5 py-2 text-[12px] text-slate-400">아직 대화가 없습니다.</div>}
            {threads.map((t) => (
              <div
                key={t.id}
                className={`group flex items-center rounded-lg ${
                  view === 'chat' && t.id === activeId ? 'bg-white dark:bg-slate-800 shadow-sm' : 'hover:bg-white/70 dark:hover:bg-slate-800/60'
                }`}
              >
                <button
                  onClick={() => {
                    setActiveId(t.id);
                    setView('chat');
                  }}
                  className="flex-1 min-w-0 text-left px-2.5 py-1.5 text-[12.5px] text-slate-700 dark:text-slate-300 truncate"
                  title={t.제목}
                >
                  {t.제목}
                </button>
                <button
                  onClick={() => deleteThread(t.id)}
                  className="opacity-0 group-hover:opacity-100 p-1 mr-1 text-slate-400 hover:text-rose-500"
                  title="대화 삭제"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="p-3 border-t border-slate-200 dark:border-slate-800">
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-slate-700 dark:text-slate-200">
                <span className={`w-2 h-2 rounded-full ${geminiKey ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                {geminiKey ? 'Gemini 연결됨' : '내장 AI 엔진 시연 모드'}
              </div>
              <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">
                {geminiKey ? '근거 발췌만 넘겨 문장형 답변을 생성합니다.' : '실데이터·지침 근거를 조합해 답합니다. 키를 연결하면 문장형 답변이 됩니다.'}
              </p>
              <button
                onClick={() => setKeyModalOpen(true)}
                className="mt-2 w-full inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Key className="w-3 h-3" /> Gemini API 키 {geminiKey ? '변경' : '연결'}
              </button>
            </div>
          </div>
        </aside>

        {/* 우측 본문 */}
        <section className="flex-1 min-w-0 flex flex-col">
          {view === 'chat' && (
            <>
              <div className="h-12 shrink-0 border-b border-slate-200 dark:border-slate-800 px-5 flex items-center gap-2">
                <span className="text-[13.5px] font-bold text-slate-800 dark:text-slate-100 truncate">{active?.제목 ?? '새 대화'}</span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">{역할_라벨}</span>
                {nextJob && (
                  <button
                    onClick={() => setView('schedules')}
                    className="ml-auto inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
                  >
                    <Clock className="w-3.5 h-3.5" /> 다음 예약 {남은시간(nextJob.다음실행_ISO, nowMs)} · {nextJob.제목.slice(0, 22)}
                  </button>
                )}
              </div>

              <div ref={scrollRef} className="flex-1 overflow-y-auto">
                {!active || active.메시지.length === 0 ? (
                  <div className="max-w-3xl mx-auto px-6 pt-14 pb-6">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-violet-600 flex items-center justify-center text-white shadow-lg">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <h2 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">무엇을 도와드릴까요?</h2>
                    <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">
                      {역할_라벨} 업무를 위한 AI입니다. 질문, 보고서 작성, 정기 업무 예약을 한 줄로 요청해 보세요.
                    </p>
                    <div className="mt-6 grid sm:grid-cols-2 gap-2.5">
                      {추천.map((p) => (
                        <button
                          key={p.입력문}
                          disabled={busy}
                          onClick={() => send(p.입력문, { 의도: p.종류 })}
                          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600 hover:shadow-sm p-3.5 transition-all disabled:opacity-50"
                        >
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${의도_색상[p.종류]}`}>
                            {의도_아이콘[p.종류]} {p.제목}
                          </span>
                          <div className="mt-2 text-[13px] text-slate-700 dark:text-slate-200 leading-snug">{p.입력문}</div>
                        </button>
                      ))}
                    </div>
                    <div className="mt-6 grid grid-cols-3 gap-2.5">
                      {(['chat', 'agent', 'schedule'] as 어시스턴트_의도[]).map((k) => (
                        <div key={k} className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3">
                          <div className={`inline-flex items-center gap-1 text-[12px] font-bold ${의도_색상[k].split(' ').slice(0, 1).join(' ')}`}>
                            {의도_아이콘[k]} {의도_메타[k].라벨}
                          </div>
                          <div className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">{의도_메타[k].설명}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="max-w-3xl mx-auto px-6 py-6 space-y-6">{active.메시지.map((m) => 메시지_렌더(active.id, m))}</div>
                )}
              </div>

              {/* 입력창 */}
              <div className="shrink-0 px-5 pb-4 pt-2">
                <div className="max-w-3xl mx-auto rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm focus-within:border-sky-400 dark:focus-within:border-sky-600 transition-colors">
                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        void send(input);
                      }
                    }}
                    rows={2}
                    placeholder="예: 영월군 분만 취약 원인 알려줘 / 삼척의료원 경영 진단 보고서 작성해줘 / 매일 9시 응급 병상 점검 예약해줘"
                    className="w-full resize-none bg-transparent px-4 pt-3 text-[13.5px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                  />
                  <div className="flex items-center gap-1.5 px-3 pb-2.5">
                    <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
                      {(['auto', 'chat', 'agent', 'schedule'] as 어시스턴트_입력_모드[]).map((k) => (
                        <button
                          key={k}
                          onClick={() => setMode(k)}
                          className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold inline-flex items-center gap-1 ${
                            mode === k ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {k === 'auto' ? <Zap className="w-3.5 h-3.5" /> : 의도_아이콘[k]}
                          {k === 'auto' ? '자동' : 의도_메타[k].라벨}
                        </button>
                      ))}
                    </div>
                    {판별 && mode === 'auto' && (
                      <span className={`text-[11px] px-2 py-0.5 rounded-full border font-semibold ${의도_색상[판별]}`}>→ {의도_메타[판별].라벨}로 처리</span>
                    )}
                    <button
                      disabled={!input.trim() || busy}
                      onClick={() => void send(input)}
                      className="ml-auto w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center disabled:opacity-30"
                      title="보내기 (Enter)"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <p className="max-w-3xl mx-auto mt-1.5 text-center text-[10.5px] text-slate-400">
                  AI 답변은 플랫폼 탑재 데이터와 지침 원문 발췌에 근거하며, 공식 판단 전 원문 확인이 필요합니다.
                </p>
              </div>
            </>
          )}

          {view === 'agents' && (
            <div className="flex-1 overflow-y-auto">
              <div className="max-w-4xl mx-auto px-6 py-6 space-y-6">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">에이전트</h2>
                  <p className="text-[13px] text-slate-500 dark:text-slate-400">
                    한 줄 목표를 주면 진단·경영·지침·문서 4개 전문 AI가 순서대로 협업해 보고서까지 완성합니다. 채팅창에서 &ldquo;~보고서 작성해줘&rdquo;라고 해도 실행됩니다.
                  </p>
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {presets.map((p) => (
                    <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-950 flex items-center justify-center text-violet-600 dark:text-violet-300">
                          <Bot className="w-4 h-4" />
                        </div>
                        <div className="text-[14px] font-bold text-slate-800 dark:text-slate-100">{p.짧은제목}</div>
                      </div>
                      <p className="mt-2 text-[12.5px] text-slate-500 dark:text-slate-400 leading-snug flex-1">{p.설명}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {p.참여_에이전트_요약.map((n, i) => (
                          <span key={n} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10.5px] text-slate-600 dark:text-slate-300">
                            <span className={`w-1.5 h-1.5 rounded-full ${에이전트_색상[i]}`} /> {n}
                          </span>
                        ))}
                      </div>
                      <div className="mt-1.5 text-[11px] text-slate-400">산출물: {p.기대산출물}</div>
                      <button
                        disabled={busy}
                        onClick={() => send(p.기본_지시문, { 의도: 'agent', 미션: p.id, 새대화: true })}
                        className="mt-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[12.5px] font-bold disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5" /> 실행하기
                      </button>
                    </div>
                  ))}
                </div>
                <div>
                  <h3 className="text-[14px] font-bold text-slate-800 dark:text-slate-100 mb-2">실행 기록</h3>
                  {agentRuns.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-[12.5px] text-slate-400">
                      아직 실행한 에이전트가 없습니다.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                      {agentRuns.map(({ thread, msg }) => (
                        <button
                          key={msg.id}
                          onClick={() => {
                            setActiveId(thread.id);
                            setView('chat');
                          }}
                          className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                          {msg.agent!.상태 === 'done' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : msg.agent!.상태 === 'running' ? (
                            <Loader2 className="w-4 h-4 text-violet-500 animate-spin shrink-0" />
                          ) : (
                            <X className="w-4 h-4 text-rose-500 shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 truncate">{msg.agent!.미션제목}</div>
                            <div className="text-[11.5px] text-slate-400 truncate">
                              {msg.agent!.결과 ? `${msg.agent!.결과.대상_지역라벨} · ${msg.agent!.결과.대상_기관명} · ` : ''}
                              {KST_일시_포맷(msg.시각)}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-400">대화 보기 →</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {view === 'schedules' && (
            <div className="flex-1 overflow-y-auto">
              <div className="max-w-4xl mx-auto px-6 py-6 space-y-5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">예약 작업</h2>
                    <p className="text-[13px] text-slate-500 dark:text-slate-400">
                      채팅에서 &ldquo;매주 월요일 8시 30분에 ~ 예약해줘&rdquo;처럼 말하면 등록됩니다. 예약 시각이 되면 AI가 자동 실행하고 결과를 알림으로 보냅니다.
                    </p>
                  </div>
                  {onOpenAutomationCenter && (
                    <button
                      onClick={onOpenAutomationCenter}
                      className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[12px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {persona === 'nmc' ? '3-5' : '2-7'} 스케줄러 상세 <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                    <div className="text-[11px] text-slate-400">활성 예약</div>
                    <div className="text-xl font-extrabold text-slate-900 dark:text-white">
                      {activeJobs.length}
                      <span className="text-[12px] font-semibold text-slate-400"> / {myJobs.length}건</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                    <div className="text-[11px] text-slate-400">다음 실행</div>
                    <div className="text-[15px] font-extrabold text-emerald-600 dark:text-emerald-400">{nextJob ? 남은시간(nextJob.다음실행_ISO, nowMs) : '-'}</div>
                    <div className="text-[11px] text-slate-400 truncate">{nextJob?.제목 ?? ''}</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                    <div className="text-[11px] text-slate-400">최근 실행 결과</div>
                    <div className="text-xl font-extrabold text-slate-900 dark:text-white">
                      {myLogs.length}
                      <span className="text-[12px] font-semibold text-amber-500"> · 경보 {myLogs.reduce((n, l) => n + l.경보건수, 0)}건</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {myJobs.length === 0 && <div className="p-6 text-center text-[12.5px] text-slate-400">등록된 예약이 없습니다.</div>}
                  {myJobs.map((j) => {
                    const running = runningJobIds.includes(j.id);
                    return (
                      <div key={j.id} className="px-4 py-3 flex items-center gap-3">
                        <button
                          onClick={() => toggleJob(j.id)}
                          title={j.활성 ? '일시 중지' : '다시 켜기'}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            j.활성 ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                          }`}
                        >
                          {j.활성 ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${업무유형_메타[j.업무유형].배지색상}`}>{업무유형_메타[j.업무유형].짧은라벨}</span>
                            <span className={`text-[13px] font-semibold truncate ${j.활성 ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400 line-through'}`}>{j.제목}</span>
                          </div>
                          <div className="text-[11.5px] text-slate-400 mt-0.5">
                            {j.주기유형 === 'once' ? '1회 예약' : 주기_설명_포맷(j)} · 실행 {j.실행횟수}회
                            {j.활성 && j.다음실행_ISO && (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold"> · 다음 {남은시간(j.다음실행_ISO, nowMs)}</span>
                            )}
                          </div>
                        </div>
                        <button
                          disabled={running}
                          onClick={() => void executeJob(j, 'manual')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
                        >
                          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                          {running ? '실행 중' : '지금 실행'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <h3 className="text-[14px] font-bold text-slate-800 dark:text-slate-100 mb-2">최근 실행 결과</h3>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {myLogs.length === 0 && <div className="p-6 text-center text-[12.5px] text-slate-400">아직 실행 결과가 없습니다.</div>}
                    {myLogs.map((log) => (
                      <button
                        key={log.id}
                        onClick={() => setSelectedLog(log)}
                        className="w-full text-left px-4 py-2.5 flex items-start gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        {log.상태 === 'success' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 truncate">{log.jobTitle}</div>
                          <div className="text-[11.5px] text-slate-500 dark:text-slate-400 line-clamp-1">{log.한줄요약}</div>
                        </div>
                        <div className="text-[10.5px] text-slate-400 shrink-0 text-right">
                          {KST_일시_포맷(log.실행시각_ISO)}
                          {!log.읽음 && <div className="text-sky-500 font-bold">새 결과</div>}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <구글_api키_설정_모달
        is_open={keyModalOpen}
        on_close={() => setKeyModalOpen(false)}
        on_key_saved={(k) => setGeminiKey(k)}
      />
    </div>
  );
};
