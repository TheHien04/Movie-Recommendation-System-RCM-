import { Link } from 'react-router-dom'
import { useI18n } from '../lib/useI18n'

export function Footer() {
  const { locale, t } = useI18n()
  return (
    <footer className="mt-16 border-t border-white/10 px-4 py-8 text-center text-sm text-white/40 md:px-6">
      <p>© {new Date().getFullYear()} Cinemate — {locale === 'vi' ? 'Phim hay cho mọi tâm trạng' : 'Stories for every mood'}</p>
      <p className="mx-auto mt-2 max-w-3xl leading-6">{t('footer.tagline')}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-4">
        <Link to="/search" className="hover:text-[#f5c518]">{t('home.explore')}</Link>
        <Link to="/moods" className="hover:text-[#f5c518]">{t('home.moods')}</Link>
        <Link to="/watchlist" className="hover:text-[#f5c518]">{t('nav.watchlist')}</Link>
      </div>
      <section aria-label={t('footer.credits')} className="mx-auto mt-6 max-w-xl border-t border-white/10 pt-5">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/55">{t('footer.credits')}</h2>
        <a
          href="https://www.themoviedb.org"
          target="_blank"
          rel="noreferrer"
          aria-label="The Movie Database (TMDB)"
          className="inline-flex items-center justify-center rounded bg-white px-2 py-1"
        >
          <span className="px-2 py-1 text-xs font-black tracking-[0.12em] text-[#01b4e4]">TMDB</span>
        </a>
        <p className="mt-2 text-xs text-white/55">
          {locale === 'vi'
            ? 'Dữ liệu phim và hình ảnh được cung cấp bởi TMDB. Cinemate không được TMDB chứng thực hoặc bảo trợ.'
            : 'Movie data and images are provided by TMDB. Cinemate is not endorsed or certified by TMDB.'}
        </p>
      </section>
    </footer>
  )
}
