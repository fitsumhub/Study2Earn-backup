import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useLiveRates } from "@/hooks/use-live-rates";
import {
  ArrowRight,
  Award,
  Bell,
  BookMarked,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Loader2,
  LogOut,
  Medal,
  Pencil,
  Shield,
  Sparkles,
  Star,
  Trophy,
  User,
  X,
  XCircle,
  Zap,
  FileCheck2,
  GraduationCap,
  QrCode,
  Palette,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { RequireAuthClient } from "@/components/require-auth-client";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { useCosmetics } from "@/hooks/use-cosmetics";
import { useExamProgress } from "@/hooks/use-exam-progress";
import { useNotificationPrefs } from "@/hooks/use-notification-prefs";
import { errorMessage, unwrap } from "@/lib/api/client";
import { changePasswordFn } from "@/lib/api/auth.functions";
import { LIMITS } from "@/lib/platform/constants";
import { STUDY_TRACK_LABELS, type StudyTrack } from "@/lib/auth-data";
import { DEFAULT_AVATAR_RING, GLOW_STYLES } from "@/lib/cosmetics-store";
import {
  deleteLocalFile,
  isLocalFileUrl,
  processImageFile,
  resolveMediaUrl,
  saveLocalFile,
} from "@/lib/media-store";
import { leaderboard } from "@/lib/mock-data";
import { useLeaderboard } from "@/hooks/use-leaderboard";
import { useReadingTime } from "@/hooks/use-reading-time";
import { useWallet } from "@/hooks/use-wallet";
import { useFrames } from "@/hooks/use-frames";
import { useEvaluatedCertificates } from "@/hooks/use-certificates-catalog";
import { generateCertificateCode } from "@/lib/certificate-data";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { DefaultStudentAvatar } from "@/components/frames/DefaultStudentAvatar";
import { cn } from "@/lib/utils";
import { AppearancePreference } from "@/components/theme/AppearancePreference";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile — Study2Earn" },
      {
        name: "description",
        content: "Your academic info, exam history, earnings, and account settings.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <SiteHeader />
      <RequireAuthClient redirectTo="/profile">
        <ProfileContent />
      </RequireAuthClient>
      <SiteFooter />
    </div>
  );
}

/* ── Achievement badge definitions ── */
type Badge = {
  id: string;
  label: string;
  desc: string;
  icon: typeof Star;
  color: string;
  earned: boolean;
  current: number;
  target: number;
};

function getBadges(
  examStats: { completed: number; totalAttempts: number; totalXp: number },
  readingSecs: number,
) {
  const badges: Badge[] = [
    {
      id: "first-exam",
      label: "First Exam",
      desc: "Completed your first mock exam",
      icon: CheckCircle2,
      color: "text-emerald-600 bg-emerald-50 border-emerald-200",
      earned: examStats.totalAttempts >= 1,
      current: examStats.totalAttempts,
      target: 1,
    },
    {
      id: "scholar",
      label: "Scholar",
      desc: "Passed 5 or more chapters",
      icon: Award,
      color: "text-blue-600 bg-blue-50 border-blue-200",
      earned: examStats.completed >= 5,
      current: examStats.completed,
      target: 5,
    },
    {
      id: "bookworm",
      label: "Bookworm",
      desc: "Read for at least 1 hour",
      icon: BookOpen,
      color: "text-purple-600 bg-purple-50 border-purple-200",
      earned: readingSecs >= 3600,
      current: readingSecs,
      target: 3600,
    },
    {
      id: "persistent",
      label: "Persistent",
      desc: "Attempted 10 or more exams",
      icon: Zap,
      color: "text-amber-600 bg-amber-50 border-amber-200",
      earned: examStats.totalAttempts >= 10,
      current: examStats.totalAttempts,
      target: 10,
    },
    {
      id: "earner",
      label: "Earner",
      desc: "Accumulated 200+ XP from exams",
      icon: Coins,
      color: "text-yellow-600 bg-yellow-50 border-yellow-200",
      earned: examStats.totalXp >= 200,
      current: examStats.totalXp,
      target: 200,
    },
    {
      id: "champion",
      label: "Champion",
      desc: "Completed 10 chapters",
      icon: Trophy,
      color: "text-orange-600 bg-orange-50 border-orange-200",
      earned: examStats.completed >= 10,
      current: examStats.completed,
      target: 10,
    },
  ];
  return badges;
}

function formatBadgeProgress(badge: Badge) {
  const current = Math.min(badge.current, badge.target);
  if (badge.id === "bookworm") {
    return `${Math.floor(current / 60)} / ${badge.target / 60} min`;
  }
  return `${current} / ${badge.target}`;
}

function ProfileContent() {
  const rates = useLiveRates();
  const { user, signOut, updateProfile } = useAuth();
  const navigate = useNavigate();
  const { getOverallStats, getRecentAttempts } = useExamProgress();
  const readingTime = useReadingTime();
  const wallet = useWallet();
  const { owned: ownedGlows, active: activeGlow, setActive: setActiveGlow } = useCosmetics();
  const { equipped: equippedFrame } = useFrames();
  const { activeCertificates, evaluatedCertificates } = useEvaluatedCertificates();

  const { prefs: notifs, togglePref: toggleNotif } = useNotificationPrefs();

  const photoInputRef = useRef<HTMLInputElement>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [idCopied, setIdCopied] = useState(false);

  const [editingAccount, setEditingAccount] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [universityDraft, setUniversityDraft] = useState("");
  const [departmentDraft, setDepartmentDraft] = useState("");
  const [trackDraft, setTrackDraft] = useState<StudyTrack | "none">("none");
  const [bioDraft, setBioDraft] = useState("");

  const [changingPassword, setChangingPassword] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const nationalRank = useLeaderboard("weekly").me?.rank ?? null;

  if (!user) return null;

  const examStats = getOverallStats();
  const recentAttempts = getRecentAttempts(5);
  // The XP badge counts what the server paid for exams.
  const badges = getBadges({ ...examStats, totalXp: wallet.examXp }, readingTime.totalSeconds);
  const earnedBadges = badges.filter((b) => b.earned).length;
  const nextBadge = badges
    .filter((b) => !b.earned)
    .sort((a, b) => b.current / b.target - a.current / a.target)[0];
  const userClaimedCerts = evaluatedCertificates.filter((c) => c.claimed).map((c) => c.template);
  const userUnlockedCerts = evaluatedCertificates
    .filter((c) => c.unlocked && !c.claimed)
    .map((c) => c.template);

  const handleSignOut = () => {
    signOut();
    void navigate({ to: "/login", search: { redirect: undefined, ref: undefined } });
  };

  const avatarInitials = user.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const avatarSrc = resolveMediaUrl(user.avatarUrl);

  async function handlePhotoChange(file: File | undefined) {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await processImageFile(file, { maxDim: 320 });
      const saved = saveLocalFile("img", dataUrl);
      if (!saved.ok) {
        toast.error(saved.error);
        return;
      }
      if (isLocalFileUrl(user!.avatarUrl)) deleteLocalFile(user!.avatarUrl);
      updateProfile({ avatarUrl: saved.pointer });
      toast.success("Profile photo updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not process the image");
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  }

  function handleCopyId() {
    navigator.clipboard
      .writeText(user!.id)
      .then(() => {
        setIdCopied(true);
        toast.success("Student ID copied");
        setTimeout(() => setIdCopied(false), 1500);
      })
      .catch(() => {
        toast.error("Couldn't copy — try selecting the ID manually");
      });
  }

  function handleRemovePhoto() {
    if (isLocalFileUrl(user!.avatarUrl)) deleteLocalFile(user!.avatarUrl);
    updateProfile({ avatarUrl: undefined });
    toast.success("Profile photo removed");
  }

  function startEditAccount() {
    setNameDraft(user!.name);
    setUniversityDraft(user!.university);
    setDepartmentDraft(user!.department ?? "");
    setTrackDraft(user!.studyTrack ?? "none");
    setBioDraft(user!.bio ?? "");
    setEditingAccount(true);
  }

  function saveAccount() {
    const name = nameDraft.trim();
    const university = universityDraft.trim();
    if (!name || !university) {
      toast.error("Name and university can't be empty");
      return;
    }
    updateProfile({
      name,
      university,
      department: departmentDraft.trim() || undefined,
      studyTrack: trackDraft === "none" ? undefined : trackDraft,
      bio: bioDraft.trim() || undefined,
    });
    setEditingAccount(false);
    toast.success("Profile updated");
  }

  function startChangePassword() {
    setCurrentPwd("");
    setNewPwd("");
    setConfirmPwd("");
    setChangingPassword(true);
  }

  // The password lives only on the server, which checks the current one and signs out
  // other devices.
  async function saveChangePassword() {
    if (newPwd.length < LIMITS.passwordMin) {
      toast.error(`New password must be at least ${LIMITS.passwordMin} characters`);
      return;
    }
    if (newPwd !== confirmPwd) {
      toast.error("New passwords don't match");
      return;
    }
    if (newPwd === currentPwd) {
      toast.error("New password must be different from your current password");
      return;
    }
    setSavingPassword(true);
    try {
      await unwrap(changePasswordFn({ data: { current: currentPwd, next: newPwd } }));
    } catch (e) {
      toast.error("Password not changed", { description: errorMessage(e) });
      return;
    } finally {
      setSavingPassword(false);
    }
    setChangingPassword(false);
    setCurrentPwd("");
    setNewPwd("");
    setConfirmPwd("");
    toast.success("Password updated", { description: "Other devices have been signed out." });
  }

  const withdrawableEtb = rates.toEtb(wallet.balance);

  const statCards = [
    {
      label: "XP Balance",
      value: wallet.balance.toLocaleString(),
      sub: `≈ ${withdrawableEtb} ETB withdrawable`,
      icon: Coins,
      color: "bg-amber-50 border-amber-200 text-amber-700",
      iconColor: "bg-amber-100 text-amber-600",
    },
    {
      label: "Chapters done",
      value: `${examStats.completed}`,
      sub: `of ${examStats.total} total · ${examStats.percent}%`,
      icon: CheckCircle2,
      color: "bg-blue-50 border-blue-200 text-blue-700",
      iconColor: "bg-blue-100 text-blue-600",
    },
    {
      label: "Reading time",
      value: readingTime.formatted,
      sub: `${readingTime.minutesToNextXp} min to +${readingTime.xpPerBlock} XP`,
      icon: Clock,
      color: "bg-green-50 border-green-200 text-green-700",
      iconColor: "bg-green-100 text-green-600",
    },
    {
      label: "Badges earned",
      value: `${earnedBadges}`,
      sub: `of ${badges.length} available`,
      icon: Award,
      color: "bg-purple-50 border-purple-200 text-purple-700",
      iconColor: "bg-purple-100 text-purple-600",
    },
  ];

  const xpSources = [
    { label: "Base account XP", value: wallet.baseXp, barClass: "[&>div]:bg-slate-400" },
    { label: "Exam rewards", value: wallet.examXp, barClass: "[&>div]:bg-brand-gold" },
    { label: "Reading bonus", value: wallet.libraryXp, barClass: "[&>div]:bg-green-500" },
    { label: "Referrals", value: wallet.referralXp, barClass: "[&>div]:bg-purple-500" },
  ];
  const totalXp = wallet.lifetimeEarned || 1;

  return (
    <main className="flex-1">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-12">
        {/* ── Profile header ── */}
        <header className="mb-10 flex flex-col sm:flex-row items-start sm:items-center gap-6 section-enter">
          <div className="relative shrink-0">
            {equippedFrame ? (
              <ProfileFrameAvatar
                initials={avatarInitials}
                avatarUrl={avatarSrc}
                frameId={equippedFrame}
                size="lg"
                equipped
              />
            ) : (
              <div
                className={cn(
                  "size-24 rounded-full bg-gradient-to-br from-brand-navy to-brand-gold ring-4 ring-offset-4 ring-offset-slate-50 flex items-center justify-center overflow-hidden",
                  activeGlow
                    ? cn(GLOW_STYLES[activeGlow].ring, GLOW_STYLES[activeGlow].shadow)
                    : cn(DEFAULT_AVATAR_RING, "shadow-xl shadow-brand-navy/20"),
                )}
              >
                {avatarSrc ? (
                  <img src={avatarSrc} alt={user.name} className="size-full object-cover" />
                ) : (
                  <DefaultStudentAvatar
                    initials={avatarInitials}
                    showInitials
                    className="size-full"
                  />
                )}
              </div>
            )}
            {examStats.completed >= 5 && (
              <span className="absolute -top-1 -right-1 size-7 rounded-full bg-brand-gold border-2 border-white grid place-items-center shadow">
                <Star className="size-3.5 fill-white text-white" />
              </span>
            )}
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={uploadingPhoto}
              aria-label="Change profile photo"
              title="Change profile photo"
              className="absolute -bottom-1 -right-1 size-8 rounded-full bg-brand-navy text-white border-2 border-white shadow grid place-items-center hover:bg-brand-navy/90 transition disabled:opacity-60"
            >
              {uploadingPhoto ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Camera className="size-3.5" />
              )}
            </button>
            {avatarSrc && !uploadingPhoto && (
              <button
                type="button"
                onClick={handleRemovePhoto}
                aria-label="Remove profile photo"
                title="Remove photo"
                className="absolute -bottom-1 -left-1 size-6 rounded-full bg-white text-slate-400 border-2 border-slate-100 shadow grid place-items-center hover:text-red-500 hover:border-red-200 transition"
              >
                <X className="size-3" />
              </button>
            )}
            <input
              id="profile-photo-upload"
              name="profilePhoto"
              aria-label="Upload profile photo"
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handlePhotoChange(e.target.files?.[0])}
            />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-serif text-3xl md:text-4xl font-bold text-brand-navy">
              {user.name}
            </h1>
            <p className="mt-1 text-slate-500 text-sm">
              {user.university}
              {user.department ? ` · ${user.department}` : ""} · {user.email}
            </p>
            {user.bio && (
              <p className="mt-1 text-slate-600 text-xs italic line-clamp-2">"{user.bio}"</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand-gold/10 text-brand-gold font-bold rounded-full text-xs border border-brand-gold/20">
                <Coins className="size-3" />
                {wallet.balance.toLocaleString()} XP
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 font-bold rounded-full text-xs border border-emerald-200">
                <Trophy className="size-3" />
                {examStats.completed} chapters passed
              </span>
              {nationalRank && (
                <Link
                  to="/leaderboard"
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 font-bold rounded-full text-xs border border-blue-200 hover:bg-blue-100 transition"
                >
                  <Medal className="size-3" />#{nationalRank} this week
                </Link>
              )}
              <button
                type="button"
                onClick={handleCopyId}
                title="Copy student ID"
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 bg-white px-2.5 py-1 rounded-full font-mono border border-slate-100 hover:border-slate-200 hover:text-slate-600 transition"
              >
                {idCopied ? (
                  <Check className="size-3 text-emerald-500" />
                ) : (
                  <Copy className="size-3" />
                )}
                {user.id}
              </button>
            </div>
            {ownedGlows.length > 0 && (
              <div className="mt-3 flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Glow
                </span>
                <button
                  type="button"
                  onClick={() => setActiveGlow(null)}
                  className={cn(
                    "size-5 rounded-full border-2 border-dashed border-slate-300 bg-white transition",
                    !activeGlow && "ring-2 ring-offset-2 ring-slate-400",
                  )}
                  aria-label="No glow"
                  title="No glow"
                />
                {ownedGlows.map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    onClick={() => setActiveGlow(theme)}
                    className={cn(
                      "size-5 rounded-full transition",
                      GLOW_STYLES[theme].dot,
                      activeGlow === theme && "ring-2 ring-offset-2 ring-brand-navy",
                    )}
                    aria-label={GLOW_STYLES[theme].label}
                    title={GLOW_STYLES[theme].label}
                  />
                ))}
              </div>
            )}
          </div>
          <Link
            to="/rewards"
            className="shrink-0 bg-brand-navy text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-brand-navy/90 transition shadow-sm"
          >
            Redeem XP →
          </Link>
        </header>

        {/* ── Getting started (new users only) ── */}
        {examStats.totalAttempts === 0 && readingTime.totalSeconds === 0 && (
          <div className="mb-8 rounded-2xl border border-brand-gold/30 bg-gradient-to-br from-brand-gold/5 to-amber-50/30 p-6 section-enter">
            <div className="flex items-center gap-3 mb-5">
              <div className="size-9 rounded-xl bg-brand-gold/20 grid place-items-center">
                <Sparkles className="size-5 text-brand-gold" />
              </div>
              <div>
                <p className="font-semibold text-brand-navy">Get started — earn your first XP</p>
                <p className="text-xs text-slate-500">
                  Complete these three steps to unlock rewards
                </p>
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {[
                {
                  to: "/library",
                  icon: BookOpen,
                  color: "bg-blue-50 border-blue-100 text-blue-700",
                  label: "1. Read a textbook",
                  sub: "50 XP every 30 minutes",
                },
                {
                  to: "/exams",
                  icon: Trophy,
                  color: "bg-violet-50 border-violet-100 text-violet-700",
                  label: "2. Take a mock exam",
                  sub: "Up to 75 XP per chapter",
                },
                {
                  to: "/rewards",
                  icon: Coins,
                  color: "bg-amber-50 border-amber-100 text-amber-700",
                  label: "3. Redeem your XP",
                  sub: `${rates.rate} XP = 1 ETB`,
                },
              ].map((step) => (
                <Link
                  key={step.to}
                  to={step.to}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl border p-4 transition-all hover:shadow-sm hover:-translate-y-0.5",
                    step.color,
                  )}
                >
                  <step.icon className="size-5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm">{step.label}</p>
                    <p className="text-[11px] opacity-70">{step.sub}</p>
                  </div>
                  <ArrowRight className="size-3.5 opacity-0 group-hover:opacity-60 transition-opacity shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* ── Quick stats ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {statCards.map((s) => (
            <div
              key={s.label}
              className={cn("rounded-2xl border p-4 flex flex-col gap-2", s.color)}
            >
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wider opacity-60">
                  {s.label}
                </p>
                <div className={cn("size-7 rounded-full grid place-items-center", s.iconColor)}>
                  <s.icon className="size-3.5" />
                </div>
              </div>
              <p className="font-serif text-2xl font-bold">{s.value}</p>
              <p className="text-[11px] opacity-70">{s.sub}</p>
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* ── XP Breakdown ── */}
          <Card title="XP Breakdown" icon={Zap}>
            <div className="space-y-3 pt-1">
              {xpSources.map((src) => (
                <div key={src.label}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-slate-600">{src.label}</span>
                    <span className="text-xs font-bold text-slate-800 tabular-nums">
                      {src.value.toLocaleString()} XP
                    </span>
                  </div>
                  <Progress
                    value={Math.round((src.value / totalXp) * 100)}
                    className={cn("h-1.5", src.barClass)}
                  />
                </div>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Lifetime earned
              </span>
              <span className="font-serif text-lg font-bold text-brand-navy">
                {wallet.lifetimeEarned.toLocaleString()} XP
              </span>
            </div>
            {wallet.redeemedXp > 0 && (
              <div className="flex items-center justify-between mt-1">
                <span className="text-xs text-slate-400">Already redeemed</span>
                <span className="text-xs font-semibold text-slate-500">
                  −{wallet.redeemedXp.toLocaleString()} XP
                </span>
              </div>
            )}
          </Card>

          {/* ── Recent exam activity ── */}
          <Card title="Recent Exams" icon={Trophy}>
            {recentAttempts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <BookMarked className="size-8 text-slate-200 mb-3" />
                <p className="text-sm text-slate-400">No exams yet</p>
                <Link
                  to="/exams"
                  className="mt-3 text-xs font-semibold text-brand-navy hover:underline"
                >
                  Start your first mock exam →
                </Link>
              </div>
            ) : (
              <div className="space-y-1">
                {recentAttempts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50 transition-colors"
                  >
                    {a.passed ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="size-4 shrink-0 text-red-400" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {a.chapterTitle}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">{a.courseName}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          "text-[10px] font-bold px-1.5 py-0.5 rounded",
                          a.score >= 80
                            ? "bg-green-50 text-green-700 border border-green-200"
                            : a.score >= 60
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-red-50 text-red-700 border border-red-200",
                        )}
                      >
                        {a.score}%
                      </span>
                      <span className="text-[10px] font-semibold text-brand-gold tabular-nums">
                        +{a.xp} XP
                      </span>
                    </div>
                  </div>
                ))}
                <div className="pt-2 text-center">
                  <Link
                    to="/exams"
                    className="text-xs font-semibold text-brand-navy hover:underline"
                  >
                    View all exams →
                  </Link>
                </div>
              </div>
            )}
          </Card>

          {/* ── Reading progress ── */}
          <Card title="Reading Progress" icon={BookOpen}>
            <div className="flex items-center gap-4 mb-4 pt-1">
              <div className="relative size-16 shrink-0">
                <svg viewBox="0 0 64 64" className="size-full -rotate-90">
                  <circle cx="32" cy="32" r="26" fill="none" stroke="#e2e8f0" strokeWidth="6" />
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="#d97706"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 26}`}
                    strokeDashoffset={`${2 * Math.PI * 26 * (1 - readingTime.progressPercent / 100)}`}
                    className="transition-all duration-700"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xs font-bold text-brand-navy leading-none">
                    {readingTime.progressPercent}%
                  </span>
                </div>
              </div>
              <div>
                <p className="font-serif text-xl font-bold text-brand-navy">
                  {readingTime.formatted}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {readingTime.minutesToNextXp} min to the next +{readingTime.xpPerBlock} XP
                </p>
              </div>
            </div>
            <Progress value={readingTime.progressPercent} className="h-1.5 [&>div]:bg-brand-gold" />
            <p className="mt-2 text-[11px] text-slate-400 text-center">
              Every {readingTime.blockMinutes} verified minutes earns {readingTime.xpPerBlock} XP
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100">
              <Link
                to="/library"
                className="flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-brand-navy/5 text-brand-navy text-xs font-semibold hover:bg-brand-navy/10 transition"
              >
                <BookOpen className="size-3.5" />
                Open Library
              </Link>
            </div>
          </Card>

          {/* ── Achievement badges ── */}
          <Card title="Achievements" icon={Award}>
            <p className="text-xs text-slate-400 mb-4">
              {earnedBadges} of {badges.length} earned
            </p>
            <div className="grid grid-cols-3 gap-2">
              {badges.map((badge) => (
                <div
                  key={badge.id}
                  title={badge.desc}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-all",
                    badge.earned
                      ? badge.color
                      : "bg-slate-50 border-slate-100 text-slate-300 grayscale",
                  )}
                >
                  <div
                    className={cn(
                      "size-8 rounded-full grid place-items-center",
                      badge.earned ? "opacity-100" : "opacity-30",
                    )}
                  >
                    <badge.icon className="size-4" />
                  </div>
                  <span className="text-[10px] font-bold leading-tight">{badge.label}</span>
                </div>
              ))}
            </div>
            {nextBadge && (
              <div className="mt-4 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Next: {nextBadge.label}
                  </span>
                  <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                    {formatBadgeProgress(nextBadge)}
                  </span>
                </div>
                <Progress
                  value={Math.min(100, Math.round((nextBadge.current / nextBadge.target) * 100))}
                  className="h-1.5 [&>div]:bg-brand-gold"
                />
              </div>
            )}
          </Card>

          {/* ── Academic Honors & Official Credentials ── */}
          <Card title="Academic Honors & Credentials" icon={GraduationCap}>
            <div className="flex items-center justify-between mb-3 pt-1">
              <p className="text-xs text-slate-500">
                {userClaimedCerts.length} of {activeCertificates.length} credentials claimed &
                verified
              </p>
              <Link
                to="/certificates"
                className="text-xs font-bold text-brand-navy hover:underline decoration-brand-gold underline-offset-2 flex items-center gap-1"
              >
                <span>Browse All</span>
                <ArrowRight className="size-3" />
              </Link>
            </div>

            {userClaimedCerts.length > 0 ? (
              <div className="space-y-2.5">
                {userClaimedCerts.map((cert) => {
                  const serialCode = generateCertificateCode(cert.id, user.id);
                  return (
                    <div
                      key={cert.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="size-8 rounded-lg grid place-items-center shrink-0 border shadow-xs"
                          style={{
                            backgroundColor: "#fff",
                            borderColor: cert.themeColor.accent,
                          }}
                        >
                          <Award className="size-4" style={{ color: cert.themeColor.accent }} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-brand-navy truncate">{cert.title}</p>
                          <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
                            <span className="text-emerald-700 font-bold bg-emerald-100 px-1.5 py-0.2 rounded text-[9px]">
                              Verified
                            </span>
                            <span>{serialCode}</span>
                          </div>
                        </div>
                      </div>

                      <Link
                        to="/certificates"
                        search={{ cert: serialCode }}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-navy text-white px-2.5 py-1 text-xs font-semibold hover:bg-brand-navy/90 transition shadow-2xs shrink-0"
                      >
                        <FileCheck2 className="size-3" />
                        <span>Print</span>
                      </Link>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center space-y-2">
                <div className="mx-auto size-10 rounded-full bg-amber-50 text-brand-gold grid place-items-center">
                  <Award className="size-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-700">No Credentials Claimed Yet</p>
                  <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                    {userUnlockedCerts.length > 0
                      ? `You have ${userUnlockedCerts.length} certificate(s) unlocked and ready to claim!`
                      : "Complete study reading hours and exit exams to unlock your first certificate."}
                  </p>
                </div>
                <Link
                  to="/certificates"
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-gold text-[color:var(--accent-foreground,#0f172a)] font-bold px-3 py-1 text-xs shadow-xs hover:brightness-105 transition"
                >
                  {userUnlockedCerts.length > 0
                    ? "Claim Unlocked Certificates →"
                    : "View Requirements →"}
                </Link>
              </div>
            )}
          </Card>

          {/* ── Account info ── */}
          <Card title="Account" icon={User}>
            {editingAccount ? (
              <div className="space-y-3.5 pt-1 pb-1">
                <div className="space-y-1.5">
                  <Label htmlFor="profile-name" className="text-xs font-semibold text-slate-500">
                    Full name
                  </Label>
                  <Input
                    id="profile-name"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Your full name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="profile-university"
                    className="text-xs font-semibold text-slate-500"
                  >
                    University
                  </Label>
                  <Input
                    id="profile-university"
                    value={universityDraft}
                    onChange={(e) => setUniversityDraft(e.target.value)}
                    placeholder="Your university"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="profile-department"
                    className="text-xs font-semibold text-slate-500"
                  >
                    Department / Major
                  </Label>
                  <Input
                    id="profile-department"
                    value={departmentDraft}
                    onChange={(e) => setDepartmentDraft(e.target.value)}
                    placeholder="e.g. Software Engineering, Medicine, Pre-Engineering"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-500">Study track</Label>
                  <Select
                    value={trackDraft}
                    onValueChange={(v) => setTrackDraft(v as StudyTrack | "none")}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not set</SelectItem>
                      <SelectItem value="natural">Natural Science</SelectItem>
                      <SelectItem value="social">Social Science</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="profile-bio" className="text-xs font-semibold text-slate-500">
                    Bio / Goal
                  </Label>
                  <Input
                    id="profile-bio"
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    placeholder="Short academic bio or study goal"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Button size="sm" onClick={saveAccount} className="gap-1.5">
                    <Check className="size-3.5" />
                    Save
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditingAccount(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <Field label="Full name" value={user.name} />
                <Field label="Email" value={user.email} />
                <Field label="University" value={user.university} />
                <Field label="Department / Major" value={user.department ?? "General Freshman"} />
                <Field
                  label="Study track"
                  value={user.studyTrack ? STUDY_TRACK_LABELS[user.studyTrack] : "Not set"}
                />
                {user.bio && <Field label="Bio" value={user.bio} />}
                <Field label="Student ID" value={user.id} />
                <div className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Study goal
                  </span>
                  <span className="text-sm font-medium text-slate-700">60 min / day</span>
                </div>
                <button
                  type="button"
                  onClick={startEditAccount}
                  className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-brand-navy hover:underline"
                >
                  <Pencil className="size-3.5" />
                  Edit profile
                </button>
              </>
            )}
          </Card>

          {/* ── Appearance ── */}
          <Card title="Appearance" icon={Palette}>
            <AppearancePreference />
          </Card>

          {/* ── Notifications ── */}
          <Card title="Notifications" icon={Bell}>
            {(
              [
                ["dailyReminder", "Daily study reminder"],
                ["streakWarning", "Streak warning"],
                ["newExam", "New exam released"],
                ["leaderboard", "Leaderboard rank changes"],
                ["rewards", "Withdrawal & reward updates"],
              ] as [keyof typeof notifs, string][]
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0 cursor-pointer select-none group"
              >
                <span className="text-sm font-medium text-slate-700 group-hover:text-slate-900 transition-colors">
                  {label}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-label={label}
                  aria-checked={notifs[key]}
                  onClick={() => toggleNotif(key)}
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2",
                    notifs[key] ? "bg-brand-gold" : "bg-slate-200",
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none block size-4 rounded-full bg-white shadow-lg transition-transform",
                      notifs[key] ? "translate-x-4" : "translate-x-0",
                    )}
                  />
                </button>
              </label>
            ))}
          </Card>

          {/* ── Security ── */}
          <Card title="Security" icon={Shield}>
            {changingPassword ? (
              <div className="space-y-3.5 py-3 border-b border-slate-100">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="current-password"
                    className="text-xs font-semibold text-slate-500"
                  >
                    Current password
                  </Label>
                  <Input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-password" className="text-xs font-semibold text-slate-500">
                    New password
                  </Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder={`At least ${LIMITS.passwordMin} characters`}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="confirm-new-password"
                    className="text-xs font-semibold text-slate-500"
                  >
                    Confirm new password
                  </Label>
                  <Input
                    id="confirm-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => void saveChangePassword()}
                    disabled={savingPassword}
                    className="gap-1.5"
                  >
                    <Check className="size-3.5" />
                    {savingPassword ? "Saving…" : "Update password"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setChangingPassword(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={startChangePassword}
                className="flex w-full items-center justify-between py-3 border-b border-slate-100 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors rounded-lg px-2 -mx-2"
              >
                <span>Change password</span>
                <ArrowRight className="size-3.5 text-slate-400" />
              </button>
            )}
            <button
              type="button"
              className="flex w-full items-center justify-between py-3 border-b border-slate-100 text-sm font-medium text-slate-300 cursor-not-allowed"
              disabled
            >
              <span>Two-factor authentication</span>
              <span className="text-[10px] font-bold uppercase tracking-wide bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded">
                Soon
              </span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center gap-2 py-3 border-b border-slate-100 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors rounded-lg px-2 -mx-2"
            >
              <LogOut className="size-4" />
              Sign out
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-2 py-3 text-sm font-medium text-slate-300 cursor-not-allowed mt-1"
              disabled
            >
              <Shield className="size-4" />
              <span>Delete account</span>
              <span className="ml-auto text-[10px] font-bold uppercase tracking-wide bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded">
                Soon
              </span>
            </button>
          </Card>
        </div>
      </div>
    </main>
  );
}

function Card({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof User;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-white border border-slate-100 p-6 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center gap-2 mb-5">
        <div className="size-8 rounded-lg bg-brand-navy/5 grid place-items-center">
          <Icon className="size-4 text-brand-navy" />
        </div>
        <h2 className="font-serif text-xl font-bold text-brand-navy">{title}</h2>
      </div>
      <div>{children}</div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0">
      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</span>
      <span className="text-sm font-medium text-slate-700">{value}</span>
    </div>
  );
}
