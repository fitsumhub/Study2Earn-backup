/** Admin editor for the animated scenes at the top of the homepage. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2 } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import { HeroStage } from "@/components/home/HeroStage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { errorMessage, unwrap } from "@/lib/api/client";
import { createDraftStore } from "@/lib/draft-store";
import { getStudioSettingsFn, updateSettingsFn } from "@/lib/api/cms.functions";
import { uploadFile } from "@/lib/api/upload-client";
import {
  HERO_SCENE_IDS,
  HERO_SCENE_NAMES,
  HERO_SHOWCASES,
  type HeroCard,
  type HeroSceneId,
  type HeroShowcase,
} from "@/lib/platform/hero-card";

const KEY = ["s2e", "admin", "home-hero"] as const;

const drafts = createDraftStore<HeroCard>();

/** The hero's published value, unsaved edits and the actions on them. */
export function useHeroDraft() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: async () => (await unwrap(getStudioSettingsFn()))["home.hero"] as unknown as HeroCard,
    retry: false,
  });
  const edited = drafts.use();
  const [saving, setSaving] = useState(false);
  const draft = edited ?? query.data ?? null;

  const update = useCallback(
    (change: (card: HeroCard) => HeroCard) => {
      const published = qc.getQueryData<HeroCard>(KEY);
      const current = drafts.get() ?? published;
      if (!current) return;
      const next = change(current);
      drafts.set(JSON.stringify(next) === JSON.stringify(published) ? null : next);
    },
    [qc],
  );

  const save = useCallback(async () => {
    const sent = drafts.get();
    if (!sent) return true;
    setSaving(true);
    try {
      await unwrap(updateSettingsFn({ data: { key: "home.hero", patch: sent } }));
      qc.setQueryData(KEY, sent);
      if (drafts.get() === sent) drafts.set(null);
      return true;
    } catch (e) {
      toast.error("Homepage scenes not saved", { description: errorMessage(e) });
      return false;
    } finally {
      setSaving(false);
    }
  }, [qc]);

  const discard = useCallback(() => drafts.set(null), []);

  return { query, draft, update, dirty: !!edited, saving, save, discard };
}

const showcaseName = (id: HeroShowcase) =>
  id === "rotate" ? "All 5 in turn (automatic)" : HERO_SCENE_NAMES[id];

/** Pick what the homepage shows, and edit each scene. */
function SceneDesigner({ hero }: { hero: ReturnType<typeof useHeroDraft> }) {
  const { draft, update } = hero;
  const [chosen, setChosen] = useState<HeroSceneId>("student");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!draft) return null;

  const editing = HERO_SCENE_IDS.includes(draft.showcase as HeroSceneId)
    ? (draft.showcase as HeroSceneId)
    : chosen;
  const current = draft.scenes.find((s) => s.id === editing)!;
  const patchScene = (p: Partial<typeof current>) =>
    update((d) => ({
      ...d,
      scenes: d.scenes.map((s) => (s.id === editing ? { ...s, ...p } : s)),
    }));

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const up = await uploadFile(file, "media-image", { alt: current.title });
      patchScene({ imageUrl: up.url });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-sm font-semibold">What the panel shows</p>
        <div role="radiogroup" aria-label="What the panel shows" className="flex flex-wrap gap-2">
          {HERO_SHOWCASES.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={draft.showcase === id}
              onClick={() => update((d) => ({ ...d, showcase: id }))}
              className={cn(
                "rounded-xl border px-3 py-2 text-xs font-semibold transition-colors",
                draft.showcase === id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:bg-muted",
              )}
            >
              {showcaseName(id)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Switch
          id="hero-no-background"
          checked={!draft.background}
          onCheckedChange={(off) => update((d) => ({ ...d, background: !off }))}
        />
        <Label htmlFor="hero-no-background">
          No background (the students sit directly on the page)
        </Label>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-border">
            <HeroStage
              hero={{ showcase: editing, scenes: draft.scenes, background: draft.background }}
              className="sm:h-[540px]"
            />
          </div>
          <p className="text-xs text-muted-foreground">Preview of {HERO_SCENE_NAMES[editing]}.</p>
        </div>

        <div className="space-y-3">
          {draft.showcase === "rotate" && (
            <div className="grid gap-1.5">
              <Label htmlFor="scene-pick">Scene to edit</Label>
              <select
                id="scene-pick"
                value={editing}
                onChange={(e) => setChosen(e.target.value as HeroSceneId)}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                {HERO_SCENE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {HERO_SCENE_NAMES[id]}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="scene-title">Title</Label>
            <Input
              id="scene-title"
              value={current.title}
              maxLength={60}
              onChange={(e) => patchScene({ title: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="scene-title-am">Amharic line</Label>
            <Input
              id="scene-title-am"
              lang="am"
              value={current.titleAm}
              maxLength={60}
              onChange={(e) => patchScene({ titleAm: e.target.value })}
            />
          </div>
          {current.points.map((point, i) => (
            <div key={i} className="grid gap-1.5">
              <Label htmlFor={`scene-point-${i}`}>Point {i + 1}</Label>
              <Input
                id={`scene-point-${i}`}
                value={point}
                maxLength={80}
                onChange={(e) => {
                  const points = [...current.points] as typeof current.points;
                  points[i] = e.target.value;
                  patchScene({ points });
                }}
              />
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => void upload(e.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ImagePlus className="size-4" />
              )}
              Replace artwork
            </Button>
            {current.imageUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => patchScene({ imageUrl: "" })}
              >
                Use built-in artwork
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            A square image with a transparent background looks best.
          </p>
        </div>
      </div>
    </div>
  );
}

export function HeroCardManager({ hero }: { hero: ReturnType<typeof useHeroDraft> }) {
  return (
    <Card className="admin-3d-card rounded-2xl bg-card">
      <CardHeader>
        <CardTitle className="font-serif text-lg">Homepage hero scenes</CardTitle>
        <CardDescription>
          The animated student and graduation scenes at the top of the homepage.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {hero.query.isError ? (
          <p className="text-sm text-destructive">{errorMessage(hero.query.error)}</p>
        ) : !hero.draft ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : (
          <SceneDesigner hero={hero} />
        )}
      </CardContent>
    </Card>
  );
}
