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
  maintenanceMessageEn: 'The portal is currently closed or undergoing scheduled maintenance. Please check back shortly.',
  maintenanceMessageMl: 'പോർട്ടൽ താൽക്കാലികമായി അടച്ചിട്ടിരിക്കുകയാണ്. ഉടൻ തുറക്കുന്നതാണ്.',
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
  showcaseApprovedRegIds: [],
  featuredPresenters: [],
  badgeTagline: 'OFFICIAL DELEGATE PASS',
  certHeading: 'CERTIFICATE OF ACADEMIC EXCELLENCE',
  certBodyText: 'This is to certify that the above scholar has actively participated and presented a peer-reviewed research paper at AL-MULTAQA 2027 Academic Seminar.',
  aboutEyebrowEn: 'ABOUT THE SEMINAR',
  aboutEyebrowMl: 'സെമിനാർ ആമുഖം',
  aboutEyebrowAr: 'عن الندوة',
  aboutTitleEn: 'A Premier Forum for Scholarly Inquiry & Dialogue',
  aboutTitleMl: 'വൈജ്ഞാനിക ഗവേഷണങ്ങളുടെ സംഗമവേദി',
  aboutTitleAr: 'منتدى متميز للبحث العلمي والحوار الأكاديمي',
  aboutSubtitleEn: 'Structured academic workflow supporting both Paper Presenters and Seminar Attendees.',
  aboutSubtitleMl: 'രജിസ്ട്രേഷൻ, വിഷയം തിരഞ്ഞെടുക്കൽ, അബ്സ്ട്രാക്ട് സമർപ്പണം എന്നിവ ലളിതവും സുതാര്യവുമായ ഘട്ടങ്ങളിലൂടെ.',
  aboutSubtitleAr: 'مسار أكاديمي منظم يدعم مقدمي الأوراق البحثية والحضور.',
  contactEmail: 'seminar@kmictheyyottuchira.edu.in',
  contactPhone: '+91 98470 12345',
  contactAddress: 'KMIC Campus, Theyyottuchira, Malappuram, Kerala - 676503',
  footerDescriptionEn: 'Hosted by Kammusoofi Memorial Islamic Complex Theyyottuchira — Advancing academic research and scholarly dialogue.',
  footerDescriptionMl: 'കമ്മുസൂഫി മെമ്മോറിയൽ ഇസ്‌ലാമിക് കോംപ്ലക്സ് തെയ്യോട്ടുചിറ — വൈജ്ഞാനിക ഗവേഷണങ്ങളുടെ സംഗമവേദി.',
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
  { id: 'TOP-01', code: 'TRACK 01', titleEn: 'Islamic Epistemology & Modern Social Sciences', titleMl: 'ഇസ്‌ലാമിക ജ്ഞാനശാസ്ത്രവും ആധുനിക സാമൂഹിക ശാസ്ത്രങ്ങളും', titleAr: 'نظرية المعرفة الإسلامية والعلوم الاجتماعية الحديثة', descEn: 'Examining classical epistemic frameworks in dialogue with contemporary sociology and humanities.', descMl: 'സമകാലിക സാമൂഹിക ശാസ്ത്രങ്ങളുമായി ക്ലാസിക്കൽ ജ്ഞാനശാസ്ത്ര ചട്ടക്കൂടുകളെ സംവദിക്കുന്ന പഠനങ്ങൾ.', descAr: 'دراسة الأطر المعرفية الكلاسيكية في حوار مع علم الاجتماع المعاصر.', guidelinesEn: 'Cite primary classical texts alongside peer-reviewed contemporary sociological literature.', guidelinesMl: 'പ്രാഥമിക ക്ലാസിക്കൽ ഗ്രന്ഥങ്ങളും സമകാലിക ഗവേഷണ പ്രബന്ധങ്ങളും റഫറൻസായി നൽകുക.', guidelinesAr: 'الاستشهاد بالنصوص الكلاسيكية الأساسية إلى جانب الأدبيات المعاصرة.', maxSubmissions: 1, deadline: '2027-01-10T23:59', published: true },
  { id: 'TOP-02', code: 'TRACK 02', titleEn: 'Maqasid al-Shariah & Sustainable Economic Ethics', titleMl: 'മഖാസിദുശ്ശരീഅയും സുസ്ഥിര സാമ്പത്തിക ധാർമ്മികതയും', titleAr: 'مقاصد الشريعة وأخلاقيات الاقتصاد المستدام', descEn: 'Analyzing ethical finance, social welfare instruments, and sustainability through Maqasid.', descMl: 'ധാർമ്മിക സാമ്പത്തിക ശാസ്ത്രം, സാമൂഹിക ക്ഷേമ സംവിധാനങ്ങൾ എന്നിവ മഖാസിദിന്റെ വെളിച്ചത്തിൽ വിശകലനം ചെയ്യുന്നു.', descAr: 'تحليل التمويل الأخلاقي والرفاه الاجتماعي من منظور مقاصد الشريعة.', guidelinesEn: 'Include empirical case studies or comparative policy models.', guidelinesMl: 'അനുഭവവേദ്യമായ കേസ് സ്റ്റഡികളോ താരതമ്യ പഠനങ്ങളോ ഉൾപ്പെടുത്തുക.', guidelinesAr: 'تضمين دراسات حالة تجريبية أو نماذج مقارنة.', maxSubmissions: 1, deadline: '2027-01-10T23:59', published: true },
  { id: 'TOP-03', code: 'TRACK 03', titleEn: 'Digital Humanities, AI Ethics & Manuscript Heritage', titleMl: 'ഡിജിറ്റൽ ഹ്യുമാനിറ്റീസ്, എ.ഐ ധാർമ്മികത, കൈയെഴുത്തുപ്രതി പൈതൃകം', titleAr: 'الإنسانيات الرقمية وأخلاقيات الذكاء الاصطناعي وتراث المخطوطات', descEn: 'Preserving Islamic manuscript archives and formulating ethical frameworks for Artificial Intelligence.', descMl: 'ഇസ്‌ലാമിക കൈയെഴുത്തുപ്രതി ശേഖരങ്ങളുടെ ഡിജിറ്റൽ സംരക്ഷണവും നിർമ്മിത ബുദ്ധിയുടെ ധാർമ്മിക മാനങ്ങളും.', descAr: 'حفظ أرشيف المخطوطات الإسلامية وصياغة أطر أخلاقية للذكاء الاصطناعي.', guidelinesEn: 'Demonstrate technical or philosophical engagement with digital tools.', guidelinesMl: 'ഡിജിറ്റൽ ഉപകരണങ്ങളുടെ സാങ്കേതികമോ ദാർശനികമോ ആയ വിശകലനം ഉൾപ്പെടുത്തുക.', guidelinesAr: 'إظهار التفاعل التقني أو الفلسفي مع الأدوات الرقمية.', maxSubmissions: 1, deadline: '2027-01-10T23:59', published: true },
  { id: 'TOP-04', code: 'TRACK 04', titleEn: 'Malabar Islamic Scholarship & Historical Literary Traditions', titleMl: 'മലബാർ ഇസ്‌ലാമിക വൈജ്ഞാനിക പാരമ്പര്യവും ചരിത്ര സാഹിത്യ കൃതികളും', titleAr: 'التراث العلمي الإسلامي في مليبار والتقاليد الأدبية التاريخية', descEn: 'Exploring Ponnani, Theyyottuchira, and wider Malabar scholarly networks and Arabic-Malayalam literature.', descMl: 'പൊന്നാനി, തെയ്യോട്ടുചിറ തുടങ്ങി മലബാറിലെ വൈജ്ഞാനിക കേന്ദ്രങ്ങളെയും അറബി-മലയാള സാഹിത്യത്തെയും കുറിച്ചുള്ള ഗവേഷണം.', descAr: 'استكشاف الشبكات العلمية في مليبار والأدب العربي المليباري.', guidelinesEn: 'Primary archival references or regional manuscript citations are strongly encouraged.', guidelinesMl: 'പ്രാദേശിക കൈയെഴുത്തുപ്രതികളോ ചരിത്ര രേഖകളോ അവലംബമായി ഉപയോഗിക്കുക.', guidelinesAr: 'يُشجع بشدة على الاستشهاد بالمخطوطات الإقليمية والمراجع الأرشيفية.', maxSubmissions: 1, deadline: '2027-01-10T23:59', published: true }
];

const DEFAULT_SPEAKERS = [
  { id: 'SPK-1', nameEn: 'Dr. Sayyid Ibrahimul Khaleel Al-Bukhari', nameMl: 'ഡോ. സയ്യിദ് ഇബ്രാഹീമുൽ ഖലീൽ അൽ ബുഖാരി', nameAr: 'د. السيد إبراهيم الخليل البخاري', roleEn: 'Keynote Speaker • Chancellor & Islamic Scholar', roleMl: 'മുഖ്യപ്രഭാഷകൻ • ചാൻസലർ & ഇസ്‌ലാമിക പണ്ഡിതൻ', roleAr: 'المتحدث الرئيسي • عالم إسلامي', inst: 'Ma’din Academy, Malappuram' },
  { id: 'SPK-2', nameEn: 'Prof. Dr. Abdul Majeed Al-Qasimi', nameMl: 'പ്രൊഫ. ഡോ. അബ്ദുൽ മജീദ് അൽ ഖാസിമി', nameAr: 'أ.د. عبد المجيد القاسمي', roleEn: 'Chair • Research Methodology & Jurisprudence', roleMl: 'സെഷൻ ചെയർ • ഗവേഷണ രീതിശാസ്ത്രം & കർമ്മശാസ്ത്രം', roleAr: 'رئيس الجلسة • منهجية البحث والفقه', inst: 'Darul Huda Islamic University' },
  { id: 'SPK-3', nameEn: 'Dr. Fathima Noora K.T.', nameMl: 'ഡോ. ഫാത്തിമ നൂറ കെ.ടി.', nameAr: 'د. فاطمة نورا ك.ت.', roleEn: 'Resource Person • Digital Humanities & AI Ethics', roleMl: 'റിസോഴ്സ് പേഴ്സൺ • ഡിജിറ്റൽ ഹ്യുമാനിറ്റീസ് & എ.ഐ ധാർമ്മികത', roleAr: 'خبيرة • الإنسانيات الرقمية وأخلاقيات الذكاء الاصطناعي', inst: 'University of Calicut' }
];

const DEFAULT_PROGRAMME = [
  { id: 'PRG-1', time: '09:30 AM – 10:30 AM', titleEn: 'Inaugural Session & Keynote Address', titleMl: 'ഉദ്ഘാടന സമ്മേളനവും മുഖ്യപ്രഭാഷണവും', titleAr: 'الجلسة الافتتاحية والكلمة الرئيسية', venue: 'Main Auditorium, KMIC' },
  { id: 'PRG-2', time: '10:45 AM – 01:00 PM', titleEn: 'Parallel Technical Paper Presentation Sessions (Tracks I & II)', titleMl: 'പ്രബന്ധ അവതരണ സെഷനുകൾ (ട്രാക്ക് I & II)', titleAr: 'جلسات عرض الأوراق البحثية (المساران الأول والثاني)', venue: 'Seminar Hall A & B' },
  { id: 'PRG-3', time: '02:00 PM – 04:00 PM', titleEn: 'Parallel Technical Paper Presentation Sessions (Tracks III & IV)', titleMl: 'പ്രബന്ധ അവതരണ സെഷനുകൾ (ട്രാക്ക് III & IV)', titleAr: 'جلسات عرض الأوراق البحثية (المساران الثالث والرابع)', venue: 'Seminar Hall A & B' },
  { id: 'PRG-4', time: '04:15 PM – 05:00 PM', titleEn: 'Valedictory Ceremony, Best Paper Awards & Certificate Distribution', titleMl: 'സമാപന സമ്മേളനം, മികച്ച പ്രബന്ധ അവാർഡ് & സർട്ടിഫിക്കറ്റ് വിതരണം', titleAr: 'الحفل الختامي وتوزيع الجوائز والشهادات', venue: 'Main Auditorium, KMIC' }
];

const DEFAULT_ANNOUNCEMENTS = [
  { id: 'ANN-1', date: '2026-11-15', titleEn: 'Call for Research Papers & Registration Now Open for AL-MULTAQA 2027', titleMl: 'അൽ-മുൽതഖ 2027: ഗവേഷണ പ്രബന്ധങ്ങൾക്കുള്ള ക്ഷണവും രജിസ്ട്രേഷനും ആരംഭിച്ചു', titleAr: 'فتح باب التسجيل وتقديم الأوراق البحثية لندوة الملتقى ٢٠٢٧', bodyEn: 'Scholars, researchers, and postgraduate students are invited to register either as Paper Presenters or Seminar Attendees.', bodyMl: 'ഗവേഷകർക്കും അധ്യാപകർക്കും വിദ്യാർത്ഥികൾക്കും പ്രബന്ധ അവതാരകരായോ ശ്രോതാക്കളായോ രജിസ്റ്റർ ചെയ്യാവുന്നതാണ്.', bodyAr: 'ندعو الباحثين والطلاب للتسجيل كمقدمي أوراق بحثية أو كحضور في الندوة.' }
];

const DEFAULT_FAQS = [
  { id: 'FAQ-1', qEn: 'What is the difference between Paper Presentation and Attendee / Listener registration?', qMl: 'പ്രബന്ധ അവതരണ (Paper Presentation) രജിസ്ട്രേഷനും ശ്രോതാവ് (Listener) രജിസ്ട്രേഷനും തമ്മിലുള്ള വ്യത്യാസം എന്താണ്?', qAr: 'ما الفرق بين التسجيل لتقديم ورقة بحثية والتسجيل للحضور فقط؟', aEn: 'Paper Presenters select an exclusive research topic, await Admin topic approval, and submit an abstract for review. Listeners receive an instant QR Seminar Pass to attend all sessions.', aMl: 'പ്രബന്ധ അവതാരകർ വിഷയം തിരഞ്ഞെടുത്ത് അഡ്മിൻ അംഗീകാരത്തിന് ശേഷം അബ്സ്ട്രാക്ട് സമർപ്പിക്കണം. ശ്രോതാക്കൾക്ക് എല്ലാ സെഷനുകളിലും പങ്കെടുക്കാനുള്ള ക്യു.ആർ പാസ് ഉടൻ ലഭിക്കും.', aAr: 'يختار مقدمو الأوراق موضوعاً بحثياً ويقدمون ملخصاً بعد موافقة الإدارة، بينما يحصل الحضور على بطاقة دخول فورية.' },
  { id: 'FAQ-2', qEn: 'When does Abstract Submission unlock for Paper Presenters?', qMl: 'പ്രബന്ധ അവതാരകർക്ക് എപ്പോഴാണ് അബ്സ്ട്രാക്ട് സമർപ്പിക്കാൻ കഴിയുക?', qAr: 'متى يُفتح تقديم الملخصات لمقدمي الأوراق البحثية؟', aEn: 'Once you confirm your preferred topic, the Admin reviews and approves it. Immediately upon approval (within the scheduled deadline), the Abstract Submission portal unlocks.', aMl: 'നിങ്ങൾ തിരഞ്ഞെടുത്ത വിഷയം അഡ്മിൻ പരിശോധിച്ചു അംഗീകരിച്ചാലുടൻ നിശ്ചിത തീയതിക്കുള്ളിൽ അബ്സ്ട്രാക്ട് സമർപ്പിക്കാനുള്ള പോർട്ടൽ തുറന്നുകിട്ടും.', aAr: 'بمجرد موافقة الإدارة على الموضوع الذي اخترته، تُفتح بوابة تقديم الملخصات خلال الموعد المحدد.' }
];