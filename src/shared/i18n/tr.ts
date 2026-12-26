import type { en } from './en'

export const tr: Record<keyof typeof en, string> = {
  appName: 'POS Cloud',
  statusNotConnected: 'Bağlı değil',
  settings: 'Ayarlar',
  back: 'Geri',
  language: 'Dil',
  languageTurkish: 'Türkçe',
  languageEnglish: 'English',
  version: 'Sürüm {version}',
  signInSubtitle: 'Bu bilgisayarı bağlamak için hesabınızla giriş yapın.',
  email: 'E-posta',
  password: 'Parola',
  signIn: 'Giriş yap',
  signingIn: 'Giriş yapılıyor...',
  signInErrorInvalid: 'E-posta veya parola hatalı',
  signInErrorNoInternet: 'İnternet bağlantısı yok. Bağlantınızı kontrol edip tekrar deneyin.',
  signInErrorRateLimited: 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.',
  signInErrorUnknown: 'Şu anda giriş yapılamadı. Tekrar deneyin.',
  chooseBusiness: 'İşletmenizi seçin',
  askOwnerPrinterPermission: 'Yazıcı izni için işletme sahibine başvurun',
}
