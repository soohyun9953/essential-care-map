'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ExternalLink, Globe } from 'lucide-react';
import { 대외포털_사이트_목록 } from '@/lib/대외포털_구조';

// 헤더 「대외포털」 메뉴 (국가통계포털 KOSIS 상단 메뉴 방식)
// - 커서를 올리거나 키보드 초점이 가면 헤더 전체 너비로 4개 사이트 메뉴가 펼쳐진다
// - 누르면 대외포털 화면으로 이동한다. 외부 사이트 링크는 모두 새 창
// 펼침 판은 헤더(sticky)를 기준으로 전체 너비에 놓으므로, 감싸는 요소에 relative를 주지 않는다.
// 헤더가 두 줄로 접히는 폭에서도 버튼 바로 아래에 붙도록 세로 위치는 버튼 위치에서 계산한다
export function 대외포털_메뉴({ 활성, on_open_portal }: { 활성: boolean; on_open_portal: () => void }) {
  const [열림, set_열림] = useState(false);
  const [판_위치, set_판_위치] = useState(0);
  const 버튼_ref = useRef<HTMLButtonElement>(null);
  const 닫기_타이머 = useRef<ReturnType<typeof setTimeout> | null>(null);

  const 타이머_해제 = () => {
    if (닫기_타이머.current) clearTimeout(닫기_타이머.current);
    닫기_타이머.current = null;
  };
  const 열기 = () => {
    타이머_해제();
    const 버튼 = 버튼_ref.current;
    if (버튼) set_판_위치(버튼.offsetTop + 버튼.offsetHeight + 8);
    set_열림(true);
  };
  // 버튼에서 펼침 판으로 커서를 옮기는 동안 닫히지 않게 잠시 기다린다
  const 늦게_닫기 = () => {
    타이머_해제();
    닫기_타이머.current = setTimeout(() => set_열림(false), 250);
  };

  useEffect(() => 타이머_해제, []);

  return (
    <div
      onMouseEnter={열기}
      onMouseLeave={늦게_닫기}
      onFocus={열기}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) set_열림(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') set_열림(false);
      }}
    >
      <button
        ref={버튼_ref}
        type="button"
        aria-expanded={열림}
        aria-controls="external-portal-menu"
        onClick={() => {
          타이머_해제();
          set_열림(false);
          on_open_portal();
        }}
        className={`px-3 py-1.5 rounded-xl border text-xs font-black transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
          활성
            ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
            : 'bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 border-teal-300 dark:border-teal-800 hover:border-teal-600'
        }`}
      >
        <Globe className="w-3.5 h-3.5" />
        <span>대외포털</span>
        <ChevronDown className={`hidden min-[1800px]:block w-3 h-3 transition-transform ${열림 ? 'rotate-180' : ''}`} />
      </button>

      {열림 && (
        <nav
          id="external-portal-menu"
          aria-label="대외포털 사이트"
          style={{ top: 판_위치 }}
          className="absolute left-0 right-0 z-10 bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800 shadow-lg"
        >
          <ul className="max-w-6xl mx-auto grid grid-cols-4">
            {대외포털_사이트_목록.map((s) => (
              <li key={s.키} className="px-5 py-5 odd:bg-slate-50 dark:odd:bg-slate-800/50">
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${s.정식명칭} 새 창으로 열기`}
                  className="flex items-center gap-1.5 text-base font-black text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-300 hover:underline underline-offset-4"
                >
                  {s.이름}
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-label="새 창" />
                </a>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{s.설명}</p>
                <ul className="mt-3 space-y-2 text-[13px] text-slate-700 dark:text-slate-300">
                  {s.메뉴.map((m) => (
                    <li key={m.이름}>
                      <a
                        href={m.url ?? s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={m.url ? `${m.이름} 새 창으로 열기` : `${s.정식명칭} 첫 화면을 새 창으로 열기 (사이트의 「${m.이름}」 메뉴에서 이용)`}
                        className="hover:text-teal-700 dark:hover:text-teal-300 hover:underline underline-offset-4"
                      >
                        {m.이름}
                      </a>
                    </li>
                  ))}
                  {s.로그인_전용 && <li className="text-slate-500 dark:text-slate-400">로그인 후 이용</li>}
                </ul>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
