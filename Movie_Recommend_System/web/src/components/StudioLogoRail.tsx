import { useEffect, useState } from 'react'
import { fetchStudioLogos, type StudioLogo } from '../lib/api'
import { useI18n } from '../lib/useI18n'

type StudioCard = StudioLogo & { wordmarkClass: string }

const featuredStudios: StudioCard[] = [
  { name: 'LEGO', logo: '', wordmarkClass: 'studio-wordmark-lego' },
  { name: 'Pixar', logo: '', wordmarkClass: 'studio-wordmark-pixar' },
  { name: 'DreamWorks', logo: '', wordmarkClass: 'studio-wordmark-dreamworks' },
  { name: 'Studio Ghibli', logo: '', wordmarkClass: 'studio-wordmark-ghibli' },
  { name: 'Walt Disney Animation', logo: '', wordmarkClass: 'studio-wordmark-disney' },
]

function wordmarkClass(name: string) {
  const value = name.toLowerCase()
  if (value.includes('lego')) return 'studio-wordmark-lego'
  if (value.includes('pixar')) return 'studio-wordmark-pixar'
  if (value.includes('dreamworks')) return 'studio-wordmark-dreamworks'
  if (value.includes('ghibli')) return 'studio-wordmark-ghibli'
  return 'studio-wordmark-disney'
}

export function StudioLogoRail() {
  const { t } = useI18n()
  const [studios, setStudios] = useState<StudioCard[]>(featuredStudios)
  const [failedLogos, setFailedLogos] = useState<string[]>([])

  useEffect(() => {
    let active = true
    fetchStudioLogos().then((logos) => {
      if (active && logos.length) {
        setStudios(logos.map((studio) => ({ ...studio, wordmarkClass: wordmarkClass(studio.name) })))
      }
    })
    return () => { active = false }
  }, [])

  return (
    <section aria-labelledby="studio-logos-title" className="studio-logos-section mt-10 sm:mt-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="studio-logos-title" className="text-lg font-bold tracking-tight sm:text-xl">
            {t('home.studios.title')}
          </h2>
          <p className="mt-1 text-xs text-white/55 sm:text-sm">{t('home.studios.subtitle')}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {studios.map((studio, index) => {
          const failed = failedLogos.includes(studio.logo)
          return (
            <figure
              key={studio.name}
              className="studio-logo-card"
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <div className="studio-logo-frame">
                {studio.logo && !failed ? (
                  <img
                    src={studio.logo}
                    alt={`${studio.name} studio logo`}
                    loading="lazy"
                    onError={() => setFailedLogos((current) => current.includes(studio.logo) ? current : [...current, studio.logo])}
                  />
                ) : (
                  <span className={`studio-wordmark ${studio.wordmarkClass}`} aria-label={`${studio.name} wordmark`}>
                    {studio.name}
                  </span>
                )}
              </div>
              <figcaption>{studio.name}</figcaption>
            </figure>
          )
        })}
      </div>
    </section>
  )
}
