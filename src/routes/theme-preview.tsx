/**
 * A sheet of the app's real components, for checking a theme at a glance (used by the theme
 * studio preview). Public but not indexed; it shows sample data only.
 */
import { createFileRoute } from "@tanstack/react-router";
import {
  Bell,
  CheckCircle2,
  Coins,
  Flame,
  Lock,
  Medal,
  Trophy,
  Wallet,
  XCircle,
} from "lucide-react";

import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/theme-preview")({
  head: () => ({
    meta: [
      { title: "Theme components | Study2Earn" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ThemeSheet,
});

const COURSES = [
  { name: "General Physics", done: 72 },
  { name: "Emerging Technologies", done: 45 },
  { name: "Communicative English", done: 90 },
];

function ThemeSheet() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 sm:px-6">
        <section className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
            Components sheet
          </p>
          <h1 className="font-serif text-3xl font-bold">Master your exams. Earn your future.</h1>
          <p className="max-w-2xl text-slate-600 dark:text-slate-400">
            Buttons, cards, the exam interface, wallet, leaderboard, notifications and forms in the
            current theme.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button>Primary action</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <button
              type="button"
              className="rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-sky-500/20"
            >
              Gradient button
            </button>
            <button
              type="button"
              className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white"
            >
              Brand button
            </button>
            <Badge>New</Badge>
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-gold/10 px-2.5 py-1 text-xs font-bold text-brand-gold">
              <Coins className="size-3" /> 1,240 XP
            </span>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3" aria-label="Course cards">
          {COURSES.map((c) => (
            <Card key={c.name} className="card-lift rounded-2xl">
              <CardHeader>
                <div className="mb-2 h-20 rounded-xl bg-gradient-to-br from-sky-500 to-blue-700" />
                <CardTitle className="font-serif text-base">{c.name}</CardTitle>
                <CardDescription>12 chapters · mock exams included</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <Progress value={c.done} className="h-2" />
                <p className="text-xs text-slate-500">{c.done}% complete</p>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            aria-label="Exam interface"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Question 7 of 40</span>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                24:10 left
              </span>
            </div>
            <p className="mt-3 font-serif text-lg font-bold">
              Which quantity stays constant for an object in uniform circular motion?
            </p>
            <div className="mt-4 space-y-2">
              {["Velocity", "Speed", "Acceleration", "Momentum"].map((o, i) => (
                <div
                  key={o}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-sm ${i === 1 ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10" : i === 0 ? "border-rose-300 bg-rose-50 dark:bg-rose-500/10" : "border-slate-200 dark:border-slate-700"}`}
                >
                  <span className="grid size-6 place-items-center rounded-full bg-slate-100 text-xs font-bold dark:bg-slate-800">
                    {"ABCD"[i]}
                  </span>
                  <span className="flex-1">{o}</span>
                  {i === 1 && <CheckCircle2 className="size-4 text-emerald-600" />}
                  {i === 0 && <XCircle className="size-4 text-rose-500" />}
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-between">
              <Button variant="outline">Previous</Button>
              <Button>Next question</Button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl bg-gradient-to-br from-brand-navy to-blue-800 p-5 text-white shadow-md">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider opacity-80">
                <Wallet className="size-4" /> Wallet
              </p>
              <p className="mt-2 font-serif text-3xl font-bold">4,820 XP</p>
              <p className="text-sm opacity-80">≈ 602 ETB withdrawable</p>
              <button
                type="button"
                className="mt-3 rounded-lg bg-brand-gold px-3 py-1.5 text-sm font-bold text-slate-950"
              >
                Withdraw
              </button>
            </div>
            <div
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              aria-label="Leaderboard"
            >
              <p className="mb-2 flex items-center gap-2 text-sm font-bold">
                <Trophy className="size-4 text-brand-gold" /> Leaderboard
              </p>
              {["Hanna D.", "Yonas B.", "Selamawit T."].map((n, i) => (
                <div
                  key={n}
                  className="flex items-center gap-3 border-b border-slate-100 py-2 text-sm last:border-0 dark:border-slate-800"
                >
                  <span className="grid size-6 place-items-center rounded-full bg-brand-gold/15 text-xs font-bold text-brand-gold">
                    {i + 1}
                  </span>
                  <span className="flex-1">{n}</span>
                  <Medal className="size-4 text-sky-600" />
                  <span className="font-mono text-xs font-bold">
                    {[6410, 5980, 4820][i].toLocaleString()} XP
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2" aria-label="Notifications">
            <p className="text-sm font-bold">Notifications</p>
            {[
              [Flame, "7-day streak! +250 XP", "bg-orange-50 text-orange-900 border-orange-200"],
              [Bell, "A new mock exam is available", "bg-sky-50 text-sky-900 border-sky-200"],
              [Lock, "Sign in to save your progress", "bg-white text-slate-700 border-slate-200"],
            ].map(([Icon, text, tone]) => {
              const I = Icon as typeof Bell;
              return (
                <div
                  key={text as string}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-sm ${tone as string} dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200`}
                >
                  <I className="size-4" /> {text as string}
                </div>
              );
            })}
          </div>
          <div
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            aria-label="Forms"
          >
            <Tabs defaultValue="a">
              <TabsList>
                <TabsTrigger value="a">Flashcards</TabsTrigger>
                <TabsTrigger value="b">Smart notes</TabsTrigger>
              </TabsList>
              <TabsContent
                value="a"
                className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm dark:border-slate-700"
              >
                Tap to flip: What is kinetic energy?
              </TabsContent>
              <TabsContent value="b" className="text-sm">
                Key ideas from your material appear here.
              </TabsContent>
            </Tabs>
            <Input placeholder="Search courses" aria-label="Search courses" />
            <label className="flex items-center justify-between text-sm">
              Daily reminder <Switch defaultChecked aria-label="Daily reminder" />
            </label>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" className="w-full">
                  Open a dialog
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="font-serif">Submit your exam?</DialogTitle>
                  <DialogDescription>You answered 38 of 40 questions.</DialogDescription>
                </DialogHeader>
                <div className="flex justify-end gap-2">
                  <Button variant="outline">Keep working</Button>
                  <Button>Submit</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
