import type {Metadata} from 'next';
import {Archivo} from 'next/font/google';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import type {ReactNode} from 'react';
import {LangLinks} from '../../components/LangLinks.tsx';
import {htmlLang, isLang, texts} from '../../lib/text.ts';
import {LANGS} from '../../lib/types.ts';
import {TOWNS} from '../../lib/towns.ts';
import '../theme.css';
import '../pages.css';

// Next.js downloads the font once, at build time, and serves it with the site.
const archivo = Archivo({subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--archivo'});

export const generateStaticParams = () => LANGS.map(lang => ({lang}));

export async function generateMetadata({params}: {params: Promise<{lang: string}>}): Promise<Metadata> {
  const {lang} = await params;
  if (!isLang(lang)) return {};
  const {t} = texts(lang);
  return {
    title: {default: t('site.name'), template: `%s | ${t('site.name')}`},
    description: t('site.about'),
    robots: {index: false, follow: false}   // Sample listings: keep them out of search engines until launch.
  };
}

export default async function Layout({children, params}: {children: ReactNode; params: Promise<{lang: string}>}) {
  const {lang} = await params;
  if (!isLang(lang)) notFound();
  const {t} = texts(lang), home = `/${lang}`;
  return (
    <html lang={htmlLang[lang]} className={archivo.variable} data-scroll-behavior="smooth">
      <body>
        <a className="skip" href="#main">{t('site.skip')}</a>
        <div className="preview"><div className="wrap">{t('site.preview')}</div></div>
        <header><div className="wrap">
          <Link className="logo" href={home}>{t('site.name')}</Link>
          <nav aria-label={t('nav.main')}>
            <Link href={`${home}/search?type=product`}>{t('nav.furniture')}</Link>
            <Link href={`${home}/search?type=service`}>{t('nav.services')}</Link>
            <Link href={`${home}#how`}>{t('nav.how')}</Link>
            <Link href={`${home}#sell`}>{t('nav.sell')}</Link>
          </nav>
          <LangLinks lang={lang} label={t('site.language')} />
        </div></header>
        <main id="main">{children}</main>
        <footer><div className="wrap">
          <Link className="logo" href={home}>{t('site.name')}</Link>
          <ul>
            <li><Link href={`${home}/search?type=product`}>{t('nav.furniture')}</Link></li>
            <li><Link href={`${home}/search?type=service`}>{t('nav.services')}</Link></li>
            <li><Link href={`${home}#how`}>{t('nav.how')}</Link></li>
            <li><Link href={`${home}#sell`}>{t('nav.sell')}</Link></li>
          </ul>
          <p>{t('site.based')}</p>
        </div></footer>
        <datalist id="towns">{TOWNS.map(x => <option key={x} value={x} />)}</datalist>
      </body>
    </html>
  );
}
