"use client";

import type { CourseResource } from "@mschools/types";
import { useMutation, useQuery } from "@tanstack/react-query";
import Markdown from "react-markdown";
import { Button } from "@/components/ui/button";
import { Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { resourceTypeLabel } from "@/lib/labels";

interface LessonContentProps {
  content: string | null;
  resources: CourseResource[];
}

export function LessonContent({ content, resources }: LessonContentProps) {
  return (
    <>
      {content && (
        <div className="grid gap-3 text-sm leading-6 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_ul]:list-disc [&_ul]:pl-5">
          {/* HTML is not rendered. Pictures are added as materials, not from other websites. */}
          <Markdown
            disallowedElements={["img"]}
            components={{
              a: ({ href, children }) => (
                <a href={href} target="_blank" rel="noopener noreferrer nofollow">
                  {children}
                </a>
              ),
            }}
          >
            {content}
          </Markdown>
        </div>
      )}
      {resources.length > 0 && (
        <ul className="grid gap-4 border-t pt-4 text-sm">
          {resources.map((resource) => (
            <li key={resource.id} className="grid gap-2">
              <Resource resource={resource} />
            </li>
          ))}
        </ul>
      )}
      {!content && resources.length === 0 && (
        <p className="text-sm text-muted-foreground">This lesson has no content yet.</p>
      )}
    </>
  );
}

function Resource({ resource }: { resource: CourseResource }) {
  const { id, type, title, externalUrl } = resource;
  if (externalUrl) {
    return (
      <p>
        {resourceTypeLabel[type]}:{" "}
        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="underline"
        >
          {title}
        </a>{" "}
        <span className="text-muted-foreground">({new URL(externalUrl).hostname})</span>
      </p>
    );
  }
  return type === "IMAGE" || type === "AUDIO" ? (
    <Media id={id} type={type} title={title} />
  ) : (
    <Download resource={resource} />
  );
}

function Media({ id, type, title }: { id: string; type: "IMAGE" | "AUDIO"; title: string }) {
  const { data, error } = useQuery({
    queryKey: ["resource-link", id],
    queryFn: () => api.resourceLink(id),
    // The link works for an hour. A new one would restart the audio.
    staleTime: 50 * 60_000,
  });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <p className="text-muted-foreground">Loading {title}…</p>;
  return (
    <figure className="grid gap-2">
      {type === "IMAGE" ? (
        // The link is signed and expires, so image optimisation does not apply.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data.url} alt={title} className="max-w-full rounded-lg" />
      ) : (
        <audio controls preload="none" src={data.url} aria-label={title} className="w-full" />
      )}
      <figcaption className="text-muted-foreground">{title}</figcaption>
    </figure>
  );
}

function Download({ resource: { id, type, title } }: { resource: CourseResource }) {
  const open = useMutation({
    mutationFn: () => api.resourceLink(id),
    // The link downloads the file, so this page stays open.
    onSuccess: ({ url }) => window.location.assign(url),
  });
  return (
    <>
      <p className="flex flex-wrap items-center gap-3">
        <span>
          {resourceTypeLabel[type]}: {title}
        </span>
        <Button
          variant="outline"
          aria-label={`Download ${title}`}
          disabled={open.isPending}
          onClick={() => open.mutate()}
        >
          Download
        </Button>
      </p>
      {open.error && <Message tone="error">{errorMessage(open.error)}</Message>}
    </>
  );
}
