import type { Lang } from "@/lib/platform/constants";

/**
 * Dictionary for visible copy on `/login` (header, hero, auth form, and payouts modal).
 * Amharic (`am`) entries marked with TODO are placeholders ready for native review.
 */
export const loginCopy = {
  en: {
    backToHome: "Back to home",
    exploreFeatures: "Explore features",
    switchToLight: "Switch to light mode",
    switchToDark: "Switch to dark mode",
    langGroupLabel: "Language",
    ecBadge: "{year} E.C. freshman exam prep",
    curriculumBasis: "Based on the MoE freshman curriculum",
    heroHeadline: "Master Your Freshman Exams.",
    heroAccent: "Earn Real Ethiopian Birr.",
    heroAudience: "For Ethiopian university freshmen",
    heroParagraph:
      "Read freshman course books, practise timed chapter exams, and earn XP you can withdraw as Ethiopian Birr.",
    step1Title: "Read course books",
    step1Detail: "50 XP per 30 min",
    step2Title: "Take mock exams",
    step2Detail: "Up to 75 XP each",
    step3Title: "Withdraw as Birr",
    step3Detail: "{rate} XP = 1 ETB",
    howPayoutsWork: "How payouts work",
    trustFreeStrong: "Free",
    trustFreeRest: "to join",
    trustSignupStrong: "+50 XP",
    trustSignupRest: "when you sign up",
    trustRails: "Banks, Telebirr or Binance USDT",
    tabSignIn: "Sign In",
    tabCreateAccount: "Create Account",
    welcomeBack: "Welcome back",
    welcomeSubtitle: "Enter your credentials to resume your study streak and XP wallet.",
    welcomeRedirect: "Sign in to continue directly to {target}.",
    welcomeContext: "Sign in to unlock {target}.",
    continueGoogle: "Continue with Google",
    orEmail: "or continue with email",
    emailLabel: "Email address",
    emailPlaceholder: "you@university.edu.et",
    emailEmptyError: "Please enter your email address.",
    emailInvalidError: "Enter a valid email address.",
    passwordLabel: "Password",
    passwordPlaceholder: "Enter your password",
    passwordEmptyError: "Please enter your password.",
    passwordShortError: "Password must be at least 6 characters.",
    browserOnlyHint:
      "If you made this account on this device before, create it again with the same email: your study sets stay here.",
    showPassword: "Show password",
    hidePassword: "Hide password",
    capsLockOn: "Caps Lock is turned on",
    forgotPassword: "Forgot password?",
    rememberMe: "Remember me on this device",
    clearSaved: "Clear saved",
    clearSavedAria: "Clear saved email",
    signIn: "Sign in",
    signInToProfile: "Sign in to Profile",
    signingIn: "Signing in…",
    signedIn: "Signed in — opening workspace…",
    wrongCredentials: "Email or password is incorrect.",
    unexpectedError: "An unexpected error occurred. Please try again.",
    agreePrefix: "By continuing you agree to our",
    termsLink: "Terms",
    andWord: "and",
    privacyLink: "Privacy Policy",
    payoutsModal: {
      title: "How payouts work",
      subtitle: "Clear rules for turning active study XP into Ethiopian Birr or USDT.",
      closeLabel: "Close payout details",
      rateHeading: "Exchange rate & minimum",
      rateBody:
        "Today's rate is {rate} XP = 1 ETB. Withdraw starting from {minEtb} ETB ({minXp} XP) to Ethiopian banks or Telebirr, or from {minUsdt} USDT via Binance.",
      timingHeading: "Processing time",
      timingBody:
        "Every request starts as Pending review so our team can verify the study activity before releasing payment. Approved payouts settle to your chosen bank or wallet.",
      methodsHeading: "Supported payout methods",
      methodsBody:
        "Commercial Bank of Ethiopia (CBE), Telebirr, {bankCount} Ethiopian banks and mobile wallets in total, plus Binance USDT.",
      antiCheatHeading: "Fair study & anti-cheat rules",
      antiCheatBody:
        "XP for reading is only awarded for active, verified study time. Idle tabs, rapid page flipping, automated scripts, or duplicate accounts do not earn XP and may pause payouts.",
      viewRewards: "Open Rewards Hub",
      done: "Got it",
    },
  },
  // TODO: Review and refine placeholder Amharic translations with a native speaker.
  am: {
    backToHome: "ወደ መነሻ", // TODO: confirm wording
    exploreFeatures: "ባህሪያትን ይመልከቱ", // TODO: confirm wording
    switchToLight: "ወደ ብሩህ ገጽታ ቀይር", // TODO: confirm wording
    switchToDark: "ወደ ጨለማ ገጽታ ቀይር", // TODO: confirm wording
    langGroupLabel: "ቋንቋ", // TODO: confirm wording
    ecBadge: "{year} ዓ.ም. የፍሬሽማን ፈተና ዝግጅት", // TODO: confirm wording
    curriculumBasis: "በትምህርት ሚኒስቴር የፍሬሽማን ስርዓተ-ትምህርት ላይ የተመሰረተ", // TODO: confirm wording
    heroHeadline: "የፍሬሽማን ፈተናዎን ይብቁ።", // TODO: confirm wording
    heroAccent: "እውነተኛ የኢትዮጵያ ብር ያግኙ።", // TODO: confirm wording
    heroAudience: "ለኢትዮጵያ ዩኒቨርሲቲ ፍሬሽማን ተማሪዎች", // TODO: confirm wording
    heroParagraph:
      "የትምህርት ሚኒስቴር የፍሬሽማን መጻሕፍትን ያንብቡ፣ በሰዓት የተገደቡ የልምምድ ፈተናዎችን ይለማመዱ እና ወደ ብር የሚቀየር XP ያግኙ።", // TODO: confirm wording
    step1Title: "መጻሕፍትን ያንብቡ", // TODO: confirm wording
    step1Detail: "50 XP በ30 ደቂቃ", // TODO: confirm wording
    step2Title: "የልምምድ ፈተና ይውሰዱ", // TODO: confirm wording
    step2Detail: "እስከ 75 XP", // TODO: confirm wording
    step3Title: "በብር ወጪ ያድርጉ", // TODO: confirm wording
    step3Detail: "{rate} XP = 1 ብር", // TODO: confirm wording
    howPayoutsWork: "ክፍያ እንዴት እንደሚሰራ", // TODO: confirm wording
    trustFreeStrong: "ነጻ", // TODO: confirm wording
    trustFreeRest: "ለመቀላቀል", // TODO: confirm wording
    trustSignupStrong: "+50 XP", // TODO: confirm wording
    trustSignupRest: "ሲመዘገቡ", // TODO: confirm wording
    trustRails: "ባንኮች፣ ቴሌብር ወይም Binance USDT", // TODO: confirm wording
    tabSignIn: "ግባ", // TODO: confirm wording
    tabCreateAccount: "መለያ ፍጠር", // TODO: confirm wording
    welcomeBack: "እንኳን በደህና ተመለሱ", // TODO: confirm wording
    welcomeSubtitle: "የጥናት ጉዞዎን እና የXP ቦርሳዎን ለመቀጠል መረጃዎን ያስገቡ።", // TODO: confirm wording
    welcomeRedirect: "ወደ {target} ለመቀጠል ይግቡ።", // TODO: confirm wording
    welcomeContext: "{target} ን ለመክፈት ይግቡ።", // TODO: confirm wording
    continueGoogle: "በGoogle ይቀጥሉ", // TODO: confirm wording
    orEmail: "ወይም በኢሜል ይቀጥሉ", // TODO: confirm wording
    emailLabel: "ኢሜል አድራሻ", // TODO: confirm wording
    emailPlaceholder: "you@university.edu.et",
    emailEmptyError: "እባክዎ የኢሜል አድራሻዎን ያስገቡ።", // TODO: confirm wording
    emailInvalidError: "እባክዎ ትክክለኛ ኢሜል አድራሻ ያስገቡ።", // TODO: confirm wording
    passwordLabel: "የይለፍ ቃል", // TODO: confirm wording
    passwordPlaceholder: "የይለፍ ቃልዎን ያስገቡ", // TODO: confirm wording
    passwordEmptyError: "እባክዎ የይለፍ ቃልዎን ያስገቡ።", // TODO: confirm wording
    passwordShortError: "የይለፍ ቃል ቢያንስ 6 ፊደላት መሆን አለበት።", // TODO: confirm wording
    browserOnlyHint:
      "ይህን መለያ ከዚህ በፊት በዚህ መሣሪያ ላይ ከፍተው ከነበረ፣ በዚያው ኢሜይል እንደገና ይፍጠሩ፤ የጥናት ስብስቦችዎ እዚሁ ይቆያሉ።", // TODO: confirm wording
    showPassword: "የይለፍ ቃል አሳይ", // TODO: confirm wording
    hidePassword: "የይለፍ ቃል ደብቅ", // TODO: confirm wording
    capsLockOn: "Caps Lock በርቷል", // TODO: confirm wording
    forgotPassword: "የይለፍ ቃል ረሱ?", // TODO: confirm wording
    rememberMe: "በዚህ መሳሪያ አስታውሰኝ", // TODO: confirm wording
    clearSaved: "የተቀመጠውን አጥፋ", // TODO: confirm wording
    clearSavedAria: "የተቀመጠውን ኢሜል አጥፋ", // TODO: confirm wording
    signIn: "ግባ", // TODO: confirm wording
    signInToProfile: "ወደ ፕሮፋይል ግባ", // TODO: confirm wording
    signingIn: "በመግባት ላይ…", // TODO: confirm wording
    signedIn: "ገብተዋል — በመክፈት ላይ…", // TODO: confirm wording
    wrongCredentials: "ኢሜል ወይም የይለፍ ቃል ትክክል አይደለም።", // TODO: confirm wording
    unexpectedError: "ያልተጠበቀ ስህተት ተከስቷል። እባክዎ እንደገና ይሞክሩ።", // TODO: confirm wording
    agreePrefix: "በመቀጠል በእኛ", // TODO: confirm wording
    termsLink: "ውሎች", // TODO: confirm wording
    andWord: "እና", // TODO: confirm wording
    privacyLink: "የግላዊነት ፖሊሲ", // TODO: confirm wording
    payoutsModal: {
      title: "ክፍያ እንዴት እንደሚሰራ", // TODO: confirm wording
      subtitle: "የጥናት XP ን ወደ ብር ወይም USDT ለመቀየር ግልጽ ህጎች።", // TODO: confirm wording
      closeLabel: "ዝጋ", // TODO: confirm wording
      rateHeading: "ተመን እና ዝቅተኛ ወጪ", // TODO: confirm wording
      rateBody:
        "የዛሬው ተመን {rate} XP = 1 ብር ነው። ከ {minEtb} ብር ({minXp} XP) ጀምሮ በኢትዮጵያ ባንኮች/ቴሌብር ወይም ከ {minUsdt} USDT ጀምሮ በBinance ወጪ ያድርጉ።", // TODO: confirm wording
      timingHeading: "የማስኬጃ ጊዜ", // TODO: confirm wording
      timingBody: "እያንዳንዱ ጥያቄ ከመከፈሉ በፊት 'በግምገማ ላይ' ይላል፤ የጸደቁ ክፍያዎች ወደ መረጡት ባንክ ወይም ዋሌት ይላካሉ።", // TODO: confirm wording
      methodsHeading: "የሚደገፉ የክፍያ መንገዶች", // TODO: confirm wording
      methodsBody: "የኢትዮጵያ ንግድ ባንክ (CBE)፣ ቴሌብር፣ በጠቅላላ {bankCount} ባንኮችና ዋሌቶች እንዲሁም Binance USDT።", // TODO: confirm wording
      antiCheatHeading: "ፍትሃዊ ጥናት እና ፀረ-ማጭበርበር", // TODO: confirm wording
      antiCheatBody:
        "ለንባብ XP የሚሰጠው ለንቁ እና ለተረጋገጠ የጥናት ጊዜ ብቻ ነው። የማይንቀሳቀሱ ታቦች፣ ፈጣን ገጽ መቀየር ወይም አውቶሜትድ ፕሮግራሞች XP አያስገኙም።", // TODO: confirm wording
      viewRewards: "ሽልማቶችን ክፈት", // TODO: confirm wording
      done: "ተረድቻለሁ", // TODO: confirm wording
    },
  },
} as const;

export function formatLoginText(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? `{${key}}`));
}

export function getLoginCopy(lang: Lang) {
  return loginCopy[lang] ?? loginCopy.en;
}
