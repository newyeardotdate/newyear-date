export type SupportedLocale = 'en' | 'es' | 'de' | 'fr' | 'hi' | 'ja';

export interface StaticLocaleDictionary {
  locale: SupportedLocale;
  label: string;
  nativeName: string;
  tagline: string;
  zeroUploadBadge: string;
  openWorkspace: string;
  browseTools: string;
  askAi: string;
  buildVibe: string;
  runTool: string;
  privacyGuarantee: string;
  relatedToolsHeading: string;
  nextStepsHeading: string;
}

export const LOCALE_DICTIONARIES: Record<SupportedLocale, StaticLocaleDictionary> = {
  en: {
    locale: 'en',
    label: 'English',
    nativeName: 'English',
    tagline: 'Start every file fresh. Locally in your browser.',
    zeroUploadBadge: '100% Client-Side Utility Workspace · 0 Bytes Uploaded',
    openWorkspace: 'Open Workspace',
    browseTools: 'Browse All Tools',
    askAi: 'Ask NewYear AI',
    buildVibe: 'Build Vibe Workflow',
    runTool: 'Run Locally',
    privacyGuarantee: 'Processed strictly inside browser RAM and Web Workers. Zero file uploads.',
    relatedToolsHeading: 'Related Local Tools',
    nextStepsHeading: 'Recommended Next Steps',
  },
  es: {
    locale: 'es',
    label: 'Spanish',
    nativeName: 'Español',
    tagline: 'Comienza cada archivo desde cero. Localmente en tu navegador.',
    zeroUploadBadge: 'Espacio de Utilidades 100% Local · 0 Bytes Subidos',
    openWorkspace: 'Abrir Estudio',
    browseTools: 'Explorar Herramientas',
    askAi: 'Preguntar a NewYear AI',
    buildVibe: 'Crear Flujo Vibe',
    runTool: 'Ejecutar Localmente',
    privacyGuarantee: 'Procesado estrictamente en la memoria RAM del navegador y Web Workers. Cero subidas.',
    relatedToolsHeading: 'Herramientas Locales Relacionadas',
    nextStepsHeading: 'Siguientes Pasos Recomendados',
  },
  de: {
    locale: 'de',
    label: 'German',
    nativeName: 'Deutsch',
    tagline: 'Starte jede Datei neu. Direkt lokal in deinem Browser.',
    zeroUploadBadge: '100 % Client-seitiger Workspace · 0 Bytes hochgeladen',
    openWorkspace: 'Studio öffnen',
    browseTools: 'Alle Tools ansehen',
    askAi: 'NewYear AI fragen',
    buildVibe: 'Vibe-Workflow bauen',
    runTool: 'Lokal ausführen',
    privacyGuarantee: 'Verarbeitung erfolgt ausschließlich lokal im Browser-RAM und Web Workers. Keine Uploads.',
    relatedToolsHeading: 'Verwandte lokale Tools',
    nextStepsHeading: 'Empfohlene nächste Schritte',
  },
  fr: {
    locale: 'fr',
    label: 'French',
    nativeName: 'Français',
    tagline: 'Repartez à neuf pour chaque fichier. Localement dans votre navigateur.',
    zeroUploadBadge: 'Espace Utilitaire 100 % Client · 0 Octet Envoyé',
    openWorkspace: 'Ouvrir le Studio',
    browseTools: 'Parcourir les Outils',
    askAi: 'Demander à NewYear AI',
    buildVibe: 'Créer un Workflow Vibe',
    runTool: 'Exécuter Localement',
    privacyGuarantee: 'Traité strictement dans la RAM du navigateur et les Web Workers. Zéro téléversement.',
    relatedToolsHeading: 'Outils Locaux Associés',
    nextStepsHeading: 'Prochaines Étapes Recommandées',
  },
  hi: {
    locale: 'hi',
    label: 'Hindi',
    nativeName: 'हिन्दी',
    tagline: 'हर फ़ाइल को नए सिरे से शुरू करें। सीधे अपने ब्राउज़र में।',
    zeroUploadBadge: '100% क्लाइंट-साइड वर्कस्पेस · 0 बाइट्स अपलोड',
    openWorkspace: 'स्टूडियो खोलें',
    browseTools: 'सभी टूल्स देखें',
    askAi: 'NewYear AI से पूछें',
    buildVibe: 'वाइब वर्कफ़्लो बनाएं',
    runTool: 'लोकल चलाएं',
    privacyGuarantee: 'प्रोसेसिंग पूरी तरह आपके ब्राउज़र RAM और Web Workers में होती है। कोई फ़ाइल अपलोड नहीं।',
    relatedToolsHeading: 'संबंधित लोकल टूल्स',
    nextStepsHeading: 'सुझाए गए अगले चरण',
  },
  ja: {
    locale: 'ja',
    label: 'Japanese',
    nativeName: '日本語',
    tagline: 'すべてのファイルをブラウザ内でローカルにリフレッシュ。',
    zeroUploadBadge: '100% クライアント完結 · サーバー送信 0 バイト',
    openWorkspace: 'スタジオを開く',
    browseTools: 'すべてのツールを見る',
    askAi: 'NewYear AI に質問',
    buildVibe: 'Vibe ワークフローを作成',
    runTool: 'ローカルで実行',
    privacyGuarantee: '処理はブラウザのメモリと Web Worker 内で完結します。ファイルは送信されません。',
    relatedToolsHeading: '関連ローカルツール',
    nextStepsHeading: 'おすすめの次のステップ',
  },
};

export const SUPPORTED_LOCALES = Object.keys(LOCALE_DICTIONARIES) as SupportedLocale[];

export function getDictionary(locale?: string | null): StaticLocaleDictionary {
  if (locale && locale in LOCALE_DICTIONARIES) {
    return LOCALE_DICTIONARIES[locale as SupportedLocale];
  }
  return LOCALE_DICTIONARIES.en;
}
