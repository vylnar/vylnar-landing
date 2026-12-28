import type { APIRoute } from 'astro'
import { guides } from '../guides'

export const prerender = true

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('https://vylnar.app')
  const paths = ['/', '/roadmap/', '/docs/', ...guides.map(({ slug }) => `/docs/${slug}/`)]
  const urls = paths.map(path => `<url><loc>${new URL(path, origin).href}</loc></url>`).join('\n')
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  })
}
