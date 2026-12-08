export {
  generateArticleIllustration, tryGenerateArticleIllustration, createIllustrateHook, illustrationIdempotencyKey,
  ILLUSTRATION_TASK, ILLUSTRATION_CREDIT_LINE, ILLUSTRATED_CONTENT_TYPES,
} from './generate';
export type { ArticleIllustration, IllustrationArticle, IllustrationBudget, IllustrationDeps, IllustrationOutcome } from './generate';
export { createOpenRouterImageClient, DEFAULT_ILLUSTRATION_MODEL, OPENROUTER_CHAT_URL } from './openrouter-image';
export type { ImageGenResult, ImageHttpPost, ImageModelClient, IllustrationModel, OpenRouterImageClientOptions } from './openrouter-image';
export { createMediaLibraryStorage, illustrationUploadMeta, MEDIA_UPLOAD_PATH } from './storage';
export type { IllustrationStorage, MultipartPost, StoreIllustrationInput, StoredIllustration } from './storage';
export { buildIllustrationAlt, buildIllustrationPrompt, illustrationMotifs, ILLUSTRATION_PROHIBITIONS, ILLUSTRATION_PROMPT_VERSION } from './prompt';
export type { IllustrationMotif } from './prompt';
export { ILLUSTRATION_PALETTE } from './palette';
export { rasterInfo } from './image-size';
export type { RasterInfo, RasterMime } from './image-size';
export {
  BANK_BRANDS, BANK_THEMES, BANK_REUSE_COOLDOWN_MS, bankable, bankEntryFromDecision, bankEntryFromPortal, bankImageDecision, imageTagsFor,
  normalizeImageUrl, pickBankImage,
} from './bank';
export type { BankImage, BankPick, NewBankImage } from './bank';
