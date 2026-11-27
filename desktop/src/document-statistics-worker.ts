import { countDocumentWords } from './document-statistics';

self.addEventListener('message', (event: MessageEvent<{ revision: number; markdown: string }>) => {
  const { revision, markdown } = event.data;
  try {
    self.postMessage({ revision, words: countDocumentWords(markdown) });
  } catch {
    self.postMessage({ revision, words: null });
  }
});
