export function readYCombinatorJobs() {
  const text = document.body?.innerText ?? ''
  if (/captcha|access denied|security check|verify you are human/i.test(document.title)) {
    return { error: 'Y Combinator blocked the signed-out search. Skip it for this run.' }
  }
  const element = document.querySelector('[data-page]')
  if (!element) return { error: 'Y Combinator did not show its public search page. It may require sign-in or have changed.' }
  let page
  try {
    page = JSON.parse(element.getAttribute('data-page'))
  } catch {
    return { error: 'The public Y Combinator search page could not be read. Skip it for this run.' }
  }
  if (page.component !== 'jobs/public/pages/JobsV2Page') {
    return { error: 'Y Combinator did not show its public search page. Skip it for this run.' }
  }
  if (/something went wrong|search failed|unable to search/i.test(text)) {
    return { error: 'Y Combinator could not complete the public search. Try again later.' }
  }
  const searched = [...document.querySelectorAll('button')].some(button => /^clear search$/i.test(button.textContent.trim()))
  const empty = /\b0 results?\b|no (?:matching )?(?:jobs|roles|results)(?: found)?/i.test(text)
  if (!searched || document.querySelector('[aria-busy="true"]') || (!/\b\d+ results?\b/i.test(text) && !empty)) {
    return { state: 'loading' }
  }

  const jobs = []
  const seen = new Set()
  let skipped = 0
  for (const card of document.querySelectorAll('a[href]')) {
    const match = card.getAttribute('href')?.match(/^\/jobs\/(\d+)\/?(?:[?#].*)?$/)
    if (!match || seen.has(match[1])) continue
    const heading = card.querySelector('h3')
    if (!heading) continue
    const paragraphs = [...card.querySelectorAll('p')].map(p => p.textContent.trim())
    const title = heading.textContent.trim()
    const company = paragraphs[0] ?? ''
    const location = paragraphs.at(-1)?.split('·')[1]?.trim() ?? ''
    if (!title || !company || !location) {
      skipped++
      continue
    }
    seen.add(match[1])
    const url = `https://www.workatastartup.com/jobs/${match[1]}`
    jobs.push({
      title, company, location, url, applyUrl: url, postedAt: '',
      workType: /\bremote\b/i.test(location) ? 'remote' : /\bhybrid\b/i.test(location) ? 'hybrid' : 'unknown',
    })
  }
  if (!jobs.length && !skipped && !empty) {
    return { error: 'Y Combinator search results changed format and could not be read. Skip it for this run.' }
  }
  return { state: 'ready', jobs, skipped }
}

export function matchesYCombinatorQuery(job, query, location) {
  const normalize = value => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const title = normalize(query)
  if (!title || !normalize(job.title).includes(title)) return false
  const places = location.split(',').map(normalize).filter(Boolean)
  const where = ` ${normalize(job.location)} `
  return places.length > 0 && (places.every(place => where.includes(` ${place} `)) || /\bremote\b/i.test(job.location))
}

export function readYCombinatorDescription() {
  if (/captcha|access denied|security check|verify you are human/i.test(document.title)) {
    return { error: 'Y Combinator blocked the public job description. Skip this job for this run.' }
  }
  const element = document.querySelector('[data-page]')
  if (!element) return { error: 'The public Y Combinator job description is unavailable. Skip this job.' }
  let page
  try {
    page = JSON.parse(element.getAttribute('data-page'))
  } catch {
    return { error: 'The public Y Combinator job description could not be read. Skip this job.' }
  }
  const { job, company } = page.props ?? {}
  if (page.component !== 'jobs/public/pages/JobDetailV2Page' || typeof job?.descriptionHtml !== 'string' || !job.descriptionHtml.trim()) {
    return { error: 'Y Combinator did not provide a public job description. Sign-in-only pages are not searched.' }
  }
  const description = new DOMParser().parseFromString(job.descriptionHtml, 'text/html').body.textContent.trim()
  if (!description) return { error: 'The public Y Combinator job description is empty. Skip this job.' }
  return {
    description: [
      job.title,
      company?.name ? `Company: ${company.name}` : '',
      job.location ? `Location: ${job.location}` : '',
      job.minExperience ? `Experience required: ${job.minExperience}` : '',
      typeof job.sponsorsVisa === 'boolean' ? `Visa sponsorship: ${job.sponsorsVisa ? 'offered' : 'not offered'}.` : '',
      'Posting date: not provided by Y Combinator. Verify it on a public employer posting before using this as a last-24-hours result.',
      description,
    ].filter(Boolean).join('\n'),
  }
}
