export function canonicalUrl(url) {
  const linkedin = url.match(/^https?:\/\/(?:[\w-]+\.)?linkedin\.com\/jobs\/view\/(?:[^/?#]*-)?(\d+)/i)
  if (linkedin) return `https://www.linkedin.com/jobs/view/${linkedin[1]}`
  const yc = url.match(/^https?:\/\/(?:www\.)?workatastartup\.com\/jobs\/(\d+)(?:[/?#]|$)/i)
  return yc ? `https://www.workatastartup.com/jobs/${yc[1]}` : url.replace(/\/$/, '')
}
