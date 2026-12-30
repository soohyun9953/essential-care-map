'use client';

import React from 'react';
import { ArrowRight, BarChart3, ClipboardCheck, ExternalLink, Map, Warehouse, type LucideIcon } from 'lucide-react';
import { 대외포털_사이트_목록, 대외포털_이름, type 대외포털_사이트_키 } from '@/lib/대외포털_구조';
import { 서브탭_찾기 } from '@/lib/페르소나_메뉴_구조';

const 아이콘: Record<대외포털_사이트_키, LucideIcon> = {
  cp: ClipboardCheck,
  resource: Warehouse,
  management: BarChart3,
  healthmap: Map,
};

/** 대외포털 화면: 외부 공식 사이트 4곳으로 이동 + 이 플랫폼의 관련 화면 바로가기 */
export function 대외포털_화면({ on_open_persona_subtab }: { on_open_persona_subtab: (subtab_id: string) => void }) {
  return (
    <div className="flex-1 w-full">
      <section className="bg-gradient-to-r from-sky-900 via-teal-800 to-teal-700 text-white">
        <div className="max-w-6xl mx-auto px-6 py-10">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{대외포털_이름}</h1>
          <p className="mt-2 text-sm sm:text-base text-teal-50">
            CP모니터링, 자원관리, 경영모니터링, 헬스맵 사이트로 이동합니다. 사이트는 새 창으로 열립니다.
          </p>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-2 gap-5">
        {대외포털_사이트_목록.map((s) => {
          const Icon = 아이콘[s.키];
          return (
            <article
              key={s.키}
              className="flex flex-col rounded-2xl bg-white dark:bg-[#161820] border border-slate-200 dark:border-slate-800 p-6"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                  <Icon className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-black text-slate-900 dark:text-white">{s.이름}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{s.정식명칭}</p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-700 dark:text-slate-300">{s.설명}</p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {s.로그인_전용 ? '해당 사이트의 계정으로 로그인해야 이용할 수 있습니다.' : `주요 메뉴: ${s.메뉴.map((m) => m.이름).join(', ')}`}
              </p>

              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex self-start items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold transition"
              >
                {s.이름} 사이트 열기
                <ExternalLink className="w-4 h-4" aria-label="새 창" />
              </a>

              <div className="mt-auto pt-5">
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400">이 플랫폼의 관련 화면</h3>
                  <ul className="mt-2 space-y-1">
                    {s.관련_서브탭_ids.map((id) => {
                      const 찾음 = 서브탭_찾기(id);
                      return 찾음 ? (
                        <li key={id}>
                          <button
                            type="button"
                            onClick={() => on_open_persona_subtab(id)}
                            className="inline-flex items-center gap-1.5 text-left text-sm text-blue-700 dark:text-blue-400 hover:underline underline-offset-4 cursor-pointer"
                          >
                            {id} {찾음.서브탭.label}
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                          </button>
                        </li>
                      ) : null;
                    })}
                  </ul>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
