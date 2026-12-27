import axios from 'axios';

const TIMEOUT_MS = 6000;
const MAX_RETRIES = 3;

// Nach einem Funkloch hängen Abfragen oft minutenlang an einer toten Verbindung.
// Reine Abfragen brechen deshalb nach kurzer Zeit ab und werden wiederholt.
// Speichern, Uploads und Downloads (Export) sind davon nicht betroffen.
const isPlainGet = (config) => (config?.method || 'get').toLowerCase() === 'get' && config?.responseType !== 'blob';

axios.interceptors.request.use((config) => {
  if (isPlainGet(config) && !config.timeout) config.timeout = TIMEOUT_MS;
  return config;
});

axios.interceptors.response.use(undefined, async (error) => {
  const config = error?.config;
  if (!config || error.response || !isPlainGet(config) || (config.retryCount || 0) >= MAX_RETRIES) {
    return Promise.reject(error);
  }
  config.retryCount = (config.retryCount || 0) + 1;
  await new Promise((resolve) => setTimeout(resolve, 500 * config.retryCount));
  return axios(config);
});
