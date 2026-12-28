import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calendar,
  MapPin,
  Clock,
  Users,
  BookOpen,
  FileText,
  Upload,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldCheck,
  Search,
  Download,
  Printer,
  Bell,
  Settings,
  LogOut,
  LogIn,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Award,
  QrCode,
  Image as ImageIcon,
  Plus,
  Trash2,
  Edit3,
  Eye,
  Lock,
  Power,
  Send,
  Menu,
  X,
  ArrowRight,
  Check,
  BarChart3,
  Layers,
  Globe,
  ExternalLink,
  RefreshCw,
  FileCheck,
  UserCheck,
  Mail,
  Phone,
  Building2,
  HelpCircle,
  Camera
} from 'lucide-react';
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from 'firebase/storage';

// ============================================================================
// FIREBASE INITIALIZATION (FIRESTORE, AUTH & STORAGE)
// ============================================================================
const CUSTOM_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAbKzDoSVA1PMwFA9GFyoJ-aqpCoHWMIIs",
  authDomain: "al-multaqa-2027.firebaseapp.com",
  projectId: "al-multaqa-2027",
  storageBucket: "al-multaqa-2027.firebasestorage.app",
  messagingSenderId: "343554686129",
  appId: "1:343554686129:web:ca177b72acde55a8dff690",
  measurementId: "G-Z55EXNNGP9"
};

const rawFirebaseConfig =
  typeof __firebase_config !== 'undefined'
    ? JSON.parse(__firebase_config)
    : CUSTOM_FIREBASE_CONFIG.apiKey
    ? CUSTOM_FIREBASE_CONFIG
    : null;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'al-multaqa-2027';

let firebaseApp = null;
let auth = null;
let db = null;
let storage = null;

if (rawFirebaseConfig && rawFirebaseConfig.apiKey) {
  try {
    firebaseApp = getApps().length ? getApps()[0] : initializeApp(rawFirebaseConfig);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
    storage = getStorage(firebaseApp);
  } catch (err) {
    console.warn('Firebase init fallback active:', err);
  }
}

/**
 * Compresses an image file into a lightweight JPEG/PNG DataURL (< 220 KB)
 * so it saves reliably inside Firestore documents without hitting the 1MB limit
 * or requiring Blaze Storage billing.
 */
function compressImageToDataUrl(file, maxWidth = 1080, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = (err) => reject(err);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        try {
          let w = img.width;
          let h = img.height;
          if (w > maxWidth) {
            h = Math.round((h * maxWidth) / w);
            w = maxWidth;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const isPng = file.type === 'image/png';
          const outUrl = isPng
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', quality);
          resolve(outUrl);
        } catch (e) {
          resolve(String(reader.result));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads any File/Blob with automatic image compression fallback when
 * Firebase Storage is on Spark (Free) plan.
 */
async function uploadFileToFirebaseStorage(file, folderPath = 'uploads') {
  if (!file) return '';
  if (file.type && file.type.startsWith('image/')) {
    const isAvatar = folderPath.includes('avatar') || folderPath.includes('logo');
    return compressImageToDataUrl(file, isAvatar ? 420 : 1080, isAvatar ? 0.82 : 0.8);
  }
  if (storage) {
    try {
      const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const fileReference = storageRef(storage, `artifacts/${appId}/${folderPath}/${safeName}`);
      const uploadPromise = uploadBytes(fileReference, file, {
        contentType: file.type || 'application/octet-stream'
      }).then((snapshot) => getDownloadURL(snapshot.ref));
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Storage timeout')), 4500)
      );
      const downloadUrl = await Promise.race([uploadPromise, timeoutPromise]);
      return downloadUrl;
    } catch (storageErr) {
      console.warn('Firebase Storage fallback to DataURL:', storageErr);
    }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// DEFAULT SEED DATA (TRILINGUAL: ENGLISH, MALAYALAM, ARABIC)
// ============================================================================
const DEFAULT_SETTINGS = {
  eventYear: '2027',
  titleEn: 'AL-MULTAQA',
  titleAr: 'الملتقى',
  subtitleEn: 'ACADEMIC SEMINAR',
  subtitleMl: 'അക്കാദമിക് സെമിനാർ',
  subtitleAr: 'الندوة الأكاديمية',
  themeEn: 'Intellectual Renaissance & Contemporary Islamic Research Methodology',
  themeMl: 'വൈജ്ഞാനിക നവോത്ഥാനവും സമകാലിക ഇസ്‌ലാമിക ഗവേഷണ രീതിശാസ്ത്രവും',
  themeAr: 'النهضة الفكرية ومنهجية البحث الإسلامي المعاصر',
  eventDateStr: '2027-01-13T09:30:00+05:30',
  eventDateDisplayEn: 'Sunday, January 13, 2027',
  eventDateDisplayMl: '2027 ജനുവരി 13, ഞായറാഴ്ച',
  eventDateDisplayAr: 'الأحد، ١٣ يناير ٢٠٢٧',
  organizerInstitutionEn: 'KAMMUSOOFI MEMORIAL ISLAMIC COMPLEX THEYYOTTUCHIRA',
  organizerInstitutionMl: 'കമ്മുസൂഫി മെമ്മോറിയൽ ഇസ്‌ലാമിക് കോംപ്ലക്സ് തെയ്യോട്ടുചിറ',
  organizerInstitutionAr: 'مجمع كموصوفي التذكاري الإسلامي ثيوتوتشيرا',
  venueEn: 'KMIC Auditorium, Theyyottuchira',
  venueMl: 'കെ.എം.ഐ.സി ഓഡിറ്റോറിയം, തെയ്യോട്ടുചിറ',
  venueAr: 'قاعة KMIC، ثيوتوتشيرا',
  websiteOpen: true,
  autoCloseOnSeatFull: true,
  totalSeatCapacity: 250,
  maintenanceMessageEn:
    'The portal is currently closed or undergoing scheduled maintenance. Please check back shortly.',
  maintenanceMessageMl:
    'പോർട്ടൽ താൽക്കാലികമായി അടച്ചിട്ടിരിക്കുകയാണ്. ഉടൻ തുറക്കുന്നതാണ്.',
  maintenanceMessageAr: 'البوابة مغلقة حالياً. يرجى العودة قريباً.',
  registrationOpen: true,
  regStart: '2026-11-01T09:00',
  regEnd: '2027-01-05T23:59',
  topicSelectionOpen: true,
  topicStart: '2026-11-05T09:00',
  topicEnd: '2027-01-07T23:59',
  abstractSubmissionOpen: true,
  abstractStart: '2026-11-10T09:00',
  abstractEnd: '2027-01-10T23:59',
  reviewDeadline: '2027-01-11T18:00',
  minWords: 150,
  maxWords: 500,
  maxFileSizeMB: 10,
  maxAuthors: 4,
  customLogoUrl: '',
  mainPosterUrl: '',
  heroPosters: [],
  badgeTemplateUrl: '',
  certTemplateUrl: '',
  badgeSectionVisible: true,
  certificateSectionVisible: true,
  presentersSectionVisible: true,
  speakersSectionVisible: true,
  programmeSectionVisible: true,
  announcementsSectionVisible: true,
  faqsSectionVisible: true,
  featuredPresenters: [],
  showcaseApprovedRegIds: [],
  badgeTagline: 'OFFICIAL DELEGATE PASS',
  certHeading: 'CERTIFICATE OF ACADEMIC EXCELLENCE',
  certBodyText:
    'This is to certify that the above scholar has actively participated and presented a peer-reviewed research paper at AL-MULTAQA 2027 Academic Seminar.',
  aboutEyebrowEn: 'ABOUT THE SEMINAR',
  aboutEyebrowMl: 'സെമിനാർ ആമുഖം',
  aboutEyebrowAr: 'عن الندوة',
  aboutTitleEn: 'A Premier Forum for Scholarly Inquiry & Dialogue',
  aboutTitleMl: 'വൈജ്ഞാനിക ഗവേഷണങ്ങളുടെ സംഗമവേദി',
  aboutTitleAr: 'منتدى متميز للبحث العلمي والحوار الأكاديمي',
  aboutSubtitleEn:
    'Structured academic workflow supporting both Paper Presenters and Seminar Attendees.',
  aboutSubtitleMl:
    'രജിസ്ട്രേഷൻ, വിഷയം തിരഞ്ഞെടുക്കൽ, അബ്സ്ട്രാക്ട് സമർപ്പണം എന്നിവ ലളിതവും സുതാര്യവുമായ ഘട്ടങ്ങളിലൂടെ.',
  aboutSubtitleAr: 'مسار أكاديمي منظم يدعم مقدمي الأوراق البحثية والحضور.',
  contactEmail: 'seminar@kmictheyyottuchira.edu.in',
  contactPhone: '+91 98470 12345',
  contactAddress: 'KMIC Campus, Theyyottuchira, Malappuram, Kerala - 676503',
  footerDescriptionEn:
    'Hosted by Kammusoofi Memorial Islamic Complex Theyyottuchira — Advancing academic research and scholarly dialogue.',
  footerDescriptionMl:
    'കമ്മുസൂഫി മെമ്മോറിയൽ ഇസ്‌ലാമിക് കോംപ്ലക്സ് തെയ്യോട്ടുചിറ — വൈജ്ഞാനിക ഗവേഷണങ്ങളുടെ സംഗമവേദി.',
  footerCopyright: '© 2027 AL-MULTAQA • Kammusoofi Memorial Islamic Complex Theyyottuchira. All Rights Reserved.',
  adminPasscode: 'MULTAQA2027',
  navHomeVisible: true,
  navAboutVisible: true,
  navTopicsVisible: true,
  navDatesVisible: true,
  navRegisterVisible: true,
  navVerifyCertVisible: true,
  navLangVisible: true,
  navAdminVisible: true
};

const DEFAULT_TOPICS = [
  {
    id: 'TOP-01',
    code: 'TRACK 01',
    titleEn: 'Islamic Epistemology & Modern Social Sciences',
    titleMl: 'ഇസ്‌ലാമിക ജ്ഞാനശാസ്ത്രവും ആധുനിക സാമൂഹിക ശാസ്ത്രങ്ങളും',
    titleAr: 'نظرية المعرفة الإسلامية والعلوم الاجتماعية الحديثة',
    descEn: 'Examining classical epistemic frameworks in dialogue with contemporary sociology and humanities.',
    descMl: 'സമകാലിക സാമൂഹിക ശാസ്ത്രങ്ങളുമായി ക്ലാസിക്കൽ ജ്ഞാനശാസ്ത്ര ചട്ടക്കൂടുകളെ സംവദിക്കുന്ന പഠനങ്ങൾ.',
    descAr: 'دراسة الأطر المعرفية الكلاسيكية في حوار مع علم الاجتماع المعاصر.',
    guidelinesEn: 'Cite primary classical texts alongside peer-reviewed contemporary sociological literature.',
    guidelinesMl: 'പ്രാഥമിക ക്ലാസിക്കൽ ഗ്രന്ഥങ്ങളും സമകാലിക ഗവേഷണ പ്രബന്ധങ്ങളും റഫറൻസായി നൽകുക.',
    guidelinesAr: 'الاستشهاد بالنصوص الكلاسيكية الأساسية إلى جانب الأدبيات المعاصرة.',
    maxSubmissions: 1,
    deadline: '2027-01-10T23:59',
    published: true
  },
  {
    id: 'TOP-02',
    code: 'TRACK 02',
    titleEn: 'Maqasid al-Shariah & Sustainable Economic Ethics',
    titleMl: 'മഖാസിദുശ്ശരീഅയും സുസ്ഥിര സാമ്പത്തിക ധാർമ്മികതയും',
    titleAr: 'مقاصد الشريعة وأخلاقيات الاقتصاد المستدام',
    descEn: 'Analyzing ethical finance, social welfare instruments, and sustainability through Maqasid.',
    descMl: 'ധാർമ്മിക സാമ്പത്തിക ശാസ്ത്രം, സാമൂഹിക ക്ഷേമ സംവിധാനങ്ങൾ എന്നിവ മഖാസിദിന്റെ വെളിച്ചത്തിൽ വിശകലനം ചെയ്യുന്നു.',
    descAr: 'تحليل التمويل الأخلاقي والرفاه الاجتماعي من منظور مقاصد الشريعة.',
    guidelinesEn: 'Include empirical case studies or comparative policy models.',
    guidelinesMl: 'അനുഭവവേദ്യമായ കേസ് സ്റ്റഡികളോ താരതമ്യ പഠനങ്ങളോ ഉൾപ്പെടുത്തുക.',
    guidelinesAr: 'تضمين دراسات حالة تجريبية أو نماذج مقارنة.',
    maxSubmissions: 1,
    deadline: '2027-01-10T23:59',
    published: true
  },
  {
    id: 'TOP-03',
    code: 'TRACK 03',
    titleEn: 'Digital Humanities, AI Ethics & Manuscript Heritage',
    titleMl: 'ഡിജിറ്റൽ ഹ്യുമാനിറ്റീസ്, എ.ഐ ധാർമ്മികത, കൈയെഴുത്തുപ്രതി പൈതൃകം',
    titleAr: 'الإنسانيات الرقمية وأخلاقيات الذكاء الاصطناعي وتراث المخطوطات',
    descEn: 'Preserving Islamic manuscript archives and formulating ethical frameworks for Artificial Intelligence.',
    descMl: 'ഇസ്‌ലാമിക കൈയെഴുത്തുപ്രതി ശേഖരങ്ങളുടെ ഡിജിറ്റൽ സംരക്ഷണവും നിർമ്മിത ബുദ്ധിയുടെ ധാർമ്മിക മാനങ്ങളും.',
    descAr: 'حفظ أرشيف المخطوطات الإسلامية وصياغة أطر أخلاقية للذكاء الاصطناعي.',
    guidelinesEn: 'Demonstrate technical or philosophical engagement with digital tools.',
    guidelinesMl: 'ഡിജിറ്റൽ ഉപകരണങ്ങളുടെ സാങ്കേതികമോ ദാർശനികമോ ആയ വിശകലനം ഉൾപ്പെടുത്തുക.',
    guidelinesAr: 'إظهار التفاعل التقني أو الفلسفي مع الأدوات الرقمية.',
    maxSubmissions: 1,
    deadline: '2027-01-10T23:59',
    published: true
  },
  {
    id: 'TOP-04',
    code: 'TRACK 04',
    titleEn: 'Malabar Islamic Scholarship & Historical Literary Traditions',
    titleMl: 'മലബാർ ഇസ്‌ലാമിക വൈജ്ഞാനിക പാരമ്പര്യവും ചരിത്ര സാഹിത്യ കൃതികളും',
    titleAr: 'التراث العلمي الإسلامي في مليبار والتقاليد الأدبية التاريخية',
    descEn: 'Exploring Ponnani, Theyyottuchira, and wider Malabar scholarly networks and Arabic-Malayalam literature.',
    descMl: 'പൊന്നാനി, തെയ്യോട്ടുചിറ തുടങ്ങി മലബാറിലെ വൈജ്ഞാനിക കേന്ദ്രങ്ങളെയും അറബി-മലയാള സാഹിത്യത്തെയും കുറിച്ചുള്ള ഗവേഷണം.',
    descAr: 'استكشاف الشبكات العلمية في مليبار والأدب العربي المليباري.',
    guidelinesEn: 'Primary archival references or regional manuscript citations are strongly encouraged.',
    guidelinesMl: 'പ്രാദേശിക കൈയെഴുത്തുപ്രതികളോ ചരിത്ര രേഖകളോ അവലംബമായി ഉപയോഗിക്കുക.',
    guidelinesAr: 'يُشجع بشدة على الاستشهاد بالمخطوطات الإقليمية والمراجع الأرشيفية.',
    maxSubmissions: 1,
    deadline: '2027-01-10T23:59',
    published: true
  }
];

const DEFAULT_SPEAKERS = [
  {
    id: 'SPK-1',
    nameEn: 'Dr. Sayyid Ibrahimul Khaleel Al-Bukhari',
    nameMl: 'ഡോ. സയ്യിദ് ഇബ്രാഹീമുൽ ഖലീൽ അൽ ബുഖാരി',
    nameAr: 'د. السيد إبراهيم الخليل البخاري',
    roleEn: 'Keynote Speaker • Chancellor & Islamic Scholar',
    roleMl: 'മുഖ്യപ്രഭാഷകൻ • ചാൻസലർ & ഇസ്‌ലാമിക പണ്ഡിതൻ',
    roleAr: 'المتحدث الرئيسي • عالم إسلامي',
    inst: 'Ma’din Academy, Malappuram'
  },
  {
    id: 'SPK-2',
    nameEn: 'Prof. Dr. Abdul Majeed Al-Qasimi',
    nameMl: 'പ്രൊഫ. ഡോ. അബ്ദുൽ മജീദ് അൽ ഖാസിമി',
    nameAr: 'أ.د. عبد المجيد القاسمي',
    roleEn: 'Chair • Research Methodology & Jurisprudence',
    roleMl: 'സെഷൻ ചെയർ • ഗവേഷണ രീതിശാസ്ത്രം & കർമ്മശാസ്ത്രം',
    roleAr: 'رئيس الجلسة • منهجية البحث والفقه',
    inst: 'Darul Huda Islamic University'
  },
  {
    id: 'SPK-3',
    nameEn: 'Dr. Fathima Noora K.T.',
    nameMl: 'ഡോ. ഫാത്തിമ നൂറ കെ.ടി.',
    nameAr: 'د. فاطمة نورا ك.ت.',
    roleEn: 'Resource Person • Digital Humanities & AI Ethics',
    roleMl: 'റിസോഴ്സ് പേഴ്സൺ • ഡിജിറ്റൽ ഹ്യുമാനിറ്റീസ് & എ.ഐ ധാർമ്മികത',
    roleAr: 'خبيرة • الإنسانيات الرقمية وأخلاقيات الذكاء الاصطناعي',
    inst: 'University of Calicut'
  }
];

const DEFAULT_PROGRAMME = [
  {
    id: 'PRG-1',
    time: '09:30 AM – 10:30 AM',
    titleEn: 'Inaugural Session & Keynote Address',
    titleMl: 'ഉദ്ഘാടന സമ്മേളനവും മുഖ്യപ്രഭാഷണവും',
    titleAr: 'الجلسة الافتتاحية والكلمة الرئيسية',
    venue: 'Main Auditorium, KMIC'
  },
  {
    id: 'PRG-2',
    time: '10:45 AM – 01:00 PM',
    titleEn: 'Parallel Technical Paper Presentation Sessions (Tracks I & II)',
    titleMl: 'പ്രബന്ധ അവതരണ സെഷനുകൾ (ട്രാക്ക് I & II)',
    titleAr: 'جلسات عرض الأوراق البحثية (المساران الأول والثاني)',
    venue: 'Seminar Hall A & B'
  },
  {
    id: 'PRG-3',
    time: '02:00 PM – 04:00 PM',
    titleEn: 'Parallel Technical Paper Presentation Sessions (Tracks III & IV)',
    titleMl: 'പ്രബന്ധ അവതരണ സെഷനുകൾ (ട്രാക്ക് III & IV)',
    titleAr: 'جلسات عرض الأوراق البحثية (المساران الثالث والرابع)',
    venue: 'Seminar Hall A & B'
  },
  {
    id: 'PRG-4',
    time: '04:15 PM – 05:00 PM',
    titleEn: 'Valedictory Ceremony, Best Paper Awards & Certificate Distribution',
    titleMl: 'സമാപന സമ്മേളനം, മികച്ച പ്രബന്ധ അവാർഡ് & സർട്ടിഫിക്കറ്റ് വിതരണം',
    titleAr: 'الحفل الختامي وتوزيع الجوائز والشهادات',
    venue: 'Main Auditorium, KMIC'
  }
];

const DEFAULT_ANNOUNCEMENTS = [
  {
    id: 'ANN-1',
    date: '2026-11-15',
    titleEn: 'Call for Research Papers & Registration Now Open for AL-MULTAQA 2027',
    titleMl: 'അൽ-മുൽതഖ 2027: ഗവേഷണ പ്രബന്ധങ്ങൾക്കുള്ള ക്ഷണവും രജിസ്ട്രേഷനും ആരംഭിച്ചു',
    titleAr: 'فتح باب التسجيل وتقديم الأوراق البحثية لندوة الملتقى ٢٠٢٧',
    bodyEn:
      'Scholars, researchers, and postgraduate students are invited to register either as Paper Presenters or Seminar Attendees.',
    bodyMl:
      'ഗവേഷകർക്കും അധ്യാപകർക്കും വിദ്യാർത്ഥികൾക്കും പ്രബന്ധ അവതാരകരായോ ശ്രോതാക്കളായോ രജിസ്റ്റർ ചെയ്യാവുന്നതാണ്.',
    bodyAr: 'ندعو الباحثين والطلاب للتسجيل كمقدمي أوراق بحثية أو كحضور في الندوة.'
  }
];

const DEFAULT_FAQS = [
  {
    id: 'FAQ-1',
    qEn: 'What is the difference between Paper Presentation and Attendee / Listener registration?',
    qMl: 'പ്രബന്ധ അവതരണ (Paper Presentation) രജിസ്ട്രേഷനും ശ്രോതാവ് (Listener) രജിസ്ട്രേഷനും തമ്മിലുള്ള വ്യത്യാസം എന്താണ്?',
    qAr: 'ما الفرق بين التسجيل لتقديم ورقة بحثية والتسجيل للحضور فقط؟',
    aEn: 'Paper Presenters select a research topic, await Admin topic approval, and submit an abstract for review. Listeners receive an instant QR Seminar Pass to attend all sessions.',
    aMl: 'പ്രബന്ധ അവതാരകർ വിഷയം തിരഞ്ഞെടുത്ത് അഡ്മിൻ അംഗീകാരത്തിന് ശേഷം അബ്സ്ട്രാക്ട് സമർപ്പിക്കണം. ശ്രോതാക്കൾക്ക് എല്ലാ സെഷനുകളിലും പങ്കെടുക്കാനുള്ള ക്യു.ആർ പാസ് ഉടൻ ലഭിക്കും.',
    aAr: 'يختار مقدمو الأوراق موضوعاً بحثياً ويقدمون ملخصاً بعد موافقة الإدارة، بينما يحصل الحضور على بطاقة دخول فورية.'
  },
  {
    id: 'FAQ-2',
    qEn: 'When does Abstract Submission unlock for Paper Presenters?',
    qMl: 'പ്രബന്ധ അവതാരകർക്ക് എപ്പോഴാണ് അബ്സ്ട്രാക്ട് സമർപ്പിക്കാൻ കഴിയുക?',
    qAr: 'متى يُفتح تقديم الملخصات لمقدمي الأوراق البحثية؟',
    aEn: 'Once you confirm your preferred topic, the Admin reviews and approves it. Immediately upon approval (within the scheduled deadline), the Abstract Submission portal unlocks.',
    aMl: 'നിങ്ങൾ തിരഞ്ഞെടുത്ത വിഷയം അഡ്മിൻ പരിശോധിച്ചു അംഗീകരിച്ചാലുടൻ നിശ്ചിത തീയതിക്കുള്ളിൽ അബ്സ്ട്രാക്ട് സമർപ്പിക്കാനുള്ള പോർട്ടൽ തുറന്നുകിട്ടും.',
    aAr: 'بمجرد موافقة الإدارة على الموضوع الذي اخترته، تُفتح بوابة تقديم الملخصات خلال الموعد المحدد.'
  }
];

// ============================================================================
// UTILITY HELPERS
// ============================================================================
function getStageStatus(isOpenFlag, startStr, endStr) {
  if (!isOpenFlag) return { code: 'CLOSED', labelEn: 'Closed', labelMl: 'അടച്ചിരിക്കുന്നു', labelAr: 'مغلق' };
  const now = new Date();
  const start = startStr ? new Date(startStr) : null;
  const end = endStr ? new Date(endStr) : null;
  if (start && now < start) {
    return { code: 'UPCOMING', labelEn: 'Upcoming', labelMl: 'ഉടൻ ആരംഭിക്കും', labelAr: 'قريباً' };
  }
  if (end && now > end) {
    return { code: 'CLOSED', labelEn: 'Deadline Passed', labelMl: 'സമയപരിധി കഴിഞ്ഞു', labelAr: 'انتهى الموعد' };
  }
  return { code: 'OPEN', labelEn: 'Currently Open', labelMl: 'ഇപ്പോൾ തുറന്നിരിക്കുന്നു', labelAr: 'مفتوح الآن' };
}

function countWords(text) {
  return (text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function getNextUniqueId(prefix, existingIds) {
  let maxNum = 0;
  existingIds.forEach((id) => {
    if (typeof id === 'string' && id.startsWith(prefix)) {
      const tail = parseInt(id.slice(prefix.length), 10);
      if (!Number.isNaN(tail) && tail > maxNum) {
        maxNum = tail;
      }
    }
  });
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

// ============================================================================
// REUSABLE ANIMATION & BRAND COMPONENTS
// ============================================================================
function BrandLogo({ customLogoUrl, size = 44 }) {
  if (customLogoUrl) {
    return (
      <img
        src={customLogoUrl}
        alt="AL-MULTAQA Logo"
        style={{ width: size, height: size }}
        className="rounded-xl object-cover border border-[#00A85A]/50 shadow-lg shrink-0"
      />
    );
  }
  return (
    <div
      style={{ width: size, height: size }}
      className="relative flex items-center justify-center rounded-xl bg-gradient-to-br from-[#078A3D] via-[#00A85A] to-[#080A09] border border-[#E7E52C]/50 shadow-[0_0_24px_rgba(0,168,90,0.45)] shrink-0"
    >
      <svg viewBox="0 0 64 64" className="w-7 h-7">
        <path
          d="M14 48V26C14 18 23 12 32 8C27 15 21 19 21 27V48H14Z"
          fill="#E7E52C"
        />
        <path
          d="M24 48V29C24 23 28 19 32 17V22C30 24 29 26 29 30V48H24Z"
          fill="#F5F5F0"
        />
        <circle cx="26.5" cy="24" r="2.3" fill="#E7E52C" />
        <path
          d="M50 48V26C50 18 41 12 32 8C37 15 43 19 43 27V48H50Z"
          fill="#F5F5F0"
        />
        <path
          d="M40 48V29C40 23 36 19 32 17V22C34 24 35 26 35 30V48H40Z"
          fill="#E7E52C"
        />
        <circle cx="37.5" cy="24" r="2.3" fill="#F5F5F0" />
      </svg>
    </div>
  );
}

function TopScrollProgressBar() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      if (total <= 0) return setProgress(0);
      setProgress(Math.min(100, Math.max(0, (window.scrollY / total) * 100)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="fixed top-0 left-0 right-0 h-[3px] z-[60] bg-transparent pointer-events-none">
      <div
        style={{ width: `${progress}%` }}
        className="h-full bg-gradient-to-r from-[#078A3D] via-[#00A85A] to-[#E7E52C] shadow-[0_0_12px_rgba(231,229,44,0.7)] transition-[width] duration-150"
      />
    </div>
  );
}

function ScrollReveal({ children, direction = 'up', delay = 0, className = '' }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const initialTransform =
    direction === 'left'
      ? 'translate-x-[-28px]'
      : direction === 'right'
      ? 'translate-x-[28px]'
      : direction === 'scale'
      ? 'scale-95'
      : 'translate-y-[26px]';

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out ${
        visible ? 'opacity-100 translate-x-0 translate-y-0 scale-100' : `opacity-0 ${initialTransform}`
      } ${className}`}
    >
      {children}
    </div>
  );
}

function AnimatedSectionHeader({ eyebrow, title, subtitle }) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          obs.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={ref} className="text-center max-w-3xl mx-auto mb-12 space-y-3">
      {eyebrow && (
        <div
          className={`inline-flex items-center px-3.5 py-1 rounded-full bg-[#078A3D]/20 border border-[#00A85A]/40 text-xs font-bold tracking-widest text-[#E7E52C] uppercase transition-all duration-700 ${
            inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
          }`}
        >
          <span>{eyebrow}</span>
        </div>
      )}
      <h2
        className={`font-heading-ml text-2xl sm:text-4xl font-extrabold text-[#F5F5F0] leading-tight transition-all duration-700 delay-100 ${
          inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
        }`}
      >
        {title}
      </h2>
      {subtitle && (
        <p
          className={`text-sm sm:text-base text-[#A7ADA8] leading-relaxed transition-all duration-700 delay-200 ${
            inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
          }`}
        >
          {subtitle}
        </p>
      )}
      <div className="flex justify-center pt-2">
        <div
          className={`h-[3px] rounded-full bg-gradient-to-r from-[#078A3D] via-[#00A85A] to-[#E7E52C] transition-all duration-1000 ${
            inView ? 'w-28 opacity-100' : 'w-0 opacity-0'
          }`}
        />
      </div>
    </div>
  );
}

function HeroInteractiveDotsCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId;
    let width = 0;
    let height = 0;
    const mouse = { x: -9999, y: -9999, radius: 155 };
    let dots = [];

    const initDots = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(115, Math.max(48, Math.floor((width * height) / 11500)));
      dots = Array.from({ length: count }, (_, idx) => {
        const bx = Math.random() * width;
        const by = Math.random() * height;
        const isGold = idx % 4 === 0;
        return {
          x: bx,
          y: by,
          vx: (Math.random() - 0.5) * 0.45,
          vy: (Math.random() - 0.5) * 0.45,
          size: isGold ? 2.1 + Math.random() * 1.1 : 1.5 + Math.random() * 1.2,
          color: isGold ? '#E7E52C' : '#00A85A',
          alpha: isGold ? 0.72 : 0.62
        };
      });
    };

    initDots();

    const handlePointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };

    const handleTouchMove = (e) => {
      if (!e.touches || !e.touches[0]) return;
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.touches[0].clientX - rect.left;
      mouse.y = e.touches[0].clientY - rect.top;
    };

    const handlePointerLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    window.addEventListener('resize', initDots);
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('mouseleave', handlePointerLeave);

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      if (mouse.x > -1000 && mouse.y > -1000) {
        const grad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, mouse.radius);
        grad.addColorStop(0, 'rgba(0, 168, 90, 0.14)');
        grad.addColorStop(0.6, 'rgba(231, 229, 44, 0.05)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, mouse.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        d.x += d.vx;
        d.y += d.vy;

        if (d.x < 0) d.x = width;
        if (d.x > width) d.x = 0;
        if (d.y < 0) d.y = height;
        if (d.y > height) d.y = 0;

        const dx = d.x - mouse.x;
        const dy = d.y - mouse.y;
        const dist = Math.hypot(dx, dy);
        if (dist < mouse.radius && dist > 0.1) {
          const force = (mouse.radius - dist) / mouse.radius;
          const push = force * 3.2;
          d.x += (dx / dist) * push;
          d.y += (dy / dist) * push;
        }

        for (let j = i + 1; j < dots.length; j++) {
          const d2 = dots[j];
          const gap = Math.hypot(d.x - d2.x, d.y - d2.y);
          if (gap < 105) {
            ctx.strokeStyle = `rgba(0, 168, 90, ${(1 - gap / 105) * 0.22})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d2.x, d2.y);
            ctx.stroke();
          }
        }

        if (dist < mouse.radius) {
          ctx.strokeStyle = `rgba(231, 229, 44, ${(1 - dist / mouse.radius) * 0.38})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }

        ctx.save();
        ctx.globalAlpha = dist < mouse.radius ? 1 : d.alpha;
        ctx.fillStyle = d.color;
        ctx.shadowColor = d.color;
        ctx.shadowBlur = dist < mouse.radius ? 12 : 6;
        ctx.beginPath();
        ctx.arc(d.x, d.y, dist < mouse.radius ? d.size * 1.45 : d.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', initDots);
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-[1]"
    />
  );
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  const [lang, setLang] = useState('en'); // 'en' | 'ml' | 'ar'
  const [activeView, setActiveView] = useState('home'); // 'home' | 'participant' | 'admin'
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Core Database State
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const settingsRef = useRef(DEFAULT_SETTINGS);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const [topics, setTopics] = useState(DEFAULT_TOPICS);
  const [speakers, setSpeakers] = useState(DEFAULT_SPEAKERS);
  const [programme, setProgramme] = useState(DEFAULT_PROGRAMME);
  const [announcements, setAnnouncements] = useState(DEFAULT_ANNOUNCEMENTS);
  const [faqs, setFaqs] = useState(DEFAULT_FAQS);

  const [participants, setParticipants] = useState([
    {
      regId: 'ALM-REG-2027-0001',
      fullName: 'Muhammed Sinan K.P.',
      email: 'sinan.research@example.com',
      password: '123456',
      mobile: '+91 98470 11223',
      whatsapp: '+91 98470 11223',
      institution: 'KMIC Theyyottuchira College',
      department: 'Thafseer',
      designation: 'Research Scholar',
      regMode: 'PRESENTER',
      photoUrl: '',
      district: 'Malappuram',
      state: 'Kerala',
      country: 'India',
      status: 'Confirmed',
      createdAt: '2026-11-12T10:15:00Z'
    }
  ]);

  const [topicSelections, setTopicSelections] = useState([
    {
      selectionId: 'ALM-TOP-2027-0001',
      regId: 'ALM-REG-2027-0001',
      participantName: 'Muhammed Sinan K.P.',
      topicId: 'TOP-02',
      topicCode: 'TRACK 02',
      topicTitleEn: 'Maqasid al-Shariah & Sustainable Economic Ethics',
      topicTitleMl: 'മഖാസിദുശ്ശരീഅയും സുസ്ഥിര സാമ്പത്തിക ധാർമ്മികതയും',
      status: 'Approved',
      adminNote: 'Approved for Paper Presentation.',
      selectedAt: '2026-11-14T11:30:00Z'
    }
  ]);

  const [abstracts, setAbstracts] = useState([
    {
      abstractId: 'ALM-ABS-2027-0001',
      regId: 'ALM-REG-2027-0001',
      selectionId: 'ALM-TOP-2027-0001',
      topicId: 'TOP-02',
      topicTitleEn: 'Maqasid al-Shariah & Sustainable Economic Ethics',
      topicTitleMl: 'മഖാസിദുശ്ശരീഅയും സുസ്ഥിര സാമ്പത്തിക ധാർമ്മികതയും',
      title: 'Ethical FinTech & Islamic Social Finance through the Lens of Maqasid al-Shariah',
      mainAuthor: 'Muhammed Sinan K.P.',
      coAuthors: 'Dr. Abdul Latheef M.',
      institution: 'KMIC Theyyottuchira College',
      department: 'Thafseer',
      keywords: 'Maqasid al-Shariah, Islamic FinTech, Sustainable Finance, Zakat Tech',
      content:
        'This research paper investigates how contemporary financial technologies can be harmonized with the higher objectives of Islamic law (Maqasid al-Shariah) to promote equitable wealth distribution, eliminate speculative harm (gharar), and strengthen community-driven social finance institutions across Kerala and the wider Indian Ocean littoral.',
      email: 'sinan.research@example.com',
      phone: '+91 98470 11223',
      fileName: 'Sinan_Maqasid_FinTech_2027.pdf',
      fileSizeKB: 420,
      fileDataUrl: '',
      status: 'Under Review',
      reviewerFeedback: '',
      confidentialNote: '',
      submittedAt: '2026-11-18T14:20:00Z'
    }
  ]);

  const [notifications, setNotifications] = useState([
    {
      id: 'NOTIF-1',
      targetRegId: 'ALL',
      titleEn: 'Welcome to AL-MULTAQA 2027 Portal',
      titleMl: 'അൽ-മുൽതഖ 2027 പോർട്ടലിലേക്ക് സ്വാഗതം',
      messageEn: 'Registration is now open for Paper Presenters and Seminar Attendees.',
      messageMl: 'പ്രബന്ധ അവതാരകർക്കും ശ്രോതാക്കൾക്കുമുള്ള രജിസ്ട്രേഷൻ ഇപ്പോൾ തുറന്നിരിക്കുന്നു.',
      createdAt: '2026-11-10T09:00:00Z'
    }
  ]);

  const [certificates, setCertificates] = useState([
    {
      certId: 'ALM-CERT-2027-0001',
      regId: 'ALM-REG-2027-0001',
      holderName: 'Muhammed Sinan K.P.',
      institution: 'KMIC Theyyottuchira College',
      type: 'Paper Presentation Certificate',
      paperTitle: 'Ethical FinTech & Islamic Social Finance through the Lens of Maqasid al-Shariah',
      status: 'Approved',
      adminNote: 'Verified presentation & attendance.',
      issuedDate: '2027-01-13'
    }
  ]);

  // Logged-in Participant & Admin State
  const [currentParticipant, setCurrentParticipant] = useState(null);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

  // Modals
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [adminLoginModalOpen, setAdminLoginModalOpen] = useState(false);
  const [certVerifyModalOpen, setCertVerifyModalOpen] = useState(false);
  const [receiptModalData, setReceiptModalData] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 4200);
  };

  // Dynamically update Browser Tab Favicon to match AL-MULTAQA Emblem or Custom Logo
  useEffect(() => {
    const defaultFaviconSvg =
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23F6F5F0'/%3E%3Cpath d='M16 44V26C16 19 24 14 32 10C28 16 22 20 22 27V44H16Z' fill='%230B5D38'/%3E%3Cpath d='M25 48V28C25 23 29 20 32 18V23C30 24 29 26 29 29V48H25Z' fill='%230B5D38'/%3E%3Ccircle cx='27' cy='24' r='2.2' fill='%230B5D38'/%3E%3Cpath d='M48 44V26C48 19 40 14 32 10C36 16 42 20 42 27V44H48Z' fill='%23B58E38'/%3E%3Cpath d='M39 48V28C39 23 35 20 32 18V23C34 24 35 26 35 29V48H39Z' fill='%23B58E38'/%3E%3Ccircle cx='37' cy='24' r='2.2' fill='%23B58E38'/%3E%3C/svg%3E";
    let link = document.querySelector("link[rel*='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = settings.customLogoUrl || defaultFaviconSvg;
    document.title = `${settings.titleEn} ${settings.eventYear} • ${settings.subtitleEn}`;
  }, [settings.customLogoUrl, settings.titleEn, settings.eventYear, settings.subtitleEn]);

  // Scroll listener for navbar
  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 36);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Firebase Auth & Firestore Real-time Sync
  useEffect(() => {
    if (!auth || !db) return;
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (e) {
        console.warn('Auth fallback:', e);
      }
    };
    initAuth();

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      const base = ['artifacts', appId, 'public', 'data'];

      let latestRegs = null;
      let latestSel = null;
      let latestAbs = null;
      let latestCerts = null;
      let latestTopics = null;
      let latestSpeakers = null;
      let latestProgramme = null;
      let latestAnnouncements = null;
      let latestFaqs = null;

      const applySyncedData = (cfg) => {
        if (latestRegs !== null) {
          setParticipants(latestRegs);
        }
        if (latestSel !== null) {
          setTopicSelections(latestSel);
        }
        if (latestAbs !== null) {
          setAbstracts(latestAbs);
        }
        if (latestCerts !== null) {
          setCertificates(latestCerts);
        }
        if (latestTopics !== null && (latestTopics.length > 0 || cfg.topicsSynced)) {
          setTopics(latestTopics);
        }
        if (latestSpeakers !== null && (latestSpeakers.length > 0 || cfg.speakersSynced)) {
          setSpeakers(latestSpeakers);
        }
        if (latestProgramme !== null && (latestProgramme.length > 0 || cfg.programmeSynced)) {
          setProgramme(latestProgramme);
        }
        if (latestAnnouncements !== null && (latestAnnouncements.length > 0 || cfg.announcementsSynced)) {
          setAnnouncements(latestAnnouncements);
        }
        if (latestFaqs !== null && (latestFaqs.length > 0 || cfg.faqsSynced)) {
          setFaqs(latestFaqs);
        }
      };

      const unsubSettings = onSnapshot(doc(db, ...base, 'settings', 'main'), (snap) => {
        if (snap.exists()) {
          const merged = { ...settingsRef.current, ...snap.data() };
          settingsRef.current = merged;
          setSettings(merged);
          applySyncedData(merged);
        }
      });
      const unsubRegs = onSnapshot(collection(db, ...base, 'registrations'), (snap) => {
        latestRegs = snap.docs.map((d) => d.data());
        applySyncedData(settingsRef.current);
      });
      const unsubSel = onSnapshot(collection(db, ...base, 'topicSelections'), (snap) => {
        latestSel = snap.docs.map((d) => d.data());
        applySyncedData(settingsRef.current);
      });
      const unsubAbs = onSnapshot(collection(db, ...base, 'abstracts'), (snap) => {
        latestAbs = snap.docs.map((d) => d.data());
        applySyncedData(settingsRef.current);
      });
      const unsubTopics = onSnapshot(collection(db, ...base, 'topics'), (snap) => {
        latestTopics = snap.docs.map((d) => d.data());
        applySyncedData(settingsRef.current);
      });
      const unsubSpeakers = onSnapshot(collection(db, ...base, 'speakers'), (snap) => {
        latestSpeakers = snap.docs.map((d) => d.data());
        applySyncedData(settingsRef.current);
      });
      const unsubProgramme = onSnapshot(collection(db, ...base, 'programme'), (snap) => {
        latestProgramme = snap.docs.map((d) => d.data());
        applySyncedData(settingsRef.current);
      });
      const unsubAnnouncements = onSnapshot(collection(db, ...base, 'announcements'), (snap) => {
        latestAnnouncements = snap.docs.map((d) => d.data());
        applySyncedData(settingsRef.current);
      });
      const unsubFaqs = onSnapshot(collection(db, ...base, 'faqs'), (snap) => {
        latestFaqs = snap.docs.map((d) => d.data());
        applySyncedData(settingsRef.current);
      });
      const unsubCertificates = onSnapshot(collection(db, ...base, 'certificates'), (snap) => {
        latestCerts = snap.docs.map((d) => d.data());
        applySyncedData(settingsRef.current);
      });
      return () => {
        unsubSettings();
        unsubRegs();
        unsubSel();
        unsubAbs();
        unsubTopics();
        unsubSpeakers();
        unsubProgramme();
        unsubAnnouncements();
        unsubFaqs();
        unsubCertificates();
      };
    });

    return () => unsubAuth();
  }, []);

  const syncDoc = async (colName, docId, payload) => {
    if (!db) return;
    try {
      await setDoc(
        doc(db, 'artifacts', appId, 'public', 'data', colName, docId),
        { ...payload, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } catch (err) {
      console.warn('Firestore write warning:', err);
    }
  };

  const removeDoc = async (colName, docId) => {
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', colName, docId));
    } catch (err) {
      console.warn('Firestore delete warning:', err);
    }
  };

  // Topic submission count map (for informational analytics only; never locks topics)
  const topicCounts = useMemo(() => {
    const map = {};
    topicSelections.forEach((sel) => {
      if (sel.status !== 'Rejected') {
        map[sel.topicId] = (map[sel.topicId] || 0) + 1;
      }
    });
    return map;
  }, [topicSelections]);

  // Stage statuses
  const totalSeats = Number(settings.totalSeatCapacity) || 0;
  const seatsFilled = participants.length;
  const isSeatCapacityFull = totalSeats > 0 && seatsFilled >= totalSeats;

  const regStage = useMemo(() => {
    if (isSeatCapacityFull) {
      return {
        code: 'CLOSED',
        labelEn: 'Seats Full (Closed)',
        labelMl: 'സീറ്റുകൾ നിറഞ്ഞു',
        labelAr: 'اكتملت المقاعد'
      };
    }
    return getStageStatus(settings.registrationOpen, settings.regStart, settings.regEnd);
  }, [isSeatCapacityFull, settings.registrationOpen, settings.regStart, settings.regEnd]);

  const topicStage = useMemo(
    () => getStageStatus(settings.topicSelectionOpen, settings.topicStart, settings.topicEnd),
    [settings.topicSelectionOpen, settings.topicStart, settings.topicEnd]
  );
  const abstractStage = useMemo(
    () =>
      getStageStatus(
        settings.abstractSubmissionOpen,
        settings.abstractStart,
        settings.abstractEnd
      ),
    [settings.abstractSubmissionOpen, settings.abstractStart, settings.abstractEnd]
  );

  // ============================================================================
  // CORE PARTICIPANT HANDLERS
  // ============================================================================
  const handleRegisterParticipant = async (formData) => {
    if (isSeatCapacityFull || regStage.code !== 'OPEN') {
      showToast(
        lang === 'ml'
          ? 'സീറ്റുകൾ നിറഞ്ഞതിനാൽ രജിസ്ട്രേഷൻ അടച്ചിരിക്കുന്നു!'
          : 'Registration is closed because seat capacity is full!',
        'error'
      );
      return null;
    }

    const duplicate = participants.find(
      (p) => p.email.trim().toLowerCase() === formData.email.trim().toLowerCase()
    );
    if (duplicate) {
      showToast(
        lang === 'ml'
          ? 'ഈ ഇമെയിൽ വിലാസം ഇതിനകം രജിസ്റ്റർ ചെയ്തിട്ടുണ്ട്!'
          : 'This email address is already registered!',
        'error'
      );
      return null;
    }

    const regId = getNextUniqueId(
      `ALM-REG-${settings.eventYear}-`,
      participants.map((p) => p.regId)
    );
    const newRecord = {
      ...formData,
      email: formData.email.trim().toLowerCase(),
      regId,
      regMode: formData.regMode || 'PRESENTER',
      photoUrl: formData.photoUrl || '',
      status: 'Confirmed',
      createdAt: new Date().toISOString()
    };

    setParticipants((prev) => [newRecord, ...prev]);
    setCurrentParticipant(newRecord);
    await syncDoc('registrations', regId, newRecord);

    const notif = {
      id: `NOTIF-${Date.now()}`,
      targetRegId: regId,
      titleEn: `Registration Confirmed (${regId})`,
      titleMl: `രജിസ്ട്രേഷൻ വിജയകരമായി പൂർത്തിയായി (${regId})`,
      messageEn:
        newRecord.regMode === 'LISTENER'
          ? 'Your Attendee Pass is ready in your Participant Dashboard.'
          : 'Welcome! Please proceed to Topic Selection in your Participant Dashboard.',
      messageMl:
        newRecord.regMode === 'LISTENER'
          ? 'നിങ്ങളുടെ സെമിനാർ പാസ് ഡാഷ്ബോർഡിൽ ലഭ്യമാണ്.'
          : 'സ്വാഗതം! അടുത്തതായി നിങ്ങളുടെ ഗവേഷണ വിഷയം തിരഞ്ഞെടുക്കുക.',
      createdAt: new Date().toISOString()
    };
    setNotifications((prev) => [notif, ...prev]);

    setReceiptModalData({
      type: 'REGISTRATION',
      id: regId,
      name: newRecord.fullName,
      subtitle:
        newRecord.regMode === 'LISTENER'
          ? 'Seminar Attendee / Listener Pass'
          : 'Paper Presenter Registration',
      date: new Date().toLocaleString()
    });

    showToast(
      lang === 'ml'
        ? `രജിസ്ട്രേഷൻ വിജയകരം! ID: ${regId}`
        : `Registration Successful! ID: ${regId}`
    );
    setActiveView('participant');
    return newRecord;
  };

  // Every presenter can select any preferred topic (even if other presenters already selected or got approved for it)
  const handleSelectTopic = async (topic) => {
    if (!currentParticipant) {
      setLoginModalOpen(true);
      return;
    }
    if (topicStage.code !== 'OPEN') {
      showToast(
        lang === 'ml'
          ? 'വിഷയം തിരഞ്ഞെടുക്കൽ ഇപ്പോൾ ലഭ്യമല്ല.'
          : 'Topic selection is currently closed.',
        'error'
      );
      return;
    }

    const existingActive = topicSelections.find(
      (s) =>
        s.regId === currentParticipant.regId &&
        (!s.participantEmail ||
          s.participantEmail.toLowerCase() === currentParticipant.email.toLowerCase()) &&
        s.status !== 'Rejected'
    );
    if (existingActive) {
      showToast(
        lang === 'ml'
          ? 'നിങ്ങൾ ഇതിനകം ഒരു വിഷയം തിരഞ്ഞെടുത്തിട്ടുണ്ട്.'
          : 'You have already selected a topic.',
        'error'
      );
      return;
    }

    const selectionId = getNextUniqueId(
      `ALM-TOP-${settings.eventYear}-`,
      topicSelections.map((s) => s.selectionId)
    );
    const selRecord = {
      selectionId,
      regId: currentParticipant.regId,
      participantName: currentParticipant.fullName,
      participantEmail: currentParticipant.email.toLowerCase(),
      topicId: topic.id,
      topicCode: topic.code,
      topicTitleEn: topic.titleEn,
      topicTitleMl: topic.titleMl,
      status: 'Pending Approval',
      adminNote: '',
      selectedAt: new Date().toISOString()
    };

    setTopicSelections((prev) => [selRecord, ...prev]);
    await syncDoc('topicSelections', selectionId, selRecord);

    showToast(
      lang === 'ml'
        ? 'വിഷയം തിരഞ്ഞെടുത്തു! അഡ്മിൻ അംഗീകാരത്തിനായി സമർപ്പിച്ചിരിക്കുന്നു.'
        : 'Topic selected & submitted for Admin approval!'
    );
  };

  // Allows a presenter to release/change their selected topic ONLY while Pending Approval (never after Admin approves)
  const handleReleaseOrChangeTopic = async (selection) => {
    if (!currentParticipant || !selection) return;
    if (selection.status === 'Approved') {
      showToast(
        lang === 'ml'
          ? 'അഡ്മിൻ അംഗീകരിച്ച ശേഷം വിഷയം മാറ്റാൻ കഴിയില്ല.'
          : 'Topic is permanently pinned after Admin approval and cannot be changed.',
        'error'
      );
      return;
    }
    const hasSubmittedAbs = abstracts.some((a) => a.regId === currentParticipant.regId);
    if (hasSubmittedAbs) {
      showToast(
        lang === 'ml'
          ? 'അബ്സ്ട്രാക്ട് സമർപ്പിച്ച ശേഷം വിഷയം മാറ്റാൻ കഴിയില്ല.'
          : 'Cannot change topic after submitting an abstract. Contact Admin if needed.',
        'error'
      );
      return;
    }

    setTopicSelections((prev) =>
      prev.filter((item) => item.selectionId !== selection.selectionId)
    );
    await removeDoc('topicSelections', selection.selectionId);

    showToast(
      lang === 'ml'
        ? 'പഴയ വിഷയം ഒഴിവാക്കി! ഇപ്പോൾ പുതിയ വിഷയം തിരഞ്ഞെടുക്കാം.'
        : 'Previous topic released! You can now select and confirm a new topic.'
    );
  };

  const handleSubmitAbstract = async (absForm) => {
    if (!currentParticipant) {
      setLoginModalOpen(true);
      return false;
    }

    const mySelection = topicSelections.find(
      (s) =>
        s.regId === currentParticipant.regId &&
        (!s.participantEmail ||
          s.participantEmail.toLowerCase() === currentParticipant.email.toLowerCase()) &&
        s.status === 'Approved'
    );
    if (!mySelection) {
      showToast(
        lang === 'ml'
          ? 'അഡ്മിൻ നിങ്ങളുടെ വിഷയം അംഗീകരിച്ചതിന് ശേഷം മാത്രമേ അബ്സ്ട്രാക്ട് സമർപ്പിക്കാൻ കഴിയൂ.'
          : 'Your selected topic must be approved by the Admin before submitting an abstract.',
        'error'
      );
      return false;
    }

    if (abstractStage.code !== 'OPEN') {
      showToast(
        lang === 'ml'
          ? 'അബ്സ്ട്രാക്ട് സമർപ്പണ തീയതി അവസാനിച്ചു അല്ലെങ്കിൽ തുറന്നിട്ടില്ല.'
          : 'Abstract submission window is currently closed.',
        'error'
      );
      return false;
    }

    const words = countWords(absForm.content);
    if (words < 20) {
      showToast(
        lang === 'ml'
          ? 'ദയവായി കുറഞ്ഞത് 20 വാക്കുകളെങ്കിലും അബ്സ്ട്രാക്ട് ഉള്ളടക്കത്തിൽ നൽകുക.'
          : 'Please enter at least 20 words in your abstract content.',
        'error'
      );
      return false;
    }

    const existingAbs = abstracts.find((a) => a.regId === currentParticipant.regId);
    const abstractId =
      existingAbs?.abstractId ||
      getNextUniqueId(
        `ALM-ABS-${settings.eventYear}-`,
        abstracts.map((a) => a.abstractId)
      );

    const record = {
      abstractId,
      regId: currentParticipant.regId,
      selectionId: mySelection.selectionId,
      topicId: mySelection.topicId,
      topicTitleEn: mySelection.topicTitleEn,
      topicTitleMl: mySelection.topicTitleMl,
      title: absForm.title.trim(),
      mainAuthor: absForm.mainAuthor.trim() || currentParticipant.fullName,
      coAuthors: absForm.coAuthors.trim(),
      institution: absForm.institution.trim() || currentParticipant.institution,
      department: absForm.department.trim() || currentParticipant.department,
      keywords: absForm.keywords.trim(),
      content: absForm.content.trim(),
      email: absForm.email.trim() || currentParticipant.email,
      phone: absForm.phone.trim() || currentParticipant.mobile,
      fileName: absForm.fileName || `${abstractId}_Abstract.txt`,
      fileSizeKB: absForm.fileSizeKB || Math.max(4, Math.round(absForm.content.length / 100)),
      fileDataUrl: absForm.fileDataUrl || '',
      status: existingAbs ? 'Resubmitted' : 'Submitted',
      reviewerFeedback: existingAbs?.reviewerFeedback || '',
      confidentialNote: existingAbs?.confidentialNote || '',
      submittedAt: new Date().toISOString()
    };

    setAbstracts((prev) => {
      const filtered = prev.filter((a) => a.regId !== currentParticipant.regId);
      return [record, ...filtered];
    });
    await syncDoc('abstracts', abstractId, record);

    setReceiptModalData({
      type: 'ABSTRACT',
      id: abstractId,
      name: currentParticipant.fullName,
      subtitle: `${mySelection.topicTitleEn} — "${record.title}"`,
      date: new Date().toLocaleString()
    });

    showToast(
      lang === 'ml'
        ? `അബ്സ്ട്രാക്ട് വിജയകരമായി സമർപ്പിച്ചു! ID: ${abstractId}`
        : `Abstract Submitted Successfully! ID: ${abstractId}`
    );
    return true;
  };

  // Download Abstract File or Formatted Text Sheet
  const handleDownloadAbstractFile = (abs) => {
    if (!abs) return;
    if (abs.fileDataUrl) {
      if (abs.fileDataUrl.startsWith('http://') || abs.fileDataUrl.startsWith('https://')) {
        window.open(abs.fileDataUrl, '_blank', 'noopener,noreferrer');
        showToast(`Opening ${abs.fileName || abs.abstractId} from Cloud Storage...`);
        return;
      }
      const a = document.createElement('a');
      a.href = abs.fileDataUrl;
      a.download = abs.fileName || `${abs.abstractId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`Downloading ${abs.fileName || abs.abstractId}...`);
      return;
    }

    const formattedText = [
      '====================================================================',
      `AL-MULTAQA ${settings.eventYear} — ACADEMIC SEMINAR ABSTRACT SUBMISSION`,
      '====================================================================',
      `Abstract ID    : ${abs.abstractId}`,
      `Registration ID: ${abs.regId}`,
      `Track / Topic  : ${abs.topicTitleEn}`,
      `Paper Title    : ${abs.title}`,
      `Main Author    : ${abs.mainAuthor}`,
      `Co-Authors     : ${abs.coAuthors || 'None'}`,
      `Institution    : ${abs.institution}`,
      `Department     : ${abs.department}`,
      `Keywords       : ${abs.keywords}`,
      `Status         : ${abs.status}`,
      `Submitted At   : ${abs.submittedAt}`,
      '--------------------------------------------------------------------',
      'ABSTRACT CONTENT:',
      '--------------------------------------------------------------------',
      abs.content,
      '===================================================================='
    ].join('\n');

    const blob = new Blob([formattedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${abs.abstractId}_${(abs.mainAuthor || 'Author').replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Downloaded abstract sheet (${abs.abstractId})`);
  };

  // Maintenance / Auto-Close Gate when Website Closed OR Seat Capacity Full
  const isAutoClosedBySeats = Boolean(settings.autoCloseOnSeatFull) && isSeatCapacityFull;
  const showMaintenanceScreen =
    (!settings.websiteOpen || isAutoClosedBySeats) && activeView !== 'admin';

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#080A09] text-[#F5F5F0] selection:bg-[#00A85A] selection:text-white overflow-x-hidden"
    >
      {/* Google Fonts & Custom CSS */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Anek+Malayalam:wght@500;600;700;800&family=Inter:wght@400;500;600;700;800&family=Noto+Sans+Malayalam:wght@400;500;600;700&display=swap');
        html, body {
          font-family: 'Inter', 'Noto Sans Malayalam', sans-serif;
          background-color: #080A09;
          color: #F5F5F0;
          max-width: 100vw;
          overflow-x: hidden;
        }
        .font-heading-ml {
          font-family: 'Anek Malayalam', 'Inter', sans-serif;
        }
        .font-arabic {
          font-family: 'Amiri', serif;
        }
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        @media (max-width: 640px) {
          input, select, textarea {
            font-size: 16px !important;
          }
        }
        @keyframes spinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes spinReverseSlow {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes floatParticle {
          0%, 100% { transform: translateY(0px) translateX(0px); opacity: 0.35; }
          50% { transform: translateY(-22px) translateX(10px); opacity: 0.9; }
        }
        @keyframes shimmerSweep {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(220%); }
        }
        .animate-spin-slow { animation: spinSlow 46s linear infinite; }
        .animate-spin-reverse-slow { animation: spinReverseSlow 62s linear infinite; }
        .animate-float { animation: floatParticle 6s ease-in-out infinite; }
        .btn-beam::after {
          content: '';
          position: absolute;
          top: 0; left: 0; width: 45%; height: 100%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.32), transparent);
          transform: translateX(-120%);
        }
        .btn-beam:hover::after {
          animation: shimmerSweep 0.85s ease forwards;
        }
        .islamic-pattern-bg {
          background-image: radial-gradient(circle at 25% 25%, rgba(0, 168, 90, 0.08) 2px, transparent 2px),
                            radial-gradient(circle at 75% 75%, rgba(231, 229, 44, 0.06) 2px, transparent 2px);
          background-size: 44px 44px;
        }
      `}</style>

      <TopScrollProgressBar />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[90] max-w-md animate-bounce">
          <div
            className={`px-5 py-3.5 rounded-2xl border shadow-2xl flex items-center gap-3 text-sm font-semibold ${
              toast.type === 'error'
                ? 'bg-[#1a0d0d] border-red-500/60 text-red-200'
                : 'bg-[#0b1912] border-[#00A85A] text-[#F5F5F0]'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#00A85A] shrink-0" />
            )}
            <span>{toast.msg}</span>
          </div>
        </div>
      )}

      {/* ====================================================================
          TOP NAVIGATION BAR
      ==================================================================== */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled || activeView !== 'home'
            ? 'bg-[#080A09]/95 backdrop-blur-xl border-b border-[#26342C] py-2.5 sm:py-3 shadow-2xl'
            : 'bg-gradient-to-b from-[#080A09]/90 to-transparent py-3 sm:py-4'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-2">
          {/* Brand Logo & Name */}
          <button
            onClick={() => setActiveView('home')}
            className="flex items-center gap-2 sm:gap-3 text-left group min-w-0"
          >
            <BrandLogo customLogoUrl={settings.customLogoUrl} size={38} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 truncate">
                <span className="font-heading-ml text-sm sm:text-lg font-extrabold tracking-wide text-[#F5F5F0] group-hover:text-[#E7E52C] transition-colors truncate">
                  {settings.titleEn}
                </span>
                <span className="font-arabic text-sm sm:text-lg text-[#E7E52C] shrink-0">
                  {settings.titleAr}
                </span>
              </div>
              <div className="text-[10px] sm:text-[11px] font-semibold tracking-wider sm:tracking-widest text-[#00A85A] uppercase truncate">
                {lang === 'ml'
                  ? settings.subtitleMl
                  : lang === 'ar'
                  ? settings.subtitleAr
                  : settings.subtitleEn}{' '}
                • {settings.eventYear}
              </div>
            </div>
          </button>

          {/* Desktop Links */}
          <nav className="hidden lg:flex items-center gap-6 text-xs font-semibold text-[#A7ADA8]">
            {settings.navHomeVisible !== false && (
              <button
                onClick={() => setActiveView('home')}
                className={`hover:text-[#E7E52C] transition-colors ${
                  activeView === 'home' ? 'text-[#E7E52C]' : ''
                }`}
              >
                {lang === 'ml' ? 'ഹോം' : lang === 'ar' ? 'الرئيسية' : 'Home'}
              </button>
            )}
            {settings.navAboutVisible !== false && (
              <a
                href="#about"
                onClick={() => setActiveView('home')}
                className="hover:text-[#E7E52C] transition-colors"
              >
                {lang === 'ml' ? 'സെമിനാറിനെക്കുറിച്ച്' : lang === 'ar' ? 'عن الندوة' : 'About'}
              </a>
            )}
            {settings.navTopicsVisible !== false && (
              <a
                href="#topics"
                onClick={() => setActiveView('home')}
                className="hover:text-[#E7E52C] transition-colors"
              >
                {lang === 'ml' ? 'വിഷയങ്ങൾ' : lang === 'ar' ? 'المحاور' : 'Topics'}
              </a>
            )}
            {settings.navDatesVisible !== false && (
              <a
                href="#dates"
                onClick={() => setActiveView('home')}
                className="hover:text-[#E7E52C] transition-colors"
              >
                {lang === 'ml' ? 'പ്രധാന തീയതികൾ' : lang === 'ar' ? 'المواعيد' : 'Dates'}
              </a>
            )}
            {settings.navRegisterVisible !== false && (
              <a
                href="#register"
                onClick={() => setActiveView('home')}
                className="hover:text-[#E7E52C] transition-colors"
              >
                {lang === 'ml' ? 'രജിസ്ട്രേഷൻ' : lang === 'ar' ? 'التسجيل' : 'Register'}
              </a>
            )}
            {settings.navVerifyCertVisible !== false && (
              <button
                onClick={() => setCertVerifyModalOpen(true)}
                className="hover:text-[#00A85A] transition-colors flex items-center gap-1"
              >
                <Award className="w-3.5 h-3.5 text-[#E7E52C]" />
                <span>{lang === 'ml' ? 'സർട്ടിഫിക്കറ്റ്' : lang === 'ar' ? 'الشهادات' : 'Verify Cert'}</span>
              </button>
            )}
          </nav>

          {/* Right Controls: Language Switcher, Logged-in Participant Name, Admin */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {settings.navLangVisible !== false && (
              <div className="flex items-center rounded-xl bg-[#101512] border border-[#26342C] p-0.5 text-[10px] sm:text-[11px] font-bold">
                <button
                  onClick={() => setLang('en')}
                  className={`px-1.5 sm:px-2 py-1 rounded-lg transition-all ${
                    lang === 'en' ? 'bg-[#00A85A] text-[#080A09]' : 'text-[#A7ADA8] hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  onClick={() => setLang('ml')}
                  className={`px-1.5 sm:px-2 py-1 rounded-lg transition-all ${
                    lang === 'ml' ? 'bg-[#00A85A] text-[#080A09]' : 'text-[#A7ADA8] hover:text-white'
                  }`}
                >
                  മലയാളം
                </button>
                <button
                  onClick={() => setLang('ar')}
                  className={`px-1.5 sm:px-2 py-1 rounded-lg transition-all font-arabic ${
                    lang === 'ar' ? 'bg-[#00A85A] text-[#080A09]' : 'text-[#A7ADA8] hover:text-white'
                  }`}
                >
                  عربي
                </button>
              </div>
            )}

            {/* Participant Portal / Login Button */}
            {currentParticipant ? (
              <button
                onClick={() => setActiveView('participant')}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#078A3D]/25 border border-[#00A85A] text-xs font-bold text-[#E7E52C] flex items-center gap-1.5 hover:bg-[#078A3D]/40 transition-all max-w-[140px] sm:max-w-[200px]"
              >
                {currentParticipant.photoUrl ? (
                  <img
                    src={currentParticipant.photoUrl}
                    alt={currentParticipant.fullName}
                    className="w-5 h-5 rounded-full object-cover border border-[#E7E52C]/60 shrink-0"
                  />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 text-[#00A85A] shrink-0" />
                )}
                <span className="truncate">{currentParticipant.fullName}</span>
              </button>
            ) : (
              <button
                onClick={() => setLoginModalOpen(true)}
                className="px-2.5 sm:px-3 py-2 rounded-xl bg-[#101512] border border-[#26342C] hover:border-[#00A85A] text-xs font-bold text-[#F5F5F0] flex items-center gap-1.5 transition-all"
              >
                <LogIn className="w-3.5 h-3.5 text-[#00A85A]" />
                <span className="hidden sm:inline">
                  {lang === 'ml' ? 'ലോഗിൻ' : lang === 'ar' ? 'دخول' : 'Login'}
                </span>
              </button>
            )}

            {/* Admin Login Button */}
            {(settings.navAdminVisible !== false || isAdminAuthenticated) && (
              <button
                onClick={() => {
                  if (isAdminAuthenticated) setActiveView('admin');
                  else setAdminLoginModalOpen(true);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all ${
                  activeView === 'admin'
                    ? 'bg-[#E7E52C] text-[#080A09]'
                    : 'bg-[#101512] border border-[#E7E52C]/40 text-[#E7E52C] hover:bg-[#E7E52C]/15'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Admin</span>
              </button>
            )}

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl bg-[#101512] border border-[#26342C] text-[#F5F5F0]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#101512] border-b border-[#26342C] px-4 py-4 space-y-2 text-sm font-semibold">
            {settings.navHomeVisible !== false && (
              <button
                onClick={() => {
                  setActiveView('home');
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left py-2 text-[#E7E52C]"
              >
                Home
              </button>
            )}
            {settings.navAboutVisible !== false && (
              <a
                href="#about"
                onClick={() => {
                  setActiveView('home');
                  setMobileMenuOpen(false);
                }}
                className="block py-2 text-[#A7ADA8]"
              >
                About
              </a>
            )}
            {settings.navTopicsVisible !== false && (
              <a
                href="#topics"
                onClick={() => {
                  setActiveView('home');
                  setMobileMenuOpen(false);
                }}
                className="block py-2 text-[#A7ADA8]"
              >
                Seminar Topics
              </a>
            )}
            {settings.navDatesVisible !== false && (
              <a
                href="#dates"
                onClick={() => {
                  setActiveView('home');
                  setMobileMenuOpen(false);
                }}
                className="block py-2 text-[#A7ADA8]"
              >
                Important Dates
              </a>
            )}
            {settings.navRegisterVisible !== false && (
              <a
                href="#register"
                onClick={() => {
                  setActiveView('home');
                  setMobileMenuOpen(false);
                }}
                className="block py-2 text-[#A7ADA8]"
              >
                Online Registration
              </a>
            )}
            {settings.navVerifyCertVisible !== false && (
              <button
                onClick={() => {
                  setCertVerifyModalOpen(true);
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left py-2 text-[#00A85A]"
              >
                Verify Certificate
              </button>
            )}
            {(settings.navAdminVisible !== false || isAdminAuthenticated) && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (isAdminAuthenticated) setActiveView('admin');
                  else setAdminLoginModalOpen(true);
                }}
                className="block w-full text-left py-2 text-[#E7E52C]"
              >
                Admin Login
              </button>
            )}
          </div>
        )}
      </header>

      {/* ====================================================================
          MAINTENANCE SCREEN (WHEN WEBSITE CLOSED BY ADMIN)
      ==================================================================== */}
      {showMaintenanceScreen ? (
        <main className="min-h-screen flex items-center justify-center px-4 pt-24 pb-12 islamic-pattern-bg">
          <div className="max-w-lg w-full p-8 rounded-3xl bg-[#101512] border border-[#26342C] text-center space-y-4 shadow-2xl">
            <div className="flex justify-center">
              <BrandLogo customLogoUrl={settings.customLogoUrl} size={64} />
            </div>
            <div className="font-arabic text-3xl text-[#E7E52C]">{settings.titleAr}</div>
            <h1 className="font-heading-ml text-2xl font-extrabold">{settings.titleEn}</h1>
            {isAutoClosedBySeats && (
              <div className="inline-block px-4 py-1.5 rounded-full bg-red-500/15 border border-red-500/40 text-xs font-extrabold text-red-300">
                Seat Capacity Full ({seatsFilled} / {totalSeats} Seats Filled) — Portal Closed
              </div>
            )}
            <p className="text-sm text-[#A7ADA8] leading-relaxed">
              {lang === 'ml'
                ? settings.maintenanceMessageMl
                : lang === 'ar'
                ? settings.maintenanceMessageAr
                : settings.maintenanceMessageEn}
            </p>
            <button
              onClick={() => setAdminLoginModalOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-[#E7E52C] text-[#080A09] text-xs font-extrabold"
            >
              Authorized Admin Access
            </button>
          </div>
        </main>
      ) : activeView === 'participant' && currentParticipant ? (
        <ParticipantDashboard
          lang={lang}
          settings={settings}
          participant={currentParticipant}
          topics={topics}
          topicSelections={topicSelections}
          abstracts={abstracts}
          certificates={certificates}
          notifications={notifications}
          topicStage={topicStage}
          abstractStage={abstractStage}
          onBackHome={() => setActiveView('home')}
          onLogout={() => {
            setCurrentParticipant(null);
            setActiveView('home');
          }}
          onSelectTopic={handleSelectTopic}
          onReleaseTopic={handleReleaseOrChangeTopic}
          onSubmitAbstract={handleSubmitAbstract}
          onDownloadAbstract={handleDownloadAbstractFile}
          onUpgradeToPresenter={async () => {
            const updated = { ...currentParticipant, regMode: 'PRESENTER' };
            setCurrentParticipant(updated);
            setParticipants((prev) =>
              prev.map((p) => (p.regId === updated.regId ? updated : p))
            );
            await syncDoc('registrations', updated.regId, updated);
            showToast('Upgraded to Paper Presenter! You can now select a topic.');
          }}
        />
      ) : activeView === 'admin' && isAdminAuthenticated ? (
        <AdminControlCenter
          lang={lang}
          settings={settings}
          setSettings={async (newSettings) => {
            setSettings(newSettings);
            await syncDoc('settings', 'main', newSettings);
          }}
          topics={topics}
          setTopics={setTopics}
          speakers={speakers}
          setSpeakers={setSpeakers}
          programme={programme}
          setProgramme={setProgramme}
          announcements={announcements}
          setAnnouncements={setAnnouncements}
          faqs={faqs}
          setFaqs={setFaqs}
          participants={participants}
          setParticipants={setParticipants}
          topicSelections={topicSelections}
          setTopicSelections={setTopicSelections}
          abstracts={abstracts}
          setAbstracts={setAbstracts}
          certificates={certificates}
          setCertificates={setCertificates}
          notifications={notifications}
          setNotifications={setNotifications}
          syncDoc={syncDoc}
          removeDoc={removeDoc}
          showToast={showToast}
          onDownloadAbstract={handleDownloadAbstractFile}
          onExitAdmin={() => setActiveView('home')}
          onLogoutAdmin={() => {
            setIsAdminAuthenticated(false);
            setActiveView('home');
            showToast('Admin logged out successfully');
          }}
        />
      ) : (
        <PublicSeminarPortal
          lang={lang}
          settings={settings}
          topics={topics}
          topicCounts={topicCounts}
          topicSelections={topicSelections}
          participants={participants}
          abstracts={abstracts}
          speakers={speakers}
          programme={programme}
          announcements={announcements}
          faqs={faqs}
          regStage={regStage}
          topicStage={topicStage}
          abstractStage={abstractStage}
          seatsFilled={participants.length}
          totalSeats={Number(settings.totalSeatCapacity) || 0}
          currentParticipant={currentParticipant}
          onRegister={handleRegisterParticipant}
          onSelectTopic={handleSelectTopic}
          onOpenParticipantDashboard={() => setActiveView('participant')}
          onOpenLogin={() => setLoginModalOpen(true)}
        />
      )}

      {/* ====================================================================
          FOOTER
      ==================================================================== */}
      <footer className="border-t border-[#26342C] bg-[#060807] py-12 px-4 sm:px-6 mt-16">
        <div className="max-w-7xl mx-auto grid md:grid-cols-3 gap-8 items-start">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <BrandLogo customLogoUrl={settings.customLogoUrl} size={40} />
              <div>
                <div className="font-heading-ml font-extrabold text-base text-[#F5F5F0]">
                  {settings.titleEn} • <span className="font-arabic text-[#E7E52C]">{settings.titleAr}</span>
                </div>
                <div className="text-xs text-[#00A85A] font-semibold">
                  {settings.subtitleEn} {settings.eventYear}
                </div>
              </div>
            </div>
            <p className="text-xs text-[#A7ADA8] leading-relaxed">
              {lang === 'ml'
                ? settings.footerDescriptionMl || settings.themeMl
                : lang === 'ar'
                ? settings.themeAr
                : settings.footerDescriptionEn || settings.themeEn}
            </p>
            <div className="text-[11px] font-bold tracking-wider text-[#E7E52C] uppercase">
              {lang === 'ml'
                ? settings.organizerInstitutionMl
                : settings.organizerInstitutionEn}
            </div>
          </div>

          <div className="space-y-2 text-xs text-[#A7ADA8]">
            <div className="font-bold text-[#F5F5F0] uppercase tracking-wider mb-2">
              Venue & Contact
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#00A85A] shrink-0" />
              <span>{settings.venueEn}</span>
            </div>
            {settings.contactAddress && (
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#00A85A] shrink-0" />
                <span>{settings.contactAddress}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#00A85A] shrink-0" />
              <span>{settings.contactEmail}</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#00A85A] shrink-0" />
              <span>{settings.contactPhone || '+91 98470 12345'}</span>
            </div>
          </div>

          <div className="space-y-2 text-xs text-[#A7ADA8] md:text-right">
            <div className="font-bold text-[#F5F5F0] uppercase tracking-wider mb-2">
              Quick Portals
            </div>
            <div className="flex flex-wrap md:justify-end gap-2">
              <button
                onClick={() => setLoginModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-[#101512] border border-[#26342C] hover:border-[#00A85A] text-[#F5F5F0] font-semibold"
              >
                Participant Login
              </button>
              <button
                onClick={() => setCertVerifyModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-[#101512] border border-[#26342C] hover:border-[#E7E52C] text-[#E7E52C] font-semibold"
              >
                Verify Certificate
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                if (isAdminAuthenticated) setActiveView('admin');
                else setAdminLoginModalOpen(true);
              }}
              className="pt-3 block md:ml-auto text-left md:text-right text-[11px] text-[#A7ADA8]/70 hover:text-[#E7E52C] transition-colors cursor-pointer"
            >
              {settings.footerCopyright ||
                `© ${settings.eventYear} ${settings.titleEn} • Kammusoofi Memorial Islamic Complex Theyyottuchira. All Rights Reserved.`}
            </button>
          </div>
        </div>
      </footer>

      {/* ====================================================================
          PARTICIPANT LOGIN MODAL
      ==================================================================== */}
      {loginModalOpen && (
        <ParticipantLoginModal
          participants={participants}
          onClose={() => setLoginModalOpen(false)}
          onSuccess={(p) => {
            setCurrentParticipant(p);
            setLoginModalOpen(false);
            setActiveView('participant');
            showToast(`Welcome back, ${p.fullName}!`);
          }}
        />
      )}

      {/* ====================================================================
          ADMIN LOGIN MODAL
      ==================================================================== */}
      {adminLoginModalOpen && (
        <AdminLoginModal
          currentPasscode={settings.adminPasscode || 'MULTAQA2027'}
          onClose={() => setAdminLoginModalOpen(false)}
          onSuccess={() => {
            setIsAdminAuthenticated(true);
            setAdminLoginModalOpen(false);
            setActiveView('admin');
            showToast('Admin Control Center Unlocked');
          }}
        />
      )}

      {/* ====================================================================
          CERTIFICATE VERIFICATION MODAL
      ==================================================================== */}
      {certVerifyModalOpen && (
        <CertificateVerifyModal
          certificates={certificates}
          onClose={() => setCertVerifyModalOpen(false)}
        />
      )}

      {/* ====================================================================
          RECEIPT CONFIRMATION MODAL
      ==================================================================== */}
      {receiptModalData && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-[#101512] border-2 border-[#00A85A] text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-[#00A85A]/20 border border-[#00A85A] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8 text-[#00A85A]" />
            </div>
            <div className="text-xs font-bold tracking-widest text-[#E7E52C] uppercase">
              Official Confirmation Receipt
            </div>
            <h3 className="font-heading-ml text-xl font-extrabold text-[#F5F5F0]">
              {receiptModalData.id}
            </h3>
            <div className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] text-xs space-y-1.5">
              <div className="font-bold text-sm text-[#F5F5F0]">{receiptModalData.name}</div>
              <div className="text-[#00A85A]">{receiptModalData.subtitle}</div>
              <div className="text-[#A7ADA8]">{receiptModalData.date}</div>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl bg-[#00A85A] text-[#080A09] text-xs font-extrabold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
              <button
                onClick={() => setReceiptModalData(null)}
                className="px-4 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// PUBLIC SEMINAR PORTAL (HERO WITH 4S POSTER SLIDER + ALL SECTIONS)
// ============================================================================
function PublicSeminarPortal({
  lang,
  settings,
  topics,
  topicCounts,
  topicSelections,
  participants,
  abstracts,
  speakers,
  programme,
  announcements,
  faqs,
  regStage,
  topicStage,
  abstractStage,
  seatsFilled,
  totalSeats,
  currentParticipant,
  onRegister,
  onSelectTopic,
  onOpenParticipantDashboard,
  onOpenLogin
}) {
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, mins: 0, secs: 0 });
  const [posterIdx, setPosterIdx] = useState(0);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [openFaqIdx, setOpenFaqIdx] = useState(0);
  const [submittingReg, setSubmittingReg] = useState(false);

  const [regForm, setRegForm] = useState({
    regMode: 'PRESENTER',
    fullName: '',
    email: '',
    password: '',
    mobile: '',
    whatsapp: '',
    institution: '',
    department: 'Thafseer',
    designation: '',
    photoUrl: '',
    district: 'Malappuram',
    state: 'Kerala',
    country: 'India'
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [selectedTopicDetail, setSelectedTopicDetail] = useState(null);

  // Live Event Countdown
  useEffect(() => {
    const updateTimer = () => {
      const target = new Date(settings.eventDateStr).getTime();
      const diff = Math.max(0, target - Date.now());
      setCountdown({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        mins: Math.floor((diff / 1000 / 60) % 60),
        secs: Math.floor((diff / 1000) % 60)
      });
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [settings.eventDateStr]);

  // Exclusive Admin-Uploaded Posters for the 4-second Hero Slider
  const uploadedPosters = useMemo(() => {
    const list = [];
    if (Array.isArray(settings.heroPosters) && settings.heroPosters.length > 0) {
      settings.heroPosters.forEach((p, idx) => {
        if (p?.url) list.push({ id: p.id || `HP-${idx}`, url: p.url, title: p.title || '' });
      });
    } else if (settings.mainPosterUrl) {
      list.push({ id: 'MAIN-POSTER', url: settings.mainPosterUrl, title: settings.titleEn });
    }
    return list;
  }, [settings.heroPosters, settings.mainPosterUrl, settings.titleEn]);

  // Auto-slide every 4 seconds
  useEffect(() => {
    if (uploadedPosters.length <= 1) {
      setPosterIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setPosterIdx((prev) => (prev + 1) % uploadedPosters.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [uploadedPosters.length]);

  const submitRegistrationForm = async (e) => {
    e.preventDefault();
    if (submittingReg) return;
    setSubmittingReg(true);
    try {
      await onRegister(regForm);
    } finally {
      setSubmittingReg(false);
    }
  };

  return (
    <div>
      {/* ====================================================================
          1. CINEMATIC HERO SECTION WITH MANDALAS, PARTICLES & 4S POSTER SLIDER
      ==================================================================== */}
      <section className="relative min-h-screen flex items-center pt-24 sm:pt-28 pb-14 sm:pb-20 px-4 sm:px-6 overflow-hidden islamic-pattern-bg">
        <HeroInteractiveDotsCanvas />

        <div className="absolute -top-32 -left-32 w-[320px] sm:w-[480px] h-[320px] sm:h-[480px] rounded-full bg-[#078A3D]/25 blur-[130px] pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-[300px] sm:w-[440px] h-[300px] sm:h-[440px] rounded-full bg-[#E7E52C]/12 blur-[140px] pointer-events-none" />

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-25">
          <svg viewBox="0 0 600 600" className="w-[340px] sm:w-[620px] h-[340px] sm:h-[620px] animate-spin-slow">
            <polygon
              points="300,30 375,125 490,110 475,225 570,300 475,375 490,490 375,475 300,570 225,475 110,490 125,375 30,300 125,225 110,110 225,125"
              fill="none"
              stroke="#00A85A"
              strokeWidth="1.2"
            />
            <circle cx="300" cy="300" r="220" fill="none" stroke="#E7E52C" strokeDasharray="6 8" strokeWidth="1" />
          </svg>
          <svg viewBox="0 0 600 600" className="absolute w-[250px] sm:w-[440px] h-[250px] sm:h-[440px] animate-spin-reverse-slow">
            <rect x="140" y="140" width="320" height="320" fill="none" stroke="#C8B85B" strokeWidth="1" />
            <rect
              x="140"
              y="140"
              width="320"
              height="320"
              transform="rotate(45 300 300)"
              fill="none"
              stroke="#00A85A"
              strokeWidth="1"
            />
          </svg>
        </div>

        <div className="relative z-10 max-w-7xl mx-auto w-full grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5 sm:space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center px-3 sm:px-4 py-1.5 rounded-full bg-[#101512]/90 border border-[#00A85A]/50 text-[10px] sm:text-xs font-bold text-[#E7E52C] shadow-lg max-w-full">
                <span className="leading-snug">
                  {lang === 'ml'
                    ? 'അന്താരാഷ്ട്ര അക്കാദമിക് സെമിനാർ & പ്രബന്ധ അവതരണം'
                    : lang === 'ar'
                    ? 'ندوة أكاديمية وعرض أوراق بحثية'
                    : 'ACADEMIC SEMINAR & RESEARCH PAPER PRESENTATION'}
                </span>
              </div>

              <div className="pt-1">
                <span className="inline-block text-[11px] sm:text-sm font-extrabold tracking-[0.1em] sm:tracking-[0.14em] text-[#00A85A] uppercase leading-snug">
                  {lang === 'ml'
                    ? settings.organizerInstitutionMl ||
                      'കമ്മുസൂഫി മെമ്മോറിയൽ ഇസ്‌ലാമിക് കോംപ്ലക്സ് തെയ്യോട്ടുചിറ'
                    : lang === 'ar'
                    ? settings.organizerInstitutionAr ||
                      'مجمع كموصوفي التذكاري الإسلامي ثيوتوتشيرا'
                    : settings.organizerInstitutionEn ||
                      'KAMMUSOOFI MEMORIAL ISLAMIC COMPLEX THEYYOTTUCHIRA'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 sm:space-y-2">
              <div className="font-arabic text-3xl sm:text-6xl font-bold text-[#E7E52C] drop-shadow-[0_0_24px_rgba(231,229,44,0.35)]">
                {settings.titleAr}
              </div>
              <h1 className="font-heading-ml text-3xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-[#F5F5F0] leading-[1.1]">
                {settings.titleEn}{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00A85A] to-[#E7E52C]">
                  {settings.eventYear}
                </span>
              </h1>
            </div>

            <p className="text-sm sm:text-xl text-[#A7ADA8] font-medium max-w-2xl leading-relaxed">
              {lang === 'ml'
                ? settings.themeMl
                : lang === 'ar'
                ? settings.themeAr
                : settings.themeEn}
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 sm:gap-3 text-xs sm:text-sm font-semibold">
              <div className="px-3.5 sm:px-4 py-2.5 rounded-2xl bg-[#101512]/90 border border-[#26342C] flex items-center gap-2 text-[#F5F5F0]">
                <Calendar className="w-4 h-4 text-[#E7E52C] shrink-0" />
                <span>
                  {lang === 'ml'
                    ? settings.eventDateDisplayMl
                    : lang === 'ar'
                    ? settings.eventDateDisplayAr
                    : settings.eventDateDisplayEn}
                </span>
              </div>
              <div className="px-3.5 sm:px-4 py-2.5 rounded-2xl bg-[#101512]/90 border border-[#26342C] flex items-center gap-2 text-[#F5F5F0]">
                <MapPin className="w-4 h-4 text-[#00A85A] shrink-0" />
                <span>
                  {lang === 'ml'
                    ? settings.venueMl
                    : lang === 'ar'
                    ? settings.venueAr
                    : settings.venueEn}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:gap-4 max-w-md pt-1">
              {[
                { val: countdown.days, label: lang === 'ml' ? 'ദിവസം' : lang === 'ar' ? 'يوم' : 'DAYS' },
                { val: countdown.hours, label: lang === 'ml' ? 'മണിക്കൂർ' : lang === 'ar' ? 'ساعة' : 'HOURS' },
                { val: countdown.mins, label: lang === 'ml' ? 'മിനിറ്റ്' : lang === 'ar' ? 'دقيقة' : 'MINS' },
                { val: countdown.secs, label: lang === 'ml' ? 'സെക്കൻഡ്' : lang === 'ar' ? 'ثانية' : 'SECS' }
              ].map((box, i) => (
                <div
                  key={i}
                  className="p-2.5 sm:p-3 rounded-2xl bg-[#101512]/90 border border-[#26342C] text-center shadow-inner"
                >
                  <div className="font-heading-ml text-lg sm:text-2xl font-extrabold text-[#E7E52C]">
                    {String(box.val).padStart(2, '0')}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-bold tracking-wider text-[#A7ADA8]">{box.label}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              {currentParticipant ? (
                <button
                  onClick={onOpenParticipantDashboard}
                  className="relative overflow-hidden btn-beam justify-center px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#078A3D] to-[#00A85A] text-[#080A09] font-extrabold text-sm flex items-center gap-2 shadow-[0_0_30px_rgba(0,168,90,0.45)] hover:scale-[1.02] transition-transform"
                >
                  <span>
                    {lang === 'ml'
                      ? 'എന്റെ ഡാഷ്ബോർഡ് തുറക്കുക'
                      : lang === 'ar'
                      ? 'افتح لوحة المشارك'
                      : 'Open Participant Dashboard'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <a
                  href="#register"
                  className="relative overflow-hidden btn-beam justify-center px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#078A3D] to-[#00A85A] text-[#080A09] font-extrabold text-sm flex items-center gap-2 shadow-[0_0_30px_rgba(0,168,90,0.45)] hover:scale-[1.02] transition-transform"
                >
                  <span>
                    {lang === 'ml'
                      ? 'ഇപ്പോൾ രജിസ്റ്റർ ചെയ്യുക'
                      : lang === 'ar'
                      ? 'سجل الآن'
                      : 'Register Now'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              )}

              <a
                href="#topics"
                className="text-center px-6 py-3.5 rounded-2xl bg-[#101512] border border-[#E7E52C]/50 text-[#E7E52C] font-bold text-sm hover:bg-[#E7E52C]/10 transition-all"
              >
                {lang === 'ml'
                  ? 'വിഷയങ്ങൾ കാണുക'
                  : lang === 'ar'
                  ? 'استكشف المحاور'
                  : 'Explore Topics'}
              </a>
            </div>
          </div>

          {/* Right Hero Showcase Card */}
          <div className="lg:col-span-5">
            <div
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = (e.clientX - rect.left) / rect.width - 0.5;
                const y = (e.clientY - rect.top) / rect.height - 0.5;
                setTilt({ rx: -y * 7, ry: x * 7 });
              }}
              onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
              style={{
                transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`
              }}
              className="transition-transform duration-200 ease-out rounded-3xl bg-gradient-to-b from-[#101512] via-[#0c1610] to-[#080A09] border border-[#00A85A]/50 p-4 sm:p-5 shadow-[0_25px_70px_rgba(0,0,0,0.85)] space-y-4"
            >
              {uploadedPosters.length > 0 ? (
                <div className="relative rounded-2xl overflow-hidden bg-[#080A09] border border-[#26342C]">
                  <img
                    key={uploadedPosters[posterIdx % uploadedPosters.length]?.id}
                    src={uploadedPosters[posterIdx % uploadedPosters.length]?.url}
                    alt={uploadedPosters[posterIdx % uploadedPosters.length]?.title || 'AL-MULTAQA Poster'}
                    className="w-full h-auto object-contain block transition-all duration-700"
                  />
                </div>
              ) : (
                <div className="p-8 rounded-2xl bg-[#080A09] border border-[#26342C] text-center space-y-4">
                  <div className="flex justify-center">
                    <BrandLogo customLogoUrl={settings.customLogoUrl} size={64} />
                  </div>
                  <div className="font-arabic text-4xl text-[#E7E52C]">{settings.titleAr}</div>
                  <div className="font-heading-ml text-2xl font-extrabold tracking-wide">
                    {settings.titleEn}
                  </div>
                  <div className="text-xs font-bold tracking-[0.22em] text-[#00A85A] uppercase">
                    {settings.subtitleEn} • {settings.eventYear}
                  </div>
                  <div className="h-px bg-gradient-to-r from-transparent via-[#26342C] to-transparent" />
                  <p className="text-xs sm:text-sm text-[#F5F5F0]/90 font-medium">
                    {settings.themeEn}
                  </p>
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#101512] border border-[#26342C] text-xs text-[#E7E52C]">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{settings.eventDateDisplayEn}</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { label: lang === 'ml' ? 'രജിസ്ട്രേഷൻ' : 'Registration', st: regStage },
                  { label: lang === 'ml' ? 'വിഷയങ്ങൾ' : 'Topics', st: topicStage },
                  { label: lang === 'ml' ? 'അബ്സ്ട്രാക്ട്' : 'Abstracts', st: abstractStage }
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-1"
                  >
                    <div className="text-[11px] font-semibold text-[#A7ADA8]">{item.label}</div>
                    <div
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        item.st.code === 'OPEN'
                          ? 'bg-[#078A3D]/25 text-[#00A85A] border border-[#00A85A]/40'
                          : 'bg-red-500/15 text-red-400 border border-red-500/30'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          item.st.code === 'OPEN' ? 'bg-[#00A85A]' : 'bg-red-400'
                        }`}
                      />
                      <span>{lang === 'ml' ? item.st.labelMl : item.st.labelEn}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          2. ABOUT & 3-STEP ACADEMIC WORKFLOW
      ==================================================================== */}
      <section id="about" className="py-20 px-4 sm:px-6 max-w-7xl mx-auto">
        <AnimatedSectionHeader
          eyebrow={
            lang === 'ml'
              ? settings.aboutEyebrowMl || 'സെമിനാർ ആമുഖം'
              : lang === 'ar'
              ? settings.aboutEyebrowAr || 'عن الندوة'
              : settings.aboutEyebrowEn || 'ABOUT THE SEMINAR'
          }
          title={
            lang === 'ml'
              ? settings.aboutTitleMl || 'വൈജ്ഞാനിക ഗവേഷണങ്ങളുടെ സംഗമവേദി'
              : lang === 'ar'
              ? settings.aboutTitleAr || 'منتدى متميز للبحث العلمي والحوار الأكاديمي'
              : settings.aboutTitleEn || 'A Premier Forum for Scholarly Inquiry & Dialogue'
          }
          subtitle={
            lang === 'ml'
              ? settings.aboutSubtitleMl
              : lang === 'ar'
              ? settings.aboutSubtitleAr
              : settings.aboutSubtitleEn
          }
        />

        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              titleEn: 'Dual Registration Mode',
              titleMl: 'രണ്ട് രീതിയിലുള്ള രജിസ്ട്രേഷൻ',
              descEn:
                'Register either as a Paper Presenter or as an Attendee / Listener to receive your unique ID.',
              descMl:
                'പ്രബന്ധ അവതാരകനായോ (Paper Presenter) സെമിനാർ ശ്രോതാവായോ (Listener) രജിസ്റ്റർ ചെയ്യാം.'
            },
            {
              step: '02',
              titleEn: 'Open Topic Selection & Admin Approval',
              titleMl: 'വിഷയം തിരഞ്ഞെടുക്കലും അഡ്മിൻ അംഗീകാരവും',
              descEn:
                'All presenters can freely select and confirm any preferred seminar topic for Admin review.',
              descMl:
                'എല്ലാ അവതാരകർക്കും താല്പര്യമുള്ള ഏതൊരു വിഷയവും തിരഞ്ഞെടുത്ത് അഡ്മിൻ അംഗീകാരത്തിനായി സമർപ്പിക്കാം.'
            },
            {
              step: '03',
              titleEn: 'Abstract Submission & Official Certification',
              titleMl: 'അബ്സ്ട്രാക്ട് സമർപ്പണവും സർട്ടിഫിക്കറ്റും',
              descEn:
                'Submit your research abstract within the deadline and access your auto-populated QR Badge & Certificate.',
              descMl:
                'നിശ്ചിത സമയത്തിനുള്ളിൽ അബ്സ്ട്രാക്ട് സമർപ്പിക്കുകയും ക്യു.ആർ ബാഡ്ജും സർട്ടിഫിക്കറ്റും നേടുകയും ചെയ്യുക.'
            }
          ].map((card, i) => (
            <ScrollReveal key={i} delay={i * 120}>
              <div className="h-full p-6 rounded-3xl bg-[#101512] border border-[#26342C] hover:border-[#00A85A]/60 transition-all space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-[#078A3D]/20 border border-[#00A85A]/40 flex items-center justify-center font-heading-ml font-extrabold text-[#E7E52C]">
                  {card.step}
                </div>
                <h3 className="font-heading-ml text-lg font-bold text-[#F5F5F0]">
                  {lang === 'ml' ? card.titleMl : card.titleEn}
                </h3>
                <p className="text-xs sm:text-sm text-[#A7ADA8] leading-relaxed">
                  {lang === 'ml' ? card.descMl : card.descEn}
                </p>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* ====================================================================
          3. IMPORTANT DATES
      ==================================================================== */}
      <section id="dates" className="py-16 px-4 sm:px-6 bg-[#0b0f0d] border-y border-[#26342C]">
        <div className="max-w-7xl mx-auto">
          <AnimatedSectionHeader
            eyebrow="SCHEDULE & DEADLINES"
            title={lang === 'ml' ? 'പ്രധാന തീയതികൾ' : 'Important Dates & Stage Deadlines'}
          />

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                label: lang === 'ml' ? 'രജിസ്ട്രേഷൻ അവസാന തീയതി' : 'Registration Closes',
                date: settings.regEnd?.replace('T', ' • '),
                st: regStage
              },
              {
                label: lang === 'ml' ? 'വിഷയം തിരഞ്ഞെടുക്കൽ' : 'Topic Selection Closes',
                date: settings.topicEnd?.replace('T', ' • '),
                st: topicStage
              },
              {
                label: lang === 'ml' ? 'അബ്സ്ട്രാക്ട് സമർപ്പണം' : 'Abstract Submission Closes',
                date: settings.abstractEnd?.replace('T', ' • '),
                st: abstractStage
              },
              {
                label: lang === 'ml' ? 'സെമിനാർ തീയതി' : 'Main Seminar Day',
                date: settings.eventDateDisplayEn,
                st: { code: 'OPEN', labelEn: 'Confirmed', labelMl: 'നിശ്ചയിച്ചു' }
              }
            ].map((d, i) => (
              <ScrollReveal key={i} delay={i * 100}>
                <div className="p-5 rounded-3xl bg-[#101512] border border-[#26342C] space-y-2">
                  <div className="text-xs font-bold text-[#00A85A]">{d.label}</div>
                  <div className="font-heading-ml text-base font-extrabold text-[#F5F5F0]">
                    {d.date}
                  </div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#080A09] border border-[#26342C] text-[11px] font-semibold text-[#E7E52C]">
                    {lang === 'ml' ? d.st.labelMl : d.st.labelEn}
                  </span>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          4. SEMINAR TOPICS (ALL TOPICS ALWAYS VISIBLE & SELECTABLE — NO LIMIT)
      ==================================================================== */}
      <section id="topics" className="py-20 px-4 sm:px-6 max-w-7xl mx-auto">
        <AnimatedSectionHeader
          eyebrow="RESEARCH TRACKS"
          title={lang === 'ml' ? 'സെമിനാർ വിഷയങ്ങൾ' : 'Seminar Sub-Themes & Research Tracks'}
          subtitle={
            lang === 'ml'
              ? 'നിങ്ങൾക്ക് താല്പര്യമുള്ള ഏതൊരു വിഷയവും തിരഞ്ഞെടുത്ത് പ്രബന്ധം സമർപ്പിക്കാവുന്നതാണ്. എത്ര അവതാരകർക്കും ഒരേ വിഷയത്തിൽ പ്രബന്ധം സമർപ്പിക്കാം.'
              : 'All published topics remain open for every presenter. Multiple presenters may freely select and confirm the same topic.'
          }
        />

        <div className="grid md:grid-cols-2 gap-6">
          {topics
            .filter((tp) => tp.published !== false)
            .map((tp, idx) => {
              const isSelectedByMe = topicSelections.some(
                (s) =>
                  s.regId === currentParticipant?.regId &&
                  s.topicId === tp.id &&
                  s.status !== 'Rejected'
              );
              return (
                <ScrollReveal key={tp.id} delay={idx * 90}>
                  <div className="h-full p-6 rounded-3xl bg-[#101512] border border-[#26342C] hover:border-[#00A85A] transition-all flex flex-col justify-between space-y-5">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-3 py-1 rounded-full bg-[#078A3D]/25 border border-[#00A85A]/40 text-xs font-extrabold text-[#E7E52C]">
                          {tp.code}
                        </span>
                        <span className="text-xs font-semibold text-[#00A85A]">
                          {isSelectedByMe ? 'Selected by You ✓' : 'Open for All Presenters'}
                        </span>
                      </div>
                      <h3 className="font-heading-ml text-lg sm:text-xl font-bold text-[#F5F5F0]">
                        {lang === 'ml'
                          ? tp.titleMl || tp.titleEn
                          : lang === 'ar'
                          ? tp.titleAr || tp.titleEn
                          : tp.titleEn}
                      </h3>
                      {tp.titleMl && lang !== 'ml' && (
                        <div className="text-xs font-semibold text-[#E7E52C]/90">
                          {tp.titleMl}
                        </div>
                      )}
                      <p className="text-xs sm:text-sm text-[#A7ADA8] leading-relaxed whitespace-pre-line">
                        {lang === 'ml'
                          ? tp.descMl || tp.descEn
                          : lang === 'ar'
                          ? tp.descAr || tp.descEn
                          : tp.descEn}
                      </p>
                      {tp.descMl && lang !== 'ml' && (
                        <p className="text-xs text-[#A7ADA8]/90 leading-relaxed whitespace-pre-line pt-1 border-t border-[#26342C]/60">
                          {tp.descMl}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#26342C] flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedTopicDetail(tp)}
                        className="text-xs font-bold text-[#00A85A] hover:text-[#E7E52C] underline underline-offset-4 text-left"
                      >
                        {lang === 'ml'
                          ? 'പൂർണ്ണ വിവരണവും നിർദ്ദേശങ്ങളും കാണുക →'
                          : 'View Full Description & Guidelines →'}
                      </button>
                      {isSelectedByMe ? (
                        <button
                          onClick={onOpenParticipantDashboard}
                          className="px-4 py-2 rounded-xl bg-[#00A85A]/20 border border-[#00A85A] text-[#00A85A] text-xs font-bold shrink-0"
                        >
                          Confirmed ✓
                        </button>
                      ) : (
                        <button
                          onClick={() => setSelectedTopicDetail(tp)}
                          className="px-4 py-2 rounded-xl bg-[#078A3D] hover:bg-[#00A85A] text-white hover:text-[#080A09] text-xs font-bold transition-colors shrink-0"
                        >
                          {lang === 'ml' ? 'തിരഞ്ഞെടുക്കുക' : 'View & Confirm'}
                        </button>
                      )}
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
        </div>

        {/* Topic Full Description & Confirm Modal (Shows EN, ML & AR Full Details) */}
        {selectedTopicDetail && (
          <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-8 rounded-3xl bg-[#101512] border-2 border-[#00A85A] space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-[#078A3D]/25 border border-[#00A85A]/40 text-xs font-extrabold text-[#E7E52C]">
                  {selectedTopicDetail.code}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedTopicDetail(null)}
                  className="text-[#A7ADA8] hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-1">
                <h3 className="font-heading-ml text-xl font-extrabold text-[#F5F5F0]">
                  {selectedTopicDetail.titleEn}
                </h3>
                {selectedTopicDetail.titleMl && (
                  <div className="text-base font-bold text-[#E7E52C]">
                    {selectedTopicDetail.titleMl}
                  </div>
                )}
                {selectedTopicDetail.titleAr && (
                  <div className="font-arabic text-xl text-[#00A85A]">
                    {selectedTopicDetail.titleAr}
                  </div>
                )}
              </div>
              <div className="p-4 sm:p-5 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-3 text-xs sm:text-sm leading-relaxed">
                <div className="font-bold text-[#00A85A] uppercase tracking-wider text-xs">
                  Full Topic Description
                </div>
                {selectedTopicDetail.descEn && (
                  <p className="text-[#F5F5F0] whitespace-pre-line">
                    {selectedTopicDetail.descEn}
                  </p>
                )}
                {selectedTopicDetail.descMl && (
                  <p className="text-[#F5F5F0]/95 whitespace-pre-line pt-2 border-t border-[#26342C]/70">
                    {selectedTopicDetail.descMl}
                  </p>
                )}
                {selectedTopicDetail.descAr && (
                  <p className="font-arabic text-base text-[#E7E52C]/90 whitespace-pre-line pt-2 border-t border-[#26342C]/70">
                    {selectedTopicDetail.descAr}
                  </p>
                )}
                {(selectedTopicDetail.guidelinesEn || selectedTopicDetail.guidelinesMl) && (
                  <div className="pt-3 border-t border-[#26342C] space-y-1.5">
                    <div className="font-bold text-[#E7E52C] uppercase tracking-wider text-xs">
                      Presentation Guidelines
                    </div>
                    {selectedTopicDetail.guidelinesEn && (
                      <p className="text-[#A7ADA8] whitespace-pre-line">
                        {selectedTopicDetail.guidelinesEn}
                      </p>
                    )}
                    {selectedTopicDetail.guidelinesMl && (
                      <p className="text-[#A7ADA8] whitespace-pre-line">
                        {selectedTopicDetail.guidelinesMl}
                      </p>
                    )}
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTopicDetail(null)}
                  className="px-4 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] text-xs font-bold"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tp = selectedTopicDetail;
                    setSelectedTopicDetail(null);
                    onSelectTopic(tp);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#078A3D] to-[#00A85A] text-[#080A09] text-xs font-extrabold shadow-lg"
                >
                  {lang === 'ml' ? 'ഈ വിഷയം സ്ഥിരീകരിക്കുക ✓' : 'Confirm Topic Selection ✓'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ====================================================================
          5. ONLINE REGISTRATION SECTION
      ==================================================================== */}
      <section id="register" className="py-20 px-4 sm:px-6 bg-[#0b0f0d] border-y border-[#26342C]">
        <div className="max-w-4xl mx-auto">
          <AnimatedSectionHeader
            eyebrow="ONLINE REGISTRATION"
            title={
              lang === 'ml'
                ? 'സെമിനാർ രജിസ്ട്രേഷൻ പോർട്ടൽ'
                : 'Participant & Attendee Registration'
            }
            subtitle={
              lang === 'ml'
                ? 'പ്രബന്ധ അവതരണത്തിനോ ശ്രോതാവായി പങ്കെടുക്കുന്നതിനോ താഴെ രജിസ്റ്റർ ചെയ്യുക.'
                : 'Choose whether you are registering to present a research paper or to attend the seminar as a listener.'
            }
          />

          {totalSeats > 0 && (
            <div className="mb-6 p-4 rounded-2xl bg-[#101512] border border-[#26342C] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="font-bold text-[#F5F5F0]">
                Seat Availability:{' '}
                <span className="text-[#00A85A]">
                  {Math.max(0, totalSeats - seatsFilled)} Remaining
                </span>{' '}
                / {totalSeats} Total Seats
              </div>
              <div className="w-full sm:w-48 h-2 rounded-full bg-[#080A09] overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, Math.round((seatsFilled / totalSeats) * 100))}%` }}
                  className="h-full bg-gradient-to-r from-[#078A3D] to-[#E7E52C]"
                />
              </div>
            </div>
          )}

          {regStage.code !== 'OPEN' ? (
            <div className="p-8 rounded-3xl bg-[#101512] border border-red-500/40 text-center space-y-2">
              <Lock className="w-8 h-8 text-red-400 mx-auto" />
              <div className="font-bold text-base text-red-300">
                Registration is Currently Closed
              </div>
            </div>
          ) : (
            <form
              onSubmit={submitRegistrationForm}
              className="p-6 sm:p-8 rounded-3xl bg-[#101512] border border-[#26342C] shadow-2xl space-y-6"
            >
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#E7E52C] uppercase tracking-wider">
                  {lang === 'ml'
                    ? 'രജിസ്ട്രേഷൻ രീതി തിരഞ്ഞെടുക്കുക *'
                    : 'Select Registration Type *'}
                </label>
                <div className="grid sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRegForm({ ...regForm, regMode: 'PRESENTER' })}
                    className={`p-4 rounded-2xl border text-left transition-all ${
                      regForm.regMode === 'PRESENTER'
                        ? 'bg-[#078A3D]/25 border-[#00A85A] shadow-lg'
                        : 'bg-[#080A09] border-[#26342C] hover:border-[#00A85A]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-heading-ml font-extrabold text-sm text-[#F5F5F0]">
                        {lang === 'ml' ? '1. പ്രബന്ധ അവതരണം' : '1. Paper Presentation'}
                      </span>
                      {regForm.regMode === 'PRESENTER' && (
                        <CheckCircle2 className="w-5 h-5 text-[#00A85A]" />
                      )}
                    </div>
                    <p className="text-xs text-[#A7ADA8] mt-1">
                      {lang === 'ml'
                        ? 'വിഷയം തിരഞ്ഞെടുത്ത് അബ്സ്ട്രാക്ട് സമർപ്പിക്കുന്ന ഗവേഷകർക്ക്.'
                        : 'For scholars & students presenting a research paper (includes Topic Selection & Abstract portal).'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRegForm({ ...regForm, regMode: 'LISTENER' })}
                    className={`p-4 rounded-2xl border text-left transition-all ${
                      regForm.regMode === 'LISTENER'
                        ? 'bg-[#E7E52C]/15 border-[#E7E52C] shadow-lg'
                        : 'bg-[#080A09] border-[#26342C] hover:border-[#E7E52C]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-heading-ml font-extrabold text-sm text-[#F5F5F0]">
                        {lang === 'ml' ? '2. സെമിനാർ ശ്രോതാവ് (കേൾക്കാൻ)' : '2. Attendee / Listener Only'}
                      </span>
                      {regForm.regMode === 'LISTENER' && (
                        <CheckCircle2 className="w-5 h-5 text-[#E7E52C]" />
                      )}
                    </div>
                    <p className="text-xs text-[#A7ADA8] mt-1">
                      {lang === 'ml'
                        ? 'സെമിനാർ സെഷനുകൾ കേൾക്കാനും പങ്കെടുക്കാനും മാത്രം ആഗ്രഹിക്കുന്നവർക്ക്.'
                        : 'For delegates attending seminar sessions without submitting a paper (instant QR Delegate Pass).'}
                    </p>
                  </button>
                </div>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl bg-[#101512] border-2 border-[#00A85A]/60 overflow-hidden flex items-center justify-center shrink-0 shadow-lg">
                    {regForm.photoUrl ? (
                      <img
                        src={regForm.photoUrl}
                        alt="Delegate Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Camera className="w-7 h-7 text-[#00A85A]" />
                    )}
                  </div>
                  <div className="flex-1 space-y-1.5 text-center sm:text-left">
                    <div className="font-bold text-[#E7E52C]">
                      {lang === 'ml'
                        ? 'പ്രൊഫൈൽ ഫോട്ടോ അപ്‌ലോഡ് ചെയ്യുക (ഓപ്ഷണൽ)'
                        : 'Upload Delegate Photo (Optional — Displayed on Badge & Presenter Showcase)'}
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingPhoto}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingPhoto(true);
                        try {
                          const compressedUrl = await compressImageToDataUrl(file, 420, 0.82);
                          setRegForm((prev) => ({ ...prev, photoUrl: compressedUrl }));
                        } finally {
                          setUploadingPhoto(false);
                        }
                      }}
                      className="text-xs text-[#A7ADA8] file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#00A85A] file:text-[#080A09] cursor-pointer"
                    />
                    {uploadingPhoto && (
                      <div className="text-[11px] text-[#00A85A] animate-pulse">
                        Optimizing photo...
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">Full Name *</label>
                  <input
                    required
                    value={regForm.fullName}
                    onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                    placeholder="e.g. Muhammed Sinan K.P."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">Email Address *</label>
                  <input
                    required
                    type="email"
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="scholar@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#E7E52C] mb-1">
                    Create Login Password *
                  </label>
                  <input
                    required
                    type="password"
                    minLength={4}
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    placeholder="Set password for dashboard login"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">Mobile Number *</label>
                  <input
                    required
                    value={regForm.mobile}
                    onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })}
                    placeholder="+91 98470 XXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">WhatsApp Number *</label>
                  <input
                    required
                    value={regForm.whatsapp}
                    onChange={(e) => setRegForm({ ...regForm, whatsapp: e.target.value })}
                    placeholder="+91 98470 XXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">
                    Institution / College *
                  </label>
                  <input
                    required
                    value={regForm.institution}
                    onChange={(e) => setRegForm({ ...regForm, institution: e.target.value })}
                    placeholder="College / University Name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">Department *</label>
                  <select
                    required
                    value={regForm.department}
                    onChange={(e) => setRegForm({ ...regForm, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none text-[#F5F5F0]"
                  >
                    <option value="Thafseer">Thafseer</option>
                    <option value="Fiqh">Fiqh</option>
                    <option value="Aqeeda">Aqeeda</option>
                    <option value="Lugha">Lugha</option>
                    <option value="Hadees">Hadees</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">District *</label>
                  <select
                    required
                    value={regForm.district}
                    onChange={(e) => setRegForm({ ...regForm, district: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none text-[#F5F5F0]"
                  >
                    <option value="Thiruvananthapuram">Thiruvananthapuram</option>
                    <option value="Kollam">Kollam</option>
                    <option value="Pathanamthitta">Pathanamthitta</option>
                    <option value="Alappuzha">Alappuzha</option>
                    <option value="Kottayam">Kottayam</option>
                    <option value="Idukki">Idukki</option>
                    <option value="Ernakulam">Ernakulam</option>
                    <option value="Thrissur">Thrissur</option>
                    <option value="Palakkad">Palakkad</option>
                    <option value="Malappuram">Malappuram</option>
                    <option value="Kozhikode">Kozhikode</option>
                    <option value="Wayanad">Wayanad</option>
                    <option value="Kannur">Kannur</option>
                    <option value="Kasaragod">Kasaragod</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="text-xs text-[#00A85A] hover:underline font-semibold"
                >
                  Already registered? Login with Registration ID or Email →
                </button>
                <button
                  type="submit"
                  disabled={submittingReg || uploadingPhoto}
                  className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#078A3D] to-[#00A85A] text-[#080A09] font-extrabold text-sm shadow-xl hover:brightness-110 transition-all disabled:opacity-50"
                >
                  {submittingReg
                    ? 'Processing...'
                    : regForm.regMode === 'LISTENER'
                    ? 'Complete Attendee Registration'
                    : 'Complete Presenter Registration'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* ====================================================================
          6. SPEAKERS, PROGRAMME, ANNOUNCEMENTS & FAQ
      ==================================================================== */}
      <section className="py-20 px-4 sm:px-6 max-w-7xl mx-auto space-y-20">
        {settings.speakersSectionVisible !== false && speakers.length > 0 && (
          <div>
            <AnimatedSectionHeader
              eyebrow="DISTINGUISHED PANEL"
              title={lang === 'ml' ? 'പ്രഭാഷകരും അതിഥികളും' : 'Keynote Speakers & Resource Persons'}
            />
            <div className="grid md:grid-cols-3 gap-6">
              {speakers.map((sp, i) => (
                <ScrollReveal key={sp.id} delay={i * 100}>
                  <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-[#078A3D]/25 border border-[#00A85A]/40 flex items-center justify-center text-[#E7E52C] font-extrabold">
                      {sp.nameEn.slice(0, 2).toUpperCase()}
                    </div>
                    <h3 className="font-heading-ml text-base font-bold text-[#F5F5F0]">
                      {lang === 'ml' ? sp.nameMl : lang === 'ar' ? sp.nameAr : sp.nameEn}
                    </h3>
                    <div className="text-xs font-semibold text-[#00A85A]">
                      {lang === 'ml' ? sp.roleMl : lang === 'ar' ? sp.roleAr : sp.roleEn}
                    </div>
                    <div className="text-xs text-[#A7ADA8]">{sp.inst}</div>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        )}

        {settings.programmeSectionVisible !== false && programme.length > 0 && (
          <div>
            <AnimatedSectionHeader
              eyebrow="EVENT SCHEDULE"
              title={lang === 'ml' ? 'സെമിനാർ കാര്യപരിപാടി' : 'Seminar Programme'}
            />
            <div className="space-y-3 max-w-4xl mx-auto">
              {programme.map((item, i) => (
                <ScrollReveal key={item.id} delay={i * 80}>
                  <div className="p-5 rounded-2xl bg-[#101512] border border-[#26342C] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="text-xs font-mono font-bold text-[#E7E52C]">{item.time}</div>
                      <div className="font-heading-ml font-bold text-sm sm:text-base text-[#F5F5F0]">
                        {lang === 'ml' ? item.titleMl : lang === 'ar' ? item.titleAr : item.titleEn}
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#080A09] border border-[#26342C] text-xs text-[#00A85A] font-semibold shrink-0">
                      {item.venue}
                    </span>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        )}

        {(settings.announcementsSectionVisible !== false || settings.faqsSectionVisible !== false) &&
          (announcements.length > 0 || faqs.length > 0) && (
            <div className="grid lg:grid-cols-2 gap-8">
              {settings.announcementsSectionVisible !== false && announcements.length > 0 && (
                <div className="space-y-4">
                  <h3 className="font-heading-ml text-xl font-extrabold text-[#E7E52C]">
                    {lang === 'ml' ? 'അറിയിപ്പുകൾ' : 'Latest Announcements'}
                  </h3>
                  {announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="p-5 rounded-2xl bg-[#101512] border border-[#26342C] space-y-2"
                    >
                      <div className="text-[11px] font-mono text-[#00A85A]">{ann.date}</div>
                      <div className="font-bold text-sm text-[#F5F5F0]">
                        {lang === 'ml' ? ann.titleMl : lang === 'ar' ? ann.titleAr : ann.titleEn}
                      </div>
                      <p className="text-xs text-[#A7ADA8] leading-relaxed">
                        {lang === 'ml' ? ann.bodyMl : lang === 'ar' ? ann.bodyAr : ann.bodyEn}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {settings.faqsSectionVisible !== false && faqs.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-heading-ml text-xl font-extrabold text-[#E7E52C]">
                    {lang === 'ml' ? 'പതിവ് ചോദ്യങ്ങൾ' : 'Frequently Asked Questions'}
                  </h3>
                  {faqs.map((f, idx) => (
                    <div
                      key={f.id}
                      className="rounded-2xl bg-[#101512] border border-[#26342C] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIdx(openFaqIdx === idx ? -1 : idx)}
                        className="w-full p-4 text-left flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-[#F5F5F0]"
                      >
                        <span>{lang === 'ml' ? f.qMl : lang === 'ar' ? f.qAr : f.qEn}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#00A85A] transition-transform ${
                            openFaqIdx === idx ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {openFaqIdx === idx && (
                        <div className="px-4 pb-4 text-xs text-[#A7ADA8] leading-relaxed border-t border-[#26342C]/60 pt-3">
                          {lang === 'ml' ? f.aMl : lang === 'ar' ? f.aAr : f.aEn}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        {/* ==================================================================
            7. APPROVED PAPER PRESENTERS SHOWCASE
        ================================================================== */}
        {settings.presentersSectionVisible !== false && (() => {
          const showcaseApprovedIds = Array.isArray(settings.showcaseApprovedRegIds)
            ? settings.showcaseApprovedRegIds
            : [];

          const approvedAutoCards = topicSelections
            .filter((s) => s.status === 'Approved')
            .map((sel) => {
              const reg = participants.find((p) => p.regId === sel.regId);
              const abs = abstracts.find(
                (a) => a.regId === sel.regId && a.status === 'Approved'
              );
              if (!abs) return null;
              if (!showcaseApprovedIds.includes(sel.regId)) return null;
              return {
                id: sel.selectionId,
                name: reg?.fullName || sel.participantName,
                institution: reg?.institution || 'Academic Delegate',
                department: reg?.department || '',
                photoUrl: reg?.photoUrl || '',
                topicCode: sel.topicCode || 'TRACK',
                topicTitle:
                  lang === 'ml' && sel.topicTitleMl ? sel.topicTitleMl : sel.topicTitleEn,
                paperTitle: abs.title || ''
              };
            })
            .filter(Boolean);

          const manualCards = Array.isArray(settings.featuredPresenters)
            ? settings.featuredPresenters
                .filter((fp) => fp.visible !== false)
                .map((fp) => ({
                  id: fp.id,
                  name: fp.name,
                  institution: fp.institution,
                  department: fp.department || '',
                  photoUrl: fp.photoUrl || '',
                  topicCode: fp.topicCode || 'PRESENTER',
                  topicTitle: fp.topicTitle,
                  paperTitle: fp.details || ''
                }))
            : [];

          const allPresenterCards = [...manualCards, ...approvedAutoCards];
          if (allPresenterCards.length === 0) return null;

          return (
            <div id="presenters" className="pt-8 border-t border-[#26342C]">
              <AnimatedSectionHeader
                eyebrow={lang === 'ml' ? 'പ്രബന്ധ അവതാരകർ' : 'CONFIRMED PAPER PRESENTERS'}
                title={
                  lang === 'ml'
                    ? 'സെമിനാറിൽ പ്രബന്ധം അവതരിപ്പിക്കുന്ന ഗവേഷകർ'
                    : 'Selected Paper Presenters & Research Topics'
                }
                subtitle={
                  lang === 'ml'
                    ? 'അംഗീകരിക്കപ്പെട്ട പ്രബന്ധ അവതാരകരും അവരുടെ ഗവേഷണ വിഷയങ്ങളും.'
                    : 'Scholars and researchers presenting peer-reviewed papers across the seminar tracks.'
                }
              />

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {allPresenterCards.map((card, i) => (
                  <ScrollReveal key={card.id} delay={i * 90}>
                    <div className="h-full p-6 rounded-3xl bg-[#101512] border border-[#26342C] hover:border-[#00A85A]/60 transition-all flex flex-col justify-between space-y-4">
                      <div className="flex items-center gap-4">
                        {card.photoUrl ? (
                          <img
                            src={card.photoUrl}
                            alt={card.name}
                            className="w-16 h-16 rounded-2xl object-cover border-2 border-[#00A85A]/60 shrink-0 shadow-lg"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#078A3D]/30 to-[#080A09] border border-[#00A85A]/50 flex items-center justify-center font-heading-ml text-lg font-extrabold text-[#E7E52C] shrink-0">
                            {(card.name || 'PR').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#078A3D]/25 border border-[#00A85A]/40 text-[10px] font-extrabold text-[#E7E52C] mb-1">
                            {card.topicCode}
                          </span>
                          <h4 className="font-heading-ml text-base font-extrabold text-[#F5F5F0] truncate">
                            {card.name}
                          </h4>
                          <div className="text-xs text-[#00A85A] font-semibold truncate">
                            {card.institution}
                          </div>
                          {card.department && (
                            <div className="text-[11px] text-[#A7ADA8] truncate">
                              {card.department}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-1.5 text-xs">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#E7E52C]">
                          Research Topic
                        </div>
                        <div className="font-bold text-[#F5F5F0] leading-snug">
                          {card.topicTitle}
                        </div>
                        {card.paperTitle && (
                          <div className="text-[11px] text-[#A7ADA8] pt-1 border-t border-[#26342C]/60">
                            “{card.paperTitle}”
                          </div>
                        )}
                      </div>
                    </div>
                  </ScrollReveal>
                ))}
              </div>
            </div>
          );
        })()}
      </section>
    </div>
  );
}

// ============================================================================
// PARTICIPANT DASHBOARD
// ============================================================================
function ParticipantDashboard({
  lang,
  settings,
  participant,
  topics,
  topicSelections,
  abstracts,
  certificates,
  notifications,
  topicStage,
  abstractStage,
  onBackHome,
  onLogout,
  onSelectTopic,
  onReleaseTopic,
  onSubmitAbstract,
  onDownloadAbstract,
  onUpgradeToPresenter
}) {
  const isListenerOnly = participant?.regMode === 'LISTENER';
  const showBadgeCard = settings.badgeSectionVisible !== false;
  const showCertCard = settings.certificateSectionVisible !== false;
  const showBadgeCertTab = showBadgeCard || showCertCard;

  const [tab, setTab] = useState(
    isListenerOnly && showBadgeCertTab ? 'badge' : 'overview'
  );
  const [submittingAbs, setSubmittingAbs] = useState(false);
  const [inspectTopic, setInspectTopic] = useState(null);
  const [confirmReleaseTopic, setConfirmReleaseTopic] = useState(false);

  const matchesCurrentParticipant = (record) => {
    if (!record || record.regId !== participant.regId) return false;
    if (record.participantEmail && participant.email) {
      return record.participantEmail.toLowerCase() === participant.email.toLowerCase();
    }
    return true;
  };

  const mySelection = topicSelections.find(
    (s) => matchesCurrentParticipant(s) && s.status !== 'Rejected'
  );
  const rejectedSelection = topicSelections.find(
    (s) => matchesCurrentParticipant(s) && s.status === 'Rejected'
  );
  const myAbstract = abstracts.find((a) => a.regId === participant.regId);
  const myCert = certificates.find((c) => c.regId === participant.regId);

  const [absForm, setAbsForm] = useState({
    title: myAbstract?.title || '',
    mainAuthor: myAbstract?.mainAuthor || participant.fullName,
    coAuthors: myAbstract?.coAuthors || '',
    institution: myAbstract?.institution || participant.institution,
    department: myAbstract?.department || participant.department,
    keywords: myAbstract?.keywords || '',
    content: myAbstract?.content || '',
    email: myAbstract?.email || participant.email,
    phone: myAbstract?.phone || participant.mobile,
    fileName: myAbstract?.fileName || '',
    fileSizeKB: myAbstract?.fileSizeKB || 0,
    fileDataUrl: myAbstract?.fileDataUrl || ''
  });
  const [uploadingFile, setUploadingFile] = useState(false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const uploadedUrl = await uploadFileToFirebaseStorage(
        file,
        `abstracts/${participant.regId}`
      );
      setAbsForm((prev) => ({
        ...prev,
        fileName: file.name,
        fileSizeKB: Math.max(1, Math.round(file.size / 1024)),
        fileDataUrl: uploadedUrl
      }));
    } finally {
      setUploadingFile(false);
    }
  };

  const handleAbstractFormSubmit = async (e) => {
    e.preventDefault();
    if (submittingAbs || uploadingFile) return;
    setSubmittingAbs(true);
    try {
      await onSubmitAbstract(absForm);
    } finally {
      setSubmittingAbs(false);
    }
  };

  const isTopicApproved = mySelection?.status === 'Approved';

  return (
    <div className="pt-28 pb-16 px-4 sm:px-6 max-w-6xl mx-auto space-y-6">
      <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {participant.photoUrl && (
            <img
              src={participant.photoUrl}
              alt={participant.fullName}
              className="w-16 h-16 rounded-2xl object-cover border-2 border-[#00A85A] shrink-0"
            />
          )}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-[#078A3D]/25 border border-[#00A85A] font-mono text-xs font-bold text-[#E7E52C]">
                {participant.regId}
              </span>
              <span className="px-3 py-1 rounded-full bg-[#080A09] border border-[#26342C] text-xs font-bold text-[#00A85A]">
                {isListenerOnly ? 'Attendee / Listener' : 'Paper Presenter'}
              </span>
            </div>
            <h1 className="font-heading-ml text-2xl font-extrabold text-[#F5F5F0]">
              {participant.fullName}
            </h1>
            <p className="text-xs text-[#A7ADA8]">
              {participant.institution} • {participant.department}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isListenerOnly && (
            <button
              onClick={onUpgradeToPresenter}
              className="px-4 py-2 rounded-xl bg-[#E7E52C] text-[#080A09] text-xs font-extrabold"
            >
              Upgrade to Paper Presenter
            </button>
          )}
          <button
            onClick={onBackHome}
            className="px-4 py-2 rounded-xl bg-[#080A09] border border-[#26342C] text-xs font-bold"
          >
            Back to Home
          </button>
          <button
            onClick={onLogout}
            className="px-4 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      <div className="flex overflow-x-auto no-scrollbar gap-2 pb-1">
        {[
          { id: 'overview', label: 'Overview & Status', show: true },
          { id: 'topic', label: '1. Topic Selection', show: !isListenerOnly },
          { id: 'abstract', label: '2. Abstract Submission', show: !isListenerOnly },
          { id: 'badge', label: 'Official Badge & Certificate', show: showBadgeCertTab }
        ]
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all ${
                tab === t.id
                  ? 'bg-[#00A85A] text-[#080A09]'
                  : 'bg-[#101512] border border-[#26342C] text-[#A7ADA8] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {tab === 'overview' && (
        <div className="grid md:grid-cols-3 gap-5">
          <div className="p-5 rounded-3xl bg-[#101512] border border-[#26342C] space-y-2">
            <div className="text-xs font-bold text-[#00A85A]">Registration Status</div>
            <div className="text-lg font-extrabold text-[#F5F5F0]">{participant.status}</div>
            <div className="text-xs text-[#A7ADA8]">ID: {participant.regId}</div>
          </div>

          {!isListenerOnly && (
            <>
              <div className="p-5 rounded-3xl bg-[#101512] border border-[#26342C] space-y-2">
                <div className="text-xs font-bold text-[#E7E52C]">Topic Selection Status</div>
                <div className="text-lg font-extrabold text-[#F5F5F0]">
                  {mySelection ? mySelection.status : 'Not Selected Yet'}
                </div>
                <div className="text-xs text-[#A7ADA8]">
                  {mySelection
                    ? mySelection.topicTitleEn
                    : rejectedSelection
                    ? `Previous selection rejected (${rejectedSelection.adminNote || 'Pick another topic'})`
                    : 'Please select and confirm a topic in the Topic Selection tab.'}
                </div>
              </div>

              <div className="p-5 rounded-3xl bg-[#101512] border border-[#26342C] space-y-2">
                <div className="text-xs font-bold text-[#00A85A]">Abstract Submission</div>
                <div
                  className={`text-lg font-extrabold ${
                    myAbstract?.status === 'Approved'
                      ? 'text-[#00A85A]'
                      : myAbstract?.status === 'Rejected'
                      ? 'text-red-400'
                      : myAbstract?.status === 'Revision Required'
                      ? 'text-[#E7E52C]'
                      : 'text-[#F5F5F0]'
                  }`}
                >
                  {myAbstract ? myAbstract.status : isTopicApproved ? 'Ready to Submit' : 'Locked'}
                </div>
                <div className="text-xs text-[#A7ADA8]">
                  {myAbstract
                    ? `${myAbstract.abstractId} — ${myAbstract.title}`
                    : isTopicApproved
                    ? 'Topic approved! Submit your abstract before the deadline.'
                    : 'Unlocks once Admin approves your selected topic.'}
                </div>
                {myAbstract && (
                  <button
                    onClick={() => onDownloadAbstract(myAbstract)}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-[#080A09] border border-[#26342C] text-[11px] font-bold text-[#E7E52C] inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Abstract</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'topic' && !isListenerOnly && (
        <div className="space-y-4">
          {mySelection && (
            <div className="p-5 rounded-2xl bg-[#078A3D]/20 border border-[#00A85A] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#E7E52C]">
                  Confirmed Topic ({mySelection.selectionId}) — Status: {mySelection.status}
                </div>
                <div className="font-bold text-base text-[#F5F5F0]">{mySelection.topicTitleEn}</div>
                {mySelection.adminNote && (
                  <div className="text-xs text-[#A7ADA8] mt-1">Admin Note: {mySelection.adminNote}</div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isTopicApproved && (
                  <button
                    onClick={() => setTab('abstract')}
                    className="px-4 py-2 rounded-xl bg-[#E7E52C] text-[#080A09] text-xs font-extrabold"
                  >
                    Proceed to Abstract Submission →
                  </button>
                )}

                {mySelection.status !== 'Approved' && !myAbstract && (
                  confirmReleaseTopic ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmReleaseTopic(false);
                          onReleaseTopic(mySelection);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold"
                      >
                        Confirm Change Topic
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReleaseTopic(false)}
                        className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C] text-xs font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReleaseTopic(true)}
                      className="px-3.5 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 text-xs font-bold"
                    >
                      Change / Release Topic
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            {topics
              .filter((tp) => tp.published !== false)
              .map((tp) => {
                const isMine =
                  mySelection?.topicId === tp.id && mySelection?.status !== 'Rejected';

                return (
                  <div
                    key={tp.id}
                    onClick={() => setInspectTopic(tp)}
                    className={`cursor-pointer p-5 rounded-3xl bg-[#101512] border transition-all hover:border-[#E7E52C] ${
                      isMine ? 'border-[#00A85A]' : 'border-[#26342C]'
                    } space-y-3`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#E7E52C]">{tp.code}</span>
                      <span className="text-[11px] font-semibold text-[#00A85A]">
                        {isMine ? 'Your Confirmed Topic ✓' : 'Open for All Presenters →'}
                      </span>
                    </div>
                    <h4 className="font-heading-ml text-base font-bold">{tp.titleEn}</h4>
                    {tp.titleMl && (
                      <div className="text-xs font-semibold text-[#E7E52C]/90">{tp.titleMl}</div>
                    )}
                    <p className="text-xs text-[#A7ADA8] whitespace-pre-line">{tp.descEn}</p>
                    {tp.descMl && (
                      <p className="text-xs text-[#A7ADA8]/90 whitespace-pre-line pt-1 border-t border-[#26342C]/50">
                        {tp.descMl}
                      </p>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectTopic(tp);
                        }}
                        className={`px-4 py-2 rounded-xl text-xs font-extrabold ${
                          isMine
                            ? 'bg-[#00A85A] text-[#080A09]'
                            : mySelection
                            ? 'bg-[#080A09] text-[#A7ADA8] opacity-60'
                            : 'bg-[#078A3D] text-white hover:bg-[#00A85A]'
                        }`}
                      >
                        {isMine ? 'Confirmed Topic ✓' : 'Select & Confirm Topic'}
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>

          {inspectTopic && (
            <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 sm:p-8 rounded-3xl bg-[#101512] border-2 border-[#00A85A] space-y-4 shadow-2xl">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full bg-[#078A3D]/25 border border-[#00A85A]/40 text-xs font-extrabold text-[#E7E52C]">
                    {inspectTopic.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectTopic(null)}
                    className="text-[#A7ADA8] hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <h3 className="font-heading-ml text-xl font-extrabold text-[#F5F5F0]">
                  {inspectTopic.titleEn}
                </h3>
                {inspectTopic.titleMl && (
                  <div className="text-sm font-bold text-[#00A85A]">{inspectTopic.titleMl}</div>
                )}
                {inspectTopic.titleAr && (
                  <div className="font-arabic text-lg text-[#E7E52C]">{inspectTopic.titleAr}</div>
                )}
                <div className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-3 text-xs sm:text-sm leading-relaxed">
                  <div className="font-bold text-[#E7E52C] uppercase tracking-wider text-xs">
                    Full Topic Description
                  </div>
                  {inspectTopic.descEn && (
                    <p className="text-[#F5F5F0] whitespace-pre-line">{inspectTopic.descEn}</p>
                  )}
                  {inspectTopic.descMl && (
                    <p className="text-[#F5F5F0]/95 whitespace-pre-line pt-2 border-t border-[#26342C]/60">
                      {inspectTopic.descMl}
                    </p>
                  )}
                  {inspectTopic.descAr && (
                    <p className="font-arabic text-base text-[#E7E52C]/90 whitespace-pre-line pt-2 border-t border-[#26342C]/60">
                      {inspectTopic.descAr}
                    </p>
                  )}
                  {(inspectTopic.guidelinesEn || inspectTopic.guidelinesMl) && (
                    <div className="pt-2 border-t border-[#26342C] space-y-1">
                      <div className="font-bold text-[#00A85A] uppercase tracking-wider text-xs">
                        Guidelines
                      </div>
                      {inspectTopic.guidelinesEn && (
                        <p className="text-[#A7ADA8] whitespace-pre-line">
                          {inspectTopic.guidelinesEn}
                        </p>
                      )}
                      {inspectTopic.guidelinesMl && (
                        <p className="text-[#A7ADA8] whitespace-pre-line">
                          {inspectTopic.guidelinesMl}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-[#E7E52C]/10 border border-[#E7E52C]/30 text-[11px] text-[#E7E52C]">
                  Confirming this topic submits it under your Registration ID for Admin review. Once Admin approves your topic, it is locked and cannot be changed.
                </div>
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setInspectTopic(null)}
                    className="px-4 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] text-xs font-bold"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(mySelection) || topicStage.code !== 'OPEN'}
                    onClick={() => {
                      const chosen = inspectTopic;
                      setInspectTopic(null);
                      onSelectTopic(chosen);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#078A3D] to-[#00A85A] text-[#080A09] text-xs font-extrabold disabled:opacity-50"
                  >
                    {mySelection?.topicId === inspectTopic.id
                      ? 'Already Confirmed ✓'
                      : 'Confirm Topic ✓'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'abstract' && !isListenerOnly && (
        <div className="space-y-5">
          {!isTopicApproved ? (
            <div className="p-8 rounded-3xl bg-[#101512] border border-[#E7E52C]/40 text-center space-y-3">
              <Lock className="w-9 h-9 text-[#E7E52C] mx-auto" />
              <h3 className="font-heading-ml text-lg font-extrabold text-[#F5F5F0]">
                {mySelection
                  ? 'Waiting for Admin Topic Approval'
                  : 'Topic Selection Required First'}
              </h3>
              <p className="text-xs text-[#A7ADA8] max-w-md mx-auto leading-relaxed">
                {mySelection
                  ? `Your confirmed topic "${mySelection.topicTitleEn}" (${mySelection.selectionId}) is currently "${mySelection.status}". Abstract submission unlocks immediately once Admin approves your topic.`
                  : 'Please select and confirm a research topic in the "1. Topic Selection" tab first and wait for Admin approval.'}
              </p>
              <button
                type="button"
                onClick={() => setTab('topic')}
                className="px-5 py-2.5 rounded-xl bg-[#00A85A] text-[#080A09] text-xs font-extrabold"
              >
                Go to 1. Topic Selection
              </button>
            </div>
          ) : abstractStage.code !== 'OPEN' ? (
            <div className="p-8 rounded-3xl bg-[#101512] border border-red-500/40 text-center space-y-2">
              <Lock className="w-8 h-8 text-red-400 mx-auto" />
              <div className="font-bold text-base text-red-300">
                Abstract Submission Window is Currently Closed
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleAbstractFormSubmit}
              className="p-6 sm:p-8 rounded-3xl bg-[#101512] border border-[#26342C] space-y-5 text-xs shadow-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#26342C]">
                <div>
                  <div className="text-[11px] font-bold text-[#00A85A] uppercase tracking-wider">
                    Approved Topic ({mySelection.selectionId})
                  </div>
                  <h3 className="font-heading-ml text-base sm:text-lg font-extrabold text-[#F5F5F0]">
                    {mySelection.topicTitleEn}
                  </h3>
                </div>
                {myAbstract && (
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full border font-mono font-bold ${
                        myAbstract.status === 'Approved'
                          ? 'bg-[#078A3D]/25 border-[#00A85A] text-[#00A85A]'
                          : myAbstract.status === 'Rejected'
                          ? 'bg-red-500/15 border-red-500/50 text-red-400'
                          : 'bg-[#078A3D]/25 border-[#00A85A] text-[#E7E52C]'
                      }`}
                    >
                      {myAbstract.abstractId} • {myAbstract.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDownloadAbstract(myAbstract)}
                      className="px-3 py-1.5 rounded-xl bg-[#080A09] border border-[#26342C] text-[#E7E52C] font-bold inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                )}
              </div>

              {myAbstract?.reviewerFeedback && (
                <div className="p-4 rounded-2xl bg-[#E7E52C]/10 border border-[#E7E52C]/40 text-xs space-y-1">
                  <div className="font-bold text-[#E7E52C]">Reviewer Feedback:</div>
                  <p className="text-[#F5F5F0]">{myAbstract.reviewerFeedback}</p>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#A7ADA8] mb-1">
                    Research Paper / Abstract Title *
                  </label>
                  <input
                    required
                    value={absForm.title}
                    onChange={(e) => setAbsForm({ ...absForm, title: e.target.value })}
                    placeholder="Enter full title of your research paper"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">Main Author *</label>
                  <input
                    required
                    value={absForm.mainAuthor}
                    onChange={(e) => setAbsForm({ ...absForm, mainAuthor: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">
                    Co-Authors (Optional)
                  </label>
                  <input
                    value={absForm.coAuthors}
                    onChange={(e) => setAbsForm({ ...absForm, coAuthors: e.target.value })}
                    placeholder="Comma-separated co-author names"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">Institution *</label>
                  <input
                    required
                    value={absForm.institution}
                    onChange={(e) => setAbsForm({ ...absForm, institution: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#A7ADA8] mb-1">Department *</label>
                  <input
                    required
                    value={absForm.department}
                    onChange={(e) => setAbsForm({ ...absForm, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#A7ADA8] mb-1">
                    Keywords (3–6 keywords) *
                  </label>
                  <input
                    required
                    value={absForm.keywords}
                    onChange={(e) => setAbsForm({ ...absForm, keywords: e.target.value })}
                    placeholder="e.g. Islamic Epistemology, Methodology, Contemporary Research"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-[#A7ADA8]">
                      Abstract Content (Min 20 words) *
                    </label>
                    <span className="text-[11px] font-bold text-[#00A85A]">
                      Word Count: {countWords(absForm.content)} words
                    </span>
                  </div>
                  <textarea
                    required
                    rows={6}
                    value={absForm.content}
                    onChange={(e) => setAbsForm({ ...absForm, content: e.target.value })}
                    placeholder="Write or paste your structured research abstract here..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] focus:border-[#00A85A] outline-none leading-relaxed"
                  />
                </div>
                <div className="sm:col-span-2 p-4 rounded-2xl bg-[#080A09] border border-dashed border-[#26342C] space-y-2">
                  <label className="block font-bold text-[#E7E52C]">
                    Upload Supporting Abstract Document (PDF / DOC / DOCX)
                  </label>
                  <input
                    type="file"
                    disabled={uploadingFile}
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={handleFileChange}
                    className="text-xs text-[#A7ADA8]"
                  />
                  {uploadingFile && (
                    <div className="text-[11px] font-bold text-[#E7E52C] animate-pulse">
                      Attaching document...
                    </div>
                  )}
                  {!uploadingFile && absForm.fileName && (
                    <div className="text-[11px] font-semibold text-[#00A85A]">
                      Attached File: {absForm.fileName} ({absForm.fileSizeKB} KB)
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={submittingAbs || uploadingFile}
                  className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#078A3D] to-[#00A85A] text-[#080A09] font-extrabold text-sm shadow-xl hover:brightness-110 transition-all disabled:opacity-50"
                >
                  {uploadingFile
                    ? 'Attaching Document...'
                    : submittingAbs
                    ? 'Submitting Abstract...'
                    : myAbstract
                    ? 'Update & Resubmit Abstract'
                    : 'Submit Research Abstract'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === 'badge' && showBadgeCertTab && (
        <div className="grid md:grid-cols-2 gap-8 items-start">
          {showBadgeCard && (
            <div className="flex flex-col items-center space-y-4">
              <div
                id="official-delegate-pass-card"
                className="relative w-full max-w-[390px] overflow-hidden rounded-[32px] bg-gradient-to-b from-[#0f1c15] via-[#080e0b] to-[#050806] border-2 border-[#E7E52C]/70 shadow-[0_25px_70px_rgba(0,168,90,0.28)] text-center"
              >
                {settings.badgeTemplateUrl && (
                  <img
                    src={settings.badgeTemplateUrl}
                    alt="Official Badge Background"
                    className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                  />
                )}
                <div className="absolute inset-0 islamic-pattern-bg opacity-45 pointer-events-none" />
                <div className="relative z-10 bg-gradient-to-r from-[#064e26] via-[#078A3D] to-[#064e26] pt-3.5 pb-5 px-5 border-b border-[#E7E52C]/40">
                  <div className="w-14 h-2.5 rounded-full bg-[#050806] border border-[#E7E52C]/50 mx-auto mb-3 shadow-inner" />
                  <div className="flex items-center justify-between gap-2 text-left">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BrandLogo customLogoUrl={settings.customLogoUrl} size={36} />
                      <div className="min-w-0">
                        <div className="font-heading-ml text-sm font-extrabold tracking-wider text-white leading-none">
                          {settings.titleEn} {settings.eventYear}
                        </div>
                        <div className="text-[9px] font-bold tracking-widest text-[#E7E52C] uppercase mt-1 truncate">
                          {settings.subtitleEn}
                        </div>
                      </div>
                    </div>
                    <span className="font-arabic text-xl font-bold text-[#E7E52C] shrink-0 drop-shadow">
                      {settings.titleAr}
                    </span>
                  </div>
                  <div className="mt-2.5 pt-2 border-t border-white/15 text-[9px] font-extrabold tracking-[0.12em] text-white/90 uppercase">
                    {settings.organizerInstitutionEn}
                  </div>
                </div>

                <div className="relative z-10 px-6 pt-5 pb-6 space-y-4">
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#E7E52C]/15 border border-[#E7E52C]/50 text-[10px] font-extrabold tracking-[0.16em] text-[#E7E52C] uppercase">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00A85A] animate-pulse" />
                    <span>{settings.badgeTagline || 'OFFICIAL DELEGATE PASS'}</span>
                  </div>

                  <div className="relative w-28 h-28 mx-auto">
                    <div className="absolute -inset-1 rounded-[26px] bg-gradient-to-tr from-[#00A85A] via-[#E7E52C] to-[#078A3D] opacity-85 blur-[1px]" />
                    <div className="relative w-full h-full rounded-[24px] bg-[#080A09] p-1 overflow-hidden">
                      {participant.photoUrl ? (
                        <img
                          src={participant.photoUrl}
                          alt={participant.fullName}
                          className="w-full h-full rounded-[20px] object-cover"
                        />
                      ) : (
                        <div className="w-full h-full rounded-[20px] bg-gradient-to-br from-[#0c1a13] to-[#080A09] flex items-center justify-center font-heading-ml text-2xl font-extrabold text-[#E7E52C]">
                          {(participant.fullName || 'DL').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#00A85A] border-2 border-[#080A09] flex items-center justify-center text-[#080A09] shadow-lg">
                      <Check className="w-4 h-4 stroke-[3]" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-heading-ml text-2xl font-extrabold text-[#F5F5F0] tracking-tight capitalize">
                      {participant.fullName}
                    </h3>
                    <div className="text-xs font-bold text-[#00A85A] uppercase tracking-wide">
                      {participant.institution}
                    </div>
                    {participant.department && (
                      <div className="text-[11px] text-[#A7ADA8]">{participant.department}</div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#0b130f]/95 border border-[#26342C] space-y-2">
                    <div className="inline-block px-4 py-1 rounded-full bg-gradient-to-r from-[#E7E52C] to-[#d4d21f] text-[#080A09] text-[11px] font-extrabold tracking-wider uppercase shadow">
                      {isListenerOnly ? 'ATTENDEE / LISTENER' : 'PAPER PRESENTER'}
                    </div>
                    {!isListenerOnly && mySelection && (
                      <div className="pt-1.5 border-t border-[#26342C]/80 text-[11px] space-y-0.5">
                        <div className="font-bold text-[#00A85A] uppercase tracking-wider text-[9px]">
                          {mySelection.topicCode} • {mySelection.status}
                        </div>
                        <div className="text-[#F5F5F0]/90 font-semibold line-clamp-2">
                          {mySelection.topicTitleEn}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[10px] text-left">
                    <div className="p-2.5 rounded-xl bg-[#080A09]/90 border border-[#26342C]">
                      <div className="text-[#A7ADA8] uppercase font-bold text-[8px]">DATE</div>
                      <div className="text-[#F5F5F0] font-bold mt-0.5 truncate">
                        {settings.eventDateDisplayEn}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#080A09]/90 border border-[#26342C]">
                      <div className="text-[#A7ADA8] uppercase font-bold text-[8px]">VENUE</div>
                      <div className="text-[#F5F5F0] font-bold mt-0.5 truncate">
                        {settings.venueEn}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-dashed border-[#26342C] flex items-center justify-between gap-3">
                    <div className="text-left">
                      <div className="text-[9px] font-bold tracking-widest text-[#A7ADA8] uppercase">
                        DELEGATE ID
                      </div>
                      <div className="font-mono text-sm font-extrabold text-[#E7E52C] tracking-wider">
                        {participant.regId}
                      </div>
                    </div>
                    <div className="flex items-center gap-[2px] h-8 px-2.5 py-1.5 rounded-lg bg-[#F5F5F0]">
                      {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 3, 1, 2].map((w, idx) => (
                        <span
                          key={idx}
                          style={{ width: `${w}px` }}
                          className="h-full bg-[#080A09] inline-block"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={() => window.print()}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#078A3D] to-[#00A85A] text-[#080A09] text-xs font-extrabold inline-flex items-center gap-2 shadow-lg hover:brightness-110 transition-all"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Save Official VIP Pass</span>
              </button>
            </div>
          )}

          {showCertCard && (
            <div className="relative overflow-hidden p-6 sm:p-8 rounded-[32px] bg-gradient-to-b from-[#111914] to-[#080A09] border-2 border-[#E7E52C]/60 text-center space-y-4 shadow-2xl flex flex-col justify-center min-h-[420px]">
              {settings.certTemplateUrl && (
                <img
                  src={settings.certTemplateUrl}
                  alt="Official Certificate Background"
                  className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                />
              )}
              <div className="relative z-10 space-y-3">
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#E7E52C]/15 border border-[#E7E52C]/40 text-[10px] font-extrabold tracking-widest text-[#E7E52C]">
                  <Award className="w-3.5 h-3.5" />
                  <span>{settings.certHeading || 'CERTIFICATE OF ACADEMIC EXCELLENCE'}</span>
                </div>
                {myCert && myCert.status === 'Approved' ? (
                  <>
                    <div className="font-mono text-xs text-[#00A85A] font-bold">
                      Verification ID: {myCert.certId}
                    </div>
                    <div className="font-heading-ml text-2xl font-extrabold text-[#F5F5F0] capitalize">
                      {participant.fullName}
                    </div>
                    <div className="text-xs font-bold text-[#C8B85B]">{participant.institution}</div>
                    {myAbstract && (
                      <div className="p-3 rounded-xl bg-[#080A09]/80 border border-[#26342C] text-xs text-[#00A85A]">
                        Paper: “{myAbstract.title}”
                      </div>
                    )}
                    <p className="text-xs text-[#A7ADA8] leading-relaxed">
                      {settings.certBodyText}
                    </p>
                    <button
                      onClick={() => window.print()}
                      className="mt-2 px-5 py-2.5 rounded-xl bg-[#E7E52C] text-[#080A09] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg"
                    >
                      <Award className="w-4 h-4" />
                      <span>Print / Save Certificate</span>
                    </button>
                  </>
                ) : (
                  <div className="p-5 rounded-2xl bg-[#080A09]/90 border border-[#26342C] text-xs text-[#A7ADA8] leading-relaxed">
                    {myCert?.status === 'Rejected'
                      ? `Certificate Status: Rejected (${myCert.adminNote || 'Contact Admin'})`
                      : 'Your official certificate will unlock here once approved by the Admin.'}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// ADMIN CONTROL CENTER
// ============================================================================
function AdminControlCenter({
  lang,
  settings,
  setSettings,
  topics,
  setTopics,
  speakers,
  setSpeakers,
  programme,
  setProgramme,
  announcements,
  setAnnouncements,
  faqs,
  setFaqs,
  participants,
  setParticipants,
  topicSelections,
  setTopicSelections,
  abstracts,
  setAbstracts,
  certificates,
  setCertificates,
  notifications,
  setNotifications,
  syncDoc,
  removeDoc,
  showToast,
  onDownloadAbstract,
  onExitAdmin,
  onLogoutAdmin
}) {
  const [adminSection, setAdminSection] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [topicNoteById, setTopicNoteById] = useState({});
  const [selectedAbstractDrawer, setSelectedAbstractDrawer] = useState(null);
  const [reviewFeedbackInput, setReviewFeedbackInput] = useState('');
  const [previewParticipantId, setPreviewParticipantId] = useState(
    participants[0]?.regId || ''
  );
  const [certNoteById, setCertNoteById] = useState({});
  const [newAdminPasscode, setNewAdminPasscode] = useState('');
  const [confirmAdminPasscode, setConfirmAdminPasscode] = useState('');
  const [confirmClearAllRegs, setConfirmClearAllRegs] = useState(false);
  const [confirmClearAllAbs, setConfirmClearAllAbs] = useState(false);
  const [confirmClearAllTopics, setConfirmClearAllTopics] = useState(false);
  const [confirmResetAllDemo, setConfirmResetAllDemo] = useState(false);

  const [newTopicForm, setNewTopicForm] = useState({
    code: `TRACK 0${topics.length + 1}`,
    titleEn: '',
    titleMl: '',
    titleAr: '',
    descEn: '',
    descMl: '',
    descAr: '',
    guidelinesEn: '',
    guidelinesMl: '',
    maxSubmissions: 1
  });

  const handleTopicDecision = async (sel, decision) => {
    const note = topicNoteById[sel.selectionId] ?? sel.adminNote ?? '';
    const updated = { ...sel, status: decision, adminNote: note };
    setTopicSelections((prev) =>
      prev.map((item) => (item.selectionId === sel.selectionId ? updated : item))
    );
    await syncDoc('topicSelections', sel.selectionId, updated);
    showToast(
      decision === 'Approved'
        ? `Approved & Pinned topic for ${sel.participantName}!`
        : `Rejected topic selection for ${sel.participantName}.`
    );
  };

  const handleAbstractDecision = async (abs, decision) => {
    const updated = {
      ...abs,
      status: decision,
      reviewerFeedback: reviewFeedbackInput
    };
    setAbstracts((prev) =>
      prev.map((item) => (item.abstractId === abs.abstractId ? updated : item))
    );
    setSelectedAbstractDrawer(updated);
    await syncDoc('abstracts', abs.abstractId, updated);
    showToast(`Abstract ${abs.abstractId} marked as ${decision}`);
  };

  const handleIssueCertificate = async (participant, statusDecision) => {
    const existing = certificates.find((c) => c.regId === participant.regId);
    const certId =
      existing?.certId ||
      getNextUniqueId(
        `ALM-CERT-${settings.eventYear}-`,
        certificates.map((c) => c.certId)
      );
    const abs = abstracts.find((a) => a.regId === participant.regId);
    const note = certNoteById[participant.regId] ?? existing?.adminNote ?? '';
    const certRecord = {
      certId,
      regId: participant.regId,
      holderName: participant.fullName,
      institution: participant.institution,
      type:
        participant.regMode === 'LISTENER'
          ? 'Participation Certificate'
          : 'Paper Presentation Certificate',
      paperTitle: abs?.title || '',
      status: statusDecision,
      adminNote: note,
      issuedDate: new Date().toISOString().slice(0, 10)
    };
    setCertificates((prev) => {
      const others = prev.filter((c) => c.regId !== participant.regId);
      return [certRecord, ...others];
    });
    await syncDoc('certificates', certId, certRecord);
    showToast(`Certificate for ${participant.fullName} marked as ${statusDecision}`);
  };

  const handleExportRegistrationsCSV = () => {
    if (participants.length === 0) {
      showToast('No registration records to export.', 'error');
      return;
    }
    const headers = [
      'Registration ID',
      'Mode',
      'Full Name',
      'Email',
      'Mobile',
      'WhatsApp',
      'Institution',
      'Department',
      'District',
      'Status',
      'Selected Topic',
      'Topic Status',
      'Abstract ID',
      'Abstract Title',
      'Abstract Status',
      'Registered At'
    ];

    const escapeCsv = (val) => {
      const str = String(val ?? '').replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = participants.map((p) => {
      const sel = topicSelections.find((s) => s.regId === p.regId && s.status !== 'Rejected');
      const abs = abstracts.find((a) => a.regId === p.regId);
      return [
        p.regId,
        p.regMode === 'LISTENER' ? 'Listener' : 'Paper Presenter',
        p.fullName,
        p.email,
        p.mobile,
        p.whatsapp,
        p.institution,
        p.department,
        p.district,
        p.status,
        sel?.topicTitleEn || '',
        sel?.status || '',
        abs?.abstractId || '',
        abs?.title || '',
        abs?.status || '',
        p.createdAt || ''
      ]
        .map(escapeCsv)
        .join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AL-MULTAQA-${settings.eventYear}-All-Registrations.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${participants.length} registration records to CSV/Excel!`);
  };

  const navItems = [
    { id: 'overview', label: 'Dashboard Overview' },
    { id: 'topicApprovals', label: 'Topic Approvals' },
    { id: 'abstracts', label: 'Abstract Review' },
    { id: 'presentersShowcase', label: 'Presenters Showcase' },
    { id: 'registrations', label: 'Registrations' },
    { id: 'topics', label: 'Topic Management' },
    { id: 'badgesCerts', label: 'Badges & Certificates' },
    { id: 'homepageEditor', label: 'Full Homepage Editor' },
    { id: 'mediaPosters', label: 'Logo, Posters & Media' },
    { id: 'deadlines', label: 'Dates & Deadlines' },
    { id: 'navbarSecurity', label: 'Navbar & Admin Password' },
    { id: 'siteControl', label: 'Website Open/Close & Seats' },
    { id: 'dataCleanup', label: 'Data Cleanup & Delete Zone' }
  ];

  return (
    <div className="pt-24 pb-16 px-3 sm:px-6 max-w-7xl mx-auto space-y-6 overflow-x-hidden">
      <div className="p-4 sm:p-5 rounded-3xl bg-[#101512] border border-[#E7E52C]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[11px] sm:text-xs font-bold tracking-widest text-[#E7E52C] uppercase">
            AL-MULTAQA MASTER CONTROL CENTER
          </div>
          <h1 className="font-heading-ml text-lg sm:text-2xl font-extrabold text-[#F5F5F0] truncate">
            Academic Seminar Administration
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onExitAdmin}
            className="px-3.5 py-2 rounded-xl bg-[#080A09] border border-[#26342C] hover:border-[#00A85A] text-xs font-bold"
          >
            View Public Website →
          </button>
          <button
            onClick={onLogoutAdmin}
            className="px-3.5 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 text-xs font-extrabold flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout Admin</span>
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 p-2.5 sm:p-3 rounded-2xl sm:rounded-3xl bg-[#101512] border border-[#26342C] flex lg:flex-col overflow-x-auto no-scrollbar gap-1.5 lg:gap-1 min-w-0">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setAdminSection(item.id)}
              className={`lg:w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                adminSection === item.id
                  ? 'bg-[#00A85A] text-[#080A09]'
                  : 'text-[#A7ADA8] hover:bg-[#080A09] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </aside>

        <div className="lg:col-span-9 space-y-6 min-w-0">
          {adminSection === 'overview' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: 'Total Registrations',
                  val: `${participants.length} / ${settings.totalSeatCapacity || '∞'}`
                },
                {
                  label: 'Pending Topic Approvals',
                  val: topicSelections.filter((s) => s.status === 'Pending Approval').length
                },
                { label: 'Submitted Abstracts', val: abstracts.length },
                {
                  label: 'Approved Certificates',
                  val: certificates.filter((c) => c.status === 'Approved').length
                }
              ].map((stat, i) => (
                <div
                  key={i}
                  className="p-5 rounded-3xl bg-[#101512] border border-[#26342C] space-y-1"
                >
                  <div className="text-xs text-[#A7ADA8]">{stat.label}</div>
                  <div className="font-heading-ml text-2xl font-extrabold text-[#E7E52C]">
                    {stat.val}
                  </div>
                </div>
              ))}
            </div>
          )}

          {adminSection === 'topicApprovals' && (
            <div className="rounded-3xl bg-[#101512] border border-[#26342C] overflow-hidden">
              <div className="p-5 border-b border-[#26342C] flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-heading-ml text-base font-bold text-[#E7E52C]">
                  Presenter Topic Selections ({topicSelections.length})
                </h3>
                <span className="text-[11px] text-[#A7ADA8]">
                  Multiple presenters can be approved under any topic.
                </span>
              </div>
              <div className="divide-y divide-[#26342C]">
                {topicSelections.map((sel) => (
                  <div
                    key={sel.selectionId}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#00A85A]">
                          {sel.selectionId}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#080A09] border border-[#26342C] font-bold text-[#E7E52C]">
                          {sel.status}
                        </span>
                      </div>
                      <div className="font-bold text-sm text-[#F5F5F0]">
                        {sel.participantName} ({sel.regId})
                      </div>
                      <div className="text-[#A7ADA8]">Topic: {sel.topicTitleEn}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        placeholder="Admin note..."
                        value={topicNoteById[sel.selectionId] ?? sel.adminNote ?? ''}
                        onChange={(e) =>
                          setTopicNoteById({ ...topicNoteById, [sel.selectionId]: e.target.value })
                        }
                        className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                      />
                      <button
                        onClick={() => handleTopicDecision(sel, 'Approved')}
                        className="px-3.5 py-2 rounded-xl bg-[#00A85A] text-[#080A09] font-extrabold"
                      >
                        Approve & Pin
                      </button>
                      <button
                        onClick={() => handleTopicDecision(sel, 'Rejected')}
                        className="px-3.5 py-2 rounded-xl bg-red-500/20 text-red-300 font-bold"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {adminSection === 'abstracts' && (
            <div className="space-y-4">
              <div className="rounded-3xl bg-[#101512] border border-[#26342C] overflow-hidden">
                <div className="p-5 border-b border-[#26342C] flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading-ml text-base font-bold text-[#E7E52C]">
                    Submitted Abstracts ({abstracts.length})
                  </h3>
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, author, ID..."
                    className="px-3.5 py-2 rounded-xl bg-[#080A09] border border-[#26342C] text-xs"
                  />
                </div>
                <div className="divide-y divide-[#26342C]">
                  {abstracts
                    .filter(
                      (a) =>
                        a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        a.mainAuthor.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        a.abstractId.toLowerCase().includes(searchQuery.toLowerCase())
                    )
                    .map((abs) => (
                      <div
                        key={abs.abstractId}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#00A85A]">
                              {abs.abstractId}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full bg-[#080A09] border font-bold ${
                                abs.status === 'Approved'
                                  ? 'border-[#00A85A]/50 text-[#00A85A]'
                                  : abs.status === 'Rejected'
                                  ? 'border-red-500/50 text-red-400'
                                  : 'border-[#26342C] text-[#E7E52C]'
                              }`}
                            >
                              {abs.status}
                            </span>
                          </div>
                          <div className="font-bold text-sm text-[#F5F5F0]">{abs.title}</div>
                          <div className="text-[#A7ADA8]">
                            {abs.mainAuthor} • {abs.institution} • Track: {abs.topicTitleEn}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => onDownloadAbstract(abs)}
                            className="px-3.5 py-2 rounded-xl bg-[#080A09] border border-[#26342C] hover:border-[#00A85A] text-[#F5F5F0] font-bold flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5 text-[#00A85A]" />
                            <span>Download</span>
                          </button>
                          <button
                            onClick={() => {
                              setSelectedAbstractDrawer(abs);
                              setReviewFeedbackInput(abs.reviewerFeedback || '');
                            }}
                            className="px-4 py-2 rounded-xl bg-[#E7E52C] text-[#080A09] font-extrabold"
                          >
                            Review / Approve
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {selectedAbstractDrawer && (
                <div className="p-6 rounded-3xl bg-[#101512] border-2 border-[#00A85A] space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-heading-ml text-base font-extrabold text-[#E7E52C]">
                      Reviewing: {selectedAbstractDrawer.abstractId}
                    </h4>
                    <button
                      onClick={() => setSelectedAbstractDrawer(null)}
                      className="text-xs text-[#A7ADA8] hover:text-white"
                    >
                      Close ✕
                    </button>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] text-xs space-y-2">
                    <div className="font-bold text-sm">{selectedAbstractDrawer.title}</div>
                    <p className="text-[#A7ADA8] leading-relaxed">
                      {selectedAbstractDrawer.content}
                    </p>
                  </div>
                  <textarea
                    rows={2}
                    value={reviewFeedbackInput}
                    onChange={(e) => setReviewFeedbackInput(e.target.value)}
                    placeholder="Reviewer remarks for participant..."
                    className="w-full px-3.5 py-2 rounded-xl bg-[#080A09] border border-[#26342C] text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleAbstractDecision(selectedAbstractDrawer, 'Approved')}
                      className="px-4 py-2 rounded-xl bg-[#00A85A] text-[#080A09] text-xs font-extrabold"
                    >
                      Approve Abstract
                    </button>
                    <button
                      onClick={() =>
                        handleAbstractDecision(selectedAbstractDrawer, 'Revision Required')
                      }
                      className="px-4 py-2 rounded-xl bg-[#E7E52C] text-[#080A09] text-xs font-extrabold"
                    >
                      Request Revision
                    </button>
                    <button
                      onClick={() => handleAbstractDecision(selectedAbstractDrawer, 'Rejected')}
                      className="px-4 py-2 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold"
                    >
                      Reject Abstract
                    </button>
                    <button
                      onClick={() => onDownloadAbstract(selectedAbstractDrawer)}
                      className="px-4 py-2 rounded-xl bg-[#080A09] border border-[#26342C] text-xs font-bold"
                    >
                      Download File
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {adminSection === 'registrations' && (
            <div className="rounded-3xl bg-[#101512] border border-[#26342C] overflow-hidden">
              <div className="p-5 border-b border-[#26342C] flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-heading-ml text-base font-bold text-[#E7E52C]">
                  Registered Delegates ({participants.length})
                </h3>
                <button
                  type="button"
                  onClick={handleExportRegistrationsCSV}
                  className="px-3.5 py-2 rounded-xl bg-[#00A85A] text-[#080A09] font-extrabold text-xs inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export All Data (CSV / Excel)</span>
                </button>
              </div>
              <div className="divide-y divide-[#26342C]">
                {participants.map((p) => (
                  <div
                    key={p.regId}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {p.photoUrl ? (
                        <img
                          src={p.photoUrl}
                          alt={p.fullName}
                          className="w-12 h-12 rounded-2xl object-cover border border-[#00A85A]/60 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-[#080A09] border border-[#26342C] flex items-center justify-center font-bold text-[#E7E52C] shrink-0">
                          {(p.fullName || 'DL').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-[#00A85A]">
                          {p.regId} • {p.regMode === 'LISTENER' ? 'Listener' : 'Paper Presenter'}
                        </div>
                        <div className="font-bold text-sm text-[#F5F5F0] truncate">
                          {p.fullName}
                        </div>
                        <div className="text-[#A7ADA8] truncate">
                          {p.institution} • {p.department} • {p.district} • {p.email} • {p.mobile}
                        </div>
                      </div>
                    </div>

                    {p.photoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          const link = document.createElement('a');
                          link.href = p.photoUrl;
                          link.download = `${p.regId}_${(p.fullName || 'Delegate').replace(/\s+/g, '_')}.jpg`;
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                          showToast(`Downloading photo of ${p.fullName}...`);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#080A09] border border-[#00A85A]/50 text-[#00A85A] hover:bg-[#00A85A]/15 font-bold inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Photo</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {adminSection === 'topics' && (
            <div className="space-y-5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const newTp = {
                    ...newTopicForm,
                    id: `TOP-${Date.now()}`,
                    published: true
                  };
                  setTopics((prev) => [...prev, newTp]);
                  await syncDoc('topics', newTp.id, newTp);
                  setNewTopicForm({
                    code: `TRACK 0${topics.length + 2}`,
                    titleEn: '',
                    titleMl: '',
                    titleAr: '',
                    descEn: '',
                    descMl: '',
                    descAr: '',
                    guidelinesEn: '',
                    guidelinesMl: '',
                    maxSubmissions: 1
                  });
                  showToast('New seminar topic saved with full descriptions!');
                }}
                className="p-5 rounded-3xl bg-[#101512] border border-[#26342C] grid sm:grid-cols-2 gap-3 text-xs"
              >
                <div className="sm:col-span-2 font-heading-ml text-sm font-bold text-[#E7E52C]">
                  Add New Seminar Topic & Full Multilingual Description (EN / ML / AR)
                </div>
                <input
                  required
                  placeholder="Track Code (e.g. TRACK 05)"
                  value={newTopicForm.code}
                  onChange={(e) => setNewTopicForm({ ...newTopicForm, code: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                />
                <input
                  required
                  placeholder="Topic Title (English) *"
                  value={newTopicForm.titleEn}
                  onChange={(e) => setNewTopicForm({ ...newTopicForm, titleEn: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                />
                <input
                  placeholder="Topic Title (Malayalam)"
                  value={newTopicForm.titleMl}
                  onChange={(e) => setNewTopicForm({ ...newTopicForm, titleMl: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                />
                <input
                  placeholder="Topic Title (Arabic)"
                  value={newTopicForm.titleAr}
                  onChange={(e) => setNewTopicForm({ ...newTopicForm, titleAr: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C] font-arabic"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Full Topic Description (English) *"
                  value={newTopicForm.descEn}
                  onChange={(e) => setNewTopicForm({ ...newTopicForm, descEn: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                />
                <textarea
                  rows={3}
                  placeholder="Full Topic Description (Malayalam)"
                  value={newTopicForm.descMl}
                  onChange={(e) => setNewTopicForm({ ...newTopicForm, descMl: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                />
                <textarea
                  rows={2}
                  placeholder="Topic Description (Arabic)"
                  value={newTopicForm.descAr}
                  onChange={(e) => setNewTopicForm({ ...newTopicForm, descAr: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C] font-arabic"
                />
                <input
                  placeholder="Presentation Guidelines (English)"
                  value={newTopicForm.guidelinesEn}
                  onChange={(e) =>
                    setNewTopicForm({ ...newTopicForm, guidelinesEn: e.target.value })
                  }
                  className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                />
                <input
                  placeholder="Presentation Guidelines (Malayalam)"
                  value={newTopicForm.guidelinesMl}
                  onChange={(e) =>
                    setNewTopicForm({ ...newTopicForm, guidelinesMl: e.target.value })
                  }
                  className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 rounded-xl bg-[#00A85A] text-[#080A09] font-extrabold"
                >
                  + Add & Publish Topic with Full Description
                </button>
              </form>

              <div className="space-y-3">
                {topics.map((tp, idx) => (
                  <div
                    key={tp.id}
                    className="p-4 rounded-2xl bg-[#101512] border border-[#26342C] space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#E7E52C]">{tp.code}</span>
                      <button
                        onClick={async () => {
                          setTopics((prev) => prev.filter((item) => item.id !== tp.id));
                          await removeDoc('topics', tp.id);
                          showToast('Topic deleted from database');
                        }}
                        className="px-3 py-1 rounded-xl bg-red-500/15 text-red-300 font-bold shrink-0"
                      >
                        Delete Topic
                      </button>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-2">
                      <input
                        value={tp.titleEn || ''}
                        onChange={(e) => {
                          const copy = [...topics];
                          copy[idx] = { ...tp, titleEn: e.target.value };
                          setTopics(copy);
                        }}
                        onBlur={(e) => syncDoc('topics', tp.id, { ...tp, titleEn: e.target.value })}
                        placeholder="Title (EN)"
                        className="px-2.5 py-1.5 rounded-lg bg-[#080A09] border border-[#26342C]"
                      />
                      <input
                        value={tp.titleMl || ''}
                        onChange={(e) => {
                          const copy = [...topics];
                          copy[idx] = { ...tp, titleMl: e.target.value };
                          setTopics(copy);
                        }}
                        onBlur={(e) => syncDoc('topics', tp.id, { ...tp, titleMl: e.target.value })}
                        placeholder="Title (ML)"
                        className="px-2.5 py-1.5 rounded-lg bg-[#080A09] border border-[#26342C]"
                      />
                      <input
                        value={tp.titleAr || ''}
                        onChange={(e) => {
                          const copy = [...topics];
                          copy[idx] = { ...tp, titleAr: e.target.value };
                          setTopics(copy);
                        }}
                        onBlur={(e) => syncDoc('topics', tp.id, { ...tp, titleAr: e.target.value })}
                        placeholder="Title (AR)"
                        className="px-2.5 py-1.5 rounded-lg bg-[#080A09] border border-[#26342C] font-arabic"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={tp.descEn || ''}
                      onChange={(e) => {
                        const copy = [...topics];
                        copy[idx] = { ...tp, descEn: e.target.value };
                        setTopics(copy);
                      }}
                      onBlur={(e) => syncDoc('topics', tp.id, { ...tp, descEn: e.target.value })}
                      placeholder="Full Description (English)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#080A09] border border-[#26342C]"
                    />
                    <textarea
                      rows={2}
                      value={tp.descMl || ''}
                      onChange={(e) => {
                        const copy = [...topics];
                        copy[idx] = { ...tp, descMl: e.target.value };
                        setTopics(copy);
                      }}
                      onBlur={(e) => syncDoc('topics', tp.id, { ...tp, descMl: e.target.value })}
                      placeholder="Full Description (Malayalam)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {adminSection === 'badgesCerts' && (
            <div className="space-y-6">
              <div className="p-4 sm:p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-heading-ml text-base sm:text-lg font-bold text-[#E7E52C]">
                      Official Badge & Certificate Studio
                    </h3>
                    <p className="text-xs text-[#A7ADA8]">
                      Control visibility in Participant Dashboard, upload custom templates, and approve certificates.
                    </p>
                  </div>
                  <select
                    value={previewParticipantId}
                    onChange={(e) => setPreviewParticipantId(e.target.value)}
                    className="w-full sm:w-auto max-w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C] text-xs text-[#E7E52C] font-semibold truncate"
                  >
                    {participants.map((p) => (
                      <option key={p.regId} value={p.regId}>
                        Preview: {p.fullName} ({p.regId})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#F5F5F0]">Official Delegate Pass (Badge)</div>
                      <div className="text-[11px] text-[#A7ADA8]">Show or hide in Participant Dashboard</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = settings.badgeSectionVisible === false;
                        setSettings({ ...settings, badgeSectionVisible: next });
                        showToast(`Official Badge is now ${next ? 'VISIBLE' : 'HIDDEN'}`);
                      }}
                      className={`px-3.5 py-2 rounded-xl font-extrabold shrink-0 ${
                        settings.badgeSectionVisible !== false
                          ? 'bg-[#00A85A] text-[#080A09]'
                          : 'bg-red-500/20 border border-red-500/40 text-red-300'
                      }`}
                    >
                      {settings.badgeSectionVisible !== false ? 'Visible' : 'Hidden'}
                    </button>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#F5F5F0]">Official Certificate</div>
                      <div className="text-[11px] text-[#A7ADA8]">Show or hide in Participant Dashboard</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = settings.certificateSectionVisible === false;
                        setSettings({ ...settings, certificateSectionVisible: next });
                        showToast(`Official Certificate is now ${next ? 'VISIBLE' : 'HIDDEN'}`);
                      }}
                      className={`px-3.5 py-2 rounded-xl font-extrabold shrink-0 ${
                        settings.certificateSectionVisible !== false
                          ? 'bg-[#00A85A] text-[#080A09]'
                          : 'bg-red-500/20 border border-red-500/40 text-red-300'
                      }`}
                    >
                      {settings.certificateSectionVisible !== false ? 'Visible' : 'Hidden'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl bg-[#101512] border border-[#26342C] overflow-hidden">
                <div className="p-5 border-b border-[#26342C]">
                  <h4 className="font-heading-ml text-base font-bold text-[#F5F5F0]">
                    Participant Certificates (Approve / Reject)
                  </h4>
                </div>
                <div className="divide-y divide-[#26342C]">
                  {participants.map((p) => {
                    const cert = certificates.find((c) => c.regId === p.regId);
                    const certSt = cert?.status || 'Pending';
                    return (
                      <div
                        key={p.regId}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-[#00A85A]">{p.regId}</span>
                            {cert && (
                              <span className="font-mono text-[#E7E52C]">{cert.certId}</span>
                            )}
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                certSt === 'Approved'
                                  ? 'bg-[#00A85A]/20 text-[#00A85A]'
                                  : certSt === 'Rejected'
                                  ? 'bg-red-500/20 text-red-400'
                                  : 'bg-[#E7E52C]/20 text-[#E7E52C]'
                              }`}
                            >
                              {certSt}
                            </span>
                          </div>
                          <div className="font-bold text-sm text-[#F5F5F0]">{p.fullName}</div>
                          <div className="text-[#A7ADA8]">
                            {p.institution} • {p.department}
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            placeholder="Certificate note / reason..."
                            value={certNoteById[p.regId] ?? cert?.adminNote ?? ''}
                            onChange={(e) =>
                              setCertNoteById({ ...certNoteById, [p.regId]: e.target.value })
                            }
                            className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleIssueCertificate(p, 'Approved')}
                            className="px-4 py-2 rounded-xl bg-[#00A85A] text-[#080A09] font-extrabold hover:brightness-110"
                          >
                            Approve Cert
                          </button>
                          <button
                            type="button"
                            onClick={() => handleIssueCertificate(p, 'Rejected')}
                            className="px-4 py-2 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 font-bold hover:bg-red-500/30"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {adminSection === 'homepageEditor' && (
            <div className="space-y-6 text-xs">
              <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-4">
                <h3 className="font-heading-ml text-base font-bold text-[#E7E52C]">
                  1. Edit Hero, Organizer, About & Contact Texts (EN / ML / AR)
                </h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Seminar Title (English)</label>
                    <input
                      value={settings.titleEn}
                      onChange={(e) => setSettings({ ...settings, titleEn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Arabic Title</label>
                    <input
                      value={settings.titleAr}
                      onChange={(e) => setSettings({ ...settings, titleAr: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Event Year</label>
                    <input
                      value={settings.eventYear}
                      onChange={(e) => setSettings({ ...settings, eventYear: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Main Theme (English)</label>
                    <input
                      value={settings.themeEn}
                      onChange={(e) => setSettings({ ...settings, themeEn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Main Theme (Malayalam)</label>
                    <input
                      value={settings.themeMl}
                      onChange={(e) => setSettings({ ...settings, themeMl: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Main Theme (Arabic)</label>
                    <input
                      value={settings.themeAr}
                      onChange={(e) => setSettings({ ...settings, themeAr: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Venue (English)</label>
                    <input
                      value={settings.venueEn}
                      onChange={(e) => setSettings({ ...settings, venueEn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Venue (Malayalam)</label>
                    <input
                      value={settings.venueMl}
                      onChange={(e) => setSettings({ ...settings, venueMl: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Event Display Date (EN)</label>
                    <input
                      value={settings.eventDateDisplayEn}
                      onChange={(e) =>
                        setSettings({ ...settings, eventDateDisplayEn: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E7E52C] mb-1">Organizer Institution (EN)</label>
                    <input
                      value={settings.organizerInstitutionEn || ''}
                      onChange={(e) =>
                        setSettings({ ...settings, organizerInstitutionEn: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E7E52C] mb-1">Organizer Institution (ML)</label>
                    <input
                      value={settings.organizerInstitutionMl || ''}
                      onChange={(e) =>
                        setSettings({ ...settings, organizerInstitutionMl: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Contact Email</label>
                    <input
                      value={settings.contactEmail}
                      onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">Contact Phone</label>
                    <input
                      value={settings.contactPhone}
                      onChange={(e) => setSettings({ ...settings, contactPhone: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[#A7ADA8] mb-1">Contact Address</label>
                    <input
                      value={settings.contactAddress}
                      onChange={(e) =>
                        setSettings({ ...settings, contactAddress: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                    />
                  </div>
                </div>
                <button
                  onClick={() => showToast('All homepage texts saved!')}
                  className="px-5 py-2.5 rounded-xl bg-[#00A85A] text-[#080A09] font-extrabold"
                >
                  Save All Text Changes
                </button>
              </div>

              <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-heading-ml text-sm font-bold text-[#00A85A]">
                    2. Speakers & Guests (Edit / Add / Delete)
                  </h4>
                  <button
                    type="button"
                    onClick={async () => {
                      const newSpk = {
                        id: `SPK-${Date.now()}`,
                        nameEn: 'New Keynote Speaker',
                        nameMl: 'പുതിയ പ്രഭാഷകൻ',
                        nameAr: 'متحدث جديد',
                        roleEn: 'Guest Speaker',
                        roleMl: 'അതിഥി പ്രഭാഷകൻ',
                        roleAr: 'متحدث ضيف',
                        inst: 'Institution Name'
                      };
                      setSpeakers([...speakers, newSpk]);
                      await syncDoc('speakers', newSpk.id, newSpk);
                      showToast('New speaker card saved!');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#00A85A] text-[#080A09] font-extrabold"
                  >
                    + Add Speaker
                  </button>
                </div>
                {speakers.map((sp, idx) => (
                  <div
                    key={sp.id}
                    className="p-3 rounded-2xl bg-[#080A09] border border-[#26342C] grid sm:grid-cols-4 gap-2 items-center"
                  >
                    <input
                      value={sp.nameEn}
                      onChange={(e) => {
                        const copy = [...speakers];
                        copy[idx] = { ...sp, nameEn: e.target.value };
                        setSpeakers(copy);
                      }}
                      onBlur={(e) => syncDoc('speakers', sp.id, { ...sp, nameEn: e.target.value })}
                      placeholder="Name (EN)"
                      className="px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                    />
                    <input
                      value={sp.nameMl}
                      onChange={(e) => {
                        const copy = [...speakers];
                        copy[idx] = { ...sp, nameMl: e.target.value };
                        setSpeakers(copy);
                      }}
                      onBlur={(e) => syncDoc('speakers', sp.id, { ...sp, nameMl: e.target.value })}
                      placeholder="Name (ML)"
                      className="px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                    />
                    <input
                      value={sp.roleEn}
                      onChange={(e) => {
                        const copy = [...speakers];
                        copy[idx] = { ...sp, roleEn: e.target.value };
                        setSpeakers(copy);
                      }}
                      onBlur={(e) => syncDoc('speakers', sp.id, { ...sp, roleEn: e.target.value })}
                      placeholder="Role / Title"
                      className="px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                    />
                    <div className="flex gap-2">
                      <input
                        value={sp.inst}
                        onChange={(e) => {
                          const copy = [...speakers];
                          copy[idx] = { ...sp, inst: e.target.value };
                          setSpeakers(copy);
                        }}
                        onBlur={(e) => syncDoc('speakers', sp.id, { ...sp, inst: e.target.value })}
                        placeholder="Institution"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setSpeakers(speakers.filter((item) => item.id !== sp.id));
                          await setSettings({ ...settings, speakersSynced: true });
                          await removeDoc('speakers', sp.id);
                          showToast('Speaker deleted permanently');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-300 font-bold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* 3. Programme Sessions Edit / Add / Delete */}
              <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-heading-ml text-sm font-bold text-[#E7E52C]">
                    3. Seminar Programme Sessions (Edit / Add / Delete)
                  </h4>
                  <button
                    type="button"
                    onClick={async () => {
                      const newPrg = {
                        id: `PRG-${Date.now()}`,
                        time: '05:00 PM – 05:30 PM',
                        titleEn: 'New Session Title',
                        titleMl: 'പുതിയ സെഷൻ',
                        titleAr: 'جلسة جديدة',
                        venue: 'Main Auditorium'
                      };
                      setProgramme([...programme, newPrg]);
                      await setSettings({ ...settings, programmeSynced: true });
                      await syncDoc('programme', newPrg.id, newPrg);
                      showToast('New programme session saved!');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#E7E52C] text-[#080A09] font-extrabold"
                  >
                    + Add Session
                  </button>
                </div>
                {programme.map((pr, idx) => (
                  <div
                    key={pr.id}
                    className="p-3 rounded-2xl bg-[#080A09] border border-[#26342C] grid sm:grid-cols-4 gap-2 items-center"
                  >
                    <input
                      value={pr.time}
                      onChange={(e) => {
                        const copy = [...programme];
                        copy[idx] = { ...pr, time: e.target.value };
                        setProgramme(copy);
                      }}
                      onBlur={(e) => syncDoc('programme', pr.id, { ...pr, time: e.target.value })}
                      placeholder="Time Slot"
                      className="px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                    />
                    <input
                      value={pr.titleEn}
                      onChange={(e) => {
                        const copy = [...programme];
                        copy[idx] = { ...pr, titleEn: e.target.value };
                        setProgramme(copy);
                      }}
                      onBlur={(e) => syncDoc('programme', pr.id, { ...pr, titleEn: e.target.value })}
                      placeholder="Session Title (EN)"
                      className="px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                    />
                    <input
                      value={pr.titleMl}
                      onChange={(e) => {
                        const copy = [...programme];
                        copy[idx] = { ...pr, titleMl: e.target.value };
                        setProgramme(copy);
                      }}
                      onBlur={(e) => syncDoc('programme', pr.id, { ...pr, titleMl: e.target.value })}
                      placeholder="Session Title (ML)"
                      className="px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                    />
                    <div className="flex gap-2">
                      <input
                        value={pr.venue}
                        onChange={(e) => {
                          const copy = [...programme];
                          copy[idx] = { ...pr, venue: e.target.value };
                          setProgramme(copy);
                        }}
                        onBlur={(e) => syncDoc('programme', pr.id, { ...pr, venue: e.target.value })}
                        placeholder="Venue"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setProgramme(programme.filter((item) => item.id !== pr.id));
                          await setSettings({ ...settings, programmeSynced: true });
                          await removeDoc('programme', pr.id);
                          showToast('Session deleted permanently');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-300 font-bold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* 4. Announcements Edit / Add / Delete */}
              <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-heading-ml text-sm font-bold text-[#00A85A]">
                    4. Announcements (Edit / Add / Delete)
                  </h4>
                  <button
                    type="button"
                    onClick={async () => {
                      const newAnn = {
                        id: `ANN-${Date.now()}`,
                        date: new Date().toISOString().slice(0, 10),
                        titleEn: 'New Seminar Announcement',
                        titleMl: 'പുതിയ അറിയിപ്പ്',
                        titleAr: 'إعلان جديد',
                        bodyEn: 'Announcement details here...',
                        bodyMl: 'അറിയിപ്പിന്റെ വിശദാംശങ്ങൾ...',
                        bodyAr: 'تفاصيل الإعلان...'
                      };
                      setAnnouncements([newAnn, ...announcements]);
                      await setSettings({ ...settings, announcementsSynced: true });
                      await syncDoc('announcements', newAnn.id, newAnn);
                      showToast('Announcement saved!');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#00A85A] text-[#080A09] font-extrabold"
                  >
                    + Add Announcement
                  </button>
                </div>
                {announcements.map((ann, idx) => (
                  <div
                    key={ann.id}
                    className="p-3 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-2"
                  >
                    <div className="grid sm:grid-cols-3 gap-2">
                      <input
                        value={ann.titleEn}
                        onChange={(e) => {
                          const copy = [...announcements];
                          copy[idx] = { ...ann, titleEn: e.target.value };
                          setAnnouncements(copy);
                        }}
                        onBlur={(e) =>
                          syncDoc('announcements', ann.id, { ...ann, titleEn: e.target.value })
                        }
                        placeholder="Title (EN)"
                        className="px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                      />
                      <input
                        value={ann.titleMl}
                        onChange={(e) => {
                          const copy = [...announcements];
                          copy[idx] = { ...ann, titleMl: e.target.value };
                          setAnnouncements(copy);
                        }}
                        onBlur={(e) =>
                          syncDoc('announcements', ann.id, { ...ann, titleMl: e.target.value })
                        }
                        placeholder="Title (ML)"
                        className="px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                      />
                      <div className="flex gap-2">
                        <input
                          value={ann.date}
                          onChange={(e) => {
                            const copy = [...announcements];
                            copy[idx] = { ...ann, date: e.target.value };
                            setAnnouncements(copy);
                          }}
                          onBlur={(e) =>
                            syncDoc('announcements', ann.id, { ...ann, date: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            setAnnouncements(announcements.filter((item) => item.id !== ann.id));
                            await setSettings({ ...settings, announcementsSynced: true });
                            await removeDoc('announcements', ann.id);
                            showToast('Announcement deleted permanently');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-300 font-bold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    <input
                      value={ann.bodyEn}
                      onChange={(e) => {
                        const copy = [...announcements];
                        copy[idx] = { ...ann, bodyEn: e.target.value };
                        setAnnouncements(copy);
                      }}
                      onBlur={(e) =>
                        syncDoc('announcements', ann.id, { ...ann, bodyEn: e.target.value })
                      }
                      placeholder="Description (EN)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                    />
                  </div>
                ))}
              </div>

              {/* 5. FAQs Edit / Add / Delete */}
              <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-heading-ml text-sm font-bold text-[#E7E52C]">
                    5. Frequently Asked Questions (Edit / Add / Delete)
                  </h4>
                  <button
                    type="button"
                    onClick={async () => {
                      const newFaq = {
                        id: `FAQ-${Date.now()}`,
                        qEn: 'New Question?',
                        qMl: 'പുതിയ ചോദ്യം?',
                        qAr: 'سؤال جديد؟',
                        aEn: 'Answer details...',
                        aMl: 'ഉത്തരം...',
                        aAr: 'الإجابة...'
                      };
                      setFaqs([...faqs, newFaq]);
                      await setSettings({ ...settings, faqsSynced: true });
                      await syncDoc('faqs', newFaq.id, newFaq);
                      showToast('FAQ item saved!');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#E7E52C] text-[#080A09] font-extrabold"
                  >
                    + Add FAQ
                  </button>
                </div>
                {faqs.map((fq, idx) => (
                  <div
                    key={fq.id}
                    className="p-3 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-2"
                  >
                    <div className="flex gap-2">
                      <input
                        value={fq.qEn}
                        onChange={(e) => {
                          const copy = [...faqs];
                          copy[idx] = { ...fq, qEn: e.target.value };
                          setFaqs(copy);
                        }}
                        onBlur={(e) => syncDoc('faqs', fq.id, { ...fq, qEn: e.target.value })}
                        placeholder="Question (EN)"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          setFaqs(faqs.filter((item) => item.id !== fq.id));
                          await setSettings({ ...settings, faqsSynced: true });
                          await removeDoc('faqs', fq.id);
                          showToast('FAQ deleted permanently');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-300 font-bold"
                      >
                        Delete
                      </button>
                    </div>
                    <input
                      value={fq.aEn}
                      onChange={(e) => {
                        const copy = [...faqs];
                        copy[idx] = { ...fq, aEn: e.target.value };
                        setFaqs(copy);
                      }}
                      onBlur={(e) => syncDoc('faqs', fq.id, { ...fq, aEn: e.target.value })}
                      placeholder="Answer (EN)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#101512] border border-[#26342C]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {adminSection === 'presentersShowcase' && (
            <div className="space-y-6 text-xs">
              <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-heading-ml text-base font-bold text-[#E7E52C]">
                    Homepage Confirmed Paper Presenters Showcase
                  </h3>
                  <p className="text-[#A7ADA8] mt-1">
                    Presenters appear on the homepage only after their Topic is Approved, their Abstract is Approved, and you Approve for Showcase below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = settings.presentersSectionVisible === false;
                    setSettings({ ...settings, presentersSectionVisible: next });
                    showToast(
                      `Homepage Presenters Showcase Section is now ${next ? 'VISIBLE' : 'HIDDEN'}`
                    );
                  }}
                  className={`px-4 py-2.5 rounded-xl font-extrabold shrink-0 ${
                    settings.presentersSectionVisible !== false
                      ? 'bg-[#00A85A] text-[#080A09]'
                      : 'bg-red-500/20 border border-red-500/40 text-red-300'
                  }`}
                >
                  Section: {settings.presentersSectionVisible !== false ? 'Visible' : 'Hidden'}
                </button>
              </div>

              <div className="rounded-3xl bg-[#101512] border border-[#26342C] overflow-hidden">
                <div className="p-5 border-b border-[#26342C]">
                  <h4 className="font-heading-ml text-sm font-bold text-[#00A85A]">
                    Eligible Presenters (Topic & Abstract Both Approved)
                  </h4>
                </div>
                {(() => {
                  const showcaseApprovedIds = Array.isArray(settings.showcaseApprovedRegIds)
                    ? settings.showcaseApprovedRegIds
                    : [];
                  const eligibleList = topicSelections
                    .filter((s) => s.status === 'Approved')
                    .map((sel) => {
                      const reg = participants.find((p) => p.regId === sel.regId);
                      const abs = abstracts.find(
                        (a) => a.regId === sel.regId && a.status === 'Approved'
                      );
                      return { sel, reg, abs };
                    })
                    .filter((item) => Boolean(item.abs));

                  if (eligibleList.length === 0) {
                    return (
                      <div className="p-6 text-center text-[#A7ADA8]">
                        No presenters have both an Approved Topic and an Approved Abstract yet.
                      </div>
                    );
                  }

                  return (
                    <div className="divide-y divide-[#26342C]">
                      {eligibleList.map(({ sel, reg, abs }) => {
                        const isShowcased = showcaseApprovedIds.includes(sel.regId);
                        const name = reg?.fullName || sel.participantName;
                        return (
                          <div
                            key={sel.selectionId}
                            className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                          >
                            <div className="space-y-0.5">
                              <div className="font-bold text-sm text-[#F5F5F0]">
                                {name} ({sel.regId})
                              </div>
                              <div className="text-[#E7E52C]">Topic: {sel.topicTitleEn}</div>
                              <div className="text-[#A7ADA8]">Abstract: “{abs.title}”</div>
                            </div>
                            <div>
                              {!isShowcased ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextIds = [...showcaseApprovedIds, sel.regId];
                                    setSettings({ ...settings, showcaseApprovedRegIds: nextIds });
                                    showToast(`${name} approved for Homepage Showcase!`);
                                  }}
                                  className="px-4 py-2 rounded-xl bg-[#00A85A] text-[#080A09] font-extrabold"
                                >
                                  Approve & Show on Homepage
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextIds = showcaseApprovedIds.filter(
                                      (id) => id !== sel.regId
                                    );
                                    setSettings({ ...settings, showcaseApprovedRegIds: nextIds });
                                    showToast(`${name} hidden from Homepage Showcase`);
                                  }}
                                  className="px-4 py-2 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 font-bold"
                                >
                                  Hide from Homepage
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {adminSection === 'mediaPosters' && (
            <div className="p-4 sm:p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-5 text-xs">
              <h3 className="font-heading-ml text-base font-bold text-[#E7E52C]">
                Brand Logo & Hero 4-Second Sliding Posters
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-3">
                  <div className="font-bold text-[#00A85A]">
                    Upload Custom Brand Logo (Also updates Browser Tab Icon)
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      showToast('Optimizing & saving brand logo...');
                      const url = await uploadFileToFirebaseStorage(file, 'media/logos');
                      await setSettings({ ...settings, customLogoUrl: url });
                      e.target.value = '';
                      showToast('Brand Logo updated!');
                    }}
                    className="w-full"
                  />
                  {settings.customLogoUrl && (
                    <div className="flex items-center justify-between pt-2 border-t border-[#26342C]">
                      <img
                        src={settings.customLogoUrl}
                        alt="Current Brand Logo"
                        className="w-12 h-12 rounded-xl object-cover border border-[#00A85A]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await setSettings({ ...settings, customLogoUrl: '' });
                          showToast('Reverted to default brand logo');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 font-bold"
                      >
                        Remove Custom Logo
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-2">
                  <div className="font-bold text-[#E7E52C]">
                    Upload Hero Slider Posters (Slides every 4 seconds)
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      if (!files.length) return;
                      showToast(`Optimizing & uploading ${files.length} poster(s)...`);
                      const newPosterItems = await Promise.all(
                        files.map(async (file) => ({
                          id: `POSTER-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                          title: file.name,
                          url: await uploadFileToFirebaseStorage(file, 'media/posters')
                        }))
                      );
                      await setSettings({
                        ...settings,
                        heroPosters: [...(settings.heroPosters || []), ...newPosterItems]
                      });
                      e.target.value = '';
                      showToast(`${newPosterItems.length} poster(s) added to Hero Slider!`);
                    }}
                    className="w-full"
                  />
                </div>
              </div>

              {Array.isArray(settings.heroPosters) && settings.heroPosters.length > 0 ? (
                <div className="space-y-2">
                  <div className="font-bold text-[#F5F5F0]">
                    Active Hero Slider Posters ({settings.heroPosters.length})
                  </div>
                  <div className="grid sm:grid-cols-3 gap-4">
                    {settings.heroPosters.map((p, idx) => (
                      <div
                        key={p.id}
                        className="p-3 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-2 flex flex-col justify-between"
                      >
                        <img
                          src={p.url}
                          alt={p.title || `Poster ${idx + 1}`}
                          className="w-full h-44 object-contain rounded-xl bg-black/40"
                        />
                        <div className="text-[11px] text-[#A7ADA8] truncate">
                          {p.title || `Poster #${idx + 1}`}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await setSettings({
                              ...settings,
                              heroPosters: settings.heroPosters.filter((item) => item.id !== p.id)
                            });
                            showToast('Poster deleted from Hero Slider');
                          }}
                          className="w-full py-2 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 font-extrabold hover:bg-red-500/30"
                        >
                          Delete Poster
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] text-[#A7ADA8] text-center">
                  No posters uploaded yet. Upload 1 or more posters above to activate the 4-second Hero Slider.
                </div>
              )}
            </div>
          )}

          {adminSection === 'deadlines' && (
            <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-4 text-xs">
              <h3 className="font-heading-ml text-base font-bold text-[#E7E52C]">
                Stage Dates & Deadlines
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#A7ADA8] mb-1">Registration Closing</label>
                  <input
                    type="datetime-local"
                    value={settings.regEnd}
                    onChange={(e) => setSettings({ ...settings, regEnd: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                  />
                </div>
                <div>
                  <label className="block text-[#A7ADA8] mb-1">Topic Selection Closing</label>
                  <input
                    type="datetime-local"
                    value={settings.topicEnd}
                    onChange={(e) => setSettings({ ...settings, topicEnd: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                  />
                </div>
                <div>
                  <label className="block text-[#A7ADA8] mb-1">Abstract Submission Closing</label>
                  <input
                    type="datetime-local"
                    value={settings.abstractEnd}
                    onChange={(e) => setSettings({ ...settings, abstractEnd: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                  />
                </div>
                <div>
                  <label className="block text-[#A7ADA8] mb-1">Main Event Date & Time</label>
                  <input
                    value={settings.eventDateStr}
                    onChange={(e) => setSettings({ ...settings, eventDateStr: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                  />
                </div>
              </div>
            </div>
          )}

          {adminSection === 'siteControl' && (
            <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-6 text-xs">
              <h3 className="font-heading-ml text-base font-bold text-[#E7E52C]">
                Website & Portal Open/Close Controls
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { key: 'websiteOpen', label: 'Public Website' },
                  { key: 'registrationOpen', label: 'Registration Portal' },
                  { key: 'topicSelectionOpen', label: 'Topic Selection' },
                  { key: 'abstractSubmissionOpen', label: 'Abstract Submission' }
                ].map((ctrl) => {
                  const isOpen = Boolean(settings[ctrl.key]);
                  return (
                    <div
                      key={ctrl.key}
                      className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-3"
                    >
                      <div className="font-bold text-sm text-[#F5F5F0]">{ctrl.label}</div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !isOpen;
                          setSettings({ ...settings, [ctrl.key]: nextVal });
                          showToast(`${ctrl.label} is now ${nextVal ? 'OPEN' : 'CLOSED'}`);
                        }}
                        className={`w-full py-2.5 rounded-xl font-extrabold ${
                          isOpen
                            ? 'bg-[#00A85A] text-[#080A09]'
                            : 'bg-red-500/20 border border-red-500/40 text-red-300'
                        }`}
                      >
                        {isOpen ? 'OPEN' : 'CLOSED'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="p-5 rounded-2xl bg-[#080A09] border border-[#26342C] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-heading-ml text-sm font-bold text-[#00A85A]">
                      Total Seat Capacity & Automatic Website Closure
                    </div>
                    <div className="text-[#A7ADA8]">
                      Currently Filled: <strong>{participants.length}</strong> /{' '}
                      <strong>{settings.totalSeatCapacity || 0}</strong> Seats
                    </div>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <label className="block text-[#A7ADA8] mb-1">
                      Total Seminar Seat Capacity (0 = Unlimited)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={settings.totalSeatCapacity ?? 250}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          totalSeatCapacity: Math.max(0, parseInt(e.target.value || '0', 10))
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#101512] border border-[#26342C] text-sm font-bold text-[#E7E52C]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !settings.autoCloseOnSeatFull;
                      setSettings({ ...settings, autoCloseOnSeatFull: next });
                      showToast(
                        next
                          ? 'Website will automatically close when total seats are full!'
                          : 'Auto-close on seat full disabled.'
                      );
                    }}
                    className={`py-2.5 px-4 rounded-xl font-extrabold border transition-all ${
                      settings.autoCloseOnSeatFull
                        ? 'bg-[#E7E52C] text-[#080A09] border-[#E7E52C]'
                        : 'bg-[#101512] text-[#A7ADA8] border-[#26342C]'
                    }`}
                  >
                    Auto-Close Website When Seats Full:{' '}
                    {settings.autoCloseOnSeatFull ? 'ENABLED' : 'DISABLED'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {adminSection === 'navbarSecurity' && (
            <div className="space-y-6 text-xs">
              <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-4">
                <div>
                  <h3 className="font-heading-ml text-base font-bold text-[#E7E52C]">
                    Navbar Menu Visibility Controls (Visible / Hidden)
                  </h3>
                  <p className="text-[#A7ADA8] mt-1">
                    Show or hide individual navigation items in the top website header.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { key: 'navHomeVisible', label: 'Home Link' },
                    { key: 'navAboutVisible', label: 'About Link' },
                    { key: 'navTopicsVisible', label: 'Topics Link' },
                    { key: 'navDatesVisible', label: 'Dates Link' },
                    { key: 'navRegisterVisible', label: 'Register Link' },
                    { key: 'navVerifyCertVisible', label: 'Verify Cert Link' },
                    { key: 'navLangVisible', label: 'Language Switcher' },
                    { key: 'navAdminVisible', label: 'Admin Button' }
                  ].map((item) => {
                    const isVisible = settings[item.key] !== false;
                    return (
                      <div
                        key={item.key}
                        className="p-4 rounded-2xl bg-[#080A09] border border-[#26342C] flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-[#F5F5F0]">{item.label}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = !isVisible;
                            setSettings({ ...settings, [item.key]: nextVal });
                            showToast(
                              `${item.label} is now ${nextVal ? 'VISIBLE' : 'HIDDEN'} in Navbar`
                            );
                          }}
                          className={`px-3 py-1.5 rounded-xl font-extrabold transition-all shrink-0 ${
                            isVisible
                              ? 'bg-[#00A85A] text-[#080A09]'
                              : 'bg-red-500/20 border border-red-500/40 text-red-300'
                          }`}
                        >
                          {isVisible ? 'Visible' : 'Hidden'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-6 rounded-3xl bg-[#101512] border border-[#26342C] space-y-4">
                <h3 className="font-heading-ml text-base font-bold text-[#00A85A]">
                  Change Admin Login Password
                </h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newAdminPasscode.trim().length < 4) {
                      showToast('Password must be at least 4 characters.', 'error');
                      return;
                    }
                    if (newAdminPasscode.trim() !== confirmAdminPasscode.trim()) {
                      showToast('Passwords do not match!', 'error');
                      return;
                    }
                    setSettings({ ...settings, adminPasscode: newAdminPasscode.trim() });
                    setNewAdminPasscode('');
                    setConfirmAdminPasscode('');
                    showToast('Admin password updated!');
                  }}
                  className="grid sm:grid-cols-2 gap-4"
                >
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={newAdminPasscode}
                    onChange={(e) => setNewAdminPasscode(e.target.value)}
                    placeholder="New Admin Password"
                    className="px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C]"
                  />
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={confirmAdminPasscode}
                    onChange={(e) => setConfirmAdminPasscode(e.target.value)}
                    placeholder="Confirm New Password"
                    className="px-3.5 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C]"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 px-6 py-2.5 rounded-xl bg-[#E7E52C] text-[#080A09] font-extrabold"
                  >
                    Save New Admin Password
                  </button>
                </form>
              </div>
            </div>
          )}

          {adminSection === 'dataCleanup' && (
            <div className="space-y-6 text-xs">
              <div className="p-5 rounded-3xl bg-red-500/10 border border-red-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-heading-ml text-base font-extrabold text-red-300">
                    Data Cleanup & Demo Records Delete Zone
                  </h3>
                  <p className="text-[#A7ADA8] mt-1">
                    Clear all demo data at once or delete individual Registrations, Abstracts, Topic Selections, and Certificates below.
                  </p>
                </div>
                {confirmResetAllDemo ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const regIds = participants.map((p) => p.regId);
                        const absIds = abstracts.map((a) => a.abstractId);
                        const selIds = topicSelections.map((s) => s.selectionId);
                        const certIds = certificates.map((c) => c.certId);
                        setParticipants([]);
                        setAbstracts([]);
                        setTopicSelections([]);
                        setCertificates([]);
                        setSelectedAbstractDrawer(null);
                        setConfirmResetAllDemo(false);
                        await setSettings({ ...settings, dataWiped: true });
                        await Promise.all([
                          ...regIds.map((id) => removeDoc('registrations', id)),
                          ...absIds.map((id) => removeDoc('abstracts', id)),
                          ...selIds.map((id) => removeDoc('topicSelections', id)),
                          ...certIds.map((id) => removeDoc('certificates', id))
                        ]);
                        showToast('All demo registrations, abstracts, selections & certificates wiped!');
                      }}
                      className="px-4 py-2.5 rounded-xl bg-red-600 text-white font-extrabold"
                    >
                      Yes, Wipe Everything
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAllDemo(false)}
                      className="px-3 py-2.5 rounded-xl bg-[#080A09] border border-[#26342C] font-bold"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAllDemo(true)}
                    className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold shrink-0"
                  >
                    Wipe ALL Demo Data
                  </button>
                )}
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-3xl bg-[#101512] border border-[#26342C] space-y-3">
                  <div className="font-bold text-sm">All Registrations ({participants.length})</div>
                  {confirmClearAllRegs ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ids = participants.map((p) => p.regId);
                          setParticipants([]);
                          setConfirmClearAllRegs(false);
                          await setSettings({ ...settings, dataWiped: true });
                          await Promise.all(ids.map((id) => removeDoc('registrations', id)));
                          showToast('All registrations cleared!');
                        }}
                        className="flex-1 py-2 rounded-xl bg-red-600 text-white font-extrabold"
                      >
                        Confirm Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAllRegs(false)}
                        className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={participants.length === 0}
                      onClick={() => setConfirmClearAllRegs(true)}
                      className="w-full py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 font-extrabold disabled:opacity-40"
                    >
                      Clear All Registrations
                    </button>
                  )}
                </div>

                <div className="p-5 rounded-3xl bg-[#101512] border border-[#26342C] space-y-3">
                  <div className="font-bold text-sm">All Abstracts ({abstracts.length})</div>
                  {confirmClearAllAbs ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ids = abstracts.map((a) => a.abstractId);
                          setAbstracts([]);
                          setSelectedAbstractDrawer(null);
                          setConfirmClearAllAbs(false);
                          await setSettings({ ...settings, dataWiped: true });
                          await Promise.all(ids.map((id) => removeDoc('abstracts', id)));
                          showToast('All abstracts cleared!');
                        }}
                        className="flex-1 py-2 rounded-xl bg-red-600 text-white font-extrabold"
                      >
                        Confirm Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAllAbs(false)}
                        className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={abstracts.length === 0}
                      onClick={() => setConfirmClearAllAbs(true)}
                      className="w-full py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 font-extrabold disabled:opacity-40"
                    >
                      Clear All Abstracts
                    </button>
                  )}
                </div>

                <div className="p-5 rounded-3xl bg-[#101512] border border-[#26342C] space-y-3">
                  <div className="font-bold text-sm">All Topic Selections ({topicSelections.length})</div>
                  {confirmClearAllTopics ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ids = topicSelections.map((s) => s.selectionId);
                          setTopicSelections([]);
                          setConfirmClearAllTopics(false);
                          await setSettings({ ...settings, dataWiped: true });
                          await Promise.all(ids.map((id) => removeDoc('topicSelections', id)));
                          showToast('All topic selections cleared!');
                        }}
                        className="flex-1 py-2 rounded-xl bg-red-600 text-white font-extrabold"
                      >
                        Confirm Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAllTopics(false)}
                        className="px-3 py-2 rounded-xl bg-[#080A09] border border-[#26342C]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={topicSelections.length === 0}
                      onClick={() => setConfirmClearAllTopics(true)}
                      className="w-full py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 font-extrabold disabled:opacity-40"
                    >
                      Clear All Topic Selections
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-3xl bg-[#101512] border border-[#26342C] overflow-hidden">
                <div className="p-4 border-b border-[#26342C] font-heading-ml text-sm font-bold text-[#E7E52C]">
                  Individual Registrations ({participants.length})
                </div>
                <div className="divide-y divide-[#26342C]">
                  {participants.length === 0 ? (
                    <div className="p-4 text-[#A7ADA8]">No registrations found.</div>
                  ) : (
                    participants.map((p) => (
                      <div
                        key={p.regId}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <span className="font-mono font-bold text-[#00A85A] mr-2">{p.regId}</span>
                          <span className="font-bold text-[#F5F5F0]">{p.fullName}</span>
                          <span className="text-[#A7ADA8] ml-2">({p.institution})</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            setParticipants((prev) => prev.filter((item) => item.regId !== p.regId));
                            await setSettings({ ...settings, dataWiped: true });
                            await removeDoc('registrations', p.regId);
                            showToast(`Removed registration ${p.regId}`);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-red-500/20 text-red-300 font-bold shrink-0"
                        >
                          Delete
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-3xl bg-[#101512] border border-[#26342C] overflow-hidden">
                <div className="p-4 border-b border-[#26342C] font-heading-ml text-sm font-bold text-[#E7E52C]">
                  Individual Abstracts ({abstracts.length})
                </div>
                <div className="divide-y divide-[#26342C]">
                  {abstracts.length === 0 ? (
                    <div className="p-4 text-[#A7ADA8]">No abstracts found.</div>
                  ) : (
                    abstracts.map((abs) => (
                      <div
                        key={abs.abstractId}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-[#00A85A] mr-2">
                            {abs.abstractId}
                          </span>
                          <span className="font-bold text-[#F5F5F0]">{abs.title}</span>
                          <span className="text-[#A7ADA8] ml-2">by {abs.mainAuthor}</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            setAbstracts((prev) =>
                              prev.filter((item) => item.abstractId !== abs.abstractId)
                            );
                            await setSettings({ ...settings, dataWiped: true });
                            await removeDoc('abstracts', abs.abstractId);
                            showToast(`Removed abstract ${abs.abstractId}`);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-red-500/20 text-red-300 font-bold shrink-0"
                        >
                          Delete
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-3xl bg-[#101512] border border-[#26342C] overflow-hidden">
                <div className="p-4 border-b border-[#26342C] font-heading-ml text-sm font-bold text-[#E7E52C]">
                  Individual Topic Selections ({topicSelections.length})
                </div>
                <div className="divide-y divide-[#26342C]">
                  {topicSelections.length === 0 ? (
                    <div className="p-4 text-[#A7ADA8]">No topic selections found.</div>
                  ) : (
                    topicSelections.map((sel) => (
                      <div
                        key={sel.selectionId}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-[#00A85A] mr-2">
                            {sel.selectionId}
                          </span>
                          <span className="font-bold text-[#F5F5F0]">{sel.participantName}</span>
                          <span className="text-[#A7ADA8] ml-2">— {sel.topicTitleEn}</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            setTopicSelections((prev) =>
                              prev.filter((item) => item.selectionId !== sel.selectionId)
                            );
                            await setSettings({ ...settings, dataWiped: true });
                            await removeDoc('topicSelections', sel.selectionId);
                            showToast(`Removed topic selection ${sel.selectionId}`);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-red-500/20 text-red-300 font-bold shrink-0"
                        >
                          Delete
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MODALS (PARTICIPANT LOGIN, ADMIN LOGIN, CERTIFICATE VERIFY)
// ============================================================================
function ParticipantLoginModal({ participants, onClose, onSuccess }) {
  const [query, setQuery] = useState('ALM-REG-2027-0001');
  const [password, setPassword] = useState('123456');
  const [err, setErr] = useState('');

  const handleLogin = (e) => {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    const found = participants.find(
      (p) => p.regId.toLowerCase() === q || p.email.toLowerCase() === q
    );
    if (!found) {
      setErr('No participant found with that Registration ID or Email.');
      return;
    }
    const expectedPass = found.password || '123456';
    if (password.trim() !== expectedPass) {
      setErr('Incorrect password. Please enter the password you created during registration.');
      return;
    }
    onSuccess(found);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleLogin}
        className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-[#101512] border border-[#26342C] space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-heading-ml text-lg font-extrabold text-[#F5F5F0]">
            Participant Portal Login
          </h3>
          <button type="button" onClick={onClose} className="text-[#A7ADA8] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-[#A7ADA8]">
          Login using your Registration ID / Email and the password created during registration.
        </p>
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-[#A7ADA8] mb-1">
              Registration ID or Email *
            </label>
            <input
              required
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setErr('');
              }}
              placeholder="ALM-REG-2027-0001 or email"
              className="w-full px-4 py-3 rounded-xl bg-[#080A09] border border-[#26342C]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#A7ADA8] mb-1">Password *</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setErr('');
              }}
              placeholder="Enter your password"
              className="w-full px-4 py-3 rounded-xl bg-[#080A09] border border-[#26342C]"
            />
          </div>
        </div>
        {err && <div className="text-xs text-red-400">{err}</div>}
        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-gradient-to-r from-[#078A3D] to-[#00A85A] text-[#080A09] font-extrabold text-xs"
        >
          Login to Dashboard
        </button>
      </form>
    </div>
  );
}

function AdminLoginModal({ currentPasscode, onClose, onSuccess }) {
  const [passcode, setPasscode] = useState('');
  const [err, setErr] = useState('');

  const handleAdminSubmit = (e) => {
    e.preventDefault();
    const validPass = currentPasscode || 'MULTAQA2027';
    if (passcode.trim() === validPass) {
      onSuccess();
    } else {
      setErr('Invalid Admin Password.');
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleAdminSubmit}
        className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-[#101512] border border-[#E7E52C]/40 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-heading-ml text-lg font-extrabold text-[#E7E52C]">
            Admin Control Access
          </h3>
          <button type="button" onClick={onClose} className="text-[#A7ADA8] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-[#A7ADA8]">
          Enter your Super Admin password to access the control center.
        </p>
        <input
          type="password"
          required
          placeholder="Enter Admin Password"
          value={passcode}
          onChange={(e) => {
            setPasscode(e.target.value);
            setErr('');
          }}
          className="w-full px-4 py-3 rounded-xl bg-[#080A09] border border-[#26342C] text-xs"
        />
        {err && <div className="text-xs text-red-400">{err}</div>}
        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-[#E7E52C] text-[#080A09] font-extrabold text-xs"
        >
          Unlock Admin Dashboard
        </button>
      </form>
    </div>
  );
}

function CertificateVerifyModal({ certificates, onClose }) {
  const [certQuery, setCertQuery] = useState('ALM-CERT-2027-0001');
  const found = certificates.find(
    (c) =>
      c.certId.toLowerCase() === certQuery.trim().toLowerCase() &&
      (c.status || 'Approved') === 'Approved'
  );

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-[#101512] border border-[#26342C] space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="font-heading-ml text-lg font-extrabold text-[#F5F5F0]">
            Verify Official Certificate
          </h3>
          <button onClick={onClose} className="text-[#A7ADA8] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <input
          value={certQuery}
          onChange={(e) => setCertQuery(e.target.value)}
          placeholder="Enter Certificate ID (e.g. ALM-CERT-2027-0001)"
          className="w-full px-4 py-3 rounded-xl bg-[#080A09] border border-[#26342C] text-xs font-mono"
        />
        {found ? (
          <div className="p-4 rounded-2xl bg-[#078A3D]/20 border border-[#00A85A] text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-[#00A85A]">
              <CheckCircle2 className="w-4 h-4" />
              <span>VERIFIED AUTHENTIC CERTIFICATE</span>
            </div>
            <div className="font-bold text-sm text-[#F5F5F0]">{found.holderName}</div>
            <div className="text-[#A7ADA8]">{found.institution}</div>
            <div className="text-[#E7E52C]">{found.type}</div>
            <div className="text-[11px] text-[#A7ADA8]">Issued: {found.issuedDate}</div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            No approved certificate found for this ID.
          </div>
        )}
      </div>
    </div>
  );
}