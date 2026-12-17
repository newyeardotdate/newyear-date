export type CategoryId =
  | 'images'
  | 'pdf'
  | 'data'
  | 'developer'
  | 'text'
  | 'design'
  | 'career'
  | 'files'
  | 'utilities'
  | 'business'
  | 'social'
  | 'security'
  | 'media'
  | 'recipes';

export interface CategoryMeta {
  id: CategoryId;
  slug: string;
  label: string;
  shortLabel: string;
  description: string;
  accent: string;
}

export const CATEGORIES_META: CategoryMeta[] = [
  {
    id: 'images',
    slug: 'images',
    label: 'Images & Photo',
    shortLabel: 'Images',
    description: 'Resize, compress, convert (HEIC, WebP, AVIF), crop, effects, mockups, and EXIF tools.',
    accent: '#34D399',
  },
  {
    id: 'pdf',
    slug: 'pdf',
    label: 'PDF & Documents',
    shortLabel: 'PDF',
    description: 'Merge, split, compress, raster-redact, sign, OCR, inspect, and convert Office/eBooks.',
    accent: '#38BDF8',
  },
  {
    id: 'developer',
    slug: 'developer',
    label: 'Developer Utilities',
    shortLabel: 'Dev',
    description: 'Regex, JWT, diffs, encoders, SQL/YAML/JSON, cURL, CIDR, Git, AST/Schema, and dev playbooks.',
    accent: '#818CF8',
  },
  {
    id: 'data',
    slug: 'data',
    label: 'Data & Spreadsheets',
    shortLabel: 'Data',
    description: 'DuckDB 100MB+ CSV/Parquet studio, cleaners, SQL converters, charts, and statistics.',
    accent: '#FBBF24',
  },
  {
    id: 'text',
    slug: 'text',
    label: 'Text & Writing',
    shortLabel: 'Text',
    description: 'Markdown, LaTeX, case converters, word counters, extractors, redactors, and Unicode tools.',
    accent: '#F472B6',
  },
  {
    id: 'design',
    slug: 'design',
    label: 'Design & Color',
    shortLabel: 'Design',
    description: 'Palettes, gradients, WCAG contrast matrices, Tailwind scales, CSS generators, and SVG tools.',
    accent: '#C084FC',
  },
  {
    id: 'media',
    slug: 'media',
    label: 'Audio & Video',
    shortLabel: 'Media',
    description: 'FFmpeg trimming, compression, Whisper subtitles, waveforms, GIFs, recorders, and audio DSP.',
    accent: '#A78BFA',
  },
  {
    id: 'utilities',
    slug: 'utilities',
    label: 'Calculators & Utilities',
    shortLabel: 'Utilities',
    description: 'Unit converters, scientific/finance calculators, QR/barcodes, timers, and clocks.',
    accent: '#2DD4BF',
  },
  {
    id: 'business',
    slug: 'business',
    label: 'Business & Finance',
    shortLabel: 'Business',
    description: 'Print-ready PDF invoices, receipts, quotes, margins, ROI/ROAS, and tax calculators.',
    accent: '#60A5FA',
  },
  {
    id: 'social',
    slug: 'social',
    label: 'Social & Marketing',
    shortLabel: 'Social',
    description: 'OG cards, YouTube/Instagram/X image makers, caption formatters, and UTM tools.',
    accent: '#FB7185',
  },
  {
    id: 'security',
    slug: 'security',
    label: 'Privacy & Security',
    shortLabel: 'Security',
    description: 'AES-256-GCM file vault, passwords, TOTP, SSH/RSA keys, EXIF scrubbers, and redactors.',
    accent: '#4ADE80',
  },
  {
    id: 'files',
    slug: 'files',
    label: 'Files & Archives',
    shortLabel: 'Files',
    description: 'RAM ZIP creator/browser, magic-byte detector, hex viewer, batch rename, and file diff.',
    accent: '#94A3B8',
  },
  {
    id: 'career',
    slug: 'career',
    label: 'Career & Resume',
    shortLabel: 'Career',
    description: 'Local ATS resume checker, bullet scorer, and cover letter audit.',
    accent: '#FACC15',
  },
  {
    id: 'recipes',
    slug: 'recipes',
    label: '1-Click Pipelines',
    shortLabel: 'Recipes',
    description: 'Chained multi-step local workflows executable in a single pass.',
    accent: '#FB923C',
  },
];

export const CATEGORY_MEMBERSHIPS: Record<Exclude<CategoryId, 'recipes'>, string[]> = {
  images: [
    'photo-editor','screenshot-studio','image-compress','image-convert','image-resize','image-crop','image-rotate','image-metadata','remove-metadata','image-optimizer','batch-resize','batch-convert','batch-compress','image-redact','image-pixelate','image-split','image-combine','contact-sheet','color-extractor','image-palette','image-dimensions','image-compare','image-watermark','image-filters','image-effects','grayscale-image','sepia-filter','invert-image','duotone-generator','posterize-image','threshold-image','emboss-image','edge-detection','photo-to-sketch','halftone-generator','pixel-art-maker','colorize-image','vignette-effect','film-grain','blur-image','sharpen-image','gamma-correction','hue-shift','solarize-image','image-color-blindness','image-viewer','image-transform','image-flip','batch-rotate','batch-crop','image-border','rounded-corners','circle-crop','screenshot-stitch-vertical','screenshot-stitch-horizontal','browser-mockup','macos-window-frame','windows-window-frame','phone-mockup','laptop-mockup','jpg-to-png','png-to-jpg','jpg-to-webp','png-to-webp','webp-to-jpg','webp-to-png','avif-to-jpg','avif-to-png','bmp-to-png','gif-to-png','gif-maker','favicon-generator','text-favicon','image-to-ico','app-icon-generator','remove-background','remove-white-background','signature-extractor','green-screen-remover','meme-generator','add-caption','add-text-to-image','image-to-ascii','sprite-sheet-generator','placeholder-image','image-to-base64','heic-to-jpg','image-watermark-remover','batch-images','images-to-pdf','pdf-to-images','pdf-images','svg-to-png','color-blindness-simulator','background-generator','mesh-gradient-generator','pattern-generator','noise-texture-generator','css-pattern-generator','gif-frames','webcam-photo','image-savings-calculator','happy-birthday-video-maker','3d-poster-maker','seamless-video-loop-maker'
  ],
  pdf: [
    'images-to-pdf','pdf-studio','pdf-editor','pdf-viewer','pdf-compress','pdf-merge','pdf-split','pdf-extract','pdf-delete-pages','pdf-reorder','pdf-rotate','pdf-duplicate','pdf-reverse','pdf-organizer','pdf-annotate','pdf-sign','pdf-to-images','pdf-to-text','pdf-inspector','pdf-remove-metadata','pdf-size-analyzer','pdf-watermark','pdf-page-numbers','pdf-images','pdf-screenshot','pdf-delete-blank','pdf-compare','pdf-redact','pdf-header-footer','pdf-add-date','pdf-bates','pdf-flatten','pdf-structure','pdf-page-counter','pdf-page-dimensions','pdf-version','pdf-fonts','pdf-attachments','pdf-color-space','text-to-pdf','markdown-to-pdf','docx-to-pdf','pptx-to-pdf','html-to-pdf','pdf-word-counter','pdf-to-html','pdf-presentation','pdf-to-webp','pdf-to-jpg','pdf-to-png','pdf-extract-odd-even','pdf-unlock','pdf-protect','pdf-change-password','pdf-restrict','pdf-n-up','pdf-booklet','pdf-crop','pdf-resize','pdf-margins','pdf-interleave','pdf-watermark-remover','xlsx-to-pdf','epub-to-pdf','latex-editor'
  ],
  data: [
    'csv-studio','json-studio','csv-analyzer','csv-cleaner','csv-chart','csv-duplicates','csv-missing','csv-split-column','csv-merge-columns','csv-sort-filter','csv-to-json','json-to-csv','json-formatter','json-validator','json-viewer','json-schema','json-diff','tsv-to-csv','csv-to-tsv','csv-delimiter-converter','csv-validator','csv-formatter','statistics-calculator','standard-deviation','percentile-calculator','yaml-json','json-minifier','json-sort-keys','json-flatten','json-unflatten','json-escape','json-unescape','json-path','json-to-typescript','csv-to-sql','json-to-sql','mock-data-generator','mock-csv','xlsx-to-pdf','markdown-table-generator','har-analyzer','toml-to-json'
  ],
  developer: [
    'regex-tester','regex-library','diff-checker','jwt-decoder','base64','base64-decode','url-encoder','url-decoder','html-entities','html-decode','hash-generator','uuid-generator','nanoid-generator','timestamp-converter','sql-formatter','sql-minifier','yaml-formatter','yaml-json','xml-formatter','xml-validator','cron-helper','http-status','mime-lookup','user-agent','browser-info','keyboard-tester','hex-encoder','hex-decoder','binary-converter','ascii-converter','octal-converter','unicode-converter','code-point-converter','base32-encoder','rot13','morse-code','unicode-inspector','json-minifier','json-sort-keys','json-flatten','json-unflatten','json-escape','json-unescape','json-path','json-to-typescript','url-parser','url-cleaner','utm-cleaner','query-string-builder','query-string-parser','utm-builder','http-client','curl-converter','curl-generator','fetch-generator','axios-generator','httpie-generator','http-headers-reference','git-commands','ascii-table','gitignore-generator','conventional-commit','git-branch-name','semver-calculator','semver-parser','github-url-parser','csv-to-sql','json-to-sql','sql-insert-generator','sql-in-clause','mock-data-generator','mock-json','mock-csv','html-formatter','html-minifier','css-formatter','css-minifier','html-playground','css-playground','javascript-playground','regex-escape','regex-splitter','regex-match-extractor','jwt-generator','subnet-calculator','cidr-splitter','ip-range-to-cidr','ipv6-calculator','ip-converter','chmod-calculator','code-to-image','ai-token-counter','env-validator','robots-txt-generator','schema-jsonld-generator','graphql-formatter','har-analyzer','toml-to-json','cron-builder','favicon-generator','app-icon-generator','sprite-sheet-generator','placeholder-image','image-to-base64','html-to-pdf','json-studio','json-formatter','json-validator','json-viewer','json-schema','json-diff','unix-timestamp','camel-case','pascal-case','snake-case','kebab-case','slug-generator','whitespace-visualizer','constant-case','dot-case','path-case','lowercase','uppercase','title-case','sentence-case','color-tools','contrast-checker','clamp-generator','hex-viewer','px-to-rem','viewport-calculator','grid-calculator','golden-ratio','number-base-converter','random-string','secret-generator','file-hash','totp-generator','key-pair-generator','ssh-key-generator','rsa-key-generator','og-image-maker','latex-editor','scientific-calculator-pro','prompt-cleaner','meta-tag-previewer','svg-to-jsx','tailwind-color-shades','wcag-contrast-matrix','markdown-table-generator','css-grid-builder','wallpaper-engine-packager'
  ],
  text: [
    'markdown-editor','markdown-preview','text-cleaner','text-analyzer','word-counter','character-counter','reading-time','remove-duplicate-lines','sort-lines','reverse-lines','remove-empty-lines','extract-urls','extract-emails','extract-hashtags','extract-mentions','case-converter','camel-case','pascal-case','snake-case','kebab-case','slug-generator','lorem-ipsum','text-diff','find-replace','line-numbers','whitespace-visualizer','markdown-to-html','html-to-markdown','markdown-toc','markdown-link-extractor','markdown-formatter','duplicate-word-finder','repeated-phrase-finder','shuffle-lines','trim-whitespace','remove-extra-spaces','strip-html-tags','smart-quotes','extract-numbers','extract-phone-numbers','constant-case','dot-case','path-case','lowercase','uppercase','title-case','sentence-case','sentence-counter','paragraph-counter','line-counter','markdown-diff','fancy-text-generator','bold-text-generator','italic-text-generator','cursive-text-generator','strikethrough-text','upside-down-text','small-caps-text','bubble-text','fancy-to-plain-text','latex-editor','prompt-cleaner','markdown-table-generator','image-to-ascii','pdf-to-text','text-to-pdf','markdown-to-pdf','unicode-inspector','text-redactor','encrypt-text','decrypt-text','ai-token-counter','text-to-speech-local','ats-resume-checker','resume-bullet-scorer','cover-letter-word-audit','epub-to-pdf'
  ],
  design: [
    'color-tools','palette-generator','gradient-generator','css-shadow','border-radius','contrast-checker','type-scale','font-pairing','font-inspector','svg-tools','svg-optimizer','svg-to-png','svg-inspector','spacing-calculator','text-shadow-generator','glassmorphism-generator','neumorphism-generator','neo-brutalism-generator','css-button-generator','css-blob-generator','css-noise-generator','clamp-generator','responsive-font-calculator','color-blindness-simulator','background-generator','mesh-gradient-generator','pattern-generator','noise-texture-generator','css-pattern-generator','px-to-rem','viewport-calculator','grid-calculator','golden-ratio','svg-to-jsx','tailwind-color-shades','wcag-contrast-matrix','css-grid-builder','color-extractor','image-palette','favicon-generator','text-favicon','sprite-sheet-generator','placeholder-image','css-formatter','css-playground','code-to-image','lorem-ipsum','aspect-ratio','dpi-calculator','image-watermark-remover','3d-poster-maker','wallpaper-engine-packager','seamless-video-loop-maker'
  ],
  career: ['ats-resume-checker','resume-bullet-scorer','cover-letter-word-audit'],
  files: [
    'batch-images','file-inspector','zip-tool','zip-create','file-type-detector','file-size-analyzer','batch-rename','duplicate-files','file-compare','folder-inspector','zip-browser','hex-viewer','contact-sheet','mime-lookup','file-hash','encrypt-file','decrypt-file','heic-to-jpg','pdf-watermark-remover','har-analyzer','epub-to-pdf'
  ],
  utilities: [
    'unix-timestamp','aspect-ratio','unit-converter','length-converter','weight-converter','temperature-converter','speed-converter','area-converter','volume-converter','bytes-converter','percentage-calculator','percentage-change','ratio-calculator','compound-interest','cagr-calculator','loan-calculator','emi-calculator','discount-calculator','tip-calculator','time-calculator','date-difference','timezone-converter','dpi-calculator','resolution-calculator','scientific-calculator','simple-interest','sip-calculator','inflation-calculator','savings-goal','rule-of-72','unit-price','vat-calculator','average-calculator','weighted-average','prime-checker','gcd-lcm','factorial-calculator','exponent-calculator','logarithm-calculator','modulo-calculator','quadratic-solver','fraction-calculator','split-bill','proportion-calculator','mortgage-calculator','world-clock','qr-generator','wifi-qr','vcard-qr','qr-scanner','barcode-generator','ean-barcode','upc-barcode','week-number','iso-8601-formatter','relative-time','countdown-timer','duration-calculator','working-days','add-days','random-number','random-color','random-name','random-picker','dice-roller','number-base-converter','roman-numerals','number-to-words','amount-in-words','stopwatch','timer','pomodoro-timer','bmi-calculator','calorie-calculator','age-calculator','fuel-cost-calculator','electricity-cost-calculator','pace-calculator','scientific-calculator-pro','image-savings-calculator','statistics-calculator','timestamp-converter','px-to-rem','viewport-calculator','grid-calculator','golden-ratio','tone-generator','noise-generator','metronome','salary-calculator','roi-calculator','freelance-rate-calculator','cron-builder','text-to-speech-local','wallpaper-engine-packager'
  ],
  business: [
    'invoice-generator','receipt-generator','quote-generator','bill-generator','expense-report','packing-slip','profit-margin','markup-calculator','break-even-calculator','revenue-calculator','commission-calculator','salary-calculator','roi-calculator','roas-calculator','conversion-rate','ctr-calculator','cpm-calculator','cpc-calculator','invoice-hours','purchase-order','proforma-invoice','credit-note','freelance-rate-calculator','signature-extractor','utm-builder','simple-interest','vat-calculator','mortgage-calculator','qr-generator','vcard-qr','barcode-generator','amount-in-words','xlsx-to-pdf','robots-txt-generator','schema-jsonld-generator','meta-tag-previewer','image-savings-calculator','ats-resume-checker'
  ],
  social: [
    'social-image-maker','social-image-resizer','instagram-post-image','instagram-story-image','x-post-image','x-header-image','linkedin-post-image','linkedin-banner-image','youtube-thumbnail-image','youtube-banner-image','og-image-maker','profile-picture-maker','social-character-counter','caption-formatter','line-break-formatter','hashtag-formatter','thread-splitter','meta-tag-previewer','meme-generator','add-caption','url-cleaner','utm-builder','code-to-image','extract-hashtags','extract-mentions','fancy-text-generator','bold-text-generator','italic-text-generator','cursive-text-generator','strikethrough-text','upside-down-text','small-caps-text','bubble-text','qr-generator','happy-birthday-video-maker','3d-poster-maker','seamless-video-loop-maker'
  ],
  security: [
    'password-generator','passphrase-generator','random-string','secret-generator','exif-viewer','exif-remover','text-redactor','jwt-inspect','random-hex','random-base64','pin-generator','file-hash','encrypt-file','decrypt-file','encrypt-text','decrypt-text','totp-generator','key-pair-generator','ssh-key-generator','rsa-key-generator','image-metadata','remove-metadata','image-redact','pdf-remove-metadata','pdf-redact','pdf-unlock','pdf-protect','pdf-change-password','pdf-restrict','jwt-decoder','base64','hash-generator','uuid-generator','url-cleaner','jwt-generator','file-inspector','prompt-cleaner','env-validator'
  ],
  media: [
    'audio-inspector','audio-waveform','audio-trimmer','video-inspector','video-frames','video-thumbnails','video-to-gif','gif-frames','audio-spectrogram','extract-audio','audio-volume','audio-fade','video-trim','video-crop','video-compress','video-resize','mute-video','gif-maker-media','screen-recorder','webcam-recorder','voice-recorder','webcam-photo','audio-speed','audio-tempo','audio-pitch','reverse-audio','normalize-audio','remove-silence','stereo-to-mono','audio-converter','audio-joiner','tone-generator','noise-generator','frequency-sweep','binaural-beats','dtmf-generator','metronome','video-rotate','video-speed','video-converter','text-to-speech-local','happy-birthday-video-maker','3d-poster-maker','wallpaper-engine-packager','seamless-video-loop-maker','gif-maker'
  ],
};
