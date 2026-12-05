// 限速 HTTP 客户端（docs 5.6 同步脚本规范）：
//   - 串行队列，请求间隔 ≥ 1 秒；
//   - 超时 5 秒；
//   - 失败指数退避，最多 3 次；404 与其他 4xx（429 除外）不重试；
//   - Bangumi User-Agent 固定标识。

const DEFAULT_UA = 'DimLens/0.1 (contact@example.com)'
const retryable = (status) => status == null || status === 429 || status >= 500

export function createHttp({
  ua = process.env.BANGUMI_UA ?? DEFAULT_UA,
  timeoutMs = Number(process.env.HTTP_TIMEOUT_MS ?? 5000),
  minIntervalMs = Number(process.env.RATE_LIMIT_MS ?? 1000),
  maxRetries = 3,
} = {}) {
  let chain = Promise.resolve()
  let lastAt = 0

  async function once(url, headers) {
    const res = await fetch(url, {
      headers: { 'User-Agent': ua, Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    })
    const err = new Error(`HTTP ${res.status}: ${url}`)
    err.statusCode = res.status
    if (res.status === 404 || (!res.ok && !retryable(res.status))) throw err
    if (!res.ok) throw err
    return res.json()
  }

  return {
    /** GET JSON，串行限速；同一时刻只有一个请求在途中 */
    getJson(url, headers) {
      const task = (async () => {
        const gap = minIntervalMs - (Date.now() - lastAt)
        if (gap > 0) await new Promise((r) => setTimeout(r, gap))
        let lastErr
        for (let attempt = 0; attempt < maxRetries; attempt++) {
          lastAt = Date.now()
          try {
            return await once(url, headers)
          } catch (err) {
            lastErr = err
            if (!retryable(err.statusCode)) break // 4xx 不重试
            if (attempt < maxRetries - 1) {
              await new Promise((r) => setTimeout(r, 2 ** attempt * 1000))
            }
          }
        }
        throw lastErr
      })()
      // 队列链吞掉异常（错误由调用方通过返回的 task 处理），避免未处理 rejection 崩溃
      chain = chain.then(() => task.catch(() => {}))
      return task
    },
  }
}
