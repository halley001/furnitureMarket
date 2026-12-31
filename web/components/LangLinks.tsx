'use client';
import {usePathname} from 'next/navigation';
import type {Lang} from '../lib/types.ts';

const NAMES: [Lang, string, string, string][] = [['en', 'EN', 'English', 'en'], ['fr', 'FR', 'Français', 'fr'], ['zh', '中文', '中文', 'zh-Hans']];

/** The same page in the other languages. The choice is remembered for a year. */
export function LangLinks({lang, label}: {lang: Lang; label: string}) {
  const rest = usePathname().split('/').slice(2).join('/');
  return (
    <div className="langs" role="group" aria-label={label}>
      {NAMES.map(([code, short, name, html]) => (
        <a key={code} href={`/${code}${rest ? `/${rest}` : ''}`} hrefLang={html} lang={html} aria-label={name} aria-current={code === lang ? 'true' : undefined}
          onClick={e => {
            document.cookie = `lang=${code};path=/;max-age=31536000;samesite=lax`;
            e.currentTarget.search = location.search;   // keep the search
          }}>{short}</a>
      ))}
    </div>
  );
}
