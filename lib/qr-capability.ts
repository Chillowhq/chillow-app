const QR_CAPABILITY_FRAGMENT_KEY = "c"

function servicePointQrPath(businessId: string, servicePointId: string) {
  return `/q/${encodeURIComponent(businessId)}/${encodeURIComponent(servicePointId)}`
}

export function buildServicePointQrUrl(
  origin: string,
  businessId: string,
  servicePointId: string,
  capability: string,
) {
  const base = origin.replace(/\/$/, "")
  const fragment = new URLSearchParams({
    [QR_CAPABILITY_FRAGMENT_KEY]: capability,
  }).toString()
  return `${base}${servicePointQrPath(businessId, servicePointId)}#${fragment}`
}

export function buildServicePointQrDisplayUrl(
  origin: string,
  businessId: string,
  servicePointId: string,
) {
  return `${origin.replace(/\/$/, "")}${servicePointQrPath(businessId, servicePointId)}`
}

export function readServicePointQrCapability(hash: string) {
  const capability = new URLSearchParams(hash.replace(/^#/, ""))
    .get(QR_CAPABILITY_FRAGMENT_KEY)
    ?.trim()
  return capability || null
}

/** Returns a safe same-origin bootstrap path, or null for unsupported QR contents. */
export function getValidatedQrBootstrapPath(decodedText: string, origin: string) {
  try {
    const url = new URL(decodedText, origin)
    if (url.origin !== origin) return null
    if (!/^\/q\/[^/]+\/[^/]+$/.test(url.pathname)) return null
    if (!readServicePointQrCapability(url.hash)) return null
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return null
  }
}

