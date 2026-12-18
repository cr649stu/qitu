export interface WebSearchHit {
  title: string
  url: string
  snippet: string
  official: boolean
}

export interface WebSearchResponse {
  query: string
  hits: WebSearchHit[]
  fetchedAt: string
  error?: string
}

export interface WebOpenResponse {
  url: string
  finalUrl: string
  title: string
  text: string
  fetchedAt: string
}
