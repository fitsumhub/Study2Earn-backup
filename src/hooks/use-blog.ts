import { useCallback, useEffect, useState } from "react";

import {
  DEFAULT_BLOG_CONTROL,
  DEFAULT_POSTS,
  livePosts,
  processDueApprovals,
  readBlogControl,
  readPosts,
  slugifyTitle,
  subscribePosts,
  uniqueSlug,
  writePosts,
  type BlogControl,
  type BlogPost,
} from "@/lib/blog-store";

export type BlogInput = Omit<BlogPost, "id" | "updatedAt" | "views" | "slug"> & { slug?: string };

/** All posts (drafts included) with mutators — for the admin console. */
export function useBlogAdmin() {
  const [posts, setPosts] = useState<BlogPost[]>(DEFAULT_POSTS);

  useEffect(() => {
    const refresh = () => {
      processDueApprovals();
      setPosts(readPosts());
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    const unsub = subscribePosts(() => setPosts(readPosts()));
    return () => {
      window.clearInterval(timer);
      unsub();
    };
  }, []);

  const persist = useCallback((next: BlogPost[]) => {
    setPosts(next);
    writePosts(next);
  }, []);

  const addPost = useCallback(
    (input: BlogInput) => {
      if (!input.title.trim()) return { ok: false as const, error: "Title is required" };
      const all = readPosts();
      const post: BlogPost = {
        ...input,
        id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        slug: uniqueSlug(slugifyTitle(input.slug?.trim() || input.title), all),
        updatedAt: Date.now(),
        views: 0,
      };
      persist([post, ...all]);
      return { ok: true as const, post };
    },
    [persist],
  );

  const updatePost = useCallback(
    (id: string, input: BlogInput) => {
      if (!input.title.trim()) return { ok: false as const, error: "Title is required" };
      const all = readPosts();
      persist(
        all.map((p) =>
          p.id === id
            ? {
                ...p,
                ...input,
                slug: uniqueSlug(slugifyTitle(input.slug?.trim() || input.title), all, id),
                updatedAt: Date.now(),
              }
            : p,
        ),
      );
      return { ok: true as const };
    },
    [persist],
  );

  const deletePost = useCallback(
    (id: string) => persist(readPosts().filter((p) => p.id !== id)),
    [persist],
  );

  const duplicatePost = useCallback(
    (id: string) => {
      const all = readPosts();
      const src = all.find((p) => p.id === id);
      if (!src) return null;
      const copy: BlogPost = {
        ...src,
        id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: `${src.title} (copy)`,
        slug: uniqueSlug(`${src.slug}-copy`, all),
        status: "draft",
        featured: false,
        views: 0,
        updatedAt: Date.now(),
      };
      persist([copy, ...all]);
      return copy;
    },
    [persist],
  );

  const setStatus = useCallback(
    (id: string, status: BlogPost["status"]) => {
      persist(
        readPosts().map((p) =>
          p.id === id
            ? {
                ...p,
                status,
                updatedAt: Date.now(),
                publishedAt:
                  status === "published" && new Date(p.publishedAt).getTime() > Date.now()
                    ? new Date().toISOString()
                    : p.publishedAt,
              }
            : p,
        ),
      );
    },
    [persist],
  );

  const toggleFeatured = useCallback(
    (id: string) => {
      // Only one featured post at a time.
      persist(readPosts().map((p) => ({ ...p, featured: p.id === id ? !p.featured : false })));
    },
    [persist],
  );

  const approvePost = useCallback(
    (id: string) => {
      persist(
        readPosts().map((p) =>
          p.id === id
            ? {
                ...p,
                status: "published" as const,
                publishedAt: new Date().toISOString(),
                rejectReason: undefined,
                updatedAt: Date.now(),
              }
            : p,
        ),
      );
    },
    [persist],
  );

  const rejectPost = useCallback(
    (id: string, reason: string) => {
      persist(
        readPosts().map((p) =>
          p.id === id
            ? {
                ...p,
                status: "rejected" as const,
                rejectReason: reason.trim(),
                updatedAt: Date.now(),
              }
            : p,
        ),
      );
    },
    [persist],
  );

  const approveAllPending = useCallback(() => {
    const now = new Date().toISOString();
    let n = 0;
    persist(
      readPosts().map((p) => {
        if (p.status !== "pending") return p;
        n++;
        return { ...p, status: "published" as const, publishedAt: now, updatedAt: Date.now() };
      }),
    );
    return n;
  }, [persist]);

  const resetToDefaults = useCallback(() => persist(DEFAULT_POSTS), [persist]);

  return {
    posts,
    addPost,
    updatePost,
    deletePost,
    duplicatePost,
    setStatus,
    approvePost,
    rejectPost,
    approveAllPending,
    toggleFeatured,
    resetToDefaults,
  };
}

/** Posts visible to students right now. Re-evaluates every minute so scheduled posts go live. */
export function useLivePosts() {
  const [posts, setPosts] = useState<BlogPost[]>(() => livePosts(DEFAULT_POSTS));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const refresh = () => {
      processDueApprovals();
      setPosts(livePosts(readPosts()));
    };
    refresh();
    setLoaded(true);
    const timer = window.setInterval(refresh, 30_000);
    const unsub = subscribePosts(refresh);
    return () => {
      window.clearInterval(timer);
      unsub();
    };
  }, []);

  return { posts, loaded };
}

/** Live blog settings (admin on/off switch and rules for student posts). */
export function useBlogControl() {
  const [control, setControl] = useState<BlogControl>(DEFAULT_BLOG_CONTROL);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const refresh = () => setControl(readBlogControl());
    refresh();
    setLoaded(true);
    return subscribePosts(refresh);
  }, []);

  return { control, loaded };
}

/** A student's own posts, any status. */
export function useMyPosts(userId: string) {
  const [posts, setPosts] = useState<BlogPost[]>([]);

  useEffect(() => {
    const refresh = () => {
      processDueApprovals();
      setPosts(
        readPosts()
          .filter((p) => p.authorId === userId)
          .sort((a, b) => b.updatedAt - a.updatedAt),
      );
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    const unsub = subscribePosts(refresh);
    return () => {
      window.clearInterval(timer);
      unsub();
    };
  }, [userId]);

  return posts;
}
