import {NextResponse, type NextRequest} from 'next/server';
import {LANGS} from './lib/types.ts';

const isLang = (x: string) => (LANGS as readonly string[]).includes(x);

// Every page address starts with a language. Without one, use the last choice, then the browser's language.
export function proxy(request: NextRequest) {
  const {pathname} = request.nextUrl;
  const first = pathname.split('/')[1];
  if (isLang(first)) return;
  const saved = request.cookies.get('lang')?.value ?? '';
  const asked = (request.headers.get('accept-language') ?? '').split(',').map(x => x.trim().slice(0, 2).toLowerCase());
  const url = request.nextUrl.clone();
  // Someone typed /FR: the same page in small letters.
  if (isLang(first.toLowerCase())) { url.pathname = pathname.replace(first, first.toLowerCase()); return NextResponse.redirect(url); }
  url.pathname = `/${isLang(saved) ? saved : asked.find(isLang) ?? 'en'}${pathname === '/' ? '' : pathname}`;
  const answer = NextResponse.redirect(url);
  answer.headers.set('Vary', 'Accept-Language, Cookie');
  return answer;
}
export const config = {matcher: '/((?!_next/|photos/|.*\\.[a-z0-9]+$).*)'};
