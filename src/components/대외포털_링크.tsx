'use client';

import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { 대외포털_메뉴 as 메뉴_항목, 대외포털_사이트, 대외포털_사이트_키 } from '@/lib/대외포털_구조';

/** 업무담당자 포털 사이트 링크: 화면 안에 표시하는 사이트는 버튼으로, 나머지는 새 창 링크로 연다 */
export function 대외포털_링크({
  사이트,
  메뉴,
  아이콘_표시 = false,
  on_open_site,
  className = '',
  children,
}: {
  사이트: 대외포털_사이트;
  메뉴?: 메뉴_항목;
  아이콘_표시?: boolean;
  on_open_site: (키: 대외포털_사이트_키) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const 방식 = 사이트.화면_안에_표시 ? '이 화면에서 열기' : '새 창으로 열기';
  const title = !메뉴
    ? `${사이트.정식명칭} ${방식}`
    : 메뉴.url
      ? `${메뉴.이름} ${방식}`
      : `${사이트.정식명칭} 첫 화면을 ${방식} (사이트의 「${메뉴.이름}」 메뉴에서 이용)`;

  if (사이트.화면_안에_표시) {
    return (
      <button type="button" title={title} onClick={() => on_open_site(사이트.키)} className={`text-left cursor-pointer ${className}`}>
        {children}
      </button>
    );
  }
  return (
    <a href={메뉴?.url ?? 사이트.url} target="_blank" rel="noopener noreferrer" title={title} className={className}>
      {children}
      {아이콘_표시 && <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-label="새 창" />}
    </a>
  );
}
