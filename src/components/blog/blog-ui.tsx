import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Clock, Eye } from "lucide-react";
import { useState } from "react";

import { categoryStyle, formatPostDate, readMinutes, type BlogPost } from "@/lib/blog-store";
import { resolveMediaUrl } from "@/lib/media-store";
import { cn } from "@/lib/utils";

export function BlogCover({
  post,
  className,
  size = "md",
}: {
  post: Pick<BlogPost, "coverImage" | "category" | "title">;
  className?: string;
  size?: "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const src = resolveMediaUrl(post.coverImage);
  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }
  return (
    <div
      className={cn(
        "relative flex h-full w-full items-end overflow-hidden bg-gradient-to-br p-5",
        categoryStyle(post.category).gradient,
        className,
      )}
    >
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" />
      <span
        className={cn(
          "relative font-serif font-bold leading-tight text-white/90 line-clamp-3",
          size === "lg" ? "text-2xl sm:text-3xl" : "text-base",
        )}
      >
        {post.title}
      </span>
    </div>
  );
}

export function CategoryChip({ category }: { category: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
        categoryStyle(category).chip,
      )}
    >
      {category}
    </span>
  );
}

export function PostMeta({ post, showViews }: { post: BlogPost; showViews?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
      <span className="font-semibold text-slate-700 dark:text-slate-200">{post.author}</span>
      <span aria-hidden>·</span>
      <time dateTime={post.publishedAt}>{formatPostDate(post.publishedAt)}</time>
      <span aria-hidden>·</span>
      <span className="inline-flex items-center gap-1">
        <Clock className="size-3" />
        {readMinutes(post.content)} min read
      </span>
      {showViews && (
        <>
          <span aria-hidden>·</span>
          <span className="inline-flex items-center gap-1">
            <Eye className="size-3" />
            {post.views.toLocaleString()}
          </span>
        </>
      )}
    </div>
  );
}

export function PostCard({ post }: { post: BlogPost }) {
  return (
    <Link
      to="/blog/$slug"
      params={{ slug: post.slug }}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="aspect-[16/9] overflow-hidden">
        <BlogCover post={post} className="transition duration-500 group-hover:scale-105" />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <CategoryChip category={post.category} />
        <h3 className="font-serif text-lg font-bold leading-snug text-slate-900 transition-colors group-hover:text-sky-700 dark:text-white dark:group-hover:text-sky-300">
          {post.title}
        </h3>
        <p className="line-clamp-3 text-sm text-slate-600 dark:text-slate-400">{post.excerpt}</p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <PostMeta post={post} />
          <ArrowUpRight className="size-4 shrink-0 text-slate-400 transition group-hover:text-sky-600" />
        </div>
      </div>
    </Link>
  );
}
