#!/usr/bin/env node
/**
 * Standalone SEO, E-E-A-T & AEO Post Auditor (100-Point Checklist)
 *
 * Usage:
 *   node .agents/skills/seo-geo-master/scripts/audit-seo-post.mjs <path-to-post-or-array.json>
 *   node .agents/skills/seo-geo-master/scripts/audit-seo-post.mjs https://<firebase-rtdb>/blog_posts.json
 *
 * Accepts either a local JSON file or an HTTPS JSON URL containing:
 *   - A single article object, OR
 *   - An array of article objects, OR
 *   - A Firebase key->article map (auto-filters published articles when Status exists).
 *
 * Evaluates all 12 core SEO + E-E-A-T + AEO/FAQ-Schema + Readability checks (100 points total).
 * Exits with code 0 when EVERY article scores 100/100 with zero structural/AEO errors,
 * or code 1 if any article has warnings/failures.
 */

import fs from 'node:fs'
import path from 'node:path'

function normalizeVi(raw = '') {
  return String(raw || '')
    .trim()
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function slugifyVi(raw = '') {
  return normalizeVi(raw)
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|br|figure|figcaption)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function countWords(text = '') {
  const clean = stripHtml(text)
  return clean ? clean.split(/\s+/).filter(Boolean).length : 0
}

function parseReferences(raw) {
  if (Array.isArray(raw)) return raw.filter(Boolean)
  return String(raw || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
}

function parseFaq(raw) {
  if (Array.isArray(raw)) {
    return raw.filter((x) => x && String(x.q || x.question || '').trim() && String(x.a || x.answer || '').trim())
  }
  return []
}

function auditArticle(post = {}) {
  const focusKw = String(post.Focus_Keyword || post.focusKeyword || '').trim()
  const focusKwNorm = normalizeVi(focusKw)
  const focusKwSlug = slugifyVi(focusKw)

  const title = String(post.SEO_Title || post.seoTitle || post.Title || post.title || '').trim()
  const titleNorm = normalizeVi(title)

  const desc = String(post.SEO_Description || post.seoDescription || '').trim()
  const descNorm = normalizeVi(desc)

  const slug = String(post.Slug || post.slug || '').trim().toLowerCase()
  const contentHtml = String(post.Content_HTML || post.contentHtml || '')
  const plainText = stripHtml(contentHtml)
  const plainNorm = normalizeVi(plainText)
  const words = plainText ? plainText.split(/\s+/).filter(Boolean) : []
  const wordCount = words.length

  const h1Count = (contentHtml.match(/<h1\b[^>]*>/gi) || []).length
  const h2Matches = contentHtml.match(/<h2\b[^>]*>[\s\S]*?<\/h2>/gi) || []
  const h3Matches = contentHtml.match(/<h3\b[^>]*>[\s\S]*?<\/h3>/gi) || []
  const kwInH2 = Boolean(
    focusKwNorm && h2Matches.some((h) => normalizeVi(stripHtml(h)).includes(focusKwNorm)),
  )

  const pMatches = contentHtml.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || []
  const longParagraphCount = pMatches.filter((p) => countWords(p) > 110).length

  const imgTags = contentHtml.match(/<img\b[^>]*>/gi) || []
  const missingAltImgs = imgTags.filter((tag) => {
    const m = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
    return !String(m?.[1] ?? m?.[2] ?? '').trim()
  }).length

  const hrefMatches = [...contentHtml.matchAll(/\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)]
  let internalLinks = 0
  let outboundLinks = 0
  const siteHost = String(post.Canonical_URL || '').match(/^https?:\/\/([^/]+)/i)?.[1]?.toLowerCase() || ''
  for (const m of hrefMatches) {
    const href = String(m[1] || m[2] || '').trim()
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue
    if (href.startsWith('/') || (siteHost && href.toLowerCase().includes(siteHost))) {
      internalLinks += 1
    } else if (/^https?:\/\//i.test(href)) {
      outboundLinks += 1
    }
  }

  let kwInIntro = false
  let kwDensity = 0
  if (focusKwNorm && wordCount > 0) {
    const introNorm = normalizeVi(words.slice(0, 100).join(' '))
    kwInIntro = introNorm.includes(focusKwNorm)
    const escaped = focusKwNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const occ = (plainNorm.match(new RegExp(escaped, 'g')) || []).length
    const kwWordLen = focusKwNorm.split(/\s+/).filter(Boolean).length || 1
    kwDensity = Number((((occ * kwWordLen) / wordCount) * 100).toFixed(2))
  }

  const hasYearInSlug = /(?:^|-)20[2-3]\d(?:$|-)/.test(slug)
  const refs = parseReferences(post.References || post.references)
  const faqs = parseFaq(post.FAQ_Items || post.faqItems)

  let score = 0
  const issues = []

  // 1. Focus keyword in SEO Title (10 pts)
  if (focusKwNorm && titleNorm.includes(focusKwNorm)) score += 10
  else issues.push(`SEO_Title missing exact focus keyword "${focusKw}"`)

  // 2. Focus keyword in Meta Description (8 pts)
  if (focusKwNorm && descNorm && descNorm.includes(focusKwNorm)) score += 8
  else issues.push(`SEO_Description missing exact focus keyword "${focusKw}"`)

  // 3. Focus keyword in Slug + Evergreen URL (8 pts)
  if (!slug) {
    issues.push('Missing Slug')
  } else if (hasYearInSlug) {
    score += 3
    issues.push(`Slug "${slug}" contains a year (violates Evergreen URL rule)`)
  } else if (focusKwSlug && slug.includes(focusKwSlug)) {
    score += 8
  } else {
    score += 3
    issues.push(`Slug "${slug}" does not contain focus keyword slug "${focusKwSlug}"`)
  }

  // 4. Focus keyword in first 100 words (9 pts)
  if (kwInIntro) score += 9
  else issues.push(`Focus keyword "${focusKw}" not found in first 100 words`)

  // 5. Focus keyword in H2 (8 pts)
  if (kwInH2) score += 8
  else issues.push(`No <h2> heading contains focus keyword "${focusKw}"`)

  // 6. SEO Title length 30-60 chars (8 pts)
  if (title.length >= 30 && title.length <= 60) score += 8
  else issues.push(`SEO_Title length ${title.length} chars (target: 30-60)`)

  // 7. Meta Description length 110-160 chars (8 pts)
  if (desc.length >= 110 && desc.length <= 160) score += 8
  else issues.push(`SEO_Description length ${desc.length} chars (target: 110-160)`)

  // 8. Word count >= 800 (12 pts)
  if (wordCount >= 800) score += 12
  else issues.push(`Word count ${wordCount} < 800 minimum`)

  // 9. Headings (>= 2 H2), 0 H1 inside body, readable paragraphs (<= 110 words/p) (8 pts)
  if (h2Matches.length >= 2 && longParagraphCount === 0) score += 8
  else issues.push(`Heading/readability issue: H2=${h2Matches.length}, longParagraphs(>110w)=${longParagraphCount} (must be 0)`)
  if (h1Count > 0) issues.push(`Found ${h1Count} <h1> tag(s) inside Content_HTML (must be 0)`)

  // 10. Featured Image + Alt & inline image Alts (7 pts)
  const hasFeatured = Boolean(String(post.Featured_Image || post.featuredImage || '').trim())
  const hasFeaturedAlt = Boolean(String(post.Featured_Alt || post.featuredAlt || '').trim())
  if (hasFeatured && hasFeaturedAlt && missingAltImgs === 0) score += 7
  else issues.push(`Image/Alt issue: featured=${hasFeatured}, featuredAlt=${hasFeaturedAlt}, missingInlineAlt=${missingAltImgs}`)

  // 11. Internal links >= 1 & keyword density <= 3.2% (7 pts)
  if (internalLinks >= 1 && kwDensity <= 3.2) score += 7
  else issues.push(`Links/Density issue: internalLinks=${internalLinks}, kwDensity=${kwDensity}%`)

  // 12. Full 3/3 E-E-A-T + AEO signals: Author Bio/Role + Citations/References + FAQ_Items (>= 3) (7 pts)
  const hasAuthor = Boolean(String(post.Author_Bio || post.Author_Role || '').trim())
  const hasCitations = refs.length > 0 || outboundLinks > 0
  const hasFaq = faqs.length >= 3
  const eeatCount = (hasAuthor ? 1 : 0) + (hasCitations ? 1 : 0) + (hasFaq ? 1 : 0)
  if (eeatCount === 3) score += 7
  else issues.push(`Incomplete E-E-A-T/AEO signals (${eeatCount}/3): authorRoleOrBio=${hasAuthor}, citations=${hasCitations}, faqItems=${faqs.length} (need >= 3)`)

  // AEO FAQ-Schema Integrity Check (prevent missing FAQPage JSON-LD or duplicate FAQ rendering)
  const hasInlineFaqHeading = /<h2\b[^>]*>[^<]*(?:Câu hỏi thường gặp|FAQ)[^<]*<\/h2>/i.test(contentHtml)
  if (hasInlineFaqHeading && faqs.length === 0) {
    issues.push('Found FAQ <h2> inside Content_HTML while FAQ_Items is empty (no FAQPage JSON-LD will be generated)')
  } else if (hasInlineFaqHeading && faqs.length > 0) {
    issues.push('Duplicate FAQ detected: both Content_HTML FAQ <h2> and FAQ_Items are present (remove inline FAQ block)')
  }

  return {
    id: post.ID || post.id || slug || '(untitled)',
    slug,
    score: Math.min(100, score),
    wordCount,
    h2Count: h2Matches.length,
    h3Count: h3Matches.length,
    longParagraphCount,
    internalLinks,
    outboundLinks,
    faqCount: faqs.length,
    refCount: refs.length,
    kwDensity,
    issues,
  }
}

const targetArg = process.argv[2]
if (!targetArg) {
  console.error('Usage: node audit-seo-post.mjs <path-to-article-or-batch.json | https://.../blog_posts.json>')
  process.exit(2)
}

let parsed
if (/^https?:\/\//i.test(targetArg)) {
  const res = await fetch(targetArg, { headers: { Accept: 'application/json' } })
  if (!res.ok) {
    console.error(`Failed to fetch ${targetArg}: HTTP ${res.status}`)
    process.exit(2)
  }
  parsed = await res.json()
} else {
  const resolved = path.resolve(targetArg)
  if (!fs.existsSync(resolved)) {
    console.error(`File not found: ${resolved}`)
    process.exit(2)
  }
  const raw = fs.readFileSync(resolved, 'utf8').replace(/^\uFEFF/, '')
  parsed = JSON.parse(raw)
}

let items = []
if (Array.isArray(parsed)) {
  items = parsed
} else if (parsed && typeof parsed === 'object') {
  const looksLikeSinglePost = Boolean(parsed.Title || parsed.title || parsed.Content_HTML || parsed.contentHtml)
  if (looksLikeSinglePost) {
    items = [parsed]
  } else {
    items = Object.values(parsed).filter(
      (v) => v && typeof v === 'object' && (!v.Status || String(v.Status).toLowerCase() === 'published'),
    )
  }
}

let failCount = 0
for (const item of items) {
  const res = auditArticle(item)
  const ok = res.score === 100 && res.issues.length === 0
  if (!ok) failCount += 1
  console.log(
    `[${ok ? 'PASS' : 'FAIL'}] ${res.id} | Score=${res.score}/100 | Words=${res.wordCount} | H2=${res.h2Count} | LongP=${res.longParagraphCount} | Int=${res.internalLinks} | Out=${res.outboundLinks} | FAQ=${res.faqCount} | Refs=${res.refCount} | KW%=${res.kwDensity}% | ${res.slug}`,
  )
  for (const iss of res.issues) {
    console.log(`   - ${iss}`)
  }
}

console.log(`\nSUMMARY: ${items.length - failCount}/${items.length} PASSED (${failCount} failed)`)
process.exit(failCount > 0 ? 1 : 0)
