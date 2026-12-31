// guilds/zsu/functions/fetchJson.js
const RETRY_DELAYS_MS = [1000, 3000];

// Thrown when VATSIM or VATCAR gives no usable answer. The message is DMed to staff,
// so it names the lookup and never the URL, which can hold the API key.
class UpstreamError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'UpstreamError';
  }
}

async function readJson(url, label, request) {
  let response;
  try {
    response = await request(url);
  } catch (error) {
    throw new UpstreamError(`${label} could not be reached`, { cause: error });
  }

  let data;
  try {
    data = JSON.parse(await response.text());
  } catch (error) {
    throw new UpstreamError(`${label} did not return JSON (HTTP ${response.status})`, { cause: error });
  }

  // Other 4xx answers (such as "not found") are real answers, so the caller handles them.
  if (response.status === 429 || response.status >= 500) {
    throw new UpstreamError(`${label} failed (HTTP ${response.status})`);
  }

  return data;
}

async function fetchJson(url, label, { request = fetch, retryDelays = RETRY_DELAYS_MS } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await readJson(url, label, request);
    } catch (error) {
      if (attempt >= retryDelays.length) {
        error.message += ` after ${attempt + 1} tries`;
        throw error;
      }
      console.warn(`[zsu] ${error.message}, retrying...`);
      await new Promise(resolve => setTimeout(resolve, retryDelays[attempt]));
    }
  }
}

module.exports = { fetchJson, UpstreamError };
